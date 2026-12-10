/**
 * VertiCam — Motor de detecção de saltos AO VIVO (câmera do navegador, ~60 fps).
 *
 * Diferenças para o detector antigo da LiveWorkoutCamera:
 *  - Usa o horário REAL de cada quadro (requestVideoFrameCallback: captureTime/mediaTime),
 *    não o horário em que o JavaScript conseguiu processar o quadro.
 *  - Decolagem e pouso são INTERPOLADOS entre dois quadros (cruzamento de um limiar de altura do pé),
 *    o que reduz o erro de "1 quadro inteiro" (16,7 ms a 60 fps).
 *  - Guarda um recorte dos pés de cada quadro em volta da decolagem e do pouso, para o atleta
 *    conferir e calibrar a câmera depois da série (sem precisar gravar vídeo).
 */

export type LiveTrackingState = 'loading' | 'no_body' | 'calibrating' | 'armed' | 'air';

export interface LiveJumpFrame {
  /** Horário do quadro (ms, relógio da câmera). */
  t: number;
  /** Altura dos DOIS pés acima do chão, em fração do comprimento da perna (min dos dois pés). */
  lift: number;
  canvas: HTMLCanvasElement;
}

export interface LiveJump {
  id: number;
  /** Decolagem/pouso interpolados (ms), ANTES de aplicar a calibragem do atleta. */
  rawTakeoffMs: number;
  rawLandingMs: number;
  /**
   * Ápice do quadril (ms) pela parábola do voo — base da altura pela VELOCIDADE DE DECOLAGEM,
   * o mesmo método da avaliação oficial. null quando a curva não ficou confiável.
   */
  rawApexMs: number | null;
  /** Quadros recortados em volta do salto (do chão antes da decolagem ao chão depois do pouso). */
  frames: LiveJumpFrame[];
  /** Índice (em frames) do 1º quadro com os pés no ar. */
  takeoffIdx: number;
  /** Índice (em frames) do 1º quadro com o pé de volta no chão. */
  landingIdx: number;
  /** Altura da linha do chão dentro do recorte (0 = topo, 1 = base), para desenhar na conferência. */
  groundFrac: number;
}

/** Limiar de "pé no ar" (fração da perna) usado na interpolação e na conferência. */
export const AIR_LIFT_THRESHOLD = 0.025;

const RING_CAPACITY = 100; // ~1,6 s a 60 fps (voo máximo ~1,0 s + margem)
const PRE_FRAMES = 6;
const POST_FRAMES = 8;
const CROP_W = 240;
const CROP_H = 192;

interface RingFrame {
  t: number;
  lift: number;
  /** Altura do quadril acima da posição de pé (fração da perna); NaN sem corpo. */
  hip: number;
  canvas: HTMLCanvasElement | null;
}

interface EngineCallbacks {
  onState?: (state: LiveTrackingState) => void;
  onJump?: (jump: LiveJump) => void;
}

function makeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CROP_W;
  c.height = CROP_H;
  return c;
}

export class LiveJumpEngine {
  private cb: EngineCallbacks;
  private state: LiveTrackingState = 'loading';
  private nextId = 1;

  // Calibração do chão (corpo parado de pé)
  private calibrated = false;
  private stableFrames = 0;
  private groundFootY: number | null = null;
  private groundHipY: number | null = null;
  private standingLegExt: number | null = null;
  private footX = 0.5;
  private prevFootY: number | null = null;
  private prevHipY: number | null = null;
  private noBodyFrames = 0;
  private stillFrames = 0;
  private prevLowestFootY: number | null = null;

  // Recorte dos pés (px do vídeo), fixo após a calibração
  private crop: { sx: number; sy: number; sw: number; sh: number } | null = null;
  private videoH = 1;

  // Estado do salto
  private inAir = false;
  private pendingTakeoffFrames = 0;
  private takeoffSeq = -1;
  private cooldownUntil = 0;
  private peakFootLift = 0;
  private peakHipLift = 0;

  // Anel de quadros recentes
  private ring: RingFrame[] = [];
  private seq = 0; // número do próximo quadro
  private pool: HTMLCanvasElement[] = [];

  // Salto aguardando quadros pós-pouso para fechar a janela de conferência
  private pending: { landingSeq: number; takeoffSeq: number; framesLeft: number } | null = null;

  constructor(cb: EngineCallbacks) {
    this.cb = cb;
  }

  getState(): LiveTrackingState {
    return this.state;
  }

  private setState(next: LiveTrackingState) {
    if (this.state !== next) {
      this.state = next;
      this.cb.onState?.(next);
    }
  }

  /** Zera o chão e o salto em andamento (ex.: atleta saiu do quadro). Mantém o anel. */
  resetCalibration() {
    this.calibrated = false;
    this.stableFrames = 0;
    this.groundFootY = null;
    this.groundHipY = null;
    this.standingLegExt = null;
    this.prevFootY = null;
    this.prevHipY = null;
    this.crop = null;
    this.inAir = false;
    this.pendingTakeoffFrames = 0;
    this.pending = null;
  }

  /** Libera os buffers de imagem do anel. */
  dispose() {
    for (const f of this.ring) {
      if (f.canvas) {
        f.canvas.width = 0;
        f.canvas.height = 0;
      }
    }
    for (const c of this.pool) {
      c.width = 0;
      c.height = 0;
    }
    this.ring = [];
    this.pool = [];
  }

  private pushFrame(t: number, lift: number, video: HTMLVideoElement | null, hip: number = NaN) {
    let canvas: HTMLCanvasElement | null = null;
    if (this.crop && video) {
      canvas = this.pool.pop() || makeCanvas();
      const ctx = canvas.getContext('2d');
      if (ctx) {
        try {
          ctx.drawImage(video, this.crop.sx, this.crop.sy, this.crop.sw, this.crop.sh, 0, 0, CROP_W, CROP_H);
        } catch {
          // quadro indisponível: mantém o canvas anterior
        }
      }
    }
    this.ring.push({ t, lift, hip, canvas });
    this.seq++;
    while (this.ring.length > RING_CAPACITY) {
      const old = this.ring.shift();
      if (old && old.canvas) this.pool.push(old.canvas);
    }
  }

  /** Quadro do anel pelo número de sequência (ou null se já saiu do anel). */
  private atSeq(s: number): RingFrame | null {
    const firstSeq = this.seq - this.ring.length;
    const i = s - firstSeq;
    return i >= 0 && i < this.ring.length ? this.ring[i] : null;
  }

  private computeCrop(video: HTMLVideoElement, legExt: number) {
    const vw = video.videoWidth || 1;
    const vh = video.videoHeight || 1;
    this.videoH = vh;
    const gy = this.groundFootY ?? 0.9;
    const sh = Math.max(40, Math.min(vh, 0.8 * legExt * vh));
    const sw = Math.max(40, Math.min(vw, sh * (CROP_W / CROP_H)));
    const sx = Math.max(0, Math.min(vw - sw, this.footX * vw - sw / 2));
    const sy = Math.max(0, Math.min(vh - sh, (gy - 0.6 * legExt) * vh));
    this.crop = { sx, sy, sw, sh };
  }

  /**
   * Processa um quadro: `lm` = 33 pontos do MediaPipe Pose (ou null), `t` = horário do quadro em ms.
   * Retorna a linha do chão e os pés (coordenadas normalizadas) para o desenho sobre a câmera.
   */
  process(
    lm: any[] | null,
    t: number,
    video: HTMLVideoElement | null
  ): { groundY: number | null; feet: { x: number; y: number }[]; inAir: boolean } {
    const vis = (p: any) => (p && typeof p.visibility === 'number' ? p.visibility : 0);
    const inFrame = (p: any) => Boolean(p && p.x >= 0.02 && p.x <= 0.98 && p.y >= 0.02 && p.y <= 0.99);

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

    const hipsOk = vis(lHip) >= 0.5 && vis(rHip) >= 0.5 && inFrame(lHip) && inFrame(rHip);
    const kneesOk = vis(lKnee) >= 0.45 && vis(rKnee) >= 0.45;
    const feetOk =
      Math.max(vis(lAnkle), vis(lHeel), vis(lToe)) >= 0.45 &&
      Math.max(vis(rAnkle), vis(rHeel), vis(rToe)) >= 0.45 &&
      inFrame(lAnkle) &&
      inFrame(rAnkle);
    const hipY = hipsOk ? (lHip.y + rHip.y) / 2 : 0;
    const ankleY = feetOk ? (lAnkle.y + rAnkle.y) / 2 : 0;
    const legExt = ankleY - hipY;
    const fullBody = Boolean(lm) && hipsOk && kneesOk && feetOk && legExt >= 0.14;

    if (!fullBody) {
      // Tolera falhas curtas da IA (~0,15 s) e o atleta saindo parcialmente do quadro no ar;
      // só exige nova calibração do chão quando o corpo some de verdade.
      this.noBodyFrames++;
      this.pushFrame(t, this.inAir ? 1 : 0, video);
      if (this.pending) {
        this.pending.framesLeft--;
        if (this.pending.framesLeft <= 0) this.finalizeJump();
      }
      if (!this.inAir && this.noBodyFrames >= 9) {
        if (this.pending) this.finalizeJump();
        this.resetCalibration();
        this.setState('no_body');
      }
      return { groundY: this.calibrated ? this.groundFootY : null, feet: [], inAir: this.inAir };
    }
    this.noBodyFrames = 0;

    const leftFootY = Math.max(lAnkle.y, lHeel?.y ?? lAnkle.y, lToe?.y ?? lAnkle.y);
    const rightFootY = Math.max(rAnkle.y, rHeel?.y ?? rAnkle.y, rToe?.y ?? rAnkle.y);
    const lowestFootY = Math.max(leftFootY, rightFootY);
    const avgFootY = (leftFootY + rightFootY) / 2;
    const feet = [
      { x: lAnkle.x, y: leftFootY },
      { x: rAnkle.x, y: rightFootY },
    ];

    // ── Calibração do chão: ~0,3 s parado de pé ──
    if (!this.calibrated) {
      const feetLevel = Math.abs(leftFootY - rightFootY) < 0.09 * legExt;
      const smallFoot = this.prevFootY === null || Math.abs(avgFootY - this.prevFootY) < 0.022 * legExt;
      const smallHip = this.prevHipY === null || Math.abs(hipY - this.prevHipY) < 0.022 * legExt;
      if (feetLevel && smallFoot && smallHip) {
        this.stableFrames++;
        this.groundFootY = this.groundFootY === null ? lowestFootY : this.groundFootY * 0.8 + lowestFootY * 0.2;
        this.groundHipY = this.groundHipY === null ? hipY : this.groundHipY * 0.8 + hipY * 0.2;
        this.standingLegExt = this.standingLegExt === null ? legExt : this.standingLegExt * 0.8 + legExt * 0.2;
        this.footX = (lAnkle.x + rAnkle.x) / 2;
        if (this.stableFrames >= 18) {
          this.calibrated = true;
          this.cooldownUntil = t + 250;
          if (video) this.computeCrop(video, this.standingLegExt);
          this.setState('armed');
        } else {
          this.setState('calibrating');
        }
      } else {
        this.stableFrames = Math.max(0, this.stableFrames - 2);
        this.groundFootY = lowestFootY;
        this.groundHipY = hipY;
        this.standingLegExt = legExt;
        this.setState('calibrating');
      }
      this.prevFootY = avgFootY;
      this.prevHipY = hipY;
      this.pushFrame(t, 0, video);
      return { groundY: this.groundFootY, feet, inAir: false };
    }

    const baseFoot = this.groundFootY ?? lowestFootY;
    const baseHip = this.groundHipY ?? hipY;
    const baseLeg = Math.max(0.14, this.standingLegExt ?? legExt);
    const lift = Math.min(baseFoot - leftFootY, baseFoot - rightFootY) / baseLeg;
    const lowestLift = (baseFoot - lowestFootY) / baseLeg;
    const hipLift = (baseHip - hipY) / baseLeg;

    this.pushFrame(t, lift, video, hipLift);
    const thisSeq = this.seq - 1;

    // Fecha a janela de um salto que acabou de pousar
    if (this.pending) {
      this.pending.framesLeft--;
      if (this.pending.framesLeft <= 0) this.finalizeJump();
    }

    // Atleta parado de pé por ~0,35 s: o chão passa a ser onde ele está AGORA
    // (ele pode ter andado até a posição depois da 1ª calibração)
    const stepFoot = this.prevFootY === null ? 0 : Math.abs(avgFootY - this.prevFootY);
    const stepHip = this.prevHipY === null ? 0 : Math.abs(hipY - this.prevHipY);
    if (!this.inAir && !this.pending && stepFoot < 0.012 * baseLeg && stepHip < 0.015 * baseLeg && legExt >= 0.85 * baseLeg) {
      this.stillFrames++;
    } else {
      this.stillFrames = 0;
    }
    if (this.stillFrames >= 20 && Math.abs(lowestFootY - baseFoot) >= 0.03 * baseLeg) {
      this.groundFootY = lowestFootY;
      this.groundHipY = hipY;
      this.standingLegExt = legExt;
      this.stillFrames = 0;
    }

    if (!this.inAir) {
      const standingStill =
        Math.abs(lowestFootY - baseFoot) < 0.03 * baseLeg &&
        Math.abs(hipY - baseHip) < 0.04 * baseLeg &&
        legExt >= 0.85 * baseLeg;
      if (standingStill && t >= this.cooldownUntil && !this.pending) {
        this.groundFootY = baseFoot * 0.94 + lowestFootY * 0.06;
        this.groundHipY = baseHip * 0.94 + hipY * 0.06;
        this.standingLegExt = baseLeg * 0.94 + legExt * 0.06;
      }

      const takeoffCandidate =
        t >= this.cooldownUntil && lift > 0.065 && hipLift > 0.055 && legExt >= 0.76 * baseLeg;
      if (takeoffCandidate) {
        if (this.pendingTakeoffFrames === 0) this.takeoffSeq = thisSeq;
        this.pendingTakeoffFrames++;
        if (this.pendingTakeoffFrames >= 2) {
          this.inAir = true;
          this.peakFootLift = lift;
          this.peakHipLift = hipLift;
          this.pendingTakeoffFrames = 0;
          this.setState('air');
        }
      } else {
        this.pendingTakeoffFrames = 0;
        this.setState('armed');
      }
    } else {
      if (lift > this.peakFootLift) this.peakFootLift = lift;
      if (hipLift > this.peakHipLift) this.peakHipLift = hipLift;
      const takeoffFrame = this.atSeq(this.takeoffSeq);
      const flightSec = takeoffFrame ? (t - takeoffFrame.t) / 1000 : 0;
      // Pouso: pé de volta ao nível do chão, ou o pé PAROU de descer depois do ápice
      // (cobre um chão marcado um pouco acima do real)
      const footStopped =
        this.prevLowestFootY !== null &&
        lift < 0.5 * this.peakFootLift &&
        lowestFootY - this.prevLowestFootY < 0.004 * baseLeg &&
        flightSec >= 0.18;
      const touched = lowestLift <= 0.042 || footStopped;
      if ((touched && flightSec >= 0.18) || flightSec > 1.15 || !takeoffFrame) {
        this.inAir = false;
        this.setState('armed');
        if (!touched) {
          // "Voo" que não terminou em pouso (o atleta só mudou de lugar/postura): o chão passa a ser
          // o nível atual dos pés e o detector volta a vigiar na hora, sem pausa
          this.groundFootY = lowestFootY;
          this.groundHipY = hipY;
          this.cooldownUntil = t + 150;
          this.prevFootY = avgFootY;
          this.prevHipY = hipY;
          this.prevLowestFootY = lowestFootY;
          return { groundY: this.groundFootY, feet, inAir: false };
        }
        this.cooldownUntil = t + 1000;
        const valid =
          touched && flightSec >= 0.2 && flightSec <= 1.05 && this.peakFootLift >= 0.085 && this.peakHipLift >= 0.075;
        if (valid) {
          this.pending = { landingSeq: thisSeq, takeoffSeq: this.takeoffSeq, framesLeft: POST_FRAMES };
        }
      }
    }

    this.prevFootY = avgFootY;
    this.prevHipY = hipY;
    this.prevLowestFootY = lowestFootY;
    return { groundY: this.groundFootY, feet, inAir: this.inAir };
  }

  /** Monta o salto com tempos interpolados e copia os quadros da janela para conferência. */
  private finalizeJump() {
    const p = this.pending;
    this.pending = null;
    if (!p) return;
    const firstSeq = this.seq - this.ring.length;
    const startSeq = Math.max(firstSeq, p.takeoffSeq - PRE_FRAMES - 4);
    const endSeq = this.seq - 1;
    const win: RingFrame[] = [];
    for (let s = startSeq; s <= endSeq; s++) {
      const f = this.atSeq(s);
      if (f) win.push(f);
    }
    if (win.length < 6) return;
    const median = (xs: number[]) => {
      const v = xs.filter((x) => isFinite(x)).sort((m, n) => m - n);
      return v.length ? v[Math.floor(v.length / 2)] : 0;
    };
    // Chão LOCAL de cada salto: nível do pé logo antes da decolagem e depois do pouso
    const cand = p.takeoffSeq - startSeq;
    const preBase = median(win.slice(Math.max(0, cand - 8), Math.max(1, cand - 1)).map((f) => f.lift));
    const postBase = median(win.slice(Math.max(0, win.length - 5)).map((f) => f.lift));
    const thrT = preBase + AIR_LIFT_THRESHOLD;
    const thrL = postBase + AIR_LIFT_THRESHOLD;

    // 1º quadro no ar: volta a partir do 1º candidato enquanto o pé ainda está acima do limiar
    let a = cand;
    while (a > 0 && win[a - 1].lift > thrT) a--;
    if (a <= 0) return;

    // 1º quadro de volta ao chão: a partir do pouso detectado, ajusta até o pé cruzar o limiar
    let g = p.landingSeq - startSeq;
    while (g > a + 1 && win[g - 1].lift <= thrL) g--;
    while (g < win.length - 1 && win[g].lift > thrL) g++;
    if (g <= a) return;

    const cross = (f0: RingFrame, f1: RingFrame, thr: number) => {
      const d = f1.lift - f0.lift;
      const frac = Math.abs(d) > 1e-6 ? Math.max(0, Math.min(1, (thr - f0.lift) / d)) : 0.5;
      return f0.t + frac * (f1.t - f0.t);
    };
    let rawTakeoffMs = cross(win[a - 1], win[a], thrT);
    let rawLandingMs = cross(win[g - 1], win[g], thrL);

    // Refinamento pela curva do voo: ajusta uma parábola à altura do pé no ar e usa os pontos onde
    // ela cruza o chão (o limiar de ~2 cm atrasa a decolagem e adianta o pouso em alguns ms).
    const base = (preBase + postBase) / 2;
    const roots = fitLiftRoots(win.slice(a, g).map((f) => ({ t: f.t, lift: f.lift - base })));
    if (roots) {
      const frameMs = (win[g].t - win[a - 1].t) / Math.max(1, g - a + 1);
      const okTk = roots.t0 <= rawTakeoffMs + 0.5 && roots.t0 >= rawTakeoffMs - 2 * frameMs;
      const okLd = roots.t1 >= rawLandingMs - 0.5 && roots.t1 <= rawLandingMs + 2 * frameMs;
      if (okTk && okLd) {
        rawTakeoffMs = roots.t0;
        rawLandingMs = roots.t1;
      }
    }
    const flight = (rawLandingMs - rawTakeoffMs) / 1000;
    if (!(flight >= 0.18 && flight <= 1.05)) return;

    // Ápice do quadril: parábola dos quadros no ar (descarta as bordas, onde as pernas ainda empurram)
    let rawApexMs: number | null = null;
    {
      const span = g - a;
      const margin = Math.max(1, Math.round(span * 0.08));
      const pts: { t: number; y: number }[] = [];
      for (let i = a + margin; i <= g - 1 - margin; i++) {
        if (isFinite(win[i].hip)) pts.push({ t: win[i].t, y: win[i].hip });
      }
      const fit = fitParabola(pts);
      if (fit && fit.A < 0) {
        const apex = fit.tRef - (fit.B / (2 * fit.A)) * 1000;
        const ratio = (apex - rawTakeoffMs) / (rawLandingMs - rawTakeoffMs);
        if (ratio >= 0.36 && ratio <= 0.58) rawApexMs = apex;
      }
    }

    // Janela de conferência: PRE_FRAMES antes da decolagem até POST_FRAMES depois do pouso
    const from = Math.max(0, a - PRE_FRAMES);
    const to = Math.min(win.length - 1, g + POST_FRAMES);
    const frames: LiveJumpFrame[] = [];
    for (let i = from; i <= to; i++) {
      const src = win[i];
      const copy = makeCanvas();
      const ctx = copy.getContext('2d');
      if (ctx && src.canvas) {
        try {
          ctx.drawImage(src.canvas, 0, 0);
        } catch {}
      }
      // Altura do pé relativa ao chão local (a conferência usa para "pé no ar / no chão")
      frames.push({ t: src.t, lift: src.lift - (i < g ? preBase : postBase), canvas: copy });
    }

    this.cb.onJump?.({
      id: this.nextId++,
      rawTakeoffMs,
      rawLandingMs,
      rawApexMs,
      frames,
      takeoffIdx: a - from,
      landingIdx: g - from,
      groundFrac: this.crop
        ? Math.max(0.05, Math.min(0.98, ((this.groundFootY ?? 0.9) * this.videoH - this.crop.sy) / this.crop.sh))
        : 0.75,
    });
  }
}

/** Parábola (mínimos quadrados) y = A·x² + B·x + C, com x em segundos a partir do 1º ponto. */
function fitParabola(pts: { t: number; y: number }[]): { A: number; B: number; C: number; tRef: number } | null {
  if (pts.length < 5) return null;
  const tRef = pts[0].t;
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
  for (const p of pts) {
    const x = (p.t - tRef) / 1000;
    const x2 = x * x;
    s0 += 1; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2;
    y0 += p.y; y1 += x * p.y; y2 += x2 * p.y;
  }
  const det = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const M = [
    [s4, s3, s2],
    [s3, s2, s1],
    [s2, s1, s0],
  ];
  const D = det(M);
  if (Math.abs(D) < 1e-12) return null;
  const rep = (col: number) => M.map((row, i) => row.map((v, j) => (j === col ? [y2, y1, y0][i] : v)));
  return { A: det(rep(0)) / D, B: det(rep(1)) / D, C: det(rep(2)) / D, tRef };
}

/** Parábola da altura do pé no ar; devolve os dois cruzamentos com o chão (lift = 0). */
function fitLiftRoots(air: { t: number; lift: number }[]): { t0: number; t1: number } | null {
  const pts = air.filter((f) => f.lift > AIR_LIFT_THRESHOLD && f.lift < 0.9);
  if (pts.length < 5) return null;
  const fit = fitParabola(pts.map((p) => ({ t: p.t, y: p.lift })));
  if (!fit) return null;
  const { A, B, C, tRef } = fit;
  if (!(A < 0)) return null;
  const disc = B * B - 4 * A * C;
  if (disc <= 0) return null;
  const r1 = (-B + Math.sqrt(disc)) / (2 * A);
  const r2 = (-B - Math.sqrt(disc)) / (2 * A);
  return { t0: tRef + Math.min(r1, r2) * 1000, t1: tRef + Math.max(r1, r2) * 1000 };
}

// ─────────────────────────────────────────────────────────────────────────────
// Calibragem do atleta (guardada no aparelho): atraso médio da câmera na decolagem e no pouso
// ─────────────────────────────────────────────────────────────────────────────
export interface LiveCalibration {
  takeoffMs: number;
  landingMs: number;
  takeoffN: number;
  landingN: number;
}

const CALIB_KEY = 'vc_live_calibration_v1';
const MAX_SAMPLES = 20;

export function loadLiveCalibration(): LiveCalibration {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CALIB_KEY) : null;
    if (raw) {
      const c = JSON.parse(raw);
      const num = (v: any) => (typeof v === 'number' && isFinite(v) ? v : 0);
      // Limite de segurança: um ajuste de calibragem nunca passa de ±50 ms
      const clamp = (v: number) => Math.max(-50, Math.min(50, v));
      return {
        takeoffMs: clamp(num(c.takeoffMs)),
        landingMs: clamp(num(c.landingMs)),
        takeoffN: Math.max(0, Math.round(num(c.takeoffN))),
        landingN: Math.max(0, Math.round(num(c.landingN))),
      };
    }
  } catch {}
  return { takeoffMs: 0, landingMs: 0, takeoffN: 0, landingN: 0 };
}

/** Junta novas amostras (diferença ajuste do atleta − detecção automática, em ms) à calibragem. */
export function addLiveCalibrationSamples(
  base: LiveCalibration,
  takeoffSamples: number[],
  landingSamples: number[]
): LiveCalibration {
  const merge = (mean: number, n: number, samples: number[]) => {
    let m = mean;
    let k = Math.min(n, MAX_SAMPLES);
    for (const s of samples) {
      if (!isFinite(s) || Math.abs(s) > 60) continue; // ajuste absurdo: ignora
      k = Math.min(k + 1, MAX_SAMPLES);
      m = m + (s - m) / k;
    }
    return { mean: Math.max(-50, Math.min(50, m)), n: k };
  };
  const tk = merge(base.takeoffMs, base.takeoffN, takeoffSamples);
  const ld = merge(base.landingMs, base.landingN, landingSamples);
  const next = { takeoffMs: tk.mean, landingMs: ld.mean, takeoffN: tk.n, landingN: ld.n };
  try {
    localStorage.setItem(CALIB_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ajuste manual do atleta: instante exato DENTRO do intervalo de quadros que ele escolheu
// ─────────────────────────────────────────────────────────────────────────────
export type ManualEventMethod = 'mid' | 'cross' | 'extrap';
// Bancada com vídeos reais (19 saltos, 60 fps): o meio do intervalo errou +0,2 ± 1,0 cm; o cruzamento do
// limiar não melhorou (+0,2 ± 1,1) e a extrapolação piorou (+1,4 ± 1,2). Fica o meio do intervalo.
export let MANUAL_EVENT_METHOD: ManualEventMethod = 'mid';

/**
 * `idx` = quadro escolhido pelo atleta (1º no ar na decolagem; 1º no chão no pouso).
 * O instante fica preso entre os quadros idx-1 e idx; dentro dele usa a altura do pé
 * (cruzamento do limiar ou extrapolação pela velocidade), e na dúvida o meio do intervalo.
 */
export function manualEventMs(
  frames: { t: number; lift: number }[],
  idx: number,
  kind: 'takeoff' | 'landing',
  method: ManualEventMethod = MANUAL_EVENT_METHOD
): number {
  const i = Math.max(1, Math.min(frames.length - 1, idx));
  const a = frames[i - 1];
  const b = frames[i];
  const mid = (a.t + b.t) / 2;
  if (method === 'mid') return mid;
  if (method === 'cross') {
    const thr = AIR_LIFT_THRESHOLD;
    const ground = kind === 'takeoff' ? a : b;
    const air = kind === 'takeoff' ? b : a;
    if (ground.lift < thr && air.lift > thr && Math.abs(b.lift - a.lift) > 1e-6) {
      return a.t + ((thr - a.lift) / (b.lift - a.lift)) * (b.t - a.t);
    }
    return mid;
  }
  // extrap: velocidade do pé pelos 2 quadros no ar mais próximos, de volta até o chão
  const p = kind === 'takeoff' ? frames[i] : frames[i - 1];
  const q = kind === 'takeoff' ? frames[i + 1] : frames[i - 2];
  if (!p || !q) return mid;
  const vel = (q.lift - p.lift) / (q.t - p.t);
  if (!(Math.abs(vel) > 1e-6)) return mid;
  return Math.max(a.t, Math.min(b.t, p.t - p.lift / vel));
}

// ─────────────────────────────────────────────────────────────────────────────
// Relação do atleta: altura oficial (velocidade de decolagem) ÷ altura pelo tempo de voo
// ─────────────────────────────────────────────────────────────────────────────
const LANDING_KEY = 'vc_landing_factor_v1';
/** Sem avaliação com as duas alturas: valor típico medido nos vídeos de calibragem (0,89–0,95). */
export const DEFAULT_LANDING_FACTOR = 0.92;

export function loadLandingFactor(): { factor: number; fromEvaluation: boolean } {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LANDING_KEY) : null;
    if (raw) {
      const v = JSON.parse(raw);
      if (typeof v.factor === 'number' && v.factor >= 0.8 && v.factor <= 1.02) return { factor: v.factor, fromEvaluation: true };
    }
  } catch {}
  return { factor: DEFAULT_LANDING_FACTOR, fromEvaluation: false };
}

export function saveLandingFactor(ratios: number[]) {
  const sorted = [...ratios].sort((x, y) => x - y);
  const med = sorted[Math.floor(sorted.length / 2)];
  try {
    localStorage.setItem(LANDING_KEY, JSON.stringify({ factor: Math.round(med * 1000) / 1000, at: Date.now(), n: ratios.length }));
  } catch {}
}
