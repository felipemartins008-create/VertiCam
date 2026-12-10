import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import {
  Camera,
  RotateCcw,
  Play,
  Pause,
  Check,
  Video,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Upload,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  ZoomIn,
  Smartphone,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { saveLandingFactor } from '../utils/liveJumpEngine';
import { getSlowMoNoticeCopy } from '../locales/slowMoNoticeTranslations';
import {
  analyzeJumpVideo,
  calculateJumpHeightCm,
  resolveJumpHeight,
  JumpHeightMethod,
  SlowMoFactorSource,
  detectVideoFpsFromUrl,
  preloadPoseModel,
  DetectedJump,
  getSlowMoFactor,
  resolveEffectiveSlowMoFactor,
  RecordingSpeedMode,
} from '../utils/jumpVideoAnalyzer';
import { JumpTutorialPlayer } from './JumpTutorialPlayer';
import { collectConfirmedJumpSamples } from '../services/jumpTrainingCollector';
import { fmt, getCameraAnalyzerCopy, getCameraCopy } from '../services/i18n';

interface JumpSlot {
  takeoffTime: number | null;
  landingTime: number | null;
  /** Ponto mais alto do quadril (parábola do voo) vindo da detecção automática */
  apexTime?: number | null;
  /** Câmera lenta decidida pela física para este salto (quando a checagem foi conclusiva) */
  physicsFactor?: number | null;
  factorSource?: SlowMoFactorSource | null;
  legMeters?: number | null;
}

interface RealJumpCameraProps {
  jumpType: 'CMJ' | 'SJ';
  attemptNumber: number;
  totalAttempts?: number;
  variant?: 'evaluation' | 'checkin';
  onJumpConfirmed: (heightCm: number, method?: JumpHeightMethod) => void;
  onBatchJumpsConfirmed?: (heightsCm: number[], methods?: JumpHeightMethod[]) => void;
  /**
   * Método de cálculo da altura. Padrão: velocidade de decolagem (mais preciso).
   * O check-in usa 'flight_time' enquanto a avaliação oficial do atleta ainda for do método antigo,
   * para a prontidão comparar números do mesmo tipo.
   */
  heightMethod?: JumpHeightMethod;
  /** Laboratório de calibragem: mostra, por salto, altura nova × antiga e onde caiu o ápice. */
  showDiagnostics?: boolean;
  /** Quando true (ex: CMJ da avaliação inicial), exibe o vídeo obrigatório de marcação logo após o upload, antes da revisão. */
  requireMarkingTutorialBeforeReview?: boolean;
  onCancel?: () => void;
  onBack?: () => void;
}

export const RealJumpCamera: React.FC<RealJumpCameraProps> = ({
  jumpType,
  attemptNumber,
  totalAttempts = 3,
  variant = 'evaluation',
  onJumpConfirmed,
  onBatchJumpsConfirmed,
  onCancel,
  onBack,
  heightMethod = 'takeoff_velocity',
  showDiagnostics = false,
  requireMarkingTutorialBeforeReview = false,
}) => {
  const { language } = useApp();
  const copy = getCameraCopy(language).real;
  const rCopy = getCameraAnalyzerCopy(language).realCamera;
  const vCopy = getCameraAnalyzerCopy(language).videoSet;
  const isCheckin = variant === 'checkin';
  const isSingleJump = totalAttempts === 1;
  const expectedSlots = isSingleJump ? 1 : 3;

  // Fases: 'tutorial' (instruções + upload) | 'analyzing' (visão computacional) | 'review' (conferência)
  const [cameraMode, setCameraMode] = useState<'tutorial' | 'analyzing' | 'review'>('tutorial');
  // Inicia em 'normal' para evitar 0.4cm se a pessoa gravou vídeo comum, e permite alternar com 1 toque
  const [speedMode, setSpeedMode] = useState<RecordingSpeedMode>('normal');
  const [analysisProgress, setAnalysisProgress] = useState<number>(0);
  const [showTutorialPlayer, setShowTutorialPlayer] = useState<boolean>(false);
  const [markingTutorialDone, setMarkingTutorialDone] = useState<boolean>(
    !requireMarkingTutorialBeforeReview
  );

  // Vídeo enviado
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [selectedVideoName, setSelectedVideoName] = useState<string>('');
  const [showFpsTutorial, setShowFpsTutorial] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(0.25);
  const [videoDuration, setVideoDuration] = useState<number>(5.0);
  const [currentTime, setCurrentTime] = useState<number>(0);

  // 3 Saltos no mesmo vídeo (Protocolo Oficial de 3 Saltos)
  const [jumpSlots, setJumpSlots] = useState<[JumpSlot, JumpSlot, JumpSlot]>([
    { takeoffTime: null, landingTime: null },
    { takeoffTime: null, landingTime: null },
    { takeoffTime: null, landingTime: null },
  ]);
  const [activeSlotIdx, setActiveSlotIdx] = useState<0 | 1 | 2>(0);
  const [activeEvent, setActiveEvent] = useState<'takeoff' | 'landing'>('takeoff');
  const [showAdjustGuide, setShowAdjustGuide] = useState<boolean>(false);
  const [noJumpWarning, setNoJumpWarning] = useState<boolean>(false);

  const reviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const recordedVideoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    recordedVideoUrlRef.current = recordedVideoUrl;
  }, [recordedVideoUrl]);

  // Libera memória de vídeo (blob URL + decodificador de hardware) ao trocar de CMJ -> SJ ou sair da avaliação
  useEffect(() => {
    return () => {
      const v = reviewVideoRef.current;
      if (v) {
        try {
          v.pause();
          v.removeAttribute('src');
          v.load();
        } catch {}
      }
      if (recordedVideoUrlRef.current) {
        try {
          URL.revokeObjectURL(recordedVideoUrlRef.current);
        } catch {}
        recordedVideoUrlRef.current = null;
      }
    };
  }, []);
  // Trava contra toque duplo no "Confirmar" (gerava avaliações/treinos duplicados)
  const lastConfirmAtRef = useRef<number>(0);
  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const analysisCancelRef = useRef<boolean>(false);
  const autoDetectedSlotsRef = useRef<JumpSlot[]>([]);
  const pendingInitialSeekRef = useRef<number | null>(null);
  const pendingSeekTargetRef = useRef<number | null>(null);
  const videoPrimedRef = useRef<boolean>(false);
  const primingPromiseRef = useRef<Promise<void> | null>(null);
  const targetFrameIdxRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const [hasRenderedCanvasFrame, setHasRenderedCanvasFrame] = useState<boolean>(false);

  const [playbackFactorOverride, setPlaybackFactorOverride] = useState<number | null>(null);
  const [videoZoom, setVideoZoom] = useState<1 | 2.5 | 4>(1);
  const [footFocus, setFootFocus] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.78 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    focusX: number;
    focusY: number;
    boxW: number;
    boxH: number;
  } | null>(null);
  const slowMoFactor = playbackFactorOverride ?? getSlowMoFactor(speedMode);

  const [isAutoDetecting, setIsAutoDetecting] = useState<boolean>(false);
  const [videoFps, setVideoFps] = useState<number>(30);
  const [autoDetectMsg, setAutoDetectMsg] = useState<{ type: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  // Diagnóstico de tempo da análise: só aparece no laboratório de calibragem (?lab=1)
  const [labDiagText, setLabDiagText] = useState<string | null>(null);

  const handleSkipAiToManual = () => {
    analysisCancelRef.current = true;
    setIsAutoDetecting(false);
    setAutoDetectMsg(null);
    setActiveSlotIdx(0);
    setActiveEvent('takeoff');
    setCameraMode('review');
  };

  const handleRunAutoDetection = async () => {
    if (!recordedVideoUrl) return;
    if (reviewVideoRef.current) {
      reviewVideoRef.current.pause();
      setIsPlaying(false);
    }
    analysisCancelRef.current = false;
    setLabDiagText(null);
    setIsAutoDetecting(true);
    setAnalysisProgress(0);
    setAutoDetectMsg(null);
    let result: Awaited<ReturnType<typeof analyzeJumpVideo>>;
    try {
      result = await analyzeJumpVideo(
        recordedVideoUrl,
        speedMode,
        (p) => {
          if (!analysisCancelRef.current) setAnalysisProgress(p);
        },
        videoFps,
        jumpType,
        expectedSlots,
        () => analysisCancelRef.current
      );
    } catch {
      if (analysisCancelRef.current) return;
      setIsAutoDetecting(false);
      setAutoDetectMsg({
        type: 'error',
        text: copy.errorAnalyze,
      });
      setCameraMode('review');
      return;
    } finally {
      setIsAutoDetecting(false);
    }
    if (analysisCancelRef.current || result.error === 'cancelled') return;
    if (
      result.diagnostics &&
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      /[?&](lab|diag)=1/.test(window.location.search || '')
    ) {
      const d = result.diagnostics;
      const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
      const stageTxt = Object.entries(d.stages)
        .map(([k, v]) => `${k} ${sec(v)}`)
        .join(' · ');
      setLabDiagText(
        `⏱ Total ${sec(d.totalMs)} | ${stageTxt}\n` +
          `Buscas ${d.seeks} (${sec(d.seekMs)}, ${d.seekTimeouts} estouraram 0,4s) · ` +
          `IA de pose ${d.poseCalls}x (${sec(d.poseMs)}) · ${d.totalFrames} quadros @ ${d.fps}fps · ${d.videoW}x${d.videoH}`
      );
    }
    const { jumps, fps, detectedFactor, footFocus: detectedFocus, soleTracked, visionRefined, error } = result;
    if (fps) setVideoFps(fps);
    if (detectedFactor && detectedFactor > 1) {
      setPlaybackFactorOverride(detectedFactor);
      if (speedMode === 'normal') {
        setSpeedMode(detectedFactor >= 8 ? 'slow240' : 'slow120');
      }
    } else {
      setPlaybackFactorOverride(null);
    }
    if (detectedFocus) setFootFocus(detectedFocus);

    if (error === 'model_load_failed') {
      setAutoDetectMsg({
        type: 'error',
        text: isSingleJump ? rCopy.singleErrorAiModel : copy.errorAiModel,
      });
      setCameraMode('review');
      return;
    }
    if (error === 'no_person' || jumps.length === 0) {
      setAutoDetectMsg({
        type: 'error',
        text: copy.errorNoJumps,
      });
      setCameraMode('review');
      return;
    }
    const relevantJumps = isSingleJump
      ? [
          [...jumps].sort(
            (a, b) =>
              b.flightTimeSec * (0.55 + 0.45 * b.confidence) -
              a.flightTimeSec * (0.55 + 0.45 * a.confidence)
          )[0],
        ]
      : jumps;
    const lowConf = relevantJumps.some((j) => j.confidence < 0.6);
    const modeLabel = soleTracked
      ? copy.subpixelMode
      : visionRefined
      ? copy.visionAiMode
      : copy.localMode;
    setAutoDetectMsg({
      type: relevantJumps.length < expectedSlots || lowConf ? 'warn' : 'ok',
      text:
        (isSingleJump
          ? fmt(rCopy.singleCalibratedOk, { fps: fps || 30, mode: modeLabel })
          : fmt(copy.calibratedOk, { count: relevantJumps.length, fps: fps || 30, mode: modeLabel })) +
        (lowConf
          ? isSingleJump
            ? rCopy.singleLowConfSuffix
            : copy.lowConfSuffix
          : copy.checkAdjustSuffix),
    });

    if (relevantJumps.length > 0) {
      const newSlots: [JumpSlot, JumpSlot, JumpSlot] = [
        {
          takeoffTime: relevantJumps[0] ? relevantJumps[0].takeoffTime : null,
          landingTime: relevantJumps[0] ? relevantJumps[0].landingTime : null,
          apexTime: relevantJumps[0]?.apexTime ?? null,
          physicsFactor: relevantJumps[0] ? relevantJumps[0].slowMoFactor ?? null : null,
          factorSource: relevantJumps[0] ? relevantJumps[0].factorSource ?? null : null,
          legMeters: relevantJumps[0] ? relevantJumps[0].legMeters ?? null : null,
        },
        {
          takeoffTime: !isSingleJump && relevantJumps[1] ? relevantJumps[1].takeoffTime : null,
          landingTime: !isSingleJump && relevantJumps[1] ? relevantJumps[1].landingTime : null,
          apexTime: !isSingleJump ? relevantJumps[1]?.apexTime ?? null : null,
          physicsFactor: !isSingleJump && relevantJumps[1] ? relevantJumps[1].slowMoFactor ?? null : null,
          factorSource: !isSingleJump && relevantJumps[1] ? relevantJumps[1].factorSource ?? null : null,
          legMeters: !isSingleJump && relevantJumps[1] ? relevantJumps[1].legMeters ?? null : null,
        },
        {
          takeoffTime: !isSingleJump && relevantJumps[2] ? relevantJumps[2].takeoffTime : null,
          landingTime: !isSingleJump && relevantJumps[2] ? relevantJumps[2].landingTime : null,
          apexTime: !isSingleJump ? relevantJumps[2]?.apexTime ?? null : null,
          physicsFactor: !isSingleJump && relevantJumps[2] ? relevantJumps[2].slowMoFactor ?? null : null,
          factorSource: !isSingleJump && relevantJumps[2] ? relevantJumps[2].factorSource ?? null : null,
          legMeters: !isSingleJump && relevantJumps[2] ? relevantJumps[2].legMeters ?? null : null,
        },
      ];
      setJumpSlots(newSlots);
      autoDetectedSlotsRef.current = newSlots.map((s) => ({ ...s }));
      setActiveSlotIdx(0);
      setActiveEvent('takeoff');
      if (relevantJumps[0].takeoffTime !== null) {
        pendingInitialSeekRef.current = relevantJumps[0].takeoffTime;
        setCurrentTime(relevantJumps[0].takeoffTime);
        if (reviewVideoRef.current) {
          seekToFrameTime(relevantJumps[0].takeoffTime, fps || videoFps);
        }
      }
    }
    setCameraMode('review');
  };

  const handleVideoFileSelected = (event: any) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (event?.target) event.target.value = '';

    if (recordedVideoUrl) {
      URL.revokeObjectURL(recordedVideoUrl);
    }

    const url = URL.createObjectURL(file);
    setRecordedVideoUrl(url);
    setSelectedVideoName(file.name || 'video_salto.mp4');
    setAutoDetectMsg(null);
    setPlaybackFactorOverride(null);
    setVideoZoom(1);
    setFootFocus({ x: 0.5, y: 0.78 });
    setVideoFps(30);
    videoPrimedRef.current = false;
    primingPromiseRef.current = null;
    pendingSeekTargetRef.current = null;
    targetFrameIdxRef.current = 0;
    isPlayingRef.current = false;
    setIsPlaying(false);
    setHasRenderedCanvasFrame(false);
    detectVideoFpsFromUrl(url).then((f) => setVideoFps(f)).catch(() => {});
    preloadPoseModel();

    // Inicializa os 3 slots zerados e permanece na etapa de upload para o aluno selecionar o FPS antes de enviar
    setJumpSlots([
      { takeoffTime: null, landingTime: null },
      { takeoffTime: null, landingTime: null },
      { takeoffTime: null, landingTime: null },
    ]);
    setActiveSlotIdx(0);
    setCurrentTime(0);
  };

  const handleSelectFpsAndSend = (chosenMode: RecordingSpeedMode) => {
    setSpeedMode(chosenMode);
    setCameraMode('review');
  };

  const clearActiveSlot = () => {
    setJumpSlots((prev) => {
      const updated: [JumpSlot, JumpSlot, JumpSlot] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
      ];
      updated[activeSlotIdx] = { takeoffTime: null, landingTime: null };
      return updated;
    });
  };

  // Cálculo individual de cada salto baseado no framerate ativo (imune a override preso em 1x)
  const getSlotStats = (slot: JumpSlot) => {
    if (slot.takeoffTime !== null && slot.landingTime !== null && slot.landingTime > slot.takeoffTime) {
      const rawDelta = Math.max(0, slot.landingTime - slot.takeoffTime);
      // Câmera lenta: a física (gravidade) decide quando foi conclusiva; senão, a duração + escolha do atleta
      // Só confia no fator da física se ele ainda der um voo possível com as marcações ATUAIS
      // (o atleta pode ter movido decolagem/pouso depois da detecção automática).
      const physicsFlight = slot.physicsFactor ? rawDelta / slot.physicsFactor : 0;
      const physicsOk =
        slot.physicsFactor != null &&
        (slot.factorSource === 'physics_confirmed' || slot.factorSource === 'physics_corrected') &&
        physicsFlight >= 0.2 &&
        physicsFlight <= 1.0;
      const effectiveFactor = physicsOk ? (slot.physicsFactor as number) : resolveEffectiveSlowMoFactor(rawDelta, speedMode);
      const flightSec = Math.round((rawDelta / effectiveFactor) * 1000) / 1000;
      // Altura pela velocidade de decolagem (ponto mais alto da parábola do quadril) quando disponível;
      // ajustar a DECOLAGEM muda a altura, o pouso só confirma o salto.
      const resolved =
        heightMethod === 'takeoff_velocity'
          ? resolveJumpHeight(slot.takeoffTime, slot.landingTime, slot.apexTime, effectiveFactor)
          : { heightCm: calculateJumpHeightCm(flightSec), method: 'flight_time' as JumpHeightMethod };
      const height = resolved.heightCm;
      // Altura humanamente impossível (ex.: 600 cm): marcação ou câmera lenta erradas — não aceita
      if (!(height > 0) || height > 120 || flightSec > 1.0) {
        return {
          method: 'flight_time' as JumpHeightMethod,
          flightHeight: 0,
          apexRatio: null as number | null,
          factorSource: null as SlowMoFactorSource | null,
          legMeters: null as number | null,
          chosenFactor: resolveEffectiveSlowMoFactor(rawDelta, speedMode),
          valid: false,
          rawDeltaSec: rawDelta,
          effectiveFactor,
          flightSec,
          flightMs: Math.round(flightSec * 1000),
          height: 0,
        };
      }
      const apexRatio =
        slot.apexTime != null ? (slot.apexTime - slot.takeoffTime) / (slot.landingTime - slot.takeoffTime) : null;
      return {
        method: resolved.method,
        flightHeight: calculateJumpHeightCm(flightSec),
        apexRatio,
        factorSource: slot.factorSource ?? null,
        legMeters: slot.legMeters ?? null,
        chosenFactor: resolveEffectiveSlowMoFactor(rawDelta, speedMode),
        valid: true,
        rawDeltaSec: rawDelta,
        effectiveFactor,
        flightSec,
        flightMs: Math.round(flightSec * 1000),
        height,
      };
    }
    return {
      method: 'flight_time' as JumpHeightMethod,
      flightHeight: 0,
      apexRatio: null as number | null,
      factorSource: null as SlowMoFactorSource | null,
      legMeters: null as number | null,
      chosenFactor: 1,
      valid: false,
      rawDeltaSec: 0,
      effectiveFactor: 1,
      flightSec: 0,
      flightMs: 0,
      height: 0,
    };
  };

  const slotStats = jumpSlots.map((s) => getSlotStats(s));
  const visibleSlotStats = slotStats.slice(0, expectedSlots);
  const activeStats = slotStats[activeSlotIdx];
  const activeSlot = jumpSlots[activeSlotIdx];
  const validStats = visibleSlotStats.filter((s) => s.valid);
  const completedCount = validStats.length;
  const allThreeComplete = completedCount >= expectedSlots;
  const maxHeight = completedCount > 0
    ? Math.round(Math.max(...validStats.map((s) => s.height)) * 10) / 10
    : 0;

  // Pinta o quadro decodificado no canvas (garante atualização visual real no iOS Safari mesmo em 120/240fps HEVC)
  const paintCurrentFrameToCanvas = (video: HTMLVideoElement | null) => {
    const canvas = frameCanvasRef.current;
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return;
    }
    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const targetW = Math.max(1, Math.round(video.videoWidth * scale));
    const targetH = Math.max(1, Math.round(video.videoHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, targetW, targetH);
      setHasRenderedCanvasFrame(true);
    }
  };

  // Acorda o decoder de hardware do iOS Safari (muted + playsInline permite play/pause instantâneo sem travar)
  const ensureVideoPrimed = async (video: HTMLVideoElement): Promise<void> => {
    if (videoPrimedRef.current && video.readyState >= 2) return;
    if (primingPromiseRef.current) return primingPromiseRef.current;
    primingPromiseRef.current = (async () => {
      try {
        video.muted = true;
        video.playsInline = true;
        const p = video.play();
        if (p && typeof p.then === 'function') {
          await p;
        }
        video.pause();
        videoPrimedRef.current = true;
      } catch {
        // Fallback silencioso caso o navegador ainda esteja carregando buffer
      } finally {
        primingPromiseRef.current = null;
      }
    })();
    return primingPromiseRef.current;
  };

  // Serializa seeks sobrepostos para nunca travar o decoder AVFoundation no iPhone
  const applyVideoSeek = (video: HTMLVideoElement, seekSec: number) => {
    if (video.seeking) {
      pendingSeekTargetRef.current = seekSec;
      return;
    }
    pendingSeekTargetRef.current = null;
    try {
      if (Math.abs(video.currentTime - seekSec) < 0.0002) {
        paintCurrentFrameToCanvas(video);
        return;
      }
      video.currentTime = seekSec;
    } catch {}
  };

  const seekToFrameTime = (targetTimeSec: number, fpsOverride?: number) => {
    const f = fpsOverride || videoFps;
    const video = reviewVideoRef.current;
    const dur =
      video && isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration;
    const maxFrame = Math.max(0, Math.floor(dur * f) - 1);
    const k = Math.max(0, Math.min(maxFrame, Math.round(targetTimeSec * f)));
    const canonicalTime = Math.round((k / f) * 1000) / 1000;
    targetFrameIdxRef.current = k;
    setCurrentTime(canonicalTime);

    if (video) {
      video.pause();
      isPlayingRef.current = false;
      setIsPlaying(false);
      // Mira no centro exato do quadro (k + 0.5)/f — evita cair no quadro anterior em vídeos VFR do iPhone
      const seekSec = Math.min(Math.max(0, dur - 0.001), (k + 0.5) / f);
      if (videoPrimedRef.current && video.readyState >= 2) {
        applyVideoSeek(video, seekSec);
      } else {
        ensureVideoPrimed(video).then(() => {
          applyVideoSeek(video, seekSec);
        });
      }
    }
  };

  const handleSelectSlot = (idx: 0 | 1 | 2) => {
    setActiveSlotIdx(idx);
    setActiveEvent('takeoff');
    const slot = jumpSlots[idx];
    if (slot.takeoffTime !== null) {
      seekToFrameTime(slot.takeoffTime);
    }
  };

  const togglePlayReview = () => {
    const video = reviewVideoRef.current;
    if (!video) return;
    if (isPlayingRef.current) {
      video.pause();
      isPlayingRef.current = false;
      setIsPlaying(false);
      paintCurrentFrameToCanvas(video);
    } else {
      video.muted = true;
      video.playbackRate = playbackRate;
      videoPrimedRef.current = true;
      isPlayingRef.current = true;
      setIsPlaying(true);
      video.play().catch(() => {
        isPlayingRef.current = false;
        setIsPlaying(false);
      });
    }
  };

  const changePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    if (reviewVideoRef.current) {
      reviewVideoRef.current.playbackRate = rate;
    }
  };

  // Índice exato do frame atual (usa targetFrameIdxRef quando pausado para evitar lag do iOS Safari)
  const currentFrameIndex = () => {
    if (!isPlayingRef.current) {
      return targetFrameIdxRef.current;
    }
    return reviewVideoRef.current
      ? Math.floor(reviewVideoRef.current.currentTime * videoFps + 1e-3)
      : targetFrameIdxRef.current;
  };

  const stepFrame = (deltaFrames: number) => {
    const video = reviewVideoRef.current;
    if (!video) return;
    const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration;
    const maxFrame = Math.max(0, Math.floor(dur * videoFps) - 1);
    const k = Math.max(0, Math.min(maxFrame, currentFrameIndex() + deltaFrames));
    seekToFrameTime(k / videoFps);
  };

  // Tempo do frame atual (início do frame) — mesma convenção da detecção automática
  const currentFrameTime = () => Math.round((currentFrameIndex() / videoFps) * 1000) / 1000;

  const markTakeoff = () => {
    if (!reviewVideoRef.current) return;
    reviewVideoRef.current.pause();
    setIsPlaying(false);
    const t = currentFrameTime();
    setJumpSlots((prev) => {
      const updated: [JumpSlot, JumpSlot, JumpSlot] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
      ];
      updated[activeSlotIdx].takeoffTime = t;
      return updated;
    });
    setNoJumpWarning(false);
  };

  const markLanding = () => {
    if (!reviewVideoRef.current) return;
    reviewVideoRef.current.pause();
    setIsPlaying(false);
    const t = currentFrameTime();
    setJumpSlots((prev) => {
      const updated: [JumpSlot, JumpSlot, JumpSlot] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
      ];
      updated[activeSlotIdx].landingTime = t;
      return updated;
    });
    setNoJumpWarning(false);
  };

  const handleConfirmAllThree = () => {
    const validHeights = visibleSlotStats.filter((s) => s.valid).map((s) => s.height);
    if (validHeights.length === 0) return;
    const nowMs = Date.now();
    if (nowMs - lastConfirmAtRef.current < 4000) return;
    lastConfirmAtRef.current = nowMs;

    // Envia recortes leves dos pés (sem rosto) em segundo plano para melhorar o modelo ML
    if (recordedVideoUrl) {
      collectConfirmedJumpSamples({
        videoUrl: recordedVideoUrl,
        jumpType,
        fps: videoFps,
        slowMoFactor: validStats[0]?.effectiveFactor ?? slowMoFactor,
        footFocus,
        slots: jumpSlots.slice(0, expectedSlots),
        autoSlots: autoDetectedSlotsRef.current.slice(0, expectedSlots),
      });
    }

    const validMethods = visibleSlotStats.filter((s) => s.valid).map((s) => s.method);

    // Relação "altura oficial ÷ altura pelo tempo de voo" deste atleta (depende do jeito de pousar).
    // O treino ao vivo a 60 fps mede o tempo de voo e usa esta relação para falar na mesma escala da avaliação.
    if (variant === 'evaluation' && jumpType === 'CMJ') {
      const ratios = visibleSlotStats
        .filter((s) => s.valid && s.method === 'takeoff_velocity' && s.flightHeight > 0)
        .map((s) => s.height / s.flightHeight)
        .filter((r) => r >= 0.8 && r <= 1.02);
      if (ratios.length >= 2) saveLandingFactor(ratios);
    }

    if (onBatchJumpsConfirmed) {
      onBatchJumpsConfirmed(validHeights, validMethods);
    } else {
      const bestIdx = validHeights.indexOf(Math.max(...validHeights));
      onJumpConfirmed(validHeights[bestIdx], validMethods[bestIdx]);
    }
  };

  const handleResetToTutorial = () => {
    if (recordedVideoUrl) {
      URL.revokeObjectURL(recordedVideoUrl);
    }
    setRecordedVideoUrl(null);
    setSelectedVideoName('');
    setShowFpsTutorial(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setJumpSlots([
      { takeoffTime: null, landingTime: null },
      { takeoffTime: null, landingTime: null },
      { takeoffTime: null, landingTime: null },
    ]);
    setActiveSlotIdx(0);
    setNoJumpWarning(false);
    videoPrimedRef.current = false;
    primingPromiseRef.current = null;
    pendingSeekTargetRef.current = null;
    targetFrameIdxRef.current = 0;
    isPlayingRef.current = false;
    setIsPlaying(false);
    setHasRenderedCanvasFrame(false);
    setCameraMode('tutorial');
  };

  const firstIncompleteIdx = slotStats.findIndex((s) => !s.valid);

  return (
    <View style={[styles.container, isCheckin && styles.containerFrameless]}>
      {/* ── HEADER COMPACTO (oculto no check-in para ir direto ao vídeo/tutorial) ── */}
      {!isCheckin && (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.jumpTypeBadge}>
              <Text style={styles.jumpTypeBadgeText}>{jumpType}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {isCheckin
                  ? rCopy.cmjShortTitle
                  : jumpType === 'CMJ'
                  ? copy.cmjTitle
                  : copy.sjTitle}
              </Text>
            </View>
            {cameraMode === 'review' && (
              <TouchableOpacity
                onPress={() => setCameraMode('tutorial')}
                style={styles.changeFpsLinkBtn}
                activeOpacity={0.75}
              >
                <Text style={styles.changeFpsLinkText}>
                  {speedMode === 'slow240'
                    ? '240 fps ✎'
                    : speedMode === 'slow120'
                    ? '120 fps ✎'
                    : `${videoFps} fps ✎`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          FASE 1: UPLOAD DO VÍDEO E SELEÇÃO DE FPS
      ══════════════════════════════════════════════════════════════ */}
      {cameraMode === 'tutorial' && (
        <View style={styles.cleanTutorialContainer}>
          {/* Input oculto para selecionar vídeo da galeria (240 fps) */}
          <input
            ref={fileInputRef as any}
            type="file"
            accept="video/*"
            onChange={handleVideoFileSelected}
            style={{ display: 'none' }}
          />

          {/* Antes de escolher o vídeo: no check-in, lista Apple iOS Inset Grouped + CTA direto */}
          {!recordedVideoUrl ? (
            isCheckin ? (
              <View style={styles.checkinAppleWrapper}>
                <View style={styles.checkinSectionGroup}>
                  <Text style={styles.checkinSectionLabel}>
                    {rCopy.sectionRecording}
                  </Text>
                  <View style={styles.checkinStepsCard}>
                    {(
                      [
                        {
                          key: 'fps',
                          icon: 'video',
                          highlight: false,
                          title: rCopy.stepSlowTitle,
                          desc: rCopy.stepSlowDesc,
                          spec: '240 fps',
                        },
                        {
                          key: 'distance',
                          icon: 'phone',
                          highlight: false,
                          title: rCopy.stepPhoneTitle,
                          desc: rCopy.stepPhoneDesc,
                          spec: '~2 m',
                        },
                        {
                          key: 'cmj',
                          icon: 'zap',
                          highlight: true,
                          title: rCopy.stepCmjTitle,
                          desc: rCopy.stepCmjDesc,
                          spec: '1×',
                        },
                        {
                          key: 'import',
                          icon: 'upload',
                          highlight: false,
                          title: rCopy.stepImportTitle,
                          desc: rCopy.stepImportDesc,
                          spec: 'MP4',
                        },
                      ] as const
                    ).map((item, idx) => (
                      <React.Fragment key={item.key}>
                        {idx > 0 && <View style={styles.checkinInsetDivider} />}
                        <View style={styles.checkinStepRow}>
                          <View
                            style={[
                              styles.checkinIconTile,
                              item.highlight && styles.checkinIconTileHighlight,
                            ]}
                          >
                            {item.icon === 'video' && (
                              <Video size={17} color="#A1A1AA" strokeWidth={2.1} />
                            )}
                            {item.icon === 'phone' && (
                              <Smartphone size={17} color="#A1A1AA" strokeWidth={2.1} />
                            )}
                            {item.icon === 'zap' && (
                              <Zap size={17} color="#FFFFFF" strokeWidth={2.3} />
                            )}
                            {item.icon === 'upload' && (
                              <Upload size={17} color="#A1A1AA" strokeWidth={2.1} />
                            )}
                          </View>
                          <View style={styles.checkinStepTextCol}>
                            <Text style={styles.checkinStepTitle} numberOfLines={1}>
                              {item.title}
                            </Text>
                            <Text style={styles.checkinStepDesc} numberOfLines={1}>
                              {item.desc}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.checkinStepSpec,
                              item.highlight && styles.checkinStepSpecHighlight,
                            ]}
                            numberOfLines={1}
                          >
                            {item.spec}
                          </Text>
                        </View>
                      </React.Fragment>
                    ))}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.cleanUploadBtn}
                  onPress={() => fileInputRef.current?.click()}
                  activeOpacity={0.88}
                >
                  <Upload size={17} color="#FFFFFF" strokeWidth={2.4} />
                  <Text style={styles.cleanUploadBtnText} numberOfLines={1}>
                    {copy.importVideoBtn}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.uploadDropzone}
                  onPress={() => fileInputRef.current?.click()}
                  activeOpacity={0.86}
                >
                  <View style={styles.uploadIconMedallion}>
                    <Upload size={20} color="#FCA5A5" strokeWidth={2.2} />
                  </View>

                  <View style={styles.uploadCopyCenter}>
                    <Text style={styles.uploadDropTitle}>
                      {rCopy.uploadDropTitle}
                    </Text>
                    <Text style={styles.uploadDropSub}>
                      {rCopy.uploadDropSub}
                    </Text>
                  </View>

                  <View style={styles.cleanUploadBtn}>
                    <Upload size={16} color="#FFFFFF" strokeWidth={2.4} />
                    <Text style={styles.cleanUploadBtnText} numberOfLines={1}>
                      {copy.importVideoBtn}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.importantNoticeCard}>
                  <AlertTriangle size={15} color="#F87171" style={{ marginTop: 1 }} />
                  <Text style={[styles.importantNoticeText, { flex: 1 }]}>
                    {copy.importantNotice}
                  </Text>
                </View>
              </>
            )
          ) : (
            /* Depois de escolher o vídeo: 3 botões de FPS lado a lado + botão Confirmar + tutorial simples */
            <>
              <View style={styles.selectedFileCard}>
                <View style={styles.selectedFileIconBox}>
                  <Check size={16} color="#10B981" strokeWidth={3} />
                </View>
                <View style={styles.selectedFileTextCol}>
                  <Text
                    style={styles.selectedFileName}
                    numberOfLines={1}
                    ellipsizeMode="middle"
                  >
                    {selectedVideoName}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.changeFilePillBtn}
                  onPress={() => fileInputRef.current?.click()}
                  activeOpacity={0.8}
                >
                  <RotateCcw size={12} color="#E2E8F0" />
                  <Text style={styles.changeFilePillText}>{copy.changeBtn}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.preUploadFpsCard}>
                <Text style={styles.preUploadFpsTitle}>{copy.selectFpsTitle}</Text>

                {/* 3 botões de FPS lado a lado */}
                <View style={styles.fpsOptionsRow}>
                  <TouchableOpacity
                    style={[
                      styles.fpsOptionPill,
                      speedMode === 'slow240' && styles.fpsOptionPillActive,
                    ]}
                    onPress={() => {
                      setSpeedMode('slow240');
                      setPlaybackFactorOverride(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.fpsOptionPillText,
                        speedMode === 'slow240' && styles.fpsOptionPillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      240 fps
                    </Text>
                    <Text
                      style={[
                        styles.fpsOptionPillSub,
                        speedMode === 'slow240' && styles.fpsOptionPillSubActive,
                      ]}
                      numberOfLines={1}
                    >
                      {copy.slowMo}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.fpsOptionPill,
                      speedMode === 'slow120' && styles.fpsOptionPillActive,
                    ]}
                    onPress={() => {
                      setSpeedMode('slow120');
                      setPlaybackFactorOverride(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.fpsOptionPillText,
                        speedMode === 'slow120' && styles.fpsOptionPillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      120 fps
                    </Text>
                    <Text
                      style={[
                        styles.fpsOptionPillSub,
                        speedMode === 'slow120' && styles.fpsOptionPillSubActive,
                      ]}
                      numberOfLines={1}
                    >
                      Slow-Mo 4x
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.fpsOptionPill,
                      speedMode === 'normal' && styles.fpsOptionPillActive,
                    ]}
                    onPress={() => {
                      setSpeedMode('normal');
                      setPlaybackFactorOverride(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.fpsOptionPillText,
                        speedMode === 'normal' && styles.fpsOptionPillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      30/60 fps
                    </Text>
                    <Text
                      style={[
                        styles.fpsOptionPillSub,
                        speedMode === 'normal' && styles.fpsOptionPillSubActive,
                      ]}
                      numberOfLines={1}
                    >
                      {copy.standard}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Botão de Confirmar FPS ou Barra de Progresso de Calibragem Automática (com opção de pular IA) */}
                {isAutoDetecting ? (
                  <View style={styles.preAnalysisProgressCard}>
                    <View style={styles.preAnalysisHeaderRow}>
                      <ActivityIndicator size="small" color={Colors.primary} />
                      <Text style={styles.preAnalysisTitle}>
                        {fmt(isSingleJump ? copy.calibratingSinglePct : copy.calibratingPct, {
                          pct: analysisProgress,
                        })}
                      </Text>
                    </View>
                    <View style={styles.preAnalysisTrack}>
                      <View
                        style={[
                          styles.preAnalysisFill,
                          { width: `${Math.max(4, Math.min(100, analysisProgress))}%` as any },
                        ]}
                      />
                    </View>
                    <Text style={styles.preAnalysisSub}>{copy.calibratingSub}</Text>
                    <TouchableOpacity
                      style={styles.skipAiManualBtn}
                      onPress={handleSkipAiToManual}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.skipAiManualText}>
                        {vCopy.skipAiManualArrow}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <TouchableOpacity
                      style={styles.confirmFpsBtn}
                      onPress={handleRunAutoDetection}
                      activeOpacity={0.88}
                    >
                      <Check size={16} color="#FFFFFF" strokeWidth={2.8} />
                      <Text style={styles.confirmFpsBtnText}>
                        {fmt(copy.confirmCalibrateBtn, {
                          fps: speedMode === 'slow240' ? '240 FPS' : speedMode === 'slow120' ? '120 FPS' : '30/60 FPS',
                        })}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.skipAiManualBtn}
                      onPress={handleSkipAiToManual}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.skipAiManualText}>
                        {vCopy.calibrateManualSkip}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Texto dinâmico conforme o FPS selecionado + botão simples de tutorial */}
                <View style={styles.fpsFooterInfoRow}>
                  <Text
                    style={[
                      styles.scientificValidityText,
                      speedMode === 'slow240' && { color: '#10B981', fontWeight: '700' },
                    ]}
                  >
                    {speedMode === 'slow240'
                      ? copy.fps240Note
                      : speedMode === 'slow120'
                      ? copy.fps120Note
                      : copy.fps30Note}
                  </Text>

                  <TouchableOpacity
                    style={styles.fpsTutorialSimpleBtn}
                    onPress={() => setShowFpsTutorial(!showFpsTutorial)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.fpsTutorialSimpleBtnText}>
                      {showFpsTutorial ? copy.hideTutorial : copy.howToFindFps}
                    </Text>
                  </TouchableOpacity>
                </View>

                {showFpsTutorial && (
                  <View style={styles.fpsTutorialContentBox}>
                    <Text style={styles.fpsTutorialStepDesc}>{copy.fpsTipGallery}</Text>
                    <Text style={styles.fpsTutorialStepDesc}>{copy.fpsTipIphone}</Text>
                    <Text style={styles.fpsTutorialStepDesc}>{copy.fpsTipAndroid}</Text>
                  </View>
                )}
              </View>
            </>
          )}
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          FASE 2: ANÁLISE AUTOMÁTICA DE DECOLAGEM E POUSO
      ══════════════════════════════════════════════════════════════ */}
      {cameraMode === 'analyzing' && (
        <View style={styles.analyzingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.analyzingTitle}>
            {isSingleJump ? copy.detectingSingleTitle : copy.detectingTitle}
          </Text>
          <Text style={styles.analyzingSub}>
            {fmt(copy.analyzingFramesPct, { pct: analysisProgress })}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${analysisProgress}%` }]} />
          </View>
        </View>
      )}

      {/* ══════════════════════════════════════════════════════════════
          FASE 2.5: VÍDEO OBRIGATÓRIO DE MARCAÇÃO (APÓS UPLOAD DO CMJ)
      ══════════════════════════════════════════════════════════════ */}
      {cameraMode === 'review' &&
        recordedVideoUrl &&
        requireMarkingTutorialBeforeReview &&
        !markingTutorialDone && (
          <View style={styles.reviewContainer}>
            <View style={{ alignItems: 'center', gap: 6, marginBottom: 4 }}>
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
                  ? 'VÍDEO RECEBIDO · COMO MARCAR'
                  : language === 'it'
                  ? 'VIDEO CARICATO · COME SEGNARE'
                  : 'VIDEO UPLOADED · HOW TO MARK'}
              </Text>
              <Text
                style={{
                  fontFamily: Fonts.display,
                  fontSize: 18,
                  fontWeight: '700',
                  color: '#FFFFFF',
                  textAlign: 'center',
                }}
              >
                {language === 'pt'
                  ? 'Veja como marcar Decolagem e Pouso'
                  : language === 'it'
                  ? 'Guarda come segnare Stacco e Atterraggio'
                  : 'Watch how to mark Takeoff & Landing'}
              </Text>
            </View>
            <JumpTutorialPlayer
              singleVideo="marking"
              requireComplete
              showLanguageSelector
              hideHeader
              ctaLabel={
                language === 'pt'
                  ? 'ENTENDI, MARCAR MEUS SALTOS'
                  : language === 'it'
                  ? 'CAPITO, SEGNA I MIEI SALTI'
                  : 'GOT IT, MARK MY JUMPS'
              }
              onReadyToRecord={() => setMarkingTutorialDone(true)}
            />
          </View>
        )}

      {/* ══════════════════════════════════════════════════════════════
          FASE 3: REVISÃO ENXUTA DOS 3 SALTOS
      ══════════════════════════════════════════════════════════════ */}
      {cameraMode === 'review' &&
        recordedVideoUrl &&
        (!requireMarkingTutorialBeforeReview || markingTutorialDone) && (
        <View style={styles.reviewContainer}>
          {autoDetectMsg && (!isCheckin || autoDetectMsg.type === 'error') && (
            <Text
              style={[
                styles.autoDetectHint,
                {
                  color:
                    autoDetectMsg.type === 'ok' ? '#10B981' : autoDetectMsg.type === 'warn' ? '#F59E0B' : Colors.primary,
                  fontWeight: '700',
                },
              ]}
            >
              {autoDetectMsg.text}
            </Text>
          )}
          {labDiagText && (
            <Text selectable style={{ color: '#94A3B8', fontSize: 11, marginBottom: 8, fontFamily: 'monospace' }}>
              {labDiagText}
            </Text>
          )}

          {/* Guia rápido expansível + seletor rápido de FPS no check-in */}
          <View style={styles.reviewTopActionRow}>
            <TouchableOpacity
              style={[styles.guideToggleBtn, { flex: 1 }]}
              onPress={() => setShowAdjustGuide((v) => !v)}
              activeOpacity={0.8}
            >
              <AlertCircle size={14} color="#FFFFFF" />
              <Text style={styles.guideToggleText} numberOfLines={1}>
                {showAdjustGuide ? copy.hideAdjustGuide : copy.showAdjustGuide}
              </Text>
            </TouchableOpacity>
            {isCheckin && (
              <TouchableOpacity
                onPress={() => setCameraMode('tutorial')}
                style={styles.reviewFpsChip}
                activeOpacity={0.75}
              >
                <Text style={styles.reviewFpsChipText}>
                  {speedMode === 'slow240'
                    ? '240 fps ✎'
                    : speedMode === 'slow120'
                    ? '120 fps ✎'
                    : '30/60 fps ✎'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {showAdjustGuide && (
            <View style={styles.adjustGuideCard}>
              <Text style={styles.adjustGuideStep}>
                <Text style={styles.adjustGuideNum}>1. </Text>
                {isSingleJump ? rCopy.guideSingleStep1 : copy.guideStep1}
              </Text>
              <Text style={styles.adjustGuideStep}>
                <Text style={styles.adjustGuideNum}>2. </Text>
                {copy.guideStep2}
              </Text>
              <Text style={styles.adjustGuideStep}>
                <Text style={styles.adjustGuideNum}>3. </Text>
                {isSingleJump ? rCopy.guideSingleStep3 : copy.guideStep3}
              </Text>
            </View>
          )}

          {isSingleJump ? (
            <View style={styles.singleJumpBar}>
              <View style={styles.singleJumpAccent} />

              <View style={styles.singleJumpMetricCol}>
                <Text style={styles.singleJumpLabel}>
                  {rCopy.jumpHeightUpper}
                </Text>
                <View style={styles.singleJumpValueRow}>
                  <Text style={styles.singleJumpHeight}>
                    {slotStats[0].valid ? slotStats[0].height.toFixed(1) : '--'}
                  </Text>
                  {slotStats[0].valid && (
                    <Text style={styles.singleJumpUnit}>cm</Text>
                  )}
                </View>
              </View>

              <View style={styles.singleJumpDivider} />

              <View style={styles.singleJumpSecondaryCol}>
                <View style={styles.singleJumpSecondaryHead}>
                  <Text style={styles.singleJumpLabel}>
                    {rCopy.flightTimeUpper}
                  </Text>
                  <View
                    style={[
                      styles.singleJumpStatusDot,
                      slotStats[0].valid && styles.singleJumpStatusDotDone,
                    ]}
                  />
                </View>
                <View style={styles.singleJumpValueRow}>
                  <Text style={styles.singleJumpFlightVal}>
                    {slotStats[0].valid ? slotStats[0].flightMs : '--'}
                  </Text>
                  {slotStats[0].valid && (
                    <Text style={styles.singleJumpFlightUnit}>ms</Text>
                  )}
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.jumpSlotsRow}>
              {[0, 1, 2].map((idx) => {
                const stats = slotStats[idx];
                const isActive = activeSlotIdx === idx;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.jumpSlotCard,
                      isActive && styles.jumpSlotCardActive,
                      stats.valid && !isActive && styles.jumpSlotCardCompleted,
                    ]}
                    onPress={() => handleSelectSlot(idx as 0 | 1 | 2)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.jumpSlotHeader}>
                      <Text style={[styles.jumpSlotLabel, isActive && { color: '#000000' }]}>
                        {fmt(copy.jumpSlotLabel, { n: idx + 1 })}
                      </Text>
                      {stats.valid && (
                        <View style={[styles.jumpSlotCheck, isActive && { backgroundColor: '#000000' }]}>
                          <Check size={10} color={isActive ? Colors.primary : '#10B981'} strokeWidth={3.5} />
                        </View>
                      )}
                    </View>
                    <Text style={[styles.jumpSlotValue, isActive && { color: '#000000' }]}>
                      {stats.valid ? `${stats.height.toFixed(1)} cm` : '--'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {(() => {
            // Avisos ao atleta: velocidade corrigida pela física, ou não confirmada
            const shown = visibleSlotStats.filter((st) => st.valid);
            const anyUncertain = shown.some((st) => st.factorSource === 'uncertain');
            const anyCorrected = shown.some((st) => st.factorSource === 'physics_corrected');
            if (!anyUncertain && !anyCorrected) return null;
            const nc = getSlowMoNoticeCopy(language);
            const warn = anyUncertain;
            return (
              <View
                style={{
                  backgroundColor: warn ? 'rgba(245,158,11,0.12)' : 'rgba(16,185,129,0.12)',
                  borderColor: warn ? '#F59E0B' : '#10B981',
                  borderWidth: 1,
                  borderRadius: 10,
                  padding: 10,
                  marginBottom: 10,
                  gap: 2,
                }}
              >
                <Text style={{ color: warn ? '#FBBF24' : '#34D399', fontWeight: '800', fontSize: 13 }}>
                  {warn ? nc.uncertainTitle : nc.correctedTitle}
                </Text>
                <Text style={{ color: '#E4E4E7', fontSize: 12, lineHeight: 17 }}>
                  {warn ? nc.uncertainBody : nc.correctedBody}
                </Text>
              </View>
            );
          })()}

          {showDiagnostics && (
            <View style={{ backgroundColor: '#111827', borderRadius: 10, padding: 10, marginBottom: 10, gap: 4 }}>
              <Text style={{ color: '#FBBF24', fontWeight: '800', fontSize: 12 }}>LABORATÓRIO · comparação de métodos</Text>
              {visibleSlotStats.map((st, i) =>
                st.valid ? (
                  <Text key={i} style={{ color: '#E5E7EB', fontSize: 12 }}>
                    {`Salto ${i + 1}: NOVO ${st.height.toFixed(1)} cm (${
                      st.method === 'takeoff_velocity' ? 'parábola' : 'reserva: tempo de voo'
                    }) · ANTIGO ${st.flightHeight.toFixed(1)} cm · diferença ${(st.height - st.flightHeight).toFixed(1)} cm · voo ${st.flightMs} ms${
                      st.apexRatio != null ? ` · ápice em ${Math.round(st.apexRatio * 100)}% do voo` : ' · sem ápice'
                    }\n   câmera lenta usada ${st.effectiveFactor}x · ${
                      st.factorSource === 'physics_confirmed'
                        ? 'física CONFIRMOU'
                        : st.factorSource === 'physics_corrected'
                        ? `física CORRIGIU (pela duração/escolha seria ${st.chosenFactor}x)`
                        : st.factorSource === 'uncertain'
                        ? 'física INCERTA — conferir'
                        : 'sem parábola: pela duração'
                    }${st.legMeters != null ? ` · perna pela gravidade ${st.legMeters.toFixed(2)} m` : ''}`}
                  </Text>
                ) : (
                  <Text key={i} style={{ color: '#6B7280', fontSize: 12 }}>{`Salto ${i + 1}: —`}</Text>
                )
              )}
            </View>
          )}

          {/* 3. PLAYER DE VÍDEO COM ZOOM E ARRASTE NOS PÉS */}
          <View style={[styles.reviewVideoBox, { overflow: 'hidden' }]}>
            <div
              onPointerDown={(e) => {
                if (videoZoom <= 1) return;
                const rect = e.currentTarget.getBoundingClientRect();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setIsPanning(true);
                panStartRef.current = {
                  clientX: e.clientX,
                  clientY: e.clientY,
                  focusX: footFocus.x,
                  focusY: footFocus.y,
                  boxW: Math.max(1, rect.width),
                  boxH: Math.max(1, rect.height),
                };
              }}
              onPointerMove={(e) => {
                if (!panStartRef.current || videoZoom <= 1) return;
                const s = panStartRef.current;
                const dx = e.clientX - s.clientX;
                const dy = e.clientY - s.clientY;
                const factor = Math.max(0.5, videoZoom - 1);
                const nextX = Math.max(0.05, Math.min(0.95, s.focusX - dx / (s.boxW * factor)));
                const nextY = Math.max(0.05, Math.min(0.98, s.focusY - dy / (s.boxH * factor)));
                setFootFocus({
                  x: Math.round(nextX * 1000) / 1000,
                  y: Math.round(nextY * 1000) / 1000,
                });
              }}
              onPointerUp={(e) => {
                if (!panStartRef.current) return;
                e.currentTarget.releasePointerCapture?.(e.pointerId);
                panStartRef.current = null;
                setIsPanning(false);
              }}
              onPointerCancel={() => {
                panStartRef.current = null;
                setIsPanning(false);
              }}
              style={{
                position: 'relative',
                width: '100%',
                height: 240,
                overflow: 'hidden',
                borderRadius: 14,
                backgroundColor: '#000000',
                cursor: videoZoom > 1 ? (isPanning ? 'grabbing' : 'grab') : 'default',
                touchAction: videoZoom > 1 ? 'none' : 'auto',
                userSelect: 'none',
              }}
            >
              <video
                ref={reviewVideoRef as any}
                src={recordedVideoUrl}
                muted
                playsInline
                preload="auto"
                disableRemotePlayback
                draggable={false}
                style={{
                  width: '100%',
                  height: 240,
                  objectFit: 'contain',
                  backgroundColor: '#000000',
                  borderRadius: 14,
                  pointerEvents: 'none',
                  transform: videoZoom > 1 ? `scale(${videoZoom})` : 'none',
                  transformOrigin: `${(footFocus.x * 100).toFixed(1)}% ${(footFocus.y * 100).toFixed(1)}%`,
                  transition: isPanning ? 'none' : 'transform 0.2s ease-out',
                }}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  const dur = v.duration;
                  if (isFinite(dur) && dur > 0) setVideoDuration(dur);
                }}
                onLoadedData={(e) => {
                  const v = e.currentTarget;
                  ensureVideoPrimed(v).then(() => {
                    if (pendingInitialSeekRef.current !== null) {
                      const target = pendingInitialSeekRef.current;
                      pendingInitialSeekRef.current = null;
                      seekToFrameTime(target, videoFps);
                    } else {
                      paintCurrentFrameToCanvas(v);
                    }
                  });
                }}
                onSeeked={(e) => {
                  const v = e.currentTarget;
                  if (pendingSeekTargetRef.current !== null) {
                    const nextTarget = pendingSeekTargetRef.current;
                    pendingSeekTargetRef.current = null;
                    applyVideoSeek(v, nextTarget);
                    return;
                  }
                  if (!isPlayingRef.current) {
                    paintCurrentFrameToCanvas(v);
                  }
                }}
                onPause={(e) => {
                  isPlayingRef.current = false;
                  setIsPlaying(false);
                  paintCurrentFrameToCanvas(e.currentTarget);
                }}
                onTimeUpdate={(e) => {
                  if (!isPlayingRef.current) return;
                  const k = Math.floor(e.currentTarget.currentTime * videoFps + 1e-3);
                  targetFrameIdxRef.current = k;
                  setCurrentTime(Math.round((k / videoFps) * 1000) / 1000);
                }}
                onEnded={() => {
                  isPlayingRef.current = false;
                  setIsPlaying(false);
                }}
              />
              {/* Canvas espelho quando pausado: garante atualização visual imediata de cada frame no iOS Safari */}
              <canvas
                ref={frameCanvasRef as any}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: 240,
                  objectFit: 'contain',
                  backgroundColor: '#000000',
                  borderRadius: 14,
                  pointerEvents: 'none',
                  opacity: !isPlaying && hasRenderedCanvasFrame ? 1 : 0,
                  transform: videoZoom > 1 ? `scale(${videoZoom})` : 'none',
                  transformOrigin: `${(footFocus.x * 100).toFixed(1)}% ${(footFocus.y * 100).toFixed(1)}%`,
                  transition: isPanning ? 'none' : 'transform 0.2s ease-out',
                }}
              />
            </div>
            <TouchableOpacity
              style={[
                styles.videoZoomBtn,
                videoZoom > 1 && styles.videoZoomBtnActive,
              ]}
              onPress={() => setVideoZoom((z) => (z === 1 ? 2.5 : z === 2.5 ? 4 : 1))}
              activeOpacity={0.85}
            >
              <ZoomIn size={13} color={videoZoom > 1 ? '#000000' : '#FFFFFF'} />
              <Text style={[styles.videoZoomBtnText, videoZoom > 1 && { color: '#000000' }]}>
                {videoZoom === 1
                  ? copy.zoomFeet
                  : fmt(copy.zoomFeetActive, { zoom: videoZoom })}
              </Text>
            </TouchableOpacity>
            {videoZoom > 1 && (
              <View style={styles.videoPanHintBadge} pointerEvents="none">
                <Text style={styles.videoPanHintText}>{copy.dragToPan}</Text>
              </View>
            )}
            <View style={styles.videoTimeBadge}>
              <Text style={styles.videoTimeText}>
                {currentTime.toFixed(3)}s
              </Text>
            </View>
          </View>

          {/* 4. CONTROLES DE VÍDEO + DECOLAGEM / POUSO */}
          <View style={styles.scrubberToolbox}>
            <View style={styles.playbackRow}>
              <View style={styles.playbackLeft}>
                <TouchableOpacity style={styles.playPauseBtn} onPress={togglePlayReview} activeOpacity={0.8}>
                  {isPlaying ? <Pause size={15} color="#FFFFFF" /> : <Play size={15} color="#FFFFFF" fill="#FFFFFF" />}
                </TouchableOpacity>
                <Text style={styles.playbackTimeLabel}>
                  {`${currentTime.toFixed(2)}s`}
                  <Text style={styles.playbackTimeTotal}>{` / ${videoDuration.toFixed(1)}s`}</Text>
                </Text>
              </View>

              <View style={styles.speedSelectorRow}>
                {[0.25, 1.0].map((rate) => (
                  <TouchableOpacity
                    key={rate}
                    style={[styles.speedBtn, playbackRate === rate && styles.speedBtnActive]}
                    onPress={() => changePlaybackRate(rate)}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.speedBtnText, playbackRate === rate && styles.speedBtnTextActive]}>
                      {rate}x
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <input
              type="range"
              min="0"
              max={videoDuration}
              step={1 / videoFps}
              value={currentTime}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                seekToFrameTime(val);
              }}
              style={{
                width: '100%',
                accentColor: '#E61E2A',
                cursor: 'pointer',
                margin: '2px 0',
              }}
            />

            <View style={styles.frameStepRow}>
              <TouchableOpacity style={styles.frameStepBtn} onPress={() => stepFrame(-1)} activeOpacity={0.75}>
                <ChevronLeft size={15} color="#E4E4E7" />
                <Text style={styles.frameStepText}>{copy.prevFrame}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.frameStepBtn} onPress={() => stepFrame(1)} activeOpacity={0.75}>
                <Text style={styles.frameStepText}>{copy.nextFrame}</Text>
                <ChevronRight size={15} color="#E4E4E7" />
              </TouchableOpacity>
            </View>

            {/* Cartões didáticos de Decolagem e Pouso */}
            <View style={styles.markCardsRow}>
              {(() => {
                const isTakeoffDirty =
                  activeSlot.takeoffTime !== null &&
                  Math.abs(currentTime - activeSlot.takeoffTime) > 0.002;
                const isTakeoffSelected = activeEvent === 'takeoff';
                return (
                  <View
                    style={[
                      styles.markerCard,
                      activeSlot.takeoffTime !== null && styles.markerCardActiveTakeoff,
                      isTakeoffSelected && styles.markerCardFocusedTakeoff,
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => {
                        setActiveEvent('takeoff');
                        if (activeSlot.takeoffTime !== null) {
                          seekToFrameTime(activeSlot.takeoffTime);
                        } else {
                          markTakeoff();
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={styles.markerCardHeader}>
                        <ArrowUpRight size={14} color="#E61E2A" strokeWidth={2.5} />
                        <Text style={styles.markerCardTag}>{copy.takeoffTag}</Text>
                      </View>
                      <Text style={styles.markerSubHint}>{copy.takeoffSub}</Text>
                      <Text style={styles.markerTimestampText}>
                        {activeSlot.takeoffTime !== null ? `${activeSlot.takeoffTime.toFixed(3)}s` : '--'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.markerActionPill,
                        isTakeoffSelected && isTakeoffDirty && styles.markerActionPillHighlight,
                        activeSlot.takeoffTime !== null && !isTakeoffDirty && styles.markerActionPillSaved,
                      ]}
                      onPress={() => {
                        if (!isTakeoffSelected && activeSlot.takeoffTime !== null) {
                          setActiveEvent('takeoff');
                          seekToFrameTime(activeSlot.takeoffTime);
                        } else {
                          setActiveEvent('takeoff');
                          markTakeoff();
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.markerActionPillText,
                          isTakeoffSelected && isTakeoffDirty && styles.markerActionPillTextHighlight,
                          activeSlot.takeoffTime !== null && !isTakeoffDirty && styles.markerActionPillTextSaved,
                        ]}
                      >
                        {activeSlot.takeoffTime === null
                          ? copy.markHere
                          : !isTakeoffSelected
                          ? copy.goToTakeoff
                          : isTakeoffDirty
                          ? `${copy.saveHere} (${currentTime.toFixed(3)}s)`
                          : '✓ OK'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}

              {(() => {
                const isLandingDirty =
                  activeSlot.landingTime !== null &&
                  Math.abs(currentTime - activeSlot.landingTime) > 0.002;
                const isLandingSelected = activeEvent === 'landing';
                return (
                  <View
                    style={[
                      styles.markerCard,
                      activeSlot.landingTime !== null && styles.markerCardActiveLanding,
                      isLandingSelected && styles.markerCardFocusedLanding,
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => {
                        setActiveEvent('landing');
                        if (activeSlot.landingTime !== null) {
                          seekToFrameTime(activeSlot.landingTime);
                        } else {
                          markLanding();
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={styles.markerCardHeader}>
                        <ArrowDownRight size={14} color="#38BDF8" strokeWidth={2.5} />
                        <Text style={[styles.markerCardTag, { color: '#E2E8F0' }]}>
                          {copy.landingTag}
                        </Text>
                      </View>
                      <Text style={styles.markerSubHint}>{copy.landingSub}</Text>
                      <Text style={styles.markerTimestampText}>
                        {activeSlot.landingTime !== null ? `${activeSlot.landingTime.toFixed(3)}s` : '--'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.markerActionPill,
                        isLandingSelected && isLandingDirty && styles.markerActionPillHighlight,
                        activeSlot.landingTime !== null && !isLandingDirty && styles.markerActionPillSaved,
                      ]}
                      onPress={() => {
                        if (!isLandingSelected && activeSlot.landingTime !== null) {
                          setActiveEvent('landing');
                          seekToFrameTime(activeSlot.landingTime);
                        } else {
                          setActiveEvent('landing');
                          markLanding();
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.markerActionPillText,
                          isLandingSelected && isLandingDirty && styles.markerActionPillTextHighlight,
                          activeSlot.landingTime !== null && !isLandingDirty && styles.markerActionPillTextSaved,
                        ]}
                      >
                        {activeSlot.landingTime === null
                          ? copy.markHere
                          : !isLandingSelected
                          ? copy.goToLanding
                          : isLandingDirty
                          ? `${copy.saveHere} (${currentTime.toFixed(3)}s)`
                          : '✓ OK'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}
            </View>
          </View>

          {/* 5. AÇÕES FINAIS */}
          <View style={styles.finalActionsContainer}>
            <TouchableOpacity
              style={[
                styles.mainConfirmBtn,
                !allThreeComplete && styles.mainConfirmBtnIncomplete,
              ]}
              onPress={handleConfirmAllThree}
              disabled={completedCount === 0}
              activeOpacity={0.88}
            >
              <Check size={17} color="#FFFFFF" strokeWidth={2.8} />
              <Text style={styles.mainConfirmBtnText}>
                {isSingleJump
                  ? completedCount >= 1
                    ? fmt(rCopy.confirmSingleJump, { cm: maxHeight.toFixed(1) })
                    : rCopy.markTakeoffLanding
                  : allThreeComplete
                  ? fmt(copy.confirmBestBtn, { best: maxHeight.toFixed(1) })
                  : fmt(copy.confirmPartialBtn, { count: completedCount })}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchVideoBtn}
              onPress={handleResetToTutorial}
              activeOpacity={0.8}
            >
              <RotateCcw size={14} color="#94A3B8" />
              <Text style={styles.switchVideoBtnText}>{copy.switchVideoBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    gap: 14,
  },
  containerFrameless: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    borderWidth: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  inlineBackBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpTypeBadge: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.45)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  jumpTypeBadgeText: {
    color: '#FCA5A5',
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.7,
  },
  title: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    color: '#8A8A95',
    fontSize: 11,
  },
  cleanTutorialContainer: {
    gap: 14,
    paddingTop: 2,
  },
  uploadDropzone: {
    backgroundColor: '#111114',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    gap: 14,
  },
  uploadIconMedallion: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadCopyCenter: {
    alignItems: 'center',
    gap: 4,
  },
  uploadDropTitle: {
    fontFamily: Fonts.display,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.15,
  },
  uploadDropSub: {
    fontSize: 11.5,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 16,
  },
  cleanTutorialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
  },
  cleanTutorialBtnOpen: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  cleanTutorialBtnText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  tutorialPlayerWrapper: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  cleanUploadBtn: {
    width: '100%',
    backgroundColor: '#E61E2A',
    borderRadius: 16,
    height: 54,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  cleanUploadBtnText: {
    fontFamily: Fonts.display,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  openNativeCamBtn: {
    width: '100%',
    height: 46,
    borderRadius: 14,
    backgroundColor: '#18181B',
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
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  skipAiManualText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  checkinAppleWrapper: {
    gap: 18,
  },
  checkinSectionGroup: {
    gap: 8,
  },
  checkinSectionLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1,
    paddingHorizontal: 6,
  },
  checkinStepsCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    overflow: 'hidden',
  },
  checkinInsetDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.065)',
    marginLeft: 64,
  },
  checkinStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  checkinIconTile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkinIconTileHighlight: {
    backgroundColor: '#E61E2A',
  },
  checkinStepTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  checkinStepTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  checkinStepDesc: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 16,
  },
  checkinStepSpec: {
    fontFamily: Fonts.mono,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#71717A',
    fontVariant: ['tabular-nums'],
  },
  checkinStepSpecHighlight: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  importantNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#111114',
    borderRadius: 12,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.065)',
    borderLeftWidth: 3,
    borderLeftColor: '#E61E2A',
  },
  importantNoticeTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#F87171',
    letterSpacing: 0.6,
  },
  importantNoticeText: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17.5,
    fontWeight: '500',
  },
  analyzingBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 12,
  },
  analyzingTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  analyzingSub: {
    color: '#94A3B8',
    fontSize: 12,
  },
  progressTrack: {
    width: 220,
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  reviewContainer: {
    gap: 14,
  },
  reviewTopActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewFpsChip: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  reviewFpsChipText: {
    fontFamily: Fonts.mono,
    color: '#D4D4D8',
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  guideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.22)',
  },
  guideDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  guideBannerText: {
    flex: 1,
    color: '#E2E8F0',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  noJumpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  noJumpText: {
    flex: 1,
    color: '#FCD34D',
    fontSize: 12,
    lineHeight: 16,
  },
  fpsConfirmBox: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  selectedFileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 12,
  },
  selectedFileIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(5, 150, 105, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedFileTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  selectedFileLabel: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  selectedFileName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  changeFilePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  changeFilePillText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
  },
  preUploadFpsCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 14,
  },
  preUploadFpsHeader: {
    gap: 4,
  },
  preUploadFpsTitle: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  preUploadFpsSub: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 16,
  },
  preFpsListCol: {
    gap: 10,
  },
  preFpsRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#18181B',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  preFpsRowBtnRecommended: {
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    borderColor: Colors.primary,
    borderWidth: 1.5,
  },
  preFpsRowLeft: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  preFpsTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  preFpsRowValue: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  preFpsRowSub: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500',
  },
  recommendedTag: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recommendedTagText: {
    color: '#000000',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  preFpsRowCtaPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  preFpsRowCtaPrimaryText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '900',
  },
  preFpsRowCtaSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  preFpsRowCtaSecondaryText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '800',
  },
  confirmFpsBtn: {
    backgroundColor: '#E61E2A',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmFpsBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  fpsFooterInfoRow: {
    alignItems: 'flex-start',
    gap: 6,
  },
  fpsTutorialSimpleBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  fpsTutorialSimpleBtnText: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  scientificValidityBox: {
    backgroundColor: '#111114',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 10,
  },
  scientificValidityText: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  fpsTutorialToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
  },
  fpsTutorialToggleText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  fpsTutorialContentBox: {
    backgroundColor: '#18181B',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 10,
  },
  fpsTutorialStep: {
    gap: 3,
  },
  fpsTutorialStepTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  fpsTutorialStepDesc: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 16,
  },
  selectedFpsSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  changeFpsLinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  changeFpsLinkText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  fpsConfirmHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fpsConfirmTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  fpsActiveBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  fpsOptionsRow: {
    flexDirection: 'row',
    backgroundColor: '#222227',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  fpsOptionPill: {
    flex: 1,
    backgroundColor: 'transparent',
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fpsOptionPillActive: {
    backgroundColor: '#E61E2A',
  },
  fpsOptionPillText: {
    fontFamily: Fonts.mono,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#A1A1AA',
    fontVariant: ['tabular-nums'],
  },
  fpsOptionPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  fpsOptionPillSub: {
    fontSize: 9.5,
    color: '#71717A',
    marginTop: 2,
    textAlign: 'center',
  },
  fpsOptionPillSubActive: {
    color: 'rgba(255, 255, 255, 0.82)',
  },
  fpsHintText: {
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 15,
  },
  autoDetectCard: {
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    gap: 6,
  },
  autoDetectBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  autoDetectBtnText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  autoDetectHint: {
    fontSize: 11,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 15,
  },
  jumpSlotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  singleJumpBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111114',
    borderRadius: 16,
    paddingVertical: 14,
    paddingRight: 16,
    paddingLeft: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.085)',
    overflow: 'hidden',
    position: 'relative',
  },
  singleJumpAccent: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: '#E61E2A',
  },
  singleJumpMetricCol: {
    flex: 1.25,
    paddingLeft: 4,
    gap: 2,
  },
  singleJumpSecondaryCol: {
    flex: 0.95,
    paddingLeft: 14,
    gap: 4,
  },
  singleJumpSecondaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  singleJumpDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  singleJumpLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.2,
  },
  singleJumpValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  singleJumpHeight: {
    fontFamily: Fonts.display,
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.9,
    fontVariant: ['tabular-nums'],
  },
  singleJumpUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8A8A95',
  },
  singleJumpFlightVal: {
    fontFamily: Fonts.mono,
    fontSize: 19,
    fontWeight: '700',
    color: '#E4E4E7',
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  singleJumpFlightUnit: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#71717A',
  },
  singleJumpStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#52525B',
  },
  singleJumpStatusDotDone: {
    backgroundColor: '#10B981',
  },
  jumpSlotCard: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 4,
  },
  jumpSlotCardActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  jumpSlotCardCompleted: {
    borderColor: 'rgba(16, 185, 129, 0.4)',
    backgroundColor: 'rgba(16, 185, 129, 0.06)',
  },
  jumpSlotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jumpSlotLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  jumpSlotCheck: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpSlotValue: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  metricsSummaryBox: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
  },
  metricsSummaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  metricsSummaryDivider: {
    width: 1,
    height: 38,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  metricsSummaryLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  metricsSummaryValue: {
    fontFamily: Fonts.display,
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  metricsSummarySub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    textAlign: 'center',
  },
  clearSlotBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  clearSlotBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  nextSlotPrompt: {
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
  },
  nextSlotPromptText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  reviewVideoBox: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  videoTimeBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  videoZoomBtn: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 15, 20, 0.82)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  videoZoomBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  videoZoomBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  videoTimeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  videoPanHintBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  videoPanHintText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '700',
  },
  preAnalysisProgressCard: {
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    gap: 10,
  },
  preAnalysisHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  preAnalysisTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  preAnalysisTrack: {
    width: '100%',
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  preAnalysisFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 999,
  },
  preAnalysisSub: {
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },
  scrubberToolbox: {
    backgroundColor: '#111114',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 11,
    overflow: 'hidden',
  },
  playbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  playbackLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playbackTimeLabel: {
    fontFamily: Fonts.mono,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  playbackTimeTotal: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#71717A',
  },
  playPauseBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#222227',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedSelectorRow: {
    flexDirection: 'row',
    backgroundColor: '#111114',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 3,
  },
  speedBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: 'transparent',
  },
  speedBtnActive: {
    backgroundColor: '#E61E2A',
  },
  speedBtnText: {
    fontFamily: Fonts.mono,
    color: '#8A8A95',
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  speedBtnTextActive: {
    color: '#FFFFFF',
  },
  frameStepRow: {
    flexDirection: 'row',
    gap: 8,
  },
  frameStepBtn: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 10,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.085)',
  },
  frameStepText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  markCardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  markerCard: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 8,
  },
  markerCardActiveTakeoff: {
    borderColor: 'rgba(230, 30, 42, 0.6)',
    backgroundColor: 'rgba(230, 30, 42, 0.06)',
  },
  markerCardActiveLanding: {
    borderColor: 'rgba(255, 255, 255, 0.5)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  markerCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  markerIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerCardTag: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    flex: 1,
  },
  markerCheckBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerCardBody: {
    gap: 6,
  },
  markerTimestampText: {
    fontFamily: Fonts.mono,
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  markerActionPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  markerActionPillHighlight: {
    backgroundColor: Colors.primary,
  },
  markerActionPillSaved: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  markerActionPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#CBD5E1',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  markerActionPillTextHighlight: {
    color: '#000000',
  },
  markerActionPillTextSaved: {
    color: '#34D399',
  },
  markerCardFocusedTakeoff: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  markerCardFocusedLanding: {
    borderWidth: 2,
    borderColor: '#38BDF8',
  },
  markerSubHint: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    marginBottom: 4,
  },
  guideToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  guideToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  adjustGuideCard: {
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    gap: 6,
  },
  adjustGuideStep: {
    fontSize: 12,
    lineHeight: 17,
    color: '#E2E8F0',
  },
  adjustGuideNum: {
    fontWeight: '900',
    color: '#FFFFFF',
  },
  liveHintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  liveHintTakeoff: {
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderColor: 'rgba(230, 30, 42, 0.28)',
  },
  liveHintLanding: {
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderColor: 'rgba(56, 189, 248, 0.28)',
  },
  liveHintText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#F1F5F9',
    lineHeight: 16,
  },
  finalActionsContainer: {
    gap: 10,
    marginTop: 4,
  },
  mainConfirmBtn: {
    backgroundColor: '#E61E2A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  mainConfirmBtnIncomplete: {
    backgroundColor: '#7F1D1D',
  },
  mainConfirmBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  switchVideoBtn: {
    backgroundColor: '#18181B',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  switchVideoBtnText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '700',
  },
});
