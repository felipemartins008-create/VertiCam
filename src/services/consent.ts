/**
 * VertiCam — Consentimentos do usuário (GDPR / ePrivacy / LGPD)
 *
 * - marketing: Meta Pixel + Meta Conversions API. Só liga depois de "Aceitar".
 * - ml: envio de recortes anônimos dos pés para melhorar o detector de salto. Desligado por padrão.
 *
 * Guardado no localStorage do navegador (escolha por dispositivo).
 */
export type ConsentChoice = 'granted' | 'denied' | null;
type ConsentKind = 'marketing' | 'ml';

const KEYS: Record<ConsentKind, string> = {
  marketing: 'verticam_marketing_consent_v1',
  ml: 'verticam_ml_consent_v1',
};

const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {}
  return null;
}

function read(kind: ConsentKind): ConsentChoice {
  const v = storage()?.getItem(KEYS[kind]);
  return v === 'granted' || v === 'denied' ? v : null;
}

function write(kind: ConsentKind, granted: boolean): void {
  try {
    storage()?.setItem(KEYS[kind], granted ? 'granted' : 'denied');
  } catch {}
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export const getMarketingConsent = (): ConsentChoice => read('marketing');
export const hasMarketingConsent = (): boolean => read('marketing') === 'granted';
export const setMarketingConsent = (granted: boolean): void => write('marketing', granted);

export const hasMlConsent = (): boolean => read('ml') === 'granted';
export const setMlConsent = (granted: boolean): void => write('ml', granted);

export function subscribeConsent(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
