import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import {
  RefreshCw,
  Play,
  Square,
  AlertTriangle,
  Check,
} from 'lucide-react-native';
import { Colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { fmt, getCameraCopy } from '../services/i18n';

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

  // Histórico de repetições da série ao vivo
  const [reps, setReps] = useState<LiveRep[]>([]);
  const [benchmarkHeight, setBenchmarkHeight] = useState<number | null>(null);
  const [currentLoss, setCurrentLoss] = useState<number>(0);
  const [isFatigueExceeded, setIsFatigueExceeded] = useState<boolean>(false);
  const [liveJumpState, setLiveJumpState] = useState<'ground' | 'air'>('ground');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const cutoffRef = useRef<number>(velocityLossCutoffPct);
  cutoffRef.current = velocityLossCutoffPct;

  // Estado interno da máquina de estados do salto
  const stateRef = useRef<{
    inAir: boolean;
    takeoffTimestamp: number;
    baselineCentroidY: number;
    prevGray: Float32Array | null;
    stableFrames: number;
  }>({
    inAir: false,
    takeoffTimestamp: 0,
    baselineCentroidY: 0.65,
    prevGray: null,
    stableFrames: 0,
  });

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
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      setCameraError(copy.paused);
    }
  };

  useEffect(() => {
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

  // Processamento ao vivo de quadros
  const processLiveFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
      return;
    }

    const w = canvas.width;
    const h = canvas.height;
    ctx.drawImage(video, 0, 0, w, h);
    const frameData = ctx.getImageData(0, 0, w, h).data;
    const gray = new Float32Array(w * h);

    let motionSum = 0;
    let weightedY = 0;
    let activePixels = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const p = idx * 4;
        const g = 0.299 * frameData[p] + 0.587 * frameData[p + 1] + 0.114 * frameData[p + 2];
        gray[idx] = g;

        if (stateRef.current.prevGray) {
          const diff = Math.abs(g - stateRef.current.prevGray[idx]);
          if (diff > 25) {
            motionSum += diff;
            weightedY += y / h;
            activePixels++;
          }
        }
      }
    }

    const motion = motionSum / (w * h);
    const centroidY = activePixels > 10 ? weightedY / activePixels : 0.65;
    stateRef.current.prevGray = gray;

    const now = performance.now();

    // ── MÁQUINA DE ESTADOS DO SALTO EM TEMPO REAL ──
    if (!stateRef.current.inAir) {
      // Atleta no chão: calibra centroidY de repouso
      if (motion < 2.0) {
        stateRef.current.stableFrames++;
        if (stateRef.current.stableFrames > 15) {
          stateRef.current.baselineCentroidY =
            stateRef.current.baselineCentroidY * 0.9 + centroidY * 0.1;
        }
      }

      // Detecção de Decolagem: movimento brusco ascendente (centroidY sobe em relação à base)
      const isRising = centroidY < stateRef.current.baselineCentroidY - 0.08;
      if (motion > 4.5 && isRising) {
        stateRef.current.inAir = true;
        stateRef.current.takeoffTimestamp = now;
        setLiveJumpState('air');
      }
    } else {
      // Atleta no ar: monitora a aterrissagem
      const flightDurationSec = (now - stateRef.current.takeoffTimestamp) / 1000;

      // Pouso: centroidY volta perto da base ou movimento desacelera
      const returnedToFloor = centroidY >= stateRef.current.baselineCentroidY - 0.04;
      const isLanding = returnedToFloor && flightDurationSec >= 0.25;

      if (isLanding || flightDurationSec > 1.25) {
        stateRef.current.inAir = false;
        setLiveJumpState('ground');

        if (flightDurationSec >= 0.28 && flightDurationSec <= 1.05) {
          const jumpHeightCm = Math.max(
            10,
            Math.round(((9.81 * (flightDurationSec ** 2)) / 8) * 100 * 10) / 10
          );
          registerRep(jumpHeightCm, Math.round(flightDurationSec * 1000));
        }
      }
    }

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

      // Referência real (sem closure obsoleta!): maior salto entre Rep 1 e Rep 2 (apenas repetições de câmera quando existirem)
      const cameraReps = nextListSoFar.filter((r) => !r.isManual);
      const refPool = cameraReps.length > 0 ? cameraReps.slice(0, 2) : nextListSoFar.slice(0, 2);
      const benchmark = Math.max(...refPool.map((r) => r.heightCm));
      setBenchmarkHeight(benchmark);

      const loss =
        !isManual && benchmark > 0
          ? Math.max(0, Math.round(((benchmark - heightCm) / benchmark) * 100 * 10) / 10)
          : 0;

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

  const toggleMonitoring = () => {
    if (isMonitoring) {
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
      setIsMonitoring(false);
    } else {
      setIsMonitoring(true);
      stateRef.current.inAir = false;
      stateRef.current.prevGray = null;
      animationFrameIdRef.current = requestAnimationFrame(processLiveFrame);
    }
  };

  const handleFinishSet = () => {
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

      {/* ── CÂMERA AO VIVO COM TELEMETRIA SOBREPOSTA ── */}
      <View style={styles.videoWrapper}>
        <video
          ref={videoRef as any}
          playsInline
          muted
          style={{
            width: '100%',
            height: 242,
            objectFit: 'cover',
            borderRadius: 15,
            backgroundColor: '#050507',
          }}
        />

        {/* Canvas de processamento oculto */}
        <canvas
          ref={canvasRef as any}
          width={96}
          height={72}
          style={{ display: 'none' }}
        />

        {/* Status Ao Vivo: Pausado / Monitorando / No Ar */}
        <View style={styles.livePill}>
          <View
            style={[
              styles.liveDot,
              !isMonitoring && styles.liveDotPaused,
              isMonitoring && liveJumpState === 'ground' && styles.liveDotActive,
              isMonitoring && liveJumpState === 'air' && styles.liveDotAir,
            ]}
          />
          <Text style={styles.livePillText}>
            {isMonitoring
              ? liveJumpState === 'air'
                ? copy.inAir
                : copy.monitoring
              : copy.paused}
          </Text>
        </View>

        {/* Carga OPL + FPS real da câmera no canto do vídeo */}
        <View style={styles.weightCornerBadge}>
          <Text style={styles.weightCornerText}>
            {`${prescribedLoadKg} kg · ${measuredFps} fps`}
          </Text>
        </View>
      </View>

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
              {reps.length > 0 ? `-${currentLoss.toFixed(1)}` : '0.0'}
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

      {/* Mini chips das repetições já executadas na série */}
      {reps.length > 0 && (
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
  liveDotActive: {
    backgroundColor: '#10B981',
  },
  liveDotAir: {
    backgroundColor: '#DC2626',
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
