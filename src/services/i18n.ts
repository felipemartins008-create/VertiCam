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
import { QUIZ_TRANSLATIONS, QuizDictionary } from '../locales/quizTranslations';
import {
  AUTH_PAYWALL_TRANSLATIONS,
  AuthPaywallDictionary,
} from '../locales/authPaywallTranslations';
import {
  EVALUATION_EXTRAS_TRANSLATIONS,
  EvaluationExtrasDictionary,
} from '../locales/evaluationExtrasTranslations';
import {
  WORKOUT_CORE_TRANSLATIONS,
  WorkoutCoreDictionary,
} from '../locales/workoutCoreTranslations';
import {
  ENGINE_MESSAGES_TRANSLATIONS,
  EngineMessagesDictionary,
} from '../locales/engineMessagesTranslations';
import {
  WORKOUT_SESSION_TRANSLATIONS,
  WorkoutSessionDictionary,
} from '../locales/workoutSessionTranslations';
import {
  CAMERA_FLOW_TRANSLATIONS,
  CameraFlowDictionary,
} from '../locales/cameraFlowTranslations';
import {
  CAMERA_ANALYZER_TRANSLATIONS,
  CameraAnalyzerDictionary,
} from '../locales/cameraAnalyzerTranslations';

export { SUPPORTED_LANGUAGES };
export type {
  SupportedLanguage,
  LanguageOption,
  AppDictionary,
  FlowsDictionary,
  CameraDictionary,
  QuizDictionary,
  AuthPaywallDictionary,
  EvaluationExtrasDictionary,
  WorkoutCoreDictionary,
  EngineMessagesDictionary,
  WorkoutSessionDictionary,
  CameraFlowDictionary,
  CameraAnalyzerDictionary,
};

const VALID_LANG_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

function isSupportedLanguage(val: string | null | undefined): val is SupportedLanguage {
  return Boolean(val && VALID_LANG_CODES.has(val));
}

type Listener = (lang: SupportedLanguage) => void;
const listeners: Set<Listener> = new Set();

function syncDocumentLang(lang: SupportedLanguage) {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = lang;
  }
}

// 1. Detecção automática de idioma:
//    1º ?lang=xx na URL (links de campanha/tráfego)
//    2º Preferência salva manualmente pelo usuário (localStorage)
//    3º Lista de idiomas do navegador/dispositivo (navigator.languages -> navigator.language -> Intl locale)
//    4º Fallback universal em inglês ('en')
function detectInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlLang = params.get('lang')?.toLowerCase().split('-')[0];
      if (isSupportedLanguage(urlLang)) {
        return urlLang;
      }
    } catch {}

    if (typeof localStorage !== 'undefined') {
      try {
        const saved = localStorage.getItem('verticam_lang');
        if (isSupportedLanguage(saved)) {
          return saved;
        }
      } catch {}
    }
  }

  if (typeof navigator !== 'undefined') {
    const candidates: string[] = [];
    if (Array.isArray(navigator.languages)) {
      candidates.push(...navigator.languages);
    }
    if (navigator.language) {
      candidates.push(navigator.language);
    }
    for (const raw of candidates) {
      const base = raw?.toLowerCase().split('-')[0];
      if (isSupportedLanguage(base)) {
        return base;
      }
    }
  }

  try {
    const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
    const base = intlLocale?.toLowerCase().split('-')[0];
    if (isSupportedLanguage(base)) {
      return base;
    }
  } catch {}

  return 'en';
}

let activeLanguage: SupportedLanguage = detectInitialLanguage();
syncDocumentLang(activeLanguage);

export function getLanguage(): SupportedLanguage {
  return activeLanguage;
}

export function getLanguageOption(lang: SupportedLanguage = activeLanguage): LanguageOption {
  return SUPPORTED_LANGUAGES.find((item) => item.code === lang) || SUPPORTED_LANGUAGES[0];
}

export function getAppCopy(lang: SupportedLanguage = activeLanguage): AppDictionary {
  return APP_TRANSLATIONS[lang] || APP_TRANSLATIONS.en;
}

export function getFlowsCopy(lang: SupportedLanguage = activeLanguage): FlowsDictionary {
  return FLOWS_TRANSLATIONS[lang] || FLOWS_TRANSLATIONS.en;
}

export function getCameraCopy(lang: SupportedLanguage = activeLanguage): CameraDictionary {
  return CAMERA_TRANSLATIONS[lang] || CAMERA_TRANSLATIONS.en;
}

export function getQuizCopy(lang: SupportedLanguage = activeLanguage): QuizDictionary {
  return QUIZ_TRANSLATIONS[lang] || QUIZ_TRANSLATIONS.en;
}

export function getAuthPaywallCopy(
  lang: SupportedLanguage = activeLanguage
): AuthPaywallDictionary {
  return AUTH_PAYWALL_TRANSLATIONS[lang] || AUTH_PAYWALL_TRANSLATIONS.en;
}

export function getEvaluationExtrasCopy(
  lang: SupportedLanguage = activeLanguage
): EvaluationExtrasDictionary {
  return EVALUATION_EXTRAS_TRANSLATIONS[lang] || EVALUATION_EXTRAS_TRANSLATIONS.en;
}

export function getWorkoutCoreCopy(
  lang: SupportedLanguage = activeLanguage
): WorkoutCoreDictionary {
  return WORKOUT_CORE_TRANSLATIONS[lang] || WORKOUT_CORE_TRANSLATIONS.en;
}

export function getEngineMessagesCopy(
  lang: SupportedLanguage = activeLanguage
): EngineMessagesDictionary {
  return ENGINE_MESSAGES_TRANSLATIONS[lang] || ENGINE_MESSAGES_TRANSLATIONS.en;
}

export function getWorkoutSessionCopy(
  lang: SupportedLanguage = activeLanguage
): WorkoutSessionDictionary {
  return WORKOUT_SESSION_TRANSLATIONS[lang] || WORKOUT_SESSION_TRANSLATIONS.en;
}

export function getCameraFlowCopy(
  lang: SupportedLanguage = activeLanguage
): CameraFlowDictionary {
  return CAMERA_FLOW_TRANSLATIONS[lang] || CAMERA_FLOW_TRANSLATIONS.en;
}

export function getCameraAnalyzerCopy(
  lang: SupportedLanguage = activeLanguage
): CameraAnalyzerDictionary {
  return CAMERA_ANALYZER_TRANSLATIONS[lang] || CAMERA_ANALYZER_TRANSLATIONS.en;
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
  syncDocumentLang(lang);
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
