import { supabase, isSupabaseConfigured } from './supabaseClient';
import { EurProfile, ExperienceStage, classifyEurProfile } from './trainingEngine';
import { OfficialEvaluationRecord, getLocalDateIso } from './trainingSupabaseService';
import { SupportedLanguage } from '../locales/appTranslations';

export type AdaptiveStrategyCode =
  | 'opl_standard'
  | 'opl_heavy_strength'
  | 'opl_light_velocity'
  | 'contrast_pape'
  | 'deload_supercomp'
  | 'tendon_rebuild';

export type AdaptationOutcome = 'responder' | 'plateau' | 'regressed';

export type RootCauseCode =
  | 'progressing_well'
  | 'low_adherence'
  | 'underloaded_opl'
  | 'overloaded_slow_opl'
  | 'hidden_cns_overreaching'
  | 'tendon_inhibition'
  | 'neural_accommodation_strength'
  | 'neural_accommodation_elastic'
  | 'neural_accommodation_balanced';

export interface StrategyOverrides {
  targetOplHeightMinCm: number;
  targetOplHeightMaxCm: number;
  volumeMultiplier: number;
  velocityLossCutoffPct: number;
  forceIsometrics: boolean;
  forcedComplementEur?: EurProfile;
  contrastPairActive?: boolean;
  durationDays?: number | null; // ex: 10 dias para deload_supercomp
}

export interface MonthlyForensicAuditResult {
  previousStrategy: AdaptiveStrategyCode;
  nextStrategy: AdaptiveStrategyCode;
  strategyOverrides: StrategyOverrides;
  strategyExpiresAt: string | null;
  outcome: AdaptationOutcome;
  rootCauseCode: RootCauseCode;
  isMicroAudit?: boolean;
  collectiveRankingUsed?: boolean;
  cmjStartCm: number;
  cmjEndCm: number;
  cmjDeltaCm: number;
  sjDeltaCm: number;
  eurProfile: EurProfile;
  metrics: {
    sessionsCompleted: number;
    totalSetsAnalyzed: number;
    avgReadinessPct: number;
    avgKneePain: number;
    pctSetsInOplZone: number;
    pctSetsTooLight: number;
    pctSetsTooHeavy: number;
    pctSetsStoppedFatigue: number;
    pctAdjustmentsRejected: number;
    avgDaysBetweenSessions: number;
  };
  headline: string;
  explanation: string;
}

export const STRATEGY_OVERRIDES_MAP: Record<AdaptiveStrategyCode, StrategyOverrides> = {
  opl_standard: {
    targetOplHeightMinCm: 18.5,
    targetOplHeightMaxCm: 21.5,
    volumeMultiplier: 1.0,
    velocityLossCutoffPct: 10,
    forceIsometrics: false,
    contrastPairActive: false,
    durationDays: null,
  },
  opl_heavy_strength: {
    targetOplHeightMinCm: 15.5,
    targetOplHeightMaxCm: 18.5,
    volumeMultiplier: 1.0,
    velocityLossCutoffPct: 10,
    forceIsometrics: false,
    forcedComplementEur: 'strength',
    contrastPairActive: false,
    durationDays: 30,
  },
  opl_light_velocity: {
    targetOplHeightMinCm: 22.0,
    targetOplHeightMaxCm: 25.5,
    volumeMultiplier: 0.9,
    velocityLossCutoffPct: 8,
    forceIsometrics: false,
    forcedComplementEur: 'elastic',
    contrastPairActive: false,
    durationDays: 30,
  },
  contrast_pape: {
    targetOplHeightMinCm: 18.5,
    targetOplHeightMaxCm: 21.5,
    volumeMultiplier: 1.0,
    velocityLossCutoffPct: 10,
    forceIsometrics: false,
    forcedComplementEur: 'balanced',
    contrastPairActive: true,
    durationDays: 30,
  },
  deload_supercomp: {
    targetOplHeightMinCm: 20.0,
    targetOplHeightMaxCm: 23.0,
    volumeMultiplier: 0.6,
    velocityLossCutoffPct: 7,
    forceIsometrics: false,
    contrastPairActive: false,
    durationDays: 10, // Expira automaticamente após 10 dias!
  },
  tendon_rebuild: {
    targetOplHeightMinCm: 20.0,
    targetOplHeightMaxCm: 23.0,
    volumeMultiplier: 0.65,
    velocityLossCutoffPct: 8,
    forceIsometrics: true,
    contrastPairActive: false,
    durationDays: 14, // Expira após 14 dias
  },
};

export interface RawSessionTelemetry {
  started_at: string;
  readiness_pct: number | null;
  readiness_zone: string | null;
  knee_pain_score: number | null;
  checkin_cmj_cm?: number | null;
}

export interface RawSetTelemetry {
  block_type: string;
  load_kg: number;
  best_jump_cm: number | null;
  velocity_loss_pct: number | null;
  stopped_by_fatigue: boolean;
  adjustment_accepted: boolean | null;
  has_manual_reps?: boolean;
}

export interface CollectiveRankingRow {
  strategy: AdaptiveStrategyCode;
  sample_size: number;
  avg_cmj_gain_cm: number;
  responder_rate_pct: number;
}

export function getStrategyDisplayName(
  code: AdaptiveStrategyCode,
  lang: SupportedLanguage = 'pt'
): string {
  const isPt = lang === 'pt';
  const map: Record<AdaptiveStrategyCode, [string, string]> = {
    opl_standard: ['OPL Padrão (~20 cm)', 'Standard OPL (~20 cm)'],
    opl_heavy_strength: ['OPL Força Pesada (15.5–18.5 cm)', 'Heavy Strength OPL (15.5–18.5 cm)'],
    opl_light_velocity: ['OPL Sobrevelocidade (22–25.5 cm)', 'High-Velocity OPL (22–25.5 cm)'],
    contrast_pape: ['Contraste PAPE (OPL + Salto Livre)', 'PAPE Contrast (OPL + Max CMJ)'],
    deload_supercomp: ['Deload de Supercompensação (10d)', 'Supercompensation Deload (10d)'],
    tendon_rebuild: ['Reconstrução Tendínea (14d)', 'Tendon Rebuild (14d)'],
  };
  return isPt ? map[code][0] : map[code][1];
}

function calcAttemptStdDev(attempts: number[]): number {
  const valid = attempts.filter((v) => typeof v === 'number' && v > 0);
  if (valid.length < 2) return 0;
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  const variance = valid.reduce((sum, v) => sum + (v - mean) ** 2, 0) / valid.length;
  return Math.sqrt(variance);
}

/**
 * Núcleo Forense Determinístico:
 * Ingere TODAS as sessões concluídas, séries medidas por câmera (excluindo manuais),
 * aceitação de ajustes, dor e prontidão real desde a última avaliação.
 */
export function evaluateMonthlyForensicData(input: {
  previousStrategy: AdaptiveStrategyCode;
  pastFailedStrategies: AdaptiveStrategyCode[];
  collectiveRanking?: CollectiveRankingRow[];
  stage?: ExperienceStage;
  prevEval: OfficialEvaluationRecord;
  currEval: OfficialEvaluationRecord;
  sessions: RawSessionTelemetry[];
  sets: RawSetTelemetry[];
  isMicroAudit?: boolean;
  language?: SupportedLanguage;
}): MonthlyForensicAuditResult {
  const {
    previousStrategy,
    pastFailedStrategies,
    collectiveRanking = [],
    stage = 'intermediate',
    prevEval,
    currEval,
    sessions,
    sets,
    isMicroAudit = false,
    language = 'pt',
  } = input;
  const isPt = language === 'pt';

  const cmjDeltaCm = Math.round((currEval.cmjBestCm - prevEval.cmjBestCm) * 10) / 10;
  const sjDeltaCm = Math.round((currEval.sjBestCm - prevEval.sjBestCm) * 10) / 10;
  const eurProfile = classifyEurProfile(currEval.eurRatio);

  // Limiar dinâmico de ganho real: considera nível do atleta + piso de ruído das tentativas (1.5 * DP)
  const levelGainFloor = stage === 'beginner' ? 1.4 : stage === 'advanced' ? 0.6 : 1.0;
  const measurementNoise = Math.max(
    calcAttemptStdDev(prevEval.cmjAttemptsCm || []),
    calcAttemptStdDev(currEval.cmjAttemptsCm || [])
  );
  const meaningfulGainThreshold = Math.min(2.2, Math.max(levelGainFloor, measurementNoise * 1.5));

  const sessionsCompleted = sessions.length;
  // Usa apenas sessões com check-in real (nunca sessões onde check-in foi pulado)
  const readinessVals = sessions
    .filter((s) => s.checkin_cmj_cm == null || Number(s.checkin_cmj_cm) > 0)
    .map((s) => (s.readiness_pct != null ? Number(s.readiness_pct) : null))
    .filter((v): v is number => v !== null && v > 0);
  const avgReadinessPct =
    readinessVals.length > 0
      ? Math.round((readinessVals.reduce((a, b) => a + b, 0) / readinessVals.length) * 10) / 10
      : 97;

  const painVals = sessions.map((s) => Number(s.knee_pain_score ?? 0));
  const avgKneePain =
    painVals.length > 0
      ? Math.round((painVals.reduce((a, b) => a + b, 0) / painVals.length) * 100) / 100
      : 0;

  let avgDaysBetweenSessions = 3;
  if (sessions.length >= 2) {
    const sortedMs = sessions
      .map((s) => new Date(s.started_at).getTime())
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b);
    if (sortedMs.length >= 2) {
      let sumDays = 0;
      for (let i = 1; i < sortedMs.length; i++) {
        sumDays += (sortedMs[i] - sortedMs[i - 1]) / (1000 * 60 * 60 * 24);
      }
      avgDaysBetweenSessions = Math.round((sumDays / (sortedMs.length - 1)) * 10) / 10;
    }
  }

  // Exclui séries com repetições manuais inventadas da análise forense
  const cleanSets = sets.filter((s) => !s.has_manual_reps);
  const prevOverrides = STRATEGY_OVERRIDES_MAP[previousStrategy] || STRATEGY_OVERRIDES_MAP.opl_standard;
  const oplSets = cleanSets.filter((s) => s.block_type === 'opl_main' && s.best_jump_cm != null);
  const totalSetsAnalyzed = cleanSets.length;

  const inZoneCount = oplSets.filter(
    (s) =>
      (s.best_jump_cm ?? 0) >= prevOverrides.targetOplHeightMinCm &&
      (s.best_jump_cm ?? 0) <= prevOverrides.targetOplHeightMaxCm
  ).length;
  const tooLightCount = oplSets.filter(
    (s) => (s.best_jump_cm ?? 0) > prevOverrides.targetOplHeightMaxCm + 0.5
  ).length;
  const tooHeavyCount = oplSets.filter(
    (s) => (s.best_jump_cm ?? 0) < prevOverrides.targetOplHeightMinCm - 0.5
  ).length;
  const fatigueStoppedCount = cleanSets.filter((s) => s.stopped_by_fatigue).length;

  const offeredAdjSets = oplSets.filter((s) => s.adjustment_accepted !== null);
  const rejectedAdjCount = offeredAdjSets.filter((s) => s.adjustment_accepted === false).length;

  const pctSetsInOplZone =
    oplSets.length > 0 ? Math.round((inZoneCount / oplSets.length) * 1000) / 10 : 100;
  const pctSetsTooLight =
    oplSets.length > 0 ? Math.round((tooLightCount / oplSets.length) * 1000) / 10 : 0;
  const pctSetsTooHeavy =
    oplSets.length > 0 ? Math.round((tooHeavyCount / oplSets.length) * 1000) / 10 : 0;
  const pctSetsStoppedFatigue =
    totalSetsAnalyzed > 0 ? Math.round((fatigueStoppedCount / totalSetsAnalyzed) * 1000) / 10 : 0;
  const pctAdjustmentsRejected =
    offeredAdjSets.length > 0 ? Math.round((rejectedAdjCount / offeredAdjSets.length) * 1000) / 10 : 0;

  const outcome: AdaptationOutcome =
    cmjDeltaCm >= meaningfulGainThreshold
      ? 'responder'
      : cmjDeltaCm < -0.6
      ? 'regressed'
      : 'plateau';

  let rootCauseCode: RootCauseCode = 'progressing_well';
  let nextStrategy: AdaptiveStrategyCode = previousStrategy;
  let collectiveRankingUsed = false;
  let headline = '';
  let explanation = '';

  if (outcome === 'responder') {
    rootCauseCode = 'progressing_well';
    nextStrategy =
      previousStrategy === 'deload_supercomp' || previousStrategy === 'tendon_rebuild'
        ? 'opl_standard'
        : previousStrategy;
    headline = isPt
      ? `Evolução confirmada (+${cmjDeltaCm.toFixed(1)} cm)`
      : `Progress confirmed (+${cmjDeltaCm.toFixed(1)} cm)`;
    explanation = isPt
      ? `Seu corpo respondeu acima do piso de ganho (${meaningfulGainThreshold.toFixed(1)} cm) em ${sessionsCompleted} treinos concluídos. Mantemos a estratégia ativa.`
      : `Your progress exceeded the gain threshold (${meaningfulGainThreshold.toFixed(1)} cm) across ${sessionsCompleted} completed sessions.`;
  } else if (avgKneePain >= 3.5) {
    rootCauseCode = 'tendon_inhibition';
    nextStrategy = 'tendon_rebuild';
    headline = isPt
      ? 'Inibição neural por desconforto patelar'
      : 'Neural inhibition from patellar discomfort';
    explanation = isPt
      ? `Dor média de ${avgKneePain.toFixed(1)}/10 no ciclo. Ativamos Reconstrução Tendínea (14 dias, menor impacto + isometria) para liberar a força do quadríceps.`
      : `Average pain was ${avgKneePain.toFixed(1)}/10. Activating 14-day Tendon Rebuild (lower impact + isometrics).`;
  } else if (avgReadinessPct < 92 || pctSetsStoppedFatigue >= 55) {
    rootCauseCode = 'hidden_cns_overreaching';
    nextStrategy = 'deload_supercomp';
    headline = isPt
      ? 'Fadiga acumulada no SNC detectada'
      : 'Accumulated CNS fatigue detected';
    explanation = isPt
      ? `Prontidão média em ${avgReadinessPct}% e ${pctSetsStoppedFatigue}% das séries cortadas por fadiga. Ativamos Deload de 10 dias (-40% volume, corte 7%) para supercompensação.`
      : `Avg readiness ${avgReadinessPct}% with ${pctSetsStoppedFatigue}% fatigue-stopped sets. Activating 10-day Supercompensation Deload (-40% volume).`;
  } else if (sessionsCompleted < 5) {
    rootCauseCode = 'low_adherence';
    nextStrategy = 'opl_standard';
    headline = isPt
      ? 'Frequência abaixo do mínimo para adaptação'
      : 'Training frequency below adaptation minimum';
    explanation = isPt
      ? `Apenas ${sessionsCompleted} sessões concluídas no ciclo. O protocolo não falhou — busque 2 a 3 sessões por semana para consolidar ganhos.`
      : `Only ${sessionsCompleted} completed sessions this cycle. Aim for 2–3 sessions/week to drive adaptation.`;
  } else if (pctSetsTooLight >= 45) {
    rootCauseCode = 'underloaded_opl';
    nextStrategy = 'opl_heavy_strength';
    headline = isPt
      ? 'Sub-estímulo mecânico (carga leve)'
      : 'Mechanical underloading detected';
    const rejectedNote =
      pctAdjustmentsRejected >= 50
        ? isPt
          ? ` (${pctAdjustmentsRejected}% dos aumentos sugeridos foram recusados).`
          : ` (${pctAdjustmentsRejected}% of suggested increases were skipped).`
        : '.';
    explanation = isPt
      ? `${pctSetsTooLight}% das séries OPL ficaram leves${rejectedNote} Ativamos OPL Força Pesada (15.5–18.5 cm) para quebrar o platô.`
      : `${pctSetsTooLight}% of OPL sets were too light${rejectedNote} Switching to Heavy Strength OPL (15.5–18.5 cm).`;
  } else if (pctSetsTooHeavy >= 45) {
    rootCauseCode = 'overloaded_slow_opl';
    nextStrategy = 'opl_light_velocity';
    headline = isPt
      ? 'Excesso de carga reduziu a velocidade'
      : 'Excess load slowed takeoff velocity';
    explanation = isPt
      ? `${pctSetsTooHeavy}% das séries OPL ficaram lentas demais. Ativamos OPL Sobrevelocidade (22–25.5 cm, corte 8%) para reacelerar fibras rápidas.`
      : `${pctSetsTooHeavy}% of OPL sets were too slow. Switching to High-Velocity OPL (22–25.5 cm, 8% cutoff).`;
  } else {
    // Acomodação neural pura: prioriza ranking coletivo (quando disponível >= 10 amostras) e pula falhas anteriores
    const defaultCandidates: AdaptiveStrategyCode[] =
      eurProfile === 'strength'
        ? ['opl_heavy_strength', 'contrast_pape', 'opl_light_velocity']
        : eurProfile === 'elastic'
        ? ['opl_light_velocity', 'contrast_pape', 'opl_heavy_strength']
        : ['contrast_pape', 'opl_heavy_strength', 'opl_light_velocity'];

    let orderedCandidates = defaultCandidates;
    const validCollective = collectiveRanking
      .filter((r) => r.sample_size >= 10 && defaultCandidates.includes(r.strategy))
      .sort((a, b) => b.avg_cmj_gain_cm - a.avg_cmj_gain_cm)
      .map((r) => r.strategy);

    if (validCollective.length > 0) {
      collectiveRankingUsed = true;
      orderedCandidates = [
        ...validCollective,
        ...defaultCandidates.filter((c) => !validCollective.includes(c)),
      ];
    }

    const picked =
      orderedCandidates.find((c) => c !== previousStrategy && !pastFailedStrategies.includes(c)) ||
      orderedCandidates.find((c) => c !== previousStrategy) ||
      'contrast_pape';

    nextStrategy = picked;
    rootCauseCode =
      eurProfile === 'strength'
        ? 'neural_accommodation_strength'
        : eurProfile === 'elastic'
        ? 'neural_accommodation_elastic'
        : 'neural_accommodation_balanced';

    const nextName = getStrategyDisplayName(nextStrategy, language);
    headline = isPt
      ? 'Platô por acomodação neural — estratégia atualizada'
      : 'Neural accommodation plateau — strategy updated';
    explanation = isPt
      ? `Ótima consistência (${sessionsCompleted} sessões, ${pctSetsInOplZone}% na zona), mas o SNC acomodou. Mudamos para ${nextName}${collectiveRankingUsed ? ' (ranqueada pela base coletiva)' : ''}.`
      : `Great consistency (${sessionsCompleted} sessions), but CNS adapted. Shifting to ${nextName}${collectiveRankingUsed ? ' (ranked by collective athlete data)' : ''}.`;
  }

  const nextOverrides = STRATEGY_OVERRIDES_MAP[nextStrategy];
  let strategyExpiresAt: string | null = null;
  if (nextOverrides.durationDays) {
    const exp = new Date();
    exp.setDate(exp.getDate() + nextOverrides.durationDays);
    strategyExpiresAt = exp.toISOString();
  }

  return {
    previousStrategy,
    nextStrategy,
    strategyOverrides: nextOverrides,
    strategyExpiresAt,
    outcome,
    rootCauseCode,
    isMicroAudit,
    collectiveRankingUsed,
    cmjStartCm: prevEval.cmjBestCm,
    cmjEndCm: currEval.cmjBestCm,
    cmjDeltaCm,
    sjDeltaCm,
    eurProfile,
    metrics: {
      sessionsCompleted,
      totalSetsAnalyzed,
      avgReadinessPct,
      avgKneePain,
      pctSetsInOplZone,
      pctSetsTooLight,
      pctSetsTooHeavy,
      pctSetsStoppedFatigue,
      pctAdjustmentsRejected,
      avgDaysBetweenSessions,
    },
    headline,
    explanation,
  };
}

export const AdaptiveStrategyService = {
  /**
   * Resolve estratégia ativa considerando expiração automática (ex: Deload expira após 10 dias!).
   */
  resolveEffectiveStrategy(
    savedStrategy?: string | null,
    expiresAt?: string | null
  ): AdaptiveStrategyCode {
    const valid =
      savedStrategy && savedStrategy in STRATEGY_OVERRIDES_MAP
        ? (savedStrategy as AdaptiveStrategyCode)
        : 'opl_standard';

    if (expiresAt) {
      const expMs = new Date(expiresAt).getTime();
      if (Number.isFinite(expMs) && Date.now() >= expMs) {
        return 'opl_standard';
      }
    }
    return valid;
  },

  async getLatestAdaptationAudit(): Promise<MonthlyForensicAuditResult | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data, error } = await supabase
        .from('athlete_adaptation_logs')
        .select('forensic_report')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data?.forensic_report && (data.forensic_report as any).nextStrategy) {
        return data.forensic_report as MonthlyForensicAuditResult;
      }
    } catch {}
    return null;
  },

  /**
   * Busca TODA a telemetria concluída desde a data exata da avaliação anterior,
   * consulta o ranking coletivo anonimizado por EUR + causa raiz,
   * grava o raio-X em athlete_adaptation_logs e atualiza active_strategy + strategy_expires_at.
   */
  async runAndPersistMonthlyAudit(params: {
    prevEval: OfficialEvaluationRecord;
    currEval: OfficialEvaluationRecord;
    stage?: ExperienceStage;
    isMicroAudit?: boolean;
    language?: SupportedLanguage;
  }): Promise<MonthlyForensicAuditResult | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      // Janela exata: desde a meia-noite local da avaliação anterior, nunca no futuro (evita violar CHECK period_end >= period_start)
      const nowMs = Date.now();
      const rawStartDate = new Date(
        /^\d{4}-\d{2}-\d{2}$/.test(params.prevEval.evaluatedAt)
          ? `${params.prevEval.evaluatedAt}T00:00:00`
          : params.prevEval.evaluatedAt
      );
      const sinceMs = Number.isFinite(rawStartDate.getTime())
        ? Math.min(rawStartDate.getTime(), nowMs)
        : nowMs - 30 * 86400000;
      const sinceIso = new Date(sinceMs).toISOString();
      const periodEndIso = new Date(nowMs).toISOString();

      const eurProfile = classifyEurProfile(params.currEval.eurRatio);

      const [profileRes, sessionsRes, setsRes, pastLogsRes, collectiveRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('active_strategy, strategy_expires_at')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('workout_sessions')
          .select('id, started_at, readiness_pct, readiness_zone, knee_pain_score, checkin_cmj_cm')
          .eq('user_id', user.id)
          .eq('status', 'completed')
          .gte('started_at', sinceIso)
          .order('started_at', { ascending: true }),
        supabase
          .from('workout_sets')
          .select(
            'session_id, block_type, load_kg, best_jump_cm, velocity_loss_pct, stopped_by_fatigue, adjustment_accepted, has_manual_reps'
          )
          .eq('user_id', user.id)
          .eq('has_manual_reps', false)
          .gte('created_at', sinceIso),
        // Blacklist justa: apenas estratégias que falharam por acomodação neural pura!
        supabase
          .from('athlete_adaptation_logs')
          .select('previous_strategy, root_cause_code')
          .eq('user_id', user.id)
          .like('root_cause_code', 'neural_accommodation%')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase.rpc('get_collective_strategy_ranking', {
          p_eur_profile: eurProfile,
          p_root_cause: null,
        }),
      ]);

      const completedSessionIds = new Set(
        (sessionsRes.data || []).map((s: any) => s.id).filter(Boolean)
      );
      const validCompletedSets = (setsRes.data || []).filter(
        (s: any) => !s.session_id || completedSessionIds.has(s.session_id)
      );

      const previousStrategy = this.resolveEffectiveStrategy(
        profileRes.data?.active_strategy,
        profileRes.data?.strategy_expires_at
      );
      const pastFailedStrategies = (pastLogsRes.data || []).map(
        (r: any) => r.previous_strategy as AdaptiveStrategyCode
      );
      const collectiveRanking: CollectiveRankingRow[] = Array.isArray(collectiveRes.data)
        ? collectiveRes.data.map((r: any) => ({
            strategy: r.strategy as AdaptiveStrategyCode,
            sample_size: Number(r.sample_size) || 0,
            avg_cmj_gain_cm: Number(r.avg_cmj_gain_cm) || 0,
            responder_rate_pct: Number(r.responder_rate_pct) || 0,
          }))
        : [];

      const audit = evaluateMonthlyForensicData({
        previousStrategy,
        pastFailedStrategies,
        collectiveRanking,
        stage: params.stage,
        prevEval: params.prevEval,
        currEval: params.currEval,
        sessions: (sessionsRes.data || []) as RawSessionTelemetry[],
        sets: validCompletedSets as RawSetTelemetry[],
        isMicroAudit: params.isMicroAudit,
        language: params.language,
      });

      await supabase.from('athlete_adaptation_logs').insert([
        {
          user_id: user.id,
          period_start: sinceIso,
          period_end: periodEndIso,
          previous_strategy: audit.previousStrategy,
          next_strategy: audit.nextStrategy,
          outcome: audit.outcome,
          root_cause_code: audit.rootCauseCode,
          is_micro_audit: Boolean(params.isMicroAudit),
          cmj_start_cm: audit.cmjStartCm,
          cmj_end_cm: audit.cmjEndCm,
          cmj_delta_cm: audit.cmjDeltaCm,
          sj_delta_cm: audit.sjDeltaCm,
          eur_profile: audit.eurProfile,
          sessions_completed: audit.metrics.sessionsCompleted,
          total_sets_analyzed: audit.metrics.totalSetsAnalyzed,
          avg_readiness_pct: audit.metrics.avgReadinessPct,
          avg_knee_pain: audit.metrics.avgKneePain,
          pct_sets_in_opl_zone: audit.metrics.pctSetsInOplZone,
          pct_sets_stopped_fatigue: audit.metrics.pctSetsStoppedFatigue,
          forensic_report: audit,
        },
      ]);

      await supabase
        .from('profiles')
        .update({
          active_strategy: audit.nextStrategy,
          strategy_params: audit.strategyOverrides,
          strategy_expires_at: audit.strategyExpiresAt,
          last_audit_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);

      return audit;
    } catch (err) {
      console.warn('Erro ao rodar auditoria forense mensal:', err);
      return null;
    }
  },

  /**
   * Microauditoria automática a cada 8 sessões concluídas (caso o atleta atrase a reavaliação de 30 dias):
   * usa a tendência real dos check-ins CMJ (excluindo sessões sem check-in).
   */
  async runMicroAuditIfDue(params: {
    completedSessionsCount: number;
    baselineCmjCm: number;
    baselineSjCm: number;
    eurRatio: number;
    stage: ExperienceStage;
    language?: SupportedLanguage;
  }): Promise<MonthlyForensicAuditResult | null> {
    if (!isSupabaseConfigured) return null;
    if (params.completedSessionsCount <= 0 || params.completedSessionsCount % 8 !== 0) {
      return null;
    }
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data: recentSessions } = await supabase
        .from('workout_sessions')
        .select('started_at, checkin_cmj_cm')
        .eq('user_id', user.id)
        .eq('status', 'completed')
        .not('checkin_cmj_cm', 'is', null)
        .order('started_at', { ascending: false })
        .limit(8);

      const vals = (recentSessions || [])
        .map((r: any) => Number(r.checkin_cmj_cm))
        .filter((v: number) => v > 0);
      if (vals.length < 4) return null;

      const recentAvg = Math.round((vals.slice(0, 3).reduce((a: number, b: number) => a + b, 0) / 3) * 10) / 10;
      const oldestDate =
        recentSessions && recentSessions.length > 0
          ? getLocalDateIso(new Date(recentSessions[recentSessions.length - 1].started_at))
          : getLocalDateIso(new Date(Date.now() - 21 * 86400000));

      const syntheticPrev: OfficialEvaluationRecord = {
        id: 'micro-prev',
        evaluatedAt: oldestDate,
        cmjBestCm: params.baselineCmjCm,
        sjBestCm: params.baselineSjCm,
        eurRatio: params.eurRatio,
        eurProfile: classifyEurProfile(params.eurRatio),
        cmjAttemptsCm: [params.baselineCmjCm],
        sjAttemptsCm: [params.baselineSjCm],
      };
      const syntheticCurr: OfficialEvaluationRecord = {
        id: 'micro-curr',
        evaluatedAt: getLocalDateIso(new Date()),
        cmjBestCm: recentAvg,
        sjBestCm: params.baselineSjCm,
        eurRatio: params.eurRatio,
        eurProfile: classifyEurProfile(params.eurRatio),
        cmjAttemptsCm: vals.slice(0, 3),
        sjAttemptsCm: [params.baselineSjCm],
      };

      return await this.runAndPersistMonthlyAudit({
        prevEval: syntheticPrev,
        currEval: syntheticCurr,
        stage: params.stage,
        isMicroAudit: true,
        language: params.language,
      });
    } catch {
      return null;
    }
  },
};
