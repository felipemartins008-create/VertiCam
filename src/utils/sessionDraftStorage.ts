import { EquipmentChoice, GeneratedWorkoutPlan, OplAdjustmentResult } from '../services/trainingEngine';

const WORKOUT_DRAFT_KEY = 'verticam_workout_draft_v1';
const EVAL_DRAFT_KEY = 'verticam_eval_draft_v1';
const DRAFT_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas

export type SavedWorkoutStep =
  | 'pre_setup'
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
  isRecordingCheckin: boolean;
  sessionId: string | null;
  plan: GeneratedWorkoutPlan | null;
  currentSet: number;
  currentLoadKg: number;
  restRemainingSec: number;
  pendingAdjustment: OplAdjustmentResult | null;
  lastLoggedSetId: string | null;
  consecutiveOutOfZone: number;
  totalJumpsCompleted: number;
  complementDone: boolean;
  isometricDone: boolean;
}

export interface BaselineEvaluationDraft {
  savedAt: number;
  phase: 'tutorial' | 'camera_test' | 'results';
  currentJumpType: 'CMJ' | 'SJ';
  currentAttempt: number;
  cmjScores: number[];
  sjScores: number[];
  isRecalibrating: boolean;
}

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadWorkoutDraft(): WorkoutSessionDraft | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(WORKOUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkoutSessionDraft;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS || parsed.step === 'summary') {
      window.localStorage.removeItem(WORKOUT_DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorkoutDraft(draft: Omit<WorkoutSessionDraft, 'savedAt'>): void {
  if (!hasStorage()) return;
  try {
    if (draft.step === 'summary') {
      window.localStorage.removeItem(WORKOUT_DRAFT_KEY);
      return;
    }
    const payload: WorkoutSessionDraft = { ...draft, savedAt: Date.now() };
    window.localStorage.setItem(WORKOUT_DRAFT_KEY, JSON.stringify(payload));
  } catch {}
}

export function clearWorkoutDraft(): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(WORKOUT_DRAFT_KEY);
  } catch {}
}

export function loadEvalDraft(): BaselineEvaluationDraft | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(EVAL_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BaselineEvaluationDraft;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS || parsed.phase === 'results') {
      window.localStorage.removeItem(EVAL_DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveEvalDraft(draft: Omit<BaselineEvaluationDraft, 'savedAt'>): void {
  if (!hasStorage()) return;
  try {
    if (draft.phase === 'results') {
      window.localStorage.removeItem(EVAL_DRAFT_KEY);
      return;
    }
    const payload: BaselineEvaluationDraft = { ...draft, savedAt: Date.now() };
    window.localStorage.setItem(EVAL_DRAFT_KEY, JSON.stringify(payload));
  } catch {}
}

export function clearEvalDraft(): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(EVAL_DRAFT_KEY);
  } catch {}
}

/**
 * Limpa rascunhos e caches locais de sessão ao sair ou trocar de conta no mesmo aparelho.
 */
export function clearAllLocalUserCaches(): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(WORKOUT_DRAFT_KEY);
    window.localStorage.removeItem(EVAL_DRAFT_KEY);
    window.localStorage.removeItem('verticam_active_screen');
    window.localStorage.removeItem('verticam_official_evals_v1');
    window.localStorage.removeItem('verticam_pending_sets_v1');
  } catch {}
}
