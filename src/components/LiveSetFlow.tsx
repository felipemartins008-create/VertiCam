import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LiveRep, LiveSetMeta } from './LiveWorkoutCamera';
import { useApp } from '../context/AppContext';
import { calculateJumpHeightCm, createLivePoseLandmarker } from '../utils/jumpVideoAnalyzer';
import {
  AIR_LIFT_THRESHOLD,
  LiveJump,
  LiveJumpEngine,
  LiveTrackingState,
  addLiveCalibrationSamples,
  loadLandingFactor,
  loadLiveCalibration,
  manualEventMs,
} from '../utils/liveJumpEngine';

/**
 * Série de saltos AO VIVO em tela cheia (sem enviar vídeo):
 *  1. Câmera ocupa a tela; um quadrado por salto previsto; cada salto captado toca um "check".
 *  2. Ao captar todos, o descanso começa e abre a conferência: alturas + ajuste de quadros
 *     (decolagem/pouso), que também calibra a câmera para os próximos saltos.
 *  3. Ao confirmar (ou quando o descanso acaba), devolve a série ao treino.
 */

interface LiveSetFlowProps {
  currentSet: number;
  totalSets: number;
  exerciseName: string;
  targetReps: number;
  prescribedLoadKg: number;
  restSec: number;
  restStartedAt: number | null;
  onRestStarted: (startedAtMs: number) => void;
  onSetCompleted: (
    repsCount: number,
    avgHeightCm: number,
    finalLossPercent: number,
    bestJumpCm?: number,
    repsList?: LiveRep[],
    meta?: LiveSetMeta
  ) => void;
  onUseVideoUpload: () => void;
  onExit: () => void;
}

type Lang = 'pt' | 'en' | 'it' | 'es';
const COPY: Record<Lang, Record<string, string>> = {
  pt: {
    setOf: 'Série {a} de {b}',
    start: 'Começar',
    startHint: 'Apoie o celular a uns 2 m, com o corpo inteiro na tela. Toque para começar e vá para a posição.',
    loading: 'Carregando a IA…',
    noBody: 'Enquadre o corpo inteiro, com os pés visíveis',
    calibrating: 'Fique parado um instante…',
    armed: 'Pode saltar · faltam {n}',
    air: 'No ar…',
    caught: 'Salto {n} captado',
    allCaught: '{n} saltos captados',
    allCaughtHint: 'O descanso já começou. Confira as alturas enquanto recupera.',
    seeJumps: 'Ver os saltos',
    uploadInstead: 'Enviar vídeo em vez disso',
    cameraError: 'Não foi possível abrir a câmera. Permita o acesso à câmera no navegador.',
    rest: 'Descanso · a série {n} abre sozinha',
    restLast: 'Descanso',
    skip: 'Pular',
    title: 'Série {a} · {n} saltos',
    best: 'melhor {v} cm',
    jump: 'Salto {n}',
    takeoff: 'Decolagem',
    landing: 'Pouso',
    takeoffLower: 'decolagem',
    landingLower: 'pouso',
    frame: 'quadro {k}',
    footAir: 'pé no ar',
    footGround: 'pé no chão',
    minus: '− 1 quadro',
    plus: '+ 1 quadro',
    calibNote: 'Marque o 1º quadro com os pés no ar (decolagem) e o 1º com o pé no chão (pouso). Seus ajustes calibram a câmera para os próximos saltos.',
    confirm: 'Confirmar alturas',
    invalid: 'confira',
    calibState: 'Calibragem: decolagem {a} ms · pouso {b} ms',
    fps: '{n} fps',
    exit: 'Sair',
    sound: 'Som',
    groundLast: "último no chão",
    airFirst: "1º no ar",
    airLast: "último no ar",
    groundFirst: "1º no chão",
    askTakeoff: "A decolagem foi entre estes dois quadros?",
    askLanding: "O pouso foi entre estes dois quadros?",
    scaleEval: "Escala ajustada pela sua avaliação",
    scaleDefault: "Escala padrão — faça a avaliação para ajustar ao seu pouso",
  },
  en: {
    setOf: 'Set {a} of {b}',
    start: 'Start',
    startHint: 'Place the phone about 2 m away with your whole body in view. Tap start and get into position.',
    loading: 'Loading AI…',
    noBody: 'Fit your whole body in the frame, feet visible',
    calibrating: 'Hold still for a moment…',
    armed: 'Jump now · {n} to go',
    air: 'In the air…',
    caught: 'Jump {n} captured',
    allCaught: '{n} jumps captured',
    allCaughtHint: 'Your rest has started. Check the heights while you recover.',
    seeJumps: 'See jumps',
    uploadInstead: 'Upload a video instead',
    cameraError: 'Could not open the camera. Allow camera access in your browser.',
    rest: 'Rest · set {n} opens automatically',
    restLast: 'Rest',
    skip: 'Skip',
    title: 'Set {a} · {n} jumps',
    best: 'best {v} cm',
    jump: 'Jump {n}',
    takeoff: 'Takeoff',
    landing: 'Landing',
    takeoffLower: 'takeoff',
    landingLower: 'landing',
    frame: 'frame {k}',
    footAir: 'feet in the air',
    footGround: 'foot on the ground',
    minus: '− 1 frame',
    plus: '+ 1 frame',
    calibNote: 'Mark the first frame with both feet in the air (takeoff) and the first with a foot on the ground (landing). Your adjustments calibrate the camera for the next jumps.',
    confirm: 'Confirm heights',
    invalid: 'check',
    calibState: 'Calibration: takeoff {a} ms · landing {b} ms',
    fps: '{n} fps',
    exit: 'Exit',
    sound: 'Sound',
    groundLast: "last on the ground",
    airFirst: "first in the air",
    airLast: "last in the air",
    groundFirst: "first on the ground",
    askTakeoff: "Did takeoff happen between these two frames?",
    askLanding: "Did landing happen between these two frames?",
    scaleEval: "Scale adjusted from your assessment",
    scaleDefault: "Default scale — do the assessment to fit your landing",
  },
  it: {
    setOf: 'Serie {a} di {b}',
    start: 'Inizia',
    startHint: 'Appoggia il telefono a circa 2 m, con tutto il corpo inquadrato. Tocca inizia e mettiti in posizione.',
    loading: 'Caricamento IA…',
    noBody: 'Inquadra tutto il corpo, con i piedi visibili',
    calibrating: 'Resta fermo un attimo…',
    armed: 'Salta · ne mancano {n}',
    air: 'In volo…',
    caught: 'Salto {n} rilevato',
    allCaught: '{n} salti rilevati',
    allCaughtHint: 'Il recupero è iniziato. Controlla le altezze mentre recuperi.',
    seeJumps: 'Vedi i salti',
    uploadInstead: 'Invia un video invece',
    cameraError: 'Impossibile aprire la fotocamera. Consenti l’accesso alla fotocamera nel browser.',
    rest: 'Recupero · la serie {n} si apre da sola',
    restLast: 'Recupero',
    skip: 'Salta',
    title: 'Serie {a} · {n} salti',
    best: 'migliore {v} cm',
    jump: 'Salto {n}',
    takeoff: 'Stacco',
    landing: 'Atterraggio',
    takeoffLower: 'stacco',
    landingLower: 'atterraggio',
    frame: 'fotogramma {k}',
    footAir: 'piedi in aria',
    footGround: 'piede a terra',
    minus: '− 1 fotogramma',
    plus: '+ 1 fotogramma',
    calibNote: 'Segna il primo fotogramma con i piedi in aria (stacco) e il primo con il piede a terra (atterraggio). Le tue correzioni calibrano la fotocamera per i prossimi salti.',
    confirm: 'Conferma altezze',
    invalid: 'controlla',
    calibState: 'Calibrazione: stacco {a} ms · atterraggio {b} ms',
    fps: '{n} fps',
    exit: 'Esci',
    sound: 'Audio',
    groundLast: "ultimo a terra",
    airFirst: "primo in aria",
    airLast: "ultimo in aria",
    groundFirst: "primo a terra",
    askTakeoff: "Lo stacco è avvenuto tra questi due fotogrammi?",
    askLanding: "L’atterraggio è avvenuto tra questi due fotogrammi?",
    scaleEval: "Scala adattata dalla tua valutazione",
    scaleDefault: "Scala standard — fai la valutazione per adattarla al tuo atterraggio",
  },
  es: {
    setOf: 'Serie {a} de {b}',
    start: 'Empezar',
    startHint: 'Apoya el móvil a unos 2 m, con el cuerpo entero en pantalla. Toca empezar y ponte en posición.',
    loading: 'Cargando la IA…',
    noBody: 'Encuadra el cuerpo entero, con los pies visibles',
    calibrating: 'Quédate quieto un instante…',
    armed: 'Puedes saltar · faltan {n}',
    air: 'En el aire…',
    caught: 'Salto {n} captado',
    allCaught: '{n} saltos captados',
    allCaughtHint: 'El descanso ya empezó. Revisa las alturas mientras recuperas.',
    seeJumps: 'Ver los saltos',
    uploadInstead: 'Enviar un vídeo en su lugar',
    cameraError: 'No se pudo abrir la cámara. Permite el acceso a la cámara en el navegador.',
    rest: 'Descanso · la serie {n} se abre sola',
    restLast: 'Descanso',
    skip: 'Saltar',
    title: 'Serie {a} · {n} saltos',
    best: 'mejor {v} cm',
    jump: 'Salto {n}',
    takeoff: 'Despegue',
    landing: 'Aterrizaje',
    takeoffLower: 'despegue',
    landingLower: 'aterrizaje',
    frame: 'cuadro {k}',
    footAir: 'pies en el aire',
    footGround: 'pie en el suelo',
    minus: '− 1 cuadro',
    plus: '+ 1 cuadro',
    calibNote: 'Marca el primer cuadro con los pies en el aire (despegue) y el primero con el pie en el suelo (aterrizaje). Tus ajustes calibran la cámara para los próximos saltos.',
    confirm: 'Confirmar alturas',
    invalid: 'revisar',
    calibState: 'Calibración: despegue {a} ms · aterrizaje {b} ms',
    fps: '{n} fps',
    exit: 'Salir',
    sound: 'Sonido',
    groundLast: "último en el suelo",
    airFirst: "1º en el aire",
    airLast: "último en el aire",
    groundFirst: "1º en el suelo",
    askTakeoff: "¿El despegue fue entre estos dos cuadros?",
    askLanding: "¿El aterrizaje fue entre estos dos cuadros?",
    scaleEval: "Escala ajustada por tu evaluación",
    scaleDefault: "Escala estándar — haz la evaluación para ajustarla a tu aterrizaje",
  },
};

function t(lang: string, key: string, vars: Record<string, string | number> = {}): string {
  const l = (['pt', 'en', 'it', 'es'].includes(lang) ? lang : 'en') as Lang;
  let s = COPY[l][key] ?? COPY.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

const fmtCm = (v: number, lang: string) => {
  const s = v.toFixed(1);
  return lang === 'en' ? s : s.replace('.', ',');
};

// Áudio compartilhado entre as séries: o iPhone só libera som depois de um toque,
// então o 1º "Começar" desbloqueia e as séries seguintes já abrem gravando sozinhas.
let sharedAudio: AudioContext | null = null;

const RED = '#E61E2A';
const GREEN = '#10B981';
const CYAN = '#38BDF8';
const MONO = "'JetBrains Mono', ui-monospace, monospace";

interface JumpEdit {
  takeoffIdx?: number;
  landingIdx?: number;
}

export const LiveSetFlow: React.FC<LiveSetFlowProps> = ({
  currentSet,
  totalSets,
  targetReps,
  prescribedLoadKg,
  restSec,
  restStartedAt,
  onRestStarted,
  onSetCompleted,
  onUseVideoUpload,
  onExit,
}) => {
  const { language } = useApp();
  const L = (key: string, vars?: Record<string, string | number>) => t(language, key, vars);
  const total = Math.max(1, Math.min(10, targetReps || 4));

  const [phase, setPhase] = useState<'camera' | 'review'>('camera');
  const [started, setStarted] = useState(false);
  const [tracking, setTracking] = useState<LiveTrackingState>('loading');
  const [jumps, setJumps] = useState<LiveJump[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [fps, setFps] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<any>(null);
  const engineRef = useRef<LiveJumpEngine | null>(null);
  const runningRef = useRef(false);
  const lastTsRef = useRef(0);
  const deltasRef = useRef<number[]>([]);
  const lastFrameTRef = useRef(0);
  const audioRef = useRef<AudioContext | null>(sharedAudio);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;
  const wakeLockRef = useRef<any>(null);
  const jumpsRef = useRef<LiveJump[]>([]);
  jumpsRef.current = jumps;

  // ── Som de "check" (Web Audio; desbloqueado no toque em Começar) ──
  const beep = (kind: 'check' | 'done') => {
    if (!soundOnRef.current) return;
    const ctx = audioRef.current;
    if (!ctx) return;
    try {
      const play = (freq: number, at: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + at);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
        gain.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + at + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + at);
        osc.stop(ctx.currentTime + at + dur + 0.02);
      };
      if (kind === 'check') {
        play(880, 0, 0.09);
        play(1320, 0.09, 0.14);
      } else {
        play(880, 0, 0.1);
        play(1175, 0.11, 0.1);
        play(1568, 0.22, 0.22);
      }
    } catch {}
  };

  // ── Desenho da linha do chão e dos pés sobre a câmera (object-fit: cover) ──
  const drawOverlay = (groundY: number | null, feet: { x: number; y: number }[], inAir: boolean) => {
    const canvas = overlayRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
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
    const scale = Math.max(cW / vW, cH / vH);
    const offX = (cW - vW * scale) / 2;
    const offY = (cH - vH * scale) / 2;
    const mx = (nx: number) => offX + nx * vW * scale;
    const my = (ny: number) => offY + ny * vH * scale;
    if (groundY !== null) {
      ctx.save();
      ctx.strokeStyle = inAir ? 'rgba(56,189,248,0.85)' : 'rgba(230,30,42,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.moveTo(20, my(groundY));
      ctx.lineTo(cW - 20, my(groundY));
      ctx.stroke();
      ctx.restore();
    }
    for (const f of feet) {
      ctx.beginPath();
      ctx.arc(mx(f.x), my(f.y), 6, 0, Math.PI * 2);
      ctx.fillStyle = inAir ? CYAN : GREEN;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }
  };

  const stopCamera = () => {
    runningRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    try {
      wakeLockRef.current?.release?.();
    } catch {}
    wakeLockRef.current = null;
  };

  // ── Processamento quadro a quadro (horário real do quadro via requestVideoFrameCallback) ──
  const onFrame = (now: number, meta?: any) => {
    if (!runningRef.current) return;
    const video = videoRef.current;
    const lm = landmarkerRef.current;
    const engine = engineRef.current;
    const schedule = () => {
      if (!runningRef.current || !video) return;
      const anyV = video as any;
      if (typeof anyV.requestVideoFrameCallback === 'function') anyV.requestVideoFrameCallback(onFrame);
      else requestAnimationFrame((ts) => onFrame(ts));
    };
    if (!video || !engine || video.readyState < 2 || !video.videoWidth) {
      schedule();
      return;
    }
    if (!lm) {
      setTracking('loading');
      schedule();
      return;
    }
    // Horário do quadro: captura da câmera > tempo de mídia > relógio de exibição
    let tFrame =
      meta && typeof meta.captureTime === 'number' && meta.captureTime > 0
        ? meta.captureTime
        : meta && typeof meta.mediaTime === 'number' && meta.mediaTime > 0
        ? meta.mediaTime * 1000
        : now;
    if (!(tFrame > lastFrameTRef.current)) tFrame = lastFrameTRef.current + 1;
    if (lastFrameTRef.current > 0) {
      const d = tFrame - lastFrameTRef.current;
      if (d > 2 && d < 200) {
        const arr = deltasRef.current;
        arr.push(d);
        if (arr.length > 40) arr.shift();
        if (arr.length >= 10 && arr.length % 10 === 0) {
          const sorted = [...arr].sort((a, b) => a - b);
          setFps(Math.round(1000 / sorted[Math.floor(sorted.length / 2)]));
        }
      }
    }
    lastFrameTRef.current = tFrame;

    let landmarks: any[] | null = null;
    try {
      const ts = Math.max(lastTsRef.current + 1, Math.round(tFrame));
      lastTsRef.current = ts;
      const res = lm.detectForVideo(video, ts);
      landmarks = res?.landmarks?.[0] ?? null;
    } catch {
      landmarks = null;
    }
    const out = engine.process(landmarks, tFrame, video);
    drawOverlay(out.groundY, out.feet, out.inAir);
    schedule();
  };

  const startCamera = async () => {
    setCameraError(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 60, min: 30 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.muted = true;
        v.playsInline = true;
        v.setAttribute('playsinline', 'true');
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
    } catch {
      setCameraError(true);
    }
  };

  // Abre a câmera e carrega a IA assim que a tela da série aparece
  useEffect(() => {
    if (phase !== 'camera') return;
    let cancelled = false;
    engineRef.current?.dispose();
    engineRef.current = new LiveJumpEngine({
      onState: (s) => {
        if (!cancelled) setTracking(s);
      },
      onJump: (j) => {
        if (cancelled) return;
        const prev = jumpsRef.current;
        if (prev.length >= total) return;
        const next = [...prev, j];
        jumpsRef.current = next;
        setJumps(next);
        if (next.length >= total) {
          beep('done');
          runningRef.current = false;
          onRestStarted(Date.now());
        } else {
          beep('check');
          setToast(L('caught', { n: next.length }));
          setTimeout(() => setToast(null), 1300);
        }
      },
    });
    startCamera();
    if (!landmarkerRef.current) {
      createLivePoseLandmarker()
        .then((lm) => {
          if (cancelled) {
            try {
              lm?.close?.();
            } catch {}
            return;
          }
          landmarkerRef.current = lm;
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    return () => {
      stopCamera();
      try {
        landmarkerRef.current?.close?.();
      } catch {}
      landmarkerRef.current = null;
      engineRef.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startedRef = useRef(false);
  const handleStart = async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AC && !sharedAudio) sharedAudio = new AC();
      audioRef.current = sharedAudio;
      await audioRef.current?.resume?.();
    } catch {}
    try {
      wakeLockRef.current = await (navigator as any).wakeLock?.request?.('screen');
    } catch {}
    setStarted(true);
    runningRef.current = true;
    const v = videoRef.current as any;
    if (v && typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(onFrame);
    else requestAnimationFrame((ts) => onFrame(ts));
  };

  // Séries seguintes: com o som já liberado, a câmera começa sozinha
  useEffect(() => {
    if (phase !== 'camera' || !sharedAudio || sharedAudio.state !== 'running') return;
    const id = setTimeout(() => {
      handleStart();
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const goReview = () => {
    stopCamera();
    setPhase('review');
  };

  // Captou todos os saltos: abre a conferência sozinha logo depois do som
  useEffect(() => {
    if (phase !== 'camera' || jumps.length < total) return;
    const id = setTimeout(goReview, 1400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, jumps.length, total]);

  // ─────────────────────────── CONFERÊNCIA ───────────────────────────
  const [calib, setCalib] = useState(() => loadLiveCalibration());
  const [edits, setEdits] = useState<Record<number, JumpEdit>>({});
  const [selJump, setSelJump] = useState(0);
  const [selEvent, setSelEvent] = useState<'takeoff' | 'landing'>('takeoff');
  const [nowTick, setNowTick] = useState(Date.now());
  const confirmedRef = useRef(false);
  const viewerRef = useRef<HTMLCanvasElement | null>(null);
  const viewerPrevRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (phase !== 'review') return;
    const id = setInterval(() => setNowTick(Date.now()), 500);
    return () => clearInterval(id);
  }, [phase]);

  const landing = useMemo(() => loadLandingFactor(), []);

  /** Tempos finais de um salto: ajuste do atleta (meio entre quadros) ou automático + calibragem. */
  const jumpTimes = (j: LiveJump) => {
    const e = edits[j.id] || {};
    const tk = e.takeoffIdx !== undefined ? manualEventMs(j.frames, e.takeoffIdx, 'takeoff') : j.rawTakeoffMs + calib.takeoffMs;
    const ld = e.landingIdx !== undefined ? manualEventMs(j.frames, e.landingIdx, 'landing') : j.rawLandingMs + calib.landingMs;
    return { tk, ld };
  };

  const stats = useMemo(() => {
    return jumps.map((j) => {
      const { tk, ld } = jumpTimes(j);
      const flight = (ld - tk) / 1000;
      const valid = flight >= 0.15 && flight <= 1.0;
      // Tempo de voo (decolagem e pouso marcáveis pelo atleta) convertido para a escala da avaliação
      // oficial pela relação de pouso do atleta
      const h = valid ? Math.round(calculateJumpHeightCm(flight) * landing.factor * 10) / 10 : 0;
      return { valid: valid && h > 0 && h <= 120, heightCm: h, flightMs: Math.round(flight * 1000) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumps, edits, calib]);

  const validHeights = stats.filter((s) => s.valid).map((s) => s.heightCm);
  const bestCm = validHeights.length ? Math.max(...validHeights) : 0;

  const restLeft = restStartedAt ? Math.max(0, restSec - Math.floor((nowTick - restStartedAt) / 1000)) : restSec;

  const confirm = () => {
    if (confirmedRef.current) return;
    confirmedRef.current = true;
    // Calibragem: diferença entre o quadro marcado pelo atleta e a detecção automática
    const tkS: number[] = [];
    const ldS: number[] = [];
    for (const j of jumps) {
      const e = edits[j.id];
      if (!e) continue;
      if (e.takeoffIdx !== undefined && e.takeoffIdx !== j.takeoffIdx)
        tkS.push(manualEventMs(j.frames, e.takeoffIdx, 'takeoff') - j.rawTakeoffMs);
      if (e.landingIdx !== undefined && e.landingIdx !== j.landingIdx)
        ldS.push(manualEventMs(j.frames, e.landingIdx, 'landing') - j.rawLandingMs);
    }
    if (tkS.length || ldS.length) setCalib(addLiveCalibrationSamples(calib, tkS, ldS));

    const reps: LiveRep[] = [];
    stats.forEach((s, i) => {
      if (!s.valid) return;
      reps.push({
        repNumber: reps.length + 1,
        heightCm: Math.round(s.heightCm * 10) / 10,
        flightTimeMs: s.flightMs,
        lossPercent: bestCm > 0 ? Math.max(0, Math.round(((bestCm - s.heightCm) / bestCm) * 1000) / 10) : 0,
        timestamp: Date.now() + i,
        isManual: false,
      });
    });
    const count = reps.length;
    const avg = count ? Math.round((reps.reduce((a, r) => a + r.heightCm, 0) / count) * 10) / 10 : 0;
    const best = count ? Math.max(...reps.map((r) => r.heightCm)) : 0;
    const lastLoss = count ? reps[count - 1].lossPercent : 0;
    const sorted = reps.map((r) => r.heightCm).sort((a, b) => b - a);
    const representative =
      sorted.length >= 2 ? Math.round(((sorted[0] + sorted[1]) / 2) * 10) / 10 : sorted.length === 1 ? sorted[0] : null;
    onSetCompleted(count, avg, lastLoss, best, reps, {
      hasManualReps: false,
      cameraFps: fps || 60,
      cameraRepsCount: count,
      representativeCameraJumpCm: representative,
    });
  };

  // Descanso acabou sem confirmar: segue com as alturas como estão
  useEffect(() => {
    if (phase === 'review' && restStartedAt && restLeft <= 0) confirm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, restLeft, restStartedAt]);

  const curJump = jumps[selJump];
  const curIdx = curJump
    ? selEvent === 'takeoff'
      ? edits[curJump.id]?.takeoffIdx ?? curJump.takeoffIdx
      : edits[curJump.id]?.landingIdx ?? curJump.landingIdx
    : 0;

  // Desenha o quadro escolhido
  useEffect(() => {
    if (phase !== 'review' || !curJump) return;
    const paint = (c: HTMLCanvasElement | null, f?: { canvas: HTMLCanvasElement }) => {
      if (!c || !f) return;
      c.width = f.canvas.width;
      c.height = f.canvas.height;
      try {
        c.getContext('2d')?.drawImage(f.canvas, 0, 0);
      } catch {}
    };
    paint(viewerPrevRef.current, curJump.frames[curIdx - 1]);
    paint(viewerRef.current, curJump.frames[curIdx]);
  }, [phase, curJump, curIdx]);

  const nudge = (d: number) => {
    if (!curJump) return;
    const maxIdx = curJump.frames.length - 1;
    const key = selEvent === 'takeoff' ? 'takeoffIdx' : 'landingIdx';
    const next = Math.max(1, Math.min(maxIdx, curIdx + d));
    setEdits((prev) => ({ ...prev, [curJump.id]: { ...prev[curJump.id], [key]: next } }));
  };

  // Libera as imagens ao sair
  useEffect(() => {
    return () => {
      for (const j of jumpsRef.current) for (const f of j.frames) {
        f.canvas.width = 0;
        f.canvas.height = 0;
      }
    };
  }, []);

  const fixed: React.CSSProperties = {
    position: 'fixed',
    inset: 0,
    zIndex: 9999,
    background: '#0A0A0B',
    color: '#FFFFFF',
    fontFamily: 'Inter, -apple-system, sans-serif',
    WebkitUserSelect: 'none',
    userSelect: 'none',
  };
  const pill: React.CSSProperties = {
    background: 'rgba(10,10,11,0.62)',
    borderRadius: 999,
    backdropFilter: 'blur(6px)',
    WebkitBackdropFilter: 'blur(6px)',
  };
  const btnReset: React.CSSProperties = { border: 'none', cursor: 'pointer', fontFamily: 'inherit', color: '#FFFFFF' };

  // ─────────────────────────── RENDER: CÂMERA ───────────────────────────
  if (phase === 'camera') {
    const captured = jumps.length;
    const finished = captured >= total;
    const statusText =
      tracking === 'loading'
        ? L('loading')
        : tracking === 'no_body'
        ? L('noBody')
        : tracking === 'calibrating'
        ? L('calibrating')
        : tracking === 'air'
        ? L('air')
        : L('armed', { n: total - captured });
    const statusColor = tracking === 'armed' ? GREEN : tracking === 'air' ? CYAN : '#F59E0B';
    return (
      <div style={{ ...fixed, background: '#000' }}>
        <video
          ref={videoRef as any}
          playsInline
          muted
          autoPlay
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <canvas
          ref={overlayRef as any}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        />

        {/* Topo: sair · série · som */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            padding: 'calc(env(safe-area-inset-top, 0px) + 14px) 14px 0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <button
            aria-label={L('exit')}
            onClick={() => {
              stopCamera();
              onExit();
            }}
            style={{ ...btnReset, ...pill, width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <div style={{ ...pill, padding: '10px 14px', fontSize: 14, fontWeight: 700, display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>
              {L('setOf', { a: currentSet, b: totalSets })} · {prescribedLoadKg} kg
            </span>
            {fps ? (
              <span style={{ fontFamily: MONO, fontSize: 12, color: fps >= 50 ? GREEN : '#F59E0B' }}>{L('fps', { n: fps })}</span>
            ) : null}
          </div>
          <button
            aria-label={L('sound')}
            onClick={() => setSoundOn((s) => !s)}
            style={{ ...btnReset, ...pill, width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: soundOn ? 1 : 0.55 }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H3v6h3l5 4V5z" />
              {soundOn ? <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /> : <path d="M16 9l6 6M22 9l-6 6" />}
            </svg>
          </button>
        </div>

        {/* Um quadrado por salto */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(env(safe-area-inset-top, 0px) + 76px)',
            display: 'flex',
            justifyContent: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '0 16px',
          }}
        >
          {Array.from({ length: total }).map((_, i) => {
            const done = i < captured;
            return (
              <div
                key={i}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: done ? GREEN : 'rgba(10,10,11,0.45)',
                  border: `2px solid ${done ? GREEN : 'rgba(255,255,255,0.6)'}`,
                  transition: 'background 160ms, transform 160ms',
                  transform: done && i === captured - 1 ? 'scale(1.06)' : 'scale(1)',
                }}
              >
                {done ? (
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                ) : (
                  <span style={{ fontFamily: MONO, fontSize: 18, fontWeight: 800, color: 'rgba(255,255,255,0.75)' }}>{i + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        {toast && !finished ? (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: 'calc(env(safe-area-inset-top, 0px) + 146px)',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 999,
              background: 'rgba(16,185,129,0.92)',
              fontSize: 14,
              fontWeight: 800,
              whiteSpace: 'nowrap',
            }}
          >
            {toast}
          </div>
        ) : null}

        {/* Rodapé */}
        <div
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 22px)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {cameraError ? (
            <div style={{ ...pill, borderRadius: 18, padding: 16, fontSize: 15, lineHeight: 1.4 }}>{L('cameraError')}</div>
          ) : !started ? (
            <div style={{ ...pill, borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, background: 'rgba(10,10,11,0.8)' }}>
              <span style={{ fontSize: 14, lineHeight: 1.45, color: '#D4D4D8' }}>{L('startHint')}</span>
              <button
                onClick={handleStart}
                style={{ ...btnReset, height: 56, borderRadius: 16, background: RED, fontSize: 17, fontWeight: 800 }}
              >
                {L('start')}
              </button>
            </div>
          ) : finished ? (
            <div style={{ ...pill, borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 10, background: 'rgba(10,10,11,0.86)' }}>
              <span style={{ fontSize: 17, fontWeight: 800 }}>{L('allCaught', { n: total })}</span>
              <span style={{ fontSize: 14, color: '#A1A1AA', lineHeight: 1.4 }}>{L('allCaughtHint')}</span>
              <button onClick={goReview} style={{ ...btnReset, height: 54, borderRadius: 14, background: RED, fontSize: 16, fontWeight: 800 }}>
                {L('seeJumps')}
              </button>
            </div>
          ) : (
            <div style={{ ...pill, borderRadius: 18, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: statusColor, flex: 'none' }} />
              <span style={{ fontSize: 15, fontWeight: 600 }}>{statusText}</span>
            </div>
          )}
          {!finished ? (
            <button
              onClick={() => {
                stopCamera();
                onUseVideoUpload();
              }}
              style={{ ...btnReset, background: 'transparent', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.75)', textDecoration: 'underline', padding: 6 }}
            >
              {L('uploadInstead')}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  // ─────────────────────────── RENDER: CONFERÊNCIA ───────────────────────────
  const restPct = restSec > 0 ? restLeft / restSec : 0;
  const ringLen = 100.5;
  const mm = Math.floor(restLeft / 60);
  const ss = restLeft % 60;
  const curFrame = curJump ? curJump.frames[curIdx] : null;
  const inAirNow = curFrame ? curFrame.lift > AIR_LIFT_THRESHOLD : false;
  const autoIdx = curJump ? (selEvent === 'takeoff' ? curJump.takeoffIdx : curJump.landingIdx) : 0;
  const deltaFrames = curIdx - autoIdx;
  const signed = (v: number) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`);

  return (
    <div style={{ ...fixed, overflowY: 'auto' }}>
      <div
        style={{
          maxWidth: 480,
          margin: '0 auto',
          minHeight: '100%',
          boxSizing: 'border-box',
          padding: 'calc(env(safe-area-inset-top, 0px) + 14px) 16px calc(env(safe-area-inset-bottom, 0px) + 20px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {/* Descanso correndo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 16, background: '#18181B', border: '1px solid rgba(56,189,248,0.35)' }}>
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" fill="none" stroke="#222227" strokeWidth="5" />
            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke={CYAN}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringLen}
              strokeDashoffset={ringLen * (1 - restPct)}
              transform="rotate(-90 20 20)"
            />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
            <span style={{ fontSize: 12, color: '#A1A1AA' }}>
              {currentSet < totalSets ? L('rest', { n: currentSet + 1 }) : L('restLast')}
            </span>
            <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 800, color: CYAN }}>
              {mm}:{ss < 10 ? '0' : ''}
              {ss}
            </span>
          </div>
          <button onClick={confirm} style={{ ...btnReset, height: 44, padding: '0 14px', borderRadius: 12, background: '#222227', fontSize: 13, fontWeight: 700 }}>
            {L('skip')}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 24, fontWeight: 700 }}>
            {L('title', { a: currentSet, n: jumps.length })}
          </span>
          {bestCm > 0 ? <span style={{ fontSize: 13, color: '#A1A1AA' }}>{L('best', { v: fmtCm(bestCm, language) })}</span> : null}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(5, Math.max(1, jumps.length))}, minmax(0, 1fr))`, gap: 8 }}>
          {jumps.map((j, i) => {
            const on = i === selJump;
            const s = stats[i];
            return (
              <button
                key={j.id}
                onClick={() => setSelJump(i)}
                style={{
                  ...btnReset,
                  height: 82,
                  borderRadius: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  background: on ? 'rgba(230,30,42,0.16)' : '#18181B',
                  border: `2px solid ${on ? RED : 'rgba(255,255,255,0.08)'}`,
                }}
              >
                <span style={{ fontSize: 11, color: '#A1A1AA' }}>{L('jump', { n: i + 1 })}</span>
                <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 800, color: s?.valid ? '#FFFFFF' : '#F59E0B' }}>
                  {s?.valid ? fmtCm(s.heightCm, language) : '--'}
                </span>
                <span style={{ fontSize: 11, color: '#A1A1AA' }}>{s?.valid ? 'cm' : L('invalid')}</span>
              </button>
            );
          })}
        </div>

        {/* Par de quadros em volta do evento: o atleta só confirma se o instante está entre os dois */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 700 }}>{selEvent === 'takeoff' ? L('askTakeoff') : L('askLanding')}</span>
            <span style={{ fontFamily: MONO, fontSize: 12, color: '#A1A1AA', whiteSpace: 'nowrap' }}>
              {L('jump', { n: selJump + 1 })} · {deltaFrames === 0 ? 'auto' : signed(deltaFrames)}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {[0, 1].map((side) => {
              const isPrev = side === 0;
              const label =
                selEvent === 'takeoff'
                  ? isPrev
                    ? L('groundLast')
                    : L('airFirst')
                  : isPrev
                  ? L('airLast')
                  : L('groundFirst');
              const color = (selEvent === 'takeoff') === isPrev ? GREEN : CYAN;
              return (
                <div key={side} style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', background: '#111114', aspectRatio: '5 / 4', border: `2px solid ${color}` }}>
                  <canvas ref={(isPrev ? viewerPrevRef : viewerRef) as any} style={{ width: '100%', height: '100%', display: 'block' }} />
                  <div style={{ position: 'absolute', left: 6, bottom: 6, padding: '4px 8px', borderRadius: 999, background: 'rgba(10,10,11,0.8)', fontSize: 11, fontWeight: 700, color }}>
                    {label}
                  </div>
                </div>
              );
            })}
          </div>
          <span style={{ fontSize: 12, color: inAirNow ? CYAN : '#A1A1AA' }}>
            {inAirNow ? L('footAir') : L('footGround')} · {landing.fromEvaluation ? L('scaleEval') : L('scaleDefault')}
          </span>
        </div>

        <div role="tablist" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 4, padding: 4, background: '#18181B', borderRadius: 12 }}>
          {(['takeoff', 'landing'] as const).map((ev) => (
            <button
              key={ev}
              role="tab"
              aria-selected={selEvent === ev}
              onClick={() => setSelEvent(ev)}
              style={{ ...btnReset, height: 42, borderRadius: 9, fontWeight: 700, fontSize: 14, background: selEvent === ev ? '#222227' : 'transparent', color: selEvent === ev ? '#FFFFFF' : '#A1A1AA' }}
            >
              {ev === 'takeoff' ? L('takeoff') : L('landing')}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => nudge(-1)} style={{ ...btnReset, flex: 1, height: 52, borderRadius: 14, background: '#18181B', border: '1px solid rgba(255,255,255,0.08)', fontWeight: 700, fontSize: 15 }}>
            {L('minus')}
          </button>
          <button onClick={() => nudge(1)} style={{ ...btnReset, flex: 1, height: 52, borderRadius: 14, background: '#18181B', border: '1px solid rgba(255,255,255,0.08)', fontWeight: 700, fontSize: 15 }}>
            {L('plus')}
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: '#A1A1AA' }}>{L('calibNote')}</p>
        {calib.takeoffN + calib.landingN > 0 ? (
          <p style={{ margin: 0, fontFamily: MONO, fontSize: 11, color: '#71717A' }}>
            {L('calibState', { a: signed(calib.takeoffMs), b: signed(calib.landingMs) })}
          </p>
        ) : null}

        <button
          onClick={confirm}
          style={{ ...btnReset, marginTop: 'auto', height: 56, borderRadius: 16, background: RED, fontSize: 16, fontWeight: 800 }}
        >
          {L('confirm')}
        </button>
      </div>
    </div>
  );
};
