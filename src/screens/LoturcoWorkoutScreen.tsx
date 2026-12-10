import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Platform,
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
  ChevronRight,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors, Fonts } from '../theme/colors';
import { RealJumpCamera } from '../components/RealJumpCamera';
import { JumpTutorialPlayer } from '../components/JumpTutorialPlayer';
import { LiveRep, LiveSetMeta } from '../components/LiveWorkoutCamera';
import { VideoSetAnalyzer } from '../components/VideoSetAnalyzer';
import { LiveSetFlow, preloadLiveLandmarker } from '../components/LiveSetFlow';

/**
 * Treino ao vivo (câmera do app, sem enviar vídeo). Em validação: ligado fora do site oficial
 * (endereços de teste) ou com ?live=1 (fica lembrado no aparelho; ?live=0 desliga).
 */
function isLiveTrainingEnabled(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const q = window.location.search || '';
    if (/[?&]live=1/.test(q)) localStorage.setItem('vc_live_training', '1');
    if (/[?&]live=0/.test(q)) localStorage.removeItem('vc_live_training');
    if (localStorage.getItem('vc_live_training') === '1') return true;
  } catch {}
  const host = window.location.hostname || '';
  const isProductionHost = host === 'verticam.vercel.app' || host === 'verticam.app' || host.endsWith('.verticam.app');
  return !isProductionHost && host !== 'localhost' && host !== '127.0.0.1';
}
import {
  ExerciseCueList,
  ExerciseMediaHero,
  ExerciseThumb,
  ExerciseTutorialModal,
  InspectedExerciseInfo,
} from '../components/ExerciseTutorialCard';
import { getExerciseGuide } from '../data/exerciseGuides';
import { fmt, getFlowsCopy, getWorkoutSessionCopy } from '../services/i18n';
import {
  calculateRealtimeOplAdjustment,
  CatalogExercise,
  EquipmentChoice,
  estimateInitialOplKg,
  estimateNextSessionOplKg,
  FALLBACK_EXERCISE_CATALOG,
  GeneratedWorkoutPlan,
  generateIntelligentWorkoutPlan,
  OplAdjustmentResult,
  OplByEquipment,
} from '../services/trainingEngine';
import { TrainingSupabaseService } from '../services/trainingSupabaseService';
import { getStrategyDisplayName, STRATEGY_OVERRIDES_MAP } from '../services/adaptiveStrategyEngine';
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
  const sCopy = getWorkoutSessionCopy(language);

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
  const OPL_TUTORIAL_SEEN_KEY = 'verticam_opl_intro_seen_v1';
  const [hasSeenOplTutorial, setHasSeenOplTutorial] = useState<boolean>(() => {
    if (completedSessionsCount > 0) return true;
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(OPL_TUTORIAL_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showOplIntroVideo, setShowOplIntroVideo] = useState<boolean>(false);

  const handleCompleteMandatoryOplTutorial = () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(OPL_TUTORIAL_SEEN_KEY, '1');
      }
    } catch {}
    setHasSeenOplTutorial(true);
  };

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
  const [activationRestKey, setActivationRestKey] = useState<'ankle' | 'hip' | 'submax' | null>(null);
  const [activationRestSec, setActivationRestSec] = useState<number>(0);

  // Modal de técnica (Prescrição do Dia + Descanso OPL)
  const [inspectedExercise, setInspectedExercise] = useState<InspectedExerciseInfo | null>(null);

  // Passo 2: Check-in Neural
  const [isRecordingCheckin, setIsRecordingCheckin] = useState<boolean>(
    Boolean(initialDraft?.isRecordingCheckin)
  );
  const [plan, setPlan] = useState<GeneratedWorkoutPlan | null>(initialDraft?.plan ?? null);

  // Passo 3: Execução OPL + Auto-Ajuste entre séries + cronômetro contínuo desde a calibragem
  const [currentSet, setCurrentSet] = useState<number>(initialDraft?.currentSet ?? 1);
  const [currentLoadKg, setCurrentLoadKg] = useState<number>(initialDraft?.currentLoadKg ?? 0);
  // Carga com que a PRÓXIMA sessão começa, calculada pela última série medida pela câmera
  const [nextSessionOplKg, setNextSessionOplKgState] = useState<number | null>(initialDraft?.nextSessionOplKg ?? null);
  // Espelho síncrono: a última série pode terminar o treino no mesmo instante em que é medida
  const nextSessionOplRef = useRef<number | null>(initialDraft?.nextSessionOplKg ?? null);
  const setNextSessionOplKg = (kg: number | null) => {
    nextSessionOplRef.current = kg;
    setNextSessionOplKgState(kg);
  };
  const [oplRestStartedAt, setOplRestStartedAt] = useState<number | null>(
    initialDraft?.oplRestStartedAt ?? null
  );
  const [restRemainingSec, setRestRemainingSec] = useState<number>(() => {
    if (!initialDraft) return 150;
    const totalRest = initialDraft.plan?.blocks.oplMain?.restSec || 150;
    if (initialDraft.oplRestStartedAt) {
      const elapsed = Math.floor((Date.now() - initialDraft.oplRestStartedAt) / 1000);
      return Math.max(0, totalRest - Math.max(0, elapsed));
    }
    if (initialDraft.step === 'rest_adjust') {
      const elapsed = Math.floor((Date.now() - initialDraft.savedAt) / 1000);
      return Math.max(0, (initialDraft.restRemainingSec ?? totalRest) - Math.max(0, elapsed));
    }
    return initialDraft.restRemainingSec ?? totalRest;
  });
  const [isAdvancingSet, setIsAdvancingSet] = useState<boolean>(false);
  const isAdvancingSetRef = useRef<boolean>(false);
  // Série que acabou de terminar e está no descanso. "Próxima série" só avança UMA vez a partir
  // dela: um duplo clique não pula série (antes, 1 → 3 sem fazer a 2).
  const restAfterSetRef = useRef<number | null>(restoredStep === 'rest_adjust' ? initialDraft?.currentSet ?? null : null);
  const isFinishingRef = useRef<boolean>(false);
  // Trava: evita criar duas sessões de treino com toque duplo / confirmação repetida
  const isBuildingPlanRef = useRef<boolean>(false);
  const restChimePlayedRef = useRef<boolean>(false);
  const [liveTrainingEnabled] = useState<boolean>(() => isLiveTrainingEnabled());
  const [useVideoUpload, setUseVideoUpload] = useState<boolean>(false);
  // Treino ao vivo: começa a carregar a IA de pose já ao abrir o treino (o botão Começar responde na hora)
  useEffect(() => {
    if (liveTrainingEnabled) preloadLiveLandmarker();
  }, [liveTrainingEnabled]);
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
      nextSessionOplKg,
      restRemainingSec,
      oplRestStartedAt,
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
    nextSessionOplKg,
    restRemainingSec,
    oplRestStartedAt,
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
      setKneePain(0);
      setStep('pre_setup');
      return;
    }
    if (previewStep === 'neural_activation') {
      setKneePain(0);
      setActivationMobilityDone(false);
      setActivationHipDone(false);
      setActivationSubmaxDone(false);
      setActivationRestKey(null);
      setActivationRestSec(0);
      setExpandedActivation('ankle');
      setStep('neural_activation');
      return;
    }
    if (previewStep === 'readiness_check') {
      setStep('readiness_check');
      return;
    }
    if (
      previewStep === 'plan_overview' ||
      previewStep === 'opl_sets' ||
      previewStep === 'complement_block' ||
      previewStep === 'rest_adjust' ||
      previewStep === 'summary'
    ) {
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
      setTotalJumpsCompleted(15);
      setOplRestStartedAt(null);
      restChimePlayedRef.current = false;
      setRestRemainingSec(generated.blocks.oplMain?.restSec || 150);
      setPendingAdjustment(
        previewStep === 'rest_adjust'
          ? {
              status: 'too_light',
              currentLoadKg: generated.prescribedOplKg,
              suggestedLoadKg: generated.prescribedOplKg + 2,
              deltaKg: 2,
              measuredHeightCm: 23.4,
              message: fmt(sCopy.previewLoadTooLight, {
                kg: generated.prescribedOplKg + 2,
              }),
            }
          : null
      );
      setComplementDone(false);
      setComplementSetsDone(0);
      setComplementRestSec(0);
      setIsometricDone(false);
      setIsometricSetsDone(0);
      setIsoPhase('ready');
      setIsoRunning(false);
      setIsoTimerSec(generated.blocks.kneeIsometric?.reps || 45);
      if (previewStep === 'rest_adjust') restAfterSetRef.current = 1;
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

  // Cronômetro regressivo opcional de intervalo na Ativação Neural (ex: 45s no CMJ 75%)
  useEffect(() => {
    if (step !== 'neural_activation' || activationRestSec <= 0) return;
    const timer = setInterval(() => {
      setActivationRestSec((prev) => {
        if (prev <= 1) {
          playTimerChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step, activationRestSec]);

  // Cronômetro regressivo de descanso entre séries OPL (ancorado ao relógio real desde a calibragem!)
  useEffect(() => {
    if (step !== 'rest_adjust') return;
    const totalRest = plan?.blocks.oplMain?.restSec || 150;
    if (oplRestStartedAt) {
      const syncFromWallClock = () => {
        const elapsed = Math.floor((Date.now() - oplRestStartedAt) / 1000);
        const remaining = Math.max(0, totalRest - Math.max(0, elapsed));
        setRestRemainingSec(remaining);
        if (remaining <= 0 && !restChimePlayedRef.current) {
          restChimePlayedRef.current = true;
          playTimerChime();
        }
      };
      syncFromWallClock();
      const timer = setInterval(syncFromWallClock, 1000);
      return () => clearInterval(timer);
    }
    if (restRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          if (!restChimePlayedRef.current) {
            restChimePlayedRef.current = true;
            playTimerChime();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step, oplRestStartedAt, plan]);

  // Treino ao vivo: quando o descanso acaba, a câmera da próxima série abre sozinha
  // (só se não houver troca de carga a decidir — essa escolha é sempre do atleta).
  useEffect(() => {
    if (!liveTrainingEnabled || useVideoUpload) return;
    if (step !== 'rest_adjust' || restRemainingSec > 0) return;
    if (pendingAdjustment && pendingAdjustment.deltaKg !== 0) return;
    if (restAfterSetRef.current == null) return;
    const id = setTimeout(() => {
      handleStartNextOplSet(false);
    }, 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, restRemainingSec, pendingAdjustment, liveTrainingEnabled, useVideoUpload]);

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
    if (isBuildingPlanRef.current) return;
    isBuildingPlanRef.current = true;
    try {
      await buildAndOpenPlanOnce(measuredCheckinCm);
    } finally {
      isBuildingPlanRef.current = false;
    }
  };

  const buildAndOpenPlanOnce = async (measuredCheckinCm: number | null) => {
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
    setNextSessionOplKg(null);
    restAfterSetRef.current = null;
    setCurrentSet(1);
    setOplRestStartedAt(null);
    restChimePlayedRef.current = false;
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
    if (isAdvancingSetRef.current) return;
    isAdvancingSetRef.current = true;
    setIsAdvancingSet(true);

    try {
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
        } else if (
          repJumpForOpl < STRATEGY_OVERRIDES_MAP[activeStrategy]?.targetOplHeightMinCm ||
          repJumpForOpl > STRATEGY_OVERRIDES_MAP[activeStrategy]?.targetOplHeightMaxCm
        ) {
          nextOutOfZoneCount = consecutiveOutOfZone + 1;
        }
        adj = firstPass;
        // A próxima sessão começa da carga que esta medição indica (sem o limite de ±6 kg por série)
        setNextSessionOplKg(
          firstPass.status === 'optimal'
            ? currentLoadKg
            : estimateNextSessionOplKg({
                unloadedCmjCm: unloadedRef,
                measuredLoadKg: currentLoadKg,
                measuredJumpCm: repJumpForOpl,
                equipment: plan.equipmentUsed,
                activeStrategy,
              })
        );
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
        const totalRest = oplBlock?.restSec || 150;
        const anchorStart = oplRestStartedAt ?? Date.now();
        if (!oplRestStartedAt) {
          setOplRestStartedAt(anchorStart);
        }
        const elapsedSec = Math.max(0, Math.floor((Date.now() - anchorStart) / 1000));
        const remainingSec = Math.max(0, totalRest - elapsedSec);
        restChimePlayedRef.current = remainingSec <= 0;
        setPendingAdjustment(adj);
        setRestRemainingSec(remainingSec);
        restAfterSetRef.current = currentSet;
        setStep('rest_adjust');
      } else {
        setOplRestStartedAt(null);
        restChimePlayedRef.current = false;
        if (plan?.blocks.eurComplement || plan?.blocks.kneeIsometric) {
          setStep('complement_block');
        } else {
          await finishEntireWorkout(currentLoadKg, totalJumpsCompleted + repsCount);
        }
      }
    } finally {
      isAdvancingSetRef.current = false;
      setIsAdvancingSet(false);
    }
  };

  const handleStartNextOplSet = async (acceptSuggestedLoad: boolean) => {
    if (isAdvancingSetRef.current) return;
    const afterSet = restAfterSetRef.current;
    if (afterSet == null) return; // descanso já consumido (duplo clique)
    restAfterSetRef.current = null;
    isAdvancingSetRef.current = true;
    setIsAdvancingSet(true);

    try {
      if (pendingAdjustment && pendingAdjustment.deltaKg !== 0) {
        await TrainingSupabaseService.updateSetAdjustmentDecision(lastLoggedSetId, acceptSuggestedLoad);
      }
      let nextLoad = currentLoadKg;
      if (acceptSuggestedLoad && pendingAdjustment && pendingAdjustment.deltaKg !== 0) {
        nextLoad = pendingAdjustment.suggestedLoadKg;
        setCurrentLoadKg(nextLoad);
        await saveEquipmentOpl(nextLoad);
      }
      const totalSets = plan?.blocks.oplMain?.sets || 4;
      const nextSetNum = Math.min(totalSets, afterSet + 1);
      setOplRestStartedAt(null);
      restChimePlayedRef.current = false;
      setPendingAdjustment(null);
      setCurrentSet(nextSetNum);
      setStep('opl_sets');
    } finally {
      isAdvancingSetRef.current = false;
      setIsAdvancingSet(false);
    }
  };

  const finishEntireWorkout = async (lastUsedLoadKg: number, totalJumps: number) => {
    if (isFinishingRef.current) return;
    isFinishingRef.current = true;
    try {
      // Carga guardada para a próxima sessão: a indicada pela última série medida pela câmera
      // (ou, sem medição, a última carga usada)
      const carried = nextSessionOplRef.current;
      const finalLoadKg = carried && carried > 0 ? carried : lastUsedLoadKg;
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
    } finally {
      isFinishingRef.current = false;
    }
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
      label: sCopy.equipBarbell,
      sub: sCopy.equipBarbellSub,
    },
    {
      id: 'dumbbells',
      label: sCopy.equipDumbbells,
      sub: sCopy.equipDumbbellsSub,
    },
    {
      id: 'homemade',
      label: sCopy.equipHomemade,
      sub: sCopy.equipHomemadeSub,
    },
  ];

  // Semântica de cor real para o joelho (0-3 Esmeralda = Liberado, 4-6 Âmbar = Alerta, 7-10 Carmesim = Proteção)
  const painZone =
    kneePain <= 3
      ? {
          color: '#059669',
          textColor: '#34D399',
          headline: sCopy.painClearedTitle,
          desc: sCopy.painClearedDesc,
        }
      : kneePain <= 6
      ? {
          color: '#D97706',
          textColor: '#FBBF24',
          headline: sCopy.painCautionTitle,
          desc: sCopy.painCautionDesc,
        }
      : {
          color: '#E61E2A',
          textColor: '#F87171',
          headline: sCopy.painBlockedTitle,
          desc: sCopy.painBlockedDesc,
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
              ? sCopy.topTitleSetup
              : step === 'neural_activation'
              ? sCopy.topTitleActivation
              : step === 'plan_overview'
              ? sCopy.topTitlePrescription
              : step === 'opl_sets' || step === 'rest_adjust'
              ? sCopy.topTitleOpl
              : step === 'complement_block'
              ? sCopy.topTitleComplement
              : step === 'summary'
              ? sCopy.topTitleSummary
              : sCopy.topTitleSession}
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
              {fmt(sCopy.stepOf4, { step: intakeStepNum })}
            </Text>
            <Text style={styles.stepperStageText}>
              {intakeStepNum === 1
                ? sCopy.stage1
                : intakeStepNum === 2
                ? sCopy.stage2
                : intakeStepNum === 3
                ? sCopy.stage3
                : sCopy.stage4}
            </Text>
          </View>
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 0: PRÉ-TREINO — PADRÃO APPLE iOS INSET GROUPED
      ══════════════════════════════════════════════════════════════ */}
      {step === 'pre_setup' && !hasSeenOplTutorial && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Text
              style={{
                fontFamily: Fonts.mono,
                fontSize: 11,
                fontWeight: '800',
                color: Colors.primary,
                letterSpacing: 0.7,
              }}
            >
              {language === 'pt'
                ? 'PRIMEIRO TREINO · GUIA OBRIGATÓRIO'
                : language === 'it'
                ? 'PRIMO ALLENAMENTO · GUIDA OBBLIGATORIA'
                : 'FIRST WORKOUT · REQUIRED GUIDE'}
            </Text>
            <Text
              style={{
                fontFamily: Fonts.display,
                fontSize: 20,
                fontWeight: '700',
                color: '#FFFFFF',
                textAlign: 'center',
              }}
            >
              {language === 'pt'
                ? 'Como funciona seu treino OPL'
                : language === 'it'
                ? 'Come funziona il tuo allenamento OPL'
                : 'How your OPL workout works'}
            </Text>
          </View>

          <JumpTutorialPlayer
            singleVideo="opl"
            requireComplete
            showLanguageSelector
            hideHeader
            ctaLabel={
              language === 'pt'
                ? 'ENTENDI, COMEÇAR MEU TREINO'
                : language === 'it'
                ? 'CAPITO, INIZIA ALLENAMENTO'
                : 'GOT IT, START MY WORKOUT'
            }
            onReadyToRecord={handleCompleteMandatoryOplTutorial}
          />
        </ScrollView>
      )}

      {step === 'pre_setup' && hasSeenOplTutorial && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Botão discreto opcional com ícone para rever o tutorial do treino OPL */}
          <View
            style={{
              width: '100%',
              backgroundColor: '#111114',
              borderRadius: 14,
              padding: 10,
              borderWidth: 1,
              borderColor: showOplIntroVideo
                ? 'rgba(230, 30, 42, 0.35)'
                : 'rgba(255, 255, 255, 0.1)',
              gap: 10,
            }}
          >
            <TouchableOpacity
              onPress={() => setShowOplIntroVideo((v) => !v)}
              activeOpacity={0.85}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: 'rgba(230, 30, 42, 0.18)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Play size={13} color={Colors.primary} />
                </View>
                <Text style={{ color: '#E4E4E7', fontSize: 12, fontWeight: '700', flex: 1 }}>
                  {language === 'pt'
                    ? 'Ver tutorial do treino OPL'
                    : language === 'it'
                    ? 'Guarda tutorial allenamento OPL'
                    : 'Watch OPL workout tutorial'}
                </Text>
              </View>
              <Text style={{ color: Colors.primary, fontSize: 11, fontWeight: '800' }}>
                {showOplIntroVideo
                  ? language === 'pt'
                    ? 'Fechar'
                    : language === 'it'
                    ? 'Chiudi'
                    : 'Close'
                  : language === 'pt'
                  ? 'Assistir'
                  : language === 'it'
                  ? 'Guarda'
                  : 'Watch'}
              </Text>
            </TouchableOpacity>
            {showOplIntroVideo && (
              <JumpTutorialPlayer
                singleVideo="opl"
                showLanguageSelector
                hideHeader
                compact
              />
            )}
          </View>
          {isUnder48hRest && (
            <View style={styles.appleWarnStrip}>
              <AlertTriangle size={14} color="#FBBF24" />
              <Text style={styles.appleWarnText}>
                {fmt(sCopy.warnUnder48h, { hours: hoursSinceLastSession ?? 0 })}
              </Text>
            </View>
          )}

          {/* SEÇÃO 1: EQUIPAMENTO (iOS Inset Grouped List) */}
          <View style={styles.appleSectionGroup}>
            <Text style={styles.appleSectionHeader}>{sCopy.sectionEquipment}</Text>

            <View style={styles.appleGroupedCard}>
              {equipmentOptions.map((opt, idx) => {
                const active = equipment === opt.id;
                const preview = getEquipPreviewLoad(opt.id);
                return (
                  <View key={opt.id}>
                    {idx > 0 && <View style={styles.appleInsetDivider} />}
                    <TouchableOpacity
                      style={styles.appleEquipRow}
                      onPress={() => setEquipment(opt.id)}
                      activeOpacity={0.72}
                    >
                      <View
                        style={[
                          styles.appleEquipIcon,
                          active && styles.appleEquipIconActive,
                        ]}
                      >
                        <EquipmentVectorIcon
                          type={opt.id}
                          color={active ? '#FFFFFF' : '#8E8E93'}
                        />
                      </View>

                      <View style={{ flex: 1, gap: 1 }}>
                        <Text
                          style={[
                            styles.appleRowTitle,
                            active && { color: '#FFFFFF' },
                          ]}
                        >
                          {opt.label}
                        </Text>
                        <Text style={styles.appleRowSub} numberOfLines={1}>
                          {opt.sub}
                        </Text>
                      </View>

                      <Text
                        style={[
                          styles.appleRowLoad,
                          active && { color: '#FFFFFF' },
                        ]}
                      >
                        {preview.kg === 0
                          ? '0 kg'
                          : preview.calibrated
                          ? `${preview.kg} kg`
                          : `~${preview.kg} kg`}
                      </Text>

                      <View style={styles.appleCheckSlot}>
                        {active && (
                          <Check size={16} color="#EF4444" strokeWidth={2.8} />
                        )}
                      </View>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>

          {/* SEÇÃO 2: DOR NO JOELHO (iOS Health Card + Trilho Contínuo 0–10) */}
          <View style={styles.appleSectionGroup}>
            <Text style={styles.appleSectionHeader}>
              {sCopy.sectionKneeTendon}
            </Text>

            <View style={styles.appleKneeCard}>
              <View style={styles.appleKneeHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.appleKneeStatus, { color: painZone.textColor }]}>
                    {painZone.headline}
                  </Text>
                  <Text style={styles.appleRowSub}>{painZone.desc}</Text>
                </View>

                <View style={styles.appleScoreWrap}>
                  <Text style={[styles.appleScoreNum, { color: painZone.textColor }]}>
                    {kneePain}
                  </Text>
                  <Text style={styles.appleScoreDen}>/10</Text>
                </View>
              </View>

              {/* Trilho contínuo Apple 0–10 sem bordas entre os números */}
              <View style={styles.applePainTrack}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                  const selected = kneePain === val;
                  const activeBg =
                    val <= 3 ? '#059669' : val <= 6 ? '#D97706' : '#E61E2A';
                  return (
                    <TouchableOpacity
                      key={val}
                      style={[
                        styles.applePainCell,
                        selected && { backgroundColor: activeBg },
                      ]}
                      onPress={() => setKneePain(val)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.applePainCellText,
                          selected && styles.applePainCellTextSelected,
                        ]}
                      >
                        {val}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.applePainLegendRow}>
                <Text style={[styles.applePainLegend, kneePain <= 3 && { color: '#34D399' }]}>
                  {sCopy.painLegend03}
                </Text>
                <Text
                  style={[
                    styles.applePainLegend,
                    kneePain >= 4 && kneePain <= 6 && { color: '#FBBF24' },
                  ]}
                >
                  {sCopy.painLegend46}
                </Text>
                <Text style={[styles.applePainLegend, kneePain >= 7 && { color: '#F87171' }]}>
                  {sCopy.painLegend710}
                </Text>
              </View>
            </View>
          </View>

          {/* Se o atleta já fez a avaliação oficial HOJE, oferece usar o CMJ de hoje como prontidão sem repetir o aquecimento */}
          {(() => {
            if (kneePain >= 7 || officialEvaluations.length === 0) return null;
            const lastEval = officialEvaluations[officialEvaluations.length - 1];
            const evalDate = lastEval?.evaluatedAt ? new Date(lastEval.evaluatedAt) : null;
            const now = new Date();
            const isToday =
              evalDate &&
              evalDate.getFullYear() === now.getFullYear() &&
              evalDate.getMonth() === now.getMonth() &&
              evalDate.getDate() === now.getDate();
            if (!isToday || !lastEval.cmjBestCm || lastEval.cmjBestCm <= 0) return null;

            const todayTitle =
              language === 'pt'
                ? `Avaliação de hoje já registrada (CMJ ${lastEval.cmjBestCm.toFixed(1)} cm)`
                : language === 'it'
                ? `Valutazione di oggi già registrata (CMJ ${lastEval.cmjBestCm.toFixed(1)} cm)`
                : `Today's evaluation already logged (CMJ ${lastEval.cmjBestCm.toFixed(1)} cm)`;
            const todaySub =
              language === 'pt'
                ? 'Como você já aqueceu e saltou hoje, pode pular a ativação repetida e usar esse CMJ como prontidão.'
                : language === 'it'
                ? 'Dato che ti sei già riscaldato e hai saltato oggi, puoi usare questo CMJ come prontezza.'
                : 'Since you already warmed up and jumped today, you can skip the repeat warm-up and use this CMJ as readiness.';
            const todayCta =
              language === 'pt'
                ? 'USAR CMJ DE HOJE E IR PRO TREINO'
                : language === 'it'
                ? 'USA IL CMJ DI OGGI E INIZIA'
                : 'USE TODAY’S CMJ & START WORKOUT';

            return (
              <View
                style={{
                  width: '100%',
                  backgroundColor: 'rgba(16, 185, 129, 0.1)',
                  borderRadius: 16,
                  padding: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  gap: 8,
                }}
              >
                <Text style={{ color: '#6EE7B7', fontSize: 13, fontWeight: '800' }}>
                  {todayTitle}
                </Text>
                <Text style={{ color: '#D1FAE5', fontSize: 12, lineHeight: 17 }}>
                  {todaySub}
                </Text>
                <TouchableOpacity
                  style={{
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: '#10B981',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    marginTop: 2,
                  }}
                  onPress={() => buildAndOpenPlan(lastEval.cmjBestCm)}
                  activeOpacity={0.88}
                >
                  <Text
                    style={{
                      fontFamily: Fonts.display,
                      color: '#052E16',
                      fontSize: 12,
                      fontWeight: '800',
                      letterSpacing: 0.4,
                    }}
                  >
                    {todayCta}
                  </Text>
                  <ArrowRight size={15} color="#052E16" strokeWidth={3} />
                </TouchableOpacity>
              </View>
            );
          })()}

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
                ? sCopy.ctaContinueAnyway
                : kneePain >= 7
                ? sCopy.ctaGenerateProtective
                : sCopy.ctaContinueActivation}
            </Text>
            {kneePain >= 7 ? (
              <ShieldCheck size={16} color="#FFFFFF" strokeWidth={2.4} />
            ) : (
              <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
            )}
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 1: ATIVAÇÃO NEURAL (~3 MIN) — HERO 3D FULL-BLEED + SELETOR LIMPO
      ══════════════════════════════════════════════════════════════ */}
      {step === 'neural_activation' && (() => {
        const activeKey: 'ankle' | 'hip' | 'submax' = expandedActivation ?? 'ankle';
        const activationItems: Array<{
          key: 'ankle' | 'hip' | 'submax';
          indexLabel: string;
          slug: string;
          shortTitle: string;
          title: string;
          rx: string;
          restSec?: number;
          restLabel?: string;
          done: boolean;
          videoUrl?: string | null;
        }> = [
          {
            key: 'ankle',
            indexLabel: '01/03',
            slug: 'ankle_mobility',
            shortTitle: sCopy.actAnkleShort,
            title: sCopy.actAnkleTitle,
            rx: sCopy.actAnkleRx,
            done: activationMobilityDone,
          },
          {
            key: 'hip',
            indexLabel: '02/03',
            slug: 'hip_mobility',
            shortTitle: sCopy.actHipShort,
            title: sCopy.actHipTitle,
            rx: sCopy.actHipRx,
            done: activationHipDone,
          },
          {
            key: 'submax',
            indexLabel: '03/03',
            slug: 'submax_cmj_priming',
            shortTitle: 'CMJ 75%',
            title: sCopy.actSubmaxTitle,
            rx: kneePain >= 4 ? '1×4 · 70%' : '2×4 · 75%',
            restSec: kneePain >= 4 ? undefined : 45,
            restLabel: kneePain >= 4 ? undefined : sCopy.actRestBetweenSets,
            done: activationSubmaxDone,
            videoUrl: getCatalogVideoUrl('submax_cmj_priming'),
          },
        ];

        const activeItem =
          activationItems.find((i) => i.key === activeKey) || activationItems[0];
        const allWarmupDone =
          activationMobilityDone && activationHipDone && activationSubmaxDone;
        const isTimerActiveForItem =
          activationRestKey === activeItem.key && activationRestSec > 0;

        const handleAdvanceActive = () => {
          setActivationRestKey(null);
          setActivationRestSec(0);
          if (activeItem.key === 'ankle') {
            setActivationMobilityDone(true);
            setExpandedActivation('hip');
          } else if (activeItem.key === 'hip') {
            setActivationHipDone(true);
            setExpandedActivation('submax');
          } else {
            setActivationSubmaxDone(true);
          }
        };

        return (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Segmented Control estilo iOS no topo (Tornozelo | Quadril | CMJ 75%) */}
            <View style={styles.iosSegmentedShell}>
              {activationItems.map((item) => {
                const isCurr = item.key === activeItem.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[
                      styles.iosSegmentTab,
                      isCurr && styles.iosSegmentTabActive,
                    ]}
                    onPress={() => {
                      setExpandedActivation(item.key);
                      if (activationRestKey !== item.key) {
                        setActivationRestKey(null);
                        setActivationRestSec(0);
                      }
                    }}
                    activeOpacity={0.82}
                  >
                    {item.done && (
                      <Check
                        size={11}
                        color="#34D399"
                        strokeWidth={3}
                      />
                    )}
                    <Text
                      style={[
                        styles.iosSegmentText,
                        isCurr && styles.iosSegmentTextActive,
                        item.done && !isCurr && { color: '#34D399' },
                      ]}
                      numberOfLines={1}
                    >
                      {item.shortTitle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Card Protagonista Full-Bleed do Exercício Atual */}
            <View style={styles.heroMediaCard}>
              <ExerciseMediaHero
                slug={activeItem.slug}
                demoVideoUrl={activeItem.videoUrl}
                height={196}
                language={language}
              />

              <View style={styles.heroMediaBody}>
                <View style={styles.heroTitleRow}>
                  <Text style={styles.heroExerciseTitle} numberOfLines={1}>
                    {activeItem.title}
                  </Text>
                  <Text style={styles.heroExerciseRx}>{activeItem.rx}</Text>
                </View>

                <ExerciseCueList
                  slug={activeItem.slug}
                  language={language}
                  accent={activeItem.done ? 'emerald' : 'crimson'}
                />

                {/* Barra compacta de intervalo somente quando o exercício tem 2+ séries (ex: CMJ 2×4) */}
                {activeItem.restSec && activeItem.restLabel && (
                  <View style={styles.activationRestRow}>
                    <View style={styles.activationRestLeft}>
                      <Timer
                        size={14}
                        color={isTimerActiveForItem ? '#34D399' : '#A1A1AA'}
                        strokeWidth={2.2}
                      />
                      <View style={{ gap: 1 }}>
                        <Text style={styles.activationRestKicker}>
                          {sCopy.restIntervalKicker}
                        </Text>
                        <Text style={styles.activationRestSub}>
                          {isTimerActiveForItem
                            ? fmt(sCopy.restingClock, { clock: formatClock(activationRestSec) })
                            : activeItem.restLabel}
                        </Text>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.activationRestBtn,
                        isTimerActiveForItem && styles.activationRestBtnActive,
                      ]}
                      onPress={() => {
                        if (isTimerActiveForItem) {
                          setActivationRestKey(null);
                          setActivationRestSec(0);
                        } else {
                          setActivationRestKey(activeItem.key);
                          setActivationRestSec(activeItem.restSec!);
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      {!isTimerActiveForItem && (
                        <Play size={10} color="#FFFFFF" fill="#FFFFFF" />
                      )}
                      <Text
                        style={[
                          styles.activationRestBtnText,
                          isTimerActiveForItem && { color: '#34D399' },
                        ]}
                      >
                        {isTimerActiveForItem ? sCopy.resetBtn : sCopy.startBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.heroStepBtn,
                    activeItem.done && styles.doneBtnActive,
                  ]}
                  onPress={handleAdvanceActive}
                  activeOpacity={0.85}
                >
                  <Check
                    size={14}
                    color={activeItem.done ? '#34D399' : '#FFFFFF'}
                    strokeWidth={2.8}
                  />
                  <Text
                    style={[
                      styles.heroStepBtnText,
                      activeItem.done && { color: '#34D399' },
                    ]}
                  >
                    {activeItem.done
                      ? sCopy.completedBtn
                      : activeItem.key === 'submax'
                      ? sCopy.markCompletedBtn
                      : sCopy.completeAndNextBtn}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={styles.primaryCtaBtn}
              onPress={() => {
                setActivationRestKey(null);
                setActivationRestSec(0);
                setActivationMobilityDone(true);
                setActivationHipDone(true);
                setActivationSubmaxDone(true);
                setStep('readiness_check');
              }}
              activeOpacity={0.88}
            >
              <Text style={styles.primaryCtaText}>
                {allWarmupDone
                  ? sCopy.ctaStartNeuralCheck
                  : sCopy.ctaWarmedUpNeuralCheck}
              </Text>
              <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backStepBtn}
              onPress={() => setStep('pre_setup')}
              activeOpacity={0.75}
            >
              <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
              <Text style={styles.backStepBtnText}>{sCopy.backGearKnee}</Text>
            </TouchableOpacity>
          </ScrollView>
        );
      })()}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 2: CHECK NEURAL OBRIGATÓRIO (1 SALTO CMJ → VERDE/AMARELA/VERMELHA)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'readiness_check' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <RealJumpCamera
            jumpType="CMJ"
            attemptNumber={1}
            totalAttempts={1}
            variant="checkin"
            // Prontidão compara o check-in com a avaliação oficial: usa o MESMO método de cálculo dela
            heightMethod={
              officialEvaluations.length > 0 &&
              officialEvaluations[officialEvaluations.length - 1].measurementMethod === 'takeoff_velocity'
                ? 'takeoff_velocity'
                : 'flight_time'
            }
            onJumpConfirmed={(cm) => {
              setIsRecordingCheckin(false);
              buildAndOpenPlan(cm);
            }}
          />

          <TouchableOpacity
            style={styles.backStepBtn}
            onPress={() => {
              setIsRecordingCheckin(false);
              setStep('neural_activation');
            }}
            activeOpacity={0.75}
          >
            <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
            <Text style={styles.backStepBtnText}>{sCopy.backActivation}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 3: PRESCRIÇÃO DO DIA (APPLE iOS INSET GROUPED)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'plan_overview' && plan && (() => {
        const zoneAccent =
          plan.readinessZone === 'GREEN'
            ? '#34D399'
            : plan.readinessZone === 'YELLOW'
            ? '#FBBF24'
            : '#F87171';
        const zoneBarColor =
          plan.readinessZone === 'GREEN'
            ? '#059669'
            : plan.readinessZone === 'YELLOW'
            ? '#D97706'
            : '#E61E2A';
        const zoneTitle =
          plan.readinessZone === 'GREEN'
            ? sCopy.zoneGreenTitle
            : plan.readinessZone === 'YELLOW'
            ? sCopy.zoneYellowTitle
            : sCopy.zoneRedTitle;

        const lineupItems: Array<{
          key: string;
          slug: string;
          demoVideoUrl?: string | null;
          roleLabel: string;
          roleColor: string;
          name: string;
          subtitle: string;
          rxLabel: string;
        }> = [];

        if (plan.blocks.oplMain) {
          const oplGuide = plan.blocks.oplMain.guideSlug || plan.blocks.oplMain.exercise.slug;
          const isPauseVariant = oplGuide !== plan.blocks.oplMain.exercise.slug;
          const targetCm = plan.oplTargetHeightCm || 20;
          const modeTag = plan.oplExecutionTag || '2S · 90°';
          lineupItems.push({
            key: 'opl',
            slug: oplGuide,
            demoVideoUrl: isPauseVariant ? undefined : plan.blocks.oplMain.exercise.demoVideoUrl,
            roleLabel: plan.foundationMode
              ? sCopy.roleFoundation
              : `${sCopy.roleOplCore} · ${modeTag}`,
            roleColor: '#EF4444',
            name: plan.blocks.oplMain.name,
            subtitle: plan.foundationMode
              ? `${plan.blocks.oplMain.sets}×${plan.blocks.oplMain.reps} · ${fmt(sCopy.targetCm, { cm: targetCm })}`
              : `${plan.blocks.oplMain.sets}×${plan.blocks.oplMain.reps} · ${currentLoadKg} kg · ${fmt(sCopy.targetCm, { cm: targetCm })}`,
            rxLabel: `${plan.blocks.oplMain.sets}×${plan.blocks.oplMain.reps} • ${
              currentLoadKg > 0 ? `${currentLoadKg} kg` : '0 kg'
            } • ${formatClock(plan.blocks.oplMain.restSec)}`,
          });
        }

        if (plan.blocks.eurComplement) {
          lineupItems.push({
            key: 'eur',
            slug: plan.blocks.eurComplement.exercise.slug,
            demoVideoUrl: plan.blocks.eurComplement.exercise.demoVideoUrl,
            roleLabel: sCopy.roleComplement,
            roleColor: '#8E8E93',
            name: plan.blocks.eurComplement.name,
            subtitle: `${plan.blocks.eurComplement.sets}×${plan.blocks.eurComplement.reps} · ${formatClock(
              plan.blocks.eurComplement.restSec
            )} ${sCopy.restWord}`,
            rxLabel: `${plan.blocks.eurComplement.sets}×${plan.blocks.eurComplement.reps} • ${formatClock(
              plan.blocks.eurComplement.restSec
            )}`,
          });
        }

        if (plan.blocks.kneeIsometric) {
          lineupItems.push({
            key: 'iso',
            slug: plan.blocks.kneeIsometric.exercise.slug,
            demoVideoUrl: plan.blocks.kneeIsometric.exercise.demoVideoUrl,
            roleLabel: sCopy.roleTendonShield,
            roleColor: '#34D399',
            name: plan.blocks.kneeIsometric.name,
            subtitle: `${plan.blocks.kneeIsometric.sets}×${plan.blocks.kneeIsometric.reps}s · ${formatClock(
              plan.blocks.kneeIsometric.restSec
            )} ${sCopy.restWord}`,
            rxLabel: `${plan.blocks.kneeIsometric.sets}×${plan.blocks.kneeIsometric.reps}s • ${formatClock(
              plan.blocks.kneeIsometric.restSec
            )}`,
          });
        }

        return (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.appleSectionGroup}>
              <Text style={styles.appleSectionHeader}>
                {sCopy.sectionNeuralReadiness}
              </Text>
              <View style={styles.appleGroupedCard}>
                <View style={styles.appleReadinessBody}>
                  <View style={styles.appleKneeHeader}>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text
                        style={[styles.appleKneeStatus, { color: zoneAccent }]}
                        numberOfLines={1}
                      >
                        {zoneTitle}
                      </Text>
                      <Text style={styles.appleRowSub} numberOfLines={1}>
                        {`${getStrategyDisplayName(plan.activeStrategy, language)} · EUR ${plan.eurRatio.toFixed(2)}`}
                      </Text>
                    </View>
                    <View style={styles.appleScoreWrap}>
                      <Text style={[styles.appleScoreNum, { color: zoneAccent }]}>
                        {plan.readinessPct}
                      </Text>
                      <Text style={styles.appleScoreDen}>%</Text>
                    </View>
                  </View>

                  <View style={styles.appleReadinessTrack}>
                    <View
                      style={[
                        styles.appleReadinessFill,
                        {
                          width: `${Math.max(8, Math.min(100, plan.readinessPct))}%` as any,
                          backgroundColor: zoneBarColor,
                        },
                      ]}
                    />
                  </View>
                </View>

                {plan.kneeStatus !== 'normal' && (
                  <>
                    <View style={styles.appleReadinessDivider} />
                    <View style={styles.appleReadinessFootnoteRow}>
                      <ShieldCheck
                        size={14}
                        color={plan.kneeStatus === 'blocked' ? '#F87171' : '#FBBF24'}
                        strokeWidth={2.2}
                      />
                      <Text
                        style={[
                          styles.appleReadinessFootnoteText,
                          { color: plan.kneeStatus === 'blocked' ? '#FCA5A5' : '#FDE68A' },
                        ]}
                        numberOfLines={1}
                      >
                        {plan.kneeStatus === 'blocked'
                          ? sCopy.footnoteJumpsPaused
                          : sCopy.footnoteTendonShield}
                      </Text>
                    </View>
                  </>
                )}
              </View>
            </View>

            <View style={styles.appleSectionGroup}>
              <View style={styles.appleSectionHeaderRow}>
                <Text style={styles.appleSectionHeader}>
                  {sCopy.sectionLineup}
                </Text>
                <Text style={styles.appleSectionRightHint}>
                  {sCopy.tapFor3d}
                </Text>
              </View>

              <View style={styles.appleGroupedCard}>
                {lineupItems.map((item, idx) => (
                  <React.Fragment key={item.key}>
                    {idx > 0 && <View style={styles.appleLineupDivider} />}
                    <TouchableOpacity
                      style={styles.appleLineupRow}
                      onPress={() =>
                        setInspectedExercise({
                          slug: item.slug,
                          name: item.name,
                          rxLabel: item.rxLabel,
                          demoVideoUrl: item.demoVideoUrl,
                        })
                      }
                      activeOpacity={0.75}
                    >
                      <ExerciseThumb
                        slug={item.slug}
                        demoVideoUrl={item.demoVideoUrl}
                        language={language}
                        size={52}
                      />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text
                          style={[styles.appleLineupRole, { color: item.roleColor }]}
                          numberOfLines={1}
                        >
                          {item.roleLabel}
                        </Text>
                        <Text style={styles.appleRowTitle} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.appleRowSub} numberOfLines={1}>
                          {item.subtitle}
                        </Text>
                      </View>
                      <ChevronRight size={16} color="#52525B" />
                    </TouchableOpacity>
                  </React.Fragment>
                ))}
              </View>

              {plan.kneeStatus !== 'blocked' && (
                <View style={styles.appleSectionFooterRow}>
                  <Check size={12} color="#34D399" strokeWidth={3} />
                  <Text style={styles.appleSectionFooterText} numberOfLines={1}>
                    {sCopy.activationDoneFooter}
                  </Text>
                </View>
              )}
            </View>

            <TouchableOpacity
              style={styles.primaryCtaBtn}
              onPress={() => {
                setOplRestStartedAt(null);
                restChimePlayedRef.current = false;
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
                  ? sCopy.ctaStartSet1
                  : sCopy.ctaStartProtective}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backStepBtn}
              onPress={() => {
                setStep(kneePain >= 7 ? 'pre_setup' : 'readiness_check');
              }}
              activeOpacity={0.75}
            >
              <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
              <Text style={styles.backStepBtnText}>
                {kneePain >= 7 ? sCopy.backGearKnee : sCopy.backNeuralCheck}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        );
      })()}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 3: SÉRIES OPL POR ENVIO DE VÍDEO 240 FPS (PASSO A PASSO APPLE)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'opl_sets' && plan?.blocks.oplMain && liveTrainingEnabled && !useVideoUpload && (
        <LiveSetFlow
          key={`live-${currentSet}-${currentLoadKg}`}
          currentSet={currentSet}
          totalSets={plan.blocks.oplMain.sets}
          exerciseName={plan.blocks.oplMain.name}
          targetReps={plan.blocks.oplMain.reps}
          prescribedLoadKg={currentLoadKg}
          restSec={plan.blocks.oplMain.restSec}
          restStartedAt={oplRestStartedAt}
          onRestStarted={(ts) => {
            restChimePlayedRef.current = false;
            setOplRestStartedAt(ts);
          }}
          onSetCompleted={handleOplSetCompleted}
          onUseVideoUpload={() => setUseVideoUpload(true)}
          onExit={() => setUseVideoUpload(true)}
        />
      )}

      {step === 'opl_sets' && plan?.blocks.oplMain && (!liveTrainingEnabled || useVideoUpload) && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {liveTrainingEnabled ? (
            <TouchableOpacity
              style={[styles.backStepBtn, { marginBottom: 12 }]}
              onPress={() => setUseVideoUpload(false)}
              activeOpacity={0.75}
            >
              <Text style={[styles.backStepBtnText, { color: '#F43F4A', fontWeight: '800' }]}>
                {language === 'pt'
                  ? 'Voltar para a câmera ao vivo'
                  : language === 'it'
                  ? 'Torna alla fotocamera dal vivo'
                  : language === 'es'
                  ? 'Volver a la cámara en vivo'
                  : 'Back to the live camera'}
              </Text>
            </TouchableOpacity>
          ) : null}
          <VideoSetAnalyzer
            key={`${currentSet}-${currentLoadKg}`}
            currentSet={currentSet}
            totalSets={plan.blocks.oplMain.sets}
            exerciseSlug={plan.blocks.oplMain.guideSlug || plan.blocks.oplMain.exercise.slug}
            exerciseName={plan.blocks.oplMain.name}
            demoVideoUrl={
              plan.blocks.oplMain.guideSlug &&
              plan.blocks.oplMain.guideSlug !== plan.blocks.oplMain.exercise.slug
                ? undefined
                : plan.blocks.oplMain.exercise.demoVideoUrl
            }
            targetReps={plan.blocks.oplMain.reps}
            prescribedLoadKg={currentLoadKg}
            restSec={plan.blocks.oplMain.restSec}
            restStartedAt={oplRestStartedAt}
            onRestStarted={(ts) => {
              restChimePlayedRef.current = false;
              setOplRestStartedAt(ts);
            }}
            targetHeightCm={plan.oplTargetHeightCm || 20}
            executionMode={plan.oplExecutionMode || 'sj_pause'}
            executionReason={plan.oplExecutionReason}
            foundationMode={plan.foundationMode}
            velocityLossCutoffPct={plan.velocityLossCutoffPct}
            onInspectExercise={() =>
              setInspectedExercise({
                slug: plan.blocks.oplMain!.guideSlug || plan.blocks.oplMain!.exercise.slug,
                name: plan.blocks.oplMain!.name,
                rxLabel: `${plan.blocks.oplMain!.sets}×${plan.blocks.oplMain!.reps} • ${
                  currentLoadKg > 0 ? `${currentLoadKg} kg` : '0 kg'
                } • ${formatClock(plan.blocks.oplMain!.restSec)}`,
                demoVideoUrl:
                  plan.blocks.oplMain!.guideSlug &&
                  plan.blocks.oplMain!.guideSlug !== plan.blocks.oplMain!.exercise.slug
                    ? undefined
                    : plan.blocks.oplMain!.exercise.demoVideoUrl,
              })
            }
            onSetCompleted={handleOplSetCompleted}
          />

          <TouchableOpacity
            style={styles.backStepBtn}
            onPress={() => {
              setOplRestStartedAt(null);
              restChimePlayedRef.current = false;
              if (currentSet > 1) {
                setCurrentSet((prev) => Math.max(1, prev - 1));
              } else {
                setStep('plan_overview');
              }
            }}
            activeOpacity={0.75}
          >
            <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
            <Text style={styles.backStepBtnText}>
              {currentSet > 1
                ? fmt(sCopy.backToSet, { set: currentSet - 1 })
                : sCopy.topTitlePrescription}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {step === 'rest_adjust' && plan?.blocks.oplMain && (() => {
        const totalRest = Math.max(1, plan.blocks.oplMain.restSec || 150);
        const pctRestElapsed = Math.max(
          0,
          Math.min(100, ((totalRest - restRemainingSec) / totalRest) * 100)
        );
        const restFinished = restRemainingSec <= 0;
        const hasLoadChange = Boolean(pendingAdjustment && pendingAdjustment.deltaKg !== 0);
        const adjAccent = !pendingAdjustment
          ? '#34D399'
          : pendingAdjustment.deltaKg > 0
          ? '#FBBF24'
          : pendingAdjustment.deltaKg < 0
          ? '#F87171'
          : '#34D399';

        return (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.appleSectionGroup}>
              <Text style={styles.appleSectionHeader}>
                {sCopy.sectionNeuralRest}
              </Text>
              <View style={styles.appleGroupedCard}>
                <View style={styles.appleRestHero}>
                  <Text
                    style={[
                      styles.appleRestDigits,
                      restFinished && { color: '#34D399' },
                    ]}
                  >
                    {formatClock(restRemainingSec)}
                  </Text>
                  <Text style={styles.appleRowSub}>
                    {restFinished
                      ? sCopy.restCompleteMsg
                      : sCopy.restRechargingMsg}
                  </Text>
                  <View style={styles.appleReadinessTrack}>
                    <View
                      style={[
                        styles.appleReadinessFill,
                        {
                          width: `${Math.max(4, pctRestElapsed)}%` as any,
                          backgroundColor: restFinished ? '#059669' : '#E61E2A',
                        },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.appleReadinessDivider} />

                <TouchableOpacity
                  style={styles.appleRestNextRow}
                  onPress={() =>
                    setInspectedExercise({
                      slug: plan.blocks.oplMain!.guideSlug || plan.blocks.oplMain!.exercise.slug,
                      name: plan.blocks.oplMain!.name,
                      rxLabel: `${plan.blocks.oplMain!.sets}×${plan.blocks.oplMain!.reps} • ${currentLoadKg} kg`,
                      demoVideoUrl:
                        plan.blocks.oplMain!.guideSlug &&
                        plan.blocks.oplMain!.guideSlug !== plan.blocks.oplMain!.exercise.slug
                          ? undefined
                          : plan.blocks.oplMain!.exercise.demoVideoUrl,
                    })
                  }
                  activeOpacity={0.75}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={styles.appleRowTitle} numberOfLines={1}>
                      {fmt(sCopy.nextSetOf, {
                        next: currentSet + 1,
                        total: plan.blocks.oplMain.sets,
                      })}
                    </Text>
                    <Text style={styles.appleRowSub} numberOfLines={1}>
                      {plan.blocks.oplMain.name}
                    </Text>
                  </View>
                  <View style={styles.appleInlineLink}>
                    <Text style={styles.appleInlineLinkText}>
                      {sCopy.view3d}
                    </Text>
                    <ChevronRight size={15} color="#71717A" />
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {plan.contrastPairActive && (
              <View style={styles.appleSectionGroup}>
                <Text style={styles.appleSectionHeader}>
                  {sCopy.sectionPape}
                </Text>
                <View style={styles.appleGroupedCard}>
                  <View style={styles.appleEquipRow}>
                    <View style={[styles.appleEquipIcon, styles.appleEquipIconActive]}>
                      <Zap size={17} color="#FFFFFF" strokeWidth={2.3} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={styles.appleRowTitle}>
                        {sCopy.papeTitle}
                      </Text>
                      <Text style={styles.appleRowSub}>
                        {sCopy.papeSub}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {pendingAdjustment && (
              <View style={styles.appleSectionGroup}>
                <Text style={styles.appleSectionHeader}>
                  {sCopy.sectionRealtimeOpl}
                </Text>
                <View style={styles.appleGroupedCard}>
                  <View style={styles.appleReadinessBody}>
                    <View style={styles.appleKneeHeader}>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[styles.appleKneeStatus, { color: adjAccent }]} numberOfLines={1}>
                          {pendingAdjustment.deltaKg > 0
                            ? sCopy.increaseLoad
                            : pendingAdjustment.deltaKg < 0
                            ? sCopy.reduceLoad
                            : sCopy.optimalLoadZone}
                        </Text>
                        <Text style={styles.appleRowSub} numberOfLines={1}>
                          {fmt(sCopy.measuredJump, {
                            cm: pendingAdjustment.measuredHeightCm.toFixed(1),
                          })}
                        </Text>
                      </View>
                      <View style={styles.appleScoreWrap}>
                        <Text style={[styles.appleScoreNum, { color: adjAccent }]}>
                          {pendingAdjustment.deltaKg > 0
                            ? `+${pendingAdjustment.deltaKg}`
                            : pendingAdjustment.deltaKg < 0
                            ? `${pendingAdjustment.deltaKg}`
                            : `${currentLoadKg}`}
                        </Text>
                        <Text style={styles.appleScoreDen}>kg</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.appleReadinessDivider} />

                  <View style={styles.appleReadinessFootnoteRow}>
                    {hasLoadChange ? (
                      <AlertTriangle size={14} color={adjAccent} strokeWidth={2.2} />
                    ) : (
                      <Check size={14} color="#34D399" strokeWidth={2.6} />
                    )}
                    <Text style={styles.appleRestAdviceText}>
                      {pendingAdjustment.message}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {hasLoadChange && pendingAdjustment ? (
              <View style={{ gap: 10 }}>
                <TouchableOpacity
                  style={[styles.primaryCtaBtn, isAdvancingSet && { opacity: 0.65 }]}
                  onPress={() => handleStartNextOplSet(true)}
                  disabled={isAdvancingSet}
                  activeOpacity={0.88}
                >
                  <Text style={styles.primaryCtaText}>
                    {fmt(sCopy.ctaAdjustToKg, { kg: pendingAdjustment.suggestedLoadKg })}
                  </Text>
                  <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, isAdvancingSet && { opacity: 0.65 }]}
                  onPress={() => handleStartNextOplSet(false)}
                  disabled={isAdvancingSet}
                  activeOpacity={0.75}
                >
                  <Text style={styles.secondaryBtnText}>
                    {fmt(sCopy.keepKgBtn, { kg: currentLoadKg })}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.primaryCtaBtn, isAdvancingSet && { opacity: 0.65 }]}
                onPress={() => handleStartNextOplSet(false)}
                disabled={isAdvancingSet}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryCtaText}>
                  {fmt(sCopy.ctaStartNextSetKg, {
                    set: currentSet + 1,
                    kg: currentLoadKg,
                  })}
                </Text>
                <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.backStepBtn}
              onPress={() => {
                setOplRestStartedAt(null);
                restChimePlayedRef.current = false;
                setPendingAdjustment(null);
                setStep('opl_sets');
              }}
              activeOpacity={0.75}
            >
              <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
              <Text style={styles.backStepBtnText}>
                {fmt(sCopy.backToSet, { set: currentSet })}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        );
      })()}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 4: BLOCO COMPLEMENTAR EUR + PROTEÇÃO PATELAR (CARDS FULL-BLEED)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'complement_block' && plan && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Mobilidade protetora (somente quando dor >= 7 bloqueou saltos) */}
          {plan.kneeStatus === 'blocked' && (
            <View style={styles.heroMediaCard}>
              <ExerciseMediaHero
                slug="ankle_mobility"
                tag={sCopy.zeroImpactMobilityTag}
                tagAccent="emerald"
                height={180}
                language={language}
              />
              <View style={styles.heroMediaBody}>
                <View style={styles.heroTitleRow}>
                  <Text style={styles.heroExerciseTitle}>
                    {sCopy.ankleHipMobilityTitle}
                  </Text>
                  <Text style={styles.heroExerciseRx}>1×10</Text>
                </View>
                <ExerciseCueList slug="ankle_mobility" language={language} accent="emerald" />
                <TouchableOpacity
                  style={[styles.heroStepBtn, activationMobilityDone && styles.doneBtnActive]}
                  onPress={() => setActivationMobilityDone((prev) => !prev)}
                  activeOpacity={0.82}
                >
                  <Check size={14} color={activationMobilityDone ? '#34D399' : '#FFFFFF'} />
                  <Text
                    style={[
                      styles.heroStepBtnText,
                      activationMobilityDone && { color: '#34D399' },
                    ]}
                  >
                    {activationMobilityDone
                      ? sCopy.completedBtn
                      : sCopy.completeMobilityBtn}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {plan.blocks.eurComplement && (() => {
            const comp = plan.blocks.eurComplement;
            const compGuide = getExerciseGuide(comp.exercise.slug, language);
            return (
              <View style={styles.heroMediaCard}>
                <ExerciseMediaHero
                  slug={comp.exercise.slug}
                  demoVideoUrl={comp.exercise.demoVideoUrl}
                  tag={`EUR ${plan.eurRatio.toFixed(2)} • ${compGuide.focusTag}`}
                  tagAccent={complementDone ? 'emerald' : 'crimson'}
                  height={186}
                  language={language}
                />

                <View style={styles.heroMediaBody}>
                  <View style={styles.heroTitleRow}>
                    <Text style={styles.heroExerciseTitle} numberOfLines={1}>
                      {comp.name}
                    </Text>
                    <Text
                      style={[
                        styles.heroExerciseRx,
                        complementDone && { color: '#34D399' },
                      ]}
                    >
                      {`${Math.min(complementSetsDone, comp.sets)}/${comp.sets}`}
                    </Text>
                  </View>

                  <View style={styles.compMetricsStrip}>
                    <View style={styles.compMetricCol}>
                      <Text style={styles.compMetricLabel}>{sCopy.setsLabel}</Text>
                      <Text style={styles.compMetricVal}>{comp.sets}</Text>
                    </View>
                    <View style={styles.compMetricSep} />
                    <View style={styles.compMetricCol}>
                      <Text style={styles.compMetricLabel}>{sCopy.repsLabel}</Text>
                      <Text style={styles.compMetricVal}>{comp.reps}</Text>
                    </View>
                    <View style={styles.compMetricSep} />
                    <View style={styles.compMetricCol}>
                      <Text style={styles.compMetricLabel}>{sCopy.restLabel}</Text>
                      <Text style={styles.compMetricVal}>
                        {formatClock(comp.restSec)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.segBarRow}>
                    {Array.from({ length: comp.sets }).map((_, idx) => {
                      const done = idx < complementSetsDone;
                      const curr = !complementDone && idx === complementSetsDone;
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.segBarPiece,
                            done && { backgroundColor: '#10B981' },
                            curr && { backgroundColor: '#E61E2A' },
                          ]}
                        />
                      );
                    })}
                  </View>

                  <TouchableOpacity
                    style={styles.minimalCueToggle}
                    onPress={() => setShowCompSteps((prev) => !prev)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.minimalCueToggleText}>
                      {sCopy.executionCues}
                    </Text>
                    {showCompSteps ? (
                      <ChevronUp size={14} color="#71717A" />
                    ) : (
                      <ChevronDown size={14} color="#71717A" />
                    )}
                  </TouchableOpacity>

                  {showCompSteps && (
                    <ExerciseCueList slug={comp.exercise.slug} language={language} />
                  )}

                  {complementDone ? (
                    <View style={[styles.heroStepBtn, styles.doneBtnActive]}>
                      <Check size={14} color="#34D399" strokeWidth={3} />
                      <Text style={[styles.heroStepBtnText, { color: '#34D399' }]}>
                        {sCopy.blockCompleted}
                      </Text>
                    </View>
                  ) : complementRestSec > 0 ? (
                    <View style={styles.cleanTimerBar}>
                      <View style={styles.cleanTimerLeft}>
                        <Text style={styles.cleanTimerLabel}>{sCopy.restLabel}</Text>
                        <Text style={styles.cleanTimerDigits}>
                          {formatClock(complementRestSec)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.cleanSkipPill}
                        onPress={() => setComplementRestSec(0)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.cleanSkipPillText}>{sCopy.skipArrow}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.setActionBtn}
                      onPress={handleCompleteComplementSet}
                      activeOpacity={0.86}
                    >
                      <Check size={15} color="#FFFFFF" strokeWidth={2.6} />
                      <Text style={styles.setActionBtnText}>
                        {comp.sets === 1
                          ? fmt(sCopy.completeSingleSet, { reps: comp.reps })
                          : fmt(sCopy.completeSetOf, {
                              curr: complementSetsDone + 1,
                              total: comp.sets,
                            })}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {complementSetsDone > 0 && (
                    <TouchableOpacity
                      style={styles.undoSetBtn}
                      onPress={() => {
                        setComplementRestSec(0);
                        setComplementDone(false);
                        setComplementSetsDone((prev) => Math.max(0, prev - 1));
                      }}
                      activeOpacity={0.75}
                    >
                      <RotateCcw size={11} color="#71717A" strokeWidth={2.2} />
                      <Text style={styles.undoSetText}>{sCopy.undoLastSet}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })()}

          {plan.blocks.kneeIsometric && (() => {
            const iso = plan.blocks.kneeIsometric;
            const isoGuide = getExerciseGuide(iso.exercise.slug, language);
            const totalPhaseSec = isoPhase === 'resting' ? iso.restSec : iso.reps;
            const pctElapsed =
              totalPhaseSec > 0
                ? Math.min(100, Math.max(0, ((totalPhaseSec - isoTimerSec) / totalPhaseSec) * 100))
                : 0;

            return (
              <View style={styles.heroMediaCard}>
                <ExerciseMediaHero
                  slug={iso.exercise.slug}
                  demoVideoUrl={iso.exercise.demoVideoUrl}
                  tag={`${sCopy.tendonPrefix} • ${isoGuide.focusTag}`}
                  tagAccent="emerald"
                  height={186}
                  language={language}
                />

                <View style={styles.heroMediaBody}>
                  <View style={styles.heroTitleRow}>
                    <Text style={styles.heroExerciseTitle} numberOfLines={1}>
                      {iso.name}
                    </Text>
                    <Text
                      style={[
                        styles.heroExerciseRx,
                        isometricDone && { color: '#34D399' },
                      ]}
                    >
                      {`${Math.min(isometricSetsDone, iso.sets)}/${iso.sets}`}
                    </Text>
                  </View>

                  <View style={styles.compMetricsStrip}>
                    <View style={styles.compMetricCol}>
                      <Text style={styles.compMetricLabel}>{sCopy.setsLabel}</Text>
                      <Text style={styles.compMetricVal}>{iso.sets}</Text>
                    </View>
                    <View style={styles.compMetricSep} />
                    <View style={styles.compMetricCol}>
                      <Text style={styles.compMetricLabel}>{sCopy.holdLabel}</Text>
                      <Text style={styles.compMetricVal}>{`${iso.reps}s`}</Text>
                    </View>
                    <View style={styles.compMetricSep} />
                    <View style={styles.compMetricCol}>
                      <Text style={styles.compMetricLabel}>{sCopy.restLabel}</Text>
                      <Text style={styles.compMetricVal}>
                        {formatClock(iso.restSec)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.segBarRow}>
                    {Array.from({ length: iso.sets }).map((_, idx) => {
                      const done = idx < isometricSetsDone;
                      const curr = !isometricDone && idx === isometricSetsDone;
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.segBarPiece,
                            done && { backgroundColor: '#10B981' },
                            curr && { backgroundColor: '#34D399' },
                          ]}
                        />
                      );
                    })}
                  </View>

                  <TouchableOpacity
                    style={styles.minimalCueToggle}
                    onPress={() => setShowIsoSteps((prev) => !prev)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.minimalCueToggleText}>
                      {sCopy.executionCues}
                    </Text>
                    {showIsoSteps ? (
                      <ChevronUp size={14} color="#71717A" />
                    ) : (
                      <ChevronDown size={14} color="#71717A" />
                    )}
                  </TouchableOpacity>

                  {showIsoSteps && (
                    <ExerciseCueList
                      slug={iso.exercise.slug}
                      language={language}
                      accent="emerald"
                    />
                  )}

                  {isometricDone ? (
                    <View style={[styles.heroStepBtn, styles.doneBtnActive]}>
                      <Check size={14} color="#34D399" strokeWidth={3} />
                      <Text style={[styles.heroStepBtnText, { color: '#34D399' }]}>
                        {sCopy.isoCompleted}
                      </Text>
                    </View>
                  ) : isoPhase === 'resting' ? (
                    <View style={styles.cleanTimerBar}>
                      <View style={styles.cleanTimerLeft}>
                        <Text style={styles.cleanTimerLabel}>{sCopy.restLabel}</Text>
                        <Text style={styles.cleanTimerDigits}>
                          {formatClock(isoTimerSec)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.cleanSkipPill}
                        onPress={() => {
                          setIsoRunning(false);
                          setIsoPhase('ready');
                          setIsoTimerSec(iso.reps);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.cleanSkipPillText}>{sCopy.skipArrow}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      <View style={styles.cleanTimerBar}>
                        <View style={styles.cleanTimerLeft}>
                          <Text
                            style={[
                              styles.cleanTimerLabel,
                              isoPhase === 'holding' && { color: '#34D399' },
                            ]}
                          >
                            {isoPhase === 'holding'
                              ? fmt(sCopy.setOfUpper, {
                                  curr: isometricSetsDone + 1,
                                  total: iso.sets,
                                })
                              : sCopy.timerUpper}
                          </Text>
                          <Text
                            style={[
                              styles.cleanTimerDigits,
                              isoPhase === 'holding' && { color: '#34D399' },
                            ]}
                          >
                            {formatClock(isoTimerSec)}
                          </Text>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {isoPhase === 'holding' && (
                            <TouchableOpacity
                              style={styles.cleanResetIcon}
                              onPress={() => {
                                setIsoRunning(false);
                                setIsoPhase('ready');
                                setIsoTimerSec(iso.reps);
                              }}
                              activeOpacity={0.8}
                            >
                              <RotateCcw size={14} color="#A1A1AA" />
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={[
                              styles.cleanPlayPill,
                              isoRunning && { backgroundColor: '#222227' },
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
                              <Pause size={13} color="#FFFFFF" />
                            ) : (
                              <Play size={13} color="#FFFFFF" fill="#FFFFFF" />
                            )}
                            <Text style={styles.cleanPlayPillText}>
                              {isoRunning
                                ? sCopy.pauseBtn
                                : isoPhase === 'holding'
                                ? sCopy.resumeBtn
                                : fmt(sCopy.startSecBtn, { sec: iso.reps })}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {isoPhase === 'holding' && (
                        <View style={styles.timerProgressTrack}>
                          <View
                            style={[
                              styles.timerProgressFill,
                              { width: `${pctElapsed}%` as any, backgroundColor: '#10B981' },
                            ]}
                          />
                        </View>
                      )}

                      <TouchableOpacity
                        style={styles.manualSetSkipBtn}
                        onPress={handleManualCompleteIsoSet}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.manualSetSkipText}>
                          {fmt(sCopy.completeSetManually, { set: isometricSetsDone + 1 })}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {isometricSetsDone > 0 && (
                    <TouchableOpacity
                      style={styles.undoSetBtn}
                      onPress={() => {
                        setIsoRunning(false);
                        setIsoPhase('ready');
                        setIsoTimerSec(iso.reps);
                        setIsometricDone(false);
                        setIsometricSetsDone((prev) => Math.max(0, prev - 1));
                      }}
                      activeOpacity={0.75}
                    >
                      <RotateCcw size={11} color="#71717A" strokeWidth={2.2} />
                      <Text style={styles.undoSetText}>{sCopy.undoLastSet}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })()}

          {(() => {
            const allBlocksDone =
              (!plan.blocks.eurComplement || complementDone) &&
              (!plan.blocks.kneeIsometric || isometricDone);
            return (
              <TouchableOpacity
                style={allBlocksDone ? styles.primaryCtaBtn : styles.secondaryFinishBtn}
                onPress={() => finishEntireWorkout(currentLoadKg, totalJumpsCompleted)}
                activeOpacity={0.88}
              >
                <Check
                  size={16}
                  color={allBlocksDone ? '#FFFFFF' : '#A1A1AA'}
                  strokeWidth={2.5}
                />
                <Text
                  style={
                    allBlocksDone ? styles.primaryCtaText : styles.secondaryFinishText
                  }
                >
                  {allBlocksDone ? sCopy.ctaFinishWorkout : sCopy.ctaFinishNow}
                </Text>
              </TouchableOpacity>
            );
          })()}

          <TouchableOpacity
            style={styles.backStepBtn}
            onPress={() => {
              setOplRestStartedAt(null);
              restChimePlayedRef.current = false;
              if (plan.blocks.oplMain) {
                setCurrentSet(plan.blocks.oplMain.sets);
                setStep('opl_sets');
              } else {
                setStep('plan_overview');
              }
            }}
            activeOpacity={0.75}
          >
            <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
            <Text style={styles.backStepBtnText}>
              {plan.blocks.oplMain
                ? fmt(sCopy.backToSetOpl, { set: plan.blocks.oplMain.sets })
                : sCopy.topTitlePrescription}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PASSO 5: RESUMO FINAL DO TREINO (APPLE FITNESS+ INSET GROUPED)
      ══════════════════════════════════════════════════════════════ */}
      {step === 'summary' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.appleGroupedCard}>
            <View style={styles.appleSummaryHero}>
              <View style={styles.appleSummaryMedallion}>
                <Check size={24} color="#34D399" strokeWidth={3} />
              </View>
              <Text style={styles.appleSummaryTitle}>{copy.summaryTitle}</Text>
              <Text style={styles.appleSummarySub}>{copy.summarySub}</Text>
            </View>

            <View style={styles.appleReadinessDivider} />

            <View style={styles.appleSummaryStatsRow}>
              <View style={styles.appleSummaryStatCol}>
                <Text style={styles.appleSummaryStatLabel}>{copy.loadedJumpsStat}</Text>
                <Text style={styles.appleSummaryStatNum}>{totalJumpsCompleted}</Text>
              </View>
              <View style={styles.appleSummaryStatSep} />
              <View style={styles.appleSummaryStatCol}>
                <Text style={styles.appleSummaryStatLabel}>{copy.avgLoadStat}</Text>
                <View style={styles.appleScoreWrap}>
                  <Text style={styles.appleSummaryStatNum}>{currentLoadKg}</Text>
                  <Text style={styles.appleScoreDen}> kg</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.appleSectionGroup}>
            <Text style={styles.appleSectionHeader}>
              {sCopy.sectionNeuralRecovery}
            </Text>
            <View style={styles.appleGroupedCard}>
              <View style={styles.appleEquipRow}>
                <View style={[styles.appleEquipIcon, styles.appleSummaryShieldTile]}>
                  <ShieldCheck size={17} color="#34D399" strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.appleRowTitle}>
                    {sCopy.recoveryWindow48h}
                  </Text>
                  <Text style={styles.appleSummaryRecoveryText}>{copy.recoveryTip}</Text>
                </View>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryCtaBtn}
            onPress={() => navigate('Dashboard')}
            activeOpacity={0.88}
          >
            <Text style={styles.primaryCtaText}>{copy.backHomeBtn}</Text>
            <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>

          {plan && (
            <TouchableOpacity
              style={styles.backStepBtn}
              onPress={() => {
                if (plan.blocks.eurComplement || plan.blocks.kneeIsometric) {
                  setStep('complement_block');
                } else if (plan.blocks.oplMain) {
                  setStep('opl_sets');
                } else {
                  setStep('plan_overview');
                }
              }}
              activeOpacity={0.75}
            >
              <ArrowLeft size={14} color="#71717A" strokeWidth={2.2} />
              <Text style={styles.backStepBtnText}>{sCopy.backToWorkout}</Text>
            </TouchableOpacity>
          )}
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
    backgroundColor: '#0A0A0B',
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
    backgroundColor: '#E61E2A',
  },
  eyebrow: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#8A8A95',
    letterSpacing: 1.4,
  },
  topBarTitle: {
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#18181B',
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
    backgroundColor: '#A3151E',
  },
  stepperRailCurrent: {
    backgroundColor: '#E61E2A',
  },
  stepperLabelsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperMetaText: {
    fontFamily: Fonts.mono,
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
    backgroundColor: '#18181B',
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
    backgroundColor: '#E61E2A',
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
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  telemetryCmjLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.8,
  },
  telemetryCmjVal: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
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
    backgroundColor: '#18181B',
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
    backgroundColor: '#222227',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '800',
    color: '#D4D4D8',
    fontVariant: ['tabular-nums'],
  },
  sectionLabel: {
    fontFamily: Fonts.mono,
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
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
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
    backgroundColor: '#111114',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.065)',
  },
  equipRowCardActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    borderColor: '#E61E2A',
  },
  equipIconTile: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  equipIconTileActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.18)',
    borderColor: 'rgba(230, 30, 42, 0.55)',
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
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  equipLoadPillActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderColor: 'rgba(230, 30, 42, 0.45)',
  },
  equipLoadText: {
    fontFamily: Fonts.mono,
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
    backgroundColor: '#E61E2A',
    borderColor: '#E61E2A',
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
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
  },
  painRailShell: {
    backgroundColor: '#111114',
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
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  painPillText: {
    fontFamily: Fonts.mono,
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
    backgroundColor: '#111114',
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
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.42)',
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
    backgroundColor: '#18181B',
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
    borderColor: '#E61E2A',
  },
  zoneTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  readinessPctText: {
    fontFamily: Fonts.mono,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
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
    color: '#FFFFFF',
    marginTop: 2,
  },
  planBlockCue: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
    lineHeight: 15,
  },
  planBlockRx: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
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
    backgroundColor: '#111114',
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
    backgroundColor: '#18181B',
  },
  activationCheckboxDone: {
    borderColor: '#10B981',
    backgroundColor: '#059669',
  },
  accordionCard: {
    backgroundColor: '#111114',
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
    backgroundColor: '#222227',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  accordionDoneBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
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
    fontFamily: Fonts.mono,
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
    backgroundColor: '#111114',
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
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  setPillChipActive: {
    borderColor: '#E61E2A',
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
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
    backgroundColor: '#E61E2A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  setActionBtnText: {
    fontFamily: Fonts.display,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  inlineTimerBox: {
    backgroundColor: '#111114',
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
    fontFamily: Fonts.mono,
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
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
    backgroundColor: '#222227',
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

  // ── LUXURY FULL-BLEED WORKOUT CARDS (Apple Fitness+ / Whoop Aesthetic) ──
  heroMediaCard: {
    backgroundColor: '#18181B',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroMediaBody: {
    padding: 16,
    gap: 13,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroExerciseTitle: {
    fontFamily: Fonts.display,
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroExerciseRx: {
    fontFamily: Fonts.mono,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#A1A1AA',
    fontVariant: ['tabular-nums'],
  },
  heroStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#222227',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  heroStepBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  iosSegmentedShell: {
    flexDirection: 'row',
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 2,
  },
  iosSegmentTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 36,
    borderRadius: 10,
    paddingHorizontal: 6,
  },
  iosSegmentTabActive: {
    backgroundColor: '#27272A',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 2,
  },
  iosSegmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
    letterSpacing: -0.1,
  },
  iosSegmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // ── APPLE iOS INSET GROUPED SETUP (ETAPA 1 DE 4) ──
  appleWarnStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  appleWarnText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#FDE68A',
  },
  appleSectionGroup: {
    gap: 8,
  },
  appleSectionHeader: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.9,
    paddingLeft: 6,
  },
  appleGroupedCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    overflow: 'hidden',
  },
  appleInsetDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginLeft: 64,
  },
  appleEquipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  appleEquipIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#222227',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleEquipIconActive: {
    backgroundColor: '#E61E2A',
  },
  appleRowTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#E4E4E7',
    letterSpacing: -0.2,
  },
  appleRowSub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8E8E93',
  },
  appleRowLoad: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    fontWeight: '700',
    color: '#71717A',
    fontVariant: ['tabular-nums'],
  },
  appleCheckSlot: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleKneeCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 14,
  },
  appleKneeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  appleKneeStatus: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  appleScoreWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
  },
  appleScoreNum: {
    fontFamily: Fonts.display,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  appleScoreDen: {
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
  },
  applePainTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#222227',
    borderRadius: 12,
    padding: 3,
    height: 40,
  },
  applePainCell: {
    flex: 1,
    height: '100%',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applePainCellText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '600',
    color: '#8E8E93',
    fontVariant: ['tabular-nums'],
  },
  applePainCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  applePainLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  applePainLegend: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#636366',
  },
  appleSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 6,
  },
  appleSectionRightHint: {
    fontSize: 11,
    fontWeight: '600',
    color: '#636366',
  },
  appleReadinessBody: {
    padding: 16,
    gap: 12,
  },
  appleReadinessTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#222227',
    overflow: 'hidden',
  },
  appleReadinessFill: {
    height: '100%',
    borderRadius: 3,
  },
  appleReadinessDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginLeft: 16,
  },
  appleReadinessFootnoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  appleReadinessFootnoteText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  appleLineupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  appleLineupDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginLeft: 78,
  },
  appleLineupRole: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  appleSectionFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingTop: 2,
  },
  appleSectionFooterText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8E8E93',
  },
  appleRestHero: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
    gap: 10,
  },
  appleRestDigits: {
    fontFamily: Fonts.display,
    fontSize: 52,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  appleRestNextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  appleInlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  appleInlineLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8E8E93',
  },
  appleRestAdviceText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: '#D4D4D8',
    lineHeight: 17,
  },
  appleSummaryHero: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    gap: 8,
  },
  appleSummaryMedallion: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(5, 150, 105, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  appleSummaryTitle: {
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  appleSummarySub: {
    fontSize: 12.5,
    color: '#8E8E93',
    textAlign: 'center',
    lineHeight: 18,
  },
  appleSummaryStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 10,
  },
  appleSummaryStatCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  appleSummaryStatSep: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  appleSummaryStatLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  appleSummaryStatNum: {
    fontFamily: Fonts.display,
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  appleSummaryShieldTile: {
    backgroundColor: 'rgba(5, 150, 105, 0.14)',
  },
  appleSummaryRecoveryText: {
    fontSize: 12,
    color: '#8E8E93',
    lineHeight: 17,
  },

  // Compact Prescription Playlist
  readinessCompactCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  readinessCompactMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  readinessBigPct: {
    fontFamily: Fonts.display,
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  kneeInlineNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  kneeInlineNoteText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  playlistCard: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  playlistHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  playlistHint: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#71717A',
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  playlistName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  playlistSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#71717A',
  },
  doneActivationStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 12,
    paddingBottom: 2,
  },
  doneActivationText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#34D399',
  },

  // Minimal Hairline Set Progress + Sleek Timers
  segBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  segBarPiece: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  segBarCount: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    marginLeft: 4,
    fontVariant: ['tabular-nums'],
  },
  minimalCueToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  minimalCueToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  cleanTimerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111114',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  cleanTimerLeft: {
    gap: 1,
  },
  cleanTimerLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 0.9,
  },
  cleanTimerDigits: {
    fontFamily: Fonts.mono,
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  cleanSkipPill: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#222227',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanSkipPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cleanPlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#059669',
  },
  cleanPlayPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cleanResetIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Rest & Real-Time Load Adjustment
  restCenterBox: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  restClockText: {
    fontFamily: Fonts.display,
    fontSize: 44,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  adjustCard: {
    backgroundColor: '#111114',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  adjustCardHighlight: {
    borderColor: '#E61E2A',
  },
  adjustCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  adjustBtnsRow: {
    gap: 8,
    marginTop: 4,
  },
  rxPillLine: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Executive Matte Crimson CTA & Secondary Buttons
  primaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#E61E2A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    height: 54,
    borderRadius: 15,
    paddingHorizontal: 18,
  },
  primaryCtaProtective: {
    backgroundColor: '#A3151E',
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  primaryCtaText: {
    fontFamily: Fonts.display,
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
    backgroundColor: '#111114',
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
    backgroundColor: '#18181B',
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
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  summaryStatsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryStatItem: {
    flex: 1,
    backgroundColor: '#111114',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 4,
  },
  summaryStatValue: {
    fontFamily: Fonts.display,
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },

  // Activation Interval Strip (Foto 1)
  activationRestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#111114',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  activationRestLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  activationRestKicker: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.8,
  },
  activationRestSub: {
    fontFamily: Fonts.mono,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#E4E4E7',
    fontVariant: ['tabular-nums'],
  },
  activationRestBtn: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#222227',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activationRestBtnActive: {
    backgroundColor: 'rgba(5, 150, 105, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  activationRestBtnText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },

  // Complement 3-Column Apple Health Metrics Strip (Foto 4)
  compMetricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111114',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    paddingVertical: 10,
  },
  compMetricCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  compMetricSep: {
    width: 1,
    height: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  compMetricLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.7,
  },
  compMetricVal: {
    fontFamily: Fonts.mono,
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  undoSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 4,
  },
  undoSetText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#71717A',
  },
  secondaryFinishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 18,
  },
  secondaryFinishText: {
    color: '#D4D4D8',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
