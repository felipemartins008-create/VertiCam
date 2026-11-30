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
  Play,
  Pause,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors } from '../theme/colors';
import { RealJumpCamera } from '../components/RealJumpCamera';
import { LiveWorkoutCamera, LiveRep, LiveSetMeta } from '../components/LiveWorkoutCamera';
import {
  ExerciseGuideBody,
  ExerciseMediaPreview,
  ExerciseTutorialModal,
  InspectedExerciseInfo,
} from '../components/ExerciseTutorialCard';
import { getExerciseGuide } from '../data/exerciseGuides';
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

interface LoturcoWorkoutScreenProps {
  previewStep?: WorkoutStep | null;
  previewNonce?: number;
}

export const LoturcoWorkoutScreen: React.FC<LoturcoWorkoutScreenProps> = ({
  previewStep,
  previewNonce,
}) => {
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
  const [activationHipDone, setActivationHipDone] = useState<boolean>(
    Boolean(initialDraft?.activationHipDone)
  );
  const [activationSubmaxDone, setActivationSubmaxDone] = useState<boolean>(
    Boolean(initialDraft?.activationSubmaxDone)
  );
  const [expandedActivation, setExpandedActivation] = useState<'ankle' | 'hip' | 'submax' | null>(() => {
    if (!initialDraft?.activationMobilityDone) return 'ankle';
    if (!initialDraft?.activationHipDone) return 'hip';
    if (!initialDraft?.activationSubmaxDone) return 'submax';
    return null;
  });

  // Modal de técnica (Prescrição do Dia + Descanso OPL)
  const [inspectedExercise, setInspectedExercise] = useState<InspectedExerciseInfo | null>(null);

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

  // Passo 4: Bloco Complementar & Isometria (séries + cronômetros reais)
  const [complementDone, setComplementDone] = useState<boolean>(
    Boolean(initialDraft?.complementDone)
  );
  const [complementSetsDone, setComplementSetsDone] = useState<number>(
    initialDraft?.complementSetsDone ?? 0
  );
  const [complementRestSec, setComplementRestSec] = useState<number>(0);
  const [showCompSteps, setShowCompSteps] = useState<boolean>(false);

  const [isometricDone, setIsometricDone] = useState<boolean>(
    Boolean(initialDraft?.isometricDone)
  );
  const [isometricSetsDone, setIsometricSetsDone] = useState<number>(
    initialDraft?.isometricSetsDone ?? 0
  );
  const [isoPhase, setIsoPhase] = useState<'ready' | 'holding' | 'resting'>('ready');
  const [isoTimerSec, setIsoTimerSec] = useState<number>(45);
  const [isoRunning, setIsoRunning] = useState<boolean>(false);
  const [showIsoSteps, setShowIsoSteps] = useState<boolean>(false);

  // Som sutil de aviso quando um cronômetro de descanso ou isometria chega a 0
  const playTimerChime = () => {
    try {
      const AudioCtx = (window as any)?.AudioContext || (window as any)?.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.setValueAtTime(988, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {}
  };

  // Salva rascunho contínuo para sobreviver à troca de app / reload da câmera no celular
  useEffect(() => {
    saveWorkoutDraft({
      step,
      equipment,
      kneePain,
      rest48hConfirmed,
      activationMobilityDone,
      activationHipDone,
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
      complementSetsDone,
      isometricSetsDone,
    });
  }, [
    step,
    equipment,
    kneePain,
    rest48hConfirmed,
    activationMobilityDone,
    activationHipDone,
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
    complementSetsDone,
    isometricSetsDone,
  ]);

  useEffect(() => {
    if (!previewStep || !previewNonce) return;
    setInspectedExercise(null);
    if (previewStep === 'pre_setup') {
      setStep('pre_setup');
      return;
    }
    if (previewStep === 'neural_activation') {
      setActivationMobilityDone(false);
      setActivationHipDone(false);
      setActivationSubmaxDone(false);
      setExpandedActivation('ankle');
      setStep('neural_activation');
      return;
    }
    if (previewStep === 'plan_overview' || previewStep === 'complement_block' || previewStep === 'rest_adjust') {
      const sampleRef = athleteBaseline.baseline_cmj_height || userProfile.currentJumpCm || 38.3;
      const generated = generateIntelligentWorkoutPlan({
        catalog,
        equipmentUsed: 'barbell',
        kneePainScore: 4,
        checkinCmjCm: Math.round(sampleRef * 0.939 * 10) / 10,
        referenceCmjCm: sampleRef,
        eurRatio: 1.05,
        weightKg: userProfile.weightKg || 68,
        calibratedOplKg: 14,
        oplByEquipment: { barbell: 14 },
        completedSessionsCount: Math.max(completedSessionsCount, 6),
        lastComplementSlug: null,
        activeStrategy,
        language,
      });
      setEquipment('barbell');
      setKneePain(4);
      setPlan(generated);
      setCurrentLoadKg(generated.prescribedOplKg);
      setCurrentSet(1);
      setRestRemainingSec(generated.blocks.oplMain?.restSec || 150);
      setComplementDone(false);
      setComplementSetsDone(0);
      setComplementRestSec(0);
      setIsometricDone(false);
      setIsometricSetsDone(0);
      setIsoPhase('ready');
      setIsoRunning(false);
      setIsoTimerSec(generated.blocks.kneeIsometric?.reps || 45);
      setStep(previewStep);
    }
  }, [previewStep, previewNonce]);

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

  // Cronômetro regressivo de descanso entre séries OPL
  useEffect(() => {
    if (step !== 'rest_adjust' || restRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          playTimerChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step, restRemainingSec]);

  // Cronômetro regressivo de descanso do Bloco Complementar EUR
  useEffect(() => {
    if (step !== 'complement_block' || complementRestSec <= 0) return;
    const timer = setInterval(() => {
      setComplementRestSec((prev) => {
        if (prev <= 1) {
          playTimerChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step, complementRestSec]);

  // Cronômetro regressivo da Isometria Patelar (45s sustentação + descanso entre séries)
  useEffect(() => {
    if (step !== 'complement_block' || !isoRunning || isoTimerSec <= 0) return;
    const timer = setInterval(() => {
      setIsoTimerSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, isoRunning, isoTimerSec]);

  // Transição automática quando o cronômetro da Isometria (sustentação ou descanso) zera
  useEffect(() => {
    if (step !== 'complement_block' || !isoRunning || isoTimerSec > 0) return;
    const isoBlock = plan?.blocks.kneeIsometric;
    if (!isoBlock) {
      setIsoRunning(false);
      return;
    }
    playTimerChime();
    if (isoPhase === 'holding') {
      const nextDone = isometricSetsDone + 1;
      setIsometricSetsDone(nextDone);
      if (nextDone >= isoBlock.sets) {
        setIsoRunning(false);
        setIsoPhase('ready');
        setIsometricDone(true);
        TrainingSupabaseService.logWorkoutSet({
          sessionId,
          exerciseSlug: isoBlock.exercise.slug,
          exerciseId: isoBlock.exercise.id,
          blockType: 'knee_isometric',
          setNumber: nextDone,
          loadKg: 0,
          repsCompleted: isoBlock.sets * isoBlock.reps,
        }).catch(() => {});
      } else {
        setIsoPhase('resting');
        setIsoTimerSec(isoBlock.restSec);
        setIsoRunning(true);
      }
    } else if (isoPhase === 'resting') {
      setIsoRunning(false);
      setIsoPhase('ready');
      setIsoTimerSec(isoBlock.reps);
    }
  }, [step, isoRunning, isoTimerSec, isoPhase, isometricSetsDone, plan, sessionId]);

  const getCatalogVideoUrl = (slug: string): string | null =>
    catalog.find((c) => c.slug === slug)?.demoVideoUrl ?? null;

  const handleCompleteComplementSet = async () => {
    const comp = plan?.blocks.eurComplement;
    if (!comp || complementDone) return;
    const nextDone = complementSetsDone + 1;
    setComplementSetsDone(nextDone);
    if (nextDone >= comp.sets) {
      setComplementRestSec(0);
      setComplementDone(true);
      await TrainingSupabaseService.logWorkoutSet({
        sessionId,
        exerciseSlug: comp.exercise.slug,
        exerciseId: comp.exercise.id,
        blockType: 'eur_complement',
        setNumber: nextDone,
        loadKg: 0,
        repsCompleted: comp.sets * comp.reps,
      });
    } else {
      setComplementRestSec(comp.restSec);
    }
  };

  const handleManualCompleteIsoSet = async () => {
    const isoBlock = plan?.blocks.kneeIsometric;
    if (!isoBlock || isometricDone) return;
    const nextDone = isometricSetsDone + 1;
    setIsometricSetsDone(nextDone);
    if (nextDone >= isoBlock.sets) {
      setIsoRunning(false);
      setIsoPhase('ready');
      setIsometricDone(true);
      await TrainingSupabaseService.logWorkoutSet({
        sessionId,
        exerciseSlug: isoBlock.exercise.slug,
        exerciseId: isoBlock.exercise.id,
        blockType: 'knee_isometric',
        setNumber: nextDone,
        loadKg: 0,
        repsCompleted: isoBlock.sets * isoBlock.reps,
      });
    } else {
      setIsoPhase('resting');
      setIsoTimerSec(isoBlock.restSec);
      setIsoRunning(true);
    }
  };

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
    setComplementDone(false);
    setComplementSetsDone(0);
    setComplementRestSec(0);
    setIsometricDone(false);
    setIsometricSetsDone(0);
    setIsoPhase('ready');
    setIsoRunning(false);
    setIsoTimerSec(generated.blocks.kneeIsometric?.reps || 45);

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
              {/* ── CARD ACORDEÃO 1: MOBILIDADE DE TORNOZELO ── */}
              <View
                style={[
                  styles.accordionCard,
                  activationMobilityDone && styles.accordionCardDone,
                ]}
              >
                <TouchableOpacity
                  style={styles.accordionHeaderRow}
                  onPress={() =>
                    setExpandedActivation((prev) => (prev === 'ankle' ? null : 'ankle'))
                  }
                  activeOpacity={0.82}
                >
                  <TouchableOpacity
                    style={[
                      styles.activationCheckbox,
                      activationMobilityDone && styles.activationCheckboxDone,
                    ]}
                    onPress={() => {
                      const next = !activationMobilityDone;
                      setActivationMobilityDone(next);
                      if (next) {
                        setExpandedActivation(
                          !activationHipDone ? 'hip' : !activationSubmaxDone ? 'submax' : null
                        );
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    {activationMobilityDone && (
                      <Check size={12} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </TouchableOpacity>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.planBlockName}>
                      {isPt ? 'Mobilidade de Tornozelo' : 'Ankle Dorsiflexion Mobility'}
                    </Text>
                    <Text style={styles.planBlockCue}>
                      {isPt
                        ? '10 reps fluidas por lado mantendo o calcanhar no chão'
                        : '10 smooth reps per side keeping heel flat'}
                    </Text>
                  </View>

                  <Text style={styles.planBlockRx}>1×10</Text>
                  {expandedActivation === 'ankle' ? (
                    <ChevronUp size={16} color="#A1A1AA" />
                  ) : (
                    <ChevronDown size={16} color="#71717A" />
                  )}
                </TouchableOpacity>

                {expandedActivation === 'ankle' && (
                  <View style={styles.accordionBody}>
                    <ExerciseGuideBody
                      slug="ankle_mobility"
                      language={language}
                      compact
                    />
                    <TouchableOpacity
                      style={[
                        styles.accordionDoneBtn,
                        activationMobilityDone && styles.doneBtnActive,
                      ]}
                      onPress={() => {
                        setActivationMobilityDone(true);
                        setExpandedActivation(
                          !activationHipDone ? 'hip' : !activationSubmaxDone ? 'submax' : null
                        );
                      }}
                      activeOpacity={0.84}
                    >
                      <Check size={14} color={activationMobilityDone ? '#34D399' : '#FAFAFA'} />
                      <Text style={styles.accordionDoneBtnText}>
                        {activationMobilityDone
                          ? isPt
                            ? 'Tornozelo concluído'
                            : 'Ankle mobility completed'
                          : isPt
                          ? 'Concluir tornozelo e avançar'
                          : 'Complete ankle & continue'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* ── CARD ACORDEÃO 2: MOBILIDADE DE QUADRIL (90/90) ── */}
              <View
                style={[
                  styles.accordionCard,
                  activationHipDone && styles.accordionCardDone,
                ]}
              >
                <TouchableOpacity
                  style={styles.accordionHeaderRow}
                  onPress={() =>
                    setExpandedActivation((prev) => (prev === 'hip' ? null : 'hip'))
                  }
                  activeOpacity={0.82}
                >
                  <TouchableOpacity
                    style={[
                      styles.activationCheckbox,
                      activationHipDone && styles.activationCheckboxDone,
                    ]}
                    onPress={() => {
                      const next = !activationHipDone;
                      setActivationHipDone(next);
                      if (next) {
                        setExpandedActivation(!activationSubmaxDone ? 'submax' : null);
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    {activationHipDone && (
                      <Check size={12} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </TouchableOpacity>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.planBlockName}>
                      {isPt ? 'Mobilidade de Quadril (90/90)' : '90/90 Hip Mobility Switch'}
                    </Text>
                    <Text style={styles.planBlockCue}>
                      {isPt
                        ? '10 trocas fluidas abrindo o quadril com tronco ereto'
                        : '10 smooth switches opening both hips upright'}
                    </Text>
                  </View>

                  <Text style={styles.planBlockRx}>1×10</Text>
                  {expandedActivation === 'hip' ? (
                    <ChevronUp size={16} color="#A1A1AA" />
                  ) : (
                    <ChevronDown size={16} color="#71717A" />
                  )}
                </TouchableOpacity>

                {expandedActivation === 'hip' && (
                  <View style={styles.accordionBody}>
                    <ExerciseGuideBody
                      slug="hip_mobility"
                      language={language}
                      compact
                    />
                    <TouchableOpacity
                      style={[
                        styles.accordionDoneBtn,
                        activationHipDone && styles.doneBtnActive,
                      ]}
                      onPress={() => {
                        setActivationHipDone(true);
                        setExpandedActivation(!activationSubmaxDone ? 'submax' : null);
                      }}
                      activeOpacity={0.84}
                    >
                      <Check size={14} color={activationHipDone ? '#34D399' : '#FAFAFA'} />
                      <Text style={styles.accordionDoneBtnText}>
                        {activationHipDone
                          ? isPt
                            ? 'Quadril concluído'
                            : 'Hip mobility completed'
                          : isPt
                          ? 'Concluir quadril e avançar'
                          : 'Complete hip & continue'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* ── CARD ACORDEÃO 3: SALTOS CMJ SUBMÁXIMOS ── */}
              <View
                style={[
                  styles.accordionCard,
                  activationSubmaxDone && styles.accordionCardDone,
                ]}
              >
                <TouchableOpacity
                  style={styles.accordionHeaderRow}
                  onPress={() =>
                    setExpandedActivation((prev) => (prev === 'submax' ? null : 'submax'))
                  }
                  activeOpacity={0.82}
                >
                  <TouchableOpacity
                    style={[
                      styles.activationCheckbox,
                      activationSubmaxDone && styles.activationCheckboxDone,
                    ]}
                    onPress={() => {
                      const next = !activationSubmaxDone;
                      setActivationSubmaxDone(next);
                      if (next) setExpandedActivation(null);
                    }}
                    activeOpacity={0.8}
                  >
                    {activationSubmaxDone && (
                      <Check size={12} color="#FFFFFF" strokeWidth={3} />
                    )}
                  </TouchableOpacity>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.planBlockName}>
                      {isPt
                        ? 'Saltos CMJ Submáximos (Ativação)'
                        : 'Submaximal CMJ Priming Jumps'}
                    </Text>
                    <Text style={styles.planBlockCue}>
                      {kneePain >= 4
                        ? isPt
                          ? '4 saltos leves a ~70% sem dor'
                          : '4 light pain-free jumps at ~70%'
                        : isPt
                        ? 'Saltos a ~75% (30–45s de descanso)'
                        : 'Jumps at ~75% effort (30–45s rest)'}
                    </Text>
                  </View>

                  <Text style={styles.planBlockRx}>{kneePain >= 4 ? '1×4' : '2×4'}</Text>
                  {expandedActivation === 'submax' ? (
                    <ChevronUp size={16} color="#A1A1AA" />
                  ) : (
                    <ChevronDown size={16} color="#71717A" />
                  )}
                </TouchableOpacity>

                {expandedActivation === 'submax' && (
                  <View style={styles.accordionBody}>
                    <ExerciseGuideBody
                      slug="submax_cmj_priming"
                      demoVideoUrl={getCatalogVideoUrl('submax_cmj_priming')}
                      language={language}
                      compact
                    />
                    <TouchableOpacity
                      style={[
                        styles.accordionDoneBtn,
                        activationSubmaxDone && styles.doneBtnActive,
                      ]}
                      onPress={() => {
                        setActivationSubmaxDone(true);
                        setExpandedActivation(null);
                      }}
                      activeOpacity={0.84}
                    >
                      <Check size={14} color={activationSubmaxDone ? '#34D399' : '#FAFAFA'} />
                      <Text style={styles.accordionDoneBtnText}>
                        {activationSubmaxDone
                          ? isPt
                            ? 'Ativação concluída'
                            : 'Priming completed'
                          : isPt
                          ? 'Marcar ativação como concluída'
                          : 'Mark priming completed'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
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
              setActivationHipDone(true);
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
                    alreadyDone && { opacity: 0.72 },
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
                    <TouchableOpacity
                      style={styles.techniqueLinkBtn}
                      onPress={() =>
                        setInspectedExercise({
                          slug: item.exercise.slug,
                          name: item.name,
                          rxLabel: `${item.sets}×${item.reps}`,
                          demoVideoUrl: item.exercise.demoVideoUrl,
                        })
                      }
                      activeOpacity={0.78}
                    >
                      <Play size={10} color="#D4D4D8" fill="#D4D4D8" />
                      <Text style={styles.techniqueLinkText}>
                        {isPt ? 'Ver técnica' : 'View technique'}
                      </Text>
                    </TouchableOpacity>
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
                  <TouchableOpacity
                    style={styles.techniqueLinkBtn}
                    onPress={() =>
                      setInspectedExercise({
                        slug: plan.blocks.oplMain!.exercise.slug,
                        name: plan.blocks.oplMain!.name,
                        rxLabel: `${plan.blocks.oplMain!.sets}×${plan.blocks.oplMain!.reps}${
                          currentLoadKg > 0 ? ` • ${currentLoadKg} kg` : ' • 0 kg'
                        } • ${isPt ? 'Descanso' : 'Rest'} ${formatClock(plan.blocks.oplMain!.restSec)}`,
                        demoVideoUrl: plan.blocks.oplMain!.exercise.demoVideoUrl,
                      })
                    }
                    activeOpacity={0.78}
                  >
                    <Play size={10} color="#F87171" fill="#F87171" />
                    <Text style={[styles.techniqueLinkText, { color: '#FAFAFA' }]}>
                      {isPt ? 'Ver técnica' : 'View technique'}
                    </Text>
                  </TouchableOpacity>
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
                  <TouchableOpacity
                    style={styles.techniqueLinkBtn}
                    onPress={() =>
                      setInspectedExercise({
                        slug: plan.blocks.eurComplement!.exercise.slug,
                        name: plan.blocks.eurComplement!.name,
                        rxLabel: `${plan.blocks.eurComplement!.sets}×${plan.blocks.eurComplement!.reps} • ${
                          isPt ? 'Descanso' : 'Rest'
                        } ${plan.blocks.eurComplement!.restSec}s`,
                        demoVideoUrl: plan.blocks.eurComplement!.exercise.demoVideoUrl,
                      })
                    }
                    activeOpacity={0.78}
                  >
                    <Play size={10} color="#D4D4D8" fill="#D4D4D8" />
                    <Text style={styles.techniqueLinkText}>
                      {isPt ? 'Ver técnica' : 'View technique'}
                    </Text>
                  </TouchableOpacity>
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
                  <TouchableOpacity
                    style={styles.techniqueLinkBtn}
                    onPress={() =>
                      setInspectedExercise({
                        slug: plan.blocks.kneeIsometric!.exercise.slug,
                        name: plan.blocks.kneeIsometric!.name,
                        rxLabel: `${plan.blocks.kneeIsometric!.sets}×${plan.blocks.kneeIsometric!.reps}s • ${
                          isPt ? 'Descanso' : 'Rest'
                        } ${plan.blocks.kneeIsometric!.restSec}s`,
                        demoVideoUrl: plan.blocks.kneeIsometric!.exercise.demoVideoUrl,
                      })
                    }
                    activeOpacity={0.78}
                  >
                    <Play size={10} color="#34D399" fill="#34D399" />
                    <Text style={styles.techniqueLinkText}>
                      {isPt ? 'Ver técnica' : 'View technique'}
                    </Text>
                  </TouchableOpacity>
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
              <TouchableOpacity
                style={styles.techniqueLinkBtn}
                onPress={() =>
                  setInspectedExercise({
                    slug: plan.blocks.oplMain!.exercise.slug,
                    name: plan.blocks.oplMain!.name,
                    rxLabel: `${plan.blocks.oplMain!.sets}×${plan.blocks.oplMain!.reps} • ${currentLoadKg} kg`,
                    demoVideoUrl: plan.blocks.oplMain!.exercise.demoVideoUrl,
                  })
                }
                activeOpacity={0.78}
              >
                <Play size={10} color="#D4D4D8" fill="#D4D4D8" />
                <Text style={styles.techniqueLinkText}>
                  {isPt ? 'Rever técnica do movimento' : 'Review exercise technique'}
                </Text>
              </TouchableOpacity>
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
          PASSO 4: BLOCO COMPLEMENTAR EUR + PROTEÇÃO PATELAR (PLAYER + TIMERS)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'complement_block' && plan && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Mobilidade protetora caso a sessão tenha bloqueado saltos (dor >= 7) */}
          {plan.kneeStatus === 'blocked' && plan.blocks.activation.length > 0 && (
            <View style={styles.cardBox}>
              <Text style={styles.sectionLabel}>
                {isPt ? 'MOBILIDADE SEM IMPACTO' : 'ZERO-IMPACT MOBILITY'}
              </Text>
              <Text style={styles.cardHeaderTitle}>{plan.blocks.activation[0].name}</Text>
              <ExerciseGuideBody
                slug={plan.blocks.activation[0].exercise.slug}
                demoVideoUrl={plan.blocks.activation[0].exercise.demoVideoUrl}
                language={language}
                compact
              />
              <TouchableOpacity
                style={[styles.secondaryBtn, activationMobilityDone && styles.doneBtnActive]}
                onPress={() => setActivationMobilityDone((prev) => !prev)}
                activeOpacity={0.82}
              >
                <Check size={15} color={activationMobilityDone ? '#34D399' : '#E4E4E7'} />
                <Text style={styles.secondaryBtnText}>
                  {activationMobilityDone
                    ? isPt
                      ? 'Mobilidade concluída'
                      : 'Mobility completed'
                    : isPt
                    ? 'Marcar mobilidade como concluída'
                    : 'Mark mobility completed'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── COMPLEMENTO EUR COM PLAYER + CONTADOR DE SÉRIES + DESCANSO ── */}
          {plan.blocks.eurComplement && (() => {
            const comp = plan.blocks.eurComplement;
            const compGuide = getExerciseGuide(comp.exercise.slug, language);
            return (
              <View style={styles.cardBox}>
                <View style={styles.planStatusRow}>
                  <Text style={styles.sectionLabel}>
                    {isPt
                      ? `BLOCO COMPLEMENTAR • EUR ${plan.eurRatio.toFixed(2)}`
                      : `EUR COMPLEMENT • ${plan.eurRatio.toFixed(2)}`}
                  </Text>
                  <Text style={styles.setFractionText}>
                    {`${Math.min(complementSetsDone, comp.sets)}/${comp.sets} ${
                      isPt ? 'séries' : 'sets'
                    }`}
                  </Text>
                </View>

                <Text style={styles.cardHeaderTitle}>{comp.name}</Text>
                <Text style={styles.rxPillLine}>
                  {`${comp.sets} × ${comp.reps} reps • ${isPt ? 'Descanso' : 'Rest'} ${formatClock(
                    comp.restSec
                  )}`}
                </Text>

                {/* Player 3D Anatômico embutido */}
                <ExerciseMediaPreview
                  slug={comp.exercise.slug}
                  demoVideoUrl={comp.exercise.demoVideoUrl}
                  focusTag={compGuide.focusTag}
                  compact
                  language={language}
                />

                {/* Passos colapsáveis */}
                <TouchableOpacity
                  style={styles.stepsToggleRow}
                  onPress={() => setShowCompSteps((prev) => !prev)}
                  activeOpacity={0.78}
                >
                  <Text style={styles.stepsToggleText}>
                    {showCompSteps
                      ? isPt
                        ? 'Ocultar passos de execução'
                        : 'Hide execution steps'
                      : isPt
                      ? 'Ver 3 passos de execução e erros a evitar'
                      : 'View 3 execution steps & tips'}
                  </Text>
                  {showCompSteps ? (
                    <ChevronUp size={15} color="#A1A1AA" />
                  ) : (
                    <ChevronDown size={15} color="#A1A1AA" />
                  )}
                </TouchableOpacity>

                {showCompSteps && (
                  <ExerciseGuideBody
                    slug={comp.exercise.slug}
                    demoVideoUrl={comp.exercise.demoVideoUrl}
                    language={language}
                    hideMedia
                  />
                )}

                {/* Indicadores visuais de série */}
                <View style={styles.setDotsRow}>
                  {Array.from({ length: comp.sets }).map((_, idx) => {
                    const isSetDone = idx < complementSetsDone;
                    const isSetCurr = !complementDone && idx === complementSetsDone;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.setPillChip,
                          isSetDone && styles.setPillChipDone,
                          isSetCurr && styles.setPillChipActive,
                        ]}
                      >
                        {isSetDone && <Check size={10} color="#34D399" strokeWidth={3} />}
                        <Text
                          style={[
                            styles.setPillChipText,
                            isSetDone && { color: '#34D399' },
                            isSetCurr && { color: '#FAFAFA' },
                          ]}
                        >
                          {`${isPt ? 'Série' : 'Set'} ${idx + 1}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {/* Cronômetro de descanso entre séries ou botão de concluir série */}
                {complementDone ? (
                  <View style={[styles.secondaryBtn, styles.doneBtnActive]}>
                    <Check size={15} color="#34D399" strokeWidth={2.8} />
                    <Text style={[styles.secondaryBtnText, { color: '#34D399', fontWeight: '700' }]}>
                      {isPt ? 'Bloco complementar concluído' : 'Complement block completed'}
                    </Text>
                  </View>
                ) : complementRestSec > 0 ? (
                  <View style={styles.inlineTimerBox}>
                    <View style={styles.inlineTimerHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Timer size={14} color="#A1A1AA" />
                        <Text style={styles.sectionLabel}>
                          {isPt ? 'DESCANSO ENTRE SÉRIES' : 'REST BETWEEN SETS'}
                        </Text>
                      </View>
                      <Text style={styles.inlineTimerClock}>{formatClock(complementRestSec)}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => setComplementRestSec(0)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.secondaryBtnText}>
                        {isPt
                          ? `Pular descanso → Série ${complementSetsDone + 1}`
                          : `Skip rest → Set ${complementSetsDone + 1}`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.setActionBtn}
                    onPress={handleCompleteComplementSet}
                    activeOpacity={0.85}
                  >
                    <Check size={15} color="#FFFFFF" strokeWidth={2.6} />
                    <Text style={styles.setActionBtnText}>
                      {comp.sets === 1
                        ? isPt
                          ? `CONCLUIR SÉRIE (${comp.reps} REPS)`
                          : `COMPLETE SET (${comp.reps} REPS)`
                        : isPt
                        ? `CONCLUIR SÉRIE ${complementSetsDone + 1} DE ${comp.sets}`
                        : `COMPLETE SET ${complementSetsDone + 1} OF ${comp.sets}`}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })()}

          {/* ── PROTEÇÃO PATELAR (WALL SIT 60°) COM CRONÔMETRO REAL DE 45S + DESCANSO ── */}
          {plan.blocks.kneeIsometric && (() => {
            const iso = plan.blocks.kneeIsometric;
            const isoGuide = getExerciseGuide(iso.exercise.slug, language);
            const totalPhaseSec = isoPhase === 'resting' ? iso.restSec : iso.reps;
            const pctElapsed =
              totalPhaseSec > 0
                ? Math.min(100, Math.max(0, ((totalPhaseSec - isoTimerSec) / totalPhaseSec) * 100))
                : 0;

            return (
              <View style={styles.cardBox}>
                <View style={styles.planStatusRow}>
                  <Text style={[styles.sectionLabel, { color: '#34D399' }]}>
                    {isPt ? 'PROTEÇÃO DO TENDÃO PATELAR' : 'PATELLAR TENDON SHIELD'}
                  </Text>
                  <Text style={styles.setFractionText}>
                    {`${Math.min(isometricSetsDone, iso.sets)}/${iso.sets} ${
                      isPt ? 'séries' : 'sets'
                    }`}
                  </Text>
                </View>

                <Text style={styles.cardHeaderTitle}>{iso.name}</Text>
                <Text style={styles.rxPillLine}>
                  {`${iso.sets} × ${iso.reps}s • ${isPt ? 'Descanso' : 'Rest'} ${formatClock(
                    iso.restSec
                  )}`}
                </Text>

                <ExerciseMediaPreview
                  slug={iso.exercise.slug}
                  demoVideoUrl={iso.exercise.demoVideoUrl}
                  focusTag={isoGuide.focusTag}
                  compact
                  language={language}
                />

                <TouchableOpacity
                  style={styles.stepsToggleRow}
                  onPress={() => setShowIsoSteps((prev) => !prev)}
                  activeOpacity={0.78}
                >
                  <Text style={styles.stepsToggleText}>
                    {showIsoSteps
                      ? isPt
                        ? 'Ocultar passos de execução'
                        : 'Hide execution steps'
                      : isPt
                      ? 'Ver 3 passos de execução e ângulo seguro'
                      : 'View 3 execution steps & safe angle'}
                  </Text>
                  {showIsoSteps ? (
                    <ChevronUp size={15} color="#A1A1AA" />
                  ) : (
                    <ChevronDown size={15} color="#A1A1AA" />
                  )}
                </TouchableOpacity>

                {showIsoSteps && (
                  <ExerciseGuideBody
                    slug={iso.exercise.slug}
                    demoVideoUrl={iso.exercise.demoVideoUrl}
                    language={language}
                    hideMedia
                  />
                )}

                <View style={styles.setDotsRow}>
                  {Array.from({ length: iso.sets }).map((_, idx) => {
                    const isSetDone = idx < isometricSetsDone;
                    const isSetCurr = !isometricDone && idx === isometricSetsDone;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.setPillChip,
                          isSetDone && styles.setPillChipDone,
                          isSetCurr && styles.setPillChipIsoActive,
                        ]}
                      >
                        {isSetDone && <Check size={10} color="#34D399" strokeWidth={3} />}
                        <Text
                          style={[
                            styles.setPillChipText,
                            isSetDone && { color: '#34D399' },
                            isSetCurr && { color: '#FAFAFA' },
                          ]}
                        >
                          {`${isPt ? 'Série' : 'Set'} ${idx + 1}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {isometricDone ? (
                  <View style={[styles.secondaryBtn, styles.doneBtnActive]}>
                    <Check size={15} color="#34D399" strokeWidth={2.8} />
                    <Text style={[styles.secondaryBtnText, { color: '#34D399', fontWeight: '700' }]}>
                      {isPt ? 'Isometria patelar concluída' : 'Patellar isometrics completed'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.inlineTimerBox}>
                    <View style={styles.inlineTimerHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Timer
                          size={14}
                          color={isoPhase === 'holding' ? '#34D399' : '#A1A1AA'}
                        />
                        <Text
                          style={[
                            styles.sectionLabel,
                            isoPhase === 'holding' && { color: '#34D399' },
                          ]}
                        >
                          {isoPhase === 'resting'
                            ? isPt
                              ? 'DESCANSO ENTRE SÉRIES'
                              : 'REST BETWEEN SETS'
                            : isoPhase === 'holding'
                            ? isPt
                              ? `SUSTENTANDO — SÉRIE ${isometricSetsDone + 1}/${iso.sets}`
                              : `HOLDING — SET ${isometricSetsDone + 1}/${iso.sets}`
                            : isPt
                            ? `CRONÔMETRO — SÉRIE ${isometricSetsDone + 1}/${iso.sets}`
                            : `HOLD TIMER — SET ${isometricSetsDone + 1}/${iso.sets}`}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.inlineTimerClock,
                          isoPhase === 'holding' && { color: '#34D399' },
                        ]}
                      >
                        {formatClock(isoTimerSec)}
                      </Text>
                    </View>

                    <View style={styles.timerProgressTrack}>
                      <View
                        style={[
                          styles.timerProgressFill,
                          {
                            width: `${pctElapsed}%` as any,
                            backgroundColor: isoPhase === 'resting' ? '#A1A1AA' : '#10B981',
                          },
                        ]}
                      />
                    </View>

                    {isoPhase === 'resting' ? (
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => {
                          setIsoRunning(false);
                          setIsoPhase('ready');
                          setIsoTimerSec(iso.reps);
                        }}
                        activeOpacity={0.82}
                      >
                        <Text style={styles.secondaryBtnText}>
                          {isPt
                            ? `Pular descanso → Série ${isometricSetsDone + 1}`
                            : `Skip rest → Set ${isometricSetsDone + 1}`}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.isoBtnRow}>
                        <TouchableOpacity
                          style={[
                            styles.setActionBtn,
                            { flex: 1, backgroundColor: isoRunning ? '#18181F' : '#059669' },
                          ]}
                          onPress={() => {
                            if (isoPhase === 'ready') {
                              setIsoPhase('holding');
                              setIsoTimerSec(iso.reps);
                              setIsoRunning(true);
                            } else {
                              setIsoRunning((prev) => !prev);
                            }
                          }}
                          activeOpacity={0.85}
                        >
                          {isoRunning ? (
                            <Pause size={14} color="#FAFAFA" />
                          ) : (
                            <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                          )}
                          <Text style={styles.setActionBtnText}>
                            {isoRunning
                              ? isPt
                                ? 'PAUSAR'
                                : 'PAUSE'
                              : isoPhase === 'holding'
                              ? isPt
                                ? 'RETOMAR'
                                : 'RESUME'
                              : isPt
                              ? `INICIAR ${iso.reps}S`
                              : `START ${iso.reps}S`}
                          </Text>
                        </TouchableOpacity>

                        {isoPhase === 'holding' && (
                          <TouchableOpacity
                            style={styles.isoResetBtn}
                            onPress={() => {
                              setIsoRunning(false);
                              setIsoPhase('ready');
                              setIsoTimerSec(iso.reps);
                            }}
                            activeOpacity={0.8}
                          >
                            <RotateCcw size={15} color="#A1A1AA" />
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {isoPhase !== 'resting' && (
                      <TouchableOpacity
                        style={styles.manualSetSkipBtn}
                        onPress={handleManualCompleteIsoSet}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.manualSetSkipText}>
                          {isPt
                            ? `Já cronometrei — concluir série ${isometricSetsDone + 1}`
                            : `Timed separately — complete set ${isometricSetsDone + 1}`}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            );
          })()}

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

      {/* Modal Executivo de Técnica (Prescrição do Dia + Descanso OPL) */}
      <ExerciseTutorialModal
        exercise={inspectedExercise}
        language={language}
        onClose={() => setInspectedExercise(null)}
      />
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
  accordionCard: {
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  accordionCardDone: {
    borderColor: 'rgba(16, 185, 129, 0.42)',
    backgroundColor: 'rgba(16, 185, 129, 0.04)',
  },
  accordionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
  },
  accordionBody: {
    paddingHorizontal: 13,
    paddingBottom: 13,
    paddingTop: 4,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  accordionDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#15151C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  accordionDoneBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FAFAFA',
  },
  techniqueLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 7,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  techniqueLinkText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  setFractionText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#A1A1AA',
    fontVariant: ['tabular-nums'],
  },
  stepsToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#0A0A0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  stepsToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  setDotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  setPillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#0A0A0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  setPillChipActive: {
    borderColor: '#B91C1C',
    backgroundColor: 'rgba(185, 28, 28, 0.14)',
  },
  setPillChipIsoActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  setPillChipDone: {
    borderColor: 'rgba(16, 185, 129, 0.4)',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  setPillChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#71717A',
  },
  setActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#B91C1C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  setActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  inlineTimerBox: {
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  inlineTimerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineTimerClock: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
  timerProgressTrack: {
    height: 4,
    width: '100%',
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  timerProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  isoBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  isoResetBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#15151C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualSetSkipBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  manualSetSkipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
    textDecorationLine: 'underline',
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
