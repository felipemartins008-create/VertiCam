import { JumpTestResult, UserProfile } from '../types';
import { supabase, isSupabaseConfigured } from './supabaseClient';

// Fallback de dados locais em memória caso esteja sem rede ou offline (começa 100% limpo)
let localJumpTests: JumpTestResult[] = [];

let localProfile: UserProfile | null = null;

export const JumpService = {
  async saveJumpTest(test: Omit<JumpTestResult, 'id'>): Promise<JumpTestResult> {
    const newRecord: JumpTestResult = {
      ...test,
      id: `jump-${Date.now()}`,
    };
    localJumpTests.push(newRecord);

    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data, error } = await supabase.from('jump_tests').insert([{
            user_id: user.id,
            flight_time_seconds: test.flightTimeSeconds,
            jump_height_cm: test.jumpHeightCm,
            attack_reach_cm: test.attackReachCm,
            standing_reach_cm: test.standingReachCm,
            // O vídeo fica só no aparelho: um endereço local não serve para nada no banco
            video_url: null,
            is_personal_record: test.isRecord,
          }]).select().single();

          if (!error && data) {
            newRecord.id = data.id;
          }
        }
      } catch (err) {
        console.warn('Erro ao salvar salto no Supabase, mantido localmente:', err);
      }
    }

    return newRecord;
  },

  async getJumpHistory(): Promise<JumpTestResult[]> {
    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data, error } = await supabase
            .from('jump_tests')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: true });

          if (!error && Array.isArray(data)) {
            return data.map((row: any) => ({
              id: row.id,
              flightTimeSeconds: Number(row.flight_time_seconds),
              jumpHeightCm: Number(row.jump_height_cm),
              attackReachCm: Number(row.attack_reach_cm),
              standingReachCm: Number(row.standing_reach_cm),
              date: row.created_at ? row.created_at.split('T')[0] : '2026-11-03',
              isRecord: !!row.is_personal_record,
              videoUri: row.video_url || undefined,
            }));
          }
        }
      } catch (err) {
        console.warn('Erro ao buscar histórico no Supabase:', err);
      }
    }

    return [...localJumpTests];
  },

  async saveUserProfile(profile: UserProfile): Promise<void> {
    localProfile = profile;
    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const cloudSnapshot = {
            fullName: profile.fullName || (profile as any).name || user.user_metadata?.full_name || '',
            position: profile.position,
            level: profile.level,
            goals: profile.goals ?? [],
            age: profile.age,
            heightCm: profile.heightCm,
            weightKg: profile.weightKg,
            standingReachCm: profile.standingReachCm,
            legLengthCm: profile.legLengthCm ?? null,
            workoutDays: profile.workoutDays ?? [],
            hasCompletedInitialEvaluation: Boolean(profile.hasCompletedInitialEvaluation),
            nextEvaluationDate: profile.nextEvaluationDate ?? null,
            availableEquipment: profile.availableEquipment ?? null,
            calibratedOplKg: profile.calibratedOplKg ?? null,
            oplByEquipment: profile.oplByEquipment ?? {},
            initialJumpCm: profile.initialJumpCm ?? null,
            currentJumpCm: profile.currentJumpCm ?? (profile as any).currentRecordCm ?? null,
            completedSessionsCount: profile.completedSessionsCount ?? 0,
            lastSessionCompletedAt: profile.lastSessionCompletedAt ?? null,
            updatedAt: new Date().toISOString(),
          };

          if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
            try {
              localStorage.setItem(`verticam_meta_${user.id}`, JSON.stringify(cloudSnapshot));
            } catch {}
          }

          // 1. Backup garantido em nuvem no Supabase Auth user_metadata (sobrevive a apagar PWA / trocar de celular)
          try {
            await supabase.auth.updateUser({
              data: {
                full_name: cloudSnapshot.fullName || undefined,
                verticam_profile: cloudSnapshot,
              },
            });
          } catch (metaErr) {
            console.warn('Aviso ao sincronizar user_metadata:', metaErr);
          }

          // 2. Persistência na tabela public.profiles (SELECT -> UPDATE/INSERT sem depender de UNIQUE(user_id))
          const validVolleyPositions = new Set(['outside', 'opposite', 'middle', 'setter', 'libero', 'beach']);
          const safeDbPosition = validVolleyPositions.has(String(profile.position))
            ? profile.position
            : 'outside';

          const fullRow: Record<string, any> = {
            user_id: user.id,
            email: user.email,
            full_name: cloudSnapshot.fullName,
            position: safeDbPosition,
            training_level: profile.level || 'beginner',
            pain_points: profile.goals ?? [],
            age: profile.age ?? null,
            height_cm: profile.heightCm || null,
            weight_kg: profile.weightKg || null,
            leg_length_cm: profile.legLengthCm ?? null,
            workout_days: profile.workoutDays ?? [],
            has_completed_initial_evaluation: Boolean(profile.hasCompletedInitialEvaluation),
            next_evaluation_date: profile.nextEvaluationDate && /^\d{4}-\d{2}-\d{2}$/.test(profile.nextEvaluationDate)
              ? profile.nextEvaluationDate
              : null,
            calibrated_opl_kg: profile.calibratedOplKg ?? null,
            opl_by_equipment: profile.oplByEquipment ?? {},
            standing_reach_cm: profile.standingReachCm || null,
            initial_jump_cm: profile.initialJumpCm ?? null,
            current_record_cm: profile.currentJumpCm ?? (profile as any).currentRecordCm ?? null,
            updated_at: new Date().toISOString(),
          };

          const coreRow: Record<string, any> = {
            user_id: user.id,
            email: user.email,
            full_name: cloudSnapshot.fullName,
            position: safeDbPosition,
            training_level: profile.level || 'beginner',
            pain_points: profile.goals ?? [],
            age: profile.age ?? null,
            height_cm: profile.heightCm || null,
            weight_kg: profile.weightKg || null,
            standing_reach_cm: profile.standingReachCm || null,
            initial_jump_cm: profile.initialJumpCm ?? null,
            current_record_cm: profile.currentJumpCm ?? (profile as any).currentRecordCm ?? null,
            updated_at: new Date().toISOString(),
          };

          const { data: existingRows } = await supabase
            .from('profiles')
            .select('id')
            .eq('user_id', user.id)
            .limit(1);

          const existingId = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0].id : null;

          if (existingId) {
            const { error: updateErr } = await supabase
              .from('profiles')
              .update(fullRow)
              .eq('id', existingId);
            if (updateErr) {
              await supabase.from('profiles').update(coreRow).eq('id', existingId);
            }
          } else {
            const { error: insertErr } = await supabase
              .from('profiles')
              .insert([fullRow]);
            if (insertErr) {
              await supabase.from('profiles').insert([coreRow]);
            }
          }
        }
      } catch (err) {
        console.warn('Erro ao salvar perfil no Supabase:', err);
      }
    }
  },

  async getUserProfile(): Promise<UserProfile | null> {
    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          let localMeta: any = {};
          if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
            try {
              const raw = localStorage.getItem(`verticam_meta_${user.id}`);
              if (raw) localMeta = JSON.parse(raw);
            } catch {}
          }
          const cloudMeta: any = user.user_metadata?.verticam_profile || {};
          const meta: any = { ...cloudMeta, ...localMeta };

          const { data: rows, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(1);

          const data = !error && Array.isArray(rows) && rows.length > 0 ? rows[0] : null;

          if (data) {
            const initialJump =
              data.initial_jump_cm != null
                ? Number(data.initial_jump_cm)
                : data.baseline_cmj_cm != null
                ? Number(data.baseline_cmj_cm)
                : meta.initialJumpCm != null
                ? Number(meta.initialJumpCm)
                : undefined;
            const currentJump =
              data.current_record_cm != null
                ? Number(data.current_record_cm)
                : data.baseline_cmj_cm != null
                ? Number(data.baseline_cmj_cm)
                : meta.currentJumpCm != null
                ? Number(meta.currentJumpCm)
                : undefined;
            return {
              id: data.id,
              email: data.email || user.email,
              fullName: data.full_name || meta.fullName || user.user_metadata?.full_name || '',
              position: data.position || meta.position || 'outside',
              level: data.training_level || meta.level || 'beginner',
              goals: (Array.isArray(data.pain_points) && data.pain_points.length > 0 ? data.pain_points : meta.goals) || [],
              age: data.age || meta.age || 24,
              heightCm: data.height_cm != null && Number(data.height_cm) > 0
                ? Number(data.height_cm)
                : (meta.heightCm ? Number(meta.heightCm) : 0),
              weightKg: data.weight_kg != null && Number(data.weight_kg) > 0
                ? Number(data.weight_kg)
                : (meta.weightKg ? Number(meta.weightKg) : 0),
              standingReachCm: data.standing_reach_cm != null && Number(data.standing_reach_cm) > 0
                ? Number(data.standing_reach_cm)
                : (meta.standingReachCm ? Number(meta.standingReachCm) : 0),
              initialJumpCm: initialJump,
              currentJumpCm: currentJump,
              isSubscribed: data.is_subscribed === true,
              workoutDays: Array.isArray(data.workout_days) && data.workout_days.length > 0 ? data.workout_days : meta.workoutDays,
              hasCompletedInitialEvaluation: Boolean(
                data.has_completed_initial_evaluation ||
                meta.hasCompletedInitialEvaluation ||
                (initialJump != null && initialJump > 0)
              ),
              nextEvaluationDate: data.next_evaluation_date || meta.nextEvaluationDate,
              legLengthCm: data.leg_length_cm != null ? Number(data.leg_length_cm) : meta.legLengthCm,
              availableEquipment: meta.availableEquipment,
              calibratedOplKg: data.calibrated_opl_kg != null ? Number(data.calibrated_opl_kg) : meta.calibratedOplKg,
              oplByEquipment: (data.opl_by_equipment && Object.keys(data.opl_by_equipment).length > 0)
                ? data.opl_by_equipment
                : meta.oplByEquipment,
              completedSessionsCount: data.completed_sessions_count != null
                ? Number(data.completed_sessions_count)
                : meta.completedSessionsCount || 0,
              activeStrategy: data.active_strategy || 'opl_standard',
              strategyExpiresAt: data.strategy_expires_at || null,
              lastSessionCompletedAt: data.last_session_completed_at || meta.lastSessionCompletedAt || null,
            };
          }

          return {
            email: user.email,
            fullName: meta.fullName || user.user_metadata?.full_name || '',
            position: meta.position || 'outside',
            level: meta.level || 'beginner',
            goals: meta.goals || [],
            age: meta.age || 24,
            heightCm: meta.heightCm ? Number(meta.heightCm) : 0,
            weightKg: meta.weightKg ? Number(meta.weightKg) : 0,
            standingReachCm: meta.standingReachCm ? Number(meta.standingReachCm) : 0,
            initialJumpCm: meta.initialJumpCm != null ? Number(meta.initialJumpCm) : undefined,
            currentJumpCm: meta.currentJumpCm != null ? Number(meta.currentJumpCm) : undefined,
            isSubscribed: false,
            workoutDays: meta.workoutDays,
            hasCompletedInitialEvaluation: Boolean(meta.hasCompletedInitialEvaluation),
            nextEvaluationDate: meta.nextEvaluationDate,
            legLengthCm: meta.legLengthCm,
            availableEquipment: meta.availableEquipment,
            calibratedOplKg: meta.calibratedOplKg,
            oplByEquipment: meta.oplByEquipment,
            completedSessionsCount: meta.completedSessionsCount || 0,
            lastSessionCompletedAt: meta.lastSessionCompletedAt || null,
          };
        }
      } catch (err) {
        console.warn('Erro ao buscar perfil no Supabase:', err);
      }
    }

    return localProfile;
  },
};

export const AuthService = {
  async signIn(email: string, password: string): Promise<{ success: boolean; user?: any; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    // 1. Tenta autenticação real no Supabase
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPassword,
        });

        if (!error && data?.user) {
          return {
            success: true,
            user: {
              id: data.user.id,
              email: data.user.email,
              fullName: data.user.user_metadata?.full_name || 'Atleta VertiCam',
              isSubscribed: false,
            },
          };
        }
        if (error) {
          console.warn('Supabase signIn error:', error.message);
        }
      } catch (err: any) {
        console.warn('Supabase auth network issue:', err);
      }
    }

    return { success: false, error: 'Credenziali non valide. Riprova con email e password corrette.' };
  },

  async signUp(
    email: string,
    password: string,
    fullName?: string
  ): Promise<{ success: boolean; user?: any; needsEmailConfirmation?: boolean; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: {
            data: {
              full_name: fullName || 'Atleta VertiCam',
            },
          },
        });

        if (error) {
          return { success: false, error: error.message };
        }

        if (data?.user) {
          const needsEmailConfirmation = !data.session;
          return {
            success: true,
            needsEmailConfirmation,
            user: {
              id: data.user.id,
              email: data.user.email,
              fullName: fullName || 'Atleta VertiCam',
              isSubscribed: false,
            },
          };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Erro ao criar conta' };
      }
    }

    return {
      success: true,
      user: {
        id: `offline-${Date.now()}`,
        email: cleanEmail,
        fullName: fullName || 'Atleta VertiCam',
        isSubscribed: false,
      },
    };
  },

  /** Envia o e-mail com link para criar uma nova senha (volta para o próprio site). */
  async requestPasswordReset(email: string): Promise<{ success: boolean; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!isSupabaseConfigured || !cleanEmail.includes('@')) return { success: false };
    try {
      const redirectTo =
        typeof window !== 'undefined' && window.location ? `${window.location.origin}/` : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      return error ? { success: false, error: error.message } : { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  },

  /**
   * Link de acesso enviado ao e-mail da conta. Entrar por ele prova que a pessoa é dona do
   * e-mail — é o que libera ligar a conta a uma compra feita antes do cadastro.
   */
  async sendEmailAccessLink(email: string): Promise<{ success: boolean; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!isSupabaseConfigured || !cleanEmail.includes('@')) return { success: false };
    try {
      const emailRedirectTo =
        typeof window !== 'undefined' && window.location ? `${window.location.origin}/` : undefined;
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: false, emailRedirectTo },
      });
      return error ? { success: false, error: error.message } : { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  },

  /** Exclui a conta e todos os dados (cancela a assinatura na Stripe antes). */
  async deleteAccount(): Promise<{ success: boolean; error?: string }> {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return { success: false, error: 'not_authenticated' };
      const res = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirm: true }),
      });
      const json = await res.json().catch(() => ({}));
      return res.ok && json?.deleted ? { success: true } : { success: false, error: json?.error || 'delete_failed' };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  },

  /** E-mail da sessão atual (ou null). */
  async getCurrentEmail(): Promise<string | null> {
    try {
      const { data } = await supabase.auth.getUser();
      return data?.user?.email ? String(data.user.email) : null;
    } catch {
      return null;
    }
  },

  async signOut(): Promise<void> {
    localJumpTests = [];
    localProfile = null;
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
  },

  async getCurrentSessionUser(): Promise<any | null> {
    if (isSupabaseConfigured) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          return {
            id: session.user.id,
            email: session.user.email,
            fullName: session.user.user_metadata?.full_name || 'Atleta VertiCam',
            isSubscribed: false,
          };
        }
      } catch {
        return null;
      }
    }
    return null;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Assinatura: a verdade vem SEMPRE do servidor (/api/sync-subscription), que
// confere no Stripe. O app nunca mais marca "assinante" por conta própria.
// ─────────────────────────────────────────────────────────────────────────────
const PENDING_CHECKOUT_KEY = 'verticam_pending_checkout_session';

export interface SubscriptionSyncResult {
  ok: boolean;
  isSubscribed: boolean;
  status?: string;
  conflict?: boolean;
}

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function savePendingCheckoutSession(sessionId: string): void {
  if (!canUseStorage() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  try {
    window.localStorage.setItem(PENDING_CHECKOUT_KEY, sessionId);
  } catch {}
}

export function getPendingCheckoutSession(): string | null {
  if (!canUseStorage()) return null;
  try {
    return window.localStorage.getItem(PENDING_CHECKOUT_KEY);
  } catch {
    return null;
  }
}

export function clearPendingCheckoutSession(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(PENDING_CHECKOUT_KEY);
  } catch {}
}

async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

export type SubscriptionPlanId = '1_month' | '3_months' | '6_months';

export interface SubscriptionStatus {
  /** none = nunca assinou · inactive = assinatura terminou · canceling = cancelou, ainda no período pago */
  access: 'none' | 'inactive' | 'active' | 'canceling' | 'comp';
  status: string;
  plan: SubscriptionPlanId | 'comp' | null;
  currentPeriodEnd?: string | null;
  cancelAt?: string | null;
  scheduledPlan?: SubscriptionPlanId | null;
  scheduledAt?: string | null;
  retentionDiscountUsed?: boolean;
  /** Garantia: ainda dá para pedir reembolso pelo app (7 dias; 14 em euro; uma vez) */
  refundEligible?: boolean;
  refundDeadline?: string | null;
  refundAmount?: number | null;
  refundCurrency?: string | null;
  refunded?: boolean;
  refundedAmount?: number;
  refundedCurrency?: string;
  discountApplied?: boolean;
  card: { brand: string; last4: string; expMonth: number; expYear: number } | null;
  hasCustomer: boolean;
  currency: string;
  amounts: Record<SubscriptionPlanId, number>;
  /** Há compra paga com o e-mail da conta, mas a sessão ainda não provou o e-mail */
  emailProofRequired?: boolean;
  /** resubscribe: o banco pediu confirmação ou não há cartão → abrir o checkout */
  needsCheckout?: boolean;
  reason?: string;
  error?: string;
}

async function callSubscriptionApi(body: Record<string, unknown>): Promise<SubscriptionStatus | null> {
  const token = await getAccessToken();
  if (!token) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 20000) : null;
  try {
    const res = await fetch('/api/subscription', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return data && typeof data === 'object' ? ({ ...data, error: data.error || 'request_failed' } as SubscriptionStatus) : null;
    return data as SubscriptionStatus;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const SubscriptionService = {
  getAccessToken,

  /** Confere a assinatura no servidor. Usa (e consome) o session_id pendente do checkout. */
  async sync(): Promise<SubscriptionSyncResult> {
    const token = await getAccessToken();
    if (!token) return { ok: false, isSubscribed: false };
    const sessionId = getPendingCheckoutSession();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const res = await fetch('/api/sync-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(sessionId ? { sessionId } : {}),
        signal: controller?.signal,
      });
      if (res.status === 409) {
        clearPendingCheckoutSession();
        return { ok: true, isSubscribed: false, conflict: true };
      }
      if (!res.ok) return { ok: false, isSubscribed: false };
      const data = await res.json();
      if (data?.isSubscribed) clearPendingCheckoutSession();
      return { ok: true, isSubscribed: Boolean(data?.isSubscribed), status: data?.status };
    } catch {
      return { ok: false, isSubscribed: false };
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  /** Estado completo da assinatura (plano, troca agendada, cartão salvo, preços). */
  async getStatus(): Promise<SubscriptionStatus | null> {
    return callSubscriptionApi({ action: 'status' });
  },

  /** Assinar de novo com o cartão salvo (ou desfazer um cancelamento ainda no período pago). */
  async resubscribe(planId: SubscriptionPlanId): Promise<SubscriptionStatus | null> {
    return callSubscriptionApi({ action: 'resubscribe', planId });
  },

  /** Troca de plano que vale na próxima renovação (escolher o plano atual cancela a troca). */
  async changePlan(planId: SubscriptionPlanId): Promise<SubscriptionStatus | null> {
    return callSubscriptionApi({ action: 'change_plan', planId });
  },

  /** Aplica cupom de retenção de 10% OFF na próxima renovação (uso único). */
  async applyRetentionDiscount(reason: string, note?: string): Promise<SubscriptionStatus | null> {
    return callSubscriptionApi({ action: 'apply_retention_discount', reason, note });
  },

  /** Cancela renovação automática ao fim do período pago, registrando motivo na Stripe. */
  async cancelSubscription(reason: string, note?: string): Promise<SubscriptionStatus | null> {
    return callSubscriptionApi({ action: 'cancel_subscription', reason, note });
  },

  /** Garantia: reembolsa o 1º pagamento e encerra a assinatura na hora. */
  async requestRefund(): Promise<SubscriptionStatus | null> {
    return callSubscriptionApi({ action: 'request_refund' });
  },

  /** URL do portal da Stripe direto na tela de trocar cartão. */
  async getUpdateCardUrl(): Promise<string | null> {
    const data = (await callSubscriptionApi({ action: 'update_card' })) as unknown as { url?: string } | null;
    return data && typeof data.url === 'string' ? data.url : null;
  },

  /** URL do Portal do Cliente Stripe da conta logada (ou null). */
  async getPortalUrl(): Promise<string | null> {
    const token = await getAccessToken();
    if (!token) return null;
    try {
      const res = await fetch('/api/create-portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: '{}',
      });
      if (!res.ok) return null;
      const data = await res.json();
      return typeof data?.url === 'string' ? data.url : null;
    } catch {
      return null;
    }
  },
};
