import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import {
  RefreshCw,
  Play,
  Square,
  AlertTriangle,
  Check,
  RotateCcw,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { fmt, getCameraCopy } from '../services/i18n';
import {
  calculateJumpHeightCm,
  createLivePoseLandmarker,
} from '../utils/jumpVideoAnalyzer';

export interface LiveSetMeta {
  hasManualReps: boolean;
  cameraFps: number;
  cameraRepsCount: number;
  representativeCameraJumpCm: number | null;
}

interface LiveWorkoutCameraProps {
  currentSet: number;
  totalSets: number;
  prescribedLoadKg: number;
  velocityLossCutoffPct?: number;
  onSetCompleted: (
    repsCount: number,
    avgHeightCm: number,
    finalLossPercent: number,
    bestJumpCm?: number,
    repsList?: LiveRep[],
    meta?: LiveSetMeta
  ) => void;
  onCancel?: () => void;
}

export interface LiveRep {
  repNumber: number;
  heightCm: number;
  flightTimeMs: number;
  lossPercent: number;
  timestamp: number;
  isManual?: boolean;
}

export const LiveWorkoutCamera: React.FC<LiveWorkoutCameraProps> = ({
  currentSet,
  totalSets,
  prescribedLoadKg,
  velocityLossCutoffPct = 10,
  onSetCompleted,
  onCancel,
}) => {
  const { language } = useApp();
  const copy = getCameraCopy(language).live;

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isMonitoring, setIsMonitoring] = useState<boolean>(false);
  const [measuredFps, setMeasuredFps] = useState<number>(30);
  const [poseStatus, setPoseStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [trackingState, setTrackingState] = useState<
    'paused' | 'loading' | 'no_body' | 'calibrating' | 'armed' | 'air'
  >('paused');

  // Histórico de repetições da série ao vivo
  const [reps, setReps] = useState<LiveRep[]>([]);
  const [benchmarkHeight, setBenchmarkHeight] = useState<number | null>(null);
  const [currentLoss, setCurrentLoss] = useState<number>(0);
  const [isFatigueExceeded, setIsFatigueExceeded] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<any>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const isMonitoringRef = useRef<boolean>(false);
  const cutoffRef = useRef<number>(velocityLossCutoffPct);
  cutoffRef.current = velocityLossCutoffPct;

  // Máquina de estados biomecânica (MediaPipe Pose — exige corpo inteiro + solo calibrado)
  const stateRef = useRef<{
    inAir: boolean;
    takeoffTimestamp: number;
    pendingTakeoffFrames: number;
    pendingTakeoffTimestamp: number;
    cooldownUntil: number;
    groundFootY: number | null;
    groundHipY: number | null;
    standingLegExt: number | null;
    prevFootY: number | null;
    prevHipY: number | null;
    stableFrames: number;
    calibrated: boolean;
    peakFootLift: number;
    peakHipLift: number;
    lastVideoTime: number;
    lastPoseTsMs: number;
    lastUiState: 'paused' | 'loading' | 'no_body' | 'calibrating' | 'armed' | 'air';
  }>({
    inAir: false,
    takeoffTimestamp: 0,
    pendingTakeoffFrames: 0,
    pendingTakeoffTimestamp: 0,
    cooldownUntil: 0,
    groundFootY: null,
    groundHipY: null,
    standingLegExt: null,
    prevFootY: null,
    prevHipY: null,
    stableFrames: 0,
    calibrated: false,
    peakFootLift: 0,
    peakHipLift: 0,
    lastVideoTime: -1,
    lastPoseTsMs: 0,
    lastUiState: 'paused',
  });

  const resetTrackingState = (keepModel = true) => {
    const s = stateRef.current;
    s.inAir = false;
    s.takeoffTimestamp = 0;
    s.pendingTakeoffFrames = 0;
    s.pendingTakeoffTimestamp = 0;
    s.cooldownUntil = 0;
    s.groundFootY = null;
    s.groundHipY = null;
    s.standingLegExt = null;
    s.prevFootY = null;
    s.prevHipY = null;
    s.stableFrames = 0;
    s.calibrated = false;
    s.peakFootLift = 0;
    s.peakHipLift = 0;
    s.lastVideoTime = -1;
    if (!keepModel) {
      s.lastPoseTsMs = 0;
    }
    const overlay = overlayCanvasRef.current;
    if (overlay) {
      const ctx = overlay.getContext('2d');
      ctx?.clearRect(0, 0, overlay.width, overlay.height);
    }
  };

  const setTrackingUi = (
    next: 'paused' | 'loading' | 'no_body' | 'calibrating' | 'armed' | 'air'
  ) => {
    if (stateRef.current.lastUiState !== next) {
      stateRef.current.lastUiState = next;
      setTrackingState(next);
    }
  };

  // Carrega MediaPipe Pose Lite assim que a tela abre (execução em tempo real sem saltos fantasmas)
  useEffect(() => {
    let cancelled = false;
    setPoseStatus('loading');
    createLivePoseLandmarker()
      .then((lm) => {
        if (cancelled) {
          try {
            lm?.close?.();
          } catch {}
          return;
        }
        landmarkerRef.current = lm;
        setPoseStatus('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setPoseStatus('error');
        }
      });

    return () => {
      cancelled = true;
      isMonitoringRef.current = false;
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
      try {
        landmarkerRef.current?.close?.();
      } catch {}
      landmarkerRef.current = null;
    };
  }, []);

  // Toca som curto via Web Audio API
  const playSound = (type: 'rep' | 'fatigue') => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (type === 'rep') {
        osc.frequency.setValueAtTime(880, ctx.currentTime); // Tom alto confirmação
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      } else {
        // Alerta de fadiga (tom duplo decrescente)
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(330, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch {}
  };

  const startCamera = async (facing: 'environment' | 'user') => {
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraError(copy.waitingJump);
        return;
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 60, min: 30 },
        },
        audio: false,
      });

      streamRef.current = mediaStream;
      const track = mediaStream.getVideoTracks()[0];
      const reportedFps = track?.getSettings?.().frameRate;
      if (reportedFps && reportedFps >= 15) {
        setMeasuredFps(Math.round(reportedFps));
      }

      if (videoRef.current) {
        const v = videoRef.current;
        v.defaultMuted = true;
        v.muted = true;
        v.playsInline = true;
        v.setAttribute('muted', '');
        v.setAttribute('playsinline', 'true');
        v.setAttribute('webkit-playsinline', 'true');
        v.srcObject = mediaStream;
        v.play().catch(() => {});
      }
    } catch (err: any) {
      setCameraError(copy.paused);
    }
  };

  useEffect(() => {
    resetTrackingState(true);
    startCamera(facingMode);
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
    };
  }, [facingMode]);

  const toggleFacingMode = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
  };

  // Desenha guia sutil do solo e pontos dos pés sobre a câmera (mapeamento exato para object-fit: cover)
  const drawOverlay = (
    video: HTMLVideoElement,
    groundY: number | null,
    leftFoot: { x: number; y: number } | null,
    rightFoot: { x: number; y: number } | null,
    inAir: boolean
  ) => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cW = Math.max(1, Math.round(rect.width));
    const cH = Math.max(1, Math.round(rect.height));
    if (canvas.width !== cW || canvas.height !== cH) {
      canvas.width = cW;
      canvas.height = cH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cW, cH);

    const vW = video.videoWidth || 1;
    const vH = video.videoHeight || 1;
    const videoAspect = vW / vH;
    const boxAspect = cW / cH;
    let drawW = cW;
    let drawH = cH;
    let offX = 0;
    let offY = 0;
    if (videoAspect > boxAspect) {
      drawH = cH;
      drawW = cH * videoAspect;
      offX = (cW - drawW) / 2;
    } else {
      drawW = cW;
      drawH = cW / videoAspect;
      offY = (cH - drawH) / 2;
    }
    const mapX = (nx: number) => offX + nx * drawW;
    const mapY = (ny: number) => offY + ny * drawH;

    if (groundY !== null) {
      const gy = mapY(groundY);
      ctx.save();
      ctx.strokeStyle = inAir ? 'rgba(220, 38, 38, 0.7)' : 'rgba(52, 211, 153, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(12, gy);
      ctx.lineTo(cW - 12, gy);
      ctx.stroke();
      ctx.restore();
    }

    const dotColor = inAir ? '#EF4444' : '#34D399';
    for (const pt of [leftFoot, rightFoot]) {
      if (!pt) continue;
      const px = mapX(pt.x);
      const py = mapY(pt.y);
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }
  };

  // Processamento biomecânico ao vivo via MediaPipe Pose (elimina 100% os saltos fantasmas)
  const processLiveFrame = () => {
    if (!isMonitoringRef.current) return;

    const video = videoRef.current;
    const landmarker = landmarkerRef.current;

    if (!landmarker) {
      setTrackingUi('loading');
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }

    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }

    const s = stateRef.current;
    // Evita rodar MediaPipe 2x no mesmo quadro decodificado da webcam
    if (video.currentTime === s.lastVideoTime) {
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }
    s.lastVideoTime = video.currentTime;

    const now = performance.now();
    const tsMs = Math.max(s.lastPoseTsMs + 1, Math.round(now));
    s.lastPoseTsMs = tsMs;

    let lm: any[] | null = null;
    try {
      const res = landmarker.detectForVideo(video, tsMs);
      lm = res?.landmarks?.[0] ?? null;
    } catch {
      lm = null;
    }

    // ── PORTÃO OBRIGATÓRIO DE CORPO INTEIRO (quadril + joelhos + tornozelos/pés visíveis) ──
    const lHip = lm?.[23];
    const rHip = lm?.[24];
    const lKnee = lm?.[25];
    const rKnee = lm?.[26];
    const lAnkle = lm?.[27];
    const rAnkle = lm?.[28];
    const lHeel = lm?.[29];
    const rHeel = lm?.[30];
    const lToe = lm?.[31];
    const rToe = lm?.[32];

    const vis = (p: any) => (p && typeof p.visibility === 'number' ? p.visibility : 0);
    const inFrame = (p: any) => Boolean(p && p.x >= 0.02 && p.x <= 0.98 && p.y >= 0.02 && p.y <= 0.99);

    const hipsOk = vis(lHip) >= 0.5 && vis(rHip) >= 0.5 && inFrame(lHip) && inFrame(rHip);
    const kneesOk = vis(lKnee) >= 0.45 && vis(rKnee) >= 0.45;
    const leftFootVis = Math.max(vis(lAnkle), vis(lHeel), vis(lToe));
    const rightFootVis = Math.max(vis(rAnkle), vis(rHeel), vis(rToe));
    const feetOk =
      leftFootVis >= 0.45 &&
      rightFootVis >= 0.45 &&
      inFrame(lAnkle) &&
      inFrame(rAnkle);

    const hipY = hipsOk ? (lHip.y + rHip.y) / 2 : 0;
    const ankleY = feetOk ? (lAnkle.y + rAnkle.y) / 2 : 0;
    const legExt = ankleY - hipY;
    const fullBodyVisible = hipsOk && kneesOk && feetOk && legExt >= 0.14;

    if (!fullBodyVisible) {
      // Sem corpo inteiro enquadrado (ex.: só rosto/tronco): trava o detector para NUNCA contar falso salto
      s.inAir = false;
      s.pendingTakeoffFrames = 0;
      s.stableFrames = 0;
      s.calibrated = false;
      s.groundFootY = null;
      s.groundHipY = null;
      s.standingLegExt = null;
      s.prevFootY = null;
      s.prevHipY = null;
      drawOverlay(video, null, null, null, false);
      setTrackingUi('no_body');
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }

    const leftFootY = Math.max(lAnkle.y, lHeel?.y ?? lAnkle.y, lToe?.y ?? lAnkle.y);
    const rightFootY = Math.max(rAnkle.y, rHeel?.y ?? rAnkle.y, rToe?.y ?? rAnkle.y);
    const lowestFootY = Math.max(leftFootY, rightFootY);
    const avgFootY = (leftFootY + rightFootY) / 2;
    const leftFootPt = { x: lAnkle.x, y: leftFootY };
    const rightFootPt = { x: rAnkle.x, y: rightFootY };

    // ── FASE 1: CALIBRAÇÃO DO SOLO (exige ~0.7s parado de pé após entrar no quadro) ──
    if (!s.calibrated) {
      const feetLevel = Math.abs(leftFootY - rightFootY) < 0.09 * legExt;
      const smallFootMove =
        s.prevFootY === null || Math.abs(avgFootY - s.prevFootY) < 0.022 * legExt;
      const smallHipMove =
        s.prevHipY === null || Math.abs(hipY - s.prevHipY) < 0.022 * legExt;

      if (feetLevel && smallFootMove && smallHipMove) {
        s.stableFrames++;
        s.groundFootY =
          s.groundFootY === null ? lowestFootY : s.groundFootY * 0.8 + lowestFootY * 0.2;
        s.groundHipY =
          s.groundHipY === null ? hipY : s.groundHipY * 0.8 + hipY * 0.2;
        s.standingLegExt =
          s.standingLegExt === null ? legExt : s.standingLegExt * 0.8 + legExt * 0.2;

        if (s.stableFrames >= 18) {
          s.calibrated = true;
          s.cooldownUntil = now + 250;
          setTrackingUi('armed');
        } else {
          setTrackingUi('calibrating');
        }
      } else {
        s.stableFrames = Math.max(0, s.stableFrames - 2);
        s.groundFootY = lowestFootY;
        s.groundHipY = hipY;
        s.standingLegExt = legExt;
        setTrackingUi('calibrating');
      }

      s.prevFootY = avgFootY;
      s.prevHipY = hipY;
      drawOverlay(video, s.groundFootY, leftFootPt, rightFootPt, false);
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }

    const baseFoot = s.groundFootY ?? lowestFootY;
    const baseHip = s.groundHipY ?? hipY;
    const baseLeg = Math.max(0.14, s.standingLegExt ?? legExt);

    const leftLift = baseFoot - leftFootY;
    const rightLift = baseFoot - rightFootY;
    const bothFeetLift = Math.min(leftLift, rightLift);
    const hipLift = baseHip - hipY;

    // ── FASE 2: MÁQUINA DE ESTADOS DO SALTO BIOMECÂNICO ──
    if (!s.inAir) {
      // Adapta levemente o nível do solo quando o atleta está parado de pé no chão
      const isStandingStill =
        Math.abs(lowestFootY - baseFoot) < 0.03 * baseLeg &&
        Math.abs(hipY - baseHip) < 0.04 * baseLeg &&
        legExt >= 0.85 * baseLeg;

      if (isStandingStill && now >= s.cooldownUntil) {
        s.groundFootY = baseFoot * 0.94 + lowestFootY * 0.06;
        s.groundHipY = baseHip * 0.94 + hipY * 0.06;
        s.standingLegExt = baseLeg * 0.94 + legExt * 0.06;
      }

      // Decolagem válida: AMBOS os pés saem do chão + quadril sobe + pernas estendidas + fora do cooldown
      const takeoffCandidate =
        now >= s.cooldownUntil &&
        bothFeetLift > 0.065 * baseLeg &&
        hipLift > 0.055 * baseLeg &&
        legExt >= 0.76 * baseLeg;

      if (takeoffCandidate) {
        if (s.pendingTakeoffFrames === 0) {
          s.pendingTakeoffTimestamp = now;
        }
        s.pendingTakeoffFrames++;

        // Exige 2 quadros consecutivos para imune a jitter de 1 quadro
        if (s.pendingTakeoffFrames >= 2) {
          s.inAir = true;
          s.takeoffTimestamp = s.pendingTakeoffTimestamp;
          s.peakFootLift = bothFeetLift;
          s.peakHipLift = hipLift;
          s.pendingTakeoffFrames = 0;
          setTrackingUi('air');
        }
      } else {
        s.pendingTakeoffFrames = 0;
        setTrackingUi('armed');
      }
    } else {
      // No ar: acompanha ápice e aguarda primeiro toque de pé no solo
      if (bothFeetLift > s.peakFootLift) s.peakFootLift = bothFeetLift;
      if (hipLift > s.peakHipLift) s.peakHipLift = hipLift;

      const flightDurationSec = (now - s.takeoffTimestamp) / 1000;
      const footTouchedFloor = baseFoot - lowestFootY <= 0.042 * baseLeg;
      const isLanding = footTouchedFloor && flightDurationSec >= 0.18;

      if (isLanding || flightDurationSec > 1.15) {
        s.inAir = false;
        s.cooldownUntil = now + 1000; // 1.0s de cooldown após pouso evita dupla contagem na absorção
        setTrackingUi('armed');

        const validFlight =
          isLanding &&
          flightDurationSec >= 0.24 &&
          flightDurationSec <= 1.05 &&
          s.peakFootLift >= 0.085 * baseLeg &&
          s.peakHipLift >= 0.075 * baseLeg;

        if (validFlight) {
          const jumpHeightCm = calculateJumpHeightCm(flightDurationSec);
          if (jumpHeightCm >= 7 && jumpHeightCm <= 120) {
            registerRep(jumpHeightCm, Math.round(flightDurationSec * 1000));
          }
        }
      }
    }

    s.prevFootY = avgFootY;
    s.prevHipY = hipY;
    drawOverlay(video, s.groundFootY, leftFootPt, rightFootPt, s.inAir);
    animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
  };

  const registerRep = (heightCm: number, flightMs: number, isManual: boolean = false) => {
    setReps((prev) => {
      const repNum = prev.length + 1;
      const nextListSoFar = [
        ...prev,
        {
          repNumber: repNum,
          heightCm,
          flightTimeMs: flightMs,
          lossPercent: 0,
          timestamp: Date.now(),
          isManual,
        },
      ];

      // Referência de pico real da série (maior salto válido registrado pela câmera até aqui)
      const cameraReps = nextListSoFar.filter((r) => !r.isManual);
      const refPool = cameraReps.length > 0 ? cameraReps : nextListSoFar;
      const benchmark = Math.max(...refPool.map((r) => r.heightCm));
      setBenchmarkHeight(benchmark);

      const rawLoss =
        !isManual && benchmark > 0
          ? Math.max(0, Math.round(((benchmark - heightCm) / benchmark) * 100 * 10) / 10)
          : 0;
      const loss = Math.abs(rawLoss) < 0.05 ? 0 : rawLoss;

      nextListSoFar[nextListSoFar.length - 1].lossPercent = loss;
      setCurrentLoss(loss);

      if (!isManual && loss >= cutoffRef.current && repNum > 1) {
        setIsFatigueExceeded(true);
        playSound('fatigue');
      } else {
        playSound('rep');
      }

      return nextListSoFar;
    });
  };

  const handleResetReps = () => {
    setReps([]);
    setBenchmarkHeight(null);
    setCurrentLoss(0);
    setIsFatigueExceeded(false);
    resetTrackingState(true);
  };

  const toggleMonitoring = () => {
    if (isMonitoring) {
      isMonitoringRef.current = false;
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
      resetTrackingState(true);
      setIsMonitoring(false);
      setTrackingUi('paused');
    } else {
      resetTrackingState(true);
      isMonitoringRef.current = true;
      setIsMonitoring(true);
      setTrackingUi(landmarkerRef.current ? 'no_body' : 'loading');
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
    }
  };

  const handleFinishSet = () => {
    isMonitoringRef.current = false;
    if (animationFrameIdRef.current) {
      cancelAnimationFrame(animationFrameIdRef.current);
    }
    const count = reps.length;
    const cameraReps = reps.filter((r) => !r.isManual);
    const hasManualReps = reps.some((r) => r.isManual);

    const avg =
      count > 0
        ? Math.round((reps.reduce((a, b) => a + b.heightCm, 0) / count) * 10) / 10
        : 0;
    const best =
      count > 0
        ? Math.round(Math.max(...reps.map((r) => r.heightCm)) * 10) / 10
        : 0;

    // Mediana das 2 melhores repetições de câmera (suaviza ruído de ±1 quadro em 30–60 fps)
    let representativeCameraJumpCm: number | null = null;
    if (cameraReps.length >= 2) {
      const sortedDesc = [...cameraReps].map((r) => r.heightCm).sort((a, b) => b - a);
      representativeCameraJumpCm = Math.round(((sortedDesc[0] + sortedDesc[1]) / 2) * 10) / 10;
    } else if (cameraReps.length === 1) {
      representativeCameraJumpCm = cameraReps[0].heightCm;
    }

    onSetCompleted(count, avg, currentLoss, best, reps, {
      hasManualReps,
      cameraFps: measuredFps,
      cameraRepsCount: cameraReps.length,
      representativeCameraJumpCm,
    });
  };

  const latestRep = reps.length > 0 ? reps[reps.length - 1] : null;
  const isPt = language === 'pt';

  return (
    <View style={styles.container}>
      {/* ── HEADER DA SÉRIE + INDICADOR DE SÉRIES ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.setHeaderTitle}>
            {fmt(copy.setOf, { current: currentSet, total: totalSets })}
          </Text>
          <Text style={styles.setHeaderSub}>
            {fmt(copy.prescribedLoad, { load: prescribedLoadKg })}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.facingToggleBtn}
          onPress={toggleFacingMode}
          activeOpacity={0.8}
        >
          <RefreshCw size={13} color="#D4D4D8" strokeWidth={2.2} />
          <Text style={styles.facingToggleText}>
            {facingMode === 'environment' ? copy.rearCamera : copy.frontCamera}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Mini trilha de progresso das séries */}
      <View style={styles.setProgressRow}>
        {Array.from({ length: totalSets }).map((_, idx) => {
          const setNum = idx + 1;
          return (
            <View
              key={setNum}
              style={[
                styles.setProgressBar,
                setNum < currentSet && styles.setProgressBarDone,
                setNum === currentSet && styles.setProgressBarActive,
              ]}
            />
          );
        })}
      </View>

      {/* ── CÂMERA AO VIVO COM GUIA DE CORPO INTEIRO ── */}
      <View style={styles.videoWrapper}>
        <video
          ref={videoRef as any}
          playsInline
          muted
          autoPlay
          style={{
            width: '100%',
            height: 248,
            objectFit: 'cover',
            borderRadius: 15,
            backgroundColor: '#050507',
            display: 'block',
          }}
        />

        {/* Overlay sutil do solo e pés detectados pelo MediaPipe Pose */}
        <canvas
          ref={overlayCanvasRef as any}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: 248,
            pointerEvents: 'none',
          }}
        />

        {/* Status Ao Vivo: Pausado / Carregando IA / Enquadre corpo inteiro / Calibrando / Pronto / No Ar */}
        <View style={styles.livePill}>
          {isMonitoring && trackingState === 'loading' ? (
            <ActivityIndicator size={10} color="#FBBF24" />
          ) : (
            <View
              style={[
                styles.liveDot,
                !isMonitoring && styles.liveDotPaused,
                isMonitoring &&
                  (trackingState === 'no_body' || trackingState === 'calibrating') &&
                  styles.liveDotWarn,
                isMonitoring && trackingState === 'armed' && styles.liveDotActive,
                isMonitoring && trackingState === 'air' && styles.liveDotAir,
              ]}
            />
          )}
          <Text style={styles.livePillText}>
            {!isMonitoring
              ? copy.paused
              : trackingState === 'loading'
              ? isPt
                ? 'CARREGANDO IA...'
                : 'LOADING AI...'
              : trackingState === 'no_body'
              ? isPt
                ? 'ENQUADRE CORPO INTEIRO'
                : 'FRAME FULL BODY'
              : trackingState === 'calibrating'
              ? isPt
                ? 'CALIBRANDO SOLO...'
                : 'LOCKING FLOOR...'
              : trackingState === 'air'
              ? copy.inAir
              : isPt
              ? 'PRONTO · SALTE'
              : 'READY · JUMP'}
          </Text>
        </View>

        {/* Carga OPL + FPS real da câmera no canto do vídeo */}
        <View style={styles.weightCornerBadge}>
          <Text style={styles.weightCornerText}>
            {`${prescribedLoadKg} kg · ${measuredFps} fps`}
          </Text>
        </View>

        {/* Orientação discreta no rodapé da câmera quando falta enquadrar pés + quadril */}
        {isMonitoring && (trackingState === 'no_body' || trackingState === 'calibrating') && (
          <View style={styles.cameraGuideOverlay} pointerEvents="none">
            <Text style={styles.cameraGuideText}>
              {trackingState === 'no_body'
                ? isPt
                  ? 'Afaste ~2 m até enquadrar pés e quadril inteiros'
                  : 'Step back ~2 m so feet & hips are fully visible'
                : isPt
                ? 'Fique parado 1 segundo para travar o solo'
                : 'Stand still 1 second to lock floor level'}
            </Text>
          </View>
        )}
      </View>

      {poseStatus === 'error' && (
        <View style={styles.fatigueBanner}>
          <AlertTriangle size={15} color="#FBBF24" style={{ marginTop: 1 }} />
          <Text style={[styles.fatigueBannerBody, { flex: 1 }]}>
            {isPt
              ? 'Não foi possível carregar a IA da câmera ao vivo. Verifique sua internet e recarregue.'
              : 'Could not load live camera AI. Check your connection and reload.'}
          </Text>
        </View>
      )}

      {/* ── TELEMETRIA DA REPETIÇÃO AO VIVO (ALINHAMENTO PERFEITO EM 3 COLUNAS) ── */}
      <View style={styles.telemetryCard}>
        <View style={styles.telemetryCol}>
          <Text style={styles.telemetryLabel} numberOfLines={1}>
            {isPt ? 'SALTO' : 'JUMP'}
          </Text>
          <View style={styles.telemetryValueRow}>
            <Text style={styles.telemetryValue}>
              {latestRep ? latestRep.heightCm.toFixed(1) : '--'}
            </Text>
            <Text style={styles.telemetryUnit}>cm</Text>
          </View>
          <Text style={styles.telemetrySub} numberOfLines={1}>
            {latestRep ? `${latestRep.flightTimeMs} ms` : isPt ? 'Aguardando' : 'Waiting'}
          </Text>
        </View>

        <View style={styles.telemetryDivider} />

        <View style={styles.telemetryCol}>
          <Text style={styles.telemetryLabel} numberOfLines={1}>
            {isPt ? 'QUEDA' : 'LOSS'}
          </Text>
          <View style={styles.telemetryValueRow}>
            <Text
              style={[
                styles.telemetryValue,
                isFatigueExceeded && { color: '#F87171' },
              ]}
            >
              {reps.length > 0 && currentLoss >= 0.05 ? `-${currentLoss.toFixed(1)}` : '0.0'}
            </Text>
            <Text
              style={[
                styles.telemetryUnit,
                isFatigueExceeded && { color: '#F87171' },
              ]}
            >
              %
            </Text>
          </View>
          <Text
            style={[
              styles.telemetrySub,
              isFatigueExceeded && { color: '#F87171', fontWeight: '700' },
            ]}
            numberOfLines={1}
          >
            {isFatigueExceeded
              ? `≥ ${velocityLossCutoffPct}%`
              : `Meta < ${velocityLossCutoffPct}%`}
          </Text>
        </View>

        <View style={styles.telemetryDivider} />

        <View style={styles.telemetryCol}>
          <Text style={styles.telemetryLabel} numberOfLines={1}>
            {isPt ? 'REPS' : 'REPS'}
          </Text>
          <View style={styles.telemetryValueRow}>
            <Text
              style={[
                styles.telemetryValue,
                reps.length > 0 && { color: '#FAFAFA' },
              ]}
            >
              {reps.length}
            </Text>
          </View>
          <Text style={styles.telemetrySub} numberOfLines={1}>
            {benchmarkHeight ? `${isPt ? 'Pico' : 'Peak'} ${benchmarkHeight}` : '--'}
          </Text>
        </View>
      </View>

      {/* Mini chips das repetições já executadas na série + limpar */}
      {reps.length > 0 && (
        <View style={styles.repChipsHeaderWrap}>
          <View style={styles.repChipsRow}>
            {reps.map((r) => {
              const overCut = !r.isManual && r.lossPercent >= velocityLossCutoffPct;
              return (
                <View
                  key={r.repNumber}
                  style={[styles.repChip, overCut && styles.repChipFatigue]}
                >
                  <Text style={styles.repChipIdx}>{`R${r.repNumber}`}</Text>
                  <Text style={[styles.repChipVal, overCut && { color: '#F87171' }]}>
                    {r.isManual ? 'Manual' : `${r.heightCm.toFixed(1)}`}
                  </Text>
                </View>
              );
            })}
          </View>
          <TouchableOpacity
            style={styles.resetRepsBtn}
            onPress={handleResetReps}
            activeOpacity={0.75}
          >
            <RotateCcw size={11} color="#8E8E93" />
            <Text style={styles.resetRepsText}>{isPt ? 'Zerar' : 'Reset'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── ALERTA DE FADIGA NEURAL ── */}
      {isFatigueExceeded && (
        <View style={styles.fatigueBanner}>
          <AlertTriangle size={16} color="#FBBF24" style={{ marginTop: 1 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.fatigueBannerTitle}>{copy.fatigueTitle}</Text>
            <Text style={styles.fatigueBannerBody}>{copy.fatigueBody}</Text>
          </View>
        </View>
      )}

      {/* ── BOTÕES DE CONTROLE AO VIVO ── */}
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={[
            styles.monitorActionBtn,
            isMonitoring && styles.monitorActionBtnLive,
          ]}
          onPress={toggleMonitoring}
          activeOpacity={0.88}
        >
          {isMonitoring ? (
            <>
              <Square size={14} color="#FCA5A5" fill="#FCA5A5" />
              <Text style={[styles.monitorActionBtnText, { color: '#FCA5A5' }]}>
                {copy.pauseCamera}
              </Text>
            </>
          ) : (
            <>
              <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
              <Text style={styles.monitorActionBtnText}>
                {copy.startLiveMonitoring}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {/* Botão de Concluir Série */}
        <TouchableOpacity
          style={[
            styles.finishSetBtn,
            reps.length > 0 && styles.finishSetBtnReady,
            isFatigueExceeded && styles.finishSetBtnAlert,
          ]}
          onPress={handleFinishSet}
          activeOpacity={0.86}
        >
          <Check
            size={15}
            color={isFatigueExceeded ? '#FFFFFF' : reps.length > 0 ? '#34D399' : '#A1A1AA'}
            strokeWidth={2.8}
          />
          <Text
            style={[
              styles.finishSetBtnText,
              reps.length === 0 && !isFatigueExceeded && { color: '#D4D4D8' },
            ]}
          >
            {isFatigueExceeded
              ? copy.finishFatigueSet
              : fmt(copy.finishSetCount, { count: reps.length })}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#111116',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  setHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: -0.3,
  },
  setHeaderSub: {
    fontSize: 12,
    color: '#8A8A95',
    fontWeight: '500',
  },
  facingToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#181820',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  facingToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#E4E4E7',
  },
  setProgressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  setProgressBar: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  setProgressBarDone: {
    backgroundColor: '#991B1B',
  },
  setProgressBarActive: {
    backgroundColor: '#DC2626',
  },
  videoWrapper: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: '#050507',
  },
  livePill: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(7, 7, 10, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#71717A',
  },
  liveDotPaused: {
    backgroundColor: '#71717A',
  },
  liveDotWarn: {
    backgroundColor: '#FBBF24',
  },
  liveDotActive: {
    backgroundColor: '#10B981',
  },
  liveDotAir: {
    backgroundColor: '#DC2626',
  },
  cameraGuideOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(7, 7, 10, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.28)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  cameraGuideText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FDE68A',
    textAlign: 'center',
  },
  repChipsHeaderWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  resetRepsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  resetRepsText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#8E8E93',
  },
  livePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: 0.7,
  },
  weightCornerBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(7, 7, 10, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  weightCornerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FAFAFA',
    fontVariant: ['tabular-nums'],
  },
  telemetryCard: {
    flexDirection: 'row',
    backgroundColor: '#0A0A0F',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    alignItems: 'center',
  },
  telemetryCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 3,
  },
  telemetryDivider: {
    width: 1,
    height: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.075)',
  },
  telemetryLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.1,
  },
  telemetryValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  telemetryValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  telemetryUnit: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8A8A95',
  },
  telemetrySub: {
    fontSize: 10.5,
    color: '#71717A',
    fontVariant: ['tabular-nums'],
  },
  repChipsRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  repChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0A0A0F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  repChipFatigue: {
    borderColor: 'rgba(220, 38, 38, 0.45)',
    backgroundColor: 'rgba(185, 28, 28, 0.1)',
  },
  repChipIdx: {
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
  },
  repChipVal: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E4E4E7',
    fontVariant: ['tabular-nums'],
  },
  fatigueBanner: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderLeftWidth: 3,
    borderLeftColor: '#F59E0B',
    borderRadius: 12,
    padding: 12,
    alignItems: 'flex-start',
  },
  fatigueBannerTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FBBF24',
  },
  fatigueBannerBody: {
    fontSize: 11.5,
    color: '#A1A1AA',
    lineHeight: 16,
  },
  actionsContainer: {
    gap: 10,
  },
  monitorActionBtn: {
    backgroundColor: '#B91C1C',
    borderRadius: 14,
    minHeight: 50,
    paddingVertical: 13,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  monitorActionBtnLive: {
    backgroundColor: 'rgba(185, 28, 28, 0.14)',
    borderColor: 'rgba(220, 38, 38, 0.55)',
  },
  monitorActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  finishSetBtn: {
    backgroundColor: '#16161D',
    borderRadius: 13,
    minHeight: 46,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  finishSetBtnReady: {
    borderColor: 'rgba(16, 185, 129, 0.38)',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  finishSetBtnAlert: {
    backgroundColor: '#059669',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  finishSetBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
});
