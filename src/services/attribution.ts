import { Platform } from 'react-native';

/**
 * Rastreio próprio de origem (não depende do pixel da Meta nem de consentimento de marketing:
 * é anônimo — um id aleatório por navegador e de onde a pessoa veio, sem nome, e-mail ou IP).
 *
 * - Primeira e última origem ficam no localStorage. A última só é trocada por uma visita que
 *   tem origem (UTM, id de clique ou site de fora); entrar direto não apaga a origem anterior.
 * - Cada etapa do funil vai para /api/e (nosso servidor → Supabase).
 * - No checkout a origem vai junto e fica gravada na compra/assinatura da Stripe.
 */

export type FunnelEvent = 'visit' | 'quiz_start' | 'offer_view' | 'checkout_start';
export type FunnelName = 'quiz' | 'lp' | 'vsl';

export interface Touch {
  source?: string;
  medium?: string;
  campaign?: string;
  adset?: string;
  ad?: string;
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
  placement?: string;
  referrer_host?: string;
  landing_path?: string;
  click_id_type?: string;
  ts: number;
}

interface StoredAttribution {
  visitorId: string;
  first?: Touch;
  last?: Touch;
}

const STORAGE_KEY = 'vc_attr_v1';
const LAST_TOUCH_DAYS = 30;
const FIRST_TOUCH_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

const isWeb = (): boolean =>
  Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined';

/** Só o site oficial registra (prévias e localhost não sujam os números), salvo teste explícito. */
function isTrackingHost(): boolean {
  if (!isWeb()) return false;
  const host = window.location.hostname || '';
  if (host === 'verticam.vercel.app' || host === 'verticam.app' || host.endsWith('.verticam.app')) return true;
  try {
    return window.localStorage.getItem('vc_track_debug') === '1';
  } catch {
    return false;
  }
}

function clean(value: string | null | undefined, max = 150): string | undefined {
  if (value == null) return undefined;
  const v = String(value).trim().slice(0, max);
  return v || undefined;
}

function cleanKey(value: string | null | undefined): string | undefined {
  const v = clean(value, 60);
  return v ? v.toLowerCase().replace(/\s+/g, '_') : undefined;
}

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof (crypto as any).randomUUID === 'function') {
      return (crypto as any).randomUUID();
    }
  } catch {}
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function readStore(): StoredAttribution {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.visitorId === 'string') return parsed;
    }
  } catch {}
  return { visitorId: randomId() };
}

function writeStore(store: StoredAttribution): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

const SOCIAL_HOSTS: Array<[RegExp, string]> = [
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'x'],
  [/(^|\.)threads\.net$/, 'threads'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)kwai\.com$/, 'kwai'],
];
const SEARCH_HOSTS: Array<[RegExp, string]> = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)yahoo\.com$/, 'yahoo'],
];

export function detectInAppBrowser(): string | undefined {
  if (!isWeb()) return undefined;
  const ua = navigator.userAgent || '';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook';
  if (/musical_ly|BytedanceWebview|TikTok|trill/i.test(ua)) return 'tiktok';
  if (/YouTube/i.test(ua)) return 'youtube';
  return undefined;
}

function touchFromCurrentPage(): Touch | null {
  const params = new URLSearchParams(window.location.search || '');
  const now = Date.now();
  const landing_path = clean(window.location.pathname, 120);

  let referrer_host: string | undefined;
  try {
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.toLowerCase();
      if (host && host !== window.location.hostname) referrer_host = host.replace(/^www\./, '');
    }
  } catch {}

  const click_id_type = params.get('gclid')
    ? 'gclid'
    : params.get('ttclid')
    ? 'ttclid'
    : params.get('fbclid')
    ? 'fbclid'
    : undefined;

  const utmSource = cleanKey(params.get('utm_source'));
  if (utmSource) {
    return {
      source: utmSource,
      medium: cleanKey(params.get('utm_medium')),
      campaign: clean(params.get('utm_campaign')),
      adset: clean(params.get('utm_term')),
      ad: clean(params.get('utm_content')),
      campaign_id: clean(params.get('utm_id') || params.get('campaign_id'), 40),
      adset_id: clean(params.get('adset_id'), 40),
      ad_id: clean(params.get('ad_id'), 40),
      placement: cleanKey(params.get('placement')),
      referrer_host,
      landing_path,
      click_id_type,
      ts: now,
    };
  }

  // Sem UTM: tenta deduzir pelo id de clique de anúncio, site de origem ou navegador do app
  if (click_id_type === 'gclid') return { source: 'google', medium: 'paid', referrer_host, landing_path, click_id_type, ts: now };
  if (click_id_type === 'ttclid') return { source: 'tiktok', medium: 'paid', referrer_host, landing_path, click_id_type, ts: now };

  if (referrer_host) {
    const social = SOCIAL_HOSTS.find(([re]) => re.test(referrer_host!));
    if (social) return { source: social[1], medium: 'organic', referrer_host, landing_path, click_id_type, ts: now };
    const search = SEARCH_HOSTS.find(([re]) => re.test(referrer_host!));
    if (search) return { source: search[1], medium: 'organic', referrer_host, landing_path, click_id_type, ts: now };
    if (!/stripe\.com$/.test(referrer_host)) {
      return { source: referrer_host, medium: 'referral', referrer_host, landing_path, click_id_type, ts: now };
    }
  }

  const inApp = detectInAppBrowser();
  if (inApp) return { source: inApp, medium: 'organic', landing_path, click_id_type, ts: now };

  return null;
}

let captured = false;
let currentFunnel: FunnelName = 'quiz';

const AB_KEY = 'vc_ab_vsl_lp';

/**
 * Decide qual funil abrir e configura o Teste A/B 50/50 entre VSL Fechada até o Pitch (/vsl*)
 * e Página Aberta (/lp), substituindo o antigo teste com o Quiz.
 *
 * Rotas de entrada:
 *   - /vsl, /vsl-br, /vsl-pt, /vsl-it  → força VSL Fechada (currentFunnel = 'vsl')
 *   - /lp                               → força Página Aberta (currentFunnel = 'lp')
 *   - /ab, /ab-br, /ab-pt, /ab-it, /?ab=1 → VSL Fechada (teste A/B encerrado em 26/12/2026; ?variant=lp força a Página Aberta)
 *
 * Retorna 'lp' sempre que a tela LandingScreen deve ser montada (tanto /lp quanto /vsl*),
 * mantendo o tracking exato em currentFunnel ('vsl' vs 'lp').
 */
export function resolveEntryFunnel(): FunnelName {
  if (!isWeb()) return 'quiz';
  try {
    captureAttribution();
    const url = new URL(window.location.href);
    const path = (url.pathname.replace(/\/+$/, '') || '/').toLowerCase();

    if (path === '/vsl' || path === '/vsl-pt' || path === '/vsl-br' || path === '/vsl-it') {
      currentFunnel = 'vsl';
      return 'lp';
    }
    if (path === '/lp') {
      currentFunnel = 'lp';
      return 'lp';
    }

    const isAbRoute =
      path === '/ab' ||
      path === '/ab-br' ||
      path === '/ab-pt' ||
      path === '/ab-it' ||
      (path === '/' && url.searchParams.get('ab') === '1');

    if (isAbRoute) {
      // Teste A/B encerrado em 26/12/2026: a VSL Fechada venceu. Todo o tráfego das rotas /ab*
      // vai para a VSL Fechada. ?variant=lp continua forçando a Página Aberta (só para conferência).
      const forced = url.searchParams.get('variant');
      const bucket: 'vsl' | 'lp' = forced === 'lp' ? 'lp' : 'vsl';
      try {
        window.localStorage.setItem(AB_KEY, bucket);
      } catch {}

      url.searchParams.delete('ab');
      url.searchParams.delete('variant');

      const langHint =
        path === '/ab-it' ? 'it' : path === '/ab-br' || path === '/ab-pt' ? 'pt' : null;

      let nextPath = '/lp';
      if (bucket === 'vsl') {
        nextPath = langHint === 'it' ? '/vsl-it' : langHint === 'pt' ? '/vsl-br' : '/vsl';
      } else {
        nextPath = '/lp';
        if (langHint && !url.searchParams.get('lang')) {
          url.searchParams.set('lang', langHint);
        }
      }

      const search = url.searchParams.toString();
      const next = `${nextPath}${search ? `?${search}` : ''}${url.hash}`;
      window.history.replaceState(window.history.state, '', next);
      currentFunnel = bucket;
      return 'lp';
    }

    // Quem abre o endereço principal (busca, digitado, link sem caminho) e NÃO está logado
    // vai para a landing com VSL. Usuário logado, app instalado e retornos do checkout/login
    // continuam no app como antes.
    if (path === '/' && shouldSendRootToLanding(url)) {
      const search = url.searchParams.toString();
      window.history.replaceState(window.history.state, '', `/lp${search ? `?${search}` : ''}${url.hash}`);
      currentFunnel = 'lp';
      return 'lp';
    }
  } catch {}
  currentFunnel = 'quiz';
  return currentFunnel;
}

// Parâmetros que não mudam o destino (rastreamento/idioma). Qualquer outro (payment, session_id,
// login, live, dev, family...) indica fluxo do app e mantém a raiz como está.
const ROOT_PASSTHROUGH_PARAMS = /^(utm_[a-z]+|fbclid|gclid|ttclid|wbraid|gbraid|msclkid|lang|adset_id|ad_id|campaign_id|placement)$/;

function shouldSendRootToLanding(url: URL): boolean {
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return false;
    if ((window.navigator as unknown as { standalone?: boolean }).standalone) return false;
    if (/access_token|refresh_token|type=|error=/.test(url.hash || '')) return false;
    for (const key of url.searchParams.keys()) {
      if (!ROOT_PASSTHROUGH_PARAMS.test(key)) return false;
    }
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) || '';
      if (/^sb-.+-auth-token$/.test(k)) return false; // já tem conta logada
    }
    return true;
  } catch {
    return false;
  }
}

export function getCurrentFunnel(): FunnelName {
  return currentFunnel;
}

/** Lê a origem da URL atual. Chamado uma vez, o mais cedo possível (antes de a URL ser limpa). */
export function captureAttribution(): void {
  if (captured || !isWeb()) return;
  captured = true;
  try {
    const store = readStore();
    const touch = touchFromCurrentPage();
    const now = Date.now();
    if (store.first && now - store.first.ts > FIRST_TOUCH_DAYS * DAY_MS) store.first = undefined;
    if (touch) {
      store.last = touch;
      if (!store.first) store.first = touch;
    }
    writeStore(store);
  } catch {}
}

function currentAttribution(): StoredAttribution {
  const store = readStore();
  const now = Date.now();
  const last = store.last && now - store.last.ts <= LAST_TOUCH_DAYS * DAY_MS ? store.last : undefined;
  return { visitorId: store.visitorId, first: store.first, last };
}

function deviceKind(): string {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPod/.test(ua)) return 'ios';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator as any).maxTouchPoints > 1)) return 'ipad';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Registra uma etapa do funil (no máximo uma vez por etapa por sessão do navegador). */
export function trackFunnelEvent(event: FunnelEvent): void {
  if (!isTrackingHost()) return;
  try {
    const sessionKey = `vc_funnel_${event}`;
    if (window.sessionStorage.getItem(sessionKey)) return;
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {}

  try {
    captureAttribution();
    const attr = currentAttribution();
    const body = JSON.stringify({
      v: attr.visitorId,
      e: event,
      fn: currentFunnel,
      a: attr.last || null,
      f: attr.first ? { source: attr.first.source, medium: attr.first.medium, campaign: attr.first.campaign } : null,
      iab: detectInAppBrowser() || null,
      d: deviceKind(),
      l: (navigator.language || '').slice(0, 10),
    });
    const sent =
      typeof navigator.sendBeacon === 'function' &&
      navigator.sendBeacon('/api/e', new Blob([body], { type: 'text/plain' }));
    if (!sent) {
      fetch('/api/e', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, keepalive: true }).catch(() => {});
    }
  } catch {}
}

/** Origem que vai junto no checkout (fica gravada na compra da Stripe). */
export function getCheckoutAttribution(): Record<string, string> | null {
  if (!isWeb()) return null;
  try {
    captureAttribution();
    const attr = currentAttribution();
    const out: Record<string, string> = { visitor_id: attr.visitorId, funnel: currentFunnel };
    const last = attr.last;
    if (last) {
      for (const key of [
        'source', 'medium', 'campaign', 'adset', 'ad', 'campaign_id', 'adset_id', 'ad_id',
        'placement', 'referrer_host', 'landing_path',
      ] as const) {
        const value = last[key];
        if (value) out[key] = String(value);
      }
    }
    if (attr.first) {
      if (attr.first.source) out.first_source = attr.first.source;
      if (attr.first.medium) out.first_medium = attr.first.medium;
      if (attr.first.campaign) out.first_campaign = attr.first.campaign;
    }
    return out;
  } catch {
    return null;
  }
}

// Captura no carregamento do módulo: roda antes de qualquer tela limpar a URL
captureAttribution();
