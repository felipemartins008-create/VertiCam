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
    lowLightTitle: "Pouca luz — vá para um lugar mais iluminado",
    lowLightBody: "A câmera caiu para {n} fps e a altura perde precisão. Com mais luz ela volta a 60.",
    camera: 'câmera',
    analysis: 'análise',
    stepHeader: "SALTO {n} DE {total} · {ev}",
    instrTakeoff: "Toque no 1º quadro com os dois pés fora do chão",
    instrLanding: "Toque no 1º quadro em que um pé toca o chão",
    aiPick: "sugestão da IA",
    yourPick: "sua escolha",
    groundLine: "LINHA DO CHÃO",
    heightNow: "Altura deste salto",
    ctaTakeoff: "Decolagem certa · ir para o pouso",
    ctaLandingNext: "Pouso certo · próximo salto",
    ctaLandingEnd: "Pouso certo · ver resumo",
    back: "Voltar",
    skipReview: "Confiar na marcação automática",
    summaryTitle: "Série {a} conferida",
    summaryHint: "Seus ajustes calibram a câmera: nas próximas séries a marcação automática já chega mais perto do certo. Toque num salto para rever.",
    badgeAdjusted: "ajustado",
    badgeChecked: "conferido",
    badgeAuto: "automático",
    reviewAgain: "Rever os saltos",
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
    lowLightTitle: "Low light — move somewhere brighter",
    lowLightBody: "The camera dropped to {n} fps and heights lose accuracy. With more light it returns to 60.",
    camera: 'camera',
    analysis: 'analysis',
    stepHeader: "JUMP {n} OF {total} · {ev}",
    instrTakeoff: "Tap the first frame with both feet off the ground",
    instrLanding: "Tap the first frame where a foot touches the ground",
    aiPick: "AI suggestion",
    yourPick: "your pick",
    groundLine: "GROUND LINE",
    heightNow: "This jump",
    ctaTakeoff: "Takeoff is right · go to landing",
    ctaLandingNext: "Landing is right · next jump",
    ctaLandingEnd: "Landing is right · see summary",
    back: "Back",
    skipReview: "Trust the automatic marking",
    summaryTitle: "Set {a} checked",
    summaryHint: "Your adjustments calibrate the camera: in the next sets the automatic marking lands closer. Tap a jump to review it.",
    badgeAdjusted: "adjusted",
    badgeChecked: "checked",
    badgeAuto: "automatic",
    reviewAgain: "Review jumps",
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
    lowLightTitle: "Poca luce — spostati in un posto più illuminato",
    lowLightBody: "La fotocamera è scesa a {n} fps e l’altezza perde precisione. Con più luce torna a 60.",
    camera: 'camera',
    analysis: 'analisi',
    stepHeader: "SALTO {n} DI {total} · {ev}",
    instrTakeoff: "Tocca il primo fotogramma con entrambi i piedi staccati da terra",
    instrLanding: "Tocca il primo fotogramma in cui un piede tocca terra",
    aiPick: "proposta IA",
    yourPick: "tua scelta",
    groundLine: "LINEA DEL SUOLO",
    heightNow: "Altezza di questo salto",
    ctaTakeoff: "Stacco giusto · vai all’atterraggio",
    ctaLandingNext: "Atterraggio giusto · salto successivo",
    ctaLandingEnd: "Atterraggio giusto · vedi riepilogo",
    back: "Indietro",
    skipReview: "Fidati della marcatura automatica",
    summaryTitle: "Serie {a} controllata",
    summaryHint: "Le tue correzioni calibrano la fotocamera: nelle prossime serie la marcatura automatica sarà più precisa. Tocca un salto per rivederlo.",
    badgeAdjusted: "corretto",
    badgeChecked: "controllato",
    badgeAuto: "automatico",
    reviewAgain: "Rivedi i salti",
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
    lowLightTitle: "Poca luz — ve a un lugar más iluminado",
    lowLightBody: "La cámara bajó a {n} fps y la altura pierde precisión. Con más luz vuelve a 60.",
    camera: 'cámara',
    analysis: 'análisis',
    stepHeader: "SALTO {n} DE {total} · {ev}",
    instrTakeoff: "Toca el 1.er cuadro con los dos pies fuera del suelo",
    instrLanding: "Toca el 1.er cuadro en que un pie toca el suelo",
    aiPick: "sugerencia de la IA",
    yourPick: "tu elección",
    groundLine: "LÍNEA DEL SUELO",
    heightNow: "Altura de este salto",
    ctaTakeoff: "Despegue correcto · ir al aterrizaje",
    ctaLandingNext: "Aterrizaje correcto · siguiente salto",
    ctaLandingEnd: "Aterrizaje correcto · ver resumen",
    back: "Volver",
    skipReview: "Confiar en la marca automática",
    summaryTitle: "Serie {a} revisada",
    summaryHint: "Tus ajustes calibran la cámara: en las próximas series la marca automática se acerca más. Toca un salto para revisarlo.",
    badgeAdjusted: "ajustado",
    badgeChecked: "revisado",
    badgeAuto: "automático",
    reviewAgain: "Revisar los saltos",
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

// IA de pose carregada UMA vez e reaproveitada em todas as séries (carregar leva alguns segundos)
let sharedLandmarker: Promise<any> | null = null;
function getSharedLandmarker(): Promise<any> {
  if (!sharedLandmarker) {
    sharedLandmarker = createLivePoseLandmarker();
    sharedLandmarker.catch(() => {
      sharedLandmarker = null;
    });
  }
  return sharedLandmarker;
}
/** Começa a carregar a IA antes da série (chamado quando o treino abre). */
export function preloadLiveLandmarker() {
  getSharedLandmarker().catch(() => {});
}

/** Som no iPhone mesmo com a chave do silencioso ligada (Safari 16.4+: sessão de áudio de "reprodução"). */
function unlockAudio(): AudioContext | null {
  try {
    const nav = navigator as any;
    if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
  } catch {}
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (AC && !sharedAudio) sharedAudio = new AC();
    sharedAudio?.resume?.();
    // Toca um silêncio curtíssimo dentro do toque: no iOS isso libera o áudio de vez
    if (sharedAudio) {
      const b = sharedAudio.createBuffer(1, 1, 22050);
      const src = sharedAudio.createBufferSource();
      src.buffer = b;
      src.connect(sharedAudio.destination);
      src.start(0);
    }
  } catch {}
  return sharedAudio;
}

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
  // Quadros que a CÂMERA entrega (≠ quadros que a IA consegue analisar)
  const [camFps, setCamFps] = useState<number | null>(null);
  const presentedRef = useRef<{ n: number; t: number } | null>(null);
  const [lowLight, setLowLight] = useState(false);
  const lowReadingsRef = useRef(0);
  const poseCanvasRef = useRef<HTMLCanvasElement | null>(null);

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
  const beep = (kind: 'check' | 'done' | 'start' | 'ready') => {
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
      } else if (kind === 'start') {
        play(660, 0, 0.12);
      } else if (kind === 'ready') {
        play(660, 0, 0.1);
        play(660, 0.16, 0.1);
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
      // A IA recebe uma imagem pequena (~320 px): no iPhone, mandar o quadro em 720p é o que mais pesa.
      // Os pontos saem normalizados (0–1), então o resultado é o mesmo; o recorte dos pés usa o vídeo cheio.
      let src: HTMLVideoElement | HTMLCanvasElement = video;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const scale = Math.min(1, 320 / Math.max(vw, vh));
      if (scale < 1) {
        let c = poseCanvasRef.current;
        if (!c) {
          c = document.createElement('canvas');
          poseCanvasRef.current = c;
        }
        const w = Math.round(vw * scale);
        const h = Math.round(vh * scale);
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        const cctx = c.getContext('2d');
        if (cctx) {
          cctx.drawImage(video, 0, 0, w, h);
          src = c;
        }
      }
      const res = lm.detectForVideo(src, ts);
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
      // 960×540: o iPhone libera 60 fps com mais facilidade que em 720p, e os pés ainda saem nítidos.
      // 60 fps FIXOS: com min = 60 o iPhone não baixa para 30 fps quando falta luz (a imagem fica um pouco
      // mais escura, o que não atrapalha a IA). Se o aparelho recusar, volta ao modo flexível.
      const base = { facingMode: 'environment', width: { ideal: 960 }, height: { ideal: 540 } };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...base, frameRate: { min: 60, ideal: 60 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...base, frameRate: { ideal: 60, min: 30 } },
          audio: false,
        });
      }
      // Reforça o travamento na própria trilha de vídeo (alguns navegadores só respeitam assim)
      try {
        await stream.getVideoTracks()[0]?.applyConstraints?.({ frameRate: { min: 60, ideal: 60 } });
      } catch {}
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.muted = true;
        v.playsInline = true;
        v.setAttribute('playsinline', 'true');
        v.srcObject = stream;
        await v.play().catch(() => {});
        // Mede o ritmo REAL da câmera desde que ela abre (antes mesmo de Começar), contando os quadros
        // apresentados — assim o aviso de pouca luz aparece enquanto a pessoa escolhe o lugar
        const anyV = v as any;
        if (typeof anyV.requestVideoFrameCallback === 'function') {
          presentedRef.current = null;
          const count = (now: number, meta: any) => {
            if (streamRef.current !== stream) return;
            if (meta && typeof meta.presentedFrames === 'number') {
              const pr = presentedRef.current;
              if (!pr) presentedRef.current = { n: meta.presentedFrames, t: now };
              else if (now - pr.t >= 1000) {
                const f = Math.round(((meta.presentedFrames - pr.n) * 1000) / (now - pr.t));
                presentedRef.current = { n: meta.presentedFrames, t: now };
                setCamFps(f);
                // Pouca luz: 2 leituras seguidas abaixo de 55 fps liga o aviso; acima de 57 desliga
                if (f < 55) {
                  lowReadingsRef.current++;
                  if (lowReadingsRef.current >= 2) setLowLight(true);
                } else if (f >= 57) {
                  lowReadingsRef.current = 0;
                  setLowLight(false);
                }
              }
            }
            anyV.requestVideoFrameCallback(count);
          };
          anyV.requestVideoFrameCallback(count);
        }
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
        if (cancelled) return;
        setTracking(s);
        // Corpo enquadrado e chão marcado: avisa com som que já pode saltar (uma vez por série)
        if (s === 'armed' && !readyPlayedRef.current && runningRef.current) {
          readyPlayedRef.current = true;
          beep('ready');
        }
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
    getSharedLandmarker()
      .then((lm) => {
        if (!cancelled) landmarkerRef.current = lm;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current = null;
      engineRef.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startedRef = useRef(false);
  const readyPlayedRef = useRef(false);
  // Resposta IMEDIATA ao toque: som + câmera vigiando na hora; o resto (tela acesa) em segundo plano
  const handleStart = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    audioRef.current = unlockAudio();
    beep('start');
    setStarted(true);
    runningRef.current = true;
    const v = videoRef.current as any;
    if (v && typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(onFrame);
    else requestAnimationFrame((ts) => onFrame(ts));
    try {
      (navigator as any).wakeLock
        ?.request?.('screen')
        .then((lock: any) => {
          wakeLockRef.current = lock;
        })
        .catch(() => {});
    } catch {}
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
  // Conferência guiada: um passo por evento (salto 1 decolagem, salto 1 pouso, salto 2 …) e depois o resumo
  const [step, setStep] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());
  const confirmedRef = useRef(false);
  const viewerRef = useRef<HTMLCanvasElement | null>(null);
  const thumbRefs = useRef<(HTMLCanvasElement | null)[]>([]);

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

  const totalSteps = jumps.length * 2;
  const inSummary = step >= totalSteps;
  const selJump = Math.min(Math.max(0, jumps.length - 1), Math.floor(step / 2));
  const selEvent: 'takeoff' | 'landing' = step % 2 === 0 ? 'takeoff' : 'landing';
  const curJump = jumps[selJump];

  /** Quadro onde cai a marcação automática (já com a calibragem): o 1º quadro depois do instante. */
  const autoIdxOf = (j: LiveJump, ev: 'takeoff' | 'landing') => {
    const tAuto = ev === 'takeoff' ? j.rawTakeoffMs + calib.takeoffMs : j.rawLandingMs + calib.landingMs;
    const k = j.frames.findIndex((f) => f.t >= tAuto);
    return Math.max(1, Math.min(j.frames.length - 1, k < 0 ? j.frames.length - 1 : k));
  };
  const autoIdx = curJump ? autoIdxOf(curJump, selEvent) : 1;
  const curIdx = curJump
    ? (selEvent === 'takeoff' ? edits[curJump.id]?.takeoffIdx : edits[curJump.id]?.landingIdx) ?? autoIdx
    : 1;

  // Tira de 7 quadros em volta do quadro escolhido
  const stripStart = curJump ? Math.max(0, Math.min(curJump.frames.length - 7, curIdx - 3)) : 0;
  const stripIdx = curJump
    ? Array.from({ length: Math.min(7, curJump.frames.length) }, (_, k) => stripStart + k)
    : [];

  const pickFrame = (idx: number) => {
    if (!curJump) return;
    const key = selEvent === 'takeoff' ? 'takeoffIdx' : 'landingIdx';
    const next = Math.max(1, Math.min(curJump.frames.length - 1, idx));
    setEdits((prev) => {
      const cur = { ...prev[curJump.id] };
      // Escolher o mesmo quadro da IA mantém a marcação automática (mais precisa dentro do quadro)
      if (next === autoIdx) delete (cur as any)[key];
      else (cur as any)[key] = next;
      return { ...prev, [curJump.id]: cur };
    });
  };

  // Desenha o quadro grande e as miniaturas, com a linha do chão
  useEffect(() => {
    if (phase !== 'review' || !curJump || inSummary) return;
    const paint = (c: HTMLCanvasElement | null, f: { canvas: HTMLCanvasElement } | undefined, line: boolean) => {
      if (!c || !f) return;
      c.width = f.canvas.width;
      c.height = f.canvas.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      try {
        ctx.drawImage(f.canvas, 0, 0);
      } catch {}
      if (line) {
        const y = Math.round(curJump.groundFrac * c.height);
        ctx.save();
        ctx.strokeStyle = 'rgba(230,30,42,0.95)';
        ctx.lineWidth = Math.max(2, c.height / 90);
        ctx.setLineDash([c.width / 30, c.width / 40]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(c.width, y);
        ctx.stroke();
        ctx.restore();
      }
    };
    paint(viewerRef.current, curJump.frames[curIdx], true);
    stripIdx.forEach((fi, k) => paint(thumbRefs.current[k] ?? null, curJump.frames[fi], true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, curJump, curIdx, step, inSummary]);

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
              <span style={{ fontFamily: MONO, fontSize: 12, color: fps >= 50 ? GREEN : '#F59E0B' }}>
                {camFps ? `${L('camera')} ${camFps} · ` : ''}
                {L('analysis')} {fps}
              </span>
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

        {lowLight && !finished && !cameraError ? (
          <div
            role="alert"
            style={{
              position: 'absolute',
              left: 14,
              right: 14,
              top: 'calc(env(safe-area-inset-top, 0px) + 146px)',
              padding: '12px 14px',
              borderRadius: 16,
              background: 'rgba(245,158,11,0.94)',
              color: '#111114',
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111114" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }}>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>{L('lowLightTitle')}</span>
              <span style={{ fontSize: 13, lineHeight: 1.35, fontWeight: 600 }}>{L('lowLightBody', { n: camFps ?? 30 })}</span>
            </div>
          </div>
        ) : null}

        {toast && !finished && !lowLight ? (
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

  // ─────────────────────────── RENDER: CONFERÊNCIA GUIADA ───────────────────────────
  const mm = Math.floor(restLeft / 60);
  const ss = restLeft % 60;
  const curFrame = curJump ? curJump.frames[curIdx] : null;
  const inAirNow = curFrame ? curFrame.lift > AIR_LIFT_THRESHOLD : false;
  const curStat = stats[selJump];
  const edited = (j: LiveJump) => edits[j.id] && (edits[j.id].takeoffIdx !== undefined || edits[j.id].landingIdx !== undefined);

  const restBar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 14, background: '#18181B', border: '1px solid rgba(56,189,248,0.35)' }}>
      <span style={{ width: 8, height: 8, borderRadius: 4, background: CYAN }} />
      <span style={{ fontSize: 13, color: '#A1A1AA', flex: 1 }}>
        {currentSet < totalSets ? L('rest', { n: currentSet + 1 }) : L('restLast')}
      </span>
      <span style={{ fontFamily: MONO, fontSize: 16, fontWeight: 800, color: CYAN }}>
        {mm}:{ss < 10 ? '0' : ''}
        {ss}
      </span>
    </div>
  );

  return (
    <div style={{ ...fixed, overflowY: 'auto' }}>
      <div
        style={{
          maxWidth: 480,
          margin: '0 auto',
          minHeight: '100%',
          boxSizing: 'border-box',
          padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 16px calc(env(safe-area-inset-bottom, 0px) + 18px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {restBar}

        {!inSummary && curJump ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontFamily: MONO, fontSize: 12, letterSpacing: 1.5, color: '#A1A1AA' }}>
                  {L('stepHeader', { n: selJump + 1, total: jumps.length, ev: selEvent === 'takeoff' ? L('takeoff').toUpperCase() : L('landing').toUpperCase() })}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 12, color: '#A1A1AA' }}>
                  {step + 1}/{totalSteps}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))`, gap: 4 }}>
                {Array.from({ length: totalSteps }).map((_, k) => (
                  <div key={k} style={{ height: 6, borderRadius: 3, background: k < step ? GREEN : k === step ? RED : '#27272A' }} />
                ))}
              </div>
              <span style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 21, fontWeight: 700, lineHeight: 1.2 }}>
                {selEvent === 'takeoff' ? L('instrTakeoff') : L('instrLanding')}
              </span>
            </div>

            {/* Quadro grande com a linha do chão */}
            <div style={{ position: 'relative', borderRadius: 18, overflow: 'hidden', background: '#111114', aspectRatio: '5 / 4' }}>
              <canvas ref={viewerRef as any} style={{ width: '100%', height: '100%', display: 'block' }} />
              <div style={{ position: 'absolute', left: 10, top: 10, padding: '6px 10px', borderRadius: 999, background: 'rgba(10,10,11,0.78)', fontSize: 12, fontWeight: 700, color: inAirNow ? CYAN : GREEN }}>
                {inAirNow ? L('footAir') : L('footGround')}
              </div>
              <div style={{ position: 'absolute', right: 10, top: 10, padding: '6px 10px', borderRadius: 999, background: 'rgba(10,10,11,0.78)', fontFamily: MONO, fontSize: 12, fontWeight: 700 }}>
                {curIdx === autoIdx ? L('aiPick') : L('yourPick')}
              </div>
              <div style={{ position: 'absolute', left: 10, bottom: 8, fontSize: 11, fontWeight: 800, color: '#F43F4A', letterSpacing: 1 }}>{L('groundLine')}</div>
            </div>

            {/* Tira de quadros: toque no quadro certo */}
            <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
              <button
                aria-label={L('minus')}
                onClick={() => pickFrame(curIdx - 1)}
                style={{ ...btnReset, width: 40, borderRadius: 12, background: '#18181B', fontSize: 20, fontWeight: 800 }}
              >
                ‹
              </button>
              <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${stripIdx.length}, minmax(0, 1fr))`, gap: 4 }}>
                {stripIdx.map((fi, k) => {
                  const on = fi === curIdx;
                  const isAi = fi === autoIdx;
                  return (
                    <button
                      key={fi}
                      onClick={() => pickFrame(fi)}
                      aria-label={L('frame', { k: fi })}
                      style={{
                        ...btnReset,
                        padding: 0,
                        borderRadius: 8,
                        overflow: 'hidden',
                        background: '#111114',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        border: `2px solid ${on ? RED : 'rgba(255,255,255,0.08)'}`,
                      }}
                    >
                      <canvas
                        ref={((el: HTMLCanvasElement | null) => {
                          thumbRefs.current[k] = el;
                        }) as any}
                        style={{ width: '100%', aspectRatio: '5 / 4', display: 'block' }}
                      />
                      <span style={{ fontFamily: MONO, fontSize: 9, fontWeight: 800, height: 13, lineHeight: '13px', textAlign: 'center', color: CYAN }}>
                        {isAi ? 'IA' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                aria-label={L('plus')}
                onClick={() => pickFrame(curIdx + 1)}
                style={{ ...btnReset, width: 40, borderRadius: 12, background: '#18181B', fontSize: 20, fontWeight: 800 }}
              >
                ›
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: 14, background: '#18181B' }}>
              <span style={{ fontSize: 13, color: '#A1A1AA' }}>{L('heightNow')}</span>
              <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 800, color: curStat?.valid ? '#FFFFFF' : '#F59E0B' }}>
                {curStat?.valid ? `${fmtCm(curStat.heightCm, language)} cm` : L('invalid')}
              </span>
            </div>

            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                onClick={() => setStep(step + 1)}
                style={{ ...btnReset, height: 56, borderRadius: 16, background: RED, fontSize: 16, fontWeight: 800 }}
              >
                {selEvent === 'takeoff' ? L('ctaTakeoff') : selJump < jumps.length - 1 ? L('ctaLandingNext') : L('ctaLandingEnd')}
              </button>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button
                  onClick={() => setStep(Math.max(0, step - 1))}
                  disabled={step === 0}
                  style={{ ...btnReset, background: 'transparent', fontSize: 13, fontWeight: 600, color: step === 0 ? '#3F3F46' : '#A1A1AA', padding: 8 }}
                >
                  {L('back')}
                </button>
                <button
                  onClick={() => {
                    setSkipped(true);
                    setStep(totalSteps);
                  }}
                  style={{ ...btnReset, background: 'transparent', fontSize: 13, fontWeight: 600, color: '#A1A1AA', textDecoration: 'underline', padding: 8 }}
                >
                  {L('skipReview')}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <span style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 24, fontWeight: 700 }}>
              {L('summaryTitle', { a: currentSet })}
            </span>
            <span style={{ fontSize: 14, lineHeight: 1.45, color: '#A1A1AA' }}>{L('summaryHint')}</span>
            {jumps.map((j, i) => {
              const st = stats[i];
              const seen = !skipped && i * 2 < step;
              const badge = edited(j) ? L('badgeAdjusted') : seen ? L('badgeChecked') : L('badgeAuto');
              const badgeColor = edited(j) ? GREEN : seen ? CYAN : '#A1A1AA';
              return (
                <button
                  key={j.id}
                  onClick={() => {
                    setSkipped(false);
                    setStep(i * 2);
                  }}
                  style={{ ...btnReset, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 14, borderRadius: 14, background: '#18181B', border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{L('jump', { n: i + 1 })}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: badgeColor }}>{badge}</span>
                  <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 800, color: st?.valid ? '#FFFFFF' : '#F59E0B' }}>
                    {st?.valid ? `${fmtCm(st.heightCm, language)} cm` : L('invalid')}
                  </span>
                </button>
              );
            })}
            <span style={{ fontSize: 12, color: '#71717A' }}>
              {landing.fromEvaluation ? L('scaleEval') : L('scaleDefault')}
            </span>
            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button onClick={confirm} style={{ ...btnReset, height: 56, borderRadius: 16, background: RED, fontSize: 16, fontWeight: 800 }}>
                {L('confirm')}
              </button>
              <button
                onClick={() => {
                  setSkipped(false);
                  setStep(0);
                }}
                style={{ ...btnReset, background: 'transparent', fontSize: 13, fontWeight: 600, color: '#A1A1AA', textDecoration: 'underline', padding: 8 }}
              >
                {L('reviewAgain')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
