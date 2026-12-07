import { hasMarketingConsent } from './consent';
import { Platform } from 'react-native';
import { trackFunnelEvent } from './attribution';

export const META_PIXEL_ID =
  process.env.EXPO_PUBLIC_META_PIXEL_ID || '1452797156487544';

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
    _fbq?: any;
    __verticamPixelInitialized?: boolean;
  }
}

function isWebBrowser(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined';
}

function getCookie(name: string): string | undefined {
  if (!isWebBrowser()) return undefined;
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

function getFbc(): string | undefined {
  const existing = getCookie('_fbc');
  if (existing) return existing;
  if (!isWebBrowser()) return undefined;
  try {
    const fbclid = new URLSearchParams(window.location.search).get('fbclid');
    if (fbclid) {
      return `fb.1.${Date.now()}.${fbclid}`;
    }
  } catch {}
  return undefined;
}

function makeEventId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function sendToCapi(payload: {
  eventName: string;
  eventId: string;
  email?: string;
  customData?: Record<string, any>;
}): void {
  if (!isWebBrowser() || !hasMarketingConsent()) return;
  try {
    const host = window.location.hostname || '';
    // Only send CAPI to production/preview Vercel API (skip localhost where /api/meta-capi doesn't run)
    if (host === 'localhost' || host === '127.0.0.1') return;

    fetch('/api/meta-capi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        eventName: payload.eventName,
        eventId: payload.eventId,
        eventSourceUrl: window.location.href,
        email: payload.email,
        fbp: getCookie('_fbp'),
        fbc: getFbc(),
        customData: payload.customData,
      }),
    }).catch(() => {});
  } catch {}
}

export function initMetaPixel(): void {
  // GDPR/ePrivacy: o Pixel só carrega depois que o usuário aceita os cookies de marketing
  if (!isWebBrowser() || !META_PIXEL_ID || !hasMarketingConsent()) return;

  if (!window.fbq) {
    const fbqFunc: any = function (...args: any[]) {
      if (fbqFunc.callMethod) {
        fbqFunc.callMethod.apply(fbqFunc, args);
      } else {
        fbqFunc.queue.push(args);
      }
    };
    fbqFunc.push = fbqFunc;
    fbqFunc.loaded = true;
    fbqFunc.version = '2.0';
    fbqFunc.queue = [];
    window.fbq = fbqFunc;
    if (!window._fbq) window._fbq = fbqFunc;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript && firstScript.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  }

  if (!window.__verticamPixelInitialized) {
    window.__verticamPixelInitialized = true;
    const pageViewId = makeEventId('pv');
    window.fbq?.('init', META_PIXEL_ID);
    window.fbq?.('track', 'PageView', {}, { eventID: pageViewId });
    sendToCapi({ eventName: 'PageView', eventId: pageViewId });
  }
}

export function trackQuizStart(sport: 'volleyball' | 'basketball'): void {
  trackFunnelEvent('quiz_start'); // rastreio próprio (independe do pixel)
  if (!isWebBrowser()) return;
  initMetaPixel();
  const eventId = makeEventId('quiz_start');
  const customData = {
    content_name: `VertiCam Quiz (${sport})`,
    content_category: sport,
  };
  window.fbq?.('track', 'ViewContent', customData, { eventID: eventId });
  sendToCapi({ eventName: 'ViewContent', eventId, customData });
}

export function trackOfferView(params: {
  sport: 'volleyball' | 'basketball';
  currency: string;
  value: number;
}): void {
  trackFunnelEvent('offer_view'); // rastreio próprio (independe do pixel)
  if (!isWebBrowser()) return;
  initMetaPixel();
  const eventId = makeEventId('offer_view');
  const customData = {
    content_name: `VertiCam Offer (${params.sport})`,
    content_category: 'offer_page',
    currency: params.currency.toUpperCase(),
    value: params.value,
  };
  window.fbq?.('track', 'ViewContent', customData, { eventID: eventId });
  sendToCapi({ eventName: 'ViewContent', eventId, customData });
}

export function trackInitiateCheckout(params: {
  planId: string;
  value: number;
  currency: string;
  sport: 'volleyball' | 'basketball';
  email?: string;
}): void {
  trackFunnelEvent('checkout_start'); // rastreio próprio (independe do pixel)
  if (!isWebBrowser()) return;
  initMetaPixel();
  const eventId = makeEventId('ic');
  const customData = {
    content_name: `VertiCam Pro (${params.planId})`,
    content_category: params.sport,
    content_type: 'product',
    currency: params.currency.toUpperCase(),
    value: params.value,
  };

  // Persist pending checkout info so return_url (?payment=success&session_id=...) can fire deduplicated Purchase
  try {
    window.sessionStorage?.setItem(
      'verticam_pending_purchase',
      JSON.stringify({
        planId: params.planId,
        value: params.value,
        currency: params.currency.toUpperCase(),
        email: params.email || undefined,
      })
    );
  } catch {}

  window.fbq?.('track', 'InitiateCheckout', customData, { eventID: eventId });
  sendToCapi({
    eventName: 'InitiateCheckout',
    eventId,
    email: params.email,
    customData,
  });
}

export function trackPurchaseFromReturnUrl(sessionId: string): void {
  if (!isWebBrowser() || !sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;
  if (!hasMarketingConsent()) return;
  const dedupKey = `verticam_tracked_purchase_${sessionId}`;
  try {
    if (window.sessionStorage?.getItem(dedupKey)) return;
    window.sessionStorage?.setItem(dedupKey, '1');
  } catch {}

  let pending: { planId?: string; value?: number; currency?: string; email?: string } = {};
  try {
    const raw = window.sessionStorage?.getItem('verticam_pending_purchase');
    if (raw) pending = JSON.parse(raw);
  } catch {}

  // Só dispara se o checkout foi iniciado neste navegador (evita "compras" de URLs forjadas)
  if (!pending.planId && typeof pending.value !== 'number') return;

  initMetaPixel();
  // Exact same eventID as api/stripe-webhook.js -> Meta deduplicates browser + server automatically!
  const eventId = `purchase_${sessionId}`;
  const customData = {
    currency: (pending.currency || 'EUR').toUpperCase(),
    value: typeof pending.value === 'number' ? pending.value : 37.99,
    content_name: pending.planId ? `VertiCam Pro (${pending.planId})` : 'VertiCam Pro',
    content_type: 'product',
  };

  window.fbq?.('track', 'Purchase', customData, { eventID: eventId });
}
