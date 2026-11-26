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
export function getLocalDateIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function enqueueOfflineSet(payload: LoggedSetPayload) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const queue: LoggedSetPayload[] = JSON.parse(localStorage.getItem(PENDING_SETS_KEY) || '[]');
    queue.push(payload);
    localStorage.setItem(PENDING_SETS_KEY, JSON.stringify(queue.slice(-40)));
  } catch {}
}

export const TrainingSupabaseService = {
  async flushPendingSets(): Promise<void> {
    if (!isSupabaseConfigured || typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(PENDING_SETS_KEY);
      if (!raw) return;
      const queue: LoggedSetPayload[] = JSON.parse(raw);
      if (!Array.isArray(queue) || queue.length === 0) return;

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const remaining: LoggedSetPayload[] = [];
      for (const item of queue) {
        if (!item.sessionId || !item.exerciseId) continue;
        // Só reenvia séries que pertencem exatamente ao usuário autenticado atual
        if (item.userId && item.userId !== user.id) {
          remaining.push(item);
          continue;
        }
        const { error } = await supabase.from('workout_sets').insert([
          {
            session_id: item.sessionId,
            user_id: user.id,
            exercise_id: item.exerciseId,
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
          },
        ]);
        if (error) remaining.push(item);
      }

      if (remaining.length === 0) {
        localStorage.removeItem(PENDING_SETS_KEY);
      } else {
        localStorage.setItem(PENDING_SETS_KEY, JSON.stringify(remaining));
      }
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
            // Retorna exatamente o que existe no banco para ESTE usuário (mesmo se vazio!)
            return data.map((row: any) => ({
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
            }));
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
    };

    let activeUserId: string | null = null;
    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          activeUserId = user.id;
          if (params.isRecalibration) {
            const { data: latest } = await supabase
              .from('official_evaluations')
              .select('id')
              .eq('user_id', user.id)
              .eq('is_active', true)
              .order('evaluated_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (latest?.id) {
              await supabase
                .from('official_evaluations')
                .update({ is_active: false })
                .eq('id', latest.id);
            }
          }

          const { data, error } = await supabase
            .from('official_evaluations')
            .insert([
              {
                user_id: user.id,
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
              },
            ])
            .select()
            .single();

          if (!error && data) {
            record.id = data.id;
          }

          const nextDate = new Date();
          nextDate.setDate(nextDate.getDate() + 30);
          const nextLocalIso = getLocalDateIso(nextDate);

          await supabase
            .from('profiles')
            .upsert(
              [
                {
                  user_id: user.id,
                  email: user.email,
                  baseline_cmj_cm: cmjBest,
                  baseline_sj_cm: sjBest,
                  current_eur_ratio: eurRatio,
                  has_completed_initial_evaluation: true,
                  next_evaluation_date: nextLocalIso,
                  updated_at: new Date().toISOString(),
                },
              ],
              { onConflict: 'user_id' }
            );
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

      const { data, error } = await supabase
        .from('workout_sessions')
        .insert([
          {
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
          },
        ])
        .select('id')
        .single();

      if (!error && data?.id) return data.id;
    } catch (err) {
      console.warn('Erro ao criar workout_session:', err);
    }
    return null;
  },

  async logWorkoutSet(payload: LoggedSetPayload): Promise<string | null> {
    if (!isSupabaseConfigured || !payload.sessionId || !payload.exerciseId) return null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data, error } = await supabase
        .from('workout_sets')
        .insert([
          {
            session_id: payload.sessionId,
            user_id: user.id,
            exercise_id: payload.exerciseId,
            block_type: payload.blockType,
            set_number: payload.setNumber,
            load_kg: payload.loadKg,
            reps_completed: payload.repsCompleted,
            best_jump_cm: payload.bestJumpCm ?? null,
            avg_jump_cm: payload.avgJumpCm ?? null,
            velocity_loss_pct: payload.velocityLossPct ?? null,
            stopped_by_fatigue: Boolean(payload.stoppedByFatigue),
            has_manual_reps: Boolean(payload.hasManualReps),
            camera_fps_detected: payload.cameraFpsDetected ?? null,
            suggested_next_load_kg: payload.suggestedNextLoadKg ?? null,
            adjustment_accepted: payload.adjustmentAccepted ?? null,
            reps_data: payload.repsData ?? [],
          },
        ])
        .select('id')
        .single();

      if (error) {
        enqueueOfflineSet({ ...payload, userId: user.id });
        return null;
      }
      return data?.id || null;
    } catch (err) {
      enqueueOfflineSet(payload);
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
        await supabase
          .from('workout_sessions')
          .update({
            status: 'completed',
            completed_at: nowIso,
            final_opl_kg: params.finalOplKg,
            total_valid_jumps: params.totalValidJumps,
          })
          .eq('id', params.sessionId);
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
