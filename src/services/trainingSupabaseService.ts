import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  CatalogExercise,
  EquipmentChoice,
  EurProfile,
  FALLBACK_EXERCISE_CATALOG,
  GeneratedWorkoutPlan,
  OplByEquipment,
  classifyEurProfile,
} from './trainingEngine';

export interface OfficialEvaluationRecord {
  id: string;
  evaluatedAt: string; // YYYY-MM-DD (fuso horário local do atleta)
  cmjBestCm: number;
  sjBestCm: number;
  eurRatio: number;
  eurProfile: EurProfile;
  cmjAttemptsCm: number[];
  sjAttemptsCm: number[];
  cmjFlightSec?: number;
  sjFlightSec?: number;
  isRecalibration?: boolean;
  /** Como a altura foi calculada: velocidade de decolagem (novo) ou tempo de voo (antigo). */
  measurementMethod?: 'takeoff_velocity' | 'flight_time';
}

export interface LoggedSetPayload {
  userId?: string;
  sessionId: string | null;
  exerciseSlug: string;
  exerciseId?: string;
  blockType: 'activation' | 'opl_main' | 'eur_complement' | 'knee_isometric';
  setNumber: number;
  loadKg: number;
  repsCompleted: number;
  bestJumpCm?: number;
  avgJumpCm?: number;
  velocityLossPct?: number;
  stoppedByFatigue?: boolean;
  hasManualReps?: boolean;
  cameraFpsDetected?: number;
  suggestedNextLoadKg?: number;
  adjustmentAccepted?: boolean;
  repsData?: Array<{ rep: number; height_cm: number; flight_ms: number; loss_pct: number; is_manual?: boolean }>;
}

const LOCAL_EVALS_PREFIX = 'verticam_official_evals_';
const PENDING_SETS_KEY = 'verticam_pending_sets_v1';

function getUserEvalsCacheKey(userId?: string | null): string {
  return userId ? `${LOCAL_EVALS_PREFIX}${userId}` : `${LOCAL_EVALS_PREFIX}guest`;
}

/**
 * Formata YYYY-MM-DD usando o fuso horário LOCAL do atleta (evita virar o dia às 21h UTC no Brasil!).
 */
export interface CheckinHistoryItem {
  date: string; // YYYY-MM-DD (dia local)
  cmjCm: number;
  readinessPct: number | null;
  readinessZone: 'GREEN' | 'YELLOW' | 'RED' | null;
}

export function getLocalDateIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const PENDING_SESSIONS_KEY = 'verticam_pending_sessions_v1';
const PENDING_COMPLETIONS_KEY = 'verticam_pending_session_completions_v1';
const PENDING_EVALS_KEY = 'verticam_pending_evals_v1';
const MAX_SYNC_ATTEMPTS = 8;

type Queued<T> = T & { attempts?: number };

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

function readQueue<T>(key: string): Queued<T>[] {
  if (!hasStorage()) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue<T>(key: string, items: Queued<T>[]): void {
  if (!hasStorage()) return;
  try {
    if (items.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(items.slice(-60)));
  } catch {}
}

function pushQueue<T>(key: string, item: Queued<T>): void {
  writeQueue(key, [...readQueue<T>(key), item]);
}

/** UUID gerado no aparelho: permite gravar a sessão depois (offline) mantendo o vínculo das séries. */
function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof (crypto as any).randomUUID === 'function') {
    return (crypto as any).randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Erro que nunca vai passar se tentarmos de novo (regra do banco, permissão, dado inválido).
 * Esses itens saem da fila em vez de ficarem sendo reenviados para sempre.
 */
function isPermanentDbError(error: any): boolean {
  const code = String(error?.code || '');
  return /^(23|22|42)/.test(code) || code === 'PGRST204';
}

/** Mantém o item na fila só se o erro for temporário e ainda houver tentativas. */
function keepForRetry<T>(item: Queued<T>, error: any): Queued<T> | null {
  if (isPermanentDbError(error)) {
    console.warn('[sync] item descartado (erro permanente):', error?.code, error?.message);
    return null;
  }
  const attempts = (item.attempts || 0) + 1;
  return attempts >= MAX_SYNC_ATTEMPTS ? null : { ...item, attempts };
}

function enqueueOfflineSet(payload: LoggedSetPayload) {
  pushQueue<LoggedSetPayload>(PENDING_SETS_KEY, payload);
}

// Cache de slug → id do catálogo (o catálogo reserva offline não tem ids)
const exerciseIdBySlug: Record<string, string> = {};

async function resolveExerciseId(slug: string | undefined, knownId?: string): Promise<string | null> {
  if (knownId) return knownId;
  if (!slug) return null;
  if (exerciseIdBySlug[slug]) return exerciseIdBySlug[slug];
  try {
    const { data } = await supabase.from('training_exercises').select('id').eq('slug', slug).maybeSingle();
    if (data?.id) {
      exerciseIdBySlug[slug] = data.id;
      return data.id;
    }
  } catch {}
  return null;
}

function buildSetRow(item: LoggedSetPayload, userId: string, exerciseId: string) {
  return {
    session_id: item.sessionId,
    user_id: userId,
    exercise_id: exerciseId,
    block_type: item.blockType,
    set_number: item.setNumber,
    load_kg: item.loadKg,
    reps_completed: item.repsCompleted,
    best_jump_cm: item.bestJumpCm ?? null,
    avg_jump_cm: item.avgJumpCm ?? null,
    velocity_loss_pct: item.velocityLossPct ?? null,
    stopped_by_fatigue: Boolean(item.stoppedByFatigue),
    has_manual_reps: Boolean(item.hasManualReps),
    camera_fps_detected: item.cameraFpsDetected ?? null,
    suggested_next_load_kg: item.suggestedNextLoadKg ?? null,
    adjustment_accepted: item.adjustmentAccepted ?? null,
    reps_data: item.repsData ?? [],
  };
}

/**
 * Grava a avaliação e SÓ DEPOIS desativa a anterior (na recalibração).
 * Antes era o contrário: se a gravação falhasse, o atleta ficava sem nenhuma avaliação ativa.
 */
async function persistEvaluationRow(
  userId: string,
  email: string | undefined,
  item: PendingEvaluation
): Promise<{ saved: boolean; id?: string; error?: any }> {
  try {
    const { data, error } = await supabase
      .from('official_evaluations')
      .insert([{ ...item.row, user_id: userId }])
      .select('id')
      .single();
    if (error || !data?.id) return { saved: false, error };

    if (item.isRecalibration) {
      const { data: previous } = await supabase
        .from('official_evaluations')
        .select('id')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('id', data.id)
        .order('evaluated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (previous?.id) {
        await supabase.from('official_evaluations').update({ is_active: false }).eq('id', previous.id);
      }
    }

    await supabase.from('profiles').upsert(
      [
        {
          user_id: userId,
          email,
          baseline_cmj_cm: item.row.cmj_best_cm,
          baseline_sj_cm: item.row.sj_best_cm,
          current_eur_ratio: item.row.eur_ratio,
          has_completed_initial_evaluation: true,
          next_evaluation_date: item.nextEvaluationDate,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'user_id' }
    );
    return { saved: true, id: data.id };
  } catch (err) {
    return { saved: false, error: err };
  }
}

interface PendingEvaluation {
  userId: string;
  record: OfficialEvaluationRecord;
  row: Record<string, any>;
  isRecalibration: boolean;
  nextEvaluationDate: string;
}

export const TrainingSupabaseService = {
  /** Reenvia tudo que ficou salvo só no aparelho (sem internet). Chamado ao abrir o app e ao concluir treinos. */
  async flushPendingSets(): Promise<void> {
    if (!isSupabaseConfigured || !hasStorage()) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 1. Sessões criadas offline (precisam existir antes das séries)
      const sessions = readQueue<{ userId: string; row: Record<string, any> }>(PENDING_SESSIONS_KEY);
      const keptSessions: typeof sessions = [];
      for (const item of sessions) {
        if (item.userId !== user.id) {
          keptSessions.push(item);
          continue;
        }
        const { error } = await supabase.from('workout_sessions').upsert([item.row], { onConflict: 'id' });
        if (error) {
          const kept = keepForRetry(item, error);
          if (kept) keptSessions.push(kept);
        }
      }
      writeQueue(PENDING_SESSIONS_KEY, keptSessions);

      // 2. Conclusões de sessão feitas offline
      const completions = readQueue<{ userId: string; sessionId: string; patch: Record<string, any> }>(
        PENDING_COMPLETIONS_KEY
      );
      const keptCompletions: typeof completions = [];
      for (const item of completions) {
        if (item.userId !== user.id) {
          keptCompletions.push(item);
          continue;
        }
        const { error } = await supabase.from('workout_sessions').update(item.patch).eq('id', item.sessionId);
        if (error) {
          const kept = keepForRetry(item, error);
          if (kept) keptCompletions.push(kept);
        }
      }
      writeQueue(PENDING_COMPLETIONS_KEY, keptCompletions);

      // 3. Séries
      const sets = readQueue<LoggedSetPayload>(PENDING_SETS_KEY);
      const keptSets: typeof sets = [];
      for (const item of sets) {
        if (!item.sessionId) continue;
        if (item.userId && item.userId !== user.id) {
          keptSets.push(item);
          continue;
        }
        const exerciseId = await resolveExerciseId(item.exerciseSlug, item.exerciseId);
        if (!exerciseId) {
          const kept = keepForRetry(item, null);
          if (kept) keptSets.push(kept);
          continue;
        }
        const { error } = await supabase.from('workout_sets').insert([buildSetRow(item, user.id, exerciseId)]);
        if (error) {
          const kept = keepForRetry(item, error);
          if (kept) keptSets.push(kept);
        }
      }
      writeQueue(PENDING_SETS_KEY, keptSets);

      // 4. Avaliações oficiais feitas offline
      const evals = readQueue<PendingEvaluation>(PENDING_EVALS_KEY);
      const keptEvals: typeof evals = [];
      for (const item of evals) {
        if (item.userId !== user.id) {
          keptEvals.push(item);
          continue;
        }
        const ok = await persistEvaluationRow(user.id, user.email, item);
        if (!ok.saved) {
          const kept = keepForRetry(item, ok.error);
          if (kept) keptEvals.push(kept);
        }
      }
      writeQueue(PENDING_EVALS_KEY, keptEvals);
    } catch {}
  },

  async fetchExerciseCatalog(): Promise<CatalogExercise[]> {
    if (!isSupabaseConfigured) return FALLBACK_EXERCISE_CATALOG;
    try {
      const { data, error } = await supabase
        .from('training_exercises')
        .select('*')
        .eq('is_active', true);

      if (error || !data || data.length === 0) {
        return FALLBACK_EXERCISE_CATALOG;
      }

      return data.map((row: any) => ({
        id: row.id,
        slug: row.slug,
        blockType: row.block_type,
        eurProfile: row.eur_profile,
        equipment: row.equipment,
        minLevel: row.min_level,
        kneeImpact: row.knee_impact,
        rotationGroup: row.rotation_group,
        usesCamera: Boolean(row.uses_camera),
        defaultSets: Number(row.default_sets) || 3,
        defaultReps: Number(row.default_reps) || 5,
        defaultRestSec: Number(row.default_rest_sec) || 120,
        i18nKey: row.i18n_key,
        demoVideoUrl: row.demo_video_url || null,
      }));
    } catch {
      return FALLBACK_EXERCISE_CATALOG;
    }
  },

  async getOfficialEvaluations(): Promise<OfficialEvaluationRecord[]> {
    let activeUserId: string | null = null;
    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          activeUserId = user.id;
          const { data, error } = await supabase
            .from('official_evaluations')
            .select('*')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .order('evaluated_at', { ascending: true });

          if (!error && Array.isArray(data)) {
            // O que existe no banco para ESTE usuário + avaliações feitas offline ainda não enviadas
            const pending = readQueue<PendingEvaluation>(PENDING_EVALS_KEY)
              .filter((p) => p.userId === user.id)
              .map((p) => p.record);
            const fromDb: OfficialEvaluationRecord[] = data.map((row: any) => ({
              id: row.id,
              evaluatedAt: getLocalDateIso(new Date(row.evaluated_at)),
              cmjBestCm: Number(row.cmj_best_cm),
              sjBestCm: Number(row.sj_best_cm),
              eurRatio: Number(row.eur_ratio),
              eurProfile: row.eur_profile,
              cmjAttemptsCm: Array.isArray(row.cmj_attempts_cm) ? row.cmj_attempts_cm : [],
              sjAttemptsCm: Array.isArray(row.sj_attempts_cm) ? row.sj_attempts_cm : [],
              cmjFlightSec: row.cmj_flight_sec != null ? Number(row.cmj_flight_sec) : undefined,
              sjFlightSec: row.sj_flight_sec != null ? Number(row.sj_flight_sec) : undefined,
              isRecalibration: Boolean(row.is_recalibration),
              measurementMethod: row.measurement_method === 'takeoff_velocity' ? 'takeoff_velocity' : 'flight_time',
            }));
            if (pending.length === 0) return fromDb;
            let merged = [...fromDb];
            for (const rec of pending) {
              merged = rec.isRecalibration && merged.length > 0 ? [...merged.slice(0, -1), rec] : [...merged, rec];
            }
            return merged;
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar avaliações oficiais:', err);
      }
    }

    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(getUserEvalsCacheKey(activeUserId));
        if (raw) return JSON.parse(raw);
      } catch {}
    }
    return [];
  },

  async saveOfficialEvaluation(params: {
    cmjAttemptsCm: number[];
    sjAttemptsCm: number[];
    isRecalibration?: boolean;
    measurementMethod?: 'takeoff_velocity' | 'flight_time';
  }): Promise<OfficialEvaluationRecord> {
    const cmjBest = Math.round(Math.max(...params.cmjAttemptsCm, 10) * 10) / 10;
    const sjBest = Math.round(Math.max(...params.sjAttemptsCm, 10) * 10) / 10;
    const eurRatio = Math.round((cmjBest / sjBest) * 100) / 100;
    const eurProfile = classifyEurProfile(eurRatio);
    const cmjFlightSec = Math.round(Math.sqrt((8 * (cmjBest / 100)) / 9.80665) * 1000) / 1000;
    const sjFlightSec = Math.round(Math.sqrt((8 * (sjBest / 100)) / 9.80665) * 1000) / 1000;
    const todayLocalIso = getLocalDateIso(new Date());

    const record: OfficialEvaluationRecord = {
      id: `eval-${Date.now()}`,
      evaluatedAt: todayLocalIso,
      cmjBestCm: cmjBest,
      sjBestCm: sjBest,
      eurRatio,
      eurProfile,
      cmjAttemptsCm: params.cmjAttemptsCm,
      sjAttemptsCm: params.sjAttemptsCm,
      cmjFlightSec,
      sjFlightSec,
      isRecalibration: Boolean(params.isRecalibration),
      measurementMethod: params.measurementMethod || 'flight_time',
    };

    let activeUserId: string | null = null;
    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          activeUserId = user.id;
          const nextDate = new Date();
          nextDate.setDate(nextDate.getDate() + 30);
          const pendingItem: PendingEvaluation = {
            userId: user.id,
            record,
            isRecalibration: Boolean(params.isRecalibration),
            nextEvaluationDate: getLocalDateIso(nextDate),
            row: {
              cmj_best_cm: cmjBest,
              sj_best_cm: sjBest,
              eur_ratio: eurRatio,
              eur_profile: eurProfile,
              cmj_attempts_cm: params.cmjAttemptsCm,
              sj_attempts_cm: params.sjAttemptsCm,
              cmj_flight_sec: cmjFlightSec,
              sj_flight_sec: sjFlightSec,
              is_recalibration: Boolean(params.isRecalibration),
              is_active: true,
              measurement_method: params.measurementMethod || 'flight_time',
            },
          };
          const result = await persistEvaluationRow(user.id, user.email, pendingItem);
          if (result.saved && result.id) {
            record.id = result.id;
          } else if (!isPermanentDbError(result.error)) {
            // Sem internet: guarda e reenvia depois (não some mais na próxima abertura)
            pushQueue<PendingEvaluation>(PENDING_EVALS_KEY, pendingItem);
          }
        }
      } catch (err) {
        console.warn('Erro ao salvar avaliação oficial no Supabase:', err);
      }
    }

    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        const cacheKey = getUserEvalsCacheKey(activeUserId);
        const prev: OfficialEvaluationRecord[] = JSON.parse(localStorage.getItem(cacheKey) || '[]');
        const nextList =
          params.isRecalibration && prev.length > 0
            ? [...prev.slice(0, -1), record]
            : [...prev, record];
        localStorage.setItem(cacheKey, JSON.stringify(nextList));
      } catch {}
    }

    return record;
  },

  /**
   * Média móvel de 14 dias protegida contra "afundamento" por fadiga crônica:
   * - Filtra apenas sessões concluídas COM check-in real (nunca pulados)
   * - Reinicia após cada nova avaliação oficial
   * - Aplica piso de segurança = max(baseline * 0.97, média móvel)
   */
  async getRecent14DayReferenceCmj(
    fallbackBaselineCmj: number,
    lastOfficialEvalDate?: string | null
  ): Promise<number> {
    const floorRef = Math.round(fallbackBaselineCmj * 0.97 * 10) / 10;
    if (!isSupabaseConfigured) return fallbackBaselineCmj;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return fallbackBaselineCmj;

      const fourteenAgo = new Date(Date.now() - 14 * 86400000);
      const evalDate = lastOfficialEvalDate ? new Date(lastOfficialEvalDate) : null;
      const since =
        evalDate && Number.isFinite(evalDate.getTime()) && evalDate > fourteenAgo
          ? evalDate
          : fourteenAgo;

      const { data, error } = await supabase
        .from('workout_sessions')
        .select('checkin_cmj_cm')
        .eq('user_id', user.id)
        .eq('status', 'completed')
        .gte('started_at', since.toISOString())
        .not('checkin_cmj_cm', 'is', null)
        .order('started_at', { ascending: false })
        .limit(5);

      if (!error && data && data.length >= 3) {
        const vals = data.map((r: any) => Number(r.checkin_cmj_cm)).filter((v: number) => v > 0);
        if (vals.length >= 3) {
          const avg = Math.round((vals.reduce((a: number, b: number) => a + b, 0) / vals.length) * 10) / 10;
          return Math.max(floorRef, avg);
        }
      }
    } catch {}
    return fallbackBaselineCmj;
  },

  /**
   * Check-ins diários para o gráfico e o histórico: só de treinos CONCLUÍDOS e um por dia
   * (o do último treino concluído no dia). Do mais antigo para o mais novo.
   */
  async getCheckinHistory(limit: number = 180): Promise<CheckinHistoryItem[]> {
    if (!isSupabaseConfigured) return [];
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('started_at, checkin_cmj_cm, readiness_pct, readiness_zone')
        .eq('user_id', user.id)
        .eq('status', 'completed')
        .not('checkin_cmj_cm', 'is', null)
        .order('started_at', { ascending: true })
        .limit(limit);
      if (error || !Array.isArray(data)) return [];
      const byDay = new Map<string, CheckinHistoryItem>();
      for (const r of data as any[]) {
        const cmj = Number(r.checkin_cmj_cm);
        if (!(cmj > 0)) continue;
        const date = getLocalDateIso(new Date(r.started_at));
        const zone = r.readiness_zone === 'GREEN' || r.readiness_zone === 'YELLOW' || r.readiness_zone === 'RED' ? r.readiness_zone : null;
        byDay.set(date, {
          date,
          cmjCm: Math.round(cmj * 10) / 10,
          readinessPct: r.readiness_pct != null ? Number(r.readiness_pct) : null,
          readinessZone: zone,
        });
      }
      return Array.from(byDay.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    } catch {
      return [];
    }
  },

  /** Dias (YYYY-MM-DD, local) com treino concluído a partir de uma data. */
  async getCompletedSessionDates(sinceIso: string): Promise<string[]> {
    if (!isSupabaseConfigured) return [];
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('started_at, completed_at')
        .eq('user_id', user.id)
        .eq('status', 'completed')
        .gte('started_at', sinceIso)
        .order('started_at', { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return Array.from(
        new Set((data as any[]).map((r) => getLocalDateIso(new Date(r.completed_at || r.started_at))))
      );
    } catch {
      return [];
    }
  },

  async getLastComplementExerciseSlug(): Promise<string | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data, error } = await supabase
        .from('workout_sets')
        .select('training_exercises(slug)')
        .eq('user_id', user.id)
        .eq('block_type', 'eur_complement')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data && (data as any).training_exercises?.slug) {
        return (data as any).training_exercises.slug;
      }
    } catch {}
    return null;
  },

  async createWorkoutSession(
    plan: GeneratedWorkoutPlan,
    rest48hOverride: boolean = false
  ): Promise<string | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const sessionId = makeUuid();
      const row = {
        id: sessionId,
        user_id: user.id,
        status: 'in_progress',
        equipment_used: plan.equipmentUsed,
        knee_pain_score: plan.kneePainScore,
        // Salva NULL quando o check-in foi pulado (nunca falsifica baseline como salto real!)
        checkin_cmj_cm: plan.checkinCmjCm,
        reference_cmj_cm: plan.referenceCmjCm,
        readiness_pct: plan.checkinCmjCm != null ? plan.readinessPct : null,
        readiness_zone: plan.readinessZone,
        foundation_mode: plan.foundationMode,
        eur_profile_snapshot: plan.eurProfile,
        prescribed_opl_kg: plan.prescribedOplKg,
        final_opl_kg: plan.prescribedOplKg,
        rest_48h_override: rest48hOverride,
        prescription_json: plan,
      };

      // Começar um treino novo encerra sessões antigas que ficaram abertas (abandonadas)
      try {
        await supabase
          .from('workout_sessions')
          .update({ status: 'aborted' })
          .eq('user_id', user.id)
          .eq('status', 'in_progress');
      } catch {}

      const { error } = await supabase.from('workout_sessions').insert([row]);
      if (!error) return sessionId;
      if (isPermanentDbError(error)) {
        console.warn('Erro ao criar workout_session:', error.code, error.message);
        return null;
      }
      // Sem internet: a sessão é criada depois com o MESMO id, e as séries continuam ligadas a ela
      pushQueue(PENDING_SESSIONS_KEY, { userId: user.id, row });
      return sessionId;
    } catch (err) {
      console.warn('Erro ao criar workout_session:', err);
    }
    return null;
  },

  async logWorkoutSet(payload: LoggedSetPayload): Promise<string | null> {
    if (!isSupabaseConfigured || !payload.sessionId) return null;
    let userId: string | undefined;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      userId = user.id;

      const exerciseId = await resolveExerciseId(payload.exerciseSlug, payload.exerciseId);
      if (!exerciseId) {
        // Catálogo offline sem id: guarda e resolve pelo slug quando a internet voltar
        enqueueOfflineSet({ ...payload, userId });
        return null;
      }

      const { data, error } = await supabase
        .from('workout_sets')
        .insert([buildSetRow(payload, user.id, exerciseId)])
        .select('id')
        .single();

      if (error) {
        if (!isPermanentDbError(error)) enqueueOfflineSet({ ...payload, exerciseId, userId });
        else console.warn('Série não aceita pelo banco:', error.code, error.message);
        return null;
      }
      return data?.id || null;
    } catch (err) {
      enqueueOfflineSet({ ...payload, userId });
      console.warn('Sem rede ao salvar série — colocada na fila offline:', err);
      return null;
    }
  },

  async updateSetAdjustmentDecision(setId: string | null, accepted: boolean): Promise<void> {
    if (!isSupabaseConfigured || !setId) return;
    try {
      await supabase
        .from('workout_sets')
        .update({ adjustment_accepted: accepted })
        .eq('id', setId);
    } catch {}
  },

  async completeWorkoutSession(params: {
    sessionId: string | null;
    equipmentUsed: EquipmentChoice;
    finalOplKg: number;
    oplByEquipment: OplByEquipment;
    totalValidJumps: number;
    newCompletedCount: number;
  }): Promise<void> {
    if (!isSupabaseConfigured) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const nowIso = new Date().toISOString();

      if (params.sessionId) {
        const patch = {
          status: 'completed',
          completed_at: nowIso,
          final_opl_kg: params.finalOplKg,
          total_valid_jumps: params.totalValidJumps,
        };
        const { error } = await supabase.from('workout_sessions').update(patch).eq('id', params.sessionId);
        if (error && !isPermanentDbError(error)) {
          pushQueue(PENDING_COMPLETIONS_KEY, { userId: user.id, sessionId: params.sessionId, patch });
        }
      }

      const nextOplMap: OplByEquipment = { ...params.oplByEquipment };
      if (
        params.finalOplKg > 0 &&
        (params.equipmentUsed === 'barbell' ||
          params.equipmentUsed === 'dumbbells' ||
          params.equipmentUsed === 'homemade')
      ) {
        nextOplMap[params.equipmentUsed] = params.finalOplKg;
      }

      await supabase
        .from('profiles')
        .update({
          calibrated_opl_kg: params.finalOplKg > 0 ? params.finalOplKg : null,
          opl_by_equipment: nextOplMap,
          completed_sessions_count: params.newCompletedCount,
          last_session_completed_at: nowIso,
          updated_at: nowIso,
        })
        .eq('user_id', user.id);

      await this.flushPendingSets();
    } catch (err) {
      console.warn('Erro ao finalizar workout_session:', err);
    }
  },
};
