import { SupportedLanguage } from '../locales/appTranslations';
import {
  EXERCISE_CATALOG_TRANSLATIONS,
  ExerciseSlug,
} from '../locales/exerciseCatalogTranslations';
import { fmt, getEngineMessagesCopy } from './i18n';
import {
  AdaptiveStrategyCode,
  STRATEGY_OVERRIDES_MAP,
} from './adaptiveStrategyEngine';

export type EquipmentChoice = 'barbell' | 'dumbbells' | 'homemade' | 'none';
export type EurProfile = 'elastic' | 'balanced' | 'strength';
export type ExperienceStage = 'beginner' | 'intermediate' | 'advanced';
export type KneeImpact = 'zero' | 'low' | 'medium' | 'high';
export type ReadinessZone = 'GREEN' | 'YELLOW' | 'RED';
export type BlockType = 'activation' | 'opl_main' | 'eur_complement' | 'knee_isometric';
export type OplExecutionMode = 'sj_pause' | 'cmj_dynamic';

export interface OplExecutionDecision {
  mode: OplExecutionMode;
  reasonKey:
    | 'knee_protection'
    | 'heavy_strength_strategy'
    | 'contrast_pape_strategy'
    | 'velocity_strategy'
    | 'deload_strategy'
    | 'beginner_calibration'
    | 'eur_strength_deficit'
    | 'eur_elastic_deficit'
    | 'eur_balanced_session_a'
    | 'eur_balanced_session_b';
  shortTag: string;
  reason: string;
}

export interface CatalogExercise {
  id?: string;
  slug: string;
  blockType: BlockType;
  eurProfile: EurProfile | 'all';
  equipment: EquipmentChoice;
  minLevel: ExperienceStage;
  kneeImpact: KneeImpact;
  rotationGroup: 'A' | 'B' | 'C';
  usesCamera: boolean;
  defaultSets: number;
  defaultReps: number;
  defaultRestSec: number;
  i18nKey: string;
  demoVideoUrl?: string | null;
}

export interface PrescribedBlockExercise {
  exercise: CatalogExercise;
  guideSlug?: string;
  name: string;
  cue: string;
  sets: number;
  reps: number;
  restSec: number;
  loadKg: number;
  isTimeSeconds?: boolean;
}

export type OplByEquipment = Partial<Record<'barbell' | 'dumbbells' | 'homemade', number>>;

export interface GeneratedWorkoutPlan {
  equipmentUsed: EquipmentChoice;
  kneePainScore: number;
  kneeStatus: 'normal' | 'caution' | 'blocked';
  kneeExplanation: string;
  checkinCmjCm: number | null;
  referenceCmjCm: number;
  readinessPct: number;
  readinessZone: ReadinessZone;
  foundationMode: boolean;
  eurRatio: number;
  eurProfile: EurProfile;
  stage: ExperienceStage;
  activeStrategy: AdaptiveStrategyCode;
  oplExecutionMode: OplExecutionMode;
  oplExecutionTag: string;
  oplExecutionReason: string;
  oplTargetHeightCm: number;
  velocityLossCutoffPct: number;
  contrastPairActive: boolean;
  prescribedOplKg: number;
  summaryReason: string;
  blocks: {
    activation: PrescribedBlockExercise[];
    oplMain: PrescribedBlockExercise | null;
    eurComplement: PrescribedBlockExercise | null;
    kneeIsometric: PrescribedBlockExercise | null;
  };
}

export interface OplAdjustmentResult {
  status: 'optimal' | 'too_light' | 'too_heavy' | 'foundation_locked';
  currentLoadKg: number;
  suggestedLoadKg: number;
  deltaKg: number;
  measuredHeightCm: number;
  message: string;
}

export const FALLBACK_EXERCISE_CATALOG: CatalogExercise[] = [
  { slug: 'ankle_hip_mobility_flow', blockType: 'activation', eurProfile: 'all', equipment: 'none', minLevel: 'beginner', kneeImpact: 'zero', rotationGroup: 'A', usesCamera: false, defaultSets: 1, defaultReps: 10, defaultRestSec: 30, i18nKey: 'ex.ankle_hip_mobility_flow' },
  { slug: 'submax_cmj_priming', blockType: 'activation', eurProfile: 'all', equipment: 'none', minLevel: 'beginner', kneeImpact: 'low', rotationGroup: 'A', usesCamera: false, defaultSets: 2, defaultReps: 4, defaultRestSec: 45, i18nKey: 'ex.submax_cmj_priming' },
  { slug: 'barbell_jump_squat', blockType: 'opl_main', eurProfile: 'all', equipment: 'barbell', minLevel: 'beginner', kneeImpact: 'medium', rotationGroup: 'A', usesCamera: true, defaultSets: 4, defaultReps: 5, defaultRestSec: 150, i18nKey: 'ex.barbell_jump_squat' },
  { slug: 'dumbbell_jump_squat', blockType: 'opl_main', eurProfile: 'all', equipment: 'dumbbells', minLevel: 'beginner', kneeImpact: 'medium', rotationGroup: 'A', usesCamera: true, defaultSets: 4, defaultReps: 5, defaultRestSec: 150, i18nKey: 'ex.dumbbell_jump_squat' },
  { slug: 'homemade_jump_squat', blockType: 'opl_main', eurProfile: 'all', equipment: 'homemade', minLevel: 'beginner', kneeImpact: 'medium', rotationGroup: 'A', usesCamera: true, defaultSets: 4, defaultReps: 5, defaultRestSec: 150, i18nKey: 'ex.homemade_jump_squat' },
  { slug: 'foundation_cmj_free', blockType: 'opl_main', eurProfile: 'all', equipment: 'none', minLevel: 'beginner', kneeImpact: 'low', rotationGroup: 'A', usesCamera: true, defaultSets: 4, defaultReps: 5, defaultRestSec: 120, i18nKey: 'ex.foundation_cmj_free' },
  { slug: 'pogo_jumps', blockType: 'eur_complement', eurProfile: 'elastic', equipment: 'none', minLevel: 'beginner', kneeImpact: 'medium', rotationGroup: 'A', usesCamera: false, defaultSets: 3, defaultReps: 8, defaultRestSec: 90, i18nKey: 'ex.pogo_jumps' },
  { slug: 'drop_jump_low_step', blockType: 'eur_complement', eurProfile: 'elastic', equipment: 'none', minLevel: 'intermediate', kneeImpact: 'high', rotationGroup: 'B', usesCamera: true, defaultSets: 3, defaultReps: 4, defaultRestSec: 120, i18nKey: 'ex.drop_jump_low_step' },
  { slug: 'continuous_rebound_cmj', blockType: 'eur_complement', eurProfile: 'elastic', equipment: 'none', minLevel: 'intermediate', kneeImpact: 'high', rotationGroup: 'C', usesCamera: true, defaultSets: 3, defaultReps: 4, defaultRestSec: 120, i18nKey: 'ex.continuous_rebound_cmj' },
  { slug: 'max_free_cmj_pape', blockType: 'eur_complement', eurProfile: 'balanced', equipment: 'none', minLevel: 'beginner', kneeImpact: 'medium', rotationGroup: 'A', usesCamera: true, defaultSets: 3, defaultReps: 4, defaultRestSec: 120, i18nKey: 'ex.max_free_cmj_pape' },
  { slug: 'approach_vertical_jump', blockType: 'eur_complement', eurProfile: 'balanced', equipment: 'none', minLevel: 'intermediate', kneeImpact: 'high', rotationGroup: 'B', usesCamera: true, defaultSets: 3, defaultReps: 4, defaultRestSec: 120, i18nKey: 'ex.approach_vertical_jump' },
  { slug: 'squat_jump_pause_2s', blockType: 'eur_complement', eurProfile: 'strength', equipment: 'none', minLevel: 'beginner', kneeImpact: 'low', rotationGroup: 'A', usesCamera: true, defaultSets: 3, defaultReps: 5, defaultRestSec: 120, i18nKey: 'ex.squat_jump_pause_2s' },
  { slug: 'split_squat_jump', blockType: 'eur_complement', eurProfile: 'strength', equipment: 'none', minLevel: 'intermediate', kneeImpact: 'medium', rotationGroup: 'B', usesCamera: false, defaultSets: 3, defaultReps: 4, defaultRestSec: 120, i18nKey: 'ex.split_squat_jump' },
  { slug: 'wall_sit_iso_60', blockType: 'knee_isometric', eurProfile: 'all', equipment: 'none', minLevel: 'beginner', kneeImpact: 'zero', rotationGroup: 'A', usesCamera: false, defaultSets: 3, defaultReps: 45, defaultRestSec: 90, i18nKey: 'ex.wall_sit_iso_60' },
];

const LEVEL_RANK: Record<ExperienceStage, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

const IMPACT_RANK: Record<KneeImpact, number> = {
  zero: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export function classifyEurProfile(eur: number): EurProfile {
  if (eur > 0 && eur < 1.1) return 'elastic';
  if (eur > 1.2) return 'strength';
  return 'balanced';
}

export function classifyExperienceStage(completedSessionsCount: number): ExperienceStage {
  if (completedSessionsCount < 6) return 'beginner';
  if (completedSessionsCount < 20) return 'intermediate';
  return 'advanced';
}

/**
 * Matriz fisiológica específica (sem prescrição genérica) para definir quando o Bloco Principal OPL
 * é executado SEM contramovimento (Squat Jump · Pausa 2s a 90°) ou COM contramovimento (Jump Squat dinâmico):
 *
 * 1. Proteção do tendão patelar (dor 4–6/10 ou estratégia tendon_rebuild) → SJ Pausa 2s (elimina frenagem excêntrica brusca com carga)
 * 2. Estratégia adaptativa ativa:
 *    - opl_heavy_strength → SJ Pausa 2s (força concêntrica pura / RFD saindo do zero)
 *    - contrast_pape      → SJ Pausa 2s (máximo recrutamento concêntrico antes dos 2 CMJ livres no descanso)
 *    - opl_light_velocity → CMJ Dinâmico (alta velocidade e aproveitamento do CAE)
 *    - deload_supercomp   → CMJ Dinâmico (polimento elástico e supercompensação)
 * 3. Fase de calibração técnica (iniciante, sessões 1–5) → SJ Pausa 2s (padroniza profundidade a 90° e carga ótima)
 * 4. Perfil biomecânico EUR (opl_standard, sessões ≥ 6):
 *    - EUR > 1.20 (strength) → SJ Pausa 2s (corrige déficit de força concêntrica pura)
 *    - EUR < 1.10 (elastic)  → CMJ Dinâmico (ativa ciclo alongamento-encurtamento / retorno elástico)
 *    - EUR 1.10–1.20 (balanced) → Alternância ondulatória A/B (Par: SJ Pausa 2s · Ímpar: CMJ Dinâmico)
 */
export function resolveOplExecutionMode(params: {
  kneeStatus: 'normal' | 'caution' | 'blocked';
  activeStrategy: AdaptiveStrategyCode;
  stage: ExperienceStage;
  eurProfile: EurProfile;
  eurRatio: number;
  completedSessionsCount: number;
  language: SupportedLanguage;
}): OplExecutionDecision {
  const {
    kneeStatus,
    activeStrategy,
    stage,
    eurProfile,
    eurRatio,
    completedSessionsCount,
    language,
  } = params;
  const msg = getEngineMessagesCopy(language);
  const sjTag = msg.sjTag;
  const cmjTag = msg.cmjTag;

  if (kneeStatus === 'caution' || activeStrategy === 'tendon_rebuild') {
    return {
      mode: 'sj_pause',
      reasonKey: 'knee_protection',
      shortTag: sjTag,
      reason: msg.oplReasons.knee_protection,
    };
  }

  if (activeStrategy === 'opl_heavy_strength') {
    return {
      mode: 'sj_pause',
      reasonKey: 'heavy_strength_strategy',
      shortTag: sjTag,
      reason: msg.oplReasons.heavy_strength_strategy,
    };
  }

  if (activeStrategy === 'contrast_pape') {
    return {
      mode: 'sj_pause',
      reasonKey: 'contrast_pape_strategy',
      shortTag: sjTag,
      reason: msg.oplReasons.contrast_pape_strategy,
    };
  }

  if (activeStrategy === 'opl_light_velocity') {
    return {
      mode: 'cmj_dynamic',
      reasonKey: 'velocity_strategy',
      shortTag: cmjTag,
      reason: msg.oplReasons.velocity_strategy,
    };
  }

  if (activeStrategy === 'deload_supercomp') {
    return {
      mode: 'cmj_dynamic',
      reasonKey: 'deload_strategy',
      shortTag: cmjTag,
      reason: msg.oplReasons.deload_strategy,
    };
  }

  if (stage === 'beginner') {
    return {
      mode: 'sj_pause',
      reasonKey: 'beginner_calibration',
      shortTag: sjTag,
      reason: msg.oplReasons.beginner_calibration,
    };
  }

  if (eurProfile === 'strength') {
    return {
      mode: 'sj_pause',
      reasonKey: 'eur_strength_deficit',
      shortTag: sjTag,
      reason: fmt(msg.oplReasons.eur_strength_deficit, { eur: eurRatio.toFixed(2) }),
    };
  }

  if (eurProfile === 'elastic') {
    return {
      mode: 'cmj_dynamic',
      reasonKey: 'eur_elastic_deficit',
      shortTag: cmjTag,
      reason: fmt(msg.oplReasons.eur_elastic_deficit, { eur: eurRatio.toFixed(2) }),
    };
  }

  if (completedSessionsCount % 2 === 0) {
    return {
      mode: 'sj_pause',
      reasonKey: 'eur_balanced_session_a',
      shortTag: sjTag,
      reason: msg.oplReasons.eur_balanced_session_a,
    };
  }

  return {
    mode: 'cmj_dynamic',
    reasonKey: 'eur_balanced_session_b',
    shortTag: cmjTag,
    reason: msg.oplReasons.eur_balanced_session_b,
  };
}

export function estimateInitialOplKg(weightKg: number, equipment: EquipmentChoice): number {
  const safeWeight = weightKg > 35 ? weightKg : 75;
  const pct = equipment === 'homemade' ? 0.15 : 0.2;
  const step = equipment === 'homemade' ? 1 : 2;
  const raw = safeWeight * pct;
  const rounded = Math.round(raw / step) * step;
  const minKg = equipment === 'homemade' ? 4 : 6;
  const maxKg = equipment === 'homemade' ? 20 : 60;
  return Math.max(minKg, Math.min(maxKg, rounded));
}

/**
 * Fórmula Biomecânica Carga–Altura (Interpolação Linear para alvo ~20 cm):
 * L_novo = L_atual * (H0 - 20) / (H0 - H_atual)
 */
export function calculateRealtimeOplAdjustment(params: {
  unloadedCmjCm: number;
  currentLoadKg: number;
  measuredJumpCm: number;
  equipment: EquipmentChoice;
  activeStrategy?: AdaptiveStrategyCode;
  consecutiveOutOfZoneSets?: number;
  cameraFps?: number;
  language?: SupportedLanguage;
}): OplAdjustmentResult {
  const {
    unloadedCmjCm,
    currentLoadKg,
    measuredJumpCm,
    equipment,
    activeStrategy = 'opl_standard',
    consecutiveOutOfZoneSets = 1,
    cameraFps = 30,
    language = 'pt',
  } = params;
  const msg = getEngineMessagesCopy(language).oplAdjust;
  const overrides = STRATEGY_OVERRIDES_MAP[activeStrategy] || STRATEGY_OVERRIDES_MAP.opl_standard;
  const targetMin = overrides.targetOplHeightMinCm;
  const targetMax = overrides.targetOplHeightMaxCm;
  const targetMid = Math.round(((targetMin + targetMax) / 2) * 10) / 10;

  if (unloadedCmjCm < 24 || currentLoadKg <= 0) {
    return {
      status: 'foundation_locked',
      currentLoadKg: 0,
      suggestedLoadKg: 0,
      deltaKg: 0,
      measuredHeightCm: measuredJumpCm,
      message: msg.foundationLocked,
    };
  }

  const deviationFromZone =
    measuredJumpCm > targetMax
      ? measuredJumpCm - targetMax
      : measuredJumpCm < targetMin
      ? targetMin - measuredJumpCm
      : 0;
  const noiseGuardCm = cameraFps >= 60 ? 1.8 : 3.0;

  if (
    (measuredJumpCm >= targetMin && measuredJumpCm <= targetMax) ||
    (deviationFromZone <= noiseGuardCm && consecutiveOutOfZoneSets < 2)
  ) {
    return {
      status: 'optimal',
      currentLoadKg,
      suggestedLoadKg: currentLoadKg,
      deltaKg: 0,
      measuredHeightCm: measuredJumpCm,
      message:
        deviationFromZone > 0
          ? fmt(msg.optimalVariance, {
              cm: measuredJumpCm.toFixed(1),
              fps: cameraFps,
              kg: currentLoadKg,
            })
          : fmt(msg.optimalPerfect, {
              cm: measuredJumpCm.toFixed(1),
              kg: currentLoadKg,
            }),
    };
  }

  const step = equipment === 'homemade' ? 1 : 2;
  const denom = Math.max(3, unloadedCmjCm - measuredJumpCm);
  const rawNewLoad = currentLoadKg * ((unloadedCmjCm - targetMid) / denom);
  let rawDelta = rawNewLoad - currentLoadKg;

  rawDelta = Math.max(-6, Math.min(6, rawDelta));
  let roundedDelta = Math.round(rawDelta / step) * step;

  if (roundedDelta === 0) {
    roundedDelta = measuredJumpCm > targetMax ? step : -step;
  }

  const minLoad = equipment === 'homemade' ? 2 : 4;
  const maxLoad = equipment === 'homemade' ? 24 : 90;
  const suggestedLoadKg = Math.max(minLoad, Math.min(maxLoad, currentLoadKg + roundedDelta));
  const finalDelta = suggestedLoadKg - currentLoadKg;

  if (measuredJumpCm > targetMax) {
    return {
      status: 'too_light',
      currentLoadKg,
      suggestedLoadKg,
      deltaKg: finalDelta,
      measuredHeightCm: measuredJumpCm,
      message: fmt(msg.tooLight, {
        cm: measuredJumpCm.toFixed(1),
        delta: Math.abs(finalDelta),
        nextKg: suggestedLoadKg,
      }),
    };
  }

  return {
    status: 'too_heavy',
    currentLoadKg,
    suggestedLoadKg,
    deltaKg: finalDelta,
    measuredHeightCm: measuredJumpCm,
    message: fmt(msg.tooHeavy, {
      cm: measuredJumpCm.toFixed(1),
      delta: finalDelta,
      nextKg: suggestedLoadKg,
    }),
  };
}

/**
 * Carga para começar a PRÓXIMA sessão a partir da última medição da câmera.
 * Mesma interpolação carga–altura do ajuste em tempo real, mas sem o limite de ±6 kg por série:
 * dentro da sessão a carga sobe aos poucos; a sessão seguinte já começa na carga que a medição indica.
 * Trava de segurança: nunca mais que o dobro nem menos que a metade da carga medida.
 */
export function estimateNextSessionOplKg(params: {
  unloadedCmjCm: number;
  measuredLoadKg: number;
  measuredJumpCm: number;
  equipment: EquipmentChoice;
  activeStrategy?: AdaptiveStrategyCode;
}): number {
  const { unloadedCmjCm, measuredLoadKg, measuredJumpCm, equipment, activeStrategy = 'opl_standard' } = params;
  if (unloadedCmjCm < 24 || measuredLoadKg <= 0 || measuredJumpCm <= 0) return measuredLoadKg;
  const overrides = STRATEGY_OVERRIDES_MAP[activeStrategy] || STRATEGY_OVERRIDES_MAP.opl_standard;
  if (measuredJumpCm >= overrides.targetOplHeightMinCm && measuredJumpCm <= overrides.targetOplHeightMaxCm) {
    return measuredLoadKg;
  }
  const targetMid = (overrides.targetOplHeightMinCm + overrides.targetOplHeightMaxCm) / 2;
  const denom = Math.max(3, unloadedCmjCm - measuredJumpCm);
  const raw = measuredLoadKg * ((unloadedCmjCm - targetMid) / denom);
  const bounded = Math.max(measuredLoadKg * 0.5, Math.min(measuredLoadKg * 2, raw));
  const step = equipment === 'homemade' ? 1 : 2;
  const minLoad = equipment === 'homemade' ? 2 : 4;
  const maxLoad = equipment === 'homemade' ? 24 : 90;
  return Math.max(minLoad, Math.min(maxLoad, Math.round(bounded / step) * step));
}

function getExerciseText(slug: string, lang: SupportedLanguage): { name: string; cue: string } {
  const dict = EXERCISE_CATALOG_TRANSLATIONS[lang] || EXERCISE_CATALOG_TRANSLATIONS.en;
  if (!(slug in dict)) return { name: slug, cue: '' };
  const entry = dict[slug as ExerciseSlug];
  return { name: entry.name, cue: entry.cue };
}

export function generateIntelligentWorkoutPlan(input: {
  catalog: CatalogExercise[];
  equipmentUsed: EquipmentChoice;
  kneePainScore: number;
  checkinCmjCm: number | null;
  referenceCmjCm: number;
  eurRatio: number;
  weightKg: number;
  calibratedOplKg?: number;
  oplByEquipment?: OplByEquipment;
  completedSessionsCount: number;
  lastComplementSlug?: string | null;
  activeStrategy?: AdaptiveStrategyCode;
  language?: SupportedLanguage;
}): GeneratedWorkoutPlan {
  const {
    catalog,
    equipmentUsed,
    kneePainScore,
    checkinCmjCm,
    referenceCmjCm,
    eurRatio,
    weightKg,
    calibratedOplKg,
    oplByEquipment,
    completedSessionsCount,
    lastComplementSlug,
    activeStrategy = 'opl_standard',
    language = 'pt',
  } = input;

  const notes = getEngineMessagesCopy(language).sessionNotes;
  const strategyOverrides =
    STRATEGY_OVERRIDES_MAP[activeStrategy] || STRATEGY_OVERRIDES_MAP.opl_standard;
  const safeCatalog = catalog.length > 0 ? catalog : FALLBACK_EXERCISE_CATALOG;

  const safeRef = referenceCmjCm > 0 ? referenceCmjCm : Math.max(checkinCmjCm || 0, 30);
  const effectiveCmjForCalc = checkinCmjCm && checkinCmjCm > 0 ? checkinCmjCm : safeRef;
  const rawReadinessPct =
    checkinCmjCm && checkinCmjCm > 0
      ? Math.round((checkinCmjCm / safeRef) * 1000) / 10
      : 100;
  // Teto visual realista de 110% (evita exibir números irreais como 172% se a base antiga era baixa)
  const readinessPct = Math.min(110, Math.max(50, rawReadinessPct));

  let readinessZone: ReadinessZone = 'GREEN';
  if (readinessPct < 88) readinessZone = 'RED';
  else if (readinessPct < 95) readinessZone = 'YELLOW';

  const kneeStatus: 'normal' | 'caution' | 'blocked' =
    kneePainScore >= 7 ? 'blocked' : kneePainScore >= 4 ? 'caution' : 'normal';

  const foundationMode = effectiveCmjForCalc < 24 || safeRef < 24;
  const eurProfile = classifyEurProfile(eurRatio || 1.12);
  const stage = classifyExperienceStage(completedSessionsCount);
  const oplTargetHeightCm = Math.round(
    (strategyOverrides.targetOplHeightMinCm + strategyOverrides.targetOplHeightMaxCm) / 2
  );
  const oplDecision = resolveOplExecutionMode({
    kneeStatus,
    activeStrategy,
    stage,
    eurProfile,
    eurRatio: eurRatio || 1.12,
    completedSessionsCount,
    language,
  });

  // OPL separado por equipamento (ex: 30 kg de barra nunca vai para a mochila caseira!)
  const equipKey =
    equipmentUsed === 'barbell' || equipmentUsed === 'dumbbells' || equipmentUsed === 'homemade'
      ? equipmentUsed
      : null;
  const specificEquipOpl = equipKey && oplByEquipment ? oplByEquipment[equipKey] : undefined;
  const maxEquipLoad = equipmentUsed === 'homemade' ? 24 : 90;

  const baseOplKg =
    foundationMode || equipmentUsed === 'none'
      ? 0
      : specificEquipOpl && specificEquipOpl > 0
      ? Math.min(maxEquipLoad, specificEquipOpl)
      : calibratedOplKg && calibratedOplKg > 0 && equipmentUsed !== 'homemade'
      ? Math.min(maxEquipLoad, calibratedOplKg)
      : estimateInitialOplKg(weightKg, equipmentUsed);

  const maxAllowedImpact: KneeImpact =
    kneeStatus === 'blocked' || readinessZone === 'RED'
      ? 'zero'
      : kneeStatus === 'caution' || strategyOverrides.forceIsometrics
      ? 'medium'
      : 'high';

  const pickBySlug = (slug: string) => safeCatalog.find((e) => e.slug === slug);

  // 1. Ativação
  const activation: PrescribedBlockExercise[] = [];
  const mob = pickBySlug('ankle_hip_mobility_flow');
  if (mob) {
    const txt = getExerciseText(mob.slug, language);
    activation.push({ exercise: mob, ...txt, sets: 1, reps: 10, restSec: 30, loadKg: 0 });
  }
  if (IMPACT_RANK[maxAllowedImpact] >= IMPACT_RANK.low) {
    const prime = pickBySlug('submax_cmj_priming');
    if (prime) {
      const txt = getExerciseText(prime.slug, language);
      activation.push({
        exercise: prime,
        ...txt,
        sets: kneeStatus === 'caution' ? 1 : 2,
        reps: 4,
        restSec: 45,
        loadKg: 0,
      });
    }
  }

  // 2. Isometria Patelar (obrigatória se dor >= 4, Zona Vermelha ou estratégia tendon_rebuild)
  let kneeIsometric: PrescribedBlockExercise | null = null;
  if (kneeStatus !== 'normal' || readinessZone === 'RED' || strategyOverrides.forceIsometrics) {
    const iso = pickBySlug('wall_sit_iso_60');
    if (iso) {
      const txt = getExerciseText(iso.slug, language);
      kneeIsometric = {
        exercise: iso,
        ...txt,
        sets: kneeStatus === 'blocked' || readinessZone === 'RED' ? 4 : 3,
        reps: 45,
        restSec: kneeStatus === 'blocked' ? 120 : 90,
        loadKg: 0,
        isTimeSeconds: true,
      };
    }
  }

  // Se dor >= 7 ou Zona Vermelha → Bloqueio Protetor (zero saltos!)
  if (kneeStatus === 'blocked' || readinessZone === 'RED') {
    const kneeExplanation =
      kneeStatus === 'blocked'
        ? notes.kneeBlockedPain
        : fmt(notes.kneeBlockedRed, { pct: readinessPct });

    return {
      equipmentUsed,
      kneePainScore,
      kneeStatus,
      kneeExplanation,
      checkinCmjCm,
      referenceCmjCm: safeRef,
      readinessPct,
      readinessZone,
      foundationMode,
      eurRatio: eurRatio || 1.12,
      eurProfile,
      stage,
      activeStrategy,
      oplExecutionMode: oplDecision.mode,
      oplExecutionTag: oplDecision.shortTag,
      oplExecutionReason: oplDecision.reason,
      oplTargetHeightCm,
      velocityLossCutoffPct: strategyOverrides.velocityLossCutoffPct,
      contrastPairActive: false,
      prescribedOplKg: 0,
      summaryReason: kneeExplanation,
      blocks: {
        activation,
        oplMain: null,
        eurComplement: null,
        kneeIsometric,
      },
    };
  }

  // 3. Bloco Principal OPL (ou Modo Fundação < 24 cm / sem equipamento)
  const oplSlug =
    foundationMode || equipmentUsed === 'none'
      ? 'foundation_cmj_free'
      : equipmentUsed === 'barbell'
      ? 'barbell_jump_squat'
      : equipmentUsed === 'homemade'
      ? 'homemade_jump_squat'
      : 'dumbbell_jump_squat';

  const isSjPauseOpl = !foundationMode && equipmentUsed !== 'none' && oplDecision.mode === 'sj_pause';
  const oplGuideSlug = isSjPauseOpl
    ? equipmentUsed === 'barbell'
      ? 'barbell_squat_jump_pause'
      : equipmentUsed === 'homemade'
      ? 'homemade_squat_jump_pause'
      : 'dumbbell_squat_jump_pause'
    : oplSlug;

  const oplEx = pickBySlug(oplSlug) || safeCatalog.find((e) => e.blockType === 'opl_main')!;
  let oplSets = stage === 'beginner' ? 3 : stage === 'intermediate' ? 4 : 5;
  oplSets = Math.max(2, Math.round(oplSets * strategyOverrides.volumeMultiplier));
  const oplReps = stage === 'beginner' ? 4 : 5;
  if (readinessZone === 'YELLOW') oplSets = Math.max(2, oplSets - 1);
  if (kneeStatus === 'caution') oplSets = Math.max(2, oplSets - 1);

  const oplTxt = getExerciseText(oplGuideSlug, language);
  const oplMain: PrescribedBlockExercise = {
    exercise: oplEx,
    guideSlug: oplGuideSlug,
    ...oplTxt,
    sets: oplSets,
    reps: oplReps,
    restSec: oplEx.defaultRestSec,
    loadKg: baseOplKg,
  };

  // 4. Bloco Complementar pelo Perfil EUR (ou forçado pela estratégia ativa!) + Nível + Impacto + Rotação A/B/C
  const targetCompEur = strategyOverrides.forcedComplementEur || eurProfile;
  const eligibleComplements = safeCatalog.filter(
    (ex) =>
      ex.blockType === 'eur_complement' &&
      ex.eurProfile === targetCompEur &&
      LEVEL_RANK[ex.minLevel] <= LEVEL_RANK[stage] &&
      IMPACT_RANK[ex.kneeImpact] <= IMPACT_RANK[maxAllowedImpact]
  );

  let chosenComp: CatalogExercise | null = null;
  if (eligibleComplements.length > 0) {
    // Rotação: percorre TODAS as opções elegíveis em ordem fixa (grupo A → B → C), começando
    // pela seguinte à da última sessão. Com 3 opções: A, B, C, A, B, C…
    const ordered = [...eligibleComplements].sort(
      (a, b) => (a.rotationGroup || 'A').localeCompare(b.rotationGroup || 'A') || a.slug.localeCompare(b.slug)
    );
    const lastIdx = ordered.findIndex((e) => e.slug === lastComplementSlug);
    chosenComp = ordered[(lastIdx + 1) % ordered.length];
  }

  let eurComplement: PrescribedBlockExercise | null = null;
  if (chosenComp) {
    let compSets = stage === 'beginner' ? 2 : 3;
    compSets = Math.max(1, Math.round(compSets * strategyOverrides.volumeMultiplier));
    if (readinessZone === 'YELLOW' || kneeStatus === 'caution') {
      compSets = Math.max(1, compSets - 1);
    }
    const compTxt = getExerciseText(chosenComp.slug, language);
    eurComplement = {
      exercise: chosenComp,
      ...compTxt,
      sets: compSets,
      reps: chosenComp.defaultReps,
      restSec: chosenComp.defaultRestSec,
      loadKg: 0,
    };
  }

  const kneeExplanation =
    kneeStatus === 'caution' ? notes.kneeCaution : notes.kneeNormal;

  const summaryReason = foundationMode
    ? notes.summaryFoundation
    : readinessZone === 'YELLOW'
    ? fmt(notes.summaryYellow, { pct: readinessPct, kg: baseOplKg })
    : fmt(notes.summaryGreen, {
        pct: readinessPct,
        kg: baseOplKg,
        eur: eurRatio.toFixed(2),
      });

  return {
    equipmentUsed,
    kneePainScore,
    kneeStatus,
    kneeExplanation,
    checkinCmjCm,
    referenceCmjCm: safeRef,
    readinessPct,
    readinessZone,
    foundationMode,
    eurRatio: eurRatio || 1.12,
    eurProfile,
    stage,
    activeStrategy,
    oplExecutionMode: oplDecision.mode,
    oplExecutionTag: oplDecision.shortTag,
    oplExecutionReason: oplDecision.reason,
    oplTargetHeightCm,
    velocityLossCutoffPct: strategyOverrides.velocityLossCutoffPct,
    contrastPairActive: Boolean(strategyOverrides.contrastPairActive && !foundationMode),
    prescribedOplKg: baseOplKg,
    summaryReason,
    blocks: {
      activation,
      oplMain,
      eurComplement,
      kneeIsometric,
    },
  };
}
