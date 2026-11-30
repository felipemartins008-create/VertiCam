import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
} from 'react-native';
import Svg, { Rect, Line, Path } from 'react-native-svg';
import {
  X,
  Zap,
  Activity,
  ShieldCheck,
  Check,
  Camera,
  ArrowRight,
  ArrowLeft,
  Timer,
  AlertTriangle,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors } from '../theme/colors';
import { RealJumpCamera } from '../components/RealJumpCamera';
import { LiveWorkoutCamera, LiveRep, LiveSetMeta } from '../components/LiveWorkoutCamera';
import { getFlowsCopy } from '../services/i18n';
import {
  calculateRealtimeOplAdjustment,
  CatalogExercise,
  EquipmentChoice,
  estimateInitialOplKg,
  FALLBACK_EXERCISE_CATALOG,
  GeneratedWorkoutPlan,
  generateIntelligentWorkoutPlan,
  OplAdjustmentResult,
  OplByEquipment,
} from '../services/trainingEngine';
import { TrainingSupabaseService } from '../services/trainingSupabaseService';
import { getStrategyDisplayName } from '../services/adaptiveStrategyEngine';
import {
  clearWorkoutDraft,
  loadWorkoutDraft,
  saveWorkoutDraft,
} from '../utils/sessionDraftStorage';

/** Ícones vetoriais atléticos dedicados (mesmo peso visual e traço 1.8) */
const EquipmentVectorIcon: React.FC<{ type: EquipmentChoice; color: string }> = ({ type, color }) => {
  if (type === 'barbell') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Line x1="2" y1="12" x2="22" y2="12" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
        <Rect x="4.5" y="6.5" width="2.8" height="11" rx="1" stroke={color} strokeWidth="1.8" />
        <Rect x="16.7" y="6.5" width="2.8" height="11" rx="1" stroke={color} strokeWidth="1.8" />
        <Line x1="2.5" y1="9" x2="2.5" y2="15" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <Line x1="21.5" y1="9" x2="21.5" y2="15" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      </Svg>
    );
  }
  if (type === 'homemade') {
    return (
      <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
        <Path
          d="M9 6.5V5a3 3 0 0 1 6 0v1.5"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <Rect x="5" y="6.5" width="14" height="14" rx="4" stroke={color} strokeWidth="1.8" />
        <Path d="M8.5 13h7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <Rect x="8.5" y="13" width="7" height="4.5" rx="1.5" stroke={color} strokeWidth="1.6" />
      </Svg>
    );
  }
  // Halteres (par equilibrado)
  return (
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
      <Line x1="7.5" y1="16.5" x2="16.5" y2="7.5" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <Path d="M4.2 13.2l6.6 6.6" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M6.4 11l6.6 6.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M13.2 4.2l6.6 6.6" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M11 6.4l6.6 6.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
};

type WorkoutStep =
  | 'pre_setup'
  | 'neural_activation'
  | 'readiness_check'
  | 'plan_overview'
  | 'opl_sets'
  | 'rest_adjust'
  | 'complement_block'
  | 'summary';

export const LoturcoWorkoutScreen: React.FC = () => {
  const {
    navigate,
    athleteBaseline,
    userProfile,
    officialEvaluations,
    updateProfile,
    completedSessionsCount,
    incrementCompletedSessions,
    activeStrategy,
    language,
  } = useApp();
  const copy = getFlowsCopy(language).workout;
  const isPt = language === 'pt';

  // Restaura rascunho se o navegador/celular recarregou a aba ao abrir a câmera (validade 2h)
  const initialDraft = React.useMemo(() => loadWorkoutDraft(), []);
  const restoredStep: WorkoutStep = (() => {
    if (!initialDraft) return 'pre_setup';
    const needsPlan =
      initialDraft.step === 'plan_overview' ||
      initialDraft.step === 'opl_sets' ||
      initialDraft.step === 'rest_adjust' ||
      initialDraft.step === 'complement_block';
    if (needsPlan && !initialDraft.plan) return 'pre_setup';
    return initialDraft.step;
  })();

  const [step, setStep] = useState<WorkoutStep>(restoredStep);

  // Catálogo e contexto Supabase
  const [catalog, setCatalog] = useState<CatalogExercise[]>(FALLBACK_EXERCISE_CATALOG);
  const [lastCompSlug, setLastCompSlug] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(initialDraft?.sessionId ?? null);

  // Aviso de intervalo mínimo de 48h entre sessões balísticas
  const hoursSinceLastSession = (() => {
    if (!userProfile.lastSessionCompletedAt) return null;
    const ms = Date.now() - new Date(userProfile.lastSessionCompletedAt).getTime();
    if (!Number.isFinite(ms) || ms < 0) return null;
    return Math.round((ms / (1000 * 60 * 60)) * 10) / 10;
  })();
  const isUnder48hRest = hoursSinceLastSession !== null && hoursSinceLastSession < 48;
  const [rest48hConfirmed, setRest48hConfirmed] = useState<boolean>(
    Boolean(initialDraft?.rest48hConfirmed)
  );

  // Passo 0: Pré-Treino (Equipamento + Dor no Joelho 0–10)
  const [equipment, setEquipment] = useState<EquipmentChoice>(
    initialDraft?.equipment ??
      (userProfile.availableEquipment === 'barbell'
        ? 'barbell'
        : userProfile.availableEquipment === 'bodyweight'
        ? 'homemade'
        : 'dumbbells')
  );
  const [kneePain, setKneePain] = useState<number>(initialDraft?.kneePain ?? 0);

  // Passo 1: Ativação Neural Padronizada (antes do Check Neural CMJ)
  const [activationMobilityDone, setActivationMobilityDone] = useState<boolean>(
    Boolean(initialDraft?.activationMobilityDone)
  );
  const [activationSubmaxDone, setActivationSubmaxDone] = useState<boolean>(
    Boolean(initialDraft?.activationSubmaxDone)
  );

  // Passo 2: Check-in Neural
  const [isRecordingCheckin, setIsRecordingCheckin] = useState<boolean>(
    Boolean(initialDraft?.isRecordingCheckin)
  );
  const [plan, setPlan] = useState<GeneratedWorkoutPlan | null>(initialDraft?.plan ?? null);

  // Passo 3: Execução OPL + Auto-Ajuste entre séries
  const [currentSet, setCurrentSet] = useState<number>(initialDraft?.currentSet ?? 1);
  const [currentLoadKg, setCurrentLoadKg] = useState<number>(initialDraft?.currentLoadKg ?? 0);
  const [restRemainingSec, setRestRemainingSec] = useState<number>(() => {
    if (!initialDraft) return 150;
    if (initialDraft.step === 'rest_adjust') {
      const elapsed = Math.floor((Date.now() - initialDraft.savedAt) / 1000);
      return Math.max(0, (initialDraft.restRemainingSec ?? 150) - Math.max(0, elapsed));
    }
    return initialDraft.restRemainingSec ?? 150;
  });
  const [pendingAdjustment, setPendingAdjustment] = useState<OplAdjustmentResult | null>(
    initialDraft?.pendingAdjustment ?? null
  );
  const [lastLoggedSetId, setLastLoggedSetId] = useState<string | null>(
    initialDraft?.lastLoggedSetId ?? null
  );
  const [consecutiveOutOfZone, setConsecutiveOutOfZone] = useState<number>(
    initialDraft?.consecutiveOutOfZone ?? 0
  );
  const [totalJumpsCompleted, setTotalJumpsCompleted] = useState<number>(
    initialDraft?.totalJumpsCompleted ?? 0
  );

  // Passo 4: Bloco Complementar & Isometria
  const [complementDone, setComplementDone] = useState<boolean>(
    Boolean(initialDraft?.complementDone)
  );
  const [isometricDone, setIsometricDone] = useState<boolean>(
    Boolean(initialDraft?.isometricDone)
  );

  // Salva rascunho contínuo para sobreviver à troca de app / reload da câmera no celular
  useEffect(() => {
    saveWorkoutDraft({
      step,
      equipment,
      kneePain,
      rest48hConfirmed,
      activationMobilityDone,
      activationSubmaxDone,
      isRecordingCheckin,
      sessionId,
      plan,
      currentSet,
      currentLoadKg,
      restRemainingSec,
      pendingAdjustment,
      lastLoggedSetId,
      consecutiveOutOfZone,
      totalJumpsCompleted,
      complementDone,
      isometricDone,
    });
  }, [
    step,
    equipment,
    kneePain,
    rest48hConfirmed,
    activationMobilityDone,
    activationSubmaxDone,
    isRecordingCheckin,
    sessionId,
    plan,
    currentSet,
    currentLoadKg,
    restRemainingSec,
    pendingAdjustment,
    lastLoggedSetId,
    consecutiveOutOfZone,
    totalJumpsCompleted,
    complementDone,
    isometricDone,
  ]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [cat, prevSlug] = await Promise.all([
        TrainingSupabaseService.fetchExerciseCatalog(),
        TrainingSupabaseService.getLastComplementExerciseSlug(),
      ]);
      if (!mounted) return;
      setCatalog(cat);
      setLastCompSlug(prevSlug);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Cronômetro regressivo de descanso entre séries
  useEffect(() => {
    if (step !== 'rest_adjust' || restRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, restRemainingSec]);

  const saveEquipmentOpl = async (loadKg: number) => {
    if (loadKg <= 0) return;
    const nextMap: OplByEquipment = { ...(userProfile.oplByEquipment || {}) };
    if (equipment === 'barbell' || equipment === 'dumbbells' || equipment === 'homemade') {
      nextMap[equipment] = loadKg;
    }
    await updateProfile({ calibratedOplKg: loadKg, oplByEquipment: nextMap });
  };

  const buildAndOpenPlan = async (measuredCheckinCm: number | null) => {
    const baseCmj =
      athleteBaseline.baseline_cmj_height || userProfile.currentJumpCm || userProfile.initialJumpCm || 38;
    const lastEvalDate =
      officialEvaluations.length > 0
        ? officialEvaluations[officialEvaluations.length - 1].evaluatedAt
        : null;
    const refCmj = await TrainingSupabaseService.getRecent14DayReferenceCmj(baseCmj, lastEvalDate);
    const eur = athleteBaseline.eur_ratio || 1.12;

    const generated = generateIntelligentWorkoutPlan({
      catalog,
      equipmentUsed: equipment,
      kneePainScore: kneePain,
      checkinCmjCm: measuredCheckinCm,
      referenceCmjCm: refCmj,
      eurRatio: eur,
      weightKg: userProfile.weightKg || athleteBaseline.user_weight || 78,
      calibratedOplKg: userProfile.calibratedOplKg,
      oplByEquipment: userProfile.oplByEquipment,
      completedSessionsCount,
      lastComplementSlug: lastCompSlug,
      activeStrategy,
      language,
    });

    setPlan(generated);
    setCurrentLoadKg(generated.prescribedOplKg);
    setCurrentSet(1);
    setConsecutiveOutOfZone(0);

    const createdId = await TrainingSupabaseService.createWorkoutSession(
      generated,
      Boolean(isUnder48hRest && rest48hConfirmed)
    );
    setSessionId(createdId);
    setStep('plan_overview');
  };

  const handleContinueFromPreSetup = async () => {
    if (isUnder48hRest && !rest48hConfirmed) {
      setRest48hConfirmed(true);
      return;
    }
    // Se dor >= 7, bloqueia saltos na hora sem gravar check-in falso (null)
    if (kneePain >= 7) {
      await buildAndOpenPlan(null);
      return;
    }
    setStep('neural_activation');
  };

  const handleOplSetCompleted = async (
    repsCount: number,
    avgHeightCm: number,
    finalLossPercent: number,
    bestJumpCm?: number,
    repsList?: LiveRep[],
    meta?: LiveSetMeta
  ) => {
    const hasCameraData = Boolean(meta && meta.cameraRepsCount > 0 && meta.representativeCameraJumpCm);
    const repJumpForOpl = hasCameraData ? meta!.representativeCameraJumpCm! : 0;
    setTotalJumpsCompleted((prev) => prev + repsCount);

    const oplBlock = plan?.blocks.oplMain;
    const totalSets = oplBlock?.sets || 4;

    // Só roda auto-ajuste se houver medições reais de câmera (ignora repetições manuais inventadas!)
    let nextOutOfZoneCount = 0;
    let adj: OplAdjustmentResult | null = null;
    if (plan && !plan.foundationMode && hasCameraData && repJumpForOpl > 0) {
      const unloadedRef = plan.checkinCmjCm || plan.referenceCmjCm;
      // Verifica se saiu da zona para contar séries consecutivas (suaviza ruído 30-60 fps)
      const firstPass = calculateRealtimeOplAdjustment({
        unloadedCmjCm: unloadedRef,
        currentLoadKg,
        measuredJumpCm: repJumpForOpl,
        equipment: plan.equipmentUsed,
        activeStrategy,
        consecutiveOutOfZoneSets: consecutiveOutOfZone + 1,
        cameraFps: meta?.cameraFps || 30,
        language,
      });
      if (firstPass.deltaKg !== 0) {
        nextOutOfZoneCount = 0;
      } else if (repJumpForOpl < 18.5 || repJumpForOpl > 21.5) {
        nextOutOfZoneCount = consecutiveOutOfZone + 1;
      }
      adj = firstPass;
    }
    setConsecutiveOutOfZone(nextOutOfZoneCount);

    const loggedId = await TrainingSupabaseService.logWorkoutSet({
      sessionId,
      exerciseSlug: oplBlock?.exercise.slug || 'dumbbell_jump_squat',
      exerciseId: oplBlock?.exercise.id,
      blockType: 'opl_main',
      setNumber: currentSet,
      loadKg: currentLoadKg,
      repsCompleted: repsCount,
      bestJumpCm: hasCameraData ? repJumpForOpl : bestJumpCm,
      avgJumpCm: avgHeightCm,
      velocityLossPct: finalLossPercent,
      stoppedByFatigue: finalLossPercent >= (plan?.velocityLossCutoffPct || 10),
      hasManualReps: Boolean(meta?.hasManualReps),
      cameraFpsDetected: meta?.cameraFps,
      suggestedNextLoadKg: adj && adj.deltaKg !== 0 ? adj.suggestedLoadKg : undefined,
      repsData: (repsList || []).map((r) => ({
        rep: r.repNumber,
        height_cm: r.heightCm,
        flight_ms: r.flightTimeMs,
        loss_pct: r.lossPercent,
        is_manual: Boolean(r.isManual),
      })),
    });
    setLastLoggedSetId(loggedId);

    if (currentSet < totalSets) {
      setPendingAdjustment(adj);
      setRestRemainingSec(oplBlock?.restSec || 150);
      setStep('rest_adjust');
    } else {
      if (adj && adj.deltaKg !== 0) {
        await saveEquipmentOpl(adj.suggestedLoadKg);
      }
      if (plan?.blocks.eurComplement || plan?.blocks.kneeIsometric) {
        setStep('complement_block');
      } else {
        await finishEntireWorkout(currentLoadKg, totalJumpsCompleted + repsCount);
      }
    }
  };

  const handleStartNextOplSet = async (acceptSuggestedLoad: boolean) => {
    if (pendingAdjustment && pendingAdjustment.deltaKg !== 0) {
      await TrainingSupabaseService.updateSetAdjustmentDecision(lastLoggedSetId, acceptSuggestedLoad);
    }
    let nextLoad = currentLoadKg;
    if (acceptSuggestedLoad && pendingAdjustment && pendingAdjustment.deltaKg !== 0) {
      nextLoad = pendingAdjustment.suggestedLoadKg;
      setCurrentLoadKg(nextLoad);
      await saveEquipmentOpl(nextLoad);
    }
    setPendingAdjustment(null);
    setCurrentSet((prev) => prev + 1);
    setStep('opl_sets');
  };

  const finishEntireWorkout = async (finalLoadKg: number, totalJumps: number) => {
    const nextMap: OplByEquipment = { ...(userProfile.oplByEquipment || {}) };
    if (
      finalLoadKg > 0 &&
      (equipment === 'barbell' || equipment === 'dumbbells' || equipment === 'homemade')
    ) {
      nextMap[equipment] = finalLoadKg;
    }
    if (finalLoadKg > 0) {
      await updateProfile({ calibratedOplKg: finalLoadKg, oplByEquipment: nextMap });
    }
    await TrainingSupabaseService.completeWorkoutSession({
      sessionId,
      equipmentUsed: equipment,
      finalOplKg: finalLoadKg,
      oplByEquipment: nextMap,
      totalValidJumps: totalJumps,
      newCompletedCount: completedSessionsCount + 1,
    });
    await incrementCompletedSessions();
    clearWorkoutDraft();
    setStep('summary');
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const baseWeightKg = userProfile.weightKg || athleteBaseline.user_weight || 78;
  const baseCmjCm =
    athleteBaseline.baseline_cmj_height || userProfile.currentJumpCm || userProfile.initialJumpCm || 0;
  const isFoundationPreview = baseCmjCm > 0 && baseCmjCm < 24;

  const getEquipPreviewLoad = (id: 'barbell' | 'dumbbells' | 'homemade'): { kg: number; calibrated: boolean } => {
    if (isFoundationPreview) return { kg: 0, calibrated: false };
    const saved = userProfile.oplByEquipment?.[id];
    if (saved && saved > 0) return { kg: saved, calibrated: true };
    if (userProfile.calibratedOplKg && userProfile.calibratedOplKg > 0 && id !== 'homemade') {
      return { kg: userProfile.calibratedOplKg, calibrated: true };
    }
    return { kg: estimateInitialOplKg(baseWeightKg, id), calibrated: false };
  };

  const equipmentOptions: { id: 'barbell' | 'dumbbells' | 'homemade'; label: string; sub: string }[] = [
    {
      id: 'barbell',
      label: isPt ? 'Barra' : 'Barbell',
      sub: isPt ? 'Barra livre ou Smith' : 'Free bar or Smith machine',
    },
    {
      id: 'dumbbells',
      label: isPt ? 'Halteres' : 'Dumbbells',
      sub: isPt ? 'Par de halteres' : 'Pair of dumbbells',
    },
    {
      id: 'homemade',
      label: isPt ? 'Pesos Caseiros' : 'Home Weights',
      sub: isPt ? 'Mochila ou garrafas' : 'Loaded backpack or bottles',
    },
  ];

  // Semântica de cor real para o joelho (0-3 Esmeralda = Liberado, 4-6 Âmbar = Alerta, 7-10 Carmesim = Proteção)
  const painZone =
    kneePain <= 3
      ? {
          color: '#10B981',
          textColor: '#34D399',
          bg: 'rgba(16, 185, 129, 0.12)',
          border: 'rgba(16, 185, 129, 0.45)',
          tag: isPt ? 'LIBERADO' : 'CLEARED',
          headline: isPt ? 'Tendão pronto para salto máximo' : 'Tendon cleared for maximal jumps',
          desc: isPt
            ? 'Treino completo liberado. Saltar sem dor maximiza o recrutamento neural.'
            : 'Full session unlocked. Pain-free jumping maximizes fast-twitch recruitment.',
        }
      : kneePain <= 6
      ? {
          color: '#F59E0B',
          textColor: '#FBBF24',
          bg: 'rgba(245, 158, 11, 0.12)',
          border: 'rgba(245, 158, 11, 0.45)',
          tag: isPt ? 'ALERTA' : 'CAUTION',
          headline: isPt ? 'Ajuste protetor automático ativado' : 'Protective volume trim active',
          desc: isPt
            ? 'Retiramos alto impacto, reduzimos 1 série no OPL e incluímos Wall Sit isométrico.'
            : 'Removing high-impact jumps, trimming 1 OPL set, and adding isometric Wall Sit.',
        }
      : {
          color: '#DC2626',
          textColor: '#F87171',
          bg: 'rgba(220, 38, 38, 0.14)',
          border: 'rgba(220, 38, 38, 0.5)',
          tag: isPt ? 'PROTEÇÃO' : 'PROTECTED',
          headline: isPt ? 'Bloqueio protetor do tendão patelar' : 'Patellar tendon safety lock',
          desc: isPt
            ? 'Saltos pausados hoje para evitar lesão. Sessão focada em isometria analgésica (4×45s) e mobilidade.'
            : 'Jumps paused today to prevent injury. Focused on analgesic isometrics (4×45s) and mobility.',
        };

  const intakeStepNum =
    step === 'pre_setup'
      ? 1
      : step === 'neural_activation'
      ? 2
      : step === 'readiness_check'
      ? 3
      : step === 'plan_overview'
      ? 4
      : 0;

  return (
    <SafeAreaView style={styles.container}>
      {/* Barra Superior Executiva */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <View style={styles.eyebrowRow}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrow}>{copy.protocolPill}</Text>
          </View>
          <Text style={styles.topBarTitle} numberOfLines={1}>
            {step === 'pre_setup' || step === 'readiness_check'
              ? isPt
                ? 'Preparação do Treino'
                : 'Session Setup'
              : step === 'neural_activation'
              ? isPt
                ? 'Ativação Neural'
                : 'Neural Activation'
              : step === 'plan_overview'
              ? isPt
                ? 'Prescrição do Dia'
                : 'Daily Prescription'
              : step === 'summary'
              ? isPt
                ? 'Treino Concluído'
                : 'Workout Complete'
              : isPt
              ? 'Treino ao Vivo'
              : 'Live Session'}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.closeBtn}
          onPress={() => {
            clearWorkoutDraft();
            navigate('Dashboard');
          }}
          activeOpacity={0.75}
        >
          <X size={17} color="#A1A1AA" strokeWidth={2.2} />
        </TouchableOpacity>
      </View>

      {/* Indicador de Progresso Minimalista (4 Etapas do Pré-Treino) */}
      {intakeStepNum > 0 && (
        <View style={styles.stepperWrap}>
          <View style={styles.stepperRails}>
            {[1, 2, 3, 4].map((idx) => {
              const isDone = idx < intakeStepNum;
              const isCurr = idx === intakeStepNum;
              return (
                <View
                  key={idx}
                  style={[
                    styles.stepperRail,
                    isDone && styles.stepperRailDone,
                    isCurr && styles.stepperRailCurrent,
                  ]}
                />
              );
            })}
          </View>
          <View style={styles.stepperLabelsRow}>
            <Text style={styles.stepperMetaText}>
              {isPt ? `ETAPA ${intakeStepNum} DE 4` : `STEP ${intakeStepNum} OF 4`}
            </Text>
            <Text style={styles.stepperStageText}>
              {intakeStepNum === 1
                ? isPt
                  ? 'Equipamento & Tendão'
                  : 'Gear & Tendon'
                : intakeStepNum === 2
                ? isPt
                  ? 'Ativação Neural'
                  : 'Neural Activation'
                : intakeStepNum === 3
                ? isPt
                  ? 'Check Neural CMJ'
                  : 'Neural CMJ Check'
                : isPt
                ? 'Prescrição do Dia'
                : 'Daily Prescription'}
            </Text>
          </View>
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 0: PRÉ-TREINO (EQUIPAMENTO + PROTEÇÃO DO JOELHO 0–10)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'pre_setup' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {isUnder48hRest && (
            <View style={styles.restWarnCard}>
              <View style={styles.restWarnHeader}>
                <View style={styles.restWarnIconWrap}>
                  <AlertTriangle size={14} color="#FBBF24" />
                </View>
                <Text style={styles.restWarnTitle}>
                  {isPt ? 'Aviso de Recuperação (< 48h)' : 'Recovery Warning (< 48h)'}
                </Text>
              </View>
              <Text style={styles.cardBodyText}>
                {isPt
                  ? `Seu último treino foi há ${hoursSinceLastSession}h. O SNC precisa de ~48h entre sessões balísticas para máxima potência. Se continuar hoje, registraremos como override.`
                  : `Your last session was ${hoursSinceLastSession}h ago. CNS recovery typically requires ~48h between ballistic sessions. Continuing will be logged as an override.`}
              </Text>
            </View>
          )}

          {/* CARD 1: EQUIPAMENTO */}
          <View style={styles.cardBox}>
            <View style={styles.stepHeaderRow}>
              <View style={styles.stepNumBadge}>
                <Text style={styles.stepNumText}>01</Text>
              </View>
              <Text style={styles.sectionLabel}>
                {isPt ? 'EQUIPAMENTO DE HOJE' : 'TODAY’S EQUIPMENT'}
              </Text>
            </View>
            <Text style={styles.cardHeaderTitle}>
              {isPt ? 'O que você tem disponível hoje?' : 'What equipment do you have today?'}
            </Text>

            <View style={styles.equipList}>
              {equipmentOptions.map((opt) => {
                const active = equipment === opt.id;
                const preview = getEquipPreviewLoad(opt.id);
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.equipRowCard, active && styles.equipRowCardActive]}
                    onPress={() => setEquipment(opt.id)}
                    activeOpacity={0.82}
                  >
                    <View style={[styles.equipIconTile, active && styles.equipIconTileActive]}>
                      <EquipmentVectorIcon type={opt.id} color={active ? '#FAFAFA' : '#8A8A95'} />
                    </View>

                    <View style={styles.equipTextCol}>
                      <Text style={[styles.equipTitle, active && styles.equipTitleActive]}>
                        {opt.label}
                      </Text>
                      <Text style={styles.equipSub} numberOfLines={1}>
                        {opt.sub}
                      </Text>
                    </View>

                    <View style={styles.equipRightCol}>
                      <View style={[styles.equipLoadPill, active && styles.equipLoadPillActive]}>
                        <Text style={[styles.equipLoadText, active && styles.equipLoadTextActive]}>
                          {preview.kg === 0
                            ? '0 kg'
                            : preview.calibrated
                            ? `${preview.kg} kg`
                            : `~${preview.kg} kg`}
                        </Text>
                      </View>
                      <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                        {active && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* CARD 2: PROTEÇÃO DO TENDÃO PATELAR */}
          <View style={styles.cardBox}>
            <View style={styles.stepHeaderRow}>
              <View style={styles.stepNumBadge}>
                <Text style={styles.stepNumText}>02</Text>
              </View>
              <Text style={styles.sectionLabel}>
                {isPt ? 'PROTEÇÃO PATELAR' : 'PATELLAR TENDON CHECK'}
              </Text>
            </View>

            <Text style={styles.cardHeaderTitle}>
              {isPt ? 'Como está seu joelho hoje?' : 'How does your knee feel today?'}
            </Text>

            <View style={styles.painRailShell}>
              <View style={styles.painScaleRow}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                  const selected = kneePain === val;
                  const segColor = val <= 3 ? '#10B981' : val <= 6 ? '#F59E0B' : '#DC2626';
                  const segBg =
                    val <= 3
                      ? 'rgba(16, 185, 129, 0.22)'
                      : val <= 6
                      ? 'rgba(245, 158, 11, 0.22)'
                      : 'rgba(220, 38, 38, 0.26)';
                  return (
                    <TouchableOpacity
                      key={val}
                      style={[
                        styles.painPill,
                        selected && {
                          backgroundColor: segBg,
                          borderColor: segColor,
                        },
                      ]}
                      onPress={() => setKneePain(val)}
                      activeOpacity={0.78}
                    >
                      <Text
                        style={[
                          styles.painPillText,
                          selected && { color: '#FFFFFF', fontWeight: '800' },
                        ]}
                      >
                        {val}
                      </Text>
                      <View
                        style={[
                          styles.painPillZoneBar,
                          { backgroundColor: segColor, opacity: selected ? 1 : 0.28 },
                        ]}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.painLegendRow}>
                <Text style={[styles.painLegendLabel, kneePain <= 3 && { color: '#34D399' }]}>
                  {isPt ? '0–3 Sem dor' : '0–3 Pain-free'}
                </Text>
                <Text
                  style={[
                    styles.painLegendLabel,
                    kneePain >= 4 && kneePain <= 6 && { color: '#FBBF24' },
                  ]}
                >
                  {isPt ? '4–6 Moderada' : '4–6 Moderate'}
                </Text>
                <Text style={[styles.painLegendLabel, kneePain >= 7 && { color: '#F87171' }]}>
                  {isPt ? '7–10 Bloqueio' : '7–10 Locked'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.clinicalCallout,
                { borderLeftColor: painZone.color, backgroundColor: 'rgba(255,255,255,0.025)' },
              ]}
            >
              {kneePain <= 3 ? (
                <ShieldCheck size={16} color={painZone.textColor} style={{ marginTop: 1 }} />
              ) : (
                <AlertTriangle size={16} color={painZone.textColor} style={{ marginTop: 1 }} />
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.clinicalCalloutTitle, { color: painZone.textColor }]}>
                  {painZone.headline}
                </Text>
                <Text style={styles.clinicalCalloutDesc}>{painZone.desc}</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.primaryCtaBtn,
              kneePain >= 7 && styles.primaryCtaProtective,
            ]}
            onPress={handleContinueFromPreSetup}
            activeOpacity={0.88}
          >
            <Text style={styles.primaryCtaText}>
              {isUnder48hRest && !rest48hConfirmed
                ? isPt
                  ? 'ENTENDI — CONTINUAR MESMO ASSIM'
                  : 'UNDERSTOOD — CONTINUE ANYWAY'
                : kneePain >= 7
                ? isPt
                  ? 'GERAR SESSÃO PROTETORA'
                  : 'GENERATE PROTECTIVE SESSION'
                : isPt
                ? 'AVANÇAR PARA ATIVAÇÃO NEURAL'
                : 'CONTINUE TO NEURAL ACTIVATION'}
            </Text>
            <View style={styles.ctaArrowChip}>
              {kneePain >= 7 ? (
                <ShieldCheck size={15} color="#FFFFFF" strokeWidth={2.4} />
              ) : (
                <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.5} />
              )}
            </View>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 1: ATIVAÇÃO NEURAL PADRONIZADA (~3 MIN ANTES DO CHECK CMJ)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'neural_activation' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.cardBox}>
            <View style={styles.stepHeaderRow}>
              <View style={styles.stepNumBadge}>
                <Text style={styles.stepNumText}>01</Text>
              </View>
              <Text style={styles.sectionLabel}>
                {isPt ? 'AQUECIMENTO PADRONIZADO (~3 MIN)' : 'STANDARDIZED WARM-UP (~3 MIN)'}
              </Text>
            </View>

            <Text style={styles.cardHeaderTitle}>
              {isPt
                ? 'Acorde o SNC antes de medir'
                : 'Prime your CNS before testing'}
            </Text>
            <Text style={styles.cardBodyText}>
              {isPt
                ? 'Saltar a frio reduz a altura do CMJ em 5–10% e pode gerar fadiga falsa. Faça esta ativação rápida antes do Check Neural.'
                : 'Jumping cold drops CMJ height by 5–10% and can trigger false fatigue alerts. Complete this quick priming before your Neural Check.'}
            </Text>

            <View style={styles.activationChecklist}>
              <TouchableOpacity
                style={[
                  styles.activationCheckCard,
                  activationMobilityDone && styles.activationCheckCardDone,
                ]}
                onPress={() => setActivationMobilityDone((prev) => !prev)}
                activeOpacity={0.82}
              >
                <View
                  style={[
                    styles.activationCheckbox,
                    activationMobilityDone && styles.activationCheckboxDone,
                  ]}
                >
                  {activationMobilityDone && (
                    <Check size={12} color="#FFFFFF" strokeWidth={3} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planBlockName}>
                    {isPt
                      ? 'Mobilidade Tornozelo + Quadril'
                      : 'Ankle + Hip Mobility Flow'}
                  </Text>
                  <Text style={styles.planBlockCue}>
                    {isPt
                      ? '10 reps fluidas por lado sem impacto para lubrificar articulações.'
                      : '10 smooth reps per side, zero impact to lubricate joints.'}
                  </Text>
                </View>
                <Text style={styles.planBlockRx}>1×10</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.activationCheckCard,
                  activationSubmaxDone && styles.activationCheckCardDone,
                ]}
                onPress={() => setActivationSubmaxDone((prev) => !prev)}
                activeOpacity={0.82}
              >
                <View
                  style={[
                    styles.activationCheckbox,
                    activationSubmaxDone && styles.activationCheckboxDone,
                  ]}
                >
                  {activationSubmaxDone && (
                    <Check size={12} color="#FFFFFF" strokeWidth={3} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planBlockName}>
                    {isPt
                      ? 'Saltos CMJ Submáximos (Ativação)'
                      : 'Submaximal CMJ Priming Jumps'}
                  </Text>
                  <Text style={styles.planBlockCue}>
                    {kneePain >= 4
                      ? isPt
                        ? '4 saltos leves a ~70% sem dor para preparar o tendão com segurança.'
                        : '4 light jumps at ~70% pain-free to safely prime the tendon.'
                      : isPt
                      ? 'Salte a ~75% da força máxima (30–45s de descanso) para acordar o SNC.'
                      : 'Jump at ~75% max effort (30–45s rest) to wake up your CNS.'}
                  </Text>
                </View>
                <Text style={styles.planBlockRx}>{kneePain >= 4 ? '1×4' : '2×4'}</Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.clinicalCallout,
                { borderLeftColor: '#10B981', backgroundColor: 'rgba(255,255,255,0.025)' },
              ]}
            >
              <ShieldCheck size={15} color="#34D399" style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.clinicalCalloutDesc}>
                  {isPt
                    ? 'Mesmo aquecimento da avaliação oficial → comparação 100% precisa da sua prontidão neural.'
                    : 'Matches your official evaluation warm-up → true apples-to-apples readiness score.'}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryCtaBtn}
            onPress={() => {
              setActivationMobilityDone(true);
              setActivationSubmaxDone(true);
              setStep('readiness_check');
            }}
            activeOpacity={0.88}
          >
            <Text style={styles.primaryCtaText}>
              {isPt
                ? 'ESTOU AQUECIDO — IR PARA CHECK NEURAL'
                : 'WARMED UP — START NEURAL CHECK'}
            </Text>
            <View style={styles.ctaArrowChip}>
              <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.5} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backStepBtn}
            onPress={() => setStep('pre_setup')}
            activeOpacity={0.75}
          >
            <ArrowLeft size={14} color="#8A8A95" strokeWidth={2.2} />
            <Text style={styles.backStepBtnText}>
              {isPt ? 'Voltar para equipamento e joelho' : 'Back to gear & knee check'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 2: CHECK NEURAL OBRIGATÓRIO (1 SALTO CMJ → VERDE/AMARELA/VERMELHA)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'readiness_check' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.cardBox}>
            <RealJumpCamera
              jumpType="CMJ"
              attemptNumber={1}
              totalAttempts={1}
              variant="checkin"
              onJumpConfirmed={(cm) => {
                setIsRecordingCheckin(false);
                buildAndOpenPlan(cm);
              }}
            />
          </View>

          <TouchableOpacity
            style={styles.backStepBtn}
            onPress={() => {
              setIsRecordingCheckin(false);
              setStep('neural_activation');
            }}
            activeOpacity={0.75}
          >
            <ArrowLeft size={14} color="#8A8A95" strokeWidth={2.2} />
            <Text style={styles.backStepBtnText}>
              {isPt ? 'Voltar para ativação neural' : 'Back to neural activation'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 2: PLANO GERADO NA HORA (VISÃO TRANSPARENTE DOS BLOCOS)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'plan_overview' && plan && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.cardBox}>
            <View style={styles.planStatusRow}>
              <View
                style={[
                  styles.zoneTag,
                  plan.readinessZone === 'GREEN' && styles.zoneTagGreen,
                  plan.readinessZone === 'YELLOW' && styles.zoneTagYellow,
                  plan.readinessZone === 'RED' && styles.zoneTagRed,
                ]}
              >
                <Text style={styles.zoneTagText}>
                  {plan.readinessZone === 'GREEN'
                    ? copy.zoneGreen
                    : plan.readinessZone === 'YELLOW'
                    ? copy.zoneYellow
                    : copy.zoneRed}
                </Text>
              </View>
              <Text style={styles.readinessPctText}>{`${plan.readinessPct}%`}</Text>
            </View>

            <Text style={styles.sectionLabel}>
              {`${isPt ? 'ESTRATÉGIA ATIVA' : 'ACTIVE STRATEGY'}: ${getStrategyDisplayName(plan.activeStrategy, language)}`}
            </Text>
            <Text style={styles.cardBodyText}>{plan.summaryReason}</Text>
            {plan.kneeStatus !== 'normal' && (
              <Text style={styles.kneeWarnText}>{plan.kneeExplanation}</Text>
            )}
          </View>

          {/* Lista de Blocos Prescritos */}
          <View style={styles.cardBox}>
            <Text style={styles.sectionLabel}>
              {isPt ? 'SEU TREINO DE IMPULSÃO HOJE' : 'TODAY’S JUMP PRESCRIPTION'}
            </Text>

            {plan.blocks.activation.map((item, idx) => {
              const alreadyDone = plan.kneeStatus !== 'blocked';
              return (
                <View
                  key={item.exercise.slug}
                  style={[
                    styles.planBlockRow,
                    idx > 0 && styles.rowBorder,
                    alreadyDone && { opacity: 0.65 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text
                        style={[
                          styles.planBlockTag,
                          alreadyDone && { color: '#34D399' },
                        ]}
                      >
                        {alreadyDone
                          ? isPt
                            ? 'ATIVAÇÃO • CONCLUÍDA'
                            : 'ACTIVATION • DONE'
                          : isPt
                          ? 'ATIVAÇÃO'
                          : 'ACTIVATION'}
                      </Text>
                      {alreadyDone && <Check size={11} color="#34D399" strokeWidth={3} />}
                    </View>
                    <Text style={styles.planBlockName}>{item.name}</Text>
                    <Text style={styles.planBlockCue}>{item.cue}</Text>
                  </View>
                  <Text style={styles.planBlockRx}>{`${item.sets}×${item.reps}`}</Text>
                </View>
              );
            })}

            {plan.blocks.oplMain && (
              <View style={[styles.planBlockRow, styles.rowBorder]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.planBlockTag, { color: Colors.primary }]}>
                    {plan.foundationMode
                      ? isPt
                        ? 'NÚCLEO FUNDAÇÃO (0 KG)'
                        : 'FOUNDATION CORE (0 KG)'
                      : isPt
                      ? `NÚCLEO OPL • ${currentLoadKg} KG`
                      : `OPL CORE • ${currentLoadKg} KG`}
                  </Text>
                  <Text style={styles.planBlockName}>{plan.blocks.oplMain.name}</Text>
                  <Text style={styles.planBlockCue}>{plan.blocks.oplMain.cue}</Text>
                </View>
                <Text style={styles.planBlockRx}>
                  {`${plan.blocks.oplMain.sets}×${plan.blocks.oplMain.reps}`}
                </Text>
              </View>
            )}

            {plan.blocks.eurComplement && (
              <View style={[styles.planBlockRow, styles.rowBorder]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planBlockTag}>
                    {isPt
                      ? `COMPLEMENTO EUR (${plan.eurRatio.toFixed(2)})`
                      : `EUR COMPLEMENT (${plan.eurRatio.toFixed(2)})`}
                  </Text>
                  <Text style={styles.planBlockName}>{plan.blocks.eurComplement.name}</Text>
                  <Text style={styles.planBlockCue}>{plan.blocks.eurComplement.cue}</Text>
                </View>
                <Text style={styles.planBlockRx}>
                  {`${plan.blocks.eurComplement.sets}×${plan.blocks.eurComplement.reps}`}
                </Text>
              </View>
            )}

            {plan.blocks.kneeIsometric && (
              <View style={[styles.planBlockRow, styles.rowBorder]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.planBlockTag, { color: '#34D399' }]}>
                    {isPt ? 'PROTEÇÃO PATELAR' : 'TENDON SHIELD'}
                  </Text>
                  <Text style={styles.planBlockName}>{plan.blocks.kneeIsometric.name}</Text>
                  <Text style={styles.planBlockCue}>{plan.blocks.kneeIsometric.cue}</Text>
                </View>
                <Text style={styles.planBlockRx}>
                  {`${plan.blocks.kneeIsometric.sets}×${plan.blocks.kneeIsometric.reps}s`}
                </Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={styles.primaryCtaBtn}
            onPress={() => {
              if (plan.blocks.oplMain) {
                setStep('opl_sets');
              } else {
                setStep('complement_block');
              }
            }}
            activeOpacity={0.88}
          >
            <Zap size={16} color="#FFFFFF" fill="#FFFFFF" />
            <Text style={styles.primaryCtaText} numberOfLines={1}>
              {plan.blocks.oplMain
                ? isPt
                  ? 'INICIAR TREINO NA CÂMERA'
                  : 'START CAMERA WORKOUT'
                : isPt
                ? 'INICIAR SESSÃO PROTETORA'
                : 'START PROTECTIVE SESSION'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 3: SÉRIES OPL AO VIVO NA CÂMERA (CORTE >= 10%)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'opl_sets' && plan?.blocks.oplMain && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <LiveWorkoutCamera
            key={`${currentSet}-${currentLoadKg}`}
            currentSet={currentSet}
            totalSets={plan.blocks.oplMain.sets}
            prescribedLoadKg={currentLoadKg}
            velocityLossCutoffPct={plan.velocityLossCutoffPct}
            onSetCompleted={handleOplSetCompleted}
          />
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 3.5: DESCANSO 2–3 MIN + CONTRASTE PAPE + AUTO-AJUSTE
      ══════════════════════════════════════════════════════════════ */}
      {step === 'rest_adjust' && plan?.blocks.oplMain && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.cardBox}>
            {plan.contrastPairActive && (
              <View style={[styles.adjustCard, { borderColor: '#B91C1C' }]}>
                <View style={styles.cardHeaderRow}>
                  <Zap size={14} color={Colors.primary} />
                  <Text style={styles.adjustCardTitle}>
                    {isPt ? 'Contraste PAPE Ativo' : 'PAPE Contrast Active'}
                  </Text>
                </View>
                <Text style={styles.cardBodyText}>
                  {isPt
                    ? 'Faça agora 2 saltos CMJ livres máximos (sem peso) aproveitando a ativação neural e depois complete o descanso.'
                    : 'Perform 2 maximal bodyweight CMJ jumps now to ride neural potentiation, then complete your rest.'}
                </Text>
              </View>
            )}
            <View style={styles.restCenterBox}>
              <Timer size={22} color="#A1A1AA" />
              <Text style={styles.sectionLabel}>
                {isPt ? 'DESCANSO NEURAL ENTRE SÉRIES' : 'NEURAL REST BETWEEN SETS'}
              </Text>
              <Text style={styles.restClockText}>{formatClock(restRemainingSec)}</Text>
              <Text style={styles.cardBodyText}>
                {isPt
                  ? `Próxima: Série ${currentSet + 1} de ${plan.blocks.oplMain.sets}`
                  : `Next: Set ${currentSet + 1} of ${plan.blocks.oplMain.sets}`}
              </Text>
            </View>

            {/* Card de Auto-Ajuste de Carga (Fórmula Carga–Altura) */}
            {pendingAdjustment && (
              <View
                style={[
                  styles.adjustCard,
                  pendingAdjustment.deltaKg !== 0 && styles.adjustCardHighlight,
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  {pendingAdjustment.deltaKg !== 0 ? (
                    <AlertTriangle size={15} color="#F59E0B" />
                  ) : (
                    <Check size={15} color="#34D399" />
                  )}
                  <Text style={styles.adjustCardTitle}>
                    {isPt ? 'Controle de Carga em Tempo Real' : 'Real-Time Load Control'}
                  </Text>
                </View>
                <Text style={styles.cardBodyText}>{pendingAdjustment.message}</Text>

                {pendingAdjustment.deltaKg !== 0 && (
                  <View style={styles.adjustBtnsRow}>
                    <TouchableOpacity
                      style={styles.primaryCtaBtn}
                      onPress={() => handleStartNextOplSet(true)}
                      activeOpacity={0.88}
                    >
                      <Text style={styles.primaryCtaText}>
                        {isPt
                          ? `AJUSTAR PARA ${pendingAdjustment.suggestedLoadKg} KG E IR`
                          : `ADJUST TO ${pendingAdjustment.suggestedLoadKg} KG`}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => handleStartNextOplSet(false)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.secondaryBtnText}>
                        {isPt
                          ? `Manter ${currentLoadKg} kg`
                          : `Keep ${currentLoadKg} kg`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {(!pendingAdjustment || pendingAdjustment.deltaKg === 0) && (
              <TouchableOpacity
                style={styles.primaryCtaBtn}
                onPress={() => handleStartNextOplSet(false)}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryCtaText}>
                  {isPt
                    ? `INICIAR SÉRIE ${currentSet + 1} (${currentLoadKg} KG)`
                    : `START SET ${currentSet + 1} (${currentLoadKg} KG)`}
                </Text>
                <ArrowRight size={17} color="#FFFFFF" strokeWidth={2.5} />
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 4: BLOCO COMPLEMENTAR EUR + PROTEÇÃO PATELAR
      ══════════════════════════════════════════════════════════════ */}
      {step === 'complement_block' && plan && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {plan.blocks.eurComplement && (
            <View style={styles.cardBox}>
              <Text style={styles.sectionLabel}>
                {isPt
                  ? `BLOCO COMPLEMENTAR • EUR ${plan.eurRatio.toFixed(2)}`
                  : `EUR COMPLEMENT • ${plan.eurRatio.toFixed(2)}`}
              </Text>
              <Text style={styles.cardHeaderTitle}>{plan.blocks.eurComplement.name}</Text>
              <Text style={styles.cardBodyText}>{plan.blocks.eurComplement.cue}</Text>
              <Text style={styles.rxPillLine}>
                {`${plan.blocks.eurComplement.sets} × ${plan.blocks.eurComplement.reps} reps • ${isPt ? 'Descanso' : 'Rest'} ${plan.blocks.eurComplement.restSec}s`}
              </Text>
              <TouchableOpacity
                style={[styles.secondaryBtn, complementDone && styles.doneBtnActive]}
                onPress={async () => {
                  setComplementDone(true);
                  const comp = plan.blocks.eurComplement!;
                  await TrainingSupabaseService.logWorkoutSet({
                    sessionId,
                    exerciseSlug: comp.exercise.slug,
                    exerciseId: comp.exercise.id,
                    blockType: 'eur_complement',
                    setNumber: 1,
                    loadKg: 0,
                    repsCompleted: comp.sets * comp.reps,
                  });
                }}
                activeOpacity={0.8}
              >
                <Check size={15} color={complementDone ? '#34D399' : '#E4E4E7'} />
                <Text style={styles.secondaryBtnText}>
                  {complementDone
                    ? isPt
                      ? 'Bloco concluído'
                      : 'Block completed'
                    : isPt
                    ? 'Marcar bloco como concluído'
                    : 'Mark block completed'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {plan.blocks.kneeIsometric && (
            <View style={styles.cardBox}>
              <Text style={[styles.sectionLabel, { color: '#34D399' }]}>
                {isPt ? 'PROTEÇÃO DO TENDÃO PATELAR' : 'PATELLAR TENDON SHIELD'}
              </Text>
              <Text style={styles.cardHeaderTitle}>{plan.blocks.kneeIsometric.name}</Text>
              <Text style={styles.cardBodyText}>{plan.blocks.kneeIsometric.cue}</Text>
              <Text style={styles.rxPillLine}>
                {`${plan.blocks.kneeIsometric.sets} × ${plan.blocks.kneeIsometric.reps}s • ${isPt ? 'Descanso' : 'Rest'} ${plan.blocks.kneeIsometric.restSec}s`}
              </Text>
              <TouchableOpacity
                style={[styles.secondaryBtn, isometricDone && styles.doneBtnActive]}
                onPress={() => setIsometricDone(true)}
                activeOpacity={0.8}
              >
                <Check size={15} color={isometricDone ? '#34D399' : '#E4E4E7'} />
                <Text style={styles.secondaryBtnText}>
                  {isometricDone
                    ? isPt
                      ? 'Isometria concluída'
                      : 'Isometrics completed'
                    : isPt
                    ? 'Marcar isometria como concluída'
                    : 'Mark isometrics completed'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            style={styles.primaryCtaBtn}
            onPress={() => finishEntireWorkout(currentLoadKg, totalJumpsCompleted)}
            activeOpacity={0.88}
          >
            <Check size={17} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.primaryCtaText}>
              {isPt ? 'FINALIZAR TREINO' : 'FINISH WORKOUT'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 5: RESUMO FINAL DO TREINO
      ══════════════════════════════════════════════════════════════ */}
      {step === 'summary' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.cardBox}>
            <View style={styles.summaryBadge}>
              <Check size={13} color="#34D399" strokeWidth={3} />
              <Text style={styles.summaryBadgeText}>{copy.completedBadge}</Text>
            </View>

            <Text style={styles.summaryTitle}>{copy.summaryTitle}</Text>
            <Text style={styles.cardBodyText}>{copy.summarySub}</Text>

            <View style={styles.summaryStatsGrid}>
              <View style={styles.summaryStatItem}>
                <Text style={styles.sectionLabel}>{copy.loadedJumpsStat}</Text>
                <Text style={styles.summaryStatValue}>{totalJumpsCompleted}</Text>
              </View>

              <View style={styles.summaryStatItem}>
                <Text style={styles.sectionLabel}>{copy.avgLoadStat}</Text>
                <Text style={styles.summaryStatValue}>{`${currentLoadKg} kg`}</Text>
              </View>
            </View>

            <View style={styles.infoBox}>
              <ShieldCheck size={15} color="#A1A1AA" />
              <Text style={styles.infoBoxText}>{copy.recoveryTip}</Text>
            </View>

            <TouchableOpacity
              style={styles.primaryCtaBtn}
              onPress={() => navigate('Dashboard')}
              activeOpacity={0.88}
            >
              <Text style={styles.primaryCtaText}>{copy.backHomeBtn}</Text>
              <ArrowRight size={17} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07070A',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 14,
    gap: 12,
  },
  topBarLeft: {
    flex: 1,
    gap: 3,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrowDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#DC2626',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: '#8A8A95',
    letterSpacing: 1.4,
  },
  topBarTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#131318',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Stepper Progress Rail (3 Etapas)
  stepperWrap: {
    paddingHorizontal: 22,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  stepperRails: {
    flexDirection: 'row',
    gap: 6,
  },
  stepperRail: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  stepperRailDone: {
    backgroundColor: '#991B1B',
  },
  stepperRailCurrent: {
    backgroundColor: '#DC2626',
  },
  stepperLabelsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperMetaText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.1,
  },
  stepperStageText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D4D4D8',
  },

  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 56,
    gap: 16,
    maxWidth: 620,
    alignSelf: 'center',
    width: '100%',
  },

  // Telemetry Strip (Estratégia Ativa + CMJ Base)
  telemetryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#111116',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  telemetryLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  telemetryLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#B91C1C',
  },
  telemetryStrategyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E4E4E7',
    flex: 1,
  },
  telemetryCmjPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0A0A0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  telemetryCmjLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.8,
  },
  telemetryCmjVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },

  // 48h Warning Card
  restWarnCard: {
    backgroundColor: 'rgba(217, 119, 6, 0.08)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.45)',
    gap: 8,
  },
  restWarnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  restWarnIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restWarnTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FBBF24',
  },

  cardBox: {
    backgroundColor: '#111116',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    gap: 14,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#1B1B22',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D4D4D8',
    fontVariant: ['tabular-nums'],
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#8A8A95',
    letterSpacing: 1.2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FAFAFA',
    letterSpacing: -0.25,
  },
  cardBodyText: {
    fontSize: 13,
    color: '#A1A1AA',
    lineHeight: 19,
  },

  // Equipment Executive List
  equipList: {
    gap: 9,
  },
  equipRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.065)',
  },
  equipRowCardActive: {
    backgroundColor: '#181316',
    borderColor: '#B91C1C',
  },
  equipIconTile: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#131319',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  equipIconTileActive: {
    backgroundColor: 'rgba(185, 28, 28, 0.18)',
    borderColor: 'rgba(185, 28, 28, 0.55)',
  },
  equipTextCol: {
    flex: 1,
    gap: 2,
  },
  equipTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#D4D4D8',
    letterSpacing: -0.15,
  },
  equipTitleActive: {
    color: '#FFFFFF',
  },
  equipSub: {
    fontSize: 11.5,
    color: '#71717A',
  },
  equipRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  equipLoadPill: {
    backgroundColor: '#131319',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  equipLoadPillActive: {
    backgroundColor: 'rgba(185, 28, 28, 0.16)',
    borderColor: 'rgba(185, 28, 28, 0.45)',
  },
  equipLoadText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8A8A95',
    fontVariant: ['tabular-nums'],
  },
  equipLoadTextActive: {
    color: '#FCA5A5',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    backgroundColor: '#B91C1C',
    borderColor: '#DC2626',
  },

  // Knee Pain Scale (Semantic Emerald / Amber / Crimson)
  painTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  painStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  painStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  painStatusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
  },
  painRailShell: {
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  painScaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 3,
  },
  painPill: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#131319',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  painPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8A8A95',
    fontVariant: ['tabular-nums'],
  },
  painPillZoneBar: {
    position: 'absolute',
    bottom: 0,
    left: 4,
    right: 4,
    height: 2,
    borderRadius: 1,
  },
  painLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  painLegendLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#52525B',
    letterSpacing: 0.2,
  },
  clinicalCallout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderLeftWidth: 3,
  },
  clinicalCalloutTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  clinicalCalloutDesc: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#0A0A0E',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  infoBoxText: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17,
    flex: 1,
  },

  // Check Neural (Step 2)
  checkinTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cmjTagPill: {
    backgroundColor: 'rgba(185, 28, 28, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.42)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cmjTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FCA5A5',
    letterSpacing: 0.7,
  },
  backStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  backStepBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8A8A95',
  },

  // Plan Overview
  planStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  zoneTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: '#16161B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  zoneTagGreen: {
    borderColor: '#059669',
  },
  zoneTagYellow: {
    borderColor: '#D97706',
  },
  zoneTagRed: {
    borderColor: '#B91C1C',
  },
  zoneTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FAFAFA',
    letterSpacing: 0.4,
  },
  readinessPctText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
  kneeWarnText: {
    fontSize: 12,
    color: '#F59E0B',
    lineHeight: 17,
  },
  planBlockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 12,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  planBlockTag: {
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.9,
  },
  planBlockName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FAFAFA',
    marginTop: 2,
  },
  planBlockCue: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
    lineHeight: 15,
  },
  planBlockRx: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },

  // Neural Activation Checklist (Etapa 2 de 4)
  activationChecklist: {
    gap: 10,
    marginTop: 4,
  },
  activationCheckCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  activationCheckCardDone: {
    borderColor: 'rgba(16, 185, 129, 0.45)',
    backgroundColor: 'rgba(16, 185, 129, 0.06)',
  },
  activationCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#121217',
  },
  activationCheckboxDone: {
    borderColor: '#10B981',
    backgroundColor: '#059669',
  },

  // Rest & Real-Time Load Adjustment
  restCenterBox: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  restClockText: {
    fontSize: 44,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  adjustCard: {
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  adjustCardHighlight: {
    borderColor: '#B91C1C',
  },
  adjustCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FAFAFA',
  },
  adjustBtnsRow: {
    gap: 8,
    marginTop: 4,
  },
  rxPillLine: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FAFAFA',
  },

  // Executive Matte Crimson CTA & Secondary Buttons
  primaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#B91C1C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    height: 54,
    borderRadius: 15,
    paddingHorizontal: 18,
  },
  primaryCtaProtective: {
    backgroundColor: '#991B1B',
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  ctaArrowChip: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0A0A0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    height: 46,
    borderRadius: 12,
  },
  doneBtnActive: {
    borderColor: '#059669',
  },
  secondaryBtnText: {
    color: '#E4E4E7',
    fontSize: 12.5,
    fontWeight: '600',
  },

  // Summary
  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#16161B',
    borderWidth: 1,
    borderColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
  },
  summaryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#34D399',
    letterSpacing: 0.6,
  },
  summaryTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -0.3,
  },
  summaryStatsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryStatItem: {
    flex: 1,
    backgroundColor: '#0A0A0E',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 4,
  },
  summaryStatValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
});
