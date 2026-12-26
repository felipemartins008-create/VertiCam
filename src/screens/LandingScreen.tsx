import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  Activity,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Globe,
  Lock,
  ShieldCheck,
  TrendingUp,
  Volume2,
  X,
  Zap,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors, Fonts } from '../theme/colors';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { StripeEmbeddedCheckoutModal } from '../components/StripeEmbeddedCheckoutModal';
import { ScienceLibraryModal } from '../components/ScienceLibraryModal';
import { getPricingForRegion } from '../config/pricing';
import { getShowcasePhoneImages } from '../config/showcaseAssets';
import { getLandingCopy, toLandingLanguage, TESTIMONIALS, LandingLanguage, LandingCopy } from '../locales/landingTranslations';
import { trackInitiateCheckout, trackOfferView } from '../services/metaPixel';
import { getCheckoutAttribution } from '../services/attribution';

/**
 * Landing page (/lp): funil alternativo ao quiz, no ritmo de página de produto (pouco texto,
 * celular "vivo" no topo), com as cores do VertiCam. Mesmo checkout, mesmos planos e mesmo
 * rastreio de origem do quiz. Português, italiano e inglês.
 */

type PlanId = '1_month' | '3_months' | '6_months';

const RED = Colors.primary;
const RED_DARK = '#9E1119';
const HEADLINE_FONT =
  Platform.OS === 'web' ? '"Archivo Black", "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif' : undefined;

// Idioma detectado sozinho (navegador); o globo deixa trocar
const LANGS: Array<[LandingLanguage, string]> = [
  ['pt', 'Português'],
  ['it', 'Italiano'],
  ['en', 'English'],
];
const FEATURE_ICONS = [Camera, Dumbbell, Zap, Activity];
const STEP_ICONS = [Camera, Dumbbell, TrendingUp];

// Fonte dos títulos só nesta página (não pesa no quiz)
function useHeadlineFont() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('vc-lp-font')) return;
    const link = document.createElement('link');
    link.id = 'vc-lp-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap';
    document.head.appendChild(link);
  }, []);
}

const fmt = (n: number, lang: LandingLanguage, digits = 1) =>
  lang === 'en' ? n.toFixed(digits) : n.toFixed(digits).replace('.', ',');

// ── Celular com o app "funcionando" ─────────────────────────────────────────
// Ciclo de cada série: vídeo real de um salto com halteres (câmera lenta 2×) → decolagem e
// pouso marcados no tempo do vídeo → altura pelo tempo de voo (h = g·t²/8) → zona e carga.
const PHONE_STATES: Array<{ set: number; cm: number; status: 'above' | 'in' | 'below'; load: number; delta: number }> = [
  { set: 1, cm: 23.4, status: 'above', load: 42.5, delta: 2.5 },
  { set: 2, cm: 20.2, status: 'in', load: 42.5, delta: 0 },
  { set: 3, cm: 17.6, status: 'below', load: 40, delta: -2.5 },
];
const ZONE_MIN = 10;
const ZONE_MAX = 30;
const flightSeconds = (cm: number) => Math.sqrt((8 * (cm / 100)) / 9.81);

// Clipe /lp-jump.mp4 (480×598, sem áudio, atleta centralizado): pés saem do chão e voltam nestes instantes
const CLIP_SRC = '/lp-jump.mp4';
const CLIP_POSTER = '/lp-jump.jpg';
const CLIP_TAKEOFF = 1.375;
const CLIP_LANDING = 2.25;
const CLIP_END = 3.65;
const CLIP_RATIO = 598 / 480;

type Phase = 'ready' | 'takeoff_pause' | 'flight' | 'landing_pause' | 'landed' | 'calc' | 'result';

const PAUSE_MARK_MS = 1000;

const LivePhone: React.FC<{ t: LandingCopy['phone']; lang: LandingLanguage; width: number }> = ({ t, lang, width }) => {
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [flightMs, setFlightMs] = useState(0);
  const [shownCm, setShownCm] = useState(0);
  const [blink, setBlink] = useState(true);
  const marker = useRef(new Animated.Value(0)).current;
  const videoRef = useRef<any>(null);
  const state = PHONE_STATES[idx];
  const realFlight = flightSeconds(state.cm);
  const innerW = width - 32; // bordas do celular + margens
  // Altura compacta com objectFit: 'contain' para manter o celular enxuto sem cortar cabeça nem pés
  const viewH = Math.round(innerW * 1.0);

  useEffect(() => {
    const timer = setInterval(() => setBlink((b) => !b), 600);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => alive && fn(), ms));

    setPhase('ready');
    setFlightMs(0);
    setShownCm(0);

    // Relógio: o tempo do vídeo; se o navegador não deixar tocar (modo economia), um relógio próprio
    const video = videoRef.current as HTMLVideoElement | null;
    let usingVideo = false;
    const startedAt = Date.now();
    if (video && typeof video.play === 'function') {
      try {
        video.currentTime = 0;
        const p = video.play();
        usingVideo = true;
        if (p && typeof p.catch === 'function') p.catch(() => (usingVideo = false));
      } catch {
        usingVideo = false;
      }
    }

    let clockStart = startedAt;
    let totalPausedMs = 0;
    let pauseStartedAt: number | null = null;
    let isPaused = false;
    let takeoffMarked = false;
    let landingMarked = false;

    const resumeVideo = () => {
      if (!alive) return;
      if (pauseStartedAt != null) {
        totalPausedMs += Date.now() - pauseStartedAt;
        pauseStartedAt = null;
      }
      isPaused = false;
      if (usingVideo && video && typeof video.play === 'function') {
        try {
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      }
    };

    const now = () => {
      if (usingVideo && video) {
        if (video.currentTime < 0.05 && Date.now() - startedAt > 2200) {
          usingVideo = false;
          clockStart = Date.now() - 2200;
        } else {
          return video.currentTime;
        }
      }
      return (Date.now() - clockStart - totalPausedMs) / 1000;
    };

    let finished = false;
    const ticker = setInterval(() => {
      if (!alive || finished || isPaused) return;
      const tSec = now();

      // 1. Pausa congelada no instante exato da DECOLAGEM
      if (!takeoffMarked && tSec >= CLIP_TAKEOFF) {
        takeoffMarked = true;
        isPaused = true;
        pauseStartedAt = Date.now();
        if (usingVideo && video) {
          try {
            video.pause();
            video.currentTime = CLIP_TAKEOFF;
          } catch {}
        }
        setPhase('takeoff_pause');
        setFlightMs(0);
        at(PAUSE_MARK_MS, () => {
          setPhase('flight');
          resumeVideo();
        });
        return;
      }

      // 2. Pausa congelada no instante exato do POUSO
      if (takeoffMarked && !landingMarked && tSec >= CLIP_LANDING) {
        landingMarked = true;
        isPaused = true;
        pauseStartedAt = Date.now();
        if (usingVideo && video) {
          try {
            video.pause();
            video.currentTime = CLIP_LANDING;
          } catch {}
        }
        setPhase('landing_pause');
        setFlightMs(Math.round(realFlight * 1000));
        at(PAUSE_MARK_MS, () => {
          setPhase('landed');
          resumeVideo();
        });
        return;
      }

      if (tSec < CLIP_TAKEOFF) {
        setPhase('ready');
      } else if (tSec < CLIP_LANDING) {
        setPhase('flight');
        setFlightMs(Math.round(((tSec - CLIP_TAKEOFF) / (CLIP_LANDING - CLIP_TAKEOFF)) * realFlight * 1000));
      } else {
        setPhase('landed');
        setFlightMs(Math.round(realFlight * 1000));
      }

      if (tSec >= CLIP_END) {
        finished = true;
        clearInterval(ticker);
        try {
          video?.pause();
        } catch {}
        at(150, () => setPhase('calc'));
        at(850, () => {
          setPhase('result');
          const start = Date.now();
          const countUp = setInterval(() => {
            const p = Math.min(1, (Date.now() - start) / 600);
            if (alive) setShownCm(state.cm * (1 - Math.pow(1 - p, 3)));
            if (p >= 1) clearInterval(countUp);
          }, 30);
          timers.push(countUp as any);
          Animated.timing(marker, {
            toValue: (state.cm - ZONE_MIN) / (ZONE_MAX - ZONE_MIN),
            duration: 600,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }).start();
        });
        at(850 + 2800, () => setIdx((i) => (i + 1) % PHONE_STATES.length));
      }
    }, 35);

    return () => {
      alive = false;
      clearInterval(ticker);
      timers.forEach((id) => {
        clearTimeout(id);
        clearInterval(id as any);
      });
    };
  }, [idx]);

  const statusColor = state.status === 'in' ? Colors.accentGreen : state.status === 'above' ? '#F59E0B' : '#60A5FA';
  const statusText = state.status === 'in' ? t.inZone : state.status === 'above' ? t.above : t.below;
  const deltaText = state.delta === 0 ? '=' : `${state.delta > 0 ? '+' : '−'}${fmt(Math.abs(state.delta), lang)} kg`;
  const zoneLeft = `${((18.5 - ZONE_MIN) / (ZONE_MAX - ZONE_MIN)) * 100}%`;
  const zoneWidth = `${((21.5 - 18.5) / (ZONE_MAX - ZONE_MIN)) * 100}%`;
  const track = width - 60;
  const showResult = phase === 'result';
  const tookOff = phase !== 'ready';
  const landed = phase === 'landing_pause' || phase === 'landed' || phase === 'calc' || phase === 'result';
  const isTakeoffFreeze = phase === 'takeoff_pause';
  const isLandingFreeze = phase === 'landing_pause';
  const secs = (ms: number) => `${fmt(ms / 1000, lang, 3)}s`;

  return (
    <View style={[styles.phone, { width, paddingBottom: 16 }]}>
      <View style={styles.phoneNotch} />
      <View style={styles.phoneStatus}>
        <Text style={styles.phoneTime}>9:41</Text>
        <Text style={styles.phoneDots}>●●●●</Text>
      </View>
      <View style={styles.phoneBody}>
        <View style={styles.phoneCardHead}>
          <Text style={styles.phoneKicker}>{t.session.toUpperCase()}</Text>
          <Text style={styles.phoneSet}>{t.setLabel.replace('{{n}}', String(state.set))}</Text>
        </View>

        {/* Visor da câmera mais aberto + pausas congeladas de Decolagem e Pouso */}
        <View
          style={[
            styles.viewfinder,
            { height: viewH },
            isTakeoffFreeze && { borderColor: RED },
            isLandingFreeze && { borderColor: '#60A5FA' },
          ]}
        >
          {Platform.OS === 'web' ? (
            <video
              ref={videoRef}
              src={CLIP_SRC}
              poster={CLIP_POSTER}
              muted
              playsInline
              autoPlay
              preload="auto"
              // @ts-ignore atributo do Safari antigo
              webkit-playsinline="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                backgroundColor: '#121215',
                pointerEvents: 'none',
              }}
            />
          ) : (
            <Image source={{ uri: CLIP_POSTER }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          )}
          <View style={styles.vfShade} pointerEvents="none" />
          <View style={styles.vfTop}>
            <View style={styles.recRow}>
              <View
                style={[
                  styles.recDot,
                  {
                    backgroundColor: isLandingFreeze ? '#60A5FA' : RED,
                    opacity: isTakeoffFreeze || isLandingFreeze ? 1 : blink ? 1 : 0.25,
                  },
                ]}
              />
              <Text style={styles.recText}>
                {isTakeoffFreeze || isLandingFreeze ? 'PAUSE' : 'REC'}
              </Text>
            </View>
            <Text style={styles.vfTag}>{t.slowmo}</Text>
          </View>

          {tookOff ? (
            <View style={styles.flightBadge}>
              <Text style={styles.flightLabel}>{t.flight}</Text>
              <Text style={styles.flightValue}>{Math.round(flightMs)} ms</Text>
            </View>
          ) : null}

          {/* Marcação congelada no frame exato da DECOLAGEM (igual ao app) */}
          {isTakeoffFreeze ? (
            <View style={styles.freezeOverlay} pointerEvents="none">
              <View style={[styles.freezeFloorLine, { borderColor: RED }]} />
              <View style={[styles.freezeMarkPill, { backgroundColor: RED }]}>
                <Text style={styles.freezeMarkText}>↑ {t.takeoff.toUpperCase()} • {secs(0)}</Text>
              </View>
            </View>
          ) : null}

          {/* Marcação congelada no frame exato do POUSO (igual ao app) */}
          {isLandingFreeze ? (
            <View style={styles.freezeOverlay} pointerEvents="none">
              <View style={[styles.freezeFloorLine, { borderColor: '#60A5FA' }]} />
              <View style={[styles.freezeMarkPill, { backgroundColor: '#2563EB' }]}>
                <Text style={styles.freezeMarkText}>↓ {t.landing.toUpperCase()} • {secs(realFlight * 1000)}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Cards de Decolagem e Pouso abaixo do visor (sem tampar os pés, igual ao analisador do app) */}
        <View style={styles.eventCardsRow}>
          <View
            style={[
              styles.eventCard,
              tookOff && { borderColor: RED, backgroundColor: 'rgba(230, 30, 42, 0.12)' },
            ]}
          >
            <Text style={[styles.eventLabel, tookOff && { color: '#FF6B73' }]}>↑ {t.takeoff.toUpperCase()}</Text>
            <Text style={styles.eventValue}>{tookOff ? secs(0) : '—'}</Text>
          </View>
          <View
            style={[
              styles.eventCard,
              landed && { borderColor: '#60A5FA', backgroundColor: 'rgba(96, 165, 250, 0.12)' },
            ]}
          >
            <Text style={[styles.eventLabel, landed && { color: '#60A5FA' }]}>↓ {t.landing.toUpperCase()}</Text>
            <Text style={styles.eventValue}>{landed ? secs(realFlight * 1000) : '—'}</Text>
          </View>
        </View>

        {/* Resultado */}
        <View style={styles.phoneCard}>
          {phase === 'calc' ? (
            <Text style={styles.calcText}>{t.calculating}</Text>
          ) : (
            <View style={styles.phoneNumberRow}>
              <Text style={styles.phoneNumber}>{showResult ? fmt(shownCm, lang) : lang === 'en' ? '––.–' : '––,–'}</Text>
              <Text style={styles.phoneUnit}>cm</Text>
            </View>
          )}
          <Text style={styles.phoneLabel}>{t.jumpLabel}</Text>
          <View style={styles.zoneTrack}>
            <View style={[styles.zoneBand, { left: zoneLeft as any, width: zoneWidth as any }]} />
            {showResult ? (
              <Animated.View
                style={[
                  styles.zoneMarker,
                  { backgroundColor: statusColor, left: marker.interpolate({ inputRange: [0, 1], outputRange: [-9, track - 9] }) },
                ]}
              />
            ) : null}
          </View>
          <Text style={styles.zoneCaption}>{t.zone}</Text>
          <View style={[styles.statusPill, { borderColor: showResult ? statusColor : Colors.cardBorder }]}>
            <View style={[styles.statusDot, { backgroundColor: showResult ? statusColor : Colors.textMuted }]} />
            <Text style={[styles.statusText, { color: showResult ? statusColor : Colors.textMuted }]}>
              {showResult ? statusText : '…'}
            </Text>
          </View>
        </View>

        <View style={styles.phoneNext}>
          <Text style={styles.phoneNextLabel}>{t.nextLoad}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.phoneNextValue}>{fmt(showResult ? state.load : PHONE_STATES[(idx + 2) % 3].load, lang)} kg</Text>
            {showResult ? (
              <View style={[styles.deltaPill, state.delta === 0 && { backgroundColor: 'rgba(16,185,129,0.18)' }]}>
                <Text style={[styles.deltaText, state.delta === 0 && { color: Colors.accentGreen }]}>{deltaText}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
};

// ── Player VSL estilo VTurb no Hero (PT e IT hospedados no Cloudflare R2 — egress ilimitado grátis) ────
const VSL_CDN_BASE = 'https://pub-6960920f319e4c58af14637860f40925.r2.dev';
const VSL_BY_LANG: Partial<
  Record<
    LandingLanguage,
    {
      src: string;
      poster: string;
      eyebrow: string;
      headlineA: string;
      headlineHighlight: string;
      headlineB: string;
      subtitle: string;
      startedLabel: string;
      cta: string;
      soundHint: string;
      pausedLabel: string;
      unlockAtSec: number;
    }
  >
> = {
  pt: {
    src: `${VSL_CDN_BASE}/pt.mp4`,
    poster: `${VSL_CDN_BASE}/pt-poster.jpg`,
    eyebrow: '🏐 PARA QUEM JOGA VÔLEI',
    headlineA: 'COMO GANHAR',
    headlineHighlight: '+20 CM DE IMPULSÃO',
    headlineB: 'USANDO SÓ A CÂMERA DO CELULAR',
    subtitle: 'O protocolo científico de 9 semanas que superou o treino comum em +30% — sem chutar peso e sem equipamentos caros.',
    startedLabel: 'Seu vídeo já começou',
    cta: 'CLIQUE PARA OUVIR',
    soundHint: 'Verifique se o som está ligado',
    pausedLabel: 'TOQUE PARA CONTINUAR',
    unlockAtSec: 347, // 5m47s — narrador fala o primeiro valor (primeiro plano)
  },
  it: {
    src: `${VSL_CDN_BASE}/it.mp4`,
    poster: `${VSL_CDN_BASE}/it-poster.jpg`,
    eyebrow: '🏐 PER CHI GIOCA A PALLAVOLO',
    headlineA: 'COME GUADAGNARE',
    headlineHighlight: '+20 CM DI SALTO',
    headlineB: 'USANDO SOLO LA FOTOCAMERA',
    subtitle: "Il protocollo scientifico di 9 settimane che ha superato l'allenamento classico di oltre il 30% — senza andare a caso.",
    startedLabel: 'Il tuo video è già iniziato',
    cta: 'TOCCA PER ASCOLTARE',
    soundHint: "Assicurati che l'audio sia attivo",
    pausedLabel: 'TOCCA PER CONTINUARE',
    unlockAtSec: 367, // 6m07s — início exato do pitch de preço ("Per questo oggi attivi VertiCam...")
  },
};

const trackVslPixel = (eventName: string, lang: LandingLanguage) => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const fbq = (window as any).fbq;
    if (typeof fbq === 'function') fbq('trackCustom', eventName, { lang, page: window.location.pathname });
  } catch {}
};

// IDs anônimos de visitante (persistente) e sessão (por carregamento) para métricas estilo VTurb
let VSL_SESSION_ID: string | null = null;
const DEFAULT_VSL_SPEEDS = [1.0, 1.1, 1.2];
let ACTIVE_VSL_SPEED = 1.0;

function parseVslSpeed(v: any): number | null {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0.75 || n > 2.0) return null;
  return Math.round(n * 100) / 100;
}

function getOrPickVslSpeed(variants: number[] = DEFAULT_VSL_SPEEDS, fixedSpeed?: number | null): number {
  if (typeof window === 'undefined') return 1.0;
  try {
    // Permite testar manualmente via URL: ?speed=1.1 ou ?speed=1.2
    const qsSpeed = parseVslSpeed(new URLSearchParams(window.location.search).get('speed'));
    if (qsSpeed !== null) {
      ACTIVE_VSL_SPEED = qsSpeed;
      return qsSpeed;
    }
    if (fixedSpeed !== undefined && fixedSpeed !== null) {
      const f = parseVslSpeed(fixedSpeed) ?? 1.0;
      ACTIVE_VSL_SPEED = f;
      return f;
    }
    const list = variants.length > 0 ? variants : DEFAULT_VSL_SPEEDS;
    const saved = parseVslSpeed(window.localStorage.getItem('vc_vsl_speed'));
    if (saved !== null && list.some((x) => Math.abs(x - saved) < 0.01)) {
      ACTIVE_VSL_SPEED = saved;
      return saved;
    }
    const picked = list[Math.floor(Math.random() * list.length)] ?? 1.0;
    window.localStorage.setItem('vc_vsl_speed', String(picked));
    ACTIVE_VSL_SPEED = picked;
    return picked;
  } catch {
    ACTIVE_VSL_SPEED = 1.0;
    return 1.0;
  }
}

function applyVideoSpeed(v: HTMLVideoElement | null, speed: number) {
  if (!v) return;
  try {
    v.playbackRate = speed;
    (v as any).preservesPitch = true;
    (v as any).webkitPreservesPitch = true;
    (v as any).mozPreservesPitch = true;
  } catch {}
}

function getVslIds(): { vid: string; sid: string } {
  if (typeof window === 'undefined') return { vid: 'ssr', sid: 'ssr' };
  const rand = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const attr = getCheckoutAttribution();
  let vid = attr?.visitor_id || '';
  if (!vid) {
    try {
      vid = window.localStorage.getItem('vc_vsl_vid') || '';
      if (!vid) {
        vid = rand();
        window.localStorage.setItem('vc_vsl_vid', vid);
      }
    } catch {
      vid = rand();
    }
  }
  if (!VSL_SESSION_ID) VSL_SESSION_ID = rand();
  return { vid, sid: VSL_SESSION_ID };
}

function sendVslTrack(
  event: 'view' | 'play' | 'progress' | 'pitch' | 'cta_click',
  lang: LandingLanguage,
  sec = 0,
  dur = 377
) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const { vid, sid } = getVslIds();
    const attr = getCheckoutAttribution();
    const qs = new URLSearchParams(window.location.search);
    const src =
      attr?.source ||
      qs.get('utm_source') ||
      (document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : 'direct');
    const cmp = attr?.campaign || qs.get('utm_campaign') || '';
    const ads = attr?.adset || qs.get('utm_term') || '';
    const ad = attr?.ad || qs.get('utm_content') || '';
    const payload = JSON.stringify({
      vsl: 1,
      e: event,
      v: vid,
      s: sid,
      l: lang,
      p: window.location.pathname || '/vsl',
      sec: Math.floor(sec),
      dur: Math.floor(dur || 377),
      d: window.innerWidth >= 900 ? 'desktop' : 'mobile',
      src,
      cmp,
      ads,
      ad,
      spd: ACTIVE_VSL_SPEED,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/e', new Blob([payload], { type: 'application/json' }));
    } else {
      fetch('/api/e', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
    }
  } catch {}
}

const HeroVslPlayer: React.FC<{
  lang: LandingLanguage;
  width: number;
  compact?: boolean;
  onPitchUnlock?: () => void;
}> = ({ lang, width, compact, onPitchUnlock }) => {
  const cfg = VSL_BY_LANG[lang];
  const videoRef = useRef<any>(null);
  const [activated, setActivated] = useState(false);
  const [paused, setPaused] = useState(false);
  const [smartPct, setSmartPct] = useState(0);
  const [savedSec, setSavedSec] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => getOrPickVslSpeed());
  const speedRef = useRef<number>(playbackSpeed);
  speedRef.current = playbackSpeed;

  // Lê último segundo assistido (Retomada Inteligente estilo VTurb)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      const s = Number(window.localStorage.getItem(`vc_vsl_pos_${lang}`) || '0');
      const maxS = lang === 'it' ? 385 : 360;
      setSavedSec(s >= 15 && s < maxS ? Math.floor(s) : 0);
    } catch {
      setSavedSec(0);
    }
  }, [lang]);
  const milestonesRef = useRef<{ m25: boolean; m50: boolean; m75: boolean; pitch: boolean; lastBucket: number }>({
    m25: false,
    m50: false,
    m75: false,
    pitch: false,
    lastBucket: -1,
  });
  const viewedRef = useRef<string | null>(null);

  // Busca config ativa do Teste A/B de Velocidade (/api/e?vsl_cfg=1) e registra Visualização
  useEffect(() => {
    if (!cfg || viewedRef.current === lang) return;
    viewedRef.current = lang;
    let done = false;
    const fireView = () => {
      if (done) return;
      done = true;
      sendVslTrack('view', lang, 0, lang === 'it' ? 401 : 377);
    };
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      fireView();
      return;
    }
    const timer = setTimeout(fireView, 450);
    fetch('/api/e?vsl_cfg=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          const nextSpeed =
            json.speed_mode === 'fixed'
              ? getOrPickVslSpeed(DEFAULT_VSL_SPEEDS, json.fixed_speed)
              : getOrPickVslSpeed(Array.isArray(json.speed_variants) ? json.speed_variants : DEFAULT_VSL_SPEEDS);
          setPlaybackSpeed(nextSpeed);
          speedRef.current = nextSpeed;
          applyVideoSpeed(videoRef.current as HTMLVideoElement | null, nextSpeed);
        }
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        fireView();
      });
    return () => clearTimeout(timer);
  }, [lang, cfg]);

  // Injeta animação de pulso estilo VTurb no Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('vc-vturb-pulse-kf')) return;
    const st = document.createElement('style');
    st.id = 'vc-vturb-pulse-kf';
    st.textContent = `
      @keyframes vcVturbPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 12px 34px rgba(230,30,42,0.52); }
        50% { transform: scale(1.045); box-shadow: 0 16px 46px rgba(230,30,42,0.78); }
      }
    `;
    document.head.appendChild(st);
  }, []);

  useEffect(() => {
    setActivated(false);
    setPaused(false);
    setSmartPct(0);
    const v = videoRef.current as HTMLVideoElement | null;
    if (v && Platform.OS === 'web') {
      try {
        v.muted = true;
        v.loop = true;
        v.currentTime = 0;
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    }
  }, [lang]);

  // Smart autoplay loop nos primeiros 8s (gancho) + barra inteligente + métricas + unlock no pitch
  useEffect(() => {
    if (Platform.OS !== 'web' || !cfg) return;
    const v = videoRef.current as HTMLVideoElement | null;
    if (!v) return;
    const onTime = () => {
      if (!activated) {
        if (v.currentTime >= 8.5) v.currentTime = 0;
      } else if (v.duration && v.duration > 0) {
        const raw = Math.min(1, Math.max(0, v.currentTime / v.duration));
        setSmartPct(Math.pow(raw, 0.72) * 100);
        const ms = milestonesRef.current;
        // Heartbeat a cada 5 segundos assistidos para curva de retenção exata estilo VTurb
        const bucket = Math.floor(v.currentTime / 5) * 5;
        if (bucket > ms.lastBucket && bucket >= 5) {
          ms.lastBucket = bucket;
          sendVslTrack('progress', lang, bucket, v.duration);
          try {
            window.localStorage.setItem(`vc_vsl_pos_${lang}`, String(bucket));
          } catch {}
        }
        if (!ms.m25 && raw >= 0.25) { ms.m25 = true; trackVslPixel('VSL_25', lang); }
        if (!ms.m50 && raw >= 0.5) { ms.m50 = true; trackVslPixel('VSL_50', lang); }
        if (!ms.m75 && raw >= 0.75) { ms.m75 = true; trackVslPixel('VSL_75', lang); }
        if (!ms.pitch && v.currentTime >= cfg.unlockAtSec) {
          ms.pitch = true;
          trackVslPixel('VSL_PitchUnlock', lang);
          sendVslTrack('pitch', lang, v.currentTime, v.duration);
          onPitchUnlock?.();
        }
      }
    };
    v.addEventListener('timeupdate', onTime);
    return () => v.removeEventListener('timeupdate', onTime);
  }, [activated, lang, cfg, onPitchUnlock]);

  if (!cfg) return null;

  const playerW = compact ? Math.min(Math.max(width, 250), 300) : Math.min(Math.max(width, 280), 336);
  const playerH = Math.round((playerW * 16) / 9);

  const handleActivate = (startAt = 0) => {
    setActivated(true);
    setPaused(false);
    milestonesRef.current.lastBucket = Math.floor(startAt / 5) * 5;
    trackVslPixel('VSL_Play', lang);
    sendVslTrack('play', lang, startAt, lang === 'it' ? 401 : 377);
    const v = videoRef.current as HTMLVideoElement | null;
    if (v && Platform.OS === 'web') {
      try {
        v.currentTime = startAt;
        v.muted = false;
        v.loop = false;
        applyVideoSpeed(v, speedRef.current);
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        applyVideoSpeed(v, speedRef.current);
      } catch {}
    }
  };

  const handleTogglePlay = () => {
    if (!activated) {
      handleActivate();
      return;
    }
    const v = videoRef.current as HTMLVideoElement | null;
    if (!v || Platform.OS !== 'web') return;
    if (v.paused) {
      applyVideoSpeed(v, speedRef.current);
      v.play().catch(() => {});
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  return (
    <View style={{ alignItems: 'center', width: playerW }}>
      <View
        style={{
          width: playerW,
          height: playerH,
          borderRadius: 22,
          overflow: 'hidden',
          backgroundColor: '#07070A',
          borderWidth: 2,
          borderColor: activated ? 'rgba(255,255,255,0.16)' : 'rgba(230, 30, 42, 0.85)',
          ...(Platform.OS === 'web'
            ? ({ boxShadow: '0 22px 58px rgba(0,0,0,0.7), 0 0 34px rgba(230,30,42,0.24)' } as any)
            : null),
        }}
      >
        {Platform.OS === 'web' ? (
          <video
            key={cfg.src}
            ref={videoRef}
            src={cfg.src}
            poster={cfg.poster}
            autoPlay
            muted={!activated}
            loop={!activated}
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => applyVideoSpeed(e.currentTarget, speedRef.current)}
            onPlay={(e) => applyVideoSpeed(e.currentTarget, speedRef.current)}
            onClick={handleTogglePlay}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              backgroundColor: '#07070A',
              cursor: 'pointer',
            }}
          />
        ) : (
          <Image source={{ uri: cfg.poster }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        )}

        {/* Overlay estilo VTurb antes de ativar o som (com Retomada Inteligente se já assistiu >15s) */}
        {!activated ? (
          <View
            // Botão de som na parte de baixo e sem escurecer o vídeo: o gancho dos primeiros
            // segundos fica visível. Tocar em qualquer ponto do vídeo também liga o som.
            pointerEvents="box-none"
            style={[
              StyleSheet.absoluteFill,
              {
                justifyContent: 'flex-end',
                alignItems: 'center',
                paddingHorizontal: 12,
                paddingBottom: 6,
                gap: 8,
              },
            ]}
          >
            {savedSec >= 15 ? (
              <>
                <TouchableOpacity
                  activeOpacity={0.94}
                  onPress={() => handleActivate(savedSec)}
                  style={{
                    backgroundColor: 'rgba(230, 30, 42, 0.95)',
                    paddingHorizontal: 20,
                    paddingVertical: 16,
                    borderRadius: 20,
                    alignItems: 'center',
                    gap: 6,
                    borderWidth: 2,
                    borderColor: 'rgba(255,255,255,0.42)',
                    width: '92%',
                    ...(Platform.OS === 'web'
                      ? ({ animation: 'vcVturbPulse 1.8s ease-in-out infinite' } as any)
                      : null),
                  }}
                >
                  <Volume2 size={28} color="#FFFFFF" strokeWidth={2.5} />
                  <Text
                    style={{
                      color: '#FFFFFF',
                      fontSize: 13.5,
                      fontWeight: '900',
                      letterSpacing: 0.6,
                      textAlign: 'center',
                      fontFamily: Fonts.body,
                    }}
                  >
                    {lang === 'it'
                      ? `CONTINUA DA DOVE ERI (${String(Math.floor(savedSec / 60)).padStart(2, '0')}:${String(savedSec % 60).padStart(2, '0')})`
                      : `CONTINUAR DE ONDE PAROU (${String(Math.floor(savedSec / 60)).padStart(2, '0')}:${String(savedSec % 60).padStart(2, '0')})`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => handleActivate(0)}
                  style={{
                    backgroundColor: 'rgba(14, 14, 20, 0.88)',
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700', fontFamily: Fonts.body }}>
                    {lang === 'it' ? '↺ Guarda dall’inizio' : '↺ Assistir do início'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                activeOpacity={0.94}
                onPress={() => handleActivate(0)}
                style={{
                  backgroundColor: 'rgba(230, 30, 42, 0.95)',
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                  borderRadius: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  borderWidth: 2,
                  borderColor: 'rgba(255,255,255,0.42)',
                  maxWidth: '100%',
                  ...(Platform.OS === 'web'
                    ? ({ animation: 'vcVturbPulse 1.8s ease-in-out infinite' } as any)
                    : null),
                }}
              >
                <Volume2 size={22} color="#FFFFFF" strokeWidth={2.5} />
                <View style={{ flexShrink: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      color: 'rgba(255,255,255,0.92)',
                      fontSize: 11,
                      fontWeight: '700',
                      letterSpacing: 0.2,
                      fontFamily: Fonts.body,
                    }}
                  >
                    {cfg.startedLabel}
                  </Text>
                  <Text
                    style={{
                      color: '#FFFFFF',
                      fontSize: 14,
                      fontWeight: '900',
                      letterSpacing: 0.6,
                      fontFamily: Fonts.body,
                    }}
                  >
                    {cfg.cta}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {/* Overlay discreto quando pausado */}
        {activated && paused ? (
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={handleTogglePlay}
            style={[
              StyleSheet.absoluteFill,
              {
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: 'rgba(7, 7, 10, 0.48)',
              },
            ]}
          >
            <View
              style={{
                backgroundColor: 'rgba(230, 30, 42, 0.92)',
                paddingHorizontal: 20,
                paddingVertical: 12,
                borderRadius: 999,
                borderWidth: 1.5,
                borderColor: 'rgba(255,255,255,0.35)',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.7, fontFamily: Fonts.body }}>
                ▶ {cfg.pausedLabel}
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}

        {/* Smart Progress Bar carmesim na base após ativar som */}
        {activated ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 6,
              backgroundColor: 'rgba(255,255,255,0.16)',
            }}
          >
            <View
              style={{
                height: '100%',
                width: `${smartPct.toFixed(2)}%` as any,
                backgroundColor: RED,
              }}
            />
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 }}>
        <Volume2 size={13} color={Colors.textSecondary} strokeWidth={2.2} />
        <Text style={{ color: Colors.textSecondary, fontSize: 12, fontWeight: '600', fontFamily: Fonts.body }}>
          {cfg.soundHint}
        </Text>
      </View>
    </View>
  );
};

// ── Peças visuais ───────────────────────────────────────────────────────────
const HeroCurves: React.FC = () => (
  <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%" viewBox="0 0 400 600" preserveAspectRatio="none">
      <Path d="M-20 140 C 80 60, 200 220, 420 90" stroke="rgba(255,255,255,0.07)" strokeWidth={1.5} fill="none" />
      <Path d="M-20 330 C 120 240, 260 420, 420 300" stroke="rgba(230,30,42,0.2)" strokeWidth={1.5} fill="none" />
      <Path d="M-20 520 C 140 430, 240 600, 420 480" stroke="rgba(255,255,255,0.05)" strokeWidth={1.5} fill="none" />
    </Svg>
  </View>
);

const Wave: React.FC<{ color: string }> = ({ color }) => (
  <Svg width="100%" height={46} viewBox="0 0 400 46" preserveAspectRatio="none">
    <Path d="M0 30 C 70 0, 140 46, 210 22 C 280 0, 340 40, 400 14 L400 46 L0 46 Z" fill={color} />
  </Svg>
);

const PrimaryButton: React.FC<{ label: string; onPress: () => void; full?: boolean }> = ({ label, onPress, full }) => (
  <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.btnPrimary, full && styles.btnFull]}>
    <Text style={styles.btnPrimaryText}>{label}</Text>
    <ChevronRight size={18} color="#FFFFFF" strokeWidth={2.8} />
  </TouchableOpacity>
);

const SecondaryButton: React.FC<{ label: string; onPress: () => void; full?: boolean }> = ({ label, onPress, full }) => (
  <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.btnSecondary, full && styles.btnFull]}>
    <Text style={styles.btnSecondaryText}>{label}</Text>
  </TouchableOpacity>
);

// Carrossel 3D contínuo das telas reais: gira constantemente em loop infinito (pausa ao passar o mouse)
const ShowcaseCarousel: React.FC<{
  items: Array<{ title: string; text: string }>;
  images: any[];
  screenWidth: number;
}> = ({ items, images, screenWidth }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [isTrackPaused, setIsTrackPaused] = useState<boolean>(false);

  const containerW = Math.min(screenWidth, 1180) - 24;
  const gap = screenWidth >= 900 ? 28 : 18;
  const itemW = screenWidth >= 1100 ? 236 : screenWidth >= 700 ? 216 : 196;
  const durationSec = Math.max(22, items.length * 5.2);

  // Injeta keyframes de rolagem infinita suave 60fps + flutuação 3D no Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('vc-showcase-3d-keyframes')) return;
    const style = document.createElement('style');
    style.id = 'vc-showcase-3d-keyframes';
    style.textContent = `
      @keyframes vcShowcaseMarquee {
        0% { transform: translate3d(0, 0, 0); }
        100% { transform: translate3d(-50%, 0, 0); }
      }
      @keyframes vcPhoneFloat3D {
        0%, 100% { transform: perspective(1400px) rotateY(-9deg) rotateX(3deg) translateY(0px); }
        50% { transform: perspective(1400px) rotateY(-4deg) rotateX(1.5deg) translateY(-8px); }
      }
    `;
    document.head.appendChild(style);
  }, []);

  if (Platform.OS !== 'web') {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap, paddingVertical: 14 }}>
        {items.map((item, i) => (
          <View key={item.title} style={{ width: itemW, gap: 6, alignItems: 'center' }}>
            <Image source={images[i]} style={{ width: itemW, height: Math.round(itemW * 2) }} resizeMode="contain" />
            <Text style={[styles.showcaseTitle, { textAlign: 'center' }]}>{item.title}</Text>
            <Text style={[styles.showcaseText, { textAlign: 'center' }]}>{item.text}</Text>
          </View>
        ))}
      </ScrollView>
    );
  }

  const isMobileShowcase = screenWidth < 768;

  // Duplica a lista para loop infinito sem costura
  const looped = [
    ...items.map((item, i) => ({ item, img: images[i], k: `a-${i}`, idx: i })),
    ...items.map((item, i) => ({ item, img: images[i], k: `b-${i}`, idx: i })),
  ];

  const resolveImgSrc = (asset: any): string | null => {
    if (typeof asset === 'string') return asset;
    if (asset && typeof asset.uri === 'string') return asset.uri;
    if (asset && typeof asset.default === 'string') return asset.default;
    return null;
  };

  return (
    <View style={{ width: containerW, alignSelf: 'center', position: 'relative' }}>
      {/* Brilho radial sutil de palco */}
      <div
        style={{
          position: 'absolute',
          top: '16%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '76%',
          height: '62%',
          background:
            'radial-gradient(ellipse at center, rgba(230, 30, 42, 0.18) 0%, rgba(230, 30, 42, 0.05) 45%, rgba(15, 15, 17, 0) 75%)',
          pointerEvents: 'none',
          filter: 'blur(26px)',
          zIndex: 0,
        }}
      />

      {/* Viewport com fade nas bordas por overlay (evita maskImage que derruba a nitidez Retina no mobile) */}
      <div
        onMouseEnter={() => setIsTrackPaused(true)}
        onMouseLeave={() => {
          setIsTrackPaused(false);
          setHoveredKey(null);
        }}
        onTouchStart={() => setIsTrackPaused(true)}
        onTouchEnd={() => setIsTrackPaused(false)}
        style={{
          position: 'relative',
          width: '100%',
          overflow: 'hidden',
          paddingTop: '24px',
          paddingBottom: '24px',
          zIndex: 1,
        }}
      >
        {/* Gradientes sutis nas laterais (substitui WebkitMaskImage sem borrar imagens no iOS/Android) */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: isMobileShowcase ? '28px' : '64px',
            background: 'linear-gradient(to right, #0F0F11 0%, rgba(15, 15, 17, 0) 100%)',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            right: 0,
            width: isMobileShowcase ? '28px' : '64px',
            background: 'linear-gradient(to left, #0F0F11 0%, rgba(15, 15, 17, 0) 100%)',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            width: 'max-content',
            animation: `vcShowcaseMarquee ${durationSec}s linear infinite`,
            animationPlayState: isTrackPaused ? 'paused' : 'running',
          }}
        >
          {looped.map(({ item, img, k, idx }) => {
            const isHovered = hoveredKey === k;
            const imgSrc = resolveImgSrc(img);
            const imgH = Math.round(itemW * 2.08);
            return (
              <div
                key={k}
                onMouseEnter={() => setHoveredKey(k)}
                onMouseLeave={() => setHoveredKey((prev) => (prev === k ? null : prev))}
                style={{
                  width: `${itemW}px`,
                  marginRight: `${gap}px`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    width: `${itemW}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    // No mobile evita preserve-3d/perspective para o Safari/Chrome nunca
                    // rasterizar os mockups em textura 1x borrada (mantém nitidez 3x Retina).
                    ...(isMobileShowcase
                      ? {}
                      : {
                          transformStyle: 'preserve-3d',
                          backfaceVisibility: 'hidden',
                          WebkitBackfaceVisibility: 'hidden',
                          animation: isHovered
                            ? 'none'
                            : `vcPhoneFloat3D 5.6s ease-in-out ${-(idx * 1.1)}s infinite`,
                          transform: isHovered
                            ? 'perspective(1400px) rotateY(0deg) rotateX(0deg) translateY(-12px) scale(1.04)'
                            : undefined,
                          transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                        }),
                  }}
                >
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={item.title}
                      draggable={false}
                      decoding="sync"
                      style={{
                        width: `${itemW}px`,
                        height: `${imgH}px`,
                        objectFit: 'contain',
                        display: 'block',
                      }}
                    />
                  ) : (
                    <Image
                      source={img}
                      style={{ width: itemW, height: imgH }}
                      resizeMode="contain"
                    />
                  )}
                  {/* Sombra de piso flutuante */}
                  <div
                    style={{
                      width: '76%',
                      height: '16px',
                      marginTop: '-4px',
                      borderRadius: '50%',
                      background: isHovered
                        ? 'radial-gradient(ellipse at center, rgba(230,30,42,0.42) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0) 78%)'
                        : 'radial-gradient(ellipse at center, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 75%)',
                      filter: 'blur(5px)',
                      transition: 'background 0.35s ease',
                    }}
                  />
                </div>
                <Text style={[styles.showcaseTitle, { textAlign: 'center', marginTop: 10 }]}>
                  {item.title}
                </Text>
                <Text style={[styles.showcaseText, { textAlign: 'center' }]}>{item.text}</Text>
              </div>
            );
          })}
        </div>
      </div>
    </View>
  );
};

const H2: React.FC<{ children: React.ReactNode; center?: boolean }> = ({ children, center }) => (
  <Text style={[styles.h2, center && { textAlign: 'center' }]}>{children}</Text>
);

// ── Tela ───────────────────────────────────────────────────────────────────
export const LandingScreen: React.FC = () => {
  useHeadlineFont();
  const { language, setLanguage, countryCode } = useApp();
  const lang = toLandingLanguage(language);
  const t = getLandingCopy(lang);
  const pricing = getPricingForRegion(language, countryCode);
  const showcaseImages = getShowcasePhoneImages(lang);
  const testimonials = TESTIMONIALS[lang];

  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const phoneWidth = isDesktop ? 300 : Math.min(280, width - 90);

  const scrollRef = useRef<ScrollView>(null);
  const pricingY = useRef(0);
  const howY = useRef(0);
  const heroBottom = useRef(700);
  const offerTracked = useRef(false);
  const [showSticky, setShowSticky] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('3_months');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [scienceOpen, setScienceOpen] = useState(false);

  // Funil VSL fechado (/vsl, /vsl-br, /vsl-pt, /vsl-it): esconde toda a LP até o narrador falar o preço
  const [isVslGateRoute] = useState<boolean>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    return /^\/vsl(-pt|-br|-it)?\/?$/i.test(window.location.pathname);
  });

  const [vslUnlocked, setVslUnlocked] = useState<boolean>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return true;
    const isGate = /^\/vsl(-pt|-br|-it)?\/?$/i.test(window.location.pathname);
    if (!isGate) return true;
    try {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('unlock') === '1') return true;
      return window.localStorage.getItem('vc_vsl_unlocked') === '1';
    } catch {
      return false;
    }
  });

  // Auto-seleciona idioma em /vsl-it ou /vsl-br / /vsl-pt
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const p = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    if (p === '/vsl-it' && lang !== 'it') setLanguage('it');
    else if ((p === '/vsl-br' || p === '/vsl-pt') && lang !== 'pt') setLanguage('pt');
  }, []);

  const handlePitchUnlock = () => {
    setVslUnlocked(true);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('vc_vsl_unlocked', '1');
      } catch {}
    }
  };

  const vslLocked = isVslGateRoute && !vslUnlocked;
  const [scienceModuleId, setScienceModuleId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [langOpen, setLangOpen] = useState(false);

  const openScienceModal = (moduleId: string | null = null) => {
    setScienceModuleId(moduleId);
    setScienceOpen(true);
  };

  const planValue = (plan: PlanId) => {
    const digits = pricing.plans[plan].totalDisplay.replace(/[^\d,.]/g, '');
    const normalized = /,\d{2}$/.test(digits) ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, '');
    const n = parseFloat(normalized);
    return isNaN(n) ? 0 : n;
  };
  const planNames: Record<PlanId, string> = { '1_month': t.pricing.plan1, '3_months': t.pricing.plan3, '6_months': t.pricing.plan6 };

  const scrollTo = (y: number) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 70), animated: true });
  const scrollToPricing = () => scrollTo(pricingY.current);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const viewport = e.nativeEvent.layoutMeasurement.height;
    const nearPricing = y + viewport > pricingY.current + 120 && y < pricingY.current + 900;
    if (nearPricing && !offerTracked.current && pricingY.current > 0) {
      offerTracked.current = true;
      trackOfferView({ sport: 'volleyball', currency: pricing.currency, value: planValue('3_months') });
    }
    const shouldShow = !isDesktop && y > heroBottom.current && !nearPricing;
    if (shouldShow !== showSticky) setShowSticky(shouldShow);
  };

  // VSL Fechada: os planos aparecem abaixo do vídeo no destravamento → conta como "viu os planos"
  useEffect(() => {
    if (!isVslGateRoute || vslLocked || offerTracked.current) return;
    offerTracked.current = true;
    trackOfferView({ sport: 'volleyball', currency: pricing.currency, value: planValue('3_months') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVslGateRoute, vslLocked]);

  const startCheckout = () => {
    if (VSL_BY_LANG[lang]) sendVslTrack('cta_click', lang, 0, lang === 'it' ? 401 : 377);
    trackInitiateCheckout({ planId: selectedPlan, value: planValue(selectedPlan), currency: pricing.currency, sport: 'volleyball' });
    setCheckoutOpen(true);
  };

  const openLink = (href: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = href;
  };

  // Versão compacta (abaixo da VSL): uma linha por plano, para o botão de compra caber na tela
  const planCardCompact = (plan: PlanId) => {
    const p = pricing.plans[plan];
    const selected = selectedPlan === plan;
    const badge = plan === '3_months' ? t.pricing.save3 : plan === '6_months' ? t.pricing.save6 : null;
    const billed = plan === '1_month' ? t.pricing.billed1 : plan === '3_months' ? t.pricing.billed3 : t.pricing.billed6;
    return (
      <TouchableOpacity
        key={plan}
        activeOpacity={0.9}
        onPress={() => setSelectedPlan(plan)}
        style={[styles.planCardCompact, selected && styles.planCardSelected]}
      >
        {plan === '3_months' ? (
          <View style={[styles.popularBadge, { top: -9 }]}>
            <Text style={styles.popularText}>{t.pricing.popular}</Text>
          </View>
        ) : null}
        <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={[styles.planName, { fontSize: 15 }]}>{planNames[plan]}</Text>
            {badge ? (
              <View style={[styles.saveBadge, plan === '6_months' && styles.saveBadgeGreen]}>
                <Text style={[styles.saveText, plan === '6_months' && { color: Colors.accentGreen }]}>{badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.planBilled, { fontSize: 11.5 }]} numberOfLines={2}>
            {p.totalDisplay} · {billed}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.planPerDay, { fontSize: 19 }]}>{p.perDayDisplay}</Text>
          <Text style={[styles.planPerDayLabel, { fontSize: 11 }]}>{t.pricing.perDay}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const planCard = (plan: PlanId) => {
    const p = pricing.plans[plan];
    const selected = selectedPlan === plan;
    const badge = plan === '3_months' ? t.pricing.save3 : plan === '6_months' ? t.pricing.save6 : null;
    const billed = plan === '1_month' ? t.pricing.billed1 : plan === '3_months' ? t.pricing.billed3 : t.pricing.billed6;
    return (
      <TouchableOpacity
        key={plan}
        activeOpacity={0.9}
        onPress={() => setSelectedPlan(plan)}
        style={[styles.planCard, isDesktop && { flex: 1 }, selected && styles.planCardSelected]}
      >
        {plan === '3_months' ? (
          <View style={styles.popularBadge}>
            <Text style={styles.popularText}>{t.pricing.popular}</Text>
          </View>
        ) : null}
        <View style={styles.planTop}>
          <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
          <Text style={styles.planName}>{planNames[plan]}</Text>
          {badge ? (
            <View style={[styles.saveBadge, plan === '6_months' && styles.saveBadgeGreen]}>
              <Text style={[styles.saveText, plan === '6_months' && { color: Colors.accentGreen }]}>{badge}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.planPriceRow}>
          <Text style={styles.planPerDay}>{p.perDayDisplay}</Text>
          <Text style={styles.planPerDayLabel}>{t.pricing.perDay}</Text>
        </View>
        <Text style={styles.planBilled}>
          {p.totalDisplay} · {billed}
          {plan !== '1_month' ? ` (${p.perMonthDisplay}${t.pricing.perMonth})` : ''}
        </Text>
      </TouchableOpacity>
    );
  };

  const titleSize = isDesktop ? 64 : Math.min(44, Math.round(width * 0.112));

  return (
    <View style={styles.root}>
      <ScrollView ref={scrollRef} style={styles.root} onScroll={onScroll} scrollEventThrottle={64} stickyHeaderIndices={[0]}>
        {/* Topo fixo */}
        <View style={styles.nav}>
          <View style={[styles.navInner, vslLocked && { justifyContent: 'center' }]}>
            <VertiCamLogo size="medium" />
            {!vslLocked ? (
              <View style={styles.navRight}>
              {isDesktop ? (
                <>
                  <Text style={styles.navLink} onPress={() => scrollTo(howY.current)}>
                    {t.nav.how}
                  </Text>
                  <Text style={styles.navLink} onPress={scrollToPricing}>
                    {t.nav.plans}
                  </Text>
                </>
              ) : null}
              <View style={{ zIndex: 50 }}>
                <TouchableOpacity
                  onPress={() => setLangOpen((o) => !o)}
                  style={[styles.globeBtn, langOpen && styles.globeBtnOn]}
                  accessibilityLabel="Language"
                  activeOpacity={0.8}
                >
                  <Globe size={18} color={Colors.textPrimary} strokeWidth={2} />
                </TouchableOpacity>
                {langOpen ? (
                  <View style={styles.langMenu}>
                    {LANGS.map(([code, label]) => (
                      <TouchableOpacity
                        key={code}
                        onPress={() => {
                          setLanguage(code);
                          setLangOpen(false);
                        }}
                        style={[styles.langItem, lang === code && styles.langItemOn]}
                      >
                        <Text style={[styles.langItemText, lang === code && { color: Colors.textPrimary }]}>{label}</Text>
                        {lang === code ? <View style={styles.langCheck} /> : null}
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => openLink('/?login=true')} style={styles.loginBtn}>
                <Text style={styles.loginText}>{t.nav.login}</Text>
              </TouchableOpacity>
            </View>
            ) : null}
          </View>
        </View>

        {/* Hero */}
        {(() => {
          // Na VSL fechada o layout não muda ao liberar a página: trocar de layout recriava o player
          // e parava o vídeo bem na hora do preço (desktop).
          const vslCfg = VSL_BY_LANG[lang] || (isVslGateRoute ? VSL_BY_LANG.pt : undefined);
          const mobileVslMode = Boolean(vslCfg) && (!isDesktop || isVslGateRoute);
          const vslTitleSize = isDesktop && isVslGateRoute
            ? 34
            : mobileVslMode
              ? Math.min(21, Math.max(17, Math.floor((width - 36) / 16.5)))
              : titleSize;

          if (mobileVslMode && vslCfg) {
            // Mobile VSL-first (e também /vsl fechado em qualquer tela): Micro-tag + Headline + Vídeo VTurb
            return (
              <View
                style={[styles.hero, { paddingTop: vslLocked ? 22 : 16, paddingBottom: vslLocked ? 64 : 34 }]}
                onLayout={(e) => (heroBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
              >
                <HeroCurves />
                <View style={[styles.inner, { alignItems: 'center', gap: 14, width: '100%' }]}>
                  <View style={{ alignItems: 'center', gap: 8, width: '100%', paddingHorizontal: 4 }}>
                    <View
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: 'rgba(230, 30, 42, 0.14)',
                        borderWidth: 1,
                        borderColor: 'rgba(230, 30, 42, 0.45)',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.9, fontFamily: Fonts.body }}>
                        {vslCfg.eyebrow}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.heroTitle,
                        {
                          fontSize: vslTitleSize,
                          lineHeight: Math.round(vslTitleSize * 1.28),
                          textAlign: 'center',
                          width: '100%',
                        },
                      ]}
                    >
                      {`${vslCfg.headlineA}\n`}
                      <Text
                        style={[
                          styles.highlight,
                          Platform.OS === 'web' ? ({ whiteSpace: 'normal', paddingHorizontal: 6 } as any) : null,
                        ]}
                      >
                        {` ${vslCfg.headlineHighlight} `}
                      </Text>
                      {`\n${vslCfg.headlineB}`}
                    </Text>
                  </View>

                  <HeroVslPlayer
                    lang={VSL_BY_LANG[lang] ? lang : 'pt'}
                    width={isDesktop ? 340 : phoneWidth}
                    compact={!isDesktop}
                    onPitchUnlock={handlePitchUnlock}
                  />

                  {/* Selo de autoridade: visível desde o início (antes do destravamento) */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => openScienceModal(null)}
                    accessibilityRole="button"
                    style={[styles.vslScienceBadge, { width: isDesktop ? 340 : phoneWidth }]}
                  >
                    <BookOpen size={18} color={RED} strokeWidth={2.4} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={styles.vslScienceBadgeTitle}>{t.science.vslBadgeTitle}</Text>
                      <Text style={styles.vslScienceBadgeCta}>{t.science.vslBadgeCta} →</Text>
                    </View>
                  </TouchableOpacity>

                  {!vslLocked && isVslGateRoute ? (
                    // VSL Fechada: assim que o narrador fala o preço, os planos aparecem logo
                    // abaixo do vídeo (sem precisar rolar até a seção de planos).
                    <View style={{ width: '100%', maxWidth: 520, gap: 10, marginTop: 6 }}>
                      <Text style={[styles.vslPlansTitle]}>{t.pricing.title}</Text>
                      <View style={{ gap: 10 }}>
                        {(['1_month', '3_months', '6_months'] as PlanId[]).map(planCardCompact)}
                      </View>
                      <PrimaryButton label={t.pricing.cta} onPress={startCheckout} full />
                      <Text style={[styles.renews, { textAlign: 'center' }]}>{t.pricing.renews}</Text>
                      <View style={[styles.secureRow, { justifyContent: 'center' }]}>
                        <Lock size={13} color={Colors.textSecondary} />
                        <Text style={styles.secureText}>{t.pricing.secure}</Text>
                      </View>
                      <TouchableOpacity activeOpacity={0.8} onPress={() => scrollTo(howY.current)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
                        <Text style={styles.heroScienceLinkText}>{t.hero.secondary}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : !vslLocked ? (
                    <View style={{ width: '100%', gap: 12, marginTop: 8 }}>
                      <Text style={[styles.heroSubtitle, { textAlign: 'center', fontSize: 15, lineHeight: 22 }]}>
                        {vslCfg.subtitle}
                      </Text>
                      <View style={[styles.heroButtons, { flexDirection: 'column' }]}>
                        <PrimaryButton label={t.hero.cta} onPress={scrollToPricing} full />
                        <SecondaryButton label={t.hero.secondary} onPress={() => scrollTo(howY.current)} full />
                      </View>
                      <Text style={[styles.heroMicro, { textAlign: 'center' }]}>{t.hero.micro}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }

          return (
            <View style={styles.hero} onLayout={(e) => (heroBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
              <HeroCurves />
              <View style={[styles.inner, isDesktop && styles.heroRow]}>
                <View style={[styles.heroText, isDesktop && { flex: 1, minWidth: 0 }]}>
                  {vslCfg ? (
                    <View
                      style={{
                        alignSelf: 'flex-start',
                        paddingHorizontal: 12,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: 'rgba(230, 30, 42, 0.14)',
                        borderWidth: 1,
                        borderColor: 'rgba(230, 30, 42, 0.45)',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.9, fontFamily: Fonts.body }}>
                        {vslCfg.eyebrow}
                      </Text>
                    </View>
                  ) : null}
                  <Text
                    style={[
                      styles.heroTitle,
                      {
                        fontSize: vslCfg ? Math.min(40, titleSize) : titleSize,
                        lineHeight: Math.round((vslCfg ? Math.min(40, titleSize) : titleSize) * 1.16),
                      },
                    ]}
                  >
                    {vslCfg ? (
                      <>
                        {`${vslCfg.headlineA}\n`}
                        <Text style={styles.highlight}>{` ${vslCfg.headlineHighlight} `}</Text>
                        {`\n${vslCfg.headlineB}`}
                      </>
                    ) : (
                      <>
                        {t.hero.titleA.toUpperCase()} <Text style={styles.highlight}>{` ${t.hero.highlight.toUpperCase()} `}</Text>{' '}
                        {t.hero.titleB.toUpperCase()}
                      </>
                    )}
                  </Text>
                  <Text style={styles.heroSubtitle}>{vslCfg ? vslCfg.subtitle : t.hero.subtitle}</Text>
                  <View style={[styles.heroButtons, !isDesktop && { flexDirection: 'column' }]}>
                    <PrimaryButton label={t.hero.cta} onPress={scrollToPricing} full={!isDesktop} />
                    <SecondaryButton label={t.hero.secondary} onPress={() => scrollTo(howY.current)} full={!isDesktop} />
                  </View>
                  <Text style={styles.heroMicro}>{t.hero.micro}</Text>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => openScienceModal(null)}
                    style={styles.heroScienceLinkRow}
                  >
                    <Text style={styles.heroScienceLinkText}>{t.science.heroPill} (PubMed)</Text>
                    <ChevronRight size={13} color={Colors.textSecondary} strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>
                <View style={[styles.phoneWrap, isDesktop && { flex: 0.8, marginTop: 0 }]}>
                  {vslCfg ? (
                    <HeroVslPlayer lang={lang} width={phoneWidth} />
                  ) : (
                    <LivePhone t={t.phone} lang={lang} width={phoneWidth} />
                  )}
                </View>
              </View>
            </View>
          );
        })()}

        {/* Recursos — ocultos em /vsl até o narrador falar o preço */}
        {!vslLocked ? (
          <>
        <View style={styles.section}>
          <View style={styles.inner}>
            <H2>{t.features.title}</H2>
            <View style={styles.grid}>
              {t.features.items.map((item, i) => {
                const Icon = FEATURE_ICONS[i % FEATURE_ICONS.length];
                return (
                  <View key={item.title} style={[styles.featureCard, isDesktop && styles.featureCardHalf]}>
                    <View style={styles.iconBox}>
                      <Icon size={18} color={RED} strokeWidth={2.4} />
                    </View>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardText}>{item.text}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* A descoberta */}
        <View style={[styles.section, styles.sectionTint]}>
          <View style={[styles.inner, isDesktop && styles.twoCol, { gap: isDesktop ? 40 : 26 }]}>
            <View style={[{ gap: 14 }, isDesktop && { flex: 1.05 }]}>
              <View style={styles.discoveryKickerPill}>
                <View style={styles.discoveryKickerDot} />
                <Text style={styles.discoveryKickerText}>{t.discovery.kicker}</Text>
              </View>
              <H2>{t.discovery.title}</H2>
              <Text style={styles.body}>{t.discovery.text}</Text>
              <View style={{ gap: 10, marginTop: 6 }}>
                {t.discovery.problems.map((p) => (
                  <View key={p} style={styles.discoveryProblemCard}>
                    <View style={styles.discoveryProblemIcon}>
                      <X size={13} color={RED} strokeWidth={3} />
                    </View>
                    <Text style={styles.discoveryProblemText}>{p}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Card de Telemetria da Curva OPL */}
            <View style={[styles.oplCard, isDesktop && { flex: 0.95 }]}>
              <View style={styles.oplTopRow}>
                <Text style={styles.oplBadge}>{t.discovery.curveBadge}</Text>
                <View style={styles.oplVelocityPill}>
                  <Text style={styles.oplVelocityText}>{lang === 'en' ? '~1.0 m/s' : '~1,0 m/s'}</Text>
                </View>
              </View>

              <View style={styles.oplHeroRow}>
                <Text style={styles.oplHeroValue}>~20 cm</Text>
                <View style={styles.oplZoneBadge}>
                  <Text style={styles.oplZoneBadgeText}>
                    {lang === 'en' ? '18.5–21.5 cm' : '18,5–21,5 cm'}
                  </Text>
                </View>
              </View>
              <Text style={styles.oplSubtitle}>{t.discovery.statLabel}</Text>

              {/* Curva de Potência x Carga (SVG) */}
              <View style={styles.oplChartWrap}>
                <View style={styles.oplPeakTagWrap}>
                  <Text style={styles.oplPeakTag}>{t.discovery.peakLabel}</Text>
                </View>
                <Svg width="100%" height={132} viewBox="0 0 360 132" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id="oplZoneGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={RED} stopOpacity="0.28" />
                      <Stop offset="1" stopColor={RED} stopOpacity="0.02" />
                    </LinearGradient>
                    <LinearGradient id="oplCurveGrad" x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0" stopColor="#52525B" stopOpacity="0.85" />
                      <Stop offset="0.36" stopColor="#71717A" stopOpacity="0.95" />
                      <Stop offset="0.5" stopColor={RED} stopOpacity="1" />
                      <Stop offset="0.64" stopColor="#71717A" stopOpacity="0.95" />
                      <Stop offset="1" stopColor="#52525B" stopOpacity="0.85" />
                    </LinearGradient>
                  </Defs>

                  {/* Linhas de grade sutis */}
                  <Line x1="12" y1="36" x2="348" y2="36" stroke="#222228" strokeWidth="1" />
                  <Line x1="12" y1="74" x2="348" y2="74" stroke="#222228" strokeWidth="1" />
                  <Line x1="12" y1="114" x2="348" y2="114" stroke="#2A2A32" strokeWidth="1.2" />

                  {/* Faixa destacada da Zona Ótima (18,5–21,5 cm) */}
                  <Rect x="142" y="12" width="76" height="102" rx="6" fill="url(#oplZoneGrad)" />
                  <Line x1="142" y1="14" x2="142" y2="114" stroke={RED} strokeOpacity="0.32" strokeDasharray="3 3" strokeWidth="1" />
                  <Line x1="218" y1="14" x2="218" y2="114" stroke={RED} strokeOpacity="0.32" strokeDasharray="3 3" strokeWidth="1" />

                  {/* Curva de sino Força × Velocidade */}
                  <Path
                    d="M 16 110 C 68 106, 118 22, 180 22 C 242 22, 292 106, 344 110"
                    fill="none"
                    stroke="url(#oplCurveGrad)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Destaque carmesim no topo da curva */}
                  <Path
                    d="M 136 38 C 152 26, 166 22, 180 22 C 194 22, 208 26, 224 38"
                    fill="none"
                    stroke={RED}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />

                  {/* Linha vertical até o pico + ponto brilhante */}
                  <Line x1="180" y1="22" x2="180" y2="114" stroke={RED} strokeOpacity="0.55" strokeDasharray="3 4" strokeWidth="1.2" />
                  <Circle cx="180" cy="22" r="11" fill={RED} fillOpacity="0.22" />
                  <Circle cx="180" cy="22" r="5.5" fill={RED} stroke="#FFFFFF" strokeWidth="2" />
                </Svg>
              </View>

              <View style={styles.oplAxisRow}>
                <Text style={styles.oplAxisSide}>{t.discovery.heavyLabel}</Text>
                <Text style={styles.oplAxisCenter}>{lang === 'en' ? '18.5–21.5 cm' : '18,5–21,5 cm'}</Text>
                <Text style={[styles.oplAxisSide, { textAlign: 'right' }]}>{t.discovery.lightLabel}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Base Científica: 380 estudos reais (Bento premium centralizado) */}
        <View style={styles.section}>
          <View style={[styles.inner, { alignItems: 'center', gap: 22 }]}>
            <View style={{ alignItems: 'center', gap: 12, maxWidth: 740 }}>
              <View style={styles.scienceTopPill}>
                <BookOpen size={13} color={RED} strokeWidth={2.5} />
                <Text style={styles.scienceBadgeText}>{t.science.kicker}</Text>
              </View>
              <H2 center>{t.science.title}</H2>
              <Text style={[styles.body, styles.scienceLead]}>{t.science.text}</Text>
            </View>

            {/* 3 Cards de Contraste (380 · +7 anos · R$ 40 mil) */}
            <View style={[styles.scienceBentoRow, !isDesktop && { flexDirection: 'column' }]}>
              {t.science.stats.map((st, idx) => (
                <View
                  key={st.value}
                  style={[
                    styles.scienceBentoCard,
                    isDesktop && { flex: 1 },
                    idx === 0 && styles.scienceBentoCardFeatured,
                  ]}
                >
                  <Text
                    style={[
                      styles.scienceBentoValue,
                      st.accent === 'red' && { color: RED },
                      st.accent === 'cyan' && { color: '#38BDF8' },
                    ]}
                  >
                    {st.value}
                  </Text>
                  <Text style={styles.scienceBentoLabel}>{st.label}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => openScienceModal(null)}
              style={styles.scienceCtaBtn}
            >
              <BookOpen size={16} color="#FFFFFF" strokeWidth={2.3} />
              <Text style={styles.scienceCtaText}>{t.science.cta}</Text>
              <ChevronRight size={16} color="#FFFFFF" strokeWidth={2.4} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Como funciona */}
        <View style={styles.section} onLayout={(e) => (howY.current = e.nativeEvent.layout.y)}>
          <View style={styles.inner}>
            <H2>{t.how.title}</H2>
            <View style={[styles.stepsRow, !isDesktop && { flexDirection: 'column' }]}>
              {t.how.steps.map((step, i) => {
                const Icon = STEP_ICONS[i % STEP_ICONS.length];
                return (
                  <View key={step.title} style={[styles.stepCard, isDesktop && { flex: 1 }]}>
                    <View style={styles.stepHead}>
                      <Text style={styles.stepNumber}>0{i + 1}</Text>
                      <Icon size={18} color={RED} strokeWidth={2.4} />
                    </View>
                    <Text style={styles.cardTitle}>{step.title}</Text>
                    <Text style={styles.cardText}>{step.text}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Telas reais */}
        <View style={[styles.section, styles.sectionTint]}>
          <View style={styles.inner}>
            <View style={{ alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <View
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 5,
                  borderRadius: 20,
                  backgroundColor: 'rgba(230, 30, 42, 0.12)',
                  borderWidth: 1,
                  borderColor: 'rgba(230, 30, 42, 0.32)',
                }}
              >
                <Text style={[styles.kicker, { fontSize: 11, letterSpacing: 1.6 }]}>
                  VERTICAM APP
                </Text>
              </View>
              <H2 center>{t.showcase.title}</H2>
            </View>
            <ShowcaseCarousel items={t.showcase.items} images={showcaseImages} screenWidth={width} />
          </View>
        </View>

        {/* Depoimentos reais (só aparece quando houver) */}
        {testimonials.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.inner}>
              <H2>{t.testimonials.title}</H2>
              <View style={styles.grid}>
                {testimonials.map((item) => (
                  <View key={item.name} style={[styles.featureCard, isDesktop && styles.featureCardHalf]}>
                    {typeof item.resultCm === 'number' ? (
                      <Text style={styles.testimonialGain}>{t.testimonials.gain.replace('{{cm}}', String(item.resultCm))}</Text>
                    ) : null}
                    <Text style={styles.cardText}>“{item.text}”</Text>
                    <Text style={styles.testimonialName}>
                      {item.name} · <Text style={{ color: Colors.textMuted, fontWeight: '500' }}>{item.detail}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ) : null}

        {/* Planos */}
        <View style={styles.section} onLayout={(e) => (pricingY.current = e.nativeEvent.layout.y)}>
          <View style={styles.inner}>
            <H2 center>{t.pricing.title}</H2>
            <Text style={[styles.body, { textAlign: 'center' }]}>{t.pricing.subtitle}</Text>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => openScienceModal(null)}
              style={styles.pricingScienceCallout}
            >
              <Text style={styles.pricingScienceQuote}>“{t.science.text}”</Text>
              <View style={styles.pricingScienceFoot}>
                <BookOpen size={13} color={RED} strokeWidth={2.5} />
                <Text style={styles.pricingScienceLink}>{t.science.cta}</Text>
                <ChevronRight size={13} color={RED} strokeWidth={2.5} />
              </View>
            </TouchableOpacity>
            <View style={[styles.plans, isDesktop && { flexDirection: 'row', alignItems: 'stretch' }]}>
              {(['1_month', '3_months', '6_months'] as PlanId[]).map(planCard)}
            </View>
            <View style={styles.pricingCtaWrap}>
              <PrimaryButton label={t.pricing.cta} onPress={startCheckout} full />
              <Text style={styles.renews}>{t.pricing.renews}</Text>
              <View style={styles.secureRow}>
                <Lock size={13} color={Colors.textSecondary} />
                <Text style={styles.secureText}>{t.pricing.secure}</Text>
              </View>
            </View>
            <View style={styles.guarantee}>
              <ShieldCheck size={32} color={Colors.accentGreen} strokeWidth={2} />
              <View style={{ flex: 1 }}>
                <Text style={styles.guaranteeTitle}>{t.guarantee.title}</Text>
                <Text style={styles.cardText}>{t.guarantee.text}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Dúvidas */}
        <View style={[styles.section, styles.sectionTint]}>
          <View style={[styles.inner, { maxWidth: 760 }]}>
            <H2>{t.faq.title}</H2>
            <View style={styles.faqList}>
              {t.faq.items.map((item, i) => {
                const open = openFaq === i;
                return (
                  <TouchableOpacity key={item.q} activeOpacity={0.85} onPress={() => setOpenFaq(open ? null : i)} style={styles.faqItem}>
                    <View style={styles.faqHead}>
                      <Text style={styles.faqQ}>{item.q}</Text>
                      <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
                        <ChevronDown size={18} color={Colors.textSecondary} />
                      </View>
                    </View>
                    {open ? <Text style={styles.faqA}>{item.a}</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Faixa final */}
        <View style={{ backgroundColor: '#0F0F11' }}>
          <Wave color={RED} />
        </View>
        <View style={styles.finalBand}>
          <View style={[styles.inner, { alignItems: isDesktop ? 'flex-start' : 'stretch' }]}>
            <Text style={[styles.finalTitle, { fontSize: isDesktop ? 46 : 32, lineHeight: isDesktop ? 52 : 37 }]}>
              {t.final.title.toUpperCase()}
            </Text>
            <Text style={styles.finalSubtitle}>{t.final.subtitle}</Text>
            <TouchableOpacity activeOpacity={0.9} onPress={scrollToPricing} style={[styles.btnWhite, !isDesktop && styles.btnFull]}>
              <Text style={styles.btnWhiteText}>{t.final.cta}</Text>
              <ChevronRight size={18} color={RED} strokeWidth={2.8} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Rodapé */}
        <View style={styles.footer}>
          <View style={[styles.inner, isDesktop && { flexDirection: 'row', gap: 60 }]}>
            <View style={[{ gap: 10 }, isDesktop && { flex: 1.4 }]}>
              <VertiCamLogo size="small" />
              <Text style={styles.footerTagline}>{t.footer.tagline}</Text>
            </View>
            <View style={[styles.footerCol, isDesktop && { flex: 1, marginTop: 0 }]}>
              <Text style={styles.footerHead}>{t.footer.product}</Text>
              <Text style={styles.footerLink} onPress={() => scrollTo(howY.current)}>
                {t.nav.how}
              </Text>
              <Text style={styles.footerLink} onPress={scrollToPricing}>
                {t.nav.plans}
              </Text>
              <Text style={styles.footerLink} onPress={() => openLink('/?login=true')}>
                {t.nav.login}
              </Text>
            </View>
            <View style={[styles.footerCol, isDesktop && { flex: 1, marginTop: 0 }]}>
              <Text style={styles.footerHead}>{t.footer.legal}</Text>
              <Text style={styles.footerLink} onPress={() => openLink('/terms')}>
                {t.footer.terms}
              </Text>
              <Text style={styles.footerLink} onPress={() => openLink('/privacy')}>
                {t.footer.privacy}
              </Text>
            </View>
          </View>
          <View style={[styles.inner, styles.footerBottom]}>
            <Text style={styles.footerRights}>
              © {new Date().getFullYear()} VertiCam · {t.footer.rights}
            </Text>
          </View>
        </View>
          </>
        ) : null}
      </ScrollView>

      {/* Botão fixo no celular */}
      {showSticky && !vslLocked ? (
        <View style={styles.sticky}>
          <View style={{ flex: 1 }}>
            <Text style={styles.stickyPrice}>
              {pricing.plans['3_months'].perDayDisplay} <Text style={styles.stickyPriceLabel}>{t.pricing.perDay}</Text>
            </Text>
            <Text style={styles.stickySub}>{t.guarantee.title}</Text>
          </View>
          <TouchableOpacity activeOpacity={0.9} onPress={scrollToPricing} style={styles.stickyBtn}>
            <Text style={styles.stickyBtnText}>{t.stickyCta}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <StripeEmbeddedCheckoutModal
        visible={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        planId={selectedPlan}
        planName={planNames[selectedPlan]}
        planPrice={pricing.plans[selectedPlan].totalDisplay}
      />

      <ScienceLibraryModal
        visible={scienceOpen}
        onClose={() => setScienceOpen(false)}
        lang={lang}
        initialModuleId={scienceModuleId}
      />
    </View>
  );
};

const solidShadow = (color: string) => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 1,
  shadowRadius: 0,
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  inner: { maxWidth: 1080, width: '100%', alignSelf: 'center', paddingHorizontal: 20, gap: 14 },

  nav: {
    zIndex: 20,
    backgroundColor: 'rgba(10,10,11,0.92)',
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(10px)' } as any) : null),
  },
  navInner: {
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  navLink: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  globeBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  globeBtnOn: { backgroundColor: Colors.surfaceHighlight },
  langMenu: {
    position: 'absolute',
    top: 44,
    right: 0,
    width: 160,
    backgroundColor: '#17171A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  langItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8 },
  langItemOn: { backgroundColor: Colors.surfaceHighlight },
  langItemText: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  langCheck: { width: 7, height: 7, borderRadius: 4, backgroundColor: RED },
  loginBtn: { backgroundColor: RED, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, ...solidShadow(RED_DARK) },
  loginText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  hero: { paddingTop: 44, paddingBottom: 56, overflow: 'hidden', backgroundColor: '#100B0C' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 40 },
  heroText: { gap: 18 },
  heroTitle: { color: Colors.textPrimary, fontFamily: HEADLINE_FONT, fontWeight: '900', letterSpacing: -0.5 },
  highlight: {
    backgroundColor: RED,
    color: '#FFFFFF',
  },
  heroSubtitle: { color: Colors.textSecondary, fontSize: 17, lineHeight: 26, maxWidth: 520, fontFamily: Fonts.body },
  heroButtons: { flexDirection: 'row', gap: 12, marginTop: 4 },
  heroMicro: { color: Colors.textMuted, fontSize: 12.5, lineHeight: 18 },
  phoneWrap: { alignItems: 'center', marginTop: 36 },

  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: RED,
    borderRadius: 12,
    height: 54,
    paddingHorizontal: 24,
    ...solidShadow(RED_DARK),
  },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', fontFamily: Fonts.display },
  btnSecondary: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1A1A1D',
    borderRadius: 12,
    height: 54,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: '#2E2E33',
    ...solidShadow('#000000'),
  },
  btnSecondaryText: { color: Colors.textPrimary, fontSize: 16, fontWeight: '700', fontFamily: Fonts.display },
  btnFull: { alignSelf: 'stretch' },
  btnWhite: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    height: 54,
    paddingHorizontal: 26,
    marginTop: 6,
    ...solidShadow('rgba(0,0,0,0.35)'),
  },
  btnWhiteText: { color: RED, fontSize: 16, fontWeight: '800', fontFamily: Fonts.display },

  // Celular
  phone: {
    backgroundColor: '#0C0C0E',
    borderRadius: 40,
    borderWidth: 6,
    borderColor: '#2A2A2E',
    overflow: 'hidden',
    shadowColor: RED,
    shadowOpacity: 0.25,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 10 },
  },
  phoneNotch: { position: 'absolute', top: 10, alignSelf: 'center', width: 90, height: 24, borderRadius: 14, backgroundColor: '#000' },
  phoneStatus: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 14 },
  phoneTime: { color: Colors.textPrimary, fontSize: 12, fontWeight: '700' },
  phoneDots: { color: Colors.textPrimary, fontSize: 8, marginTop: 2 },
  phoneBody: { paddingHorizontal: 10, paddingTop: 18, gap: 8 },
  viewfinder: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1B1416',
    borderWidth: 1,
    borderColor: '#2A2023',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  vfTop: { position: 'absolute', top: 8, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: RED },
  recText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', fontFamily: Fonts.mono },
  vfTag: { color: 'rgba(255,255,255,0.6)', fontSize: 9, fontFamily: Fonts.mono },
  flightBadge: {
    position: 'absolute',
    top: 30,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'flex-end',
  },
  flightLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 8.5, fontFamily: Fonts.mono },
  flightValue: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', fontFamily: Fonts.mono },
  vfShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.08)' },
  freezeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 6,
    alignItems: 'center',
    gap: 5,
  },
  freezeFloorLine: {
    width: '88%',
    borderTopWidth: 2,
    borderStyle: 'dashed',
  },
  freezeMarkPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  freezeMarkText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    fontFamily: Fonts.mono,
    letterSpacing: 0.5,
  },
  eventCardsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  eventCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#141417',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 4,
    gap: 1,
  },
  vfBottom: { position: 'absolute', bottom: 6, left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between' },
  eventTag: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  eventLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 8.5, fontWeight: '800', fontFamily: Fonts.mono },
  eventValue: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', fontFamily: Fonts.mono },
  calcText: { color: Colors.textSecondary, fontSize: 15, fontWeight: '700', marginTop: 14, marginBottom: 12, fontFamily: Fonts.mono },
  resultRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8 },
  phoneGreeting: { color: Colors.textMuted, fontSize: 12, paddingHorizontal: 4 },
  phoneName: { color: Colors.textPrimary, fontSize: 19, fontWeight: '800', paddingHorizontal: 4, marginTop: -8 },
  phoneCard: { backgroundColor: Colors.cardBackground, borderRadius: 18, borderWidth: 1, borderColor: Colors.cardBorder, padding: 14, gap: 4 },
  phoneCardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  phoneKicker: { color: RED, fontSize: 10, fontWeight: '800', letterSpacing: 1, fontFamily: Fonts.mono },
  phoneSet: { color: Colors.textMuted, fontSize: 10.5, fontFamily: Fonts.mono },
  phoneNumberRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 6 },
  phoneNumber: { color: Colors.textPrimary, fontSize: 40, fontWeight: '800', fontFamily: Fonts.mono, letterSpacing: -1 },
  phoneUnit: { color: Colors.textSecondary, fontSize: 16, fontFamily: Fonts.mono },
  phoneLabel: { color: Colors.textMuted, fontSize: 11, marginTop: -4 },
  zoneTrack: { height: 10, borderRadius: 5, backgroundColor: '#242428', marginTop: 12 },
  zoneBand: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(16,185,129,0.45)', borderRadius: 5 },
  zoneMarker: { position: 'absolute', top: -4, width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: '#0C0C0E' },
  zoneCaption: { color: Colors.textMuted, fontSize: 10, marginTop: 6, fontFamily: Fonts.mono },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 8,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 11.5, fontWeight: '800' },
  phoneNext: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#17171A',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  phoneNextLabel: { color: Colors.textMuted, fontSize: 11 },
  phoneNextValue: { color: Colors.textPrimary, fontSize: 17, fontWeight: '800', fontFamily: Fonts.mono },
  deltaPill: { backgroundColor: 'rgba(230,30,42,0.18)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  deltaText: { color: '#FF6B73', fontSize: 12, fontWeight: '800', fontFamily: Fonts.mono },
  phoneMiniRow: { flexDirection: 'row', gap: 8 },
  phoneMini: { flex: 1, backgroundColor: Colors.cardBackground, borderRadius: 14, borderWidth: 1, borderColor: Colors.cardBorder, padding: 10 },
  phoneMiniLabel: { color: Colors.textMuted, fontSize: 10.5 },
  phoneMiniValue: { color: Colors.textPrimary, fontSize: 14, fontWeight: '800', marginTop: 2 },

  // Seções
  section: { paddingVertical: 64 },
  sectionTint: { backgroundColor: '#0F0F11' },
  h2: { color: Colors.textPrimary, fontSize: 30, lineHeight: 35, fontFamily: HEADLINE_FONT, fontWeight: '900', letterSpacing: -0.3 },
  body: { color: Colors.textSecondary, fontSize: 16.5, lineHeight: 26, fontFamily: Fonts.body },
  kicker: { color: RED, fontSize: 12, fontWeight: '800', letterSpacing: 2, fontFamily: Fonts.mono },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 },
  featureCard: {
    width: '100%',
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 20,
    gap: 8,
    ...solidShadow('#000000'),
  },
  featureCardHalf: { width: '48.9%' },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(230,30,42,0.4)',
    backgroundColor: 'rgba(230,30,42,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  cardTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: '800', fontFamily: Fonts.display },
  cardText: { color: Colors.textSecondary, fontSize: 15, lineHeight: 22, fontFamily: Fonts.body },

  twoCol: { flexDirection: 'row', alignItems: 'center', gap: 48 },
  problemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  problemText: { color: Colors.textMuted, fontSize: 15, textDecorationLine: 'line-through' },
  statCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(230,30,42,0.35)',
    padding: 24,
    gap: 6,
  },
  statValue: { color: RED, fontSize: 56, lineHeight: 62, fontFamily: HEADLINE_FONT, fontWeight: '900' },
  statLabel: { color: Colors.textSecondary, fontSize: 15 },
  statBar: { height: 10, borderRadius: 5, backgroundColor: '#242428', marginTop: 14 },
  statBarZone: { position: 'absolute', left: '42.5%', width: '15%', top: 0, bottom: 0, borderRadius: 5, backgroundColor: RED },
  statScale: { flexDirection: 'row', justifyContent: 'space-between' },
  statScaleText: { color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.mono },

  stepsRow: { flexDirection: 'row', gap: 14, marginTop: 10 },
  stepCard: { backgroundColor: Colors.cardBackground, borderRadius: 16, borderWidth: 1, borderColor: Colors.cardBorder, padding: 20, gap: 6 },
  stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  stepNumber: { color: Colors.textMuted, fontSize: 22, fontWeight: '800', fontFamily: Fonts.mono },

  carouselControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 14 },
  carouselArrow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carouselDots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  carouselDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3A3A40' },
  carouselDotOn: { width: 22, backgroundColor: RED },
  showcaseTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 6 },
  showcaseText: { color: Colors.textSecondary, fontSize: 13.5, lineHeight: 19 },

  testimonialGain: { color: Colors.accentGreen, fontSize: 13, fontWeight: '800', fontFamily: Fonts.mono },
  testimonialName: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700' },

  // Planos
  plans: { gap: 14, marginTop: 14 },
  planCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.cardBorder,
    padding: 18,
    paddingTop: 20,
    gap: 8,
  },
  planCardSelected: { borderColor: RED, backgroundColor: 'rgba(230,30,42,0.07)' },
  popularBadge: { position: 'absolute', top: -11, right: 16, backgroundColor: RED, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  popularText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  planCardCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Colors.cardBorder,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: RED },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: RED },
  planName: { color: Colors.textPrimary, fontSize: 17, fontWeight: '800', fontFamily: Fonts.display },
  saveBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: Colors.primarySubtle },
  saveBadgeGreen: { backgroundColor: 'rgba(16,185,129,0.14)' },
  saveText: { color: RED, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 },
  planPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  planPerDay: { color: Colors.textPrimary, fontSize: 30, fontWeight: '800', fontFamily: Fonts.mono },
  planPerDayLabel: { color: Colors.textSecondary, fontSize: 14 },
  planBilled: { color: Colors.textMuted, fontSize: 13 },
  pricingCtaWrap: { maxWidth: 460, width: '100%', alignSelf: 'center', gap: 10, marginTop: 20, alignItems: 'center' },
  renews: { color: Colors.textMuted, fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secureText: { color: Colors.textSecondary, fontSize: 12.5 },
  guarantee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 16,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
    backgroundColor: 'rgba(16,185,129,0.06)',
    padding: 18,
  },
  guaranteeTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 2 },

  // Dúvidas
  faqList: { marginTop: 8, gap: 10 },
  faqItem: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  faqQ: { flex: 1, color: Colors.textPrimary, fontSize: 15.5, fontWeight: '700' },
  faqA: { color: Colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 10 },

  // Final + rodapé
  finalBand: { backgroundColor: RED, paddingTop: 30, paddingBottom: 60 },
  finalTitle: { color: '#FFFFFF', fontFamily: HEADLINE_FONT, fontWeight: '900' },
  finalSubtitle: { color: 'rgba(255,255,255,0.88)', fontSize: 16.5, lineHeight: 25, maxWidth: 560 },
  footer: { backgroundColor: '#050506', paddingTop: 44, paddingBottom: 110 },
  footerTagline: { color: Colors.textMuted, fontSize: 14, lineHeight: 21, maxWidth: 340 },
  footerCol: { gap: 10, marginTop: 26 },
  footerHead: { color: Colors.textPrimary, fontSize: 14, fontWeight: '800', marginBottom: 2 },
  footerLink: { color: Colors.textSecondary, fontSize: 14 },
  footerBottom: { borderTopWidth: 1, borderTopColor: '#1C1C1F', paddingTop: 18, marginTop: 30 },
  footerRights: { color: Colors.textMuted, fontSize: 12 },

  sticky: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'web' ? ('calc(12px + env(safe-area-inset-bottom, 0px))' as any) : 12,
    backgroundColor: 'rgba(10,10,11,0.96)',
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
  },
  stickyPrice: { color: Colors.textPrimary, fontSize: 18, fontWeight: '800', fontFamily: Fonts.mono },
  stickyPriceLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '500' },
  stickySub: { color: Colors.textMuted, fontSize: 11.5 },
  stickyBtn: { backgroundColor: RED, borderRadius: 12, paddingHorizontal: 20, height: 48, justifyContent: 'center', ...solidShadow(RED_DARK) },
  stickyBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  // Base Científica (380 estudos)
  vslScienceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    alignSelf: 'center',
    maxWidth: '100%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  vslScienceBadgeTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    fontFamily: Fonts.body,
  },
  vslScienceBadgeCta: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    textDecorationLine: 'underline',
    fontFamily: Fonts.body,
  },
  vslPlansTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    textAlign: 'center',
    fontFamily: Fonts.body,
  },
  heroScienceLinkRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: -4,
  },
  heroScienceLinkText: {
    color: Colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  scienceTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.32)',
  },
  scienceBadgeText: {
    color: RED,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  scienceLead: {
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 25,
    color: '#D4D4D8',
  },
  scienceBentoRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 14,
    marginTop: 4,
  },
  scienceBentoCard: {
    backgroundColor: '#131317',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#24242A',
    paddingVertical: 24,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scienceBentoCardFeatured: {
    backgroundColor: '#171114',
    borderColor: 'rgba(230, 30, 42, 0.38)',
  },
  scienceBentoValue: {
    color: '#FFFFFF',
    fontFamily: HEADLINE_FONT,
    fontSize: 44,
    lineHeight: 48,
    fontWeight: '900',
    textAlign: 'center',
  },
  scienceBentoLabel: {
    color: Colors.textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 230,
  },
  sciencePillarsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    maxWidth: 820,
  },
  sciencePillarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  sciencePillarLabel: {
    color: Colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  sciencePillarCount: {
    color: '#38BDF8',
    fontSize: 11.5,
    fontWeight: '800',
    fontFamily: Fonts.mono,
  },
  scienceCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#1A1A20',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.48)',
  },
  scienceCtaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  pricingScienceCallout: {
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    marginTop: 4,
    marginBottom: 8,
    backgroundColor: '#141418',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    borderLeftWidth: 4,
    borderLeftColor: RED,
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 10,
  },
  pricingScienceQuote: {
    color: Colors.textPrimary,
    fontSize: 15,
    lineHeight: 23,
    fontWeight: '600',
  },
  pricingScienceFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pricingScienceLink: {
    color: RED,
    fontSize: 12.5,
    fontWeight: '800',
  },

  // A Descoberta — Curva OPL
  discoveryKickerPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
  },
  discoveryKickerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: RED,
  },
  discoveryKickerText: {
    color: RED,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  discoveryProblemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderWidth: 1,
    borderColor: '#222228',
  },
  discoveryProblemIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discoveryProblemText: {
    color: '#A1A1AA',
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'line-through',
  },
  oplCard: {
    backgroundColor: '#131317',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
    padding: 24,
    gap: 6,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)' } as any)
      : {}),
  },
  oplTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  oplBadge: {
    color: '#A1A1AA',
    fontSize: 10.5,
    fontFamily: Fonts.mono,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  oplVelocityPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  oplVelocityText: {
    color: '#38BDF8',
    fontSize: 11,
    fontFamily: Fonts.mono,
    fontWeight: '800',
  },
  oplHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  oplHeroValue: {
    color: '#FFFFFF',
    fontFamily: HEADLINE_FONT,
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '900',
  },
  oplZoneBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.4)',
  },
  oplZoneBadgeText: {
    color: '#F43F4A',
    fontSize: 12.5,
    fontFamily: Fonts.mono,
    fontWeight: '800',
  },
  oplSubtitle: {
    color: Colors.textSecondary,
    fontSize: 13.5,
    marginBottom: 10,
  },
  oplChartWrap: {
    position: 'relative',
    width: '100%',
    paddingTop: 14,
  },
  oplPeakTagWrap: {
    alignSelf: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.18)',
    marginBottom: 2,
  },
  oplPeakTag: {
    color: '#F43F4A',
    fontSize: 9.5,
    fontFamily: Fonts.mono,
    fontWeight: '800',
    letterSpacing: 1.0,
  },
  oplAxisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  oplAxisSide: {
    flex: 1,
    color: '#71717A',
    fontSize: 10,
    fontFamily: Fonts.mono,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  oplAxisCenter: {
    color: RED,
    fontSize: 11.5,
    fontFamily: Fonts.mono,
    fontWeight: '800',
    textAlign: 'center',
  },
});
