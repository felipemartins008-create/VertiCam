import { SubscriptionService } from '../services/supabase';
/**
 * VertiCam — Detector de Saltos por Estimativa de Pose (MediaPipe Pose Landmarker)
 *
 * Método:
 *  1. Descobre o FPS real do vídeo (requestVideoFrameCallback).
 *  2. Percorre o vídeo FRAME A FRAME desenhando em um <canvas> offscreen e extraindo
 *     os 33 pontos anatômicos do MediaPipe Pose (quadris 23/24, joelhos 25/26,
 *     tornozelos 27/28, calcanhares 29/30 e pontas dos pés 31/32).
 *  3. Linha de solo 100% LOCAL para cada salto (imune a passos para frente/trás entre
 *     saltos e a cortes de câmera):
 *     - Solo pré-decolagem = nível máximo (mais baixo na tela) dos pés na janela imediatamente
 *       anterior ao ápice do salto.
 *     - Solo pós-pouso = nível dos pés na fase de absorção logo após o impacto.
 *  4. Decolagem = primeiro frame em que os pés deixam o solo local E a extensão de perna
 *     (ankleY - hipY) completou a propulsão contra o chão.
 *  5. Pouso = primeiro frame após o ápice em que a ponta do pé atinge o nível do solo
 *     pós-pouso e o tornozelo não volta a subir no frame seguinte.
 *
 * Altura = g · t² / 8   (t = tempo de voo real, corrigido pelo fator de câmera lenta)
 */

export type JumpHeightMethod = 'takeoff_velocity' | 'flight_time';

export interface DetectedJump {
  id: number;
  takeoffTime: number; // segundos no relógio do vídeo
  landingTime: number; // segundos no relógio do vídeo
  flightTimeSec: number; // tempo real de voo corrigido pelo fator slow-mo
  /** Altura oficial: velocidade de decolagem (parábola do quadril) quando confiável; senão, tempo de voo. */
  heightCm: number;
  /** Instante do ponto mais alto do quadril (s, relógio do vídeo), achado pela parábola do voo. */
  apexTime?: number;
  /** Altura pelo método antigo (tempo de voo), mantida para conferência. */
  flightHeightCm?: number;
  heightMethod?: JumpHeightMethod;
  /** Câmera lenta usada no cálculo deste salto e como foi decidida. */
  slowMoFactor?: number;
  factorSource?: SlowMoFactorSource;
  /** Perna implícita pela gravidade (m) — diagnóstico da checagem física. */
  legMeters?: number;
  confidence: number; // 0..1 (visibilidade dos pés nos frames de decolagem/pouso)
}

export interface JumpAnalysisResult {
  duration: number;
  fps: number;
  detectedFactor?: number;
  footFocus?: { x: number; y: number };
  soleTracked?: boolean;
  visionRefined?: boolean;
  jumps: DetectedJump[];
  error?: 'model_load_failed' | 'video_error' | 'no_person' | 'cancelled' | null;
  /** Tempos por etapa (ms) e contagem de buscas — só para diagnóstico no laboratório (?lab=1). */
  diagnostics?: AnalysisDiagnostics;
}

export interface AnalysisDiagnostics {
  totalMs: number;
  stages: Record<string, number>;
  seeks: number;
  seekMs: number;
  seekTimeouts: number;
  poseCalls: number;
  poseMs: number;
  totalFrames: number;
  fps: number;
  videoW: number;
  videoH: number;
}

export type RecordingSpeedMode = 'normal' | 'slow120' | 'slow240';

export function getSlowMoFactor(mode: RecordingSpeedMode): number {
  if (mode === 'slow240') return 8; // 240fps reproduzido a 30fps = 8x mais lento
  if (mode === 'slow120') return 4; // 120fps reproduzido a 30fps = 4x mais lento
  return 1;
}

/**
 * Resolve o fator real de câmera lenta para um intervalo (pouso - decolagem) no relógio do vídeo.
 * - <= 1.05s: o vídeo já está em tempo real (1x), mesmo que gravado em 120/240 fps nativos.
 * - > 1.05s: o vídeo está em câmera lenta; respeita o modo escolhido (240 fps = 8x, 120 fps = 4x)
 *   e impede que um override incorreto (= 1) gere alturas impossíveis (ex.: 2374 cm).
 */
export function resolveEffectiveSlowMoFactor(
  rawDeltaSec: number,
  speedMode: RecordingSpeedMode
): number {
  if (rawDeltaSec <= 1.05) return 1;
  const userFactor = getSlowMoFactor(speedMode);
  if (userFactor === 8) return 8;
  if (userFactor === 4) return rawDeltaSec > 4.2 ? 8 : 4;
  return rawDeltaSec > 2.2 ? 8 : 4;
}

/**
 * Altura pela VELOCIDADE DE DECOLAGEM: h = g·t²/2, com t = tempo real da decolagem até o ponto
 * mais alto do quadril. Não depende do pouso — o atleta pousar com joelho/tornozelo mais dobrado
 * estica o tempo de voo e fazia o método antigo (g·t²/8) superestimar 2–4 cm (calibragem 240 fps,
 * ml/calibracao). É o mesmo conceito usado por plataformas de força.
 */
export function calculateTakeoffVelocityHeightCm(riseTimeSec: number): number {
  if (!(riseTimeSec > 0)) return 0;
  return Math.max(0, Math.round(((9.81 * riseTimeSec ** 2) / 2) * 100 * 10) / 10);
}

/**
 * Escolhe a altura final de um salto: velocidade de decolagem quando o ponto mais alto (ápice) é
 * plausível; senão volta ao tempo de voo. Os tempos são no relógio do vídeo; `factor` = câmera lenta.
 */
export function resolveJumpHeight(
  takeoffTime: number,
  landingTime: number,
  apexTime: number | undefined | null,
  factor: number
): { heightCm: number; method: JumpHeightMethod } {
  const flight = (landingTime - takeoffTime) / factor;
  const flightHeight = calculateJumpHeightCm(flight);
  if (apexTime != null && isFinite(apexTime) && landingTime > takeoffTime) {
    const ratio = (apexTime - takeoffTime) / (landingTime - takeoffTime);
    // Ápice tem que cair perto do meio do voo (pouso mais baixo deixa < 0,5); fora disso, desconfia
    if (ratio >= 0.36 && ratio <= 0.58) {
      return {
        heightCm: calculateTakeoffVelocityHeightCm((apexTime - takeoffTime) / factor),
        method: 'takeoff_velocity',
      };
    }
  }
  return { heightCm: flightHeight, method: 'flight_time' };
}

export function calculateJumpHeightCm(flightTimeSec: number): number {
  if (flightTimeSec <= 0) return 0;
  return Math.max(0, Math.round(((9.81 * flightTimeSec ** 2) / 8) * 100 * 10) / 10);
}

// ─────────────────────────────────────────────────────────────────────────────
// Carregamento do MediaPipe (via CDN, sem passar pelo bundler do Metro)
// ─────────────────────────────────────────────────────────────────────────────
const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const POSE_LITE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// eslint-disable-next-line no-new-func
const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;

let visionModulePromise: Promise<{ vision: any; fileset: any }> | null = null;

function getVisionFileset(): Promise<{ vision: any; fileset: any }> {
  if (visionModulePromise) return visionModulePromise;
  visionModulePromise = (async () => {
    const vision = await dynamicImport(`${MP_BASE}/vision_bundle.mjs`);
    const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
    return { vision, fileset };
  })();
  visionModulePromise.catch(() => {
    visionModulePromise = null;
  });
  return visionModulePromise;
}

let cachedVideoLandmarkerPromise: Promise<any> | null = null;
let globalVideoPoseTsMs = 0;

function getVideoPoseLandmarker(): Promise<any> {
  if (cachedVideoLandmarkerPromise) return cachedVideoLandmarkerPromise;
  cachedVideoLandmarkerPromise = (async () => {
    const { vision, fileset } = await getVisionFileset();
    const create = (modelAssetPath: string, delegate: 'GPU' | 'CPU') =>
      vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.25,
        minPosePresenceConfidence: 0.25,
        minTrackingConfidence: 0.25,
      });
    // Modelo lite na GPU é ~6-10x mais rápido no celular e mantém precisão total
    // com o refinamento subpixel da sola nas transições de decolagem/pouso.
    try {
      return await create(POSE_LITE_MODEL_URL, 'GPU');
    } catch {
      try {
        return await create(POSE_LITE_MODEL_URL, 'CPU');
      } catch {
        return await create(POSE_MODEL_URL, 'CPU');
      }
    }
  })();
  cachedVideoLandmarkerPromise.catch(() => {
    cachedVideoLandmarkerPromise = null;
  });
  return cachedVideoLandmarkerPromise;
}

/**
 * Cria um PoseLandmarker leve (pose_landmarker_lite, ~5.5 MB) para detecção de saltos AO VIVO
 * em tempo real na câmera (30–60 fps), exigindo corpo inteiro visível para eliminar saltos fantasmas.
 */
export async function createLivePoseLandmarker(): Promise<any> {
  const { vision, fileset } = await getVisionFileset();
  const create = (delegate: 'GPU' | 'CPU') =>
    vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_LITE_MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  try {
    return await create('GPU');
  } catch {
    return await create('CPU');
  }
}

/** Pré-carrega o runtime e o modelo de IA assim que o vídeo é importado. */
export function preloadPoseModel(): void {
  getVideoPoseLandmarker().catch(() => {});
}

// ─────────────────────────────────────────────────────────────────────────────
// FPS real do vídeo
// ─────────────────────────────────────────────────────────────────────────────
const COMMON_FPS = [24, 25, 30, 48, 50, 60, 90, 120, 240];

function snapFps(raw: number): number {
  let best = 30;
  let bestDiff = Infinity;
  for (const f of COMMON_FPS) {
    const d = Math.abs(f - raw) / f;
    if (d < bestDiff) {
      bestDiff = d;
      best = f;
    }
  }
  return bestDiff < 0.08 ? best : Math.round(raw);
}

export async function detectVideoFps(video: HTMLVideoElement): Promise<number> {
  const anyVideo = video as any;
  if (typeof anyVideo.requestVideoFrameCallback !== 'function') return 30;

  const startTime = video.currentTime;
  const wasPaused = video.paused;
  const wasMuted = video.muted;
  const prevRate = video.playbackRate;

  const times: number[] = [];
  const fps = await new Promise<number>((resolve) => {
    let done = false;
    const finish = (value: number) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish(30), 2500);

    const onFrame = (_now: number, meta: any) => {
      if (done) return;
      times.push(meta.mediaTime);
      if (times.length >= 7) {
        clearTimeout(timer);
        const deltas: number[] = [];
        for (let i = 1; i < times.length; i++) {
          const d = times[i] - times[i - 1];
          if (d > 0.001) deltas.push(d);
        }
        deltas.sort((a, b) => a - b);
        const d = deltas.length ? deltas[Math.floor(deltas.length * 0.25)] : 1 / 30;
        finish(snapFps(1 / d));
        return;
      }
      anyVideo.requestVideoFrameCallback(onFrame);
    };

    video.muted = true;
    try {
      video.playbackRate = 0.125; // 8x mais lento: até 240fps exibe 30 quadros/s sem pular frames
    } catch {
      video.playbackRate = 0.25;
    }
    anyVideo.requestVideoFrameCallback(onFrame);
    video.play().catch(() => finish(30));
  });

  video.pause();
  video.playbackRate = prevRate;
  video.muted = wasMuted;
  video.currentTime = startTime;
  if (!wasPaused) video.play().catch(() => {});
  return fps;
}

/** Detecta o FPS a partir da URL, usando um <video> oculto (não mexe no player visível). */
export async function detectVideoFpsFromUrl(videoUrl: string): Promise<number> {
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  Object.assign(video.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '2px',
    height: '2px',
    opacity: '0.01',
    pointerEvents: 'none',
  });
  document.body.appendChild(video);
  try {
    const ok = await new Promise<boolean>((res) => {
      video.onloadeddata = () => res(true);
      video.onerror = () => res(false);
    });
    return ok ? await detectVideoFps(video) : 30;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Utilitários estatísticos
// ─────────────────────────────────────────────────────────────────────────────
function median(arr: number[]): number {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function percentile(arr: number[], p: number): number {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  const idx = p * (s.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return lo === hi ? s[lo] : s[lo] * (hi - idx) + s[hi] * (idx - lo);
}

/**
 * Nível do solo numa janela: mediana dos `kTop` maiores valores de Y
 * (em coordenadas de imagem, maior Y = mais baixo na tela = pés apoiados no chão).
 */
function floorLevel(arr: number[], kTop: number = 5): number {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  const top = s.slice(Math.max(0, s.length - kTop));
  return median(top);
}

/**
 * Ajusta uma parábola y(u) = a·u² + b·u + c aos quadros centrais do voo (u = k - apexK)
 * e resolve onde a trajetória gravitacional cruza os níveis de solo pré e pós-salto.
 */
function fitFlightParabolaRoots(
  us: number[],
  ys: number[],
  preGroundY: number,
  postGroundY: number
): { uTakeoff: number; uLanding: number } | null {
  const n = us.length;
  if (n < 6) return null;

  let s0 = n, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  let sy = 0, suy = 0, su2y = 0;
  for (let i = 0; i < n; i++) {
    const u = us[i];
    const u2 = u * u;
    const y = ys[i];
    s1 += u;
    s2 += u2;
    s3 += u2 * u;
    s4 += u2 * u2;
    sy += y;
    suy += u * y;
    su2y += u2 * y;
  }

  // Resolve sistema 3x3 [s4 s3 s2; s3 s2 s1; s2 s1 s0] * [a, b, c]^T = [su2y, suy, sy]^T
  const M = [
    [s4, s3, s2, su2y],
    [s3, s2, s1, suy],
    [s2, s1, s0, sy],
  ];

  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) return null;
    if (pivot !== col) [M[col], M[pivot]] = [M[pivot], M[col]];

    const div = M[col][col];
    for (let j = col; j < 4; j++) M[col][j] /= div;
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j < 4; j++) M[row][j] -= factor * M[col][j];
    }
  }

  const a = M[0][3];
  const b = M[1][3];
  const c = M[2][3];
  if (!isFinite(a) || !isFinite(b) || !isFinite(c) || a <= 1e-7) return null;

  const discPre = b * b - 4 * a * (c - preGroundY);
  const discPost = b * b - 4 * a * (c - postGroundY);
  if (discPre <= 0 || discPost <= 0) return null;

  const uTakeoff = (-b - Math.sqrt(discPre)) / (2 * a);
  const uLanding = (-b + Math.sqrt(discPost)) / (2 * a);
  if (!isFinite(uTakeoff) || !isFinite(uLanding) || uLanding <= uTakeoff) return null;
  return { uTakeoff, uLanding };
}

/** Ajuste da parábola do quadril no voo, em unidades de QUADRO (independe da câmera lenta). */
export interface HipParabolaFit {
  apexK: number; // quadro do ápice (fracionário)
  a: number; // curvatura (fração da imagem por quadro²)
  points: number;
}

/**
 * Ajusta y = a·k² + b·k + c aos quadros REALMENTE detectados entre decolagem e pouso (sem os
 * quadros repetidos de preenchimento). Exige concavidade certa (no ar o quadril sobe e desce)
 * e resíduo pequeno. A escala (gravidade) é validada à parte, porque depende da câmera lenta.
 */
export function fitHipParabola(
  poses: ({ hipY: number } | null)[],
  takeoffK: number,
  landingK: number,
  legLen: number
): HipParabolaFit | null {
  const ks: number[] = [];
  const ys: number[] = [];
  const span = landingK - takeoffK;
  const margin = Math.max(1, Math.round(span * 0.06));
  for (let k = takeoffK + margin; k <= landingK - margin; k++) {
    const p = poses[k];
    if (p && isFinite(p.hipY)) {
      ks.push(k - takeoffK);
      ys.push(p.hipY);
    }
  }
  if (ks.length < 6) return null;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0, sy = 0, suy = 0, su2y = 0;
  const n = ks.length;
  for (let i = 0; i < n; i++) {
    const u = ks[i], u2 = u * u, y = ys[i];
    s1 += u; s2 += u2; s3 += u2 * u; s4 += u2 * u2; sy += y; suy += u * y; su2y += u2 * y;
  }
  const M = [
    [s4, s3, s2, su2y],
    [s3, s2, s1, suy],
    [s2, s1, n, sy],
  ];
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
    if (Math.abs(M[pivot][col]) < 1e-14) return null;
    if (pivot !== col) [M[col], M[pivot]] = [M[pivot], M[col]];
    const div = M[col][col];
    for (let j = col; j < 4; j++) M[col][j] /= div;
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const f = M[row][col];
      for (let j = col; j < 4; j++) M[row][j] -= f * M[col][j];
    }
  }
  const a = M[0][3], b = M[1][3], c = M[2][3];
  if (!(a > 0) || !isFinite(b)) return null;
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const r = ys[i] - (a * ks[i] * ks[i] + b * ks[i] + c);
    sse += r * r;
  }
  if (Math.sqrt(sse / n) > 0.02 * legLen) return null;
  const apexU = -b / (2 * a);
  if (!(apexU > 0 && apexU < span)) return null;
  return { apexK: takeoffK + apexU, a, points: n };
}

/** Comprimento de perna (m) implícito pela gravidade para um fator de câmera lenta. */
export function impliedLegMeters(a: number, fps: number, factor: number, legLen: number): number {
  const realFps = fps * factor;
  const imgPerMeter = (2 * a * realFps * realFps) / 9.81;
  return legLen / imgPerMeter;
}

const LEG_MIN_M = 0.45;
const LEG_MAX_M = 1.5;
const CANDIDATE_FACTORS = [1, 2, 4, 8];

export type SlowMoFactorSource =
  | 'physics_confirmed' // a física bate com a velocidade informada/estimada
  | 'physics_corrected' // a física encontrou outro fator (o informado estava errado)
  | 'uncertain' // nenhum ou mais de um fator passou: pedir conferência
  | 'duration'; // sem parábola confiável: fator pela duração do voo (método antigo)

/**
 * Descobre a câmera lenta REAL de um salto pela gravidade: com o fator certo, a curvatura do quadril
 * corresponde a uma perna de 0,45–1,5 m. Trocar 4× por 8× muda esse valor em 4 vezes, então no
 * máximo um fator passa. `hintFactor` é o fator pela duração/escolha do atleta.
 */
export function resolveSlowMoFactorByPhysics(
  fit: HipParabolaFit | null,
  fps: number,
  legLen: number,
  rawDeltaSec: number,
  hintFactor: number
): { factor: number; source: SlowMoFactorSource; legMeters?: number } {
  if (!fit) return { factor: hintFactor, source: 'duration' };
  const passing = CANDIDATE_FACTORS.filter((f) => {
    const leg = impliedLegMeters(fit.a, fps, f, legLen);
    const flight = rawDeltaSec / f;
    const h = (9.81 * flight * flight) / 8;
    return leg >= LEG_MIN_M && leg <= LEG_MAX_M && flight >= 0.25 && flight <= 0.85 && h >= 0.08 && h <= 0.85;
  });
  if (passing.length !== 1) {
    return { factor: hintFactor, source: 'uncertain', legMeters: impliedLegMeters(fit.a, fps, hintFactor, legLen) };
  }
  const f = passing[0];
  return {
    factor: f,
    source: f === hintFactor ? 'physics_confirmed' : 'physics_corrected',
    legMeters: impliedLegMeters(fit.a, fps, f, legLen),
  };
}

/** Compatibilidade: ápice só quando a escala bate com o fator dado. */
export function estimateHipApexFrame(
  poses: ({ hipY: number } | null)[],
  takeoffK: number,
  landingK: number,
  fps: number,
  factor: number,
  legLen: number
): number | null {
  const fit = fitHipParabola(poses, takeoffK, landingK, legLen);
  if (!fit) return null;
  const leg = impliedLegMeters(fit.a, fps, factor, legLen);
  return leg > LEG_MIN_M && leg < LEG_MAX_M ? fit.apexK : null;
}

interface FramePose {
  footX: number; // centro horizontal dos pés (0..1)
  footY: number; // ponto mais baixo dos pés (max de calcanhares 29/30 e pontas 31/32)
  hipY: number; // média dos quadris (23/24)
  ankleY: number; // média dos tornozelos (27/28)
  legExt: number; // extensão vertical da perna (ankleY - hipY)
  shoulderW: number; // largura horizontal dos ombros |x11 - x12| (identifica ângulo frontal vs lateral)
  footVis: number; // visibilidade média dos pés
}

// ─────────────────────────────────────────────────────────────────────────────
// Análise principal frame a frame
// ─────────────────────────────────────────────────────────────────────────────
export async function analyzeJumpVideo(
  videoUrl: string,
  speedMode: RecordingSpeedMode,
  onProgress?: (percent: number) => void,
  knownFps?: number,
  jumpType: 'CMJ' | 'SJ' = 'CMJ',
  expectedJumps: number = 3,
  shouldCancel?: () => boolean
): Promise<JumpAnalysisResult> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const stages: Record<string, number> = {};
  let stageStart = t0;
  const mark = (name: string) => {
    const t = now();
    stages[name] = Math.round((stages[name] || 0) + (t - stageStart));
    stageStart = t;
  };
  const diag = { seeks: 0, seekMs: 0, seekTimeouts: 0, poseCalls: 0, poseMs: 0 };
  onProgress?.(2);
  let landmarker: any;
  try {
    landmarker = await getVideoPoseLandmarker();
  } catch {
    return { duration: 0, fps: knownFps || 30, jumps: [], error: 'model_load_failed' };
  }
  onProgress?.(6);
  mark('modelo');

  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  Object.assign(video.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '2px',
    height: '2px',
    opacity: '0.01',
    pointerEvents: 'none',
  });
  document.body.appendChild(video);

  let canvas: HTMLCanvasElement | null = null;
  let refineCanvas: HTMLCanvasElement | null = null;

  const cleanup = () => {
    // Mantém o landmarker em cache entre séries para evitar recarregamento no celular;
    // libera imediatamente vídeo e buffers de canvas da RAM.
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (refineCanvas) {
      refineCanvas.width = 0;
      refineCanvas.height = 0;
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  };

  const loaded = await new Promise<boolean>((res) => {
    video.onloadeddata = () => res(true);
    video.onerror = () => res(false);
  });
  if (!loaded) {
    cleanup();
    return { duration: 0, fps: knownFps || 30, jumps: [], error: 'video_error' };
  }

  const duration = isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  mark('carregar_video');
  const fps = knownFps || (await detectVideoFps(video));
  mark('detectar_fps');
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const factor = getSlowMoFactor(speedMode);

  // Canvas leve para varredura inicial (320px) e refinamento (448px) — o MediaPipe
  // redimensiona internamente para 256x256, então tamanhos menores aceleram o celular sem perda.
  canvas = document.createElement('canvas');
  const vW = video.videoWidth || 360;
  const vH = video.videoHeight || 640;
  const scale = Math.min(1, 320 / Math.max(vW, vH));
  canvas.width = Math.max(1, Math.round(vW * scale));
  canvas.height = Math.max(1, Math.round(vH * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  refineCanvas = document.createElement('canvas');
  const refineScale = Math.min(1, 448 / Math.max(vW, vH));
  refineCanvas.width = Math.max(1, Math.round(vW * refineScale));
  refineCanvas.height = Math.max(1, Math.round(vH * refineScale));
  const refineCtx = refineCanvas.getContext('2d', { willReadFrequently: true });

  const seekFrame = (k: number) =>
    new Promise<void>((res) => {
      const target = Math.min(Math.max(0, duration - 0.0005), Math.max(0, (k + 0.5) / fps));
      if (Math.abs(video.currentTime - target) < 0.0001) {
        res();
        return;
      }
      let done = false;
      const seekT0 = now();
      diag.seeks++;
      const finish = (timedOut = false) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        video.removeEventListener('seeked', onSeeked);
        diag.seekMs += now() - seekT0;
        if (timedOut) diag.seekTimeouts++;
        res();
      };
      const onSeeked = () => finish();
      const timer = setTimeout(() => finish(true), 400);
      video.addEventListener('seeked', onSeeked);
      video.currentTime = target;
    });

  const buildDiagnostics = (): AnalysisDiagnostics => ({
    totalMs: Math.round(now() - t0),
    stages,
    seeks: diag.seeks,
    seekMs: Math.round(diag.seekMs),
    seekTimeouts: diag.seekTimeouts,
    poseCalls: diag.poseCalls,
    poseMs: Math.round(diag.poseMs),
    totalFrames,
    fps,
    videoW: vW,
    videoH: vH,
  });
  const poses: (FramePose | null)[] = new Array(totalFrames).fill(null);
  const attempted = new Uint8Array(totalFrames);

  const detectAt = async (k: number, highRes = false): Promise<FramePose | null> => {
    if (k < 0 || k >= totalFrames) return null;
    if (!highRes && attempted[k]) return poses[k];
    attempted[k] = 1;
    await seekFrame(k);
    let fp: FramePose | null = null;
    try {
      let source: HTMLCanvasElement | HTMLVideoElement = video;
      if (highRes && refineCtx && refineCanvas) {
        refineCtx.drawImage(video, 0, 0, refineCanvas.width, refineCanvas.height);
        source = refineCanvas;
      } else if (ctx && canvas) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        source = canvas;
      }
      // Timestamp estritamente crescente em nível de módulo para reutilizar o landmarker em cache
      globalVideoPoseTsMs += 33;
      const poseT0 = now();
      const result = landmarker.detectForVideo(source, globalVideoPoseTsMs);
      diag.poseCalls++;
      diag.poseMs += now() - poseT0;
      const lm = result?.landmarks?.[0];
      if (lm && lm.length >= 33) {
        const footIdx = [29, 30, 31, 32];
        const footX = (lm[27].x + lm[28].x + lm[31].x + lm[32].x) / 4;
        const footY = Math.max(...footIdx.map((i) => lm[i].y));
        const hipY = (lm[23].y + lm[24].y) / 2;
        const ankleY = (lm[27].y + lm[28].y) / 2;
        const shoulderW = Math.abs(lm[11].x - lm[12].x);
        const vis = footIdx.map((i) => lm[i].visibility ?? 1);
        fp = {
          footX,
          footY,
          hipY,
          ankleY,
          legExt: ankleY - hipY,
          shoulderW,
          footVis: vis.reduce((a: number, b: number) => a + b, 0) / vis.length,
        };
      }
    } catch {
      fp = null;
    }
    poses[k] = fp;
    return fp;
  };

  // Varredura inicial inteligente (~160-180 quadros no máximo, respeitando passo seguro de 0,13s real
  // para nunca pular um salto curto de ~20cm); as bordas de decolagem/pouso são refinadas frame a frame.
  const maxSafeStride = Math.max(1, Math.min(18, Math.floor(0.13 * fps * factor)));
  const stride = Math.max(1, Math.min(maxSafeStride, Math.ceil(totalFrames / 180)));
  const scanIndices: number[] = [];
  for (let k = 0; k < totalFrames; k += stride) scanIndices.push(k);

  for (let i = 0; i < scanIndices.length; i++) {
    if (shouldCancel?.()) {
      cleanup();
      return { duration, fps, jumps: [], error: 'cancelled' };
    }
    await detectAt(scanIndices[i]);
    if (onProgress && (i % 4 === 0 || i === scanIndices.length - 1)) {
      onProgress(6 + Math.round(((i + 1) / scanIndices.length) * 80));
    }
  }

  // Preenche eventuais frames se stride > 1 ou falhas pontuais por interpolação vizinha
  mark('varredura');
  const validPoses = poses.filter((p): p is FramePose => p !== null);
  if (validPoses.length < 10) {
    cleanup();
    return { duration, fps, jumps: [], error: 'no_person', diagnostics: buildDiagnostics() };
  }

  // Garante que todos os índices tenham um FramePose válido (repete o vizinho mais próximo se nulo)
  const fullPoses: FramePose[] = new Array(totalFrames);
  let lastValid = validPoses[0];
  for (let k = 0; k < totalFrames; k++) {
    if (poses[k]) {
      lastValid = poses[k]!;
    }
    fullPoses[k] = lastValid;
  }

  const legLen = Math.max(0.05, median(fullPoses.map((p) => p.legExt)));

  // Séries suavizadas (mediana de 3 frames) apenas para localizar as regiões de voo
  const toeSmooth: number[] = new Array(totalFrames);
  const hipSmooth: number[] = new Array(totalFrames);
  for (let k = 0; k < totalFrames; k++) {
    const tWin: number[] = [];
    const hWin: number[] = [];
    for (let j = Math.max(0, k - 1); j <= Math.min(totalFrames - 1, k + 1); j++) {
      tWin.push(fullPoses[j].footY);
      hWin.push(fullPoses[j].hipY);
    }
    toeSmooth[k] = median(tWin);
    hipSmooth[k] = median(hWin);
  }

  // Linha de base LOCAL rolante calculada por amostragem rápida (< 5 ms mesmo em vídeos 240fps)
  // Limita a janela a no máximo 45% da duração do vídeo para não misturar múltiplos saltos em vídeos 1x curtos
  const rollWin = Math.max(
    Math.round(0.8 * fps),
    Math.min(Math.round(duration * 0.45 * fps), Math.round(1.2 * factor * fps))
  );
  const gStep = Math.max(1, Math.floor(totalFrames / 250));
  const subStep = Math.max(1, Math.floor((2 * rollWin) / 80));
  const localFootGround: number[] = new Array(totalFrames);
  const localHipGround: number[] = new Array(totalFrames);

  for (let k = 0; k < totalFrames; k += gStep) {
    const a = Math.max(0, k - rollWin);
    const b = Math.min(totalFrames - 1, k + rollWin);
    const fSample: number[] = [];
    const hSample: number[] = [];
    for (let j = a; j <= b; j += subStep) {
      fSample.push(toeSmooth[j]);
      hSample.push(hipSmooth[j]);
    }
    const fg = percentile(fSample, 0.8);
    const hg = percentile(hSample, 0.7);
    const fillEnd = Math.min(totalFrames, k + gStep);
    for (let j = k; j < fillEnd; j++) {
      localFootGround[j] = fg;
      localHipGround[j] = hg;
    }
  }

  // Indicador de voo: TANTO os pés QUANTO o quadril devem subir juntos acima da base local
  type Run = { a: number; b: number };
  const runs: Run[] = [];
  let runStart = -1;
  for (let k = 0; k < totalFrames; k++) {
    const isAir =
      localFootGround[k] - toeSmooth[k] > 0.1 * legLen &&
      localHipGround[k] - hipSmooth[k] > 0.12 * legLen;
    if (isAir && runStart < 0) runStart = k;
    if ((!isAir || k === totalFrames - 1) && runStart >= 0) {
      const runEnd = isAir ? k : k - 1;
      if (runs.length && runStart - runs[runs.length - 1].b <= 2) {
        runs[runs.length - 1].b = runEnd;
      } else {
        runs.push({ a: runStart, b: runEnd });
      }
      runStart = -1;
    }
  }

  interface CandidateJump extends DetectedJump {
    takeoffK: number;
    landingK: number;
    shoulderW: number;
    effFactor: number;
  }

  const candidates: CandidateJump[] = [];

  for (let runIdx = 0; runIdx < runs.length; runIdx++) {
    const run = runs[runIdx];
    const rawRunSec = (run.b - run.a + 1) / fps;
    if (rawRunSec < 0.12) continue;

    // Se o voo no relógio do vídeo dura <= 1.05s, o arquivo está em tempo real (1x),
    // mesmo que tenha sido gravado em 60/120/240 fps nativos!
    const effFactor = resolveEffectiveSlowMoFactor(rawRunSec, speedMode);
    const halfWin = Math.round(0.65 * effFactor * fps);

    // Se stride > 1, refina frame a frame as transições reais de decolagem (antes de run.a) e pouso (após run.b)
    if (stride > 1) {
      const preMargin = Math.min(24, stride + 6);
      const postMargin = Math.min(10, Math.ceil(stride / 2) + 2);
      const refineRanges: [number, number][] = [
        [Math.max(0, run.a - preMargin), Math.min(totalFrames - 1, run.a + postMargin)],
        [Math.max(0, run.b - postMargin), Math.min(totalFrames - 1, run.b + preMargin)],
      ];
      for (const [rStart, rEnd] of refineRanges) {
        for (let k = rStart; k <= rEnd; k++) {
          if (shouldCancel?.()) {
            cleanup();
            return { duration, fps, jumps: [], error: 'cancelled' };
          }
          const p = await detectAt(k, true);
          if (p) fullPoses[k] = p;
        }
      }
      if (onProgress) {
        onProgress(Math.min(97, 86 + Math.round(((runIdx + 1) / runs.length) * 11)));
      }
    }

    // Ápice = ponto onde pés + quadril atingem a maior altura (menor Y)
    let apexK = run.a;
    let bestApexScore = Infinity;
    for (let k = run.a; k <= run.b; k++) {
      const score = toeSmooth[k] + hipSmooth[k];
      if (score < bestApexScore) {
        bestApexScore = score;
        apexK = k;
      }
    }

    // Extensão máxima da perna durante o voo (próximo ao ápice)
    let flightExt = fullPoses[apexK].legExt;
    for (let k = Math.max(run.a, apexK - 4); k <= Math.min(run.b, apexK + 4); k++) {
      if (fullPoses[k].legExt > flightExt) flightExt = fullPoses[k].legExt;
    }

    const preStart = Math.max(0, apexK - halfWin);
    const postEnd = Math.min(totalFrames - 1, apexK + halfWin);

    // Filtra frames de agachamento profundo extremo ao estimar o nível do solo
    const preSlice: number[] = [];
    for (let k = preStart; k < apexK; k++) {
      if (fullPoses[k].legExt >= 0.72 * flightExt) preSlice.push(fullPoses[k].footY);
    }
    const postSlice: number[] = [];
    for (let k = apexK + 1; k <= postEnd; k++) {
      postSlice.push(fullPoses[k].footY);
    }

    const preGround = preSlice.length
      ? floorLevel(preSlice, apexK < 10 ? 1 : 4)
      : localFootGround[apexK];
    // Percentil 65 dos 0.65s pós-ápice pega o platô real do solo sem ser puxado por outliers de agachamento profundo
    const postGround = postSlice.length
      ? percentile(postSlice, 0.65)
      : localFootGround[apexK];

    // 1. Busca da Decolagem: recua frame a frame a partir do ápice
    const preThr = (apexK < 10 ? 0.015 : 0.038) * legLen;
    let takeoffK = apexK;
    let groundStreak = 0;
    for (let k = apexK - 1; k >= preStart; k--) {
      // Se os joelhos ainda estão flexionados (< 88% da extensão de voo) ou o quadril sobe enquanto
      // o tornozelo continua preso no chão, o atleta ainda está empurrando o solo!
      const kneesStillBent = fullPoses[k].legExt < 0.88 * flightExt;
      const stillPushing =
        kneesStillBent ||
        (k + 1 <= apexK &&
          fullPoses[k + 1].legExt - fullPoses[k].legExt > 0.035 * legLen &&
          fullPoses[k].ankleY - fullPoses[k + 1].ankleY < 0.025 * legLen);

      if (preGround - fullPoses[k].footY > preThr && !stillPushing) {
        takeoffK = k;
        groundStreak = 0;
      } else {
        groundStreak++;
        if (kneesStillBent || groundStreak >= 2 || k === 0) break;
      }
    }

    // 2. Busca do Pouso: avança frame a frame a partir do ápice
    // Primeiro frame em que a ponta do pé atinge o solo pós-pouso (dentro de 4.4% de legLen)
    // OU em que a perna começa a comprimir no impacto (joelhos dobrando no frame seguinte)
    const postThr = 0.044 * legLen;
    let landingK = Math.min(totalFrames - 1, run.b + 1);
    for (let k = apexK + 1; k <= postEnd; k++) {
      const nextK = Math.min(totalFrames - 1, k + 1);
      const reachedFloor = postGround - fullPoses[k].footY <= postThr;
      const impactCompression =
        k >= apexK + 3 &&
        postGround - fullPoses[k].footY <= 0.08 * legLen &&
        fullPoses[nextK].legExt < 0.88 * flightExt &&
        fullPoses[nextK].hipY > fullPoses[k].hipY;

      if (reachedFloor || impactCompression) {
        if (
          impactCompression ||
          postGround - fullPoses[nextK].footY <= postThr ||
          fullPoses[nextK].ankleY >= fullPoses[k].ankleY - 0.005
        ) {
          landingK = k;
          break;
        }
      }
    }

    // 2b. Refinamento por Inflexão de Velocidade + Parábola Gravitacional:
    // Recua a decolagem até o último frame com velocidade de subida contínua acima do solo (evita esperar ~2cm)
    const velMaxStep = Math.max(1, Math.round(0.03 * effFactor * fps));
    for (let step = 0; step < velMaxStep && takeoffK > preStart && takeoffK > 0; step++) {
      const prevK = takeoffK - 1;
      const kneesBent = fullPoses[prevK].legExt < 0.88 * flightExt;
      const rising = fullPoses[prevK].footY > fullPoses[takeoffK].footY + 0.0008 * legLen;
      const stillAboveFloor = preGround - fullPoses[prevK].footY > 0.008 * legLen;
      if (!kneesBent && rising && stillAboveFloor) {
        takeoffK = prevK;
      } else {
        break;
      }
    }

    // Ajusta uma parábola da gravidade nos 70% centrais do voo (longe do reflexo/contato com o chão)
    const span = landingK - takeoffK;
    if (span >= 8) {
      const pad = Math.max(2, Math.floor(span * 0.15));
      const us: number[] = [];
      const ys: number[] = [];
      for (let k = takeoffK + pad; k <= landingK - pad; k++) {
        us.push(k - apexK);
        ys.push(fullPoses[k].footY);
      }
      const roots = fitFlightParabolaRoots(us, ys, preGround - 0.004 * legLen, postGround - 0.004 * legLen);
      if (roots) {
        const paraTakeoff = Math.round(apexK + roots.uTakeoff);
        const paraLanding = Math.round(apexK + roots.uLanding);
        const maxShift = Math.max(1, Math.round(0.03 * effFactor * fps));
        if (Math.abs(paraTakeoff - takeoffK) <= maxShift && paraTakeoff >= preStart && paraTakeoff < apexK) {
          takeoffK = Math.round((takeoffK + paraTakeoff) / 2);
        }
        if (Math.abs(paraLanding - landingK) <= maxShift && paraLanding > apexK && paraLanding <= postEnd) {
          landingK = Math.round((landingK + paraLanding) / 2);
        }
      }
    }

    // 3. Validação biomecânica do salto (descarta caminhadas e cortes de câmera)
    const hipPad = Math.round(0.4 * effFactor * fps);
    const preHipSlice: number[] = [];
    for (let k = Math.max(0, takeoffK - hipPad); k <= takeoffK; k++) {
      preHipSlice.push(fullPoses[k].hipY);
    }
    const postHipSlice: number[] = [];
    for (
      let k = landingK;
      k <= Math.min(totalFrames - 1, landingK + hipPad);
      k++
    ) {
      postHipSlice.push(fullPoses[k].hipY);
    }

    const preHipMax = preHipSlice.length ? Math.max(...preHipSlice) : fullPoses[takeoffK].hipY;
    const postHipMax = postHipSlice.length ? Math.max(...postHipSlice) : fullPoses[landingK].hipY;
    const apexHip = fullPoses[apexK].hipY;
    const apexFoot = fullPoses[apexK].footY;

    const hipRisePre = preHipMax - apexHip;
    const hipFallPost = postHipMax - apexHip;
    const footRisePre = preGround - apexFoot;
    const footFallPost = postGround - apexFoot;

    const minHipRise = expectedJumps > 3 ? 0.08 : 0.1;
    const minHipFall = expectedJumps > 3 ? 0.09 : 0.12;
    const minFootDisp = expectedJumps > 3 ? 0.085 : 0.12;
    if (takeoffK > 2 && hipRisePre < minHipRise * legLen) continue;
    if (hipFallPost < minHipFall * legLen) continue;
    if (footRisePre < minFootDisp * legLen || footFallPost < minFootDisp * legLen) continue;

    const takeoffTime = takeoffK / fps;
    const landingTime = landingK / fps;
    const rawDelta = landingTime - takeoffTime;
    const finalFactor = resolveEffectiveSlowMoFactor(rawDelta, speedMode);
    const flightTimeSec = rawDelta / finalFactor;
    // A câmera lenta final é decidida depois pela física; aqui basta que ALGUM fator dê um voo humano
    // (senão um fator informado errado descartaria o salto antes da checagem)
    const plausibleUnderSomeFactor = [finalFactor, ...CANDIDATE_FACTORS].some((f) => {
      const fl = rawDelta / f;
      const h = calculateJumpHeightCm(fl);
      return fl >= 0.25 && fl <= 1.0 && h >= 8 && h <= 115;
    });
    if (!plausibleUnderSomeFactor) continue;

    const heightCm = calculateJumpHeightCm(flightTimeSec);

    if (candidates.some((c) => takeoffTime < c.landingTime && landingTime > c.takeoffTime)) {
      continue;
    }

    const confidence = Math.min(fullPoses[takeoffK].footVis, fullPoses[landingK].footVis);
    const shoulderW = median(
      fullPoses.slice(takeoffK, landingK + 1).map((p) => p.shoulderW)
    );

    candidates.push({
      id: 0,
      takeoffK,
      landingK,
      takeoffTime: Math.round(takeoffTime * 1000) / 1000,
      landingTime: Math.round(landingTime * 1000) / 1000,
      flightTimeSec: Math.round(flightTimeSec * 1000) / 1000,
      heightCm,
      confidence: Math.round(confidence * 100) / 100,
      shoulderW,
      effFactor: finalFactor,
    });
  }

  // 4. Seleção inteligente dos saltos da tomada:
  // Em vídeos em câmera lenta (factor > 1), descarta falsos positivos curtos em 1x (ex.: passos ao se afastar da câmera)
  // sempre que houver pelo menos um salto real em câmera lenta detectado.
  let selectedPool = candidates;
  if (factor > 1) {
    const slowMoCandidates = candidates.filter((c) => c.effFactor > 1);
    if (slowMoCandidates.length > 0) {
      selectedPool = slowMoCandidates;
    }
  }

  if (expectedJumps === 1 && selectedPool.length > 1) {
    // Check-in de 1 salto: escolhe o salto principal mais expressivo e confiável (evita passos/preparação)
    const bestSingle = [...selectedPool].sort((a, b) => {
      const scoreA = a.flightTimeSec * (0.55 + 0.45 * a.confidence);
      const scoreB = b.flightTimeSec * (0.55 + 0.45 * b.confidence);
      return scoreB - scoreA;
    })[0];
    selectedPool = [bestSingle];
  } else if (selectedPool.length > 3) {
    // Se o vídeo tiver um corte de câmera (ex.: 3 saltos frontais CMJ seguidos de 3 saltos laterais SJ),
    // agrupa por cena contínua (mesma orientação corporal shoulderW) para nunca misturar cenas diferentes!
    const scenes: CandidateJump[][] = [];
    for (const c of selectedPool) {
      const lastScene = scenes[scenes.length - 1];
      if (!lastScene) {
        scenes.push([c]);
      } else {
        const sceneShoulder = median(lastScene.map((x) => x.shoulderW));
        // Mudança brusca na largura aparente dos ombros (> 0.10) indica corte de câmera (frontal <-> lateral)
        if (Math.abs(c.shoulderW - sceneShoulder) > 0.1) {
          scenes.push([c]);
        } else {
          lastScene.push(c);
        }
      }
    }

    const validScenes = scenes.filter((sc) => sc.length >= 3);
    if (validScenes.length >= 2) {
      selectedPool = jumpType === 'SJ' ? validScenes[1] : validScenes[0];
    } else if (validScenes.length === 1) {
      selectedPool = validScenes[0];
    }
  }

  // Descarta apenas pequenos saltitos de desequilíbrio (< 65% da mediana dos maiores da tomada)
  // e preserva a ordem cronológica exata dos saltos reais (até expectedJumps)!
  if (expectedJumps > 1 && selectedPool.length > expectedJumps) {
    const topSorted = [...selectedPool]
      .sort((a, b) => b.flightTimeSec - a.flightTimeSec)
      .slice(0, expectedJumps);
    const refFlight = median(topSorted.map((j) => j.flightTimeSec));
    const filtered = selectedPool.filter((j) => j.flightTimeSec >= 0.65 * refFlight);
    selectedPool =
      filtered.length >= expectedJumps ? filtered.slice(0, expectedJumps) : topSorted;
  }

  // 5. Refinamento Subpixel por Rastreamento da Ponta da Sola (NCC em resolução nativa):
  // Mede o deslocamento vertical real de cada pé em relação ao repouso, imune a sombras e reflexos no piso.
  mark('refino_bordas');
  const finalSelection = [...selectedPool]
    .slice(0, Math.max(1, expectedJumps))
    .sort((a, b) => a.takeoffTime - b.takeoffTime);

  const soleTrackedSet = new Set<number>();

  if (finalSelection.length > 0 && vW > 0 && vH > 0) {
    const roiCanvas = document.createElement('canvas');
    const roiCtx = roiCanvas.getContext('2d', { willReadFrequently: true });

    if (roiCtx) {
      for (let jIdx = 0; jIdx < finalSelection.length; jIdx++) {
        const j = finalSelection[jIdx];
        const realFps = fps * j.effFactor;
        const nearStart = Math.max(0, j.takeoffK - Math.round(0.25 * realFps));
        const nearEnd = Math.min(fullPoses.length - 1, j.landingK + Math.round(0.25 * realFps));
        const goodNear = fullPoses
          .slice(nearStart, nearEnd + 1)
          .filter((p) => p.footVis >= 0.5);
        const fX = goodNear.length
          ? median(goodNear.map((p) => p.footX))
          : fullPoses[j.takeoffK].footX;
        const floorY = goodNear.length
          ? Math.max(...goodNear.map((p) => p.footY))
          : Math.max(fullPoses[j.takeoffK].footY, fullPoses[j.landingK].footY);
        const legPx = legLen * vH;

        const sx = Math.max(0, Math.floor((fX - 0.32) * vW));
        const sw = Math.min(vW - sx, Math.ceil(0.64 * vW));
        const sy = Math.max(0, Math.floor((floorY - 0.65 * legLen) * vH));
        const sh = Math.min(vH - sy, Math.ceil(0.8 * legLen * vH));
        if (sw < 40 || sh < 40) continue;
        roiCanvas.width = sw;
        roiCanvas.height = sh;

        const grayCache = new Map<number, { g: Float32Array; rgb: Uint8ClampedArray }>();
        const grab = async (k: number) => {
          const kk = Math.max(0, Math.min(totalFrames - 1, k));
          const hit = grayCache.get(kk);
          if (hit) return hit;
          await seekFrame(kk);
          roiCtx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
          const rgb = roiCtx.getImageData(0, 0, sw, sh).data;
          const g = new Float32Array(sw * sh);
          for (let i = 0; i < g.length; i++) {
            const p = i * 4;
            g[i] = rgb[p] * 0.299 + rgb[p + 1] * 0.587 + rgb[p + 2] * 0.114;
          }
          const out = { g, rgb };
          grayCache.set(kk, out);
          return out;
        };

        const PH = Math.max(10, Math.round(0.05 * legPx));
        const PO = Math.max(2, Math.round(0.007 * legPx));
        const HW = Math.min(Math.floor(sw / 6), Math.max(14, Math.round(0.064 * legPx)));
        const SY = Math.min(
          Math.max(14, Math.round(0.14 * legPx)),
          Math.max(10, Math.round((0.035 * legPx * 240) / realFps))
        );
        const SX = Math.min(18, Math.max(6, Math.round(0.018 * legPx)));
        const jumpSpan = Math.max(4, j.landingK - j.takeoffK);
        const win = Math.max(8, Math.min(Math.round(0.15 * realFps), Math.max(8, Math.round(jumpSpan * 0.75))));
        const refOff = Math.max(6, Math.min(Math.round(0.08 * realFps), Math.max(6, Math.round(jumpSpan * 0.6))));

        const midK = Math.round((j.takeoffK + j.landingK) / 2);
        const bg = await grab(midK);

        const toeBox = (frame: { rgb: Uint8ClampedArray }, x0: number, x1: number, maxY: number) => {
          const toeScanMaxY = Math.min(sh - 1, Math.max(PH + PO + 4, maxY));
          const rowsCnt = new Int32Array(sh);
          let p99: number[] = [];
          for (let y = 0; y <= toeScanMaxY; y += 2) {
            for (let x = x0; x < x1; x += 2) {
              const p = (y * sw + x) * 4;
              const d = Math.max(
                Math.abs(frame.rgb[p] - bg.rgb[p]),
                Math.abs(frame.rgb[p + 1] - bg.rgb[p + 1]),
                Math.abs(frame.rgb[p + 2] - bg.rgb[p + 2])
              );
              p99.push(d);
            }
          }
          p99.sort((a, b) => a - b);
          const thr = Math.max(40, Math.min(100, 0.55 * (p99[Math.floor(p99.length * 0.99)] || 0)));
          p99 = [];
          for (let y = 0; y <= toeScanMaxY; y++) {
            let c = 0;
            for (let x = x0; x < x1; x++) {
              const p = (y * sw + x) * 4;
              const d = Math.max(
                Math.abs(frame.rgb[p] - bg.rgb[p]),
                Math.abs(frame.rgb[p + 1] - bg.rgb[p + 1]),
                Math.abs(frame.rgb[p + 2] - bg.rgb[p + 2])
              );
              if (d > thr) c++;
            }
            rowsCnt[y] = c;
          }
          const minRun = Math.max(8, Math.round(0.025 * legPx));
          let yb = -1;
          let run = 0;
          for (let y = toeScanMaxY; y >= 0; y--) {
            if (rowsCnt[y] >= 6) {
              run++;
              if (run >= minRun) {
                yb = y + minRun - 1;
                break;
              }
            } else {
              run = 0;
            }
          }
          if (yb < PH + PO + 2) return null;
          const cols: number[] = [];
          for (let x = x0; x < x1; x++) {
            for (let y = Math.max(0, yb - 4); y <= yb; y++) {
              const p = (y * sw + x) * 4;
              const d = Math.max(
                Math.abs(frame.rgb[p] - bg.rgb[p]),
                Math.abs(frame.rgb[p + 1] - bg.rgb[p + 1]),
                Math.abs(frame.rgb[p + 2] - bg.rgb[p + 2])
              );
              if (d > thr) {
                cols.push(x);
                break;
              }
            }
          }
          if (!cols.length) return null;
          return { yb, cx: median(cols) };
        };

        const matchPatch = (
          prev: Float32Array,
          cur: Float32Array,
          py: number,
          px: number,
          pw: number
        ): { y: number; x: number; score: number } => {
          const n = PH * pw;
          let mT = 0;
          for (let r = 0; r < PH; r++) for (let c = 0; c < pw; c++) mT += prev[(py + r) * sw + px + c];
          mT /= n;
          let vT = 0;
          for (let r = 0; r < PH; r++)
            for (let c = 0; c < pw; c++) {
              const t = prev[(py + r) * sw + px + c] - mT;
              vT += t * t;
            }
          const nyRange = 2 * SY + 1;
          const nxRange = 2 * SX + 1;
          const scores = new Float32Array(nyRange * nxRange).fill(-2);
          let best = -2;
          let bi = SY;
          let bj = SX;
          for (let dy = -SY; dy <= SY; dy++) {
            const y0 = py + dy;
            if (y0 < 0 || y0 + PH > sh) continue;
            for (let dx = -SX; dx <= SX; dx++) {
              const x0 = px + dx;
              if (x0 < 0 || x0 + pw > sw) continue;
              let mI = 0;
              for (let r = 0; r < PH; r++) {
                const off = (y0 + r) * sw + x0;
                for (let c = 0; c < pw; c++) mI += cur[off + c];
              }
              mI /= n;
              let cov = 0;
              let vI = 0;
              for (let r = 0; r < PH; r++) {
                const offI = (y0 + r) * sw + x0;
                const offT = (py + r) * sw + px;
                for (let c = 0; c < pw; c++) {
                  const iv = cur[offI + c] - mI;
                  cov += iv * (prev[offT + c] - mT);
                  vI += iv * iv;
                }
              }
              const s = vT > 0 && vI > 0 ? cov / Math.sqrt(vT * vI) : -1;
              const ii = (dy + SY) * nxRange + (dx + SX);
              scores[ii] = s;
              if (s > best) {
                best = s;
                bi = dy + SY;
                bj = dx + SX;
              }
            }
          }
          const at = (i: number, jx: number) =>
            i < 0 || i >= nyRange || jx < 0 || jx >= nxRange ? NaN : scores[i * nxRange + jx];
          const parab = (a: number, b: number, c: number) => {
            const den = a - 2 * b + c;
            return !isFinite(den) || Math.abs(den) < 1e-9 || a < -1.5 || c < -1.5 ? 0 : (0.5 * (a - c)) / den;
          };
          const fy = parab(at(bi - 1, bj), at(bi, bj), at(bi + 1, bj));
          const fx = parab(at(bi, bj - 1), at(bi, bj), at(bi, bj + 1));
          return { y: py + bi - SY + fy, x: px + bj - SX + fx, score: best };
        };

        const trackFoot = async (kref: number, ks: number[], yb: number, cx: number) => {
          const pw = 2 * HW;
          const y0 = yb - PO - PH;
          const x0 = Math.round(cx) - HW;
          if (y0 < 0 || x0 < 0 || x0 + pw > sw) return null;
          // Carrega a janela inteira em ordem CRESCENTE antes de rastrear: voltar quadro a quadro
          // obriga o celular a redecodificar desde o último quadro-chave a cada passo (muito lento
          // em vídeo 240 fps do iPhone). Depois o rastreamento para trás só lê do cache.
          const ordered = Array.from(new Set([...ks, kref])).sort((a, b) => a - b);
          for (const k of ordered) await grab(k);
          const disp = new Map<number, number>();
          disp.set(kref, 0);
          const back = ks.filter((k) => k < kref).sort((a, b) => b - a);
          const fwd = ks.filter((k) => k > kref).sort((a, b) => a - b);
          let lowScore = 0;
          for (const seq of [back, fwd]) {
            let prevK = kref;
            let cy = y0;
            let cxx = x0;
            for (const k of seq) {
              const prev = (await grab(prevK)).g;
              const cur = (await grab(k)).g;
              const py = Math.round(cy);
              const px = Math.round(cxx);
              if (py < 0 || py + PH > sh || px < 0 || px + pw > sw) break;
              const m = matchPatch(prev, cur, py, px, pw);
              if (m.score < 0.3) lowScore++;
              cy = cy + (m.y - py);
              cxx = cxx + (m.x - px);
              prevK = k;
              disp.set(k, cy - y0);
            }
          }
          if (disp.size < 5 || lowScore > disp.size * 0.5) return null;
          const validKs = ks.filter((k) => disp.has(k));
          return { validKs, arr: validKs.map((k) => disp.get(k)!) };
        };

        const halves: [number, number][] = [
          [0, Math.floor(sw / 2)],
          [Math.floor(sw / 2), sw],
        ];

        const detectEvent = async (kind: 'takeoff' | 'landing', kr: number) => {
          const kref = Math.max(
            0,
            Math.min(totalFrames - 1, kind === 'landing' ? kr + refOff : kr - refOff)
          );
          const kStart = kind === 'landing' ? Math.max(midK, kr - win) : Math.max(0, kr - win);
          const kEnd =
            kind === 'takeoff' ? Math.min(midK, kr + win) : Math.min(totalFrames - 1, kr + win);
          const ks: number[] = [];
          for (let k = kStart; k <= kEnd; k++) ks.push(k);
          if (ks.length < 6) return null;
          const refFrame = await grab(kref);
          const refPose = fullPoses[kref];
          const refFootY = refPose && refPose.footVis >= 0.5 ? refPose.footY : floorY;
          const refFootRow = Math.round(refFootY * vH - sy);
          const maxY = refFootRow + Math.round(0.04 * legPx);
          const perFoot: number[] = [];
          for (const [hx0, hx1] of halves) {
            const box = toeBox(refFrame, hx0, hx1, maxY);
            if (!box) continue;
            const tracked = await trackFoot(kref, ks, box.yb, box.cx);
            if (!tracked) continue;
            const { validKs, arr } = tracked;
            const minV = Math.min(...arr);
            if (minV > -0.03 * legPx) continue;
            const minI = arr.indexOf(minV);
            const dv: number[] = [];
            for (let i = 1; i < arr.length; i++) dv.push(arr[i] - arr[i - 1]);

            if (realFps >= 90 && arr.length >= 12) {
              const minBallisticVb = Math.max(1.5, (0.004 * legPx * 240) / realFps);
              // Quebra de velocidade balística: imune a elevação/queda de calcanhar descalço
              if (kind === 'landing') {
                const airDv = dv.filter(
                  (v, i) => i >= minI && arr[i] < 0.35 * minV && v > 0.5
                );
                if (!airDv.length) continue;
                const vb = median(airDv);
                if (vb < minBallisticVb) continue;
                let found = -1;
                for (let i = minI; i < dv.length - 1; i++) {
                  if (arr[i] > 0.5 * minV && dv[i] < 0.5 * vb && dv[i + 1] < 0.5 * vb) {
                    found = validKs[i];
                    break;
                  }
                }
                if (found < 0) {
                  const thr = -0.45 * vb;
                  for (let i = minI; i < arr.length; i++) {
                    if (arr[i] >= thr) {
                      found = validKs[i];
                      break;
                    }
                  }
                }
                if (found >= 0) perFoot.push(found);
              } else {
                const refIdx = Math.max(0, validKs.indexOf(kref));
                const airDv = dv
                  .map((v, i) => ({ v: -v, i }))
                  .filter(({ v, i }) => i < minI && arr[i + 1] < 0.35 * minV && v > 0.5)
                  .map(({ v }) => v);
                if (!airDv.length) continue;
                const vb = median(airDv);
                if (vb < minBallisticVb) continue;
                let found = -1;
                for (let i = minI - 1; i >= refIdx; i--) {
                  if (arr[i] > 0.5 * minV && -dv[i] < 0.65 * vb) {
                    found = validKs[Math.min(validKs.length - 1, i + 1)];
                    break;
                  }
                }
                if (found < 0) {
                  const thr = -1.0 * vb;
                  for (let i = refIdx; i < arr.length; i++) {
                    if (arr[i] < thr) {
                      found = validKs[i];
                      break;
                    }
                  }
                }
                if (found >= 0) perFoot.push(found);
              }
            } else {
              const vel: number[] = [];
              for (let i = 1; i < arr.length; i++) {
                if (arr[i] < 0.4 * minV) vel.push(Math.abs(arr[i] - arr[i - 1]));
              }
              const vb = vel.length ? median(vel) : 5;
              if (kind === 'landing') {
                const thr = -0.45 * vb;
                let found = -1;
                for (let i = minI; i < arr.length; i++) {
                  if (arr[i] >= thr) {
                    found = validKs[i];
                    break;
                  }
                }
                if (found >= 0) perFoot.push(found);
              } else {
                const thr = -1.0 * vb;
                const refIdx = Math.max(0, validKs.indexOf(kref));
                let found = -1;
                for (let i = refIdx; i < arr.length; i++) {
                  if (arr[i] < thr) {
                    found = validKs[i];
                    break;
                  }
                }
                if (found >= 0) perFoot.push(found);
              }
            }
          }
          if (!perFoot.length) return null;
          return kind === 'landing' ? Math.min(...perFoot) : Math.max(...perFoot);
        };

        const newT = await detectEvent('takeoff', j.takeoffK);
        const newL = await detectEvent('landing', j.landingK);
        const tK = newT ?? j.takeoffK;
        const lK = newL ?? j.landingK;
        const newFlight = (lK - tK) / fps / j.effFactor;
        if ((newT !== null || newL !== null) && newFlight >= 0.25 && newFlight <= 1.0) {
          j.takeoffK = tK;
          j.landingK = lK;
          j.takeoffTime = Math.round((tK / fps) * 1000) / 1000;
          j.landingTime = Math.round((lK / fps) * 1000) / 1000;
          j.flightTimeSec = Math.round(newFlight * 1000) / 1000;
          j.heightCm = calculateJumpHeightCm(newFlight);
          if (newT !== null && newL !== null) {
            soleTrackedSet.add(jIdx);
            j.confidence = Math.max(j.confidence, 0.97);
          }
        }
        grayCache.clear();
      }
    }
  }

  mark('rastreio_sola');
  const soleTracked = finalSelection.length > 0 && soleTrackedSet.size === finalSelection.length;

  // 6. Refinamento por IA de Visão Multimodal (usado como fallback apenas nos saltos não cobertos pelo rastreamento subpixel)
  let visionRefined = false;
  const supabaseUrl =
    process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://beqonvotausteldwvhyz.supabase.co';
  const supabaseAnonKey =
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
    'sb_publishable_VHxOSFJSFokTK83Dc3nJxg__9GuWu44';

  // A função de IA exige o login do atleta (assinante); sem login ela recusa
  const userAccessToken = await SubscriptionService.getAccessToken();

  if (!soleTracked && userAccessToken && supabaseUrl && supabaseAnonKey && finalSelection.length > 0 && vW > 0 && vH > 0) {
    try {
      const cols = 4;
      const rows = 4;
      const stripCanvas = document.createElement('canvas');
      const sCtx = stripCanvas.getContext('2d');

      if (sCtx) {
        interface StripPayload {
          jumpIndex: number;
          kind: 'takeoff' | 'landing';
          imageBase64: string;
          frameCount: number;
          frameMap: number[];
        }

        const endpoint = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/analyze-jump-frames`;

        const buildAndRefinePass = async (
          passMode: 'coarse' | 'fine',
          tileW: number,
          tileH: number,
          jpegQuality: number
        ): Promise<number> => {
          stripCanvas.width = cols * tileW;
          stripCanvas.height = rows * tileH;
          const strips: StripPayload[] = [];

          for (let idx = 0; idx < finalSelection.length; idx++) {
            if (soleTrackedSet.has(idx)) continue;
            const j = finalSelection[idx];
            const fX = fullPoses[j.takeoffK].footX;
            const floorY = Math.max(fullPoses[j.takeoffK].footY, fullPoses[j.landingK].footY);

            const events: Array<{ kind: 'takeoff' | 'landing'; centerK: number }> = [
              { kind: 'takeoff', centerK: j.takeoffK },
              { kind: 'landing', centerK: j.landingK },
            ];

            for (const ev of events) {
              const stepFrames =
                passMode === 'coarse'
                  ? Math.max(1, Math.round((j.effFactor * fps) / 60))
                  : Math.max(1, Math.round((j.effFactor * fps) / 240));
              const preTiles = passMode === 'coarse' ? 7 : 9;
              const startK = Math.max(0, ev.centerK - preTiles * stepFrames);
              const frameMap: number[] = [];
              for (let i = 0; i < 16; i++) {
                frameMap.push(Math.min(totalFrames - 1, startK + i * stepFrames));
              }

              // Recorte em alta definição diretamente ao redor dos pés e linha do chão
              const sx = Math.max(0, Math.floor((fX - 0.21) * vW));
              const sw = Math.min(vW - sx, Math.max(40, Math.ceil(0.42 * vW)));
              const sy = Math.max(0, Math.floor((floorY - 0.26 * legLen) * vH));
              const sh = Math.min(vH - sy, Math.max(40, Math.ceil(0.42 * legLen * vH)));

              sCtx.fillStyle = '#000000';
              sCtx.fillRect(0, 0, stripCanvas.width, stripCanvas.height);

              for (let i = 0; i < frameMap.length; i++) {
                await seekFrame(frameMap[i]);
                const col = i % cols;
                const row = Math.floor(i / cols);
                const dx = col * tileW;
                const dy = row * tileH;
                sCtx.drawImage(video, sx, sy, sw, sh, dx, dy, tileW, tileH);

                // Rótulo nítido F0..F15 no canto superior esquerdo de cada quadro
                sCtx.fillStyle = 'rgba(0, 0, 0, 0.8)';
                sCtx.fillRect(dx + 5, dy + 5, 42, 22);
                sCtx.fillStyle = '#FACC15';
                sCtx.font = 'bold 14px sans-serif';
                sCtx.fillText(`F${i}`, dx + 10, dy + 21);
              }

              const dataUrl = stripCanvas.toDataURL('image/jpeg', jpegQuality);
              const imageBase64 = dataUrl.split(',')[1] || '';
              if (imageBase64) {
                strips.push({
                  jumpIndex: idx,
                  kind: ev.kind,
                  imageBase64,
                  frameCount: frameMap.length,
                  frameMap,
                });
              }
            }
          }

          if (strips.length === 0) return 0;

          const jumpIndices = Array.from(new Set(strips.map((s) => s.jumpIndex)));
          const callForJump = async (jIdx: number) => {
            const jumpStrips = strips.filter((s) => s.jumpIndex === jIdx);
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 25000);
            try {
              const resp = await fetch(endpoint, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${userAccessToken}`,
                  apikey: supabaseAnonKey,
                },
                body: JSON.stringify({
                  strips: jumpStrips.map(({ jumpIndex, kind, imageBase64, frameCount }) => ({
                    jumpIndex,
                    kind,
                    imageBase64,
                    frameCount,
                  })),
                }),
                signal: controller.signal,
              });
              clearTimeout(timeoutId);
              if (!resp.ok) return [];
              const json = await resp.json();
              return Array.isArray(json?.results) ? json.results : [];
            } catch {
              clearTimeout(timeoutId);
              return [];
            }
          };

          const allResults = (await Promise.all(jumpIndices.map(callForJump))).flat();
          let appliedCount = 0;

          for (const r of allResults) {
            const strip = strips.find(
              (s) => s.jumpIndex === r.jumpIndex && s.kind === r.kind
            );
            const j = finalSelection[r.jumpIndex];
            if (!strip || !j) continue;
            const fi = Math.max(0, Math.min(strip.frameMap.length - 1, Math.round(r.frameIndex)));
            const chosenK = strip.frameMap[fi];
            if (r.kind === 'takeoff') {
              j.takeoffK = chosenK;
            } else {
              j.landingK = chosenK;
            }
            appliedCount++;
          }

          return appliedCount;
        };

        // Estágio 1 (Grosso): ~266ms de janela (passo de 4 frames em 240fps) para garantir que o frame real esteja dentro
        const coarseApplied = await buildAndRefinePass('coarse', 320, 240, 0.88);
        // Estágio 2 (Fino): passo de 1 frame em alta resolução (340x255 por quadro) ao redor do ponto encontrado
        const fineApplied = await buildAndRefinePass('fine', 340, 255, 0.9);

        if (coarseApplied > 0 || fineApplied > 0) {
          visionRefined = true;
          for (const j of finalSelection) {
            if (j.landingK > j.takeoffK) {
              const t0 = j.takeoffK / fps;
              const t1 = j.landingK / fps;
              const fl = (t1 - t0) / j.effFactor;
              if (fl >= 0.25 && fl <= 1.0) {
                j.takeoffTime = Math.round(t0 * 1000) / 1000;
                j.landingTime = Math.round(t1 * 1000) / 1000;
                j.flightTimeSec = Math.round(fl * 1000) / 1000;
                j.heightCm = calculateJumpHeightCm(fl);
                j.confidence = Math.max(j.confidence, 0.95);
              }
            }
          }
        }
      }
    } catch {
      // Fallback silencioso para o resultado local se estiver offline ou sem Edge Function
    }
  }

  mark('ia_servidor');
  const jumps: DetectedJump[] = finalSelection.map((j, i) => {
    // Altura final pela velocidade de decolagem (parábola do quadril), com o tempo de voo como reserva
    const tkK = Math.round(j.takeoffTime * fps);
    const lnK = Math.round(j.landingTime * fps);
    const fit = fitHipParabola(poses, tkK, lnK, legLen);
    // Câmera lenta decidida pela física (gravidade), com a duração/escolha do atleta como palpite
    const phys = resolveSlowMoFactorByPhysics(fit, fps, legLen, j.landingTime - j.takeoffTime, j.effFactor || 1);
    const factor = phys.factor;
    const apexOk = fit && (phys.source === 'physics_confirmed' || phys.source === 'physics_corrected');
    const apexTime = apexOk ? Math.round((fit!.apexK / fps) * 10000) / 10000 : undefined;
    const resolved = resolveJumpHeight(j.takeoffTime, j.landingTime, apexTime, factor);
    const flightTimeSec = Math.round(((j.landingTime - j.takeoffTime) / factor) * 1000) / 1000;
    return {
      id: i + 1,
      takeoffTime: j.takeoffTime,
      landingTime: j.landingTime,
      flightTimeSec,
      heightCm: resolved.heightCm,
      apexTime,
      flightHeightCm: calculateJumpHeightCm(flightTimeSec),
      heightMethod: resolved.method,
      slowMoFactor: factor,
      factorSource: phys.source,
      legMeters: phys.legMeters != null ? Math.round(phys.legMeters * 100) / 100 : undefined,
      confidence: j.confidence,
    };
  });

  const maxRawDelta = finalSelection.reduce(
    (m, j) => Math.max(m, j.landingTime - j.takeoffTime),
    0
  );
  const detectedFactor =
    finalSelection.length > 0
      ? resolveEffectiveSlowMoFactor(maxRawDelta, speedMode)
      : factor;

  const goodFootPoses = validPoses.filter((p) => p.footVis >= 0.5);
  const footPool = goodFootPoses.length >= 5 ? goodFootPoses : validPoses;
  const sortedFootYs = footPool.map((p) => p.footY).sort((a, b) => a - b);
  const p90FootY = sortedFootYs.length
    ? sortedFootYs[Math.min(sortedFootYs.length - 1, Math.floor(sortedFootYs.length * 0.9))]
    : 0.8;
  const footFocus = footPool.length
    ? {
        x: Math.round(Math.max(0.15, Math.min(0.85, median(footPool.map((p) => p.footX)))) * 1000) / 1000,
        y: Math.round(Math.max(0.55, Math.min(0.96, p90FootY)) * 1000) / 1000,
      }
    : { x: 0.5, y: 0.8 };

  if (onProgress) onProgress(100);
  cleanup();
  const diagnostics = buildDiagnostics();
  if (typeof console !== 'undefined') console.info('[VertiCam] análise do vídeo', diagnostics);
  return { duration, fps, detectedFactor, footFocus, soleTracked, visionRefined, jumps, error: null, diagnostics };
}
