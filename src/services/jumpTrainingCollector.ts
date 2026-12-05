/**
 * VertiCam — Coletor (opt-in) de recortes dos pés para auto-melhoria do modelo ML.
 * Só roda se o atleta ativou "Ajudar a melhorar a IA" no Perfil.
 *
 * Ao confirmar os saltos, extrai em segundo plano uma tirinha 4x3 (12 quadros de 128x128)
 * APENAS da região dos pés (sem rosto/identidade) ao redor da decolagem e do pouso
 * confirmados, e envia para o bucket privado `jump-training-crops` + tabela
 * `jump_training_samples` no Supabase.
 *
 * Nunca bloqueia a interface e falha silenciosamente se offline.
 */
import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { hasMlConsent } from './consent';

export interface ConfirmedJumpSampleInput {
  videoUrl: string;
  jumpType: 'CMJ' | 'SJ';
  fps: number;
  slowMoFactor: number;
  footFocus: { x: number; y: number };
  slots: Array<{ takeoffTime: number | null; landingTime: number | null }>;
  autoSlots?: Array<{ takeoffTime: number | null; landingTime: number | null }>;
}

const COLS = 4;
const ROWS = 3;
const FRAME_COUNT = COLS * ROWS; // 12 quadros por evento
const TILE_SIZE = 128;
const EVENT_TILE_INDEX = 6; // 6 frames antes, evento confirmado no índice 6, 5 frames depois

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function seekVideo(video: HTMLVideoElement, targetTime: number): Promise<void> {
  const clamped = Math.max(0, Math.min(Math.max(0, video.duration - 0.001), targetTime));
  if (Math.abs(video.currentTime - clamped) < 0.0002) return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    const onSeeked = () => finish();
    const timer = setTimeout(finish, 400);
    video.addEventListener('seeked', onSeeked);
    video.currentTime = clamped;
  });
}

async function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.84): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

/**
 * Dispara a coleta em segundo plano sem bloquear o fluxo de confirmação do usuário.
 */
export function collectConfirmedJumpSamples(input: ConfirmedJumpSampleInput): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !isSupabaseConfigured) {
    return;
  }
  // GDPR: só envia se o atleta ativou "Ajudar a melhorar a IA" no Perfil (desligado por padrão)
  if (!hasMlConsent()) {
    return;
  }
  if (!input.videoUrl) return;

  // Executa de forma totalmente assíncrona e silenciosa
  void runCollection(input).catch(() => {
    // Nunca interrompe a experiência do usuário se estiver offline ou sem permissão
  });
}

async function runCollection(input: ConfirmedJumpSampleInput): Promise<void> {
  const { videoUrl, jumpType, fps, slowMoFactor, footFocus, slots, autoSlots } = input;
  const safeFps = fps > 0 ? fps : 30;

  // Copia o blob URL atual para um blob próprio, pois a tela pode revogar `videoUrl` ao navegar
  let ownedUrl: string | null = null;
  try {
    const resp = await fetch(videoUrl);
    const videoBlob = await resp.blob();
    ownedUrl = URL.createObjectURL(videoBlob);
  } catch {
    return;
  }

  const video = document.createElement('video');
  video.src = ownedUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const cleanup = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (ownedUrl) URL.revokeObjectURL(ownedUrl);
  };

  try {
    const loaded = await new Promise<boolean>((resolve) => {
      video.onloadeddata = () => resolve(true);
      video.onerror = () => resolve(false);
    });
    if (!loaded || !video.videoWidth || !video.videoHeight) {
      cleanup();
      return;
    }

    const vW = video.videoWidth;
    const vH = video.videoHeight;

    // Recorte quadrado centralizado apenas nos pés (sem incluir rosto)
    const side = Math.round(Math.min(vW, Math.max(vW * 0.56, vH * 0.28)));
    const cx = Math.round(Math.max(0.15, Math.min(0.85, footFocus.x)) * vW);
    const cy = Math.round(Math.max(0.55, Math.min(0.95, footFocus.y)) * vH - side * 0.22);
    const sx = Math.max(0, Math.min(vW - side, cx - Math.floor(side / 2)));
    const sy = Math.max(0, Math.min(vH - side, cy - Math.floor(side / 2)));

    const canvas = document.createElement('canvas');
    canvas.width = COLS * TILE_SIZE;
    canvas.height = ROWS * TILE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cleanup();
      return;
    }

    const sessionId = makeUuid();
    const dateFolder = new Date().toISOString().slice(0, 10);

    for (let jumpIndex = 0; jumpIndex < slots.length; jumpIndex++) {
      const slot = slots[jumpIndex];
      if (slot.takeoffTime === null || slot.landingTime === null || slot.landingTime <= slot.takeoffTime) {
        continue;
      }

      const rawDelta = slot.landingTime - slot.takeoffTime;
      const effectiveFactor = rawDelta <= 1.05 ? 1 : slowMoFactor;
      const autoSlot = autoSlots?.[jumpIndex];

      const events: Array<{
        kind: 'takeoff' | 'landing';
        confirmedTime: number;
        autoTime: number | null;
      }> = [
        {
          kind: 'takeoff',
          confirmedTime: slot.takeoffTime,
          autoTime: autoSlot?.takeoffTime ?? null,
        },
        {
          kind: 'landing',
          confirmedTime: slot.landingTime,
          autoTime: autoSlot?.landingTime ?? null,
        },
      ];

      for (const ev of events) {
        const centerK = Math.round(ev.confirmedTime * safeFps);
        const startK = centerK - EVENT_TILE_INDEX;

        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < FRAME_COUNT; i++) {
          const k = Math.max(0, startK + i);
          const t = (k + 0.5) / safeFps;
          await seekVideo(video, t);
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          ctx.drawImage(
            video,
            sx,
            sy,
            side,
            side,
            col * TILE_SIZE,
            row * TILE_SIZE,
            TILE_SIZE,
            TILE_SIZE
          );
        }

        const jpegBlob = await canvasToBlob(canvas, 0.84);
        if (!jpegBlob) continue;

        const stripPath = `${dateFolder}/${sessionId}_j${jumpIndex}_${ev.kind}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('jump-training-crops')
          .upload(stripPath, jpegBlob, {
            contentType: 'image/jpeg',
            upsert: false,
          });
        if (uploadErr) continue;

        const wasCorrected =
          ev.autoTime !== null && Math.abs(ev.confirmedTime - ev.autoTime) > 0.5 / safeFps;

        await supabase.from('jump_training_samples').insert({
          jump_type: jumpType,
          jump_index: jumpIndex,
          event_kind: ev.kind,
          fps: safeFps,
          slow_mo_factor: effectiveFactor,
          confirmed_time: Math.round(ev.confirmedTime * 1000) / 1000,
          auto_time: ev.autoTime !== null ? Math.round(ev.autoTime * 1000) / 1000 : null,
          was_corrected: wasCorrected,
          frame_count: FRAME_COUNT,
          event_tile_index: EVENT_TILE_INDEX,
          tile_size: TILE_SIZE,
          cols: COLS,
          rows: ROWS,
          strip_path: stripPath,
        });
      }
    }
  } finally {
    cleanup();
  }
}
