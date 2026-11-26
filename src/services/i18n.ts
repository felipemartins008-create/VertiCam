import itTranslations from '../locales/it.json';
import ptTranslations from '../locales/pt.json';
import plTranslations from '../locales/pl.json';
import {
  APP_TRANSLATIONS,
  AppDictionary,
  LanguageOption,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
} from '../locales/appTranslations';
import { FLOWS_TRANSLATIONS, FlowsDictionary } from '../locales/flowsTranslations';
import { CAMERA_TRANSLATIONS, CameraDictionary } from '../locales/cameraTranslations';

export { SUPPORTED_LANGUAGES };
export type { SupportedLanguage, LanguageOption, AppDictionary, FlowsDictionary, CameraDictionary };

const VALID_LANG_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

function isSupportedLanguage(val: string | null | undefined): val is SupportedLanguage {
  return Boolean(val && VALID_LANG_CODES.has(val));
}

type Listener = (lang: SupportedLanguage) => void;
const listeners: Set<Listener> = new Set();

// 1. Detecção automática de idioma do navegador/dispositivo entre os 11 idiomas suportados
function detectInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem('verticam_lang');
    if (isSupportedLanguage(saved)) {
      return saved;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    const base = navigator.language.toLowerCase().split('-')[0];
    if (isSupportedLanguage(base)) {
      return base;
    }
  }

  return 'pt';
}

let activeLanguage: SupportedLanguage = detectInitialLanguage();

export function getLanguage(): SupportedLanguage {
  return activeLanguage;
}

export function getLanguageOption(lang: SupportedLanguage = activeLanguage): LanguageOption {
  return SUPPORTED_LANGUAGES.find((item) => item.code === lang) || SUPPORTED_LANGUAGES[0];
}

export function getAppCopy(lang: SupportedLanguage = activeLanguage): AppDictionary {
  return APP_TRANSLATIONS[lang] || APP_TRANSLATIONS.pt;
}

export function getFlowsCopy(lang: SupportedLanguage = activeLanguage): FlowsDictionary {
  return FLOWS_TRANSLATIONS[lang] || FLOWS_TRANSLATIONS.pt;
}

export function getCameraCopy(lang: SupportedLanguage = activeLanguage): CameraDictionary {
  return CAMERA_TRANSLATIONS[lang] || CAMERA_TRANSLATIONS.pt;
}

export function fmt(template: string, params: Record<string, string | number>): string {
  let out = template;
  for (const [key, val] of Object.entries(params)) {
    out = out.replace(new RegExp(`{{${key}}}`, 'g'), String(val));
  }
  return out;
}

export function setLanguage(lang: SupportedLanguage) {
  if (!isSupportedLanguage(lang) || activeLanguage === lang) return;
  activeLanguage = lang;
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem('verticam_lang', lang);
    } catch {}
  }
  listeners.forEach((listener) => listener(lang));
}

export function subscribeLanguageChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function resolveKey(source: any, keys: string[]): string | null {
  let current: any = source;
  for (const k of keys) {
    if (current && typeof current === 'object' && k in current) {
      current = current[k];
    } else {
      return null;
    }
  }
  return typeof current === 'string' ? current : null;
}

/**
 * Motor i18n multi-idioma (11 idiomas) com substituição de parâmetros {{param}}
 * e fallback automático para dicionários legados (pt/it/pl).
 */
export function t(keyPath: string, params?: Record<string, string | number>): string {
  const keys = keyPath.split('.');

  const legacyDict =
    activeLanguage === 'pt'
      ? ptTranslations
      : activeLanguage === 'pl'
      ? plTranslations
      : itTranslations;

  let result =
    resolveKey(APP_TRANSLATIONS[activeLanguage], keys) ??
    resolveKey(legacyDict, keys) ??
    resolveKey(APP_TRANSLATIONS.en, keys) ??
    resolveKey(ptTranslations, keys) ??
    resolveKey(itTranslations, keys) ??
    keyPath;

  if (params && typeof result === 'string') {
    for (const [pKey, pVal] of Object.entries(params)) {
      result = result.replace(new RegExp(`{{${pKey}}}`, 'g'), String(pVal));
    }
  }

  return result;
}

export default {
  t,
  getLanguage,
  getLanguageOption,
  getAppCopy,
  setLanguage,
  subscribeLanguageChange,
  SUPPORTED_LANGUAGES,
};
