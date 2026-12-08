import { EquipmentChoice, GeneratedWorkoutPlan, OplAdjustmentResult } from '../services/trainingEngine';

const WORKOUT_DRAFT_KEY = 'verticam_workout_draft_v1';
const EVAL_DRAFT_KEY = 'verticam_eval_draft_v1';
const ACTIVE_SCREEN_KEY = 'verticam_active_screen';
const ONBOARDING_STEP_KEY = 'verticam_onboarding_step_v1';
const DRAFT_TTL_MS = 20 * 60 * 1000; // 20 minutos (tempo de gravar vídeo / olhar mensagem sem reter sessões antigas)

export type SavedWorkoutStep =
  | 'pre_setup'
  | 'neural_activation'
  | 'readiness_check'
  | 'plan_overview'
  | 'opl_sets'
  | 'rest_adjust'
  | 'complement_block'
  | 'summary';

export interface WorkoutSessionDraft {
  savedAt: number;
  step: SavedWorkoutStep;
  equipment: EquipmentChoice;
  kneePain: number;
  rest48hConfirmed: boolean;
  activationMobilityDone?: boolean;
  activationHipDone?: boolean;
  activationSubmaxDone?: boolean;
  isRecordingCheckin: boolean;
  sessionId: string | null;
  plan: GeneratedWorkoutPlan | null;
  currentSet: number;
  currentLoadKg: number;
  nextSessionOplKg?: number | null;
  restRemainingSec: number;
  oplRestStartedAt?: number | null;
  pendingAdjustment: OplAdjustmentResult | null;
  lastLoggedSetId: string | null;
  consecutiveOutOfZone: number;
  totalJumpsCompleted: number;
  complementDone: boolean;
  isometricDone: boolean;
  complementSetsDone?: number;
  isometricSetsDone?: number;
}

export interface BaselineEvaluationDraft {
  savedAt: number;
  phase: 'warmup_tutorial' | 'cmj_tutorial' | 'marking_tutorial' | 'sj_tutorial' | 'tutorial' | 'camera_test' | 'results';
  currentJumpType: 'CMJ' | 'SJ';
  currentAttempt: number;
  cmjScores: number[];
  sjScores: number[];
  isRecalibrating: boolean;
}

function hasSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function purgeLegacyLocalDrafts(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.removeItem(WORKOUT_DRAFT_KEY);
    window.localStorage.removeItem(EVAL_DRAFT_KEY);
    window.localStorage.removeItem(ACTIVE_SCREEN_KEY);
  } catch {}
}

export function getSessionActiveScreen(): string | null {
  purgeLegacyLocalDrafts();
  if (!hasSessionStorage()) return null;
  try {
    return window.sessionStorage.getItem(ACTIVE_SCREEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionActiveScreen(screen: string): void {
  if (!hasSessionStorage()) return;
  try {
    window.sessionStorage.setItem(ACTIVE_SCREEN_KEY, screen);
  } catch {}
}

/**
 * Usa sessionStorage (e não localStorage):
 * - Sair para a Câmera/WhatsApp sem fechar o app do histórico mantém a sessão viva (mesmo se o iOS recarregar por RAM).
 * - Fechar o app literalmente (arrastar pra fora do histórico) apaga o sessionStorage e reabre limpo no início.
 */
export function loadWorkoutDraft(): WorkoutSessionDraft | null {
  if (!hasSessionStorage()) return null;
  try {
    const raw = window.sessionStorage.getItem(WORKOUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkoutSessionDraft;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS || parsed.step === 'summary') {
      window.sessionStorage.removeItem(WORKOUT_DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorkoutDraft(draft: Omit<WorkoutSessionDraft, 'savedAt'>): void {
  if (!hasSessionStorage()) return;
  try {
    if (draft.step === 'summary') {
      window.sessionStorage.removeItem(WORKOUT_DRAFT_KEY);
      return;
    }
    const payload: WorkoutSessionDraft = { ...draft, savedAt: Date.now() };
    window.sessionStorage.setItem(WORKOUT_DRAFT_KEY, JSON.stringify(payload));
  } catch {}
}

export function clearWorkoutDraft(): void {
  if (!hasSessionStorage()) return;
  try {
    window.sessionStorage.removeItem(WORKOUT_DRAFT_KEY);
  } catch {}
}

export function loadEvalDraft(): BaselineEvaluationDraft | null {
  if (!hasSessionStorage()) return null;
  try {
    const raw = window.sessionStorage.getItem(EVAL_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BaselineEvaluationDraft;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS || parsed.phase === 'results') {
      window.sessionStorage.removeItem(EVAL_DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveEvalDraft(draft: Omit<BaselineEvaluationDraft, 'savedAt'>): void {
  if (!hasSessionStorage()) return;
  try {
    if (draft.phase === 'results') {
      window.sessionStorage.removeItem(EVAL_DRAFT_KEY);
      return;
    }
    const payload: BaselineEvaluationDraft = { ...draft, savedAt: Date.now() };
    window.sessionStorage.setItem(EVAL_DRAFT_KEY, JSON.stringify(payload));
  } catch {}
}

export function clearEvalDraft(): void {
  if (!hasSessionStorage()) return;
  try {
    window.sessionStorage.removeItem(EVAL_DRAFT_KEY);
  } catch {}
}

export function loadOnboardingStep(): 1 | 2 | 3 | null {
  if (!hasSessionStorage()) return null;
  try {
    const raw = window.sessionStorage.getItem(ONBOARDING_STEP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { step?: number; savedAt?: number };
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      window.sessionStorage.removeItem(ONBOARDING_STEP_KEY);
      return null;
    }
    if (parsed.step === 1 || parsed.step === 2 || parsed.step === 3) {
      return parsed.step;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveOnboardingStep(step: 1 | 2 | 3): void {
  if (!hasSessionStorage()) return;
  try {
    window.sessionStorage.setItem(
      ONBOARDING_STEP_KEY,
      JSON.stringify({ step, savedAt: Date.now() })
    );
  } catch {}
}

export function clearOnboardingStep(): void {
  if (!hasSessionStorage()) return;
  try {
    window.sessionStorage.removeItem(ONBOARDING_STEP_KEY);
  } catch {}
}

/**
 * Limpa rascunhos e caches locais de sessão ao sair ou trocar de conta no mesmo aparelho.
 */
export function clearAllLocalUserCaches(): void {
  purgeLegacyLocalDrafts();
  if (hasSessionStorage()) {
    try {
      window.sessionStorage.removeItem(WORKOUT_DRAFT_KEY);
      window.sessionStorage.removeItem(EVAL_DRAFT_KEY);
      window.sessionStorage.removeItem(ACTIVE_SCREEN_KEY);
      window.sessionStorage.removeItem(ONBOARDING_STEP_KEY);
    } catch {}
  }
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.removeItem('verticam_official_evals_v1');
      window.localStorage.removeItem('verticam_pending_sets_v1');
    } catch {}
  }
}
