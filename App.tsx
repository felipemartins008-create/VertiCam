import React, { useState, useEffect, Suspense } from 'react';
// Rastreio de origem: precisa ler UTMs da URL antes de qualquer tela limpar a barra de endereço
import { trackFunnelEvent, resolveEntryFunnel } from './src/services/attribution';
import {
  Platform,
  StatusBar,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { Smartphone, Monitor, ChevronRight } from 'lucide-react-native';
import { AppProvider, useApp } from './src/context/AppContext';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { QuizScreen } from './src/screens/QuizScreen';
import { PaywallScreen } from './src/screens/PaywallScreen';
import { ActivateAccountScreen } from './src/screens/ActivateAccountScreen';
import { WebSidebar } from './src/components/WebSidebar';
import { ConsentBanner } from './src/components/ConsentBanner';
import { PasswordRecoveryModal } from './src/components/PasswordRecoveryModal';
import { LegalDocumentView } from './src/components/LegalDocumentModal';
import { detectLegalDocFromUrl, LegalDocTab } from './src/locales/legalTranslations';
import { Colors, Fonts } from './src/theme/colors';
import { clearOnboardingStep } from './src/utils/sessionDraftStorage';
import { initMetaPixel, trackPurchaseFromReturnUrl } from './src/services/metaPixel';

const isWeb = Platform.OS === 'web';

// Divisão do pacote: o funil (Welcome, Quiz, Paywall, ActivateAccount) vem no download inicial;
// as telas de quem já assinou são baixadas só quando forem usadas (ou pré-carregadas após o login).
// Se um pedaço falhar (ex.: deploy novo trocou os arquivos com a página aberta), recarrega a página uma vez.
const CHUNK_RELOAD_KEY = 'vc_chunk_reload';
function lazyScreen<T extends React.ComponentType<any>>(load: () => Promise<T>) {
  let pending: Promise<{ default: T }> | null = null;
  const preload = () => {
    if (!pending) {
      pending = load()
        .then((component) => {
          try { if (isWeb) sessionStorage.removeItem(CHUNK_RELOAD_KEY); } catch {}
          return { default: component };
        })
        .catch((error) => {
          pending = null;
          try {
            if (isWeb && typeof window !== 'undefined' && !sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
              window.location.reload();
              return new Promise<never>(() => {});
            }
          } catch {}
          throw error;
        });
    }
    return pending;
  };
  const Component = React.lazy(preload);
  return Object.assign(Component, { preload });
}

const DashboardScreen = lazyScreen(() => import('./src/screens/DashboardScreen').then((m) => m.DashboardScreen));
const LoturcoWorkoutScreen = lazyScreen(() => import('./src/screens/LoturcoWorkoutScreen').then((m) => m.LoturcoWorkoutScreen));
const BaselineEvaluationScreen = lazyScreen(() => import('./src/screens/BaselineEvaluationScreen').then((m) => m.BaselineEvaluationScreen));
const OnboardingTutorialScreen = lazyScreen(() => import('./src/screens/OnboardingTutorialScreen').then((m) => m.OnboardingTutorialScreen));
const SubscriptionInactiveScreen = lazyScreen(() => import('./src/screens/SubscriptionInactiveScreen').then((m) => m.SubscriptionInactiveScreen));
const JumpLabScreen = lazyScreen(() => import('./src/screens/JumpLabScreen').then((m) => m.JumpLabScreen));
const LandingScreen = lazyScreen(() => import('./src/screens/LandingScreen').then((m) => m.LandingScreen));
const AdminMetricsScreen = lazyScreen(() => import('./src/screens/AdminMetricsScreen').then((m) => m.AdminMetricsScreen));

const preloadAppScreens = () => {
  DashboardScreen.preload().catch(() => {});
  OnboardingTutorialScreen.preload().catch(() => {});
  BaselineEvaluationScreen.preload().catch(() => {});
  LoturcoWorkoutScreen.preload().catch(() => {});
  SubscriptionInactiveScreen.preload().catch(() => {});
};

const SIDEBAR_SCREENS = [
  'Dashboard',
  'WorkoutPlayer',
  'DailyCheckin',
  'CameraIntro',
  'JumpInstruction',
  'JumpCamera',
  'JumpResult',
  'Paywall',
];

// Telas antigas de protótipo que não devem mais ser usadas
const LEGACY_SCREENS = new Set<string>([
  'DailyCheckin',
  'CameraIntro',
  'JumpInstruction',
  'JumpCamera',
  'JumpResult',
  'WorkoutPlayer',
]);

// Telas que só assinantes ativos podem abrir (o funil gratuito — Quiz, teste de salto,
// checkout e login — continua aberto).
const SUBSCRIBER_ONLY_SCREENS = new Set<string>([
  'OnboardingTutorial',
  'BaselineEvaluation',
  'LoturcoWorkout',
  'Dashboard',
  'WorkoutPlayer',
  'DailyCheckin',
  'PrescriptionWorkout',
]);

const RootNavigator: React.FC = () => {
  const {
    currentScreen,
    navigate,
    dashboardTab,
    setDashboardTab,
    userProfile,
    updateProfile,
    jumpHistory,
    officialEvaluations,
    isInitialDataReady,
    isSubscribed,
    isAuthenticated,
    isAccessResolved,
    seedDemoJumpHistory,
  } = useApp();
  const { width } = useWindowDimensions();
  const isDesktop = isWeb && width >= 768;
  // Barra de simulador/atalhos de teste: SOMENTE em localhost/rede local.
  // (?dev=true foi removido: em produção ele pulava o paywall.)
  const isDevSimulator = (() => {
    if (!isWeb || typeof window === 'undefined') return false;
    const host = window.location.hostname || '';
    // Endereços de teste da Vercel deste projeto (protegidos por login/link da Vercel), nunca o oficial
    const isPreviewHost = /^verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$/.test(host);
    return host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || isPreviewHost;
  })();
  const isJumpLab = (() => {
    if (!isWeb || typeof window === 'undefined') return false;
    const host = window.location.hostname || '';
    const isProductionHost = host === 'verticam.vercel.app' || host.endsWith('.verticam.app') || host === 'verticam.app';
    return !isProductionHost && /[?&]lab=1/.test(window.location.search || '');
  })();
  const isAccessBlocked =
    !isDevSimulator && SUBSCRIBER_ONLY_SCREENS.has(currentScreen) && isAccessResolved && !isSubscribed;
  const isCalibrated = Boolean(
    userProfile.hasCompletedInitialEvaluation ||
      jumpHistory.length > 0 ||
      officialEvaluations.length > 0
  );

  // No desktop web, padrão é tela cheia nativa (simulador iPhone disponível apenas via toggle em localhost / ?dev=true)
  const [useMobileFrame, setUseMobileFrame] = useState(false);
  // Landing page (/lp ou metade de quem chega pelos links da bio — teste A/B com o quiz)
  const [isLandingRoute] = useState(() => resolveEntryFunnel() === 'lp');
  // Painel de vendas do dono (/admin)
  const [isAdminRoute] = useState(
    () => isWeb && typeof window !== 'undefined' && /^\/admin\/?$/.test(window.location.pathname || '')
  );
  const [standaloneLegalTab, setStandaloneLegalTab] = useState<LegalDocTab | null>(() =>
    isWeb ? detectLegalDocFromUrl() : null
  );
  const [workoutPreviewStep, setWorkoutPreviewStep] = useState<
    | 'pre_setup'
    | 'neural_activation'
    | 'readiness_check'
    | 'plan_overview'
    | 'opl_sets'
    | 'rest_adjust'
    | 'complement_block'
    | 'summary'
    | null
  >(null);
  const [workoutPreviewNonce, setWorkoutPreviewNonce] = useState<number>(0);
  const [quizPreviewStep, setQuizPreviewStep] = useState<number | null>(0);
  const [quizPreviewNonce, setQuizPreviewNonce] = useState<number>(0);

  const openQuizPreview = (stepNum: number) => {
    setQuizPreviewStep(stepNum);
    setQuizPreviewNonce((n) => n + 1);
    navigate('Quiz');
  };

  const openWorkoutPreview = (
    target:
      | 'pre_setup'
      | 'neural_activation'
      | 'readiness_check'
      | 'plan_overview'
      | 'opl_sets'
      | 'rest_adjust'
      | 'complement_block'
      | 'summary'
  ) => {
    setWorkoutPreviewStep(target);
    setWorkoutPreviewNonce((n) => n + 1);
    navigate('LoturcoWorkout');
  };

  // Inicializa Meta Pixel (PageView + CAPI) e captura retorno de compra (?payment=success&session_id=...)
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    initMetaPixel();
    try {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get('session_id');
      if (params.get('payment') === 'success' && sessionId) {
        trackPurchaseFromReturnUrl(sessionId);
      }
    } catch {}
  }, []);

  // iPhone com o app instalado na tela inicial (status bar translúcida): o WebKit calcula a altura
  // da página sem a faixa da status bar e o app termina antes do fim da tela, deixando a barra de
  // abas "flutuando". Aqui a altura passa a ser a da tela inteira.
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined' || typeof document === 'undefined') return;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      nav.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
    if (!isStandalone || !/iPhone|iPod/.test(nav.userAgent || '')) return;

    if (!document.getElementById('verticam-standalone-height')) {
      const style = document.createElement('style');
      style.id = 'verticam-standalone-height';
      style.textContent = 'html, body, #root { height: var(--vc-app-height, 100%) !important; }';
      document.head.appendChild(style);
    }
    const fit = () => {
      const portrait = window.innerHeight >= window.innerWidth;
      const screenHeight = portrait
        ? Math.max(window.screen.width, window.screen.height)
        : Math.min(window.screen.width, window.screen.height);
      const height = Math.max(window.innerHeight, screenHeight);
      document.documentElement.style.setProperty('--vc-app-height', `${height}px`);
    };
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
    };
  }, []);

  // Bloqueia zoom automático do iOS Safari e injeta tipografia oficial VertiCam (Space Grotesk, Inter, JetBrains Mono)
  useEffect(() => {
    if (!isWeb || typeof document === 'undefined') return;
    const viewportContent =
      'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', viewportContent);

    if (!document.getElementById('verticam-google-fonts')) {
      const link = document.createElement('link');
      link.id = 'verticam-google-fonts';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap';
      document.head.appendChild(link);
    }

    if (!document.getElementById('verticam-no-zoom-style')) {
      const style = document.createElement('style');
      style.id = 'verticam-no-zoom-style';
      style.textContent =
        'html, body, #root { background-color: #0A0A0B !important; color: #FFFFFF; touch-action: manipulation; -webkit-text-size-adjust: 100%; overscroll-behavior-x: none; } :where(html, body, #root, [dir="auto"]) { font-family: "Inter", -apple-system, BlinkMacSystemFont, sans-serif; } input, textarea, select { font-size: 16px !important; font-family: "Inter", -apple-system, BlinkMacSystemFont, sans-serif; }';
      document.head.appendChild(style);
    }
  }, []);

  const activateEvaluatedMode = async () => {
    if (!isCalibrated || jumpHistory.length < 2) {
      seedDemoJumpHistory();
      await updateProfile({
        hasCompletedInitialEvaluation: true,
        initialJumpCm: 32.4,
        currentJumpCm: 41.8,
        workoutDays: [1, 3, 5],
      });
    }
  };

  // Rastreio próprio: 1 "visita" por sessão de quem ainda não é cliente logado
  useEffect(() => {
    if (isInitialDataReady && !isAuthenticated) trackFunnelEvent('visit');
  }, [isInitialDataReady, isAuthenticated]);

  // Logado: baixa as telas do app em segundo plano para a navegação não esperar
  useEffect(() => {
    if (isAuthenticated) preloadAppScreens();
  }, [isAuthenticated]);

  const screenFallback = (
    <View style={{ flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="small" color={Colors.primary} />
    </View>
  );

  const renderScreen = () => <Suspense fallback={screenFallback}>{renderScreenContent()}</Suspense>;

  const renderScreenContent = () => {
    if (!isInitialDataReady) {
      return (
        <View style={{ flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={Colors.primary} />
        </View>
      );
    }

    // Laboratório de calibragem (?lab=1): só fora do site oficial (preview da Vercel ou localhost)
    if (isJumpLab) {
      return <JumpLabScreen />;
    }

    // Trava do paywall: área do app só para assinantes confirmados pelo servidor
    if (!isDevSimulator && SUBSCRIBER_ONLY_SCREENS.has(currentScreen)) {
      if (!isAccessResolved) {
        return (
          <View style={{ flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="small" color={Colors.primary} />
          </View>
        );
      }
      if (!isSubscribed) {
        // Logado sem assinatura: quem já assinou vê "Assinatura inativa"; quem nunca assinou, o Paywall
        return isAuthenticated ? <SubscriptionInactiveScreen /> : <ActivateAccountScreen />;
      }
    }

    // Telas antigas/de protótipo (medição simulada de 62/67 cm, check-in com carga 0 kg por falta
    // de 1RM, fluxo que mandava assinante para o Paywall). Saíram do menu e redirecionam para o app.
    if (LEGACY_SCREENS.has(currentScreen)) {
      return <DashboardScreen />;
    }

    switch (currentScreen) {
      case 'Welcome':
        return <WelcomeScreen />;
      case 'Quiz':
        return (
          <QuizScreen
            previewStep={quizPreviewStep}
            previewNonce={quizPreviewNonce}
            forceMobile={isDesktop && isDevSimulator && useMobileFrame}
          />
        );
      case 'Paywall':
        return <PaywallScreen />;
      case 'ActivateAccount':
        return <ActivateAccountScreen />;
      case 'OnboardingTutorial':
        return <OnboardingTutorialScreen />;
      case 'BaselineEvaluation':
        return <BaselineEvaluationScreen />;
      case 'LoturcoWorkout':
        return (
          <LoturcoWorkoutScreen
            previewStep={workoutPreviewStep}
            previewNonce={workoutPreviewNonce}
          />
        );
      case 'Dashboard':
      default:
        return <DashboardScreen />;
    }
  };

  if (isLandingRoute) {
    return (
      <Suspense fallback={screenFallback}>
        <LandingScreen />
      </Suspense>
    );
  }

  if (isAdminRoute) {
    return (
      <Suspense fallback={screenFallback}>
        <AdminMetricsScreen />
      </Suspense>
    );
  }

  // Páginas legais diretas (/privacy, /terms, /refund, /informativa-privacy, /termini, etc.)
  if (standaloneLegalTab) {
    return (
      <LegalDocumentView
        standalone
        initialTab={standaloneLegalTab}
        onClose={() => {
          setStandaloneLegalTab(null);
          if (isWeb && typeof window !== 'undefined') {
            window.history.replaceState(window.history.state, '', `/${window.location.search || ''}`);
          }
        }}
      />
    );
  }

  // 1. Layout Desktop: em produção sempre tela cheia; simulador iPhone apenas quando ativado em localhost / ?dev=true
  if (isDesktop) {
    if (isDevSimulator && useMobileFrame) {
      return (
        <View style={webStyles.simulatorContainer}>
          {/* Barra Superior do Simulador (somente localhost / ?dev=true) */}
          {isDevSimulator && (
            <View style={webStyles.simControlBar}>
              <View style={webStyles.simTitleBox}>
                <Smartphone size={16} color={Colors.primary} />
                <Text style={webStyles.simTitleText}>
                  VertiCam <Text style={{ color: Colors.primary }}>Mobile</Text> (iPhone 15)
                </Text>
              </View>

              {/* Atalhos Rápidos entre Telas */}
              <View style={webStyles.simNavPills}>
                {/* Botão de Estado do Aluno */}
                <TouchableOpacity
                  onPress={async () => {
                    if (isCalibrated) {
                      clearOnboardingStep();
                      await updateProfile({ hasCompletedInitialEvaluation: false, workoutDays: [] });
                      navigate('OnboardingTutorial');
                    } else {
                      await activateEvaluatedMode();
                      navigate('Dashboard');
                      setDashboardTab('workouts');
                    }
                  }}
                  style={[
                    webStyles.simPill,
                    !isCalibrated ? webStyles.simPillWarning : webStyles.simPillSuccess,
                  ]}
                >
                  <Text
                    style={[
                      webStyles.simPillText,
                      { color: !isCalibrated ? '#F59E0B' : '#10B981', fontWeight: '800' },
                    ]}
                  >
                    {!isCalibrated ? '🔒 Novo Aluno (Bloqueado)' : '✅ Aluno Avaliado'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => openQuizPreview(quizPreviewStep ?? 0)}
                  style={[
                    webStyles.simPill,
                    currentScreen === 'Quiz' && webStyles.simPillActive,
                  ]}
                >
                  <Text
                    style={[
                      webStyles.simPillText,
                      currentScreen === 'Quiz' && webStyles.simPillTextActive,
                    ]}
                  >
                    📋 Quiz
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={async () => {
                    await activateEvaluatedMode();
                    setDashboardTab('workouts');
                    navigate('Dashboard');
                  }}
                  style={[
                    webStyles.simPill,
                    isCalibrated && currentScreen === 'Dashboard' && dashboardTab === 'workouts' && webStyles.simPillActive,
                  ]}
                >
                  <Text
                    style={[
                      webStyles.simPillText,
                      isCalibrated && currentScreen === 'Dashboard' && dashboardTab === 'workouts' && webStyles.simPillTextActive,
                    ]}
                  >
                    🏠 Tela 1 (Home)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={async () => {
                    await activateEvaluatedMode();
                    setDashboardTab('evaluations');
                    navigate('Dashboard');
                  }}
                  style={[
                    webStyles.simPill,
                    isCalibrated && currentScreen === 'Dashboard' && dashboardTab === 'evaluations' && webStyles.simPillActive,
                  ]}
                >
                  <Text
                    style={[
                      webStyles.simPillText,
                      isCalibrated && currentScreen === 'Dashboard' && dashboardTab === 'evaluations' && webStyles.simPillTextActive,
                    ]}
                  >
                    📊 Tela 2 (Métricas)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => navigate('LoturcoWorkout')}
                  style={[
                    webStyles.simPill,
                    currentScreen === 'LoturcoWorkout' && webStyles.simPillActive,
                  ]}
                >
                  <Text
                    style={[
                      webStyles.simPillText,
                      currentScreen === 'LoturcoWorkout' && webStyles.simPillTextActive,
                    ]}
                  >
                    🎥 Tela 3 (Treino)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={async () => {
                    await activateEvaluatedMode();
                    setDashboardTab('profile');
                    navigate('Dashboard');
                  }}
                  style={[
                    webStyles.simPill,
                    isCalibrated && currentScreen === 'Dashboard' && dashboardTab === 'profile' && webStyles.simPillActive,
                  ]}
                >
                  <Text
                    style={[
                      webStyles.simPillText,
                      isCalibrated && currentScreen === 'Dashboard' && dashboardTab === 'profile' && webStyles.simPillTextActive,
                    ]}
                  >
                    👤 Tela 4 (Perfil)
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Alternador Tela Cheia */}
              <TouchableOpacity
                onPress={() => setUseMobileFrame(false)}
                style={webStyles.simModeToggle}
                activeOpacity={0.8}
              >
                <Monitor size={14} color="#A1A1AA" />
                <Text style={webStyles.simModeToggleText}>Tela Cheia</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Sub-barra de prévia rápida das telas do Quiz (somente localhost / ?dev=true) */}
          {isDevSimulator && currentScreen === 'Quiz' && (
            <View style={webStyles.workoutPreviewBar}>
              <Text style={webStyles.workoutPreviewLabel}>PRÉVIA DO QUIZ:</Text>
              {(
                [
                  { id: 0, label: '0. Início' },
                  { id: 1, label: '1. Gênero' },
                  { id: 2, label: '2. Idade' },
                  { id: 3, label: '3. Posição' },
                  { id: 4, label: '4. Meta (cm)' },
                  { id: 5, label: '5. Projeção' },
                  { id: 6, label: '6. Benefícios' },
                  { id: 7, label: '7. Solução IA' },
                  { id: 8, label: '8. Transição' },
                  { id: 9, label: '9. Dias/Sem' },
                  { id: 10, label: '10. Peso' },
                  { id: 11, label: '11. Altura' },
                  { id: 12, label: '12. Análise IA' },
                  { id: 13, label: '13. Oferta' },
                  { id: 14, label: '14. Checkout' },
                ] as const
              ).map((item) => {
                const active = quizPreviewStep === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => openQuizPreview(item.id)}
                    style={[webStyles.simPill, active && webStyles.simPillActive]}
                  >
                    <Text style={[webStyles.simPillText, active && webStyles.simPillTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Sub-barra de prévia rápida das telas do Treino (somente localhost / ?dev=true) */}
          {isDevSimulator && currentScreen === 'LoturcoWorkout' && (
            <View style={webStyles.workoutPreviewBar}>
              <Text style={webStyles.workoutPreviewLabel}>PRÉVIA DO TREINO:</Text>
              {(
                [
                  { id: 'pre_setup', label: '1. Setup' },
                  { id: 'neural_activation', label: '2. Ativação' },
                  { id: 'readiness_check', label: '3. Check Neural' },
                  { id: 'plan_overview', label: '4. Prescrição' },
                  { id: 'opl_sets', label: '5. Série OPL' },
                  { id: 'rest_adjust', label: '5b. Descanso' },
                  { id: 'complement_block', label: '6. Complemento' },
                  { id: 'summary', label: '7. Resumo' },
                ] as const
              ).map((item) => {
                const active = workoutPreviewStep === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => openWorkoutPreview(item.id)}
                    style={[webStyles.simPill, active && webStyles.simPillActive]}
                  >
                    <Text style={[webStyles.simPillText, active && webStyles.simPillTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Moldura do Celular */}
          <View style={webStyles.phoneBezel}>
            {/* Dynamic Island / Notch */}
            <View style={webStyles.dynamicIsland}>
              <View style={webStyles.cameraLens} />
            </View>

            {/* Tela Interna do Celular */}
            <View style={webStyles.phoneScreenInner}>
              {renderScreen()}
            </View>

            {/* Barra Home inferior do iOS */}
            <View style={webStyles.homeIndicatorBox}>
              <View style={webStyles.homeIndicatorBar} />
            </View>
          </View>
        </View>
      );
    }

    // Modo Desktop Expandido (com sidebar se solicitado)
    const showSidebar =
      SIDEBAR_SCREENS.includes(currentScreen) &&
      !isAccessBlocked &&
      !(currentScreen === 'Dashboard' && !isCalibrated);

    return (
      <View style={webStyles.appShell}>
        {/* Botão flutuante para voltar ao Modo Mobile (somente simulador dev) */}
        {isDevSimulator && (
          <TouchableOpacity
            onPress={() => setUseMobileFrame(true)}
            style={webStyles.floatingMobileSwitch}
            activeOpacity={0.85}
          >
            <Smartphone size={16} color="#FFFFFF" />
            <Text style={webStyles.floatingMobileSwitchText}>📱 Modo Celular (390px)</Text>
          </TouchableOpacity>
        )}

        {showSidebar && <WebSidebar />}

        <View style={webStyles.mainArea}>
          <View style={webStyles.screenWrapper}>
            {renderScreen()}
          </View>
        </View>
      </View>
    );
  }

  // 2. Layout Mobile Nativo (em smartphone real ou navegador em modo responsivo < 768px)
  return (
    <View style={styles.appContainer}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      {renderScreen()}
    </View>
  );
};

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.appContainer}>
          <Text style={{ color: '#EF4444', padding: 20, textAlign: 'center', marginTop: 40 }}>
            Algo deu errado: {this.state.error?.message}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <View style={{ flex: 1, backgroundColor: Colors.background }}>
          <RootNavigator />
          <ConsentBanner />
          <PasswordRecoveryModal />
        </View>
      </AppProvider>
    </ErrorBoundary>
  );
}

// Mobile / Universal styles
const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});

// Web / Desktop Simulator styles
const webStyles = StyleSheet.create({
  simulatorContainer: {
    flex: 1,
    height: '100vh' as any,
    overflowY: 'auto' as any,
    backgroundColor: '#0A0A0B',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 12,
  } as any,

  simControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 880,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 12,
    flexWrap: 'wrap',
  } as any,

  simTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  simTitleText: {
    fontFamily: Fonts.display,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },

  simNavPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  simPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0A0A0B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  simPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  simPillWarning: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  simPillSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  simPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A1A1AA',
  },
  simPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  simModeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#222227',
  },
  simModeToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A1A1AA',
  },
  workoutPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    width: '100%',
    maxWidth: 880,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 10,
  },
  workoutPreviewLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#E61E2A',
    letterSpacing: 0.8,
    marginRight: 4,
  },

  // Smartphone Moldura (iPhone 15 Pro — adaptado para telas de notebook)
  phoneBezel: {
    width: 372,
    height: 'calc(100vh - 76px)' as any,
    maxHeight: 800,
    minHeight: 460,
    backgroundColor: '#0A0A0B',
    borderRadius: 42,
    borderWidth: 8,
    borderColor: '#18181B',
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.85,
    shadowRadius: 40,
    elevation: 25,
  } as any,

  dynamicIsland: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    width: 108,
    height: 26,
    backgroundColor: '#000000',
    borderRadius: 13,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 10,
  } as any,

  cameraLens: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0A0A0B',
    borderWidth: 1,
    borderColor: '#27272A',
  },

  phoneScreenInner: {
    flex: 1,
    backgroundColor: '#0A0A0B',
    paddingTop: 18,
    overflow: 'hidden' as any,
  } as any,

  homeIndicatorBox: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    backgroundColor: 'transparent',
    pointerEvents: 'none' as any,
  } as any,

  homeIndicatorBar: {
    width: 130,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },

  // Desktop Shell (Quando em Tela Cheia)
  appShell: {
    flex: 1,
    flexDirection: 'row',
    minHeight: '100vh' as any,
    backgroundColor: Colors.background,
    position: 'relative',
  } as any,

  floatingMobileSwitch: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
  } as any,

  floatingMobileSwitchText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  mainArea: {
    flex: 1,
    backgroundColor: Colors.background,
    overflow: 'hidden' as any,
    minHeight: '100vh' as any,
  } as any,

  screenWrapper: {
    flex: 1,
    height: '100%' as any,
    overflow: 'auto' as any,
  } as any,
});
