import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import {
  UserProfile,
  JumpTestResult,
  WorkoutModule,
  AthleteBaseline,
} from '../types';
import { INITIAL_USER_PROFILE, WORKOUT_MODULES } from '../data/mockData';
import {
  JumpService,
  AuthService,
  SubscriptionService,
  savePendingCheckoutSession,
} from '../services/supabase';
import { PrescriptionEngine } from '../services/prescriptionEngine';
import { getLanguage, setLanguage as setI18nLanguage, SupportedLanguage, subscribeLanguageChange } from '../services/i18n';
import { OfficialEvaluationRecord, TrainingSupabaseService } from '../services/trainingSupabaseService';
import { classifyEurProfile, classifyExperienceStage } from '../services/trainingEngine';
import {
  AdaptiveStrategyCode,
  AdaptiveStrategyService,
  MonthlyForensicAuditResult,
} from '../services/adaptiveStrategyEngine';
import {
  clearAllLocalUserCaches,
  clearEvalDraft,
  getSessionActiveScreen,
  loadEvalDraft,
  loadOnboardingStep,
  loadWorkoutDraft,
  setSessionActiveScreen,
} from '../utils/sessionDraftStorage';

export type ScreenName =
  | 'Welcome'
  | 'Quiz'
  | 'ActivateAccount'
  | 'OnboardingTutorial'
  | 'BaselineEvaluation'
  | 'LoturcoWorkout'
  | 'CameraIntro'
  | 'JumpInstruction'
  | 'JumpCamera'
  | 'JumpResult'
  | 'Paywall'
  | 'Dashboard'
  | 'WorkoutPlayer'
  | 'DailyCheckin'
  | 'PrescriptionWorkout';

const DEFAULT_BASELINE: AthleteBaseline = {
  user_weight: 0,
  user_height: 0,
  user_squat_1rm: 0,
  training_level: 'Iniciante',
  baseline_cmj_height: 0,
  baseline_sj_height: 0,
  baseline_rsi: 0,
  eur_ratio: 0,
};

interface AppContextType {
  currentScreen: ScreenName;
  dashboardTab: 'workouts' | 'evaluations' | 'profile';
  userProfile: UserProfile;
  jumpHistory: JumpTestResult[];
  officialEvaluations: OfficialEvaluationRecord[];
  isRecalibratingEvaluation: boolean;
  completedSessionsCount: number;
  activeStrategy: AdaptiveStrategyCode;
  latestAudit: MonthlyForensicAuditResult | null;
  latestJumpResult: JumpTestResult | null;
  activeWorkoutModule: WorkoutModule | null;
  isSubscribed: boolean;
  isAuthenticated: boolean;
  /** false enquanto o login/assinatura salvos ainda estão sendo conferidos */
  isAccessResolved: boolean;
  isInitialDataReady: boolean;
  athleteBaseline: AthleteBaseline;
  navigate: (screen: ScreenName) => void;
  setDashboardTab: (tab: 'workouts' | 'evaluations' | 'profile') => void;
  updateProfile: (profile: Partial<UserProfile>) => Promise<void>;
  updateBaseline: (baseline: Partial<AthleteBaseline>) => void;
  saveNewJump: (flightTimeSec: number, standingReachCm?: number, videoUri?: string) => Promise<JumpTestResult>;
  saveOfficialEvaluation: (
    cmjAttempts: number[],
    sjAttempts: number[],
    isRecalibration?: boolean,
    measurementMethod?: 'takeoff_velocity' | 'flight_time'
  ) => Promise<OfficialEvaluationRecord>;
  startRecalibration: () => void;
  incrementCompletedSessions: () => Promise<void>;
  setSubscribed: (status: boolean) => void;
  startWorkout: (module: WorkoutModule) => void;
  reloadUserData: () => Promise<{ profile: UserProfile | null; history: JumpTestResult[]; evals: OfficialEvaluationRecord[] }>;
  logout: () => Promise<void>;
  seedDemoJumpHistory: () => void;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  countryCode: string | null;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentScreen, setCurrentScreen] = useState<ScreenName>('Quiz');
  const currentScreenRef = useRef<ScreenName>('Quiz');
  currentScreenRef.current = currentScreen;
  const [dashboardTab, setDashboardTab] = useState<'workouts' | 'evaluations' | 'profile'>('workouts');
  const [userProfile, setUserProfile] = useState<UserProfile>(INITIAL_USER_PROFILE);
  const [jumpHistory, setJumpHistory] = useState<JumpTestResult[]>([]);
  const [officialEvaluations, setOfficialEvaluations] = useState<OfficialEvaluationRecord[]>([]);
  const [isRecalibratingEvaluation, setIsRecalibratingEvaluation] = useState<boolean>(false);
  const [completedSessionsCount, setCompletedSessionsCount] = useState<number>(0);
  const [activeStrategy, setActiveStrategy] = useState<AdaptiveStrategyCode>('opl_standard');
  const [latestAudit, setLatestAudit] = useState<MonthlyForensicAuditResult | null>(null);
  const [latestJumpResult, setLatestJumpResult] = useState<JumpTestResult | null>(null);
  const [activeWorkoutModule, setActiveWorkoutModule] = useState<WorkoutModule | null>(null);
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAccessResolved, setIsAccessResolved] = useState<boolean>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) return false;
      }
      return true;
    } catch {
      return true;
    }
  });
  const [isInitialDataReady, setIsInitialDataReady] = useState<boolean>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    try {
      // Visitante frio de anúncio (sem token Supabase salvo) abre o Quiz instantaneamente em 0ms sem spinner!
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
          return false;
        }
      }
      return true;
    } catch {
      return true;
    }
  });
  const [language, setLanguageState] = useState<SupportedLanguage>(getLanguage());
  const [countryCode, setCountryCode] = useState<string | null>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const host = window.location.hostname || '';
        const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.');
        // ?country= só para testes locais: em produção a cobrança usa o país real (IP), então o preço exibido também
        const urlCountry = isLocalHost ? params.get('country')?.trim().toUpperCase() : undefined;
        if (urlCountry && /^[A-Z]{2}$/.test(urlCountry)) {
          return urlCountry;
        }
        const cached = window.sessionStorage?.getItem('verticam_geo_country');
        if (cached && /^[A-Z]{2}$/.test(cached)) {
          return cached;
        }
      } catch {}
    }
    return null;
  });

  // Detecta o país real via cabeçalho IP da Vercel (/api/geo) em segundo plano (~20ms, sem travar a UI)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const host = window.location.hostname || '';
      const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.');
      const urlCountry = isLocalHost ? params.get('country')?.trim().toUpperCase() : undefined;
      if (urlCountry && /^[A-Z]{2}$/.test(urlCountry)) {
        setCountryCode(urlCountry);
        return;
      }
    } catch {}

    let cancelled = false;
    fetch('/api/geo')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.country) return;
        const cc = String(data.country).trim().toUpperCase();
        if (/^[A-Z]{2}$/.test(cc)) {
          setCountryCode(cc);
          try {
            window.sessionStorage?.setItem('verticam_geo_country', cc);
          } catch {}
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Motor de Prescrição
  const [athleteBaseline, setAthleteBaseline] = useState<AthleteBaseline>(DEFAULT_BASELINE);

  useEffect(() => {
    let restoredActiveFlow = false;
    let returnedFromCheckout = false;
    let savedScreen: string | null = null;

    // Detecta retorno de pagamento da Stripe ou retomada na MESMA sessão aberta (sessionStorage)
    // Se o usuário fechou o app do histórico, sessionStorage é apagado pelo SO e o app reabre limpo no início!
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const checkoutSessionId = params.get('session_id');
        const isPaymentSuccess =
          params.get('payment') === 'success' ||
          !!checkoutSessionId ||
          params.get('activate') === 'true' ||
          params.get('login') === 'true';
        savedScreen = getSessionActiveScreen();
        if (checkoutSessionId) {
          // Guarda a prova de pagamento: o servidor valida no Stripe depois do login/cadastro
          savePendingCheckoutSession(checkoutSessionId);
        }
        if (isPaymentSuccess) {
          restoredActiveFlow = true;
          returnedFromCheckout = true;
          setCurrentScreen('ActivateAccount');
          setIsInitialDataReady(true);
        } else if (savedScreen === 'LoturcoWorkout' && loadWorkoutDraft()) {
          // App minimizado (ex: foi gravar na câmera ou ver mensagem) → retoma exatamente onde parou
          restoredActiveFlow = true;
          setCurrentScreen('LoturcoWorkout');
        } else if (savedScreen === 'BaselineEvaluation' && loadEvalDraft()) {
          const evalDraft = loadEvalDraft();
          restoredActiveFlow = true;
          if (evalDraft?.isRecalibrating) {
            setIsRecalibratingEvaluation(true);
          }
          setCurrentScreen('BaselineEvaluation');
        } else if (savedScreen === 'OnboardingTutorial' && loadOnboardingStep()) {
          // App minimizado durante o passo 1, 2 ou 3 do onboarding → mantém o passo atual
          restoredActiveFlow = true;
          setCurrentScreen('OnboardingTutorial');
        } else if (
          params.get('dashboard') === 'true' ||
          params.get('test') === 'true' ||
          params.get('app') === 'true' ||
          params.get('mobile') === 'true' ||
          savedScreen === 'Dashboard'
        ) {
          restoredActiveFlow = true;
          setCurrentScreen('Dashboard');
        }
      } catch (e) {
        // Ignora se não houver suporte a URLSearchParams
      }
    }

    const applyLoadedData = (profile: UserProfile | null, history: JumpTestResult[]) => {
      const baseCmj = profile?.initialJumpCm || (history.length > 0 ? history[0].jumpHeightCm : 0);
      const nextBaseline: AthleteBaseline = {
        ...DEFAULT_BASELINE,
        user_weight: profile?.weightKg || 0,
        user_height: profile?.heightCm || 0,
        user_leg_length_cm: profile?.legLengthCm,
        user_squat_1rm: profile?.squat1rmKg || 0,
        baseline_cmj_height: baseCmj,
        // Sem avaliação oficial não inventamos SJ/EUR (1.08 classificava todo mundo como "elástico")
        baseline_sj_height: 0,
        eur_ratio: 0,
      };
      setAthleteBaseline(nextBaseline);

      if (history.length > 0) {
        const lastJump = history[history.length - 1];
        setLatestJumpResult(lastJump);
      } else {
        setLatestJumpResult(null);
      }
    };

    const safetyTimer = setTimeout(() => {
      setIsInitialDataReady(true);
    }, 4000);

    // Inicialização de dados segura
    const initData = async () => {
      try {
        // 1. Verifica se já existe sessão salva no Supabase
        const sessionUser = await AuthService.getCurrentSessionUser();
        if (!sessionUser) {
          return;
        }

        setIsAuthenticated(true);

        // 2. Carrega perfil, histórico, avaliações oficiais e auditoria em paralelo (sem flicker de tela)
        const [profile, history, evals, savedAudit, subscription] = await Promise.all([
          JumpService.getUserProfile(),
          JumpService.getJumpHistory(),
          TrainingSupabaseService.getOfficialEvaluations(),
          AdaptiveStrategyService.getLatestAdaptationAudit(),
          SubscriptionService.sync(),
          TrainingSupabaseService.flushPendingSets(),
        ]);

        // Servidor (Stripe) é a fonte da verdade; se ele estiver fora do ar, usa o valor
        // gravado no banco — que o app não consegue mais alterar sozinho.
        const subscribed = subscription.ok ? subscription.isSubscribed : profile?.isSubscribed === true;
        setIsSubscribed(subscribed);

        if (profile) {
          setUserProfile({ ...profile, isSubscribed: subscribed });
          if (profile.completedSessionsCount != null) {
            setCompletedSessionsCount(profile.completedSessionsCount);
          }
          const resolvedStrat = AdaptiveStrategyService.resolveEffectiveStrategy(
            profile.activeStrategy,
            profile.strategyExpiresAt
          );
          setActiveStrategy(resolvedStrat);
        } else {
          setUserProfile((prev) => ({
            ...prev,
            email: sessionUser.email,
            fullName: sessionUser.fullName,
            isSubscribed: subscribed,
          }));
        }

        setJumpHistory(history);
        setOfficialEvaluations(evals);
        if (savedAudit) setLatestAudit(savedAudit);
        applyLoadedData(profile, history);
        if (evals.length > 0) {
          const lastEval = evals[evals.length - 1];
          setAthleteBaseline((prev) => ({
            ...prev,
            baseline_cmj_height: lastEval.cmjBestCm,
            baseline_sj_height: lastEval.sjBestCm,
            eur_ratio: lastEval.eurRatio,
          }));
        }

        const isCalibrated = Boolean(
          profile?.hasCompletedInitialEvaluation ||
            history.length > 0 ||
            evals.length > 0
        );

        // 3. Reabertura limpa após fechar o app do histórico (sessionStorage vazio):
        //    - Antes da 1ª avaliação → abre direto no Passo 1 de 4 (OnboardingTutorial)
        //    - Após 1ª avaliação → abre limpo na Home (Dashboard)
        if (!restoredActiveFlow || returnedFromCheckout) {
          // Usuário já logado voltando do checkout cai direto no app (sem pedir cadastro de novo)
          setDashboardTab('workouts');
          setCurrentScreen(isCalibrated ? 'Dashboard' : 'OnboardingTutorial');
        } else if (savedScreen === 'OnboardingTutorial' && isCalibrated) {
          setDashboardTab('workouts');
          setCurrentScreen('Dashboard');
        }
      } catch (e) {
        console.warn('Aviso: Erro silencioso ao inicializar dados:', e);
      } finally {
        clearTimeout(safetyTimer);
        setIsInitialDataReady(true);
        setIsAccessResolved(true);
      }
    };
    initData();

    return () => clearTimeout(safetyTimer);
  }, []);

  useEffect(() => {
    const unsub = subscribeLanguageChange((newLang) => {
      setLanguageState(newLang);
    });
    return unsub;
  }, []);

  const handleSetLanguage = (newLang: SupportedLanguage) => {
    setLanguageState(newLang);
    setI18nLanguage(newLang);
  };

  const reloadUserData = async (): Promise<{
    profile: UserProfile | null;
    history: JumpTestResult[];
    evals: OfficialEvaluationRecord[];
  }> => {
    try {
      const [profile, history, evals, savedAudit, subscription, sessionUser] = await Promise.all([
        JumpService.getUserProfile(),
        JumpService.getJumpHistory(),
        TrainingSupabaseService.getOfficialEvaluations(),
        AdaptiveStrategyService.getLatestAdaptationAudit(),
        SubscriptionService.sync(),
        AuthService.getCurrentSessionUser(),
        TrainingSupabaseService.flushPendingSets(),
      ]);

      const subscribed = subscription.ok ? subscription.isSubscribed : profile?.isSubscribed === true;
      setIsAuthenticated(Boolean(sessionUser));
      setIsSubscribed(subscribed);
      setIsAccessResolved(true);

      const lastEval = evals.length > 0 ? evals[evals.length - 1] : null;
      const hasAnyEvaluation = Boolean(
        profile?.hasCompletedInitialEvaluation || history.length > 0 || evals.length > 0
      );

      if (profile) {
        const hydratedProfile: UserProfile = {
          ...profile,
          isSubscribed: subscribed,
          hasCompletedInitialEvaluation: hasAnyEvaluation,
          initialJumpCm: profile.initialJumpCm || lastEval?.cmjBestCm,
          currentJumpCm: profile.currentJumpCm || lastEval?.cmjBestCm,
        };
        setUserProfile(hydratedProfile);
        setCompletedSessionsCount(profile.completedSessionsCount ?? 0);
        setActiveStrategy(
          AdaptiveStrategyService.resolveEffectiveStrategy(
            profile.activeStrategy,
            profile.strategyExpiresAt
          )
        );
      } else {
        setUserProfile({
          ...INITIAL_USER_PROFILE,
          hasCompletedInitialEvaluation: hasAnyEvaluation,
          initialJumpCm: lastEval?.cmjBestCm,
          currentJumpCm: lastEval?.cmjBestCm,
        });
        setCompletedSessionsCount(0);
        setActiveStrategy('opl_standard');
      }

      setJumpHistory(history);
      setOfficialEvaluations(evals);
      setLatestAudit(savedAudit);

      const baseCmj =
        lastEval?.cmjBestCm ||
        profile?.initialJumpCm ||
        (history.length > 0 ? history[0].jumpHeightCm : 0);
      // Sem avaliação oficial não inventamos SJ/EUR
      const baseSj = lastEval?.sjBestCm || 0;
      const eurRatio = lastEval?.eurRatio || 0;

      const nextBaseline: AthleteBaseline = {
        ...DEFAULT_BASELINE,
        user_weight: profile?.weightKg || 0,
        user_height: profile?.heightCm || 0,
        user_leg_length_cm: profile?.legLengthCm,
        user_squat_1rm: profile?.squat1rmKg || 0,
        baseline_cmj_height: baseCmj,
        baseline_sj_height: baseSj,
        eur_ratio: eurRatio,
      };
      setAthleteBaseline(nextBaseline);

      if (history.length > 0) {
        const lastJump = history[history.length - 1];
        setLatestJumpResult(lastJump);
      } else {
        setLatestJumpResult(null);
      }
      return { profile, history, evals };
    } catch (e) {
      console.warn('Erro ao recarregar dados do usuário:', e);
      return { profile: null, history: [], evals: [] };
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await AuthService.signOut();
    } catch {}
    clearAllLocalUserCaches();
    setUserProfile(INITIAL_USER_PROFILE);
    setJumpHistory([]);
    setOfficialEvaluations([]);
    setIsRecalibratingEvaluation(false);
    setCompletedSessionsCount(0);
    setActiveStrategy('opl_standard');
    setLatestAudit(null);
    setLatestJumpResult(null);
    setAthleteBaseline(DEFAULT_BASELINE);
    setIsSubscribed(false);
    setIsAuthenticated(false);
    setCurrentScreen('ActivateAccount');
  };

  // Botão "voltar" do navegador/celular: volta para a tela anterior do app.
  // Logado, não volta para telas de entrada (quiz, login, pagamento, configuração inicial).
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const ENTRY_SCREENS = new Set<string>(['Welcome', 'Quiz', 'ActivateAccount', 'Paywall', 'OnboardingTutorial']);
    try {
      if (!window.history.state || !window.history.state.vcScreen) {
        window.history.replaceState({ ...(window.history.state || {}), vcScreen: currentScreenRef.current }, '');
      }
    } catch {}
    const onPop = (e: PopStateEvent) => {
      const target = e.state && e.state.vcScreen;
      if (!target) return;
      if (isAuthenticatedRef.current && ENTRY_SCREENS.has(target) && !ENTRY_SCREENS.has(currentScreenRef.current)) {
        // fica onde está
        try {
          window.history.pushState({ vcScreen: currentScreenRef.current }, '', `${window.location.pathname}${window.location.search}`);
        } catch {}
        return;
      }
      currentScreenRef.current = target as ScreenName;
      setSessionActiveScreen(target as ScreenName);
      setCurrentScreen(target as ScreenName);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (screen: ScreenName) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      setSessionActiveScreen(screen);
      // Cada troca de tela vira um passo no histórico do navegador: o botão "voltar" do
      // celular/navegador volta para a tela anterior em vez de fechar o app.
      if (screen !== currentScreenRef.current) {
        try {
          window.history.pushState({ vcScreen: screen }, '', `${window.location.pathname}${window.location.search}`);
        } catch {}
      }
    }
    currentScreenRef.current = screen;
    setCurrentScreen(screen);
  };

  const updateProfile = async (partial: Partial<UserProfile>) => {
    const updated = { ...userProfile, ...partial };
    setUserProfile(updated);
    await JumpService.saveUserProfile(updated);
  };

  const updateBaseline = (partial: Partial<AthleteBaseline>) => {
    setAthleteBaseline(prev => {
      const next = { ...prev, ...partial };
      if (partial.baseline_cmj_height || partial.baseline_sj_height) {
        next.eur_ratio = PrescriptionEngine.calculateEUR(next.baseline_cmj_height, next.baseline_sj_height);
      }
      return next;
    });
  };

  const saveNewJump = async (
    flightTimeSec: number,
    standingReachOverride?: number,
    videoUri?: string
  ): Promise<JumpTestResult> => {
    const standingReach = standingReachOverride || userProfile.standingReachCm || 250;
    const heightMeters = (9.81 * Math.pow(flightTimeSec, 2)) / 8;
    const jumpHeightCm = Math.round(heightMeters * 100 * 10) / 10;
    const attackReachCm = Math.round((standingReach + jumpHeightCm) * 10) / 10;

    const previousBest = jumpHistory.reduce((max, j) => Math.max(max, j.jumpHeightCm), 0);
    const isRecord = jumpHeightCm > previousBest;

    const newResult = await JumpService.saveJumpTest({
      flightTimeSeconds: flightTimeSec,
      jumpHeightCm,
      attackReachCm,
      standingReachCm: standingReach,
      videoUri,
      date: new Date().toISOString().split('T')[0],
      isRecord,
    });

    setJumpHistory(prev => [...prev, newResult]);
    setLatestJumpResult(newResult);

    if (isRecord || !userProfile.currentJumpCm) {
      updateProfile({
        currentJumpCm: Math.max(userProfile.currentJumpCm || 0, jumpHeightCm),
        initialJumpCm: userProfile.initialJumpCm || jumpHeightCm,
      });
    }

    return newResult;
  };

  const setSubscribedStatus = (status: boolean) => {
    setIsSubscribed(status);
    setUserProfile(prev => ({ ...prev, isSubscribed: status }));
  };

  const startWorkout = (module: WorkoutModule) => {
    setActiveWorkoutModule(module);
    setCurrentScreen('WorkoutPlayer');
  };

  const saveOfficialEvaluation = async (
    cmjAttempts: number[],
    sjAttempts: number[],
    isRecalibration?: boolean,
    measurementMethod: 'takeoff_velocity' | 'flight_time' = 'flight_time'
  ): Promise<OfficialEvaluationRecord> => {
    const useRecal = isRecalibration ?? isRecalibratingEvaluation;
    const saved = await TrainingSupabaseService.saveOfficialEvaluation({
      cmjAttemptsCm: cmjAttempts,
      sjAttemptsCm: sjAttempts,
      isRecalibration: useRecal,
      measurementMethod,
    });

    const prevEval = officialEvaluations.length > 0
      ? officialEvaluations[officialEvaluations.length - 1]
      : null;

    setOfficialEvaluations((prev) =>
      useRecal && prev.length > 0 ? [...prev.slice(0, -1), saved] : [...prev, saved]
    );
    setIsRecalibratingEvaluation(false);
    updateBaseline({
      baseline_cmj_height: saved.cmjBestCm,
      baseline_sj_height: saved.sjBestCm,
      eur_ratio: saved.eurRatio,
    });

    // Roda Auditoria Forense dos últimos 30 dias automaticamente quando há avaliação anterior (e não é recalibração)
    if (!useRecal && prevEval) {
      const audit = await AdaptiveStrategyService.runAndPersistMonthlyAudit({
        prevEval,
        currEval: saved,
        stage: classifyExperienceStage(completedSessionsCount),
        language,
      });
      if (audit) {
        setLatestAudit(audit);
        setActiveStrategy(audit.nextStrategy);
      }
    }

    return saved;
  };

  const startRecalibration = () => {
    clearEvalDraft();
    setIsRecalibratingEvaluation(true);
    navigate('BaselineEvaluation');
  };

  const incrementCompletedSessions = async () => {
    const nextCount = completedSessionsCount + 1;
    setCompletedSessionsCount(nextCount);
    setUserProfile((prev) => ({
      ...prev,
      completedSessionsCount: nextCount,
      lastSessionCompletedAt: new Date().toISOString(),
    }));

    // Microauditoria automática a cada 8 sessões (caso o atleta atrase a reavaliação oficial de 30 dias)
    const microAudit = await AdaptiveStrategyService.runMicroAuditIfDue({
      completedSessionsCount: nextCount,
      baselineCmjCm: athleteBaseline.baseline_cmj_height || userProfile.currentJumpCm || 38,
      baselineSjCm: athleteBaseline.baseline_sj_height || 34,
      eurRatio: athleteBaseline.eur_ratio || 1.12,
      stage: classifyExperienceStage(nextCount),
      language,
    });
    if (microAudit) {
      setLatestAudit(microAudit);
      setActiveStrategy(microAudit.nextStrategy);
    }
  };

  const seedDemoJumpHistory = () => {
    const heights = [
      32.4, 33.1, 32.8, 34.0, 34.6,
      35.2, 34.9, 36.1, 36.8, 37.5,
      37.2, 38.4, 39.6, 40.5, 41.8,
    ];
    const sjHeights = [
      29.8, 30.2, 30.1, 31.0, 31.4,
      31.9, 31.7, 32.5, 33.0, 33.4,
      33.2, 34.1, 34.9, 35.6, 36.4,
    ];
    const now = new Date();
    let bestSoFar = 0;
    const demoHistory: JumpTestResult[] = heights.map((h, idx) => {
      const daysAgo = (heights.length - 1 - idx) * 30;
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const flightSec = Math.round(Math.sqrt((8 * (h / 100)) / 9.80665) * 1000) / 1000;
      const isRecord = h > bestSoFar;
      if (h > bestSoFar) bestSoFar = h;
      return {
        id: `demo-jump-${idx + 1}`,
        flightTimeSeconds: flightSec,
        jumpHeightCm: h,
        standingReachCm: 235,
        attackReachCm: Math.round((235 + h) * 10) / 10,
        date: iso,
        isRecord,
      };
    });

    const demoOfficialEvals: OfficialEvaluationRecord[] = heights.map((cmj, idx) => {
      const sj = sjHeights[idx];
      const eur = Math.round((cmj / sj) * 100) / 100;
      return {
        id: `demo-eval-${idx + 1}`,
        evaluatedAt: demoHistory[idx].date,
        cmjBestCm: cmj,
        sjBestCm: sj,
        eurRatio: eur,
        eurProfile: classifyEurProfile(eur),
        cmjAttemptsCm: [Number((cmj - 0.8).toFixed(1)), cmj, Number((cmj - 0.4).toFixed(1))],
        sjAttemptsCm: [Number((sj - 0.6).toFixed(1)), sj, Number((sj - 0.3).toFixed(1))],
        cmjFlightSec: demoHistory[idx].flightTimeSeconds,
        sjFlightSec: Math.round(Math.sqrt((8 * (sj / 100)) / 9.80665) * 1000) / 1000,
      };
    });

    setJumpHistory(demoHistory);
    setOfficialEvaluations(demoOfficialEvals);
    setCompletedSessionsCount(12);
    setLatestJumpResult(demoHistory[demoHistory.length - 1]);
    updateBaseline({
      baseline_cmj_height: heights[heights.length - 1],
      baseline_sj_height: sjHeights[sjHeights.length - 1],
      eur_ratio: Number((heights[heights.length - 1] / sjHeights[sjHeights.length - 1]).toFixed(2)),
    });
  };

  return (
    <AppContext.Provider
      value={{
        currentScreen,
        dashboardTab,
        userProfile,
        jumpHistory,
        officialEvaluations,
        isRecalibratingEvaluation,
        completedSessionsCount,
        activeStrategy,
        latestAudit,
        latestJumpResult,
        activeWorkoutModule,
        isSubscribed,
        isAuthenticated,
        isAccessResolved,
        isInitialDataReady,
        athleteBaseline,
        navigate,
        setDashboardTab,
        updateProfile,
        updateBaseline,
        saveNewJump,
        saveOfficialEvaluation,
        startRecalibration,
        incrementCompletedSessions,
        setSubscribed: setSubscribedStatus,
        startWorkout,
        reloadUserData,
        logout,
        seedDemoJumpHistory,
        language,
        setLanguage: handleSetLanguage,
        countryCode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
