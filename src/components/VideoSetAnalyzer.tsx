import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import {
  Video,
  Camera,
  Zap,
  Upload,
  Check,
  RotateCcw,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  SlidersHorizontal,
  ZoomIn,
  Plus,
  Trash2,
  AlertTriangle,
  Timer,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import {
  analyzeJumpVideo,
  calculateJumpHeightCm,
  detectVideoFpsFromUrl,
  preloadPoseModel,
  resolveEffectiveSlowMoFactor,
  RecordingSpeedMode,
} from '../utils/jumpVideoAnalyzer';
import { LiveRep, LiveSetMeta } from './LiveWorkoutCamera';
import { ExerciseMediaHero } from './ExerciseTutorialCard';
import { OplExecutionMode } from '../services/trainingEngine';

interface RepSlot {
  takeoffTime: number | null;
  landingTime: number | null;
}

interface VideoSetAnalyzerProps {
  currentSet: number;
  totalSets: number;
  exerciseSlug: string;
  exerciseName: string;
  demoVideoUrl?: string | null;
  targetReps: number;
  prescribedLoadKg: number;
  restSec?: number;
  restStartedAt?: number | null;
  onRestStarted?: (startedAtMs: number) => void;
  targetHeightCm?: number;
  executionMode?: OplExecutionMode;
  executionReason?: string;
  foundationMode?: boolean;
  velocityLossCutoffPct?: number;
  onInspectExercise?: () => void;
  onSetCompleted: (
    repsCount: number,
    avgHeightCm: number,
    finalLossPercent: number,
    bestJumpCm?: number,
    repsList?: LiveRep[],
    meta?: LiveSetMeta
  ) => void;
}

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const VideoSetAnalyzer: React.FC<VideoSetAnalyzerProps> = ({
  currentSet,
  totalSets,
  exerciseSlug,
  exerciseName,
  demoVideoUrl,
  targetReps,
  prescribedLoadKg,
  restSec = 150,
  restStartedAt = null,
  onRestStarted,
  targetHeightCm = 20,
  executionMode = 'sj_pause',
  executionReason,
  foundationMode = false,
  velocityLossCutoffPct = 10,
  onInspectExercise,
  onSetCompleted,
}) => {
  const { language } = useApp();
  const isPt = language === 'pt';
  const isSjPause = !foundationMode && executionMode === 'sj_pause';

  // Fases: 'ready' (passo a passo + importar) -> 'fps' (confirmar 240 fps + analisar) -> 'summary' (resumo 1-toque + ajuste opcional)
  const [phase, setPhase] = useState<'ready' | 'fps' | 'summary'>('ready');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>('');
  const [speedMode, setSpeedMode] = useState<RecordingSpeedMode>('slow240');
  const [videoFps, setVideoFps] = useState<number>(30);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localRestStartedAt, setLocalRestStartedAt] = useState<number | null>(restStartedAt);
  const [restRemainingLive, setRestRemainingLive] = useState<number>(restSec);

  // Slots de repetições detectadas na série (até 6 saltos)
  const [slots, setSlots] = useState<RepSlot[]>([]);
  const [showEditor, setShowEditor] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [activeEvent, setActiveEvent] = useState<'takeoff' | 'landing'>('takeoff');
  const [videoDuration, setVideoDuration] = useState<number>(10);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [videoZoom, setVideoZoom] = useState<1 | 2.5 | 4>(1);
  const [footFocus, setFootFocus] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.8 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const analysisCancelRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);

  const effectiveRestStart = restStartedAt ?? localRestStartedAt;

  // Cronômetro de descanso correndo ao vivo assim que o vídeo da série é importado (durante calibragem + revisão!)
  useEffect(() => {
    if (!effectiveRestStart) {
      setRestRemainingLive(restSec);
      return;
    }
    const updateClock = () => {
      const elapsed = Math.floor((Date.now() - effectiveRestStart) / 1000);
      setRestRemainingLive(Math.max(0, restSec - Math.max(0, elapsed)));
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [effectiveRestStart, restSec]);

  const computeSlot = (slot: RepSlot) => {
    if (
      slot.takeoffTime !== null &&
      slot.landingTime !== null &&
      slot.landingTime > slot.takeoffTime
    ) {
      const rawDelta = Math.max(0, slot.landingTime - slot.takeoffTime);
      const effectiveFactor = resolveEffectiveSlowMoFactor(rawDelta, speedMode);
      const flightSec = Math.round((rawDelta / effectiveFactor) * 1000) / 1000;
      const heightCm = calculateJumpHeightCm(flightSec);
      return {
        valid: true,
        rawDelta,
        effectiveFactor,
        flightSec,
        flightMs: Math.round(flightSec * 1000),
        heightCm,
      };
    }
    return {
      valid: false,
      rawDelta: 0,
      effectiveFactor: 1,
      flightSec: 0,
      flightMs: 0,
      heightCm: 0,
    };
  };

  const slotStats = slots.map(computeSlot);
  const validEntries = slotStats
    .map((s, idx) => ({ ...s, idx }))
    .filter((s) => s.valid);
  const peakHeight =
    validEntries.length > 0
      ? Math.round(Math.max(...validEntries.map((s) => s.heightCm)) * 10) / 10
      : 0;
  const lastValid = validEntries.length > 0 ? validEntries[validEntries.length - 1] : null;
  const rawFinalLoss =
    peakHeight > 0 && lastValid
      ? Math.max(0, Math.round(((peakHeight - lastValid.heightCm) / peakHeight) * 100 * 10) / 10)
      : 0;
  const finalLoss = Math.abs(rawFinalLoss) < 0.05 ? 0 : rawFinalLoss;
  const fatigueReached = validEntries.length >= 2 && finalLoss >= velocityLossCutoffPct;

  const seekTo = (t: number) => {
    const v = videoRef.current;
    const clamped = Math.max(0, Math.min(videoDuration, t));
    setCurrentTime(Math.round(clamped * 1000) / 1000);
    if (v) {
      try {
        v.pause();
        isPlayingRef.current = false;
        setIsPlaying(false);
        v.currentTime = clamped;
      } catch {}
    }
  };

  const stepFrame = (delta: number) => {
    const step = 1 / Math.max(15, videoFps);
    seekTo(currentTime + delta * step);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlayingRef.current) {
      v.pause();
      isPlayingRef.current = false;
      setIsPlaying(false);
    } else {
      v.playbackRate = 0.25;
      v.muted = true;
      v.play()
        .then(() => {
          isPlayingRef.current = true;
          setIsPlaying(true);
        })
        .catch(() => {});
    }
  };

  const handleVideoSelected = (event: any, fromNativeCapture = false) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setVideoName(file.name || 'serie_opl.mp4');
    if (fromNativeCapture) {
      setSpeedMode('normal');
    }
    setErrorMsg(null);
    setSlots([]);
    setShowEditor(false);
    setActiveIdx(0);
    setVideoZoom(1);
    setPhase('fps');
    // Assim que a série termina e o vídeo entra para calibragem, o descanso já começa a correr!
    if (!effectiveRestStart) {
      const now = Date.now();
      setLocalRestStartedAt(now);
      onRestStarted?.(now);
    }
    detectVideoFpsFromUrl(url)
      .then((f) => setVideoFps(f))
      .catch(() => {});
    preloadPoseModel();
  };

  const handleSkipAiToManual = () => {
    analysisCancelRef.current = true;
    setIsAnalyzing(false);
    setErrorMsg(null);
    setSlots((prev) =>
      prev.length > 0 ? prev : [{ takeoffTime: null, landingTime: null }]
    );
    setActiveIdx(0);
    setActiveEvent('takeoff');
    setShowEditor(true);
    setPhase('summary');
  };

  const handleAnalyzeSet = async () => {
    if (!videoUrl) return;
    analysisCancelRef.current = false;
    setIsAnalyzing(true);
    setProgress(0);
    setErrorMsg(null);

    try {
      const maxDetect = Math.max(5, Math.min(8, targetReps + 1));
      const result = await analyzeJumpVideo(
        videoUrl,
        speedMode,
        (p) => {
          if (!analysisCancelRef.current) setProgress(p);
        },
        videoFps,
        isSjPause ? 'SJ' : 'CMJ',
        maxDetect,
        () => analysisCancelRef.current
      );

      if (analysisCancelRef.current || result.error === 'cancelled') return;

      if (result.fps) setVideoFps(result.fps);
      if (result.footFocus) setFootFocus(result.footFocus);
      if (result.detectedFactor && result.detectedFactor > 1 && speedMode === 'normal') {
        setSpeedMode(result.detectedFactor >= 8 ? 'slow240' : 'slow120');
      }

      if (result.error === 'model_load_failed') {
        setErrorMsg(
          isPt
            ? 'Sem conexão para carregar a IA. Marque os saltos abaixo ou conclua sem vídeo.'
            : 'Could not load AI model. Mark jumps below or finish without video.'
        );
        setSlots([{ takeoffTime: null, landingTime: null }]);
        setShowEditor(true);
        setPhase('summary');
        return;
      }

      if (result.error === 'no_person' || result.jumps.length === 0) {
        setErrorMsg(
          isPt
            ? 'Nenhum salto detectado automaticamente. Ajuste manualmente abaixo ou troque o vídeo.'
            : 'No jump detected automatically. Mark frames below or pick another video.'
        );
        setSlots([{ takeoffTime: null, landingTime: null }]);
        setShowEditor(true);
        setPhase('summary');
        return;
      }

      const detectedSlots: RepSlot[] = result.jumps.map((j) => ({
        takeoffTime: j.takeoffTime,
        landingTime: j.landingTime,
      }));
      setSlots(detectedSlots);
      setActiveIdx(0);
      setActiveEvent('takeoff');
      if (detectedSlots[0]?.takeoffTime !== null) {
        setCurrentTime(detectedSlots[0].takeoffTime);
      }
      setShowEditor(false);
      setPhase('summary');
    } catch {
      if (analysisCancelRef.current) return;
      setErrorMsg(
        isPt
          ? 'Erro ao ler o vídeo. Tente importar novamente ou marque os saltos abaixo.'
          : 'Error reading video. Try another clip or mark frames below.'
      );
      setSlots([{ takeoffTime: null, landingTime: null }]);
      setShowEditor(true);
      setPhase('summary');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmSet = () => {
    if (validEntries.length === 0 || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const liveReps: LiveRep[] = validEntries.map((entry, idx) => {
      const lossRaw =
        peakHeight > 0
          ? Math.max(
              0,
              Math.round(((peakHeight - entry.heightCm) / peakHeight) * 100 * 10) / 10
            )
          : 0;
      return {
        repNumber: idx + 1,
        heightCm: entry.heightCm,
        flightTimeMs: entry.flightMs,
        lossPercent: Math.abs(lossRaw) < 0.05 ? 0 : lossRaw,
        timestamp: Date.now(),
        isManual: false,
      };
    });

    const avg =
      Math.round((liveReps.reduce((a, b) => a + b.heightCm, 0) / liveReps.length) * 10) / 10;

    // Mediana das 2 melhores reps da série para calibrar a carga OPL com máxima estabilidade
    const sortedDesc = [...liveReps].map((r) => r.heightCm).sort((a, b) => b - a);
    const representativeJump =
      sortedDesc.length >= 2
        ? Math.round(((sortedDesc[0] + sortedDesc[1]) / 2) * 10) / 10
        : sortedDesc[0];

    const effectiveCameraFps =
      speedMode === 'slow240' ? 240 : speedMode === 'slow120' ? 120 : videoFps;

    onSetCompleted(liveReps.length, avg, finalLoss, peakHeight, liveReps, {
      hasManualReps: false,
      cameraFps: effectiveCameraFps,
      cameraRepsCount: liveReps.length,
      representativeCameraJumpCm: representativeJump,
    });
  };

  const handleSkipWithoutVideo = () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    const manualReps: LiveRep[] = Array.from({ length: Math.max(1, targetReps) }).map((_, i) => ({
      repNumber: i + 1,
      heightCm: 0,
      flightTimeMs: 0,
      lossPercent: 0,
      timestamp: Date.now(),
      isManual: true,
    }));
    onSetCompleted(targetReps, 0, 0, 0, manualReps, {
      hasManualReps: true,
      cameraFps: 0,
      cameraRepsCount: 0,
      representativeCameraJumpCm: null,
    });
  };

  const handleResetVideo = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setVideoName('');
    setSlots([]);
    setErrorMsg(null);
    setShowEditor(false);
    setPhase('ready');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const activeSlot = slots[activeIdx] || { takeoffTime: null, landingTime: null };

  const markEventAtCurrent = (kind: 'takeoff' | 'landing') => {
    const t = Math.round(currentTime * 1000) / 1000;
    setSlots((prev) => {
      const next = prev.length > 0 ? prev.map((s) => ({ ...s })) : [{ takeoffTime: null, landingTime: null }];
      const idx = Math.min(activeIdx, next.length - 1);
      if (kind === 'takeoff') {
        next[idx].takeoffTime = t;
      } else {
        next[idx].landingTime = t;
      }
      return next;
    });
    setActiveEvent(kind);
  };

  const addManualSlot = () => {
    setSlots((prev) => {
      const next = [...prev, { takeoffTime: null, landingTime: null }];
      setActiveIdx(next.length - 1);
      setActiveEvent('takeoff');
      return next;
    });
  };

  const removeActiveSlot = () => {
    if (slots.length <= 1) {
      setSlots([{ takeoffTime: null, landingTime: null }]);
      setActiveIdx(0);
      return;
    }
    setSlots((prev) => {
      const next = prev.filter((_, i) => i !== activeIdx);
      setActiveIdx(Math.max(0, Math.min(activeIdx, next.length - 1)));
      return next;
    });
  };

  const isLastSet = currentSet >= totalSets;

  return (
    <View style={styles.wrapper}>
      {/* Inputs ocultos: galeria (240 fps) + câmera nativa direta (30/60 fps) */}
      <input
        ref={fileInputRef as any}
        type="file"
        accept="video/*"
        onChange={(e) => handleVideoSelected(e, false)}
        style={{ display: 'none' }}
      />
      <input
        ref={cameraCaptureInputRef as any}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={(e) => handleVideoSelected(e, true)}
        style={{ display: 'none' }}
      />

      {/* ── PROGRESSO DAS SÉRIES (MESMO PADRÃO DO STEPPER APPLE) ── */}
      <View style={styles.setHeaderBlock}>
        <View style={styles.setProgressRow}>
          {Array.from({ length: totalSets }).map((_, idx) => {
            const setNum = idx + 1;
            return (
              <View
                key={setNum}
                style={[
                  styles.setProgressRail,
                  setNum < currentSet && styles.setProgressRailDone,
                  setNum === currentSet && styles.setProgressRailActive,
                ]}
              />
            );
          })}
        </View>
        <View style={styles.setMetaRow}>
          <Text style={styles.setMetaLeft}>
            {isPt
              ? `SÉRIE ${currentSet} DE ${totalSets}`
              : `SET ${currentSet} OF ${totalSets}`}
          </Text>
          <Text style={styles.setMetaRight}>
            {foundationMode
              ? `${targetReps} reps · ${isPt ? 'Alvo ~20 cm' : '~20 cm'}`
              : `${prescribedLoadKg} kg · ${targetReps} reps`}
          </Text>
        </View>
      </View>

      {/* ══════════════════════════════════════════════════════════════
          FASE 1: PALCO 3D APPLE FITNESS+ + PASSO A PASSO INSET GROUPED
      ══════════════════════════════════════════════════════════════ */}
      {phase === 'ready' && (
        <View style={styles.phaseStack}>
          {/* Card 1: Vídeo 3D Full-Bleed do exercício + barra de título clicável */}
          <View style={styles.heroCard}>
            <ExerciseMediaHero
              slug={exerciseSlug}
              demoVideoUrl={demoVideoUrl}
              height={158}
              language={language}
            />
            <TouchableOpacity
              style={styles.heroFooterRow}
              onPress={onInspectExercise}
              disabled={!onInspectExercise}
              activeOpacity={0.75}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.heroExerciseName} numberOfLines={1}>
                  {exerciseName}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {foundationMode
                    ? isPt
                      ? `${targetReps} saltos livres · Máxima explosão`
                      : `${targetReps} free jumps · Max explosiveness`
                    : isSjPause
                    ? isPt
                      ? `${prescribedLoadKg} kg · Pausa 2s a 90° · Alvo ~${targetHeightCm} cm`
                      : `${prescribedLoadKg} kg · 2s pause 90° · ~${targetHeightCm} cm`
                    : isPt
                    ? `${prescribedLoadKg} kg · Contramovimento · Alvo ~${targetHeightCm} cm`
                    : `${prescribedLoadKg} kg · Countermov. · ~${targetHeightCm} cm`}
                </Text>
              </View>
              {onInspectExercise && (
                <View style={styles.heroTipsCue}>
                  <Text style={styles.heroTipsText}>{isPt ? 'Dicas' : 'Tips'}</Text>
                  <ChevronRight size={14} color="#71717A" />
                </View>
              )}
            </TouchableOpacity>
            {!foundationMode && executionReason && (
              <>
                <View style={styles.fullHairline} />
                <View style={styles.heroReasonRow}>
                  <View
                    style={[
                      styles.heroReasonDot,
                      { backgroundColor: isSjPause ? '#FBBF24' : '#34D399' },
                    ]}
                  />
                  <Text style={styles.heroReasonText} numberOfLines={1}>
                    {executionReason}
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* Card 2: Passo a Passo Apple iOS Inset Grouped (compacto, 1 tela) */}
          <View style={styles.sectionGroup}>
            <Text style={styles.sectionHeader}>
              {isPt ? 'PASSO A PASSO DA SÉRIE' : 'SET WORKFLOW'}
            </Text>
            <View style={styles.groupedCard}>
              {(
                [
                  {
                    key: 'camera',
                    icon: 'video',
                    highlight: false,
                    title: isPt ? 'Grave em câmera lenta' : 'Record in slow-motion',
                    desc: isPt ? 'Celular fixo · corpo inteiro' : 'Fixed phone · full body',
                    spec: '240 fps',
                  },
                  {
                    key: 'execute',
                    icon: 'zap',
                    highlight: true,
                    title: foundationMode
                      ? isPt
                        ? `Faça ${targetReps} saltos livres`
                        : `Do ${targetReps} bodyweight jumps`
                      : isPt
                      ? `Faça ${targetReps} saltos com ${prescribedLoadKg} kg`
                      : `Do ${targetReps} jumps at ${prescribedLoadKg} kg`,
                    desc: isSjPause
                      ? isPt
                        ? 'Segure 2s a 90° · salte sem embalo'
                        : 'Hold 2s at 90° · jump, no dip'
                      : isPt
                      ? 'Contramovimento rápido · pause 2–3s'
                      : 'Fast countermov. · 2–3s reset',
                    spec: `${targetReps}×`,
                  },
                  {
                    key: 'upload',
                    icon: 'upload',
                    highlight: false,
                    title: isPt ? 'Envie o vídeo da série' : 'Import your set clip',
                    desc: isPt
                      ? 'Mede os saltos e ajusta o peso'
                      : 'Measures reps & tunes load',
                    spec: 'MP4',
                  },
                ] as const
              ).map((stepItem, idx) => (
                <React.Fragment key={stepItem.key}>
                  {idx > 0 && <View style={styles.insetDivider} />}
                  <View style={styles.stepRow}>
                    <View
                      style={[
                        styles.iconTile,
                        stepItem.highlight && styles.iconTileHighlight,
                      ]}
                    >
                      {stepItem.icon === 'video' && (
                        <Video size={15} color="#A1A1AA" strokeWidth={2.1} />
                      )}
                      {stepItem.icon === 'zap' && (
                        <Zap size={15} color="#FFFFFF" strokeWidth={2.3} />
                      )}
                      {stepItem.icon === 'upload' && (
                        <Upload size={15} color="#A1A1AA" strokeWidth={2.1} />
                      )}
                    </View>
                    <View style={styles.stepTextCol}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {stepItem.title}
                      </Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {stepItem.desc}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.rowSpec,
                        stepItem.highlight && styles.rowSpecHighlight,
                      ]}
                      numberOfLines={1}
                    >
                      {stepItem.spec}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <TouchableOpacity
              style={styles.primaryCta}
              onPress={() => fileInputRef.current?.click()}
              disabled={isSubmitting}
              activeOpacity={0.88}
            >
              <Upload size={17} color="#FFFFFF" strokeWidth={2.4} />
              <Text style={styles.primaryCtaText} numberOfLines={1}>
                {isPt ? 'IMPORTAR VÍDEO DA SÉRIE' : 'IMPORT SET VIDEO'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.openNativeCamBtn}
              onPress={() => cameraCaptureInputRef.current?.click()}
              disabled={isSubmitting}
              activeOpacity={0.82}
            >
              <Camera size={15} color="#E4E4E7" strokeWidth={2.2} />
              <Text style={styles.openNativeCamText} numberOfLines={1}>
                {isPt
                  ? 'Abrir câmera agora (grava em 30/60 fps)'
                  : 'Open camera now (records 30/60 fps)'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.ghostLinkBtn}
            onPress={handleSkipWithoutVideo}
            disabled={isSubmitting}
            activeOpacity={0.75}
          >
            <Text style={styles.ghostLinkText}>
              {isPt ? 'Concluir série sem vídeo' : 'Complete set without video'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Faixa de Cronômetro de Descanso ao vivo durante calibragem & revisão (já correndo!) */}
      {phase !== 'ready' && !isLastSet && effectiveRestStart && (
        <View style={styles.liveRestBanner}>
          <View style={styles.liveRestLeft}>
            <Timer
              size={14}
              color={restRemainingLive === 0 ? '#34D399' : '#FBBF24'}
              strokeWidth={2.3}
            />
            <Text style={styles.liveRestLabel} numberOfLines={1}>
              {restRemainingLive === 0
                ? isPt
                  ? 'Descanso concluído · Pronto p/ próxima'
                  : 'Rest complete · Ready for next set'
                : isPt
                ? 'Descanso já correndo'
                : 'Rest already running'}
            </Text>
          </View>
          <Text
            style={[
              styles.liveRestClock,
              restRemainingLive === 0 && { color: '#34D399' },
            ]}
          >
            {formatTimerClock(restRemainingLive)}
          </Text>
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          FASE 2: CONFIRMAR FPS E ANALISAR A SÉRIE
      ══════════════════════════════════════════════════════════════ */}
      {phase === 'fps' && (
        <View style={styles.phaseStack}>
          <View style={styles.fileCard}>
            <View style={styles.fileCheckTile}>
              <Check size={16} color="#34D399" strokeWidth={2.8} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.rowTitle} numberOfLines={1} ellipsizeMode="middle">
                {videoName}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {isPt ? 'Vídeo pronto para análise' : 'Video ready for analysis'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.changePill}
              onPress={() => fileInputRef.current?.click()}
              activeOpacity={0.78}
            >
              <RotateCcw size={12} color="#E4E4E7" />
              <Text style={styles.changePillText}>{isPt ? 'Trocar' : 'Change'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionGroup}>
            <Text style={styles.sectionHeader}>
              {isPt ? 'TAXA DE QUADROS (FPS)' : 'VIDEO FRAME RATE (FPS)'}
            </Text>
            <View style={styles.fpsCard}>
              <View style={styles.segmentedTrack}>
                {(
                  [
                    { id: 'slow240', label: '240 fps', sub: isPt ? 'Ideal' : 'Best' },
                    { id: 'slow120', label: '120 fps', sub: 'Slow 4×' },
                    { id: 'normal', label: '30/60 fps', sub: isPt ? 'Normal' : 'Std' },
                  ] as const
                ).map((opt) => {
                  const active = speedMode === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.segBtn, active && styles.segBtnActive]}
                      onPress={() => setSpeedMode(opt.id)}
                      activeOpacity={0.82}
                      disabled={isAnalyzing}
                    >
                      <Text style={[styles.segLabel, active && styles.segLabelActive]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.segSub, active && styles.segSubActive]}>
                        {opt.sub}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {isAnalyzing ? (
                <View style={styles.progressBox}>
                  <View style={styles.progressHeaderRow}>
                    <ActivityIndicator size="small" color="#DC2626" />
                    <Text style={styles.progressTitle}>
                      {isPt
                        ? `ANALISANDO A SÉRIE... ${progress}%`
                        : `ANALYZING SET... ${progress}%`}
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.max(5, Math.min(100, progress))}%` as any },
                      ]}
                    />
                  </View>
                  <Text style={styles.progressSub}>
                    {isPt
                      ? 'Detectando cada salto da série frame a frame...'
                      : 'Detecting each jump in the set frame by frame...'}
                  </Text>
                  <TouchableOpacity
                    style={styles.skipAiManualBtn}
                    onPress={handleSkipAiToManual}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.skipAiManualText}>
                      {isPt
                        ? 'Pular IA e calibrar manualmente →'
                        : 'Skip AI & calibrate manually →'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <TouchableOpacity
                    style={styles.primaryCta}
                    onPress={handleAnalyzeSet}
                    activeOpacity={0.88}
                  >
                    <Check size={16} color="#FFFFFF" strokeWidth={2.8} />
                    <Text style={styles.primaryCtaText}>
                      {isPt
                        ? `ANALISAR COM IA (${
                            speedMode === 'slow240'
                              ? '240 FPS'
                              : speedMode === 'slow120'
                              ? '120 FPS'
                              : '30/60 FPS'
                          })`
                        : `ANALYZE WITH AI (${
                            speedMode === 'slow240'
                              ? '240 FPS'
                              : speedMode === 'slow120'
                              ? '120 FPS'
                              : '30/60 FPS'
                          })`}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.skipAiManualBtn}
                    onPress={handleSkipAiToManual}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.skipAiManualText}>
                      {isPt
                        ? 'Calibrar manualmente (sem IA)'
                        : 'Calibrate manually (skip AI)'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          FASE 3: RESUMO 1-TOQUE DA SÉRIE + AJUSTE OPCIONAL DE FRAMES
      ══════════════════════════════════════════════════════════════ */}
      {phase === 'summary' && (
        <View style={styles.phaseStack}>
          {errorMsg && (
            <View style={styles.warnCard}>
              <AlertTriangle size={15} color="#FBBF24" style={{ marginTop: 1 }} />
              <Text style={styles.warnText}>{errorMsg}</Text>
            </View>
          )}

          {/* Resumo Apple Health em 3 colunas + chips por repetição */}
          <View style={styles.sectionGroup}>
            <Text style={styles.sectionHeader}>
              {isPt ? 'RESULTADO DA SÉRIE' : 'SET SUMMARY'}
            </Text>
            <View style={styles.groupedCard}>
              <View style={styles.telemetryRow}>
                <View style={styles.telemetryCol}>
                  <Text style={styles.telemetryLabel}>{isPt ? 'PICO' : 'PEAK'}</Text>
                  <View style={styles.telemetryValRow}>
                    <Text style={styles.telemetryVal}>
                      {peakHeight > 0 ? peakHeight.toFixed(1) : '--'}
                    </Text>
                    {peakHeight > 0 && <Text style={styles.telemetryUnit}>cm</Text>}
                  </View>
                </View>

                <View style={styles.telemetrySep} />

                <View style={styles.telemetryCol}>
                  <Text style={styles.telemetryLabel}>{isPt ? 'QUEDA' : 'LOSS'}</Text>
                  <View style={styles.telemetryValRow}>
                    <Text
                      style={[
                        styles.telemetryVal,
                        fatigueReached && { color: '#F87171' },
                      ]}
                    >
                      {validEntries.length >= 2 && finalLoss >= 0.05
                        ? `-${finalLoss.toFixed(1)}`
                        : '0.0'}
                    </Text>
                    <Text
                      style={[
                        styles.telemetryUnit,
                        fatigueReached && { color: '#F87171' },
                      ]}
                    >
                      %
                    </Text>
                  </View>
                </View>

                <View style={styles.telemetrySep} />

                <View style={styles.telemetryCol}>
                  <Text style={styles.telemetryLabel}>REPS</Text>
                  <Text style={styles.telemetryVal}>{validEntries.length}</Text>
                </View>
              </View>

              {slots.length > 0 && (
                <>
                  <View style={styles.fullHairline} />
                  <View style={styles.repsChipsWrap}>
                    {slots.map((slot, idx) => {
                      const st = slotStats[idx];
                      const repLoss =
                        st.valid && peakHeight > 0
                          ? ((peakHeight - st.heightCm) / peakHeight) * 100
                          : 0;
                      const overCut = idx > 0 && repLoss >= velocityLossCutoffPct;
                      const isSelected = showEditor && activeIdx === idx;
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[
                            styles.repChip,
                            overCut && styles.repChipFatigue,
                            isSelected && styles.repChipSelected,
                          ]}
                          onPress={() => {
                            setActiveIdx(idx);
                            setShowEditor(true);
                            if (slot.takeoffTime !== null) {
                              seekTo(slot.takeoffTime);
                            }
                          }}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.repChipIdx}>{`R${idx + 1}`}</Text>
                          <Text
                            style={[
                              styles.repChipVal,
                              overCut && { color: '#F87171' },
                              isSelected && { color: '#FFFFFF' },
                            ]}
                          >
                            {st.valid ? `${st.heightCm.toFixed(1)} cm` : '--'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {validEntries.length > 0 && (
                <>
                  <View style={styles.fullHairline} />
                  <View style={styles.insightRow}>
                    <View
                      style={[
                        styles.insightDot,
                        {
                          backgroundColor: fatigueReached
                            ? '#FBBF24'
                            : peakHeight >= 17 && peakHeight <= 23.5
                            ? '#34D399'
                            : '#DC2626',
                        },
                      ]}
                    />
                    <Text style={styles.insightText} numberOfLines={1}>
                      {fatigueReached
                        ? isPt
                          ? `Queda ≥ ${velocityLossCutoffPct}% · Ponto ideal de encerramento`
                          : `Drop ≥ ${velocityLossCutoffPct}% · Optimal cutoff reached`
                        : foundationMode
                        ? isPt
                          ? 'Série registrada · Descanse antes da próxima'
                          : 'Set recorded · Rest before next set'
                        : peakHeight >= 17 && peakHeight <= 23.5
                        ? isPt
                          ? 'Carga na zona ótima (~20 cm)'
                          : 'Load in optimal zone (~20 cm)'
                        : isPt
                        ? 'Sugestão de ajuste de carga pronta no descanso'
                        : 'Load adjustment ready in rest screen'}
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>

          {/* Editor de frames opcional (só abre se o atleta quiser ajustar algum salto) */}
          {showEditor && videoUrl && (
            <View style={styles.editorCard}>
              <View style={styles.editorTopBar}>
                <Text style={styles.editorTitle}>
                  {isPt ? `Ajustar Salto R${activeIdx + 1}` : `Fine-tune Rep R${activeIdx + 1}`}
                </Text>
                <View style={styles.editorTopActions}>
                  <TouchableOpacity
                    style={styles.editorMiniBtn}
                    onPress={addManualSlot}
                    activeOpacity={0.78}
                  >
                    <Plus size={12} color="#E4E4E7" />
                    <Text style={styles.editorMiniBtnText}>{isPt ? 'Salto' : 'Rep'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.editorMiniBtn}
                    onPress={removeActiveSlot}
                    activeOpacity={0.78}
                  >
                    <Trash2 size={12} color="#FCA5A5" />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.editorVideoBox}>
                <video
                  ref={videoRef as any}
                  src={videoUrl}
                  muted
                  playsInline
                  preload="auto"
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (isFinite(dur) && dur > 0) setVideoDuration(dur);
                    if (activeSlot.takeoffTime !== null) {
                      e.currentTarget.currentTime = activeSlot.takeoffTime;
                    }
                  }}
                  onTimeUpdate={(e) => {
                    if (isPlayingRef.current) {
                      setCurrentTime(Math.round(e.currentTarget.currentTime * 1000) / 1000);
                    }
                  }}
                  onEnded={() => {
                    isPlayingRef.current = false;
                    setIsPlaying(false);
                  }}
                  style={{
                    width: '100%',
                    height: 210,
                    objectFit: 'contain',
                    backgroundColor: '#000000',
                    display: 'block',
                    transform: videoZoom > 1 ? `scale(${videoZoom})` : 'none',
                    transformOrigin: `${(footFocus.x * 100).toFixed(1)}% ${(footFocus.y * 100).toFixed(1)}%`,
                  }}
                />
                <TouchableOpacity
                  style={[styles.zoomBadge, videoZoom > 1 && styles.zoomBadgeActive]}
                  onPress={() => setVideoZoom((z) => (z === 1 ? 2.5 : z === 2.5 ? 4 : 1))}
                  activeOpacity={0.85}
                >
                  <ZoomIn size={12} color={videoZoom > 1 ? '#000000' : '#FFFFFF'} />
                  <Text style={[styles.zoomBadgeText, videoZoom > 1 && { color: '#000000' }]}>
                    {videoZoom === 1 ? (isPt ? 'Zoom Pés' : 'Zoom Feet') : `${videoZoom}×`}
                  </Text>
                </TouchableOpacity>
                <View style={styles.timeBadge}>
                  <Text style={styles.timeBadgeText}>{`${currentTime.toFixed(3)}s`}</Text>
                </View>
              </View>

              <View style={styles.scrubberRow}>
                <TouchableOpacity style={styles.playMiniBtn} onPress={togglePlay} activeOpacity={0.8}>
                  {isPlaying ? (
                    <Pause size={14} color="#FFFFFF" />
                  ) : (
                    <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                  )}
                </TouchableOpacity>
                <input
                  type="range"
                  min="0"
                  max={videoDuration}
                  step={1 / Math.max(15, videoFps)}
                  value={currentTime}
                  onChange={(e) => seekTo(parseFloat(e.target.value))}
                  style={{ flex: 1, accentColor: '#B91C1C', cursor: 'pointer' }}
                />
              </View>

              <View style={styles.stepBtnsRow}>
                <TouchableOpacity
                  style={styles.frameBtn}
                  onPress={() => stepFrame(-1)}
                  activeOpacity={0.78}
                >
                  <ChevronLeft size={14} color="#E4E4E7" />
                  <Text style={styles.frameBtnText}>{isPt ? '-1 quadro' : '-1 frame'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.frameBtn}
                  onPress={() => stepFrame(1)}
                  activeOpacity={0.78}
                >
                  <Text style={styles.frameBtnText}>{isPt ? '+1 quadro' : '+1 frame'}</Text>
                  <ChevronRight size={14} color="#E4E4E7" />
                </TouchableOpacity>
              </View>

              <View style={styles.markBtnsRow}>
                <TouchableOpacity
                  style={[
                    styles.markBtn,
                    activeEvent === 'takeoff' && styles.markBtnTakeoffActive,
                  ]}
                  onPress={() => markEventAtCurrent('takeoff')}
                  activeOpacity={0.8}
                >
                  <ArrowUpRight size={13} color="#F87171" />
                  <Text style={styles.markBtnLabel}>
                    {isPt ? 'DECOLAGEM' : 'TAKEOFF'}{' '}
                    {activeSlot.takeoffTime !== null ? `${activeSlot.takeoffTime.toFixed(2)}s` : '--'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.markBtn,
                    activeEvent === 'landing' && styles.markBtnLandingActive,
                  ]}
                  onPress={() => markEventAtCurrent('landing')}
                  activeOpacity={0.8}
                >
                  <ArrowDownRight size={13} color="#38BDF8" />
                  <Text style={styles.markBtnLabel}>
                    {isPt ? 'POUSO' : 'LANDING'}{' '}
                    {activeSlot.landingTime !== null ? `${activeSlot.landingTime.toFixed(2)}s` : '--'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* CTA Principal: 1 Toque para Confirmar e Descansar */}
          <TouchableOpacity
            style={[
              styles.primaryCta,
              (validEntries.length === 0 || isSubmitting) && styles.primaryCtaDisabled,
            ]}
            onPress={handleConfirmSet}
            disabled={validEntries.length === 0 || isSubmitting}
            activeOpacity={0.88}
          >
            <Check size={17} color="#FFFFFF" strokeWidth={2.8} />
            <Text style={styles.primaryCtaText} numberOfLines={1}>
              {isSubmitting
                ? isPt
                  ? 'SALVANDO SÉRIE...'
                  : 'SAVING SET...'
                : validEntries.length === 0
                ? isPt
                  ? 'MARQUE AO MENOS 1 SALTO'
                  : 'MARK AT LEAST 1 JUMP'
                : isLastSet
                ? isPt
                  ? 'CONCLUIR BLOCO OPL'
                  : 'FINISH OPL BLOCK'
                : isPt
                ? 'CONFIRMAR SÉRIE E DESCANSAR'
                : 'CONFIRM SET & REST'}
            </Text>
          </TouchableOpacity>

          <View style={styles.secondaryActionsRow}>
            <TouchableOpacity
              style={styles.secondaryPill}
              onPress={() => setShowEditor((v) => !v)}
              activeOpacity={0.78}
            >
              <SlidersHorizontal size={12} color="#A1A1AA" />
              <Text style={styles.secondaryPillText}>
                {showEditor
                  ? isPt
                    ? 'Fechar ajuste'
                    : 'Hide editor'
                  : isPt
                  ? 'Ajustar frames'
                  : 'Adjust frames'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryPill}
              onPress={handleResetVideo}
              activeOpacity={0.78}
            >
              <RotateCcw size={12} color="#A1A1AA" />
              <Text style={styles.secondaryPillText}>
                {isPt ? 'Trocar vídeo' : 'Switch video'}
              </Text>
            </TouchableOpacity>
          </View>

          {validEntries.length === 0 && (
            <TouchableOpacity
              style={styles.ghostLinkBtn}
              onPress={handleSkipWithoutVideo}
              activeOpacity={0.75}
            >
              <Text style={styles.ghostLinkText}>
                {isPt ? 'Concluir série sem vídeo' : 'Complete set without video'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    gap: 14,
  },
  setHeaderBlock: {
    gap: 7,
  },
  setProgressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  setProgressRail: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  setProgressRailDone: {
    backgroundColor: '#991B1B',
  },
  setProgressRailActive: {
    backgroundColor: '#DC2626',
  },
  setMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  setMetaLeft: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.9,
  },
  setMetaRight: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4D4D8',
    fontVariant: ['tabular-nums'],
  },
  phaseStack: {
    gap: 14,
  },
  heroCard: {
    backgroundColor: '#111116',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    overflow: 'hidden',
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  heroExerciseName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FAFAFA',
    letterSpacing: -0.25,
  },
  heroTipsCue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  heroTipsText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8E8E93',
  },
  heroReasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  heroReasonDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  heroReasonText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  sectionGroup: {
    gap: 7,
  },
  sectionHeader: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.9,
    paddingLeft: 6,
  },
  groupedCard: {
    backgroundColor: '#111116',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    overflow: 'hidden',
  },
  insetDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginLeft: 58,
  },
  fullHairline: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10.5,
    paddingHorizontal: 13,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTileHighlight: {
    backgroundColor: '#B91C1C',
  },
  stepTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FAFAFA',
    letterSpacing: -0.2,
  },
  rowSub: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#8E8E93',
  },
  rowSpec: {
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
    fontVariant: ['tabular-nums'],
  },
  rowSpecHighlight: {
    color: '#FAFAFA',
    fontWeight: '800',
  },
  primaryCta: {
    width: '100%',
    height: 54,
    borderRadius: 16,
    backgroundColor: '#B91C1C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  primaryCtaDisabled: {
    backgroundColor: '#27272A',
    opacity: 0.7,
  },
  primaryCtaText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  ghostLinkBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  ghostLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
  },
  openNativeCamBtn: {
    width: '100%',
    height: 46,
    borderRadius: 14,
    backgroundColor: '#111116',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  openNativeCamText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#E4E4E7',
  },
  skipAiManualBtn: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginTop: 2,
  },
  skipAiManualText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  liveRestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111116',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.28)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  liveRestLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  liveRestLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E4E4E7',
  },
  liveRestClock: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FBBF24',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111116',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  fileCheckTile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(5, 150, 105, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#181820',
  },
  changePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#E4E4E7',
  },
  fpsCard: {
    backgroundColor: '#111116',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    padding: 16,
    gap: 14,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#181820',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  segBtn: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: '#B91C1C',
  },
  segLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#A1A1AA',
    fontVariant: ['tabular-nums'],
  },
  segLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  segSub: {
    fontSize: 9.5,
    color: '#71717A',
    marginTop: 2,
  },
  segSubActive: {
    color: 'rgba(255, 255, 255, 0.82)',
  },
  progressBox: {
    backgroundColor: '#0A0A0E',
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1C1C24',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#DC2626',
  },
  progressSub: {
    fontSize: 11.5,
    color: '#8E8E93',
  },
  warnCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.09)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
  },
  warnText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#FDE68A',
    lineHeight: 17,
  },
  telemetryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  telemetryCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  telemetrySep: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  telemetryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.9,
  },
  telemetryValRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  telemetryVal: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  telemetryUnit: {
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
  },
  repsChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 14,
  },
  repChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#181820',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  repChipFatigue: {
    borderColor: 'rgba(220, 38, 38, 0.45)',
    backgroundColor: 'rgba(185, 28, 28, 0.12)',
  },
  repChipSelected: {
    backgroundColor: '#B91C1C',
    borderColor: '#DC2626',
  },
  repChipIdx: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#8E8E93',
  },
  repChipVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  insightDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  insightText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  secondaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#111116',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  secondaryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  editorCard: {
    backgroundColor: '#111116',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    padding: 14,
    gap: 10,
  },
  editorTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editorTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FAFAFA',
  },
  editorTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editorMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#181820',
  },
  editorMiniBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E4E4E7',
  },
  editorVideoBox: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  zoomBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(7, 7, 10, 0.8)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  zoomBadgeActive: {
    backgroundColor: '#FBBF24',
  },
  zoomBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  timeBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(7, 7, 10, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  timeBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
  scrubberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playMiniBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#181820',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  frameBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#181820',
    borderRadius: 10,
    paddingVertical: 9,
  },
  frameBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#E4E4E7',
  },
  markBtnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  markBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#181820',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  markBtnTakeoffActive: {
    borderColor: '#DC2626',
    backgroundColor: 'rgba(185, 28, 28, 0.14)',
  },
  markBtnLandingActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  markBtnLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
});
