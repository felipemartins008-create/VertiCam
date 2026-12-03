import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  useWindowDimensions,
  PanResponder,
  Platform,
  Linking,
  Modal,
  Pressable,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { getStripeCheckoutUrl } from '../config/stripe';
import { getPricingForRegion } from '../config/pricing';
import { getShowcasePhoneImages } from '../config/showcaseAssets';
import { applyBasketballQuizCopy, detectSportFromUrl } from '../locales/basketballQuizOverrides';
import { getLegalCopy, LegalDocTab } from '../locales/legalTranslations';
import { LegalDocumentModal } from '../components/LegalDocumentModal';
import { StripeEmbeddedCheckoutModal } from '../components/StripeEmbeddedCheckoutModal';
import { trackInitiateCheckout, trackOfferView, trackQuizStart } from '../services/metaPixel';
import {
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  Activity,
  ShieldCheck,
  Lock,
  Star,
  Award,
  HelpCircle,
  Globe,
  CheckCircle2,
  Zap,
  TrendingUp,
  Target,
  Clock,
  Flame,
  Check,
  Sparkles,
  Plus,
  Minus,
  Calendar,
  Cpu,
  X,
  Gift,
  Tag,
  Camera,
  Mail,
  Eye,
  EyeOff,
} from 'lucide-react-native';
import { Colors, Fonts, TypeScale, Radii, Buttons, Media } from '../theme/colors';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { useApp } from '../context/AppContext';
import { AuthService } from '../services/supabase';
import {
  fmt,
  getLanguageOption,
  getQuizCopy,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
} from '../services/i18n';
import { VolleyballPosition } from '../types';
import { estimateStandingReach } from '../utils/jumpPhysics';

interface BetterMeCardOption {
  id: string;
  pillTitle: string;
  imageUri?: string;
  imageSource?: any;
}

const RULER_TICK_WIDTH = 14;
const RULER_MIN_CM = 0;
const RULER_MAX_CM = 60;

interface QuizScreenProps {
  previewStep?: number | null;
  previewNonce?: number;
  forceMobile?: boolean;
}

export const QuizScreen: React.FC<QuizScreenProps> = ({
  previewStep,
  previewNonce,
  forceMobile = false,
}) => {
  const {
    userProfile,
    updateProfile,
    navigate,
    setSubscribed,
    reloadUserData,
    language,
    setLanguage,
    countryCode,
  } = useApp();
  const sport = detectSportFromUrl();
  const isBasketball = sport === 'basketball';
  const baseQuizCopy = getQuizCopy(language);
  const q = isBasketball ? applyBasketballQuizCopy(baseQuizCopy, language) : baseQuizCopy;
  const pricing = getPricingForRegion(language, countryCode);
  const activeLangOption = getLanguageOption(language);
  const { width } = useWindowDimensions();
  const isDesktop = !forceMobile && width >= 768;

  // ═════════════════════════════════════════════════════════════════════
  // FUNNEL STEPS:
  // 0: Landing iniziale (Headline + Badge IA + Immagine Prima/Dopo + Inizia)
  // 1: Genere (Donna vs Uomo)
  // 2: Fascia d'età (Fasce segmentate per genere)
  // 3: Posizione / Ruolo (6 posizioni in griglia 3x2)
  // 4: Meta di elevazione (Quanto vuoi aumentare il salto)
  // 5: Proiezione Temporale con Grafico (In quanto tempo raggiungi l'obiettivo)
  // 6: Cosa cambierebbe se raggiungessi questo salto (Benefici personas)
  // 7: Consapevolezza Soluzione (Come funziona VertiCam IA + Fotocamera)
  // 8: Transizione verso parametri biometrici
  // 9: Quanti giorni alla settimana vuoi allenarti
  // 10: Peso corporeo (kg)
  // 11: Altezza corporea (cm)
  // 12: Caricamento e analisi IA (Loader 0-100%)
  // 13: Offerta e Diagnostica Finale (Landing Page di conversione)
  // ═════════════════════════════════════════════════════════════════════
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);
  const legalCopy = getLegalCopy(language);

  // Form State
  const [gender, setGender] = useState<'female' | 'male'>('female');
  const [ageRange, setAgeRange] = useState<string>('under_25');
  const [selectedSport, setSelectedSport] = useState<string>('outside');
  const [targetGain, setTargetGain] = useState<string>('gain_8_12');
  const [targetGainCm, setTargetGainCm] = useState<number>(12);
  const [selectedImpacts, setSelectedImpacts] = useState<string[]>(['power_spike']);

  const toggleImpact = (id: string) => {
    setSelectedImpacts((prev) =>
      prev.includes(id)
        ? (prev.length > 1 ? prev.filter((item) => item !== id) : prev)
        : [...prev, id]
    );
  };
  const [trainingDays, setTrainingDays] = useState<string>('3-4');
  const [weight, setWeight] = useState<string>(String(userProfile.weightKg || 84));
  const [height, setHeight] = useState<string>(String(userProfile.heightCm || 192));

  const stepWeight = (delta: number) => {
    const current = parseInt(weight, 10) || 84;
    const next = Math.max(40, Math.min(160, current + delta));
    setWeight(String(next));
  };

  const stepHeight = (delta: number) => {
    const current = parseInt(height, 10) || 190;
    const next = Math.max(130, Math.min(235, current + delta));
    setHeight(String(next));
  };

  // Referência do ScrollView principal para reposicionar ao topo em cada transição de etapa
  const mainScrollRef = useRef<ScrollView>(null);

  // Régua interativa Step 4 (0-60 cm com arraste e centralização suave)
  const rulerScrollRef = React.useRef<ScrollView>(null);
  const rulerContainerRef = React.useRef<View>(null);
  const [rulerContainerWidth, setRulerContainerWidth] = useState<number>(320);
  const targetGainCmRef = React.useRef<number>(targetGainCm);
  targetGainCmRef.current = targetGainCm;

  // Controle de arrasto e clique do mouse exclusivo para Desktop (não afeta o touch mobile)
  const isMouseDownRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollXRef = useRef(0);
  const hasDraggedRef = useRef(false);

  const startDrag = (clientX: number) => {
    isMouseDownRef.current = true;
    hasDraggedRef.current = false;
    dragStartXRef.current = clientX;
    dragStartScrollXRef.current = targetGainCmRef.current * RULER_TICK_WIDTH;
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'grabbing';
    }
  };

  const handleGlobalMouseMove = (e: MouseEvent) => {
    if (!isMouseDownRef.current) return;
    const deltaX = e.clientX - dragStartXRef.current;
    if (Math.abs(deltaX) > 2) {
      hasDraggedRef.current = true;
    }
    const newScrollX = dragStartScrollXRef.current - deltaX;
    const clampedScrollX = Math.max(0, Math.min(RULER_MAX_CM * RULER_TICK_WIDTH, newScrollX));
    const newCm = Math.round(clampedScrollX / RULER_TICK_WIDTH);

    if (newCm !== targetGainCmRef.current) {
      targetGainCmRef.current = newCm;
      setTargetGainCm(newCm);
    }
    rulerScrollRef.current?.scrollTo({ x: clampedScrollX, animated: false });
  };

  const handleGlobalMouseUp = (e: MouseEvent) => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    }

    if (!hasDraggedRef.current) {
      // Clique direto em qualquer ponto da régua no desktop
      const containerEl = rulerContainerRef.current as any;
      const domNode: HTMLElement | null =
        containerEl?.tagName
          ? containerEl
          : (containerEl?.getScrollableNode?.() || containerEl?._node || (containerEl as HTMLElement));

      if (domNode && typeof domNode.getBoundingClientRect === 'function') {
        const rect = domNode.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const center = rect.width / 2;
        const diffFromCenter = clickX - center;
        const currentScrollX = targetGainCmRef.current * RULER_TICK_WIDTH;
        const targetScrollX = currentScrollX + diffFromCenter;
        const clampedScrollX = Math.max(0, Math.min(RULER_MAX_CM * RULER_TICK_WIDTH, targetScrollX));
        const targetCm = Math.round(clampedScrollX / RULER_TICK_WIDTH);
        targetGainCmRef.current = targetCm;
        setTargetGainCm(targetCm);
        rulerScrollRef.current?.scrollTo({ x: targetCm * RULER_TICK_WIDTH, animated: true });
        return;
      }
    }

    // Encaixe suave no tick mais próximo
    const snapX = targetGainCmRef.current * RULER_TICK_WIDTH;
    rulerScrollRef.current?.scrollTo({ x: snapX, animated: true });
  };

  // Listener nativo de mouse para desktop (Wheel + Drag + Click) isolado apenas quando isDesktop for true
  useEffect(() => {
    if (Platform.OS !== 'web' || !isDesktop || currentStep !== 4) return;

    const containerEl = rulerContainerRef.current as any;
    const domNode: HTMLElement | null =
      containerEl?.tagName
        ? containerEl
        : (containerEl?.getScrollableNode?.() || containerEl?._node || (containerEl as HTMLElement));

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      startDrag(e.clientX);
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 2) return;
      const step = delta > 0 ? 1 : -1;
      const nextCm = Math.max(RULER_MIN_CM, Math.min(RULER_MAX_CM, targetGainCmRef.current + step));
      if (nextCm !== targetGainCmRef.current) {
        targetGainCmRef.current = nextCm;
        setTargetGainCm(nextCm);
        rulerScrollRef.current?.scrollTo({ x: nextCm * RULER_TICK_WIDTH, animated: false });
      }
    };

    if (domNode && typeof domNode.addEventListener === 'function') {
      domNode.addEventListener('mousedown', onMouseDown);
      domNode.addEventListener('wheel', onWheel, { passive: false });
    }
    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
      if (domNode && typeof domNode.removeEventListener === 'function') {
        domNode.removeEventListener('mousedown', onMouseDown);
        domNode.removeEventListener('wheel', onWheel);
      }
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
      if (typeof document !== 'undefined') {
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
      }
    };
  }, [currentStep, rulerContainerWidth, isDesktop]);

  // Sincronizza a posição da régua para o centro sempre que abrir o Step 4
  useEffect(() => {
    if (currentStep === 4) {
      const timer = setTimeout(() => {
        rulerScrollRef.current?.scrollTo({
          x: targetGainCmRef.current * RULER_TICK_WIDTH,
          animated: false,
        });
      }, 70);
      return () => clearTimeout(timer);
    }
  }, [currentStep, rulerContainerWidth]);

  // AI Loading state (Step 12)
  const [analysisProgress, setAnalysisProgress] = useState<number>(10);
  const [analysisTextIndex, setAnalysisTextIndex] = useState<number>(0);

  // Offerta Plan selection (Step 13: Mensile, Trimestrale [Più Popolare], Semestrale)
  const [selectedPlan, setSelectedPlan] = useState<'1_month' | '3_months' | '6_months'>('3_months');
  const [isCheckoutModalVisible, setIsCheckoutModalVisible] = useState<boolean>(false);
  const [isLoginModalVisible, setIsLoginModalVisible] = useState<boolean>(false);
  const [isLangModalVisible, setIsLangModalVisible] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showLoginPassword, setShowLoginPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState<boolean>(false);

  const handleSelectLanguage = (code: SupportedLanguage) => {
    setLanguage(code);
    setIsLangModalVisible(false);
  };

  const handleDirectLogin = async () => {
    setLoginError(null);
    const emailTrimmed = loginEmail.trim().toLowerCase();
    const passTrimmed = loginPassword.trim();

    if (!emailTrimmed) {
      setLoginError(q.login.errEmail);
      return;
    }

    if (!passTrimmed) {
      setLoginError(q.login.errPassword);
      return;
    }

    setLoginLoading(true);

    try {
      const authResult = await AuthService.signIn(emailTrimmed, passTrimmed);
      if (authResult.success) {
        setSubscribed(true);
        const { profile, history, evals } = await reloadUserData();
        setLoginLoading(false);
        setIsLoginModalVisible(false);
        const isCalibrated = Boolean(
          profile?.hasCompletedInitialEvaluation ||
            history.length > 0 ||
            evals.length > 0
        );
        if (!isCalibrated) {
          navigate('OnboardingTutorial');
        } else {
          navigate('Dashboard');
        }
        return;
      } else {
        setLoginLoading(false);
        setLoginError(authResult.error || q.login.errInvalid);
      }
    } catch (err: any) {
      setLoginLoading(false);
      setLoginError(err?.message || q.login.errConnection);
    }
  };

  const handleStartActivation = () => {
    setIsLoginModalVisible(false);
    navigate('ActivateAccount');
  };

  // Atalho do simulador dev local para pular diretamente para qualquer tela do Quiz (0–13 + 14 Checkout)
  useEffect(() => {
    if (previewStep === null || previewStep === undefined || !previewNonce) return;
    setIsLoginModalVisible(false);
    if (previewStep === 14) {
      setCurrentStep(13);
      setIsCheckoutModalVisible(true);
    } else {
      setIsCheckoutModalVisible(false);
      setCurrentStep(Math.max(0, Math.min(13, previewStep)));
    }
  }, [previewStep, previewNonce]);

  // Countdown timer per offerta (Step 13 - 09:41 stile BetterMe)
  const [secondsRemaining, setSecondsRemaining] = useState<number>(581);

  const analysisSteps = q.step12.analysisSteps;

  // Loader automatico per Step 12 (Progresso fluido stile BetterMe)
  useEffect(() => {
    if (currentStep === 12) {
      setAnalysisProgress(3);
      setAnalysisTextIndex(0);
      const interval = setInterval(() => {
        setAnalysisProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            setTimeout(() => setCurrentStep(13), 600);
            return 100;
          }
          const increment = prev < 30 ? 2 : prev < 75 ? 1 : prev < 90 ? 2 : 1;
          const next = Math.min(100, prev + increment);
          const nextIdx = Math.min(
            Math.floor((next / 100) * analysisSteps.length),
            analysisSteps.length - 1
          );
          setAnalysisTextIndex(nextIdx);
          return next;
        });
      }, 70);
      return () => clearInterval(interval);
    }
  }, [currentStep]);

  // Sempre que mudar de etapa no quiz, rola imediatamente para o topo da tela
  useEffect(() => {
    mainScrollRef.current?.scrollTo({ y: 0, animated: false });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
  }, [currentStep]);

  // Timer per Step 13
  useEffect(() => {
    if (currentStep === 13) {
      const timer = setInterval(() => {
        setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [currentStep]);

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const countdownMins = Math.floor(secondsRemaining / 60).toString().padStart(2, '0');
  const countdownSecs = (secondsRemaining % 60).toString().padStart(2, '0');

  const handleNextStep = () => {
    setCurrentStep((prev) => prev + 1);
  };

  const handleBack = () => {
    if (currentStep > 0 && currentStep !== 12) {
      setCurrentStep(currentStep - 1);
    } else {
      navigate('Welcome');
    }
  };

  const handleFinishBiometrics = async () => {
    const heightNum = parseFloat(height) || 192;
    const calculatedStandingReach = estimateStandingReach(heightNum);

    let pos: VolleyballPosition = 'outside';
    if (selectedSport === 'opposite') pos = 'opposite';
    else if (selectedSport === 'middle') pos = 'middle';
    else if (selectedSport === 'setter') pos = 'setter';
    else if (selectedSport === 'libero') pos = 'libero';
    else if (selectedSport === 'beach') pos = 'beach';
    else pos = 'outside';

    let ageNum = 24;
    if (ageRange === 'under_25') ageNum = 20;
    else if (ageRange === '25-35') ageNum = 30;
    else if (ageRange === '35-45') ageNum = 40;
    else ageNum = 49;

    await updateProfile({
      position: pos,
      age: ageNum,
      heightCm: heightNum,
      weightKg: parseFloat(weight) || 84,
      standingReachCm: calculatedStandingReach,
      gender: gender,
      goals: ['higher_jump', 'jumper_knee'],
    });

    setCurrentStep(12); // Trigger AI Analysis Loader
  };

  const handleProceedFromGain = () => {
    setTargetGain(targetGainCm <= 8 ? 'gain_5_8' : targetGainCm <= 15 ? 'gain_8_12' : 'pain_free');
    handleNextStep();
  };

  const heightNum = parseFloat(height) || 192;
  const currentJumpEstimated = 54;
  const potentialGain = targetGainCm;
  const potentialJumpProjected = currentJumpEstimated + potentialGain;
  const standingReach = estimateStandingReach(heightNum);
  const totalAttackReach = standingReach + Math.round(potentialJumpProjected);
  const netHeight = isBasketball ? 305 : (gender === 'female' ? 224 : 243);
  const clearanceOverNet = totalAttackReach - netHeight;

  // ── CALCOLO DINAMICO DEL TEMPO PER STEP 5 IN BASE AL TARGET GAIN (MAX 4 MESI A 60 CM) ──
  const getTimelineData = (gainCm: number) => {
    let weeksCount = 7;
    let bucket = q.step5.timelines.w2;
    let daysToAdd = 49;

    if (gainCm <= 0) {
      weeksCount = 3;
      bucket = q.step5.timelines.w0;
      daysToAdd = 20;
    } else if (gainCm <= 9) {
      weeksCount = 4;
      bucket = q.step5.timelines.w1;
      daysToAdd = 28;
    } else if (gainCm <= 19) {
      weeksCount = 7;
      bucket = q.step5.timelines.w2;
      daysToAdd = 49;
    } else if (gainCm <= 29) {
      weeksCount = 10;
      bucket = q.step5.timelines.w3;
      daysToAdd = 68;
    } else if (gainCm <= 39) {
      weeksCount = 12;
      bucket = q.step5.timelines.w4;
      daysToAdd = 82;
    } else if (gainCm <= 49) {
      weeksCount = 14;
      bucket = q.step5.timelines.w5;
      daysToAdd = 96;
    } else {
      weeksCount = 16;
      bucket = q.step5.timelines.w6;
      daysToAdd = 118;
    }

    const targetDate = new Date(Date.now() + daysToAdd * 24 * 60 * 60 * 1000);
    const monthName = q.step5.months[targetDate.getMonth()] || '';
    const day = targetDate.getDate();
    const year = targetDate.getFullYear();
    const dateFormatted =
      language === 'ja'
        ? `${year}年${monthName}${day}日`
        : language === 'ko'
        ? `${year}년 ${monthName} ${day}일`
        : language === 'en'
        ? `${monthName} ${day}, ${year}`
        : language === 'pt' || language === 'es'
        ? `${day} de ${monthName} de ${year}`
        : language === 'de'
        ? `${day}. ${monthName} ${year}`
        : `${day} ${monthName} ${year}`;

    return {
      weeksCount,
      weeksRange: bucket.weeksRange,
      monthsHighlight: bucket.monthsHighlight,
      daysToAdd,
      dateFormatted,
    };
  };

  const timelineData = getTimelineData(targetGainCm);

  const proofAthlete = gender === 'female'
    ? {
        name: q.step5.femaleAthleteName,
        role: q.step5.femaleAthleteRole,
        beforeJump: 32,
        gain: targetGainCm > 0 ? targetGainCm : 15,
        afterJump: 32 + (targetGainCm > 0 ? targetGainCm : 15),
        image: require('../../assets/proof-jump-female.webp'),
      }
    : {
        name: q.step5.maleAthleteName,
        role: q.step5.maleAthleteRole,
        beforeJump: 31,
        gain: targetGainCm > 0 ? targetGainCm : 15,
        afterJump: 31 + (targetGainCm > 0 ? targetGainCm : 15),
        image: require('../../assets/proof-jump-male.webp'),
      };

  // Data obiettivo calcolata dinamicamente
  const projectedTargetDate = timelineData.dateFormatted;

  // 5 Telefoni Mockup Showcase (Cosa include il tuo piano - Stile VertiCam)
  const showcaseFeatures = React.useMemo(() => {
    const imgs = getShowcasePhoneImages(language);
    return [
      {
        image: imgs[0],
        title: q.step13.showcase[0].title,
        subtitle: q.step13.showcase[0].subtitle,
        isHighlight: false,
      },
      {
        image: imgs[1],
        title: q.step13.showcase[1].title,
        subtitle: q.step13.showcase[1].subtitle,
        isHighlight: true,
      },
      {
        image: imgs[2],
        title: q.step13.showcase[2].title,
        subtitle: q.step13.showcase[2].subtitle,
        isHighlight: false,
      },
      {
        image: imgs[3],
        title: q.step13.showcase[3].title,
        subtitle: q.step13.showcase[3].subtitle,
        isHighlight: false,
      },
      {
        image: imgs[4],
        title: q.step13.showcase[4].title,
        subtitle: q.step13.showcase[4].subtitle,
        isHighlight: false,
      },
    ];
  }, [language]);

  // Triplicar lista para efeito infinito contínuo e suave (looping) no mobile
  const loopedShowcaseFeatures = React.useMemo(() => {
    return [...showcaseFeatures, ...showcaseFeatures, ...showcaseFeatures];
  }, [showcaseFeatures]);

  const showcaseScrollRef = React.useRef<ScrollView>(null);
  const currentShowcaseIndexRef = React.useRef<number>(5);
  const [showcaseActiveIndex, setShowcaseActiveIndex] = useState<number>(0);
  const isShowcasePausedRef = React.useRef<boolean>(false);
  const pauseTimeoutRef = React.useRef<any>(null);

  // Função infalível de rolagem suave compatível com Web (DOM direto) e React Native
  const scrollToShowcaseIndex = (index: number, smooth: boolean = true) => {
    const targetX = index * 179;
    const ref = showcaseScrollRef.current as any;
    if (!ref) return;

    // 1. Acesso direto ao elemento DOM nativo (garante animação fluida no WebKit / Chrome / Safari)
    const domNode: HTMLElement | null =
      ref.getScrollableNode?.() || ref._node || (ref.tagName ? ref : null);

    if (domNode) {
      if (smooth && typeof domNode.scrollTo === 'function') {
        try {
          domNode.scrollTo({
            left: targetX,
            behavior: 'smooth',
          });
        } catch (e) {
          domNode.scrollLeft = targetX;
        }
      } else {
        domNode.scrollLeft = targetX;
      }
    }

    // 2. Chamada auxiliar na API do React Native
    try {
      ref.scrollTo?.({ x: targetX, y: 0, animated: smooth });
    } catch (e) {}
  };

  const goToPhone = (phoneIndex: number) => {
    isShowcasePausedRef.current = true;
    if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);

    const targetIndex = 5 + phoneIndex;
    currentShowcaseIndexRef.current = targetIndex;
    setShowcaseActiveIndex(phoneIndex);
    scrollToShowcaseIndex(targetIndex, true);

    pauseTimeoutRef.current = setTimeout(() => {
      isShowcasePausedRef.current = false;
    }, 4000);
  };

  // Auto-play contínuo em loop para os celulares no Step 13 (Apenas Mobile - Desktop permanece 100% estático)
  useEffect(() => {
    if (currentStep !== 13 || isDesktop) return;

    // Posiciona suavemente no conjunto central sem animação para permitir scroll infinito em ambas direções
    const initTimer = setTimeout(() => {
      scrollToShowcaseIndex(currentShowcaseIndexRef.current, false);
    }, 150);

    const interval = setInterval(() => {
      if (isShowcasePausedRef.current) return;

      const nextIndex = currentShowcaseIndexRef.current + 1;
      currentShowcaseIndexRef.current = nextIndex;
      setShowcaseActiveIndex(nextIndex % showcaseFeatures.length);

      scrollToShowcaseIndex(nextIndex, true);

      // Se passou do segundo conjunto (>= 10), reseta silenciosamente para o conjunto do meio
      if (nextIndex >= 10) {
        setTimeout(() => {
          currentShowcaseIndexRef.current = 5;
          scrollToShowcaseIndex(5, false);
        }, 550);
      }
    }, 2800);

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
    };
  }, [currentStep, isDesktop]);

  const handleShowcaseScrollBeginDrag = () => {
    isShowcasePausedRef.current = true;
    if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
  };

  const handleShowcaseScrollEndDrag = () => {
    if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
    pauseTimeoutRef.current = setTimeout(() => {
      isShowcasePausedRef.current = false;
    }, 3500);
  };

  const handleShowcaseScroll = (e: any) => {
    const offsetX = e.nativeEvent?.contentOffset?.x;
    if (typeof offsetX === 'number' && offsetX >= 0) {
      const idx = Math.round(offsetX / 179);
      const activeIdx = ((idx % 5) + 5) % 5;
      if (activeIdx !== showcaseActiveIndex) {
        setShowcaseActiveIndex(activeIdx);
      }
    }
  };

  const handleShowcaseMomentumScrollEnd = (e: any) => {
    const offsetX = e.nativeEvent?.contentOffset?.x;
    if (typeof offsetX !== 'number') return;
    const index = Math.round(offsetX / 179);
    currentShowcaseIndexRef.current = index;
    setShowcaseActiveIndex(((index % 5) + 5) % 5);

    if (index >= 10) {
      currentShowcaseIndexRef.current = 5 + (index % 5);
      scrollToShowcaseIndex(currentShowcaseIndexRef.current, false);
    } else if (index < 5) {
      currentShowcaseIndexRef.current = 5 + (index % 5);
      scrollToShowcaseIndex(currentShowcaseIndexRef.current, false);
    }
  };

  const getPlanNumericValue = (plan: '1_month' | '3_months' | '6_months') => {
    const unit = pricing.plans[plan]?.unitAmount ?? 3799;
    const isZeroDecimal = pricing.currency === 'jpy' || pricing.currency === 'krw';
    return isZeroDecimal ? unit : Math.round(unit) / 100;
  };

  // Dispara ViewContent ao iniciar o quiz (Step 1) e ao entrar na página de oferta (Step 13)
  const trackedQuizStartRef = useRef(false);
  const trackedOfferViewRef = useRef(false);

  // Pré-carregamento inteligente em background: baixa as fotos dos próximos steps enquanto o usuário lê o atual (0ms na troca!)
  const prefetchedUrisRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const prefetchAssets = (modules: any[]) => {
      modules.forEach((mod) => {
        try {
          const resolved = typeof mod === 'string' ? mod : Image.resolveAssetSource?.(mod)?.uri || mod?.uri || mod?.default;
          if (typeof resolved === 'string' && resolved && !prefetchedUrisRef.current.has(resolved)) {
            prefetchedUrisRef.current.add(resolved);
            const img = new (window as any).Image();
            img.decoding = 'async';
            img.src = resolved;
          }
        } catch {}
      });
    };

    const delayMs = currentStep === 0 ? 350 : 50;
    const timer = setTimeout(() => {
      if (currentStep === 0) {
        prefetchAssets([
          require('../../assets/proof-jump-female.webp'),
          require('../../assets/proof-jump-male.webp'),
          require('../../assets/age-18-29.webp'),
          require('../../assets/age-30-39.webp'),
          require('../../assets/male-18-29.webp'),
          require('../../assets/male-30-39.webp'),
        ]);
      } else if (currentStep === 1 || currentStep === 2) {
        prefetchAssets(
          isBasketball
            ? [
                require('../../assets/bball-pos-pg.webp'),
                require('../../assets/bball-pos-sg.webp'),
                require('../../assets/bball-pos-sf.webp'),
                require('../../assets/bball-pos-pf.webp'),
                require('../../assets/bball-pos-c.webp'),
                require('../../assets/bball-pos-3x3.webp'),
              ]
            : [
                require('../../assets/pos-schiacciatore.webp'),
                require('../../assets/pos-opposto.webp'),
                require('../../assets/pos-centrale.webp'),
                require('../../assets/pos-palleggiatore.webp'),
                require('../../assets/pos-libero.webp'),
                require('../../assets/pos-beach.webp'),
              ]
        );
      } else if (currentStep >= 3 && currentStep < 13) {
        prefetchAssets([
          require('../../assets/phone-jump-camera.webp'),
          require('../../assets/athlete-jump-transparent.webp'),
          ...getShowcasePhoneImages(language),
        ]);
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [currentStep, isBasketball, language]);
  useEffect(() => {
    const sportTag = isBasketball ? 'basketball' : 'volleyball';
    if (currentStep === 1 && !trackedQuizStartRef.current) {
      trackedQuizStartRef.current = true;
      trackQuizStart(sportTag);
    }
    if (currentStep === 13 && !trackedOfferViewRef.current) {
      trackedOfferViewRef.current = true;
      trackOfferView({
        sport: sportTag,
        currency: pricing.currency,
        value: getPlanNumericValue(selectedPlan),
      });
    }
  }, [currentStep]);

  const handleCheckout = () => {
    trackInitiateCheckout({
      planId: selectedPlan,
      value: getPlanNumericValue(selectedPlan),
      currency: pricing.currency,
      sport: isBasketball ? 'basketball' : 'volleyball',
      email: userProfile?.email || undefined,
    });
    setIsCheckoutModalVisible(true);
  };

  const handleSelectPlanAndCheckout = (plan: '1_month' | '3_months' | '6_months') => {
    setSelectedPlan(plan);
    trackInitiateCheckout({
      planId: plan,
      value: getPlanNumericValue(plan),
      currency: pricing.currency,
      sport: isBasketball ? 'basketball' : 'volleyball',
      email: userProfile?.email || undefined,
    });
    setIsCheckoutModalVisible(true);
  };

  const femaleAgeCards: BetterMeCardOption[] = [
    {
      id: 'under_25',
      pillTitle: `${q.step2.agePrefix} <25`,
      imageSource: require('../../assets/age-18-29.webp'),
    },
    {
      id: '25-35',
      pillTitle: `${q.step2.agePrefix} 25–35`,
      imageSource: require('../../assets/age-30-39.webp'),
    },
    {
      id: '35-45',
      pillTitle: `${q.step2.agePrefix} 35–45`,
      imageSource: require('../../assets/age-40-49.webp'),
    },
    {
      id: '45+',
      pillTitle: `${q.step2.agePrefix} 45+`,
      imageSource: require('../../assets/age-50plus.webp'),
    },
  ];

  const maleAgeCards: BetterMeCardOption[] = [
    {
      id: 'under_25',
      pillTitle: `${q.step2.agePrefix} <25`,
      imageSource: require('../../assets/male-18-29.webp'),
    },
    {
      id: '25-35',
      pillTitle: `${q.step2.agePrefix} 25–35`,
      imageSource: require('../../assets/male-30-39.webp'),
    },
    {
      id: '35-45',
      pillTitle: `${q.step2.agePrefix} 35–45`,
      imageSource: require('../../assets/male-40-49.webp'),
    },
    {
      id: '45+',
      pillTitle: `${q.step2.agePrefix} 45+`,
      imageSource: require('../../assets/male-50plus.webp'),
    },
  ];

  // ── RENDERER DE CARDS PADRONIZADO VERTICAM (2 COLUNAS UNIFORMES NO MOBILE) ──
  const renderBetterMeCards = (
    options: BetterMeCardOption[],
    selectedId: string,
    onSelect: (id: string) => void
  ) => {
    const isSix = options.length >= 6;
    const isFive = options.length === 5;

    return (
      <View
        style={[
          styles.cardsGrid,
          isDesktop
            ? (isSix ? styles.cardsGrid6Desktop : isFive ? styles.cardsGrid5Desktop : styles.cardsGridDesktop)
            : styles.cardsGridMobile,
        ]}
      >
        {options.map((opt) => {
          const isSelected = selectedId === opt.id;
          const isLongMobileLabel = !isDesktop && opt.pillTitle.length >= 11;

          return (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.88}
              style={[
                styles.betterMeCard,
                isDesktop ? styles.betterMeCardDesktop : styles.betterMeCardMobile,
                isSelected && styles.betterMeCardSelected,
              ]}
              onPress={() => onSelect(opt.id)}
            >
              {/* Imagem 1:1 padronizada (600x600 sem corte) */}
              <View
                style={[
                  styles.cardImageContainer,
                  !isDesktop && styles.cardImageContainerMobile,
                ]}
              >
                <Image
                  source={opt.imageSource || { uri: opt.imageUri }}
                  style={styles.cardImage}
                  resizeMode="cover"
                  fadeDuration={0}
                />
              </View>

              {/* Barra inferior técnica padronizada */}
              <View
                style={[
                  styles.cardBottomPill,
                  !isDesktop && styles.cardBottomPillMobile,
                  isSelected && styles.cardBottomPillSelected,
                ]}
              >
                <Text
                  style={[
                    styles.cardPillText,
                    !isDesktop && styles.cardPillTextMobile,
                    isLongMobileLabel && styles.cardPillTextMobileCompact,
                  ]}
                  numberOfLines={1}
                >
                  {opt.pillTitle}
                </Text>
                <View
                  style={[
                    styles.cardArrowCircle,
                    !isDesktop && styles.cardArrowCircleMobile,
                  ]}
                >
                  <ChevronRight
                    size={isDesktop ? 14 : 12}
                    color="#FFFFFF"
                    strokeWidth={3}
                  />
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  return (
    <View style={styles.screenWrapper}>
      {/* ── TOP HEADER & BARRA DE PROGRESSO (ESTILO BETTERME) ── */}
      <View style={styles.headerContainer}>
        <View
          style={[
            styles.headerBar,
            !isDesktop && styles.headerBarMobile,
            currentStep === 12 && { justifyContent: 'center' },
            currentStep === 13 && styles.headerBarOffer,
            currentStep === 13 && !isDesktop && styles.headerBarOfferMobile,
          ]}
        >
          <View
            style={[
              styles.headerLeft,
              !isDesktop && styles.headerLeftMobile,
              currentStep === 12 && { justifyContent: 'center', gap: 0 },
            ]}
          >
            {currentStep > 0 && currentStep !== 12 && currentStep !== 13 && (
              <TouchableOpacity
                onPress={handleBack}
                style={[styles.headerBackBtn, !isDesktop && styles.headerBackBtnMobile]}
                activeOpacity={0.7}
              >
                <ArrowLeft size={isDesktop ? 18 : 16} color="#FFFFFF" />
              </TouchableOpacity>
            )}
            <VertiCamLogo
              variant="wordmark"
              size={currentStep === 0 || currentStep === 12 ? 'medium' : isDesktop ? 'medium' : 'small'}
            />
          </View>

          {/* Nome da categoria no centro apenas no Desktop (no Mobile fica abaixo da barra de progresso para evitar sobreposição) */}
          {isDesktop && currentStep > 0 && currentStep < 12 && (
            <Text style={styles.headerCategoryText} numberOfLines={1}>
              {currentStep <= 3
                ? q.header.categories.profile
                : currentStep <= 6
                ? q.header.categories.goal
                : currentStep <= 8
                ? q.header.categories.method
                : q.header.categories.biometrics}
            </Text>
          )}

          {/* Timer di Urgenza Header (Step 13 - Offerta BetterMe) */}
          {currentStep === 13 && (
            <View style={[styles.headerOfferTimerBox, !isDesktop && styles.headerOfferTimerBoxMobile]}>
              {isDesktop ? (
                <Text style={styles.headerOfferTimerLabel}>{q.header.offerTimerLabel}</Text>
              ) : (
                <Flame size={18} color="#FF9100" />
              )}
              <View style={[styles.betterMeTimerWidget, !isDesktop && styles.betterMeTimerWidgetMobile]}>
                <View style={[styles.timerDigitUnitCol, !isDesktop && styles.timerDigitUnitColMobile]}>
                  <Text style={[styles.betterMeTimerDigits, !isDesktop && styles.betterMeTimerDigitsMobile]}>
                    {countdownMins}
                  </Text>
                  <Text style={[styles.betterMeTimerUnitText, !isDesktop && styles.betterMeTimerUnitTextMobile]}>
                    {q.header.minutes}
                  </Text>
                </View>

                <Text style={[styles.betterMeTimerColon, !isDesktop && styles.betterMeTimerColonMobile]}>:</Text>

                <View style={[styles.timerDigitUnitCol, !isDesktop && styles.timerDigitUnitColMobile]}>
                  <Text style={[styles.betterMeTimerDigits, !isDesktop && styles.betterMeTimerDigitsMobile]}>
                    {countdownSecs}
                  </Text>
                  <Text style={[styles.betterMeTimerUnitText, !isDesktop && styles.betterMeTimerUnitTextMobile]}>
                    {q.header.seconds}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {currentStep !== 12 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: isDesktop ? 10 : 8 }}>
              {currentStep === 13 && (
                <TouchableOpacity
                  style={[styles.headerOfferCtaBtn, !isDesktop && styles.headerOfferCtaBtnMobile]}
                  activeOpacity={0.85}
                  onPress={handleCheckout}
                >
                  <Text style={[styles.headerOfferCtaText, !isDesktop && styles.headerOfferCtaTextMobile]}>
                    {isDesktop ? q.header.offerCtaDesktop : q.header.offerCtaMobile}
                  </Text>
                </TouchableOpacity>
              )}

              {(isDesktop || currentStep !== 13) && (
                <TouchableOpacity
                  style={[styles.headerLoginBtn, !isDesktop && styles.headerLoginBtnMobile]}
                  activeOpacity={0.75}
                  onPress={() => setIsLoginModalVisible(true)}
                >
                  <Text style={[styles.headerLoginText, !isDesktop && styles.headerLoginTextMobile]}>
                    {q.header.login}
                  </Text>
                </TouchableOpacity>
              )}

              {currentStep !== 13 && (
                <TouchableOpacity
                  style={[styles.headerLangBtn, !isDesktop && styles.headerLangBtnMobile]}
                  activeOpacity={0.75}
                  onPress={() => setIsLangModalVisible(true)}
                  accessibilityLabel={q.header.selectLanguageTitle}
                >
                  <Globe size={isDesktop ? 14 : 13} color="#FFFFFF" />
                  <Text style={styles.headerLangBtnText}>{activeLangOption.badge}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* ── BARRA DE PROGRESSO SEGMENTADA EM 4 ETAPAS (ESTILO BETTERME) ── */}
        {currentStep > 0 && currentStep < 12 && (
          <>
            <View
              style={[
                styles.segmentedProgressBarContainer,
                !isDesktop && styles.segmentedProgressBarContainerMobile,
              ]}
            >
              {/* Segmento 1: Profilo & Ruolo (Steps 1-3) */}
              <View style={styles.segmentTrack}>
                <View
                  style={[
                    styles.segmentFill,
                    {
                      width:
                        currentStep >= 3
                          ? '100%'
                          : currentStep === 2
                          ? '66%'
                          : currentStep === 1
                          ? '33%'
                          : '0%',
                    },
                  ]}
                />
              </View>

              {/* Segmento 2: Obiettivo di Salto (Steps 4-6) */}
              <View style={styles.segmentTrack}>
                <View
                  style={[
                    styles.segmentFill,
                    {
                      width:
                        currentStep >= 6
                          ? '100%'
                          : currentStep === 5
                          ? '66%'
                          : currentStep === 4
                          ? '33%'
                          : '0%',
                    },
                  ]}
                />
              </View>

              {/* Segmento 3: Metodo & IA (Steps 7-8) */}
              <View style={styles.segmentTrack}>
                <View
                  style={[
                    styles.segmentFill,
                    {
                      width:
                        currentStep >= 8
                          ? '100%'
                          : currentStep === 7
                          ? '50%'
                          : '0%',
                    },
                  ]}
                />
              </View>

              {/* Segmento 4: Parametri Biometrici (Steps 9-11) */}
              <View style={styles.segmentTrack}>
                <View
                  style={[
                    styles.segmentFill,
                    {
                      width:
                        currentStep >= 11
                          ? '100%'
                          : currentStep === 10
                          ? '66%'
                          : currentStep === 9
                          ? '33%'
                          : '0%',
                    },
                  ]}
                />
              </View>
            </View>

            {!isDesktop && (
              <View style={styles.mobileCategoryBar}>
                <Text style={styles.mobileCategoryText} numberOfLines={1}>
                  {currentStep <= 3
                    ? q.header.categories.profile
                    : currentStep <= 6
                    ? q.header.categories.goal
                    : currentStep <= 8
                    ? q.header.categories.method
                    : q.header.categories.biometrics}
                </Text>
                <Text style={styles.mobileStepCounterText}>
                  {currentStep} / 11
                </Text>
              </View>
            )}
          </>
        )}
      </View>

      <ScrollView
        ref={mainScrollRef}
        contentContainerStyle={[
          styles.scrollContainer,
          !isDesktop && styles.scrollContainerMobile,
          [4, 5, 6, 7, 8, 10, 11].includes(currentStep) && { paddingBottom: 120 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ══════════════════════════════════════════════════════
            STEP 0: HEADLINE + BADGE IA + PROVA SOCIAL + BOTÃO INIZIA
           ══════════════════════════════════════════════════════ */}
        {currentStep === 0 && (
          <View style={styles.stepContainer}>
            <View style={styles.aiBadge}>
              <Zap size={13} color={Colors.primary} fill={Colors.primary} />
              <Text style={styles.aiBadgeText}>{q.step0.aiBadge}</Text>
            </View>

            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step0.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
              {q.step0.subtitle}
            </Text>

            <View style={[styles.proofImageCard, !isDesktop && styles.proofImageCardMobile]}>
              <Image
                source={
                  isBasketball
                    ? require('../../assets/bball-proof-jump.webp')
                    : require('../../assets/proof-jump.webp')
                }
                style={styles.proofImage}
                resizeMode="cover"
                fadeDuration={0}
                // @ts-ignore Web performance props
                loading="eager"
                fetchPriority="high"
                decoding="async"
              />
              {/* Badges dinâmicos Antes / Depois nos 11 idiomas (cobre os rótulos fixos da imagem) */}
              <View style={styles.proofBadgesOverlay} pointerEvents="none">
                <View style={styles.proofBadgeHalf}>
                  <View style={[styles.proofBadgePill, styles.proofBadgeBefore]}>
                    <Text style={styles.proofBadgeText} numberOfLines={1}>
                      {q.step5.beforeBadge.replace(/[:：]\s*$/, '')}
                    </Text>
                  </View>
                </View>
                <View style={styles.proofBadgeHalf}>
                  <View style={[styles.proofBadgePill, styles.proofBadgeAfter]}>
                    <Text style={styles.proofBadgeText} numberOfLines={1}>
                      {q.step5.afterBadge.replace(/[:：]\s*$/, '')}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={styles.startPillButton}
              activeOpacity={0.88}
              onPress={() => setCurrentStep(1)}
            >
              <Text style={styles.startPillButtonText}>{q.step0.cta}</Text>
              <View style={styles.startArrowCircle}>
                <ChevronRight size={16} color="#FFFFFF" strokeWidth={3} />
              </View>
            </TouchableOpacity>

            <Text style={styles.startFootnote}>
              {q.step0.footnote}
            </Text>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 1: GENERE (DONNA O UOMO)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 1 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step1.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>{q.step1.subtitle}</Text>

            {renderBetterMeCards(
              [
                {
                  id: 'female',
                  pillTitle: q.step1.female,
                  imageSource: require('../../assets/age-18-29.webp'),
                },
                {
                  id: 'male',
                  pillTitle: q.step1.male,
                  imageSource: require('../../assets/male-18-29.webp'),
                },
              ],
              gender,
              (id) => {
                setGender(id as 'female' | 'male');
                setTimeout(() => handleNextStep(), 200);
              }
            )}
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 2: FAIXA ETÁRIA (DIRECIONADA POR GÊNERO)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 2 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step2.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>{q.step2.subtitle}</Text>

            {renderBetterMeCards(
              gender === 'male' ? maleAgeCards : femaleAgeCards,
              ageRange,
              (id) => {
                setAgeRange(id);
                setTimeout(() => handleNextStep(), 200);
              }
            )}
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 3: IL TUO RUOLO (PALLAVOLO / BEACH VOLLEY)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 3 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step3.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>{q.step3.subtitle}</Text>

            {renderBetterMeCards(
              isBasketball
                ? [
                    {
                      id: 'setter',
                      pillTitle: q.step3.positions.setter,
                      imageSource: require('../../assets/bball-pos-pg.webp'),
                    },
                    {
                      id: 'libero',
                      pillTitle: q.step3.positions.libero,
                      imageSource: require('../../assets/bball-pos-sg.webp'),
                    },
                    {
                      id: 'outside',
                      pillTitle: q.step3.positions.outside,
                      imageSource: require('../../assets/bball-pos-sf.webp'),
                    },
                    {
                      id: 'opposite',
                      pillTitle: q.step3.positions.opposite,
                      imageSource: require('../../assets/bball-pos-pf.webp'),
                    },
                    {
                      id: 'middle',
                      pillTitle: q.step3.positions.middle,
                      imageSource: require('../../assets/bball-pos-c.webp'),
                    },
                    {
                      id: 'beach',
                      pillTitle: q.step3.positions.beach,
                      imageSource: require('../../assets/bball-pos-3x3.webp'),
                    },
                  ]
                : [
                    {
                      id: 'middle',
                      pillTitle: q.step3.positions.middle,
                      imageSource: require('../../assets/pos-centrale.webp'),
                    },
                    {
                      id: 'opposite',
                      pillTitle: q.step3.positions.opposite,
                      imageSource: require('../../assets/pos-opposto.webp'),
                    },
                    {
                      id: 'outside',
                      pillTitle: q.step3.positions.outside,
                      imageSource: require('../../assets/pos-schiacciatore.webp'),
                    },
                    {
                      id: 'setter',
                      pillTitle: q.step3.positions.setter,
                      imageSource: require('../../assets/pos-palleggiatore.webp'),
                    },
                    {
                      id: 'libero',
                      pillTitle: q.step3.positions.libero,
                      imageSource: require('../../assets/pos-libero.webp'),
                    },
                    {
                      id: 'beach',
                      pillTitle: q.step3.positions.beach,
                      imageSource: require('../../assets/pos-beach.webp'),
                    },
                  ],
              selectedSport,
              (id) => {
                setSelectedSport(id);
                setTimeout(() => handleNextStep(), 200);
              }
            )}
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 4: OBIETTIVO DI ELEVAZIONE (REGUA 0-60 CM + ATLETA VIVO)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 4 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>
              {q.step4.title}
            </Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
              {q.step4.subtitle}
            </Text>

            <View style={[styles.rulerScreenLayout, isDesktop && styles.rulerScreenLayoutDesktop]}>
              {/* ── PAINEL DA REGUA E CONTROLE (ESQUERDA NO DESKTOP) ── */}
              <View style={[styles.rulerControlsCard, isDesktop && styles.rulerControlsCardDesktop]}>
                <Text style={styles.rulerCardSubtitle}>{q.step4.cardLabel}</Text>

                {/* Hero Number com botões de ajuste fino (-) e (+) */}
                <View style={styles.rulerHeroNumberRow}>
                  <TouchableOpacity
                    style={styles.rulerStepBtn}
                    activeOpacity={0.7}
                    onPress={() => {
                      const next = Math.max(RULER_MIN_CM, targetGainCm - 1);
                      setTargetGainCm(next);
                      targetGainCmRef.current = next;
                      rulerScrollRef.current?.scrollTo({ x: next * RULER_TICK_WIDTH, animated: true });
                    }}
                  >
                    <Minus size={16} color="#FFFFFF" strokeWidth={2.5} />
                  </TouchableOpacity>

                  <View style={styles.rulerHeroValueBox}>
                    <Text style={styles.rulerHeroPlus}>+</Text>
                    <Text style={styles.rulerHeroDigits}>{targetGainCm}</Text>
                    <Text style={styles.rulerHeroUnit}>cm</Text>
                  </View>

                  <TouchableOpacity
                    style={styles.rulerStepBtn}
                    activeOpacity={0.7}
                    onPress={() => {
                      const next = Math.min(RULER_MAX_CM, targetGainCm + 1);
                      setTargetGainCm(next);
                      targetGainCmRef.current = next;
                      rulerScrollRef.current?.scrollTo({ x: next * RULER_TICK_WIDTH, animated: true });
                    }}
                  >
                    <Plus size={16} color="#FFFFFF" strokeWidth={2.5} />
                  </TouchableOpacity>
                </View>

                {/* Dica de Nível do Salto */}
                <View style={styles.rulerLevelBadge}>
                  <Flame size={12} color={Colors.primary} />
                  <Text style={styles.rulerLevelText}>
                    {targetGainCm === 0
                      ? q.step4.levels.base
                      : targetGainCm <= 8
                      ? q.step4.levels.fast
                      : targetGainCm <= 15
                      ? q.step4.levels.ballistic
                      : targetGainCm <= 25
                      ? q.step4.levels.competitive
                      : q.step4.levels.world}
                  </Text>
                </View>

                {/* Régua Interativa Arrastável (0 a 60 cm) */}
                {(() => {
                  const spacerWidth = Math.max(0, Math.round(rulerContainerWidth / 2 - RULER_TICK_WIDTH / 2));
                  return (
                    <View
                      ref={rulerContainerRef}
                      style={[styles.rulerBoxContainer, isDesktop && styles.rulerBoxContainerDesktop]}
                      onLayout={(e) => {
                        const w = e.nativeEvent.layout.width;
                        if (w > 0 && Math.abs(w - rulerContainerWidth) > 2) {
                          setRulerContainerWidth(w);
                        }
                      }}
                      {...(isDesktop
                        ? {
                            onMouseDown: (e: any) => {
                              if (e.button === 0 && !isMouseDownRef.current) {
                                startDrag(e.clientX || e.nativeEvent?.clientX);
                                e.preventDefault?.();
                              }
                            },
                          }
                        : {})}
                    >
                      <View style={styles.rulerPointerMarker} pointerEvents="none" />
                      <ScrollView
                        ref={rulerScrollRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        scrollEventThrottle={16}
                        snapToInterval={RULER_TICK_WIDTH}
                        decelerationRate="fast"
                        contentContainerStyle={styles.rulerScrollContent}
                        onScroll={(e) => {
                          const offsetX = e.nativeEvent.contentOffset.x;
                          const cm = Math.round(offsetX / RULER_TICK_WIDTH);
                          const clampedCm = Math.max(RULER_MIN_CM, Math.min(RULER_MAX_CM, cm));
                          if (clampedCm !== targetGainCmRef.current) {
                            targetGainCmRef.current = clampedCm;
                            setTargetGainCm(clampedCm);
                          }
                        }}
                        onMomentumScrollEnd={(e) => {
                          const offsetX = e.nativeEvent.contentOffset.x;
                          const cm = Math.round(offsetX / RULER_TICK_WIDTH);
                          const clampedCm = Math.max(RULER_MIN_CM, Math.min(RULER_MAX_CM, cm));
                          targetGainCmRef.current = clampedCm;
                          setTargetGainCm(clampedCm);
                          rulerScrollRef.current?.scrollTo({ x: clampedCm * RULER_TICK_WIDTH, animated: true });
                        }}
                      >
                        <View style={{ width: spacerWidth }} />
                        {Array.from({ length: 61 }, (_, i) => i).map((cm) => {
                          const isMajor = cm % 5 === 0;
                          const isSelected = cm === targetGainCm;
                          return (
                            <TouchableOpacity
                              key={cm}
                              activeOpacity={0.7}
                              onPress={() => {
                                setTargetGainCm(cm);
                                targetGainCmRef.current = cm;
                                rulerScrollRef.current?.scrollTo({ x: cm * RULER_TICK_WIDTH, animated: true });
                              }}
                              style={styles.rulerTickCol}
                            >
                              <View
                                style={[
                                  styles.rulerTickLine,
                                  isMajor ? styles.rulerTickMajor : styles.rulerTickMinor,
                                  isSelected && styles.rulerTickActive,
                                ]}
                              />
                              {isMajor && (
                                <Text style={[styles.rulerTickText, isSelected && styles.rulerTickTextActive]}>
                                  {cm}
                                </Text>
                              )}
                            </TouchableOpacity>
                          );
                        })}
                        <View style={{ width: spacerWidth }} />
                      </ScrollView>
                    </View>
                  );
                })()}
              </View>

              {/* ── PALCO DO ATLETA DE VÔLEI COM CHÃO & SALTO DINÂMICO (DIREITA NO DESKTOP) ── */}
              {(() => {
                const groundHeight = isDesktop ? 40 : 32;
                const maxTravel = isDesktop ? 110 : 52;
                const elevationOffset = Math.round((Math.min(targetGainCm, 60) / 60) * maxTravel);

                return (
                  <View style={[styles.athleteStageCard, isDesktop && styles.athleteStageCardDesktop]}>
                    {/* Linhas de fundo do ginásio / rede */}
                    <View style={styles.stageCourtBackground}>
                      <View style={styles.stageVolleyNetLine} />
                      <View style={styles.stageVolleyAntenna} />
                    </View>

                    {/* Atleta de Vôlei Dinâmico (Mãos na cintura, pernas estendidas - 100% visível) */}
                    <View
                      style={[
                        styles.athleteFigureWrapper,
                        !isDesktop && styles.athleteFigureWrapperMobile,
                        {
                          bottom: groundHeight + elevationOffset,
                        },
                      ]}
                    >
                      <Image
                        source={require('../../assets/athlete-jump-transparent.webp')}
                        style={styles.athleteFigureImage}
                        resizeMode="contain"
                      />
                    </View>

                    {/* Linha Neon no Nível dos Pés do Atleta */}
                    <View
                      style={[
                        styles.feetElevationMarker,
                        {
                          bottom: groundHeight + elevationOffset,
                        },
                      ]}
                    >
                      <View style={styles.feetElevationLine} />
                      <View style={styles.feetElevationBadge}>
                        <Text style={styles.feetElevationBadgeText}>
                          {targetGainCm > 0 ? `+${targetGainCm} cm` : '0 cm'}
                        </Text>
                      </View>
                    </View>

                    {/* Seta Vertical de Medição (Do Chão aos Pés) */}
                    <View
                      style={[
                        styles.measurementArrowTrack,
                        !isDesktop && styles.measurementArrowTrackMobile,
                        {
                          bottom: groundHeight,
                          height: elevationOffset,
                          opacity: targetGainCm > 0 ? 1 : 0,
                        },
                      ]}
                    >
                      <View style={styles.arrowTopHead} />
                      <View style={styles.arrowShaft} />
                      <View style={styles.arrowBottomHead} />
                    </View>

                    {/* O Chão (Linha Vermelha de Base + Piso de Quadra de Vôlei) */}
                    <View style={[styles.groundBaseContainer, !isDesktop && styles.groundBaseContainerMobile]}>
                      <View style={styles.groundRedLine} />
                      <View style={[styles.groundFloorBar, !isDesktop && styles.groundFloorBarMobile]}>
                        <Text style={[styles.groundFloorText, !isDesktop && styles.groundFloorTextMobile]}>
                          {q.step4.groundLevel}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })()}
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 5 (4/1): TEMPO STIMATO & CASO STUDIO (LAYOUT CLEAN)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 5 && (
          <View style={styles.stepContainer}>
            <View style={[styles.projectionScreenLayout, isDesktop && styles.projectionScreenLayoutDesktop]}>
              {/* ── COLONNA SINISTRA: OBIETTIVO E TEMPO STIMATO IN PRIMO PIANO ── */}
              <View style={[styles.projectionTextCol, isDesktop && styles.projectionTextColDesktop]}>
                <Text style={styles.cleanHeaderGoalLabel}>{q.step5.goalLabel}</Text>

                <Text style={[styles.cleanHeroTitle, isDesktop && styles.cleanHeroTitleDesktop]}>
                  {q.step5.reachTitlePrefix}{' '}
                  <Text style={{ color: Colors.primary }}>
                    +{targetGainCm > 0 ? targetGainCm : 12} cm
                  </Text>
                </Text>

                {/* Bloco de Destaque Máximo: O TEMPO */}
                <View style={styles.heroTimeCard}>
                  <Text style={styles.heroTimeCardLabel}>{q.step5.estimatedTimeLabel}</Text>

                  <View style={styles.heroTimeDigitsRow}>
                    <Clock size={20} color={Colors.primary} style={{ alignSelf: 'center' }} />
                    <Text style={styles.heroTimeDigitsText}>{timelineData.monthsHighlight}</Text>
                    <Text style={styles.heroTimeWeeksSub}>({timelineData.weeksRange})</Text>
                  </View>

                  <View style={styles.heroTimeDivider} />

                  <View style={styles.heroTimeDateRow}>
                    <Calendar size={15} color="#FF9100" />
                    <Text style={styles.heroTimeDateText}>
                      {q.step5.expectedDatePrefix}{' '}
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                        {timelineData.dateFormatted}
                      </Text>
                    </Text>
                  </View>
                </View>

                <Text style={styles.cleanFooterInsight}>
                  {q.step5.footerInsight}
                </Text>
              </View>

              {/* ── COLONNA DESTRA: PROVA SOCIALE CLEAN (FOTO E DADOS DE EVOLUÇÃO) ── */}
              <View style={[styles.proofCardWrapper, isDesktop && styles.proofCardWrapperDesktop]}>
                {/* Header Atleta com Resultado */}
                <View style={styles.cleanProofHeader}>
                  <View style={styles.proofAthleteInfo}>
                    <View style={styles.proofAvatarCircle}>
                      <Award size={16} color={Colors.primary} />
                    </View>
                    <View>
                      <Text style={styles.proofAthleteName}>{proofAthlete.name}</Text>
                      <Text style={styles.proofAthleteRole}>{proofAthlete.role}</Text>
                    </View>
                  </View>

                  <View style={styles.proofResultBadge}>
                    <Text style={styles.proofResultBadgeText}>
                      +{proofAthlete.gain} CM
                    </Text>
                    <Text style={styles.proofResultBadgeSub}>
                      {fmt(q.step5.inWeeks, { weeks: timelineData.weeksCount })}
                    </Text>
                  </View>
                </View>

                {/* Immagine Prima e Dopo con Badges di Evoluzione */}
                <View style={styles.cleanProofImageWrapper}>
                  <Image
                    source={proofAthlete.image}
                    style={styles.proofCardImage}
                    resizeMode="cover"
                  />
                  <View style={styles.proofOverlayBadgeLeft}>
                    <Text style={styles.proofOverlayText}>{q.step5.beforeBadge} {proofAthlete.beforeJump} cm</Text>
                  </View>
                  <View style={styles.proofOverlayBadgeRight}>
                    <Text style={styles.proofOverlayTextGreen}>
                      {q.step5.afterBadge} {proofAthlete.afterJump} cm (+{proofAthlete.gain}cm)
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 6 (5): BENEFICI PERSONAS (COSA CAMBIEREBBE)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 6 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step6.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
              {q.step6.subtitle}
            </Text>

            <View style={styles.optionsListWrap}>
              {[
                {
                  id: 'power_spike',
                  title: q.step6.options.power_spike,
                  icon: (sel: boolean) => <Zap size={20} color={sel ? Colors.primary : '#A1A1AA'} strokeWidth={2} />,
                },
                {
                  id: 'dominant_block',
                  title: q.step6.options.dominant_block,
                  icon: (sel: boolean) => <Flame size={20} color={sel ? Colors.primary : '#A1A1AA'} strokeWidth={2} />,
                },
                {
                  id: 'competitive_team',
                  title: q.step6.options.competitive_team,
                  icon: (sel: boolean) => <Award size={20} color={sel ? Colors.primary : '#A1A1AA'} strokeWidth={2} />,
                },
                {
                  id: 'team_standout',
                  title: q.step6.options.team_standout,
                  icon: (sel: boolean) => <TrendingUp size={20} color={sel ? Colors.primary : '#A1A1AA'} strokeWidth={2} />,
                },
              ].map((opt) => {
                const isSelected = selectedImpacts.includes(opt.id);
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.personaChoiceCard,
                      isSelected && styles.personaChoiceCardSelected,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => toggleImpact(opt.id)}
                  >
                    <View
                      style={[
                        styles.personaIconContainer,
                        isSelected && styles.personaIconContainerSelected,
                      ]}
                    >
                      {opt.icon(isSelected)}
                    </View>
                    <Text
                      style={[
                        styles.personaCardTitle,
                        isSelected && styles.personaCardTitleSelected,
                      ]}
                    >
                      {opt.title}
                    </Text>
                    <View
                      style={[
                        styles.personaCheckbox,
                        isSelected && styles.personaCheckboxActive,
                      ]}
                    >
                      {isSelected && (
                        <Check size={14} color="#FFFFFF" strokeWidth={3} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 7: CONSAPEVOLEZZA SOLUZIONE (TECNOLOGIA & SCIENZA)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 7 && (
          <View style={styles.solutionScreenContainer}>
            {/* ── 1. PARTE SUPERIORE: SMARTPHONE CON L'APP E IL SALTO IN AZIONE ── */}
            <View style={styles.solutionPhoneSection}>
              <View style={styles.solutionPhoneHeader}>
                <View style={styles.solutionAiBadge}>
                  <Sparkles size={13} color={Colors.primary} />
                  <Text style={styles.solutionAiBadgeText}>{q.step7.aiBadge}</Text>
                </View>
                <Text style={[styles.solutionPhoneTitle, !isDesktop && styles.mainTitleMobile]}>
                  {q.step7.title}
                </Text>
                <Text style={[styles.solutionPhoneSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
                  {q.step7.subtitle}
                </Text>
              </View>

              <View style={styles.solutionPhoneDisplayWrapper}>
                {/* Glow di sfondo */}
                <View pointerEvents="none" style={styles.solutionPhoneGlowBlob} />

                {/* Badge Telemetria Sinistra */}
                <View style={[styles.floatingTelemetryBadge, styles.floatingBadgeLeft, !isDesktop && styles.floatingBadgeLeftMobile]}>
                  <View style={styles.telemetryDotGreen} />
                  <View>
                    <Text style={styles.telemetryBadgeLabel}>{q.step7.takeoffLabel}</Text>
                    <Text style={styles.telemetryBadgeVal}>{q.step7.takeoffVal}</Text>
                  </View>
                </View>

                {/* Badge Telemetria Destra */}
                <View style={[styles.floatingTelemetryBadge, styles.floatingBadgeRight, !isDesktop && styles.floatingBadgeRightMobile]}>
                  <Sparkles size={13} color={Colors.primary} />
                  <View>
                    <Text style={styles.telemetryBadgeLabel}>{q.step7.flightTimeLabel}</Text>
                    <Text style={styles.telemetryBadgeValCyan}>62 cm • 710 ms</Text>
                  </View>
                </View>

                {/* Immagine del cellulare che mostra la persona che salta */}
                <Image
                  source={require('../../assets/phone-jump-camera.webp')}
                  style={[styles.solutionPhoneImage, !isDesktop && styles.solutionPhoneImageMobile]}
                  resizeMode="contain"
                />
              </View>
            </View>

            {/* ── 2. PARTE INFERIORE: COPY, CARDS E CONFRONTO SCIENTIFICO ── */}
            <View style={[styles.solutionSplitLayout, isDesktop && styles.solutionSplitLayoutRow]}>
              {/* ── COLONNA SINISTRA: COPY & 3 PUNTI ── */}
              <View style={[styles.solutionLeftCol, isDesktop && styles.solutionLeftColDesktop]}>
                <View style={styles.solutionSubHeaderPill}>
                  <Text style={styles.solutionSubHeaderPillText}>{q.step7.subPill}</Text>
                </View>
                <Text style={styles.solutionSubHeadline}>
                  {q.step7.subHeadline}
                </Text>

                <View style={styles.solutionPointsList}>
                  {/* Punto 1: Attrezzature d'Élite */}
                  <View style={styles.solutionPointCard}>
                    <View style={styles.solutionPointIconBox}>
                      <Cpu size={18} color={Colors.primary} />
                    </View>
                    <View style={styles.solutionPointContent}>
                      <Text style={styles.solutionPointTitle}>
                        {q.step7.points[0].title}
                      </Text>
                      <Text style={styles.solutionPointDesc}>
                        {q.step7.points[0].before}<Text style={styles.boldWhite}>{q.step7.points[0].bold1}</Text>{q.step7.points[0].after}
                      </Text>
                    </View>
                  </View>

                  {/* Punto 2: Oltre 300 Studi di Biomeccanica */}
                  <View style={styles.solutionPointCard}>
                    <View style={styles.solutionPointIconBox}>
                      <Award size={18} color={Colors.primary} />
                    </View>
                    <View style={styles.solutionPointContent}>
                      <Text style={styles.solutionPointTitle}>
                        {q.step7.points[1].title}
                      </Text>
                      <Text style={styles.solutionPointDesc}>
                        {q.step7.points[1].before}<Text style={styles.boldWhite}>{q.step7.points[1].bold1}</Text>{q.step7.points[1].mid}<Text style={styles.boldWhite}>{q.step7.points[1].bold2}</Text>{q.step7.points[1].after}
                      </Text>
                    </View>
                  </View>

                  {/* Punto 3: Perché supera un Personal Trainer */}
                  <View style={styles.solutionPointCard}>
                    <View style={styles.solutionPointIconBox}>
                      <ShieldCheck size={18} color={Colors.accentGreen} />
                    </View>
                    <View style={styles.solutionPointContent}>
                      <Text style={styles.solutionPointTitle}>
                        {q.step7.points[2].title}
                      </Text>
                      <Text style={styles.solutionPointDesc}>
                        {q.step7.points[2].before}<Text style={styles.boldWhite}>{q.step7.points[2].bold1}</Text>{q.step7.points[2].after}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* ── COLONNA DESTRA: CARD TECNOLOGICA & COMPARATIVA ── */}
              <View style={[styles.solutionRightCol, isDesktop && styles.solutionRightColDesktop]}>
                <View style={styles.techDashboardCard}>
                  {/* Top Bar do Card Tecnológico */}
                  <View style={styles.techCardHeader}>
                    <View style={styles.techStatusIndicator}>
                      <View style={styles.greenPulseDot} />
                      <Text style={styles.techStatusText}>{q.step7.techStatus}</Text>
                    </View>
                    <View style={styles.techAccuracyBadge}>
                      <Text style={styles.techAccuracyText}>{q.step7.techAccuracy}</Text>
                    </View>
                  </View>

                  {/* Mini Painel de Métricas da IA */}
                  <View style={styles.techMetricsRow}>
                    <View style={styles.techMetricBox}>
                      <Text style={styles.techMetricVal}>300+</Text>
                      <Text style={styles.techMetricLbl}>{q.step7.metric1Lbl}</Text>
                    </View>
                    <View style={styles.techMetricDivider} />
                    <View style={styles.techMetricBox}>
                      <Text style={[styles.techMetricVal, { color: Colors.primary }]}>0.01 mm</Text>
                      <Text style={styles.techMetricLbl}>{q.step7.metric2Lbl}</Text>
                    </View>
                    <View style={styles.techMetricDivider} />
                    <View style={styles.techMetricBox}>
                      <Text style={[styles.techMetricVal, { color: Colors.accentGreen }]}>100%</Text>
                      <Text style={styles.techMetricLbl}>{q.step7.metric3Lbl}</Text>
                    </View>
                  </View>

                  {/* Comparativo Visual */}
                  <View style={styles.compareSection}>
                    <Text style={styles.compareSectionTitle}>{q.step7.compareTitle}</Text>

                    <View style={styles.compareTable}>
                      {q.step7.compareRows.map((row, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.compareTableRow,
                            idx === q.step7.compareRows.length - 1 && { borderBottomWidth: 0 },
                          ]}
                        >
                          <Text style={styles.compareFeatureName}>{row.feature}</Text>
                          <View style={styles.compareColsWrap}>
                            <View style={styles.compareColOld}>
                              <X size={12} color="#FF5252" />
                              <Text style={styles.compareColOldText}>{row.old}</Text>
                            </View>
                            <View style={styles.compareColNew}>
                              <Check size={12} color={Colors.accentGreen} strokeWidth={3} />
                              <Text style={styles.compareColNewText}>{row.modern}</Text>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* Rodapé do Card */}
                  <View style={styles.techCardFooter}>
                    <ShieldCheck size={14} color={Colors.primary} />
                    <Text style={styles.techCardFooterText}>
                      {q.step7.techFooter}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 8 (6/1): TRANSIZIONE VERSO PARAMETRI BIOMETRICI
           ══════════════════════════════════════════════════════ */}
        {currentStep === 8 && (
          <View style={styles.stepContainer}>
            <View style={styles.transitionCard}>
              <View style={styles.transitionIconRing}>
                <Activity size={36} color={Colors.primary} />
              </View>

              <Text style={[styles.transitionTitle, !isDesktop && styles.mainTitleMobile]}>{q.step8.title}</Text>
              <Text style={styles.transitionSubtitle}>
                {q.step8.subtitle}
              </Text>

              <Text style={styles.transitionBody}>
                {q.step8.body}
              </Text>

              <View style={styles.transitionCheckList}>
                {q.step8.checks.map((item, idx) => (
                  <View key={idx} style={styles.checkListItem}>
                    <Check size={16} color={Colors.accentGreen} strokeWidth={3} />
                    <Text style={styles.checkListText}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 9 (7): QUANTI GIORNI ALLA SETTIMANA VUOI ALLENARTI
           ══════════════════════════════════════════════════════ */}
        {currentStep === 9 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step9.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
              {q.step9.subtitle}
            </Text>

            <View style={styles.optionsListWrap}>
              {q.step9.options.map((opt) => {
                const isSelected = trainingDays === opt.id;
                const isHighlight = 'highlight' in opt && Boolean(opt.highlight);
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.choiceRowCard,
                      isHighlight && styles.choiceRowCardHighlight,
                      isSelected && styles.choiceRowCardSelected,
                    ]}
                    activeOpacity={0.85}
                    onPress={() => {
                      setTrainingDays(opt.id);
                      setTimeout(() => handleNextStep(), 200);
                    }}
                  >
                    <View style={styles.choiceRowTop}>
                      <View style={[styles.choiceBadge, isHighlight && styles.choiceBadgeHighlight]}>
                        <Text style={[styles.choiceBadgeText, isHighlight && styles.choiceBadgeTextHighlight]}>
                          {opt.badge}
                        </Text>
                      </View>
                      <Clock size={20} color={isHighlight || isSelected ? Colors.primary : '#888888'} />
                    </View>
                    <Text style={styles.choiceRowTitle}>{opt.title}</Text>
                    <Text style={styles.choiceRowDesc}>{opt.desc}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 10 (8): PESO CORPOREO
           ══════════════════════════════════════════════════════ */}
        {currentStep === 10 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step10.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
              {q.step10.subtitle}
            </Text>

            <View style={styles.biometricInputCard}>
              <Text style={styles.biometricCardLabel}>{q.step10.cardLabel}</Text>

              <View style={styles.biometricStepperRow}>
                <TouchableOpacity
                  style={styles.biometricStepBtn}
                  activeOpacity={0.7}
                  onPress={() => stepWeight(-1)}
                >
                  <Minus size={22} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>

                <View style={styles.biometricInputPill}>
                  <TextInput
                    value={weight}
                    onChangeText={(txt) => setWeight(txt.replace(/[^0-9]/g, ''))}
                    keyboardType="numeric"
                    maxLength={3}
                    placeholder="84"
                    placeholderTextColor="#555555"
                    style={styles.biometricNumberInput}
                  />
                  <Text style={styles.biometricUnitLabel}>KG</Text>
                </View>

                <TouchableOpacity
                  style={styles.biometricStepBtn}
                  activeOpacity={0.7}
                  onPress={() => stepWeight(1)}
                >
                  <Plus size={22} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>
              </View>

              <View style={styles.biometricInsightBox}>
                <Zap size={18} color={Colors.primary} />
                <Text style={styles.biometricInsightText}>
                  {q.step10.insight}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 11 (9): ALTEZZA CORPOREA
           ══════════════════════════════════════════════════════ */}
        {currentStep === 11 && (
          <View style={styles.stepContainer}>
            <Text style={[styles.mainTitle, !isDesktop && styles.mainTitleMobile]}>{q.step11.title}</Text>
            <Text style={[styles.mainSubtitle, !isDesktop && styles.mainSubtitleMobile]}>
              {q.step11.subtitle}
            </Text>

            <View style={styles.biometricInputCard}>
              <Text style={styles.biometricCardLabel}>{q.step11.cardLabel}</Text>

              <View style={styles.biometricStepperRow}>
                <TouchableOpacity
                  style={styles.biometricStepBtn}
                  activeOpacity={0.7}
                  onPress={() => stepHeight(-1)}
                >
                  <Minus size={22} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>

                <View style={styles.biometricInputPill}>
                  <TextInput
                    value={height}
                    onChangeText={(txt) => setHeight(txt.replace(/[^0-9]/g, ''))}
                    keyboardType="numeric"
                    maxLength={3}
                    placeholder="192"
                    placeholderTextColor="#555555"
                    style={styles.biometricNumberInput}
                  />
                  <Text style={styles.biometricUnitLabel}>CM</Text>
                </View>

                <TouchableOpacity
                  style={styles.biometricStepBtn}
                  activeOpacity={0.7}
                  onPress={() => stepHeight(1)}
                >
                  <Plus size={22} color="#FFFFFF" strokeWidth={2.5} />
                </TouchableOpacity>
              </View>

              <View style={styles.reachEstimateBox}>
                <Activity size={18} color={Colors.primary} />
                <Text style={styles.reachEstimateText}>
                  {q.step11.reachPrefix} <Text style={{ color: '#FFFFFF', fontWeight: '900' }}>{standingReach} cm</Text> {q.step11.reachMid} <Text style={{ color: Colors.primary, fontWeight: '900' }}>{totalAttackReach} cm</Text> ({clearanceOverNet > 0 ? fmt(q.step11.aboveNet, { cm: clearanceOverNet }) : q.step11.fullNetHeight})
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 12: LOADER BIOMECCANICO ESTILO BETTERME
           ══════════════════════════════════════════════════════ */}
        {currentStep === 12 && (
          <View style={styles.betterMeLoaderWrapper}>
            {/* ── 1. CIRCULAR PROGRESS RING (ESTILO BETTERME) ── */}
            <View style={styles.circularLoaderContainer}>
              <View style={styles.circleSvgWrapper}>
                <Svg width={140} height={140} viewBox="0 0 140 140">
                  {/* Trilha do Círculo */}
                  <Circle
                    cx="70"
                    cy="70"
                    r="56"
                    stroke="rgba(255, 255, 255, 0.12)"
                    strokeWidth="7"
                    fill="none"
                  />
                  {/* Arco de Progresso */}
                  <Circle
                    cx="70"
                    cy="70"
                    r="56"
                    stroke="#E61E2A"
                    strokeWidth="7"
                    strokeDasharray={2 * Math.PI * 56}
                    strokeDashoffset={
                      2 * Math.PI * 56 - (2 * Math.PI * 56 * analysisProgress) / 100
                    }
                    strokeLinecap="round"
                    fill="none"
                    transform="rotate(-90 70 70)"
                  />
                </Svg>

                {/* Porcentagem Central */}
                <View style={styles.circleCenterPercentBox}>
                  <Text style={styles.circleCenterPercentText}>{analysisProgress}%</Text>
                </View>
              </View>

              {/* Texto de Status da IA / Fase */}
              <Text style={styles.loaderStatusMessage}>
                {analysisSteps[analysisTextIndex]}
              </Text>
            </View>

            {/* ── 2. LINHA DIVISÓRIA SUTIL ── */}
            <View style={styles.loaderDividerLine} />

            {/* ── 3. PROVA SOCIAL EM GRANDE ESCALA ── */}
            <View style={styles.loaderSocialProofSection}>
              <Text style={styles.loaderSocialCount}>
                {gender === 'female' ? q.step12.femaleCount : q.step12.maleCount}
              </Text>
              <Text style={styles.loaderSocialSub}>
                {q.step12.socialSub}
              </Text>

              {/* ── 4. CARD DE DEPOIMENTO ESTILO TRUSTPILOT ── */}
              <View style={styles.loaderTestimonialCard}>
                <View style={styles.loaderTestimonialHeader}>
                  <View style={styles.trustpilotStarsRow}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <View key={s} style={styles.trustpilotStarBox}>
                        <Star size={11} color="#FFFFFF" fill="#FFFFFF" />
                      </View>
                    ))}
                  </View>
                  <Text style={styles.loaderAuthorName}>
                    {gender === 'female' ? q.step12.reviewFemaleAuthor : q.step12.reviewMaleAuthor}
                  </Text>
                </View>

                <Text style={styles.loaderReviewHeadline}>
                  {q.step12.reviewHeadline}
                </Text>
                <Text style={styles.loaderReviewBody}>
                  {gender === 'female'
                    ? q.step12.reviewBodyFemale
                    : q.step12.reviewBodyMale}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════
            STEP 13: PAGINA FINALE OFFERTA (MODELLATA BETTERME)
           ══════════════════════════════════════════════════════ */}
        {currentStep === 13 && (
          <View style={styles.offerPageWrapper}>
            {/* ── 1. TITOLO PRINCIPALE ── */}
            <Text style={[styles.offerHeadline, isDesktop && styles.offerHeadlineDesktop]}>
              {q.step13.readyHeadline}
            </Text>

            {/* ── 2. CARD COMPARATIVA PRIMA / DOPO ── */}
            <View style={[styles.offerComparisonCard, !isDesktop && styles.offerComparisonCardMobile]}>
              {/* Header Tab: Ora vs Il tuo obiettivo */}
              <View style={styles.offerComparisonTabsHeader}>
                <View style={styles.offerTabHalf}>
                  <Text style={styles.offerTabLabel}>{q.step13.nowTab}</Text>
                </View>
                <View style={styles.offerTabDividerVertical} />
                <View style={styles.offerTabHalf}>
                  <Text style={[styles.offerTabLabel, { color: '#E61E2A' }]}>{q.step13.goalTab}</Text>
                </View>
              </View>

              {/* Immagine Atleta Prima / Dopo */}
              <View style={styles.offerAthleteImageWrap}>
                <Image
                  source={
                    gender === 'female'
                      ? require('../../assets/proof-jump-female.webp')
                      : require('../../assets/proof-jump-male.webp')
                  }
                  style={styles.offerAthleteImage}
                  resizeMode="cover"
                />
              </View>

              {/* Parametri di Confronto in Basso */}
              <View style={[styles.offerMetricsComparisonRow, !isDesktop && styles.offerMetricsComparisonRowMobile]}>
                {/* Colonna Sinistra (Ora) */}
                <View style={styles.offerMetricCol}>
                  <Text style={styles.offerMetricCategory}>{q.step13.currentJumpLbl}</Text>
                  <Text style={styles.offerMetricValue}>{currentJumpEstimated} cm</Text>

                  <Text style={[styles.offerMetricCategory, { marginTop: 14 }]}>{q.step13.reactivityLbl}</Text>
                  <Text style={styles.offerMetricValue}>{q.step13.reactivityBase}</Text>
                  <View style={styles.offerLevelBarRow}>
                    <View style={[styles.offerLevelSegment, styles.offerLevelSegmentActive]} />
                    <View style={styles.offerLevelSegment} />
                    <View style={styles.offerLevelSegment} />
                  </View>
                </View>

                <View style={styles.offerMetricColDivider} />

                {/* Colonna Destra (Il tuo obiettivo) */}
                <View style={styles.offerMetricCol}>
                  <Text style={styles.offerMetricCategory}>{q.step13.goalJumpLbl}</Text>
                  <Text style={[styles.offerMetricValue, { color: '#E61E2A' }]}>
                    {potentialJumpProjected.toFixed(0)} cm (+{potentialGain.toFixed(0)} cm)
                  </Text>

                  <Text style={[styles.offerMetricCategory, { marginTop: 14 }]}>{q.step13.reactivityLbl}</Text>
                  <Text style={[styles.offerMetricValue, { color: '#E61E2A' }]}>{q.step13.reactivityPro}</Text>
                  <View style={styles.offerLevelBarRow}>
                    <View style={[styles.offerLevelSegment, styles.offerLevelSegmentActiveCream]} />
                    <View style={[styles.offerLevelSegment, styles.offerLevelSegmentActiveCream]} />
                    <View style={[styles.offerLevelSegment, styles.offerLevelSegmentActiveCream]} />
                  </View>
                </View>
              </View>
            </View>

            {/* ── 3. SEZIONE: SCEGLI IL TUO PIANO ── */}
            <View style={styles.offerPricingSection}>
              <Text style={[styles.offerHeadline, isDesktop && styles.offerHeadlineDesktop]}>
                {q.step13.results4WeeksHeadline}
              </Text>

              {/* Grid de 3 Planos */}
              <View style={[styles.pricingCardsGrid, isDesktop && styles.pricingCardsGridDesktop]}>
                {/* Piano 1: Mensile (1 Mese) */}
                <TouchableOpacity
                  style={[
                    styles.pricingCardItem,
                    isDesktop && styles.pricingCardItemDesktop,
                    selectedPlan === '1_month' && styles.pricingCardItemSelected,
                  ]}
                  activeOpacity={0.88}
                  onPress={() => handleSelectPlanAndCheckout('1_month')}
                >
                  <View style={styles.cardTopContent}>
                    <View style={styles.pricingCardHeader}>
                      <Text style={styles.pricingPlanName}>{q.step13.plan1Name}</Text>
                      <View style={[styles.planRadioCircle, selectedPlan === '1_month' && styles.planRadioCircleActive]}>
                        {selectedPlan === '1_month' && <Check size={13} color="#FFFFFF" strokeWidth={3.5} />}
                      </View>
                    </View>
                    <View style={styles.planDurationBadge}>
                      <Text style={styles.planDurationBadgeText}>{q.step13.plan1Badge}</Text>
                    </View>
                    <Text style={styles.planTotalPriceText}>{pricing.plans['1_month'].totalDisplay}</Text>
                  </View>
                  <View style={styles.cardBottomContent}>
                    <View style={styles.planDailyPriceRow}>
                      <Text style={styles.planDailyPriceDigits}>{pricing.plans['1_month'].perDayDisplay}</Text>
                      <Text style={styles.planDailySubText}>{q.step13.perDay}</Text>
                    </View>
                    <View style={styles.planGiftBox}>
                      <Check size={13} color="#E61E2A" strokeWidth={3} />
                      <Text style={styles.planGiftText}>{q.step13.fullAccess}</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Piano 2: Trimestrale (3 Mesi - PIÙ POPOLARE) */}
                <TouchableOpacity
                  style={[
                    styles.pricingCardItem,
                    isDesktop && styles.pricingCardItemDesktop,
                    styles.pricingCardPopular,
                    selectedPlan === '3_months' && styles.pricingCardItemSelected,
                  ]}
                  activeOpacity={0.88}
                  onPress={() => handleSelectPlanAndCheckout('3_months')}
                >
                  <View style={styles.popularTopBadge}>
                    <Text style={styles.popularTopBadgeText}>{q.step13.popularBadge}</Text>
                  </View>
                  <View style={styles.cardTopContent}>
                    <View style={styles.pricingCardHeader}>
                      <Text style={styles.pricingPlanName}>{q.step13.plan3Name}</Text>
                      <View style={[styles.planRadioCircle, selectedPlan === '3_months' && styles.planRadioCircleActive]}>
                        {selectedPlan === '3_months' && <Check size={13} color="#FFFFFF" strokeWidth={3.5} />}
                      </View>
                    </View>
                    <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(230, 30, 42, 0.15)' }]}>
                      <Text style={[styles.planDurationBadgeText, { color: '#E61E2A' }]}>{q.step13.plan3Badge}</Text>
                    </View>
                    <Text style={styles.planTotalPriceText}>
                      {`${pricing.plans['3_months'].totalDisplay} (${pricing.plans['3_months'].perMonthDisplay}/${pricing.monthUnitShort})`}
                    </Text>
                  </View>
                  <View style={styles.cardBottomContent}>
                    <View style={styles.planDailyPriceRow}>
                      <Text style={styles.planDailyPriceDigits}>{pricing.plans['3_months'].perDayDisplay}</Text>
                      <Text style={styles.planDailySubText}>{q.step13.perDay}</Text>
                    </View>
                    <View style={styles.planGiftBox}>
                      <Check size={13} color="#E61E2A" strokeWidth={3} />
                      <Text style={styles.planGiftText}>{q.step13.fullAccess}</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Piano 3: Semestrale (6 Mesi) */}
                <TouchableOpacity
                  style={[
                    styles.pricingCardItem,
                    isDesktop && styles.pricingCardItemDesktop,
                    selectedPlan === '6_months' && styles.pricingCardItemSelected,
                  ]}
                  activeOpacity={0.88}
                  onPress={() => handleSelectPlanAndCheckout('6_months')}
                >
                  <View style={styles.cardTopContent}>
                    <View style={styles.pricingCardHeader}>
                      <Text style={styles.pricingPlanName}>{q.step13.plan6Name}</Text>
                      <View style={[styles.planRadioCircle, selectedPlan === '6_months' && styles.planRadioCircleActive]}>
                        {selectedPlan === '6_months' && <Check size={13} color="#FFFFFF" strokeWidth={3.5} />}
                      </View>
                    </View>
                    <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(0, 230, 118, 0.12)' }]}>
                      <Text style={[styles.planDurationBadgeText, { color: '#00E676' }]}>{q.step13.plan6Badge}</Text>
                    </View>
                    <Text style={styles.planTotalPriceText}>
                      {`${pricing.plans['6_months'].totalDisplay} (${pricing.plans['6_months'].perMonthDisplay}/${pricing.monthUnitShort})`}
                    </Text>
                  </View>
                  <View style={styles.cardBottomContent}>
                    <View style={styles.planDailyPriceRow}>
                      <Text style={styles.planDailyPriceDigits}>{pricing.plans['6_months'].perDayDisplay}</Text>
                      <Text style={styles.planDailySubText}>{q.step13.perDay}</Text>
                    </View>
                    <View style={styles.planGiftBox}>
                      <Check size={13} color="#E61E2A" strokeWidth={3} />
                      <Text style={styles.planGiftText}>{q.step13.fullAccess}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Botão Principal CTA */}
              <TouchableOpacity
                style={styles.offerPrimaryCtaBtn}
                activeOpacity={0.88}
                onPress={handleCheckout}
              >
                <Text style={styles.offerPrimaryCtaText}>{q.step13.primaryCta}</Text>
              </TouchableOpacity>

              {/* Box de Termos e Cancelamento */}
              <View style={styles.subscriptionTermsBox}>
                <Text style={styles.subscriptionTermsText}>
                  {q.step13.terms}
                </Text>
              </View>

              {/* Selos de Segurança Bancária */}
              <View style={styles.securityBadgesRow}>
                <View style={styles.securityBadgeItem}>
                  <Lock size={12} color="#E61E2A" />
                  <Text style={styles.securityBadgeText}>{q.step13.sslLabel}</Text>
                </View>
                <Text style={styles.securityBrandBadge}>VISA</Text>
                <Text style={styles.securityBrandBadge}>Mastercard</Text>
                <Text style={styles.securityBrandBadge}>Apple Pay</Text>
                <Text style={styles.securityBrandBadge}>Google Pay</Text>
                <Text style={styles.securityBrandBadge}>PCI DSS</Text>
              </View>
            </View>

            {/* ── 4. SEZIONE: COSA INCLUDE IL TUO PIANO ── */}
            <View style={styles.offerWhatIncludesSection}>
              <Text style={[styles.offerHeadline, isDesktop && styles.offerHeadlineDesktop]}>
                {q.step13.whatIncludesHeadline}
              </Text>

              {/* Showcase dei 5 Telefoni VertiCam */}
              {isDesktop ? (
                <View style={styles.screensShowcaseRow}>
                  {showcaseFeatures.map((feat, idx) => (
                    <View key={idx} style={styles.screenMockupCard}>
                      <View style={[styles.phoneFrameContainer, feat.isHighlight && styles.phoneFrameHighlight]}>
                        {feat.isHighlight && <View pointerEvents="none" style={styles.phoneGlowBlob} />}
                        <Image
                          source={feat.image}
                          style={[
                            styles.phoneMockupImage,
                            feat.isHighlight && styles.phoneMockupImageHighlight,
                          ]}
                          resizeMode="contain"
                        />
                      </View>
                      <Text style={[styles.mockupCardTitle, feat.isHighlight && { color: Colors.primary }]}>
                        {feat.title}
                      </Text>
                      <Text style={styles.mockupCardSubtitle}>{feat.subtitle}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.mobileShowcaseContainer}>
                  <ScrollView
                    ref={showcaseScrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    decelerationRate="fast"
                    style={{ width: '100%' }}
                    contentContainerStyle={[
                      styles.screensShowcaseScroll,
                      {
                        paddingHorizontal: Math.max(16, Math.round((width - 165) / 2)),
                      },
                    ]}
                    onScroll={handleShowcaseScroll}
                    scrollEventThrottle={32}
                    onScrollBeginDrag={handleShowcaseScrollBeginDrag}
                    onScrollEndDrag={handleShowcaseScrollEndDrag}
                    onMomentumScrollEnd={handleShowcaseMomentumScrollEnd}
                  >
                    {loopedShowcaseFeatures.map((feat, idx) => {
                      const isActive = (idx % 5) === showcaseActiveIndex;
                      return (
                        <TouchableOpacity
                          key={idx}
                          activeOpacity={0.9}
                          onPress={() => goToPhone(idx % 5)}
                          style={[
                            styles.screenMockupCardMobile,
                            isActive && styles.screenMockupCardMobileActive,
                          ]}
                        >
                          <View style={[styles.phoneFrameContainer, feat.isHighlight && styles.phoneFrameHighlight]}>
                            {feat.isHighlight && <View pointerEvents="none" style={styles.phoneGlowBlob} />}
                            <Image
                              source={feat.image}
                              style={[
                                styles.phoneMockupImageMobile,
                                feat.isHighlight && styles.phoneMockupImageHighlightMobile,
                              ]}
                              resizeMode="contain"
                            />
                          </View>
                          <Text style={[styles.mockupCardTitle, (feat.isHighlight || isActive) && { color: Colors.primary }]}>
                            {feat.title}
                          </Text>
                          <Text style={styles.mockupCardSubtitle}>{feat.subtitle}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {/* Dots de Paginação Interativos com Indicador Ativo */}
                  <View style={styles.showcaseDotsRow}>
                    {showcaseFeatures.map((_, i) => (
                      <TouchableOpacity
                        key={i}
                        activeOpacity={0.7}
                        onPress={() => goToPhone(i)}
                        style={styles.showcaseDotTouchArea}
                      >
                        <View
                          style={[
                            styles.showcaseDot,
                            showcaseActiveIndex === i && styles.showcaseDotActive,
                          ]}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Banner Inferior */}
              <View style={styles.showcaseBottomBanner}>
                <Text style={styles.showcaseBottomTitle}>
                  {q.step13.bannerTitle}
                </Text>
                <Text style={styles.showcaseBottomDesc}>
                  {q.step13.bannerDesc}
                </Text>
              </View>
            </View>

            {/* ── 5. SEZIONE: RE-PITCH RISULTATI IN 4 SETTIMANE ── */}
            <View style={styles.rePitchSection}>
              <Text style={[styles.offerHeadline, isDesktop && styles.offerHeadlineDesktop]}>
                {q.step13.results4WeeksHeadline}
              </Text>

              {/* Grid Repetido de Planos */}
              <View style={[styles.pricingCardsGrid, isDesktop && styles.pricingCardsGridDesktop]}>
                {/* Piano 1: Mensile */}
                <TouchableOpacity
                  style={[
                    styles.pricingCardItem,
                    isDesktop && styles.pricingCardItemDesktop,
                    selectedPlan === '1_month' && styles.pricingCardItemSelected,
                  ]}
                  activeOpacity={0.88}
                  onPress={() => handleSelectPlanAndCheckout('1_month')}
                >
                  <View style={styles.cardTopContent}>
                    <View style={styles.pricingCardHeader}>
                      <Text style={styles.pricingPlanName}>{q.step13.plan1Name}</Text>
                      <View style={[styles.planRadioCircle, selectedPlan === '1_month' && styles.planRadioCircleActive]}>
                        {selectedPlan === '1_month' && <Check size={13} color="#FFFFFF" strokeWidth={3.5} />}
                      </View>
                    </View>
                    <View style={styles.planDurationBadge}>
                      <Text style={styles.planDurationBadgeText}>{q.step13.plan1Badge}</Text>
                    </View>
                    <Text style={styles.planTotalPriceText}>{pricing.plans['1_month'].totalDisplay}</Text>
                  </View>
                  <View style={styles.cardBottomContent}>
                    <View style={styles.planDailyPriceRow}>
                      <Text style={styles.planDailyPriceDigits}>{pricing.plans['1_month'].perDayDisplay}</Text>
                      <Text style={styles.planDailySubText}>{q.step13.perDay}</Text>
                    </View>
                    <View style={styles.planGiftBox}>
                      <Check size={13} color="#E61E2A" strokeWidth={3} />
                      <Text style={styles.planGiftText}>{q.step13.fullAccess}</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Piano 2: Trimestrale */}
                <TouchableOpacity
                  style={[
                    styles.pricingCardItem,
                    isDesktop && styles.pricingCardItemDesktop,
                    styles.pricingCardPopular,
                    selectedPlan === '3_months' && styles.pricingCardItemSelected,
                  ]}
                  activeOpacity={0.88}
                  onPress={() => handleSelectPlanAndCheckout('3_months')}
                >
                  <View style={styles.popularTopBadge}>
                    <Text style={styles.popularTopBadgeText}>{q.step13.popularBadge}</Text>
                  </View>
                  <View style={styles.cardTopContent}>
                    <View style={styles.pricingCardHeader}>
                      <Text style={styles.pricingPlanName}>{q.step13.plan3Name}</Text>
                      <View style={[styles.planRadioCircle, selectedPlan === '3_months' && styles.planRadioCircleActive]}>
                        {selectedPlan === '3_months' && <Check size={13} color="#FFFFFF" strokeWidth={3.5} />}
                      </View>
                    </View>
                    <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(230, 30, 42, 0.15)' }]}>
                      <Text style={[styles.planDurationBadgeText, { color: '#E61E2A' }]}>{q.step13.plan3Badge}</Text>
                    </View>
                    <Text style={styles.planTotalPriceText}>
                      {`${pricing.plans['3_months'].totalDisplay} (${pricing.plans['3_months'].perMonthDisplay}/${pricing.monthUnitShort})`}
                    </Text>
                  </View>
                  <View style={styles.cardBottomContent}>
                    <View style={styles.planDailyPriceRow}>
                      <Text style={styles.planDailyPriceDigits}>{pricing.plans['3_months'].perDayDisplay}</Text>
                      <Text style={styles.planDailySubText}>{q.step13.perDay}</Text>
                    </View>
                    <View style={styles.planGiftBox}>
                      <Check size={13} color="#E61E2A" strokeWidth={3} />
                      <Text style={styles.planGiftText}>{q.step13.fullAccess}</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Piano 3: Semestrale */}
                <TouchableOpacity
                  style={[
                    styles.pricingCardItem,
                    isDesktop && styles.pricingCardItemDesktop,
                    selectedPlan === '6_months' && styles.pricingCardItemSelected,
                  ]}
                  activeOpacity={0.88}
                  onPress={() => handleSelectPlanAndCheckout('6_months')}
                >
                  <View style={styles.cardTopContent}>
                    <View style={styles.pricingCardHeader}>
                      <Text style={styles.pricingPlanName}>{q.step13.plan6Name}</Text>
                      <View style={[styles.planRadioCircle, selectedPlan === '6_months' && styles.planRadioCircleActive]}>
                        {selectedPlan === '6_months' && <Check size={13} color="#FFFFFF" strokeWidth={3.5} />}
                      </View>
                    </View>
                    <View style={[styles.planDurationBadge, { backgroundColor: 'rgba(0, 230, 118, 0.12)' }]}>
                      <Text style={[styles.planDurationBadgeText, { color: '#00E676' }]}>{q.step13.plan6Badge}</Text>
                    </View>
                    <Text style={styles.planTotalPriceText}>
                      {`${pricing.plans['6_months'].totalDisplay} (${pricing.plans['6_months'].perMonthDisplay}/${pricing.monthUnitShort})`}
                    </Text>
                  </View>
                  <View style={styles.cardBottomContent}>
                    <View style={styles.planDailyPriceRow}>
                      <Text style={styles.planDailyPriceDigits}>{pricing.plans['6_months'].perDayDisplay}</Text>
                      <Text style={styles.planDailySubText}>{q.step13.perDay}</Text>
                    </View>
                    <View style={styles.planGiftBox}>
                      <Check size={13} color="#E61E2A" strokeWidth={3} />
                      <Text style={styles.planGiftText}>{q.step13.fullAccess}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Botão Final CTA */}
              <TouchableOpacity
                style={styles.offerPrimaryCtaBtn}
                activeOpacity={0.88}
                onPress={handleCheckout}
              >
                <Text style={styles.offerPrimaryCtaText}>{q.step13.primaryCta}</Text>
              </TouchableOpacity>

              {/* Box de Termos e Cancelamento */}
              <View style={styles.subscriptionTermsBox}>
                <Text style={styles.subscriptionTermsText}>
                  {q.step13.terms}
                </Text>
              </View>

              {/* Garanzia Soddisfatti o Rimborsati */}
              <View style={styles.guaranteeFinalBox}>
                <ShieldCheck size={22} color={Colors.accentGreen} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.guaranteeFinalTitle}>{q.step13.guaranteeTitle}</Text>
                  <Text style={styles.guaranteeFinalText}>
                    {q.step13.guaranteeText}
                  </Text>
                </View>
              </View>

              {/* Links Legais GDPR / UE na Oferta */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 14, paddingBottom: 8 }}>
                <Text
                  style={styles.legalLink}
                  onPress={() => setLegalModalTab('privacy')}
                >
                  {legalCopy.footerLinks.privacy}
                </Text>
                <Text style={styles.legalDisclaimer}>•</Text>
                <Text
                  style={styles.legalLink}
                  onPress={() => setLegalModalTab('terms')}
                >
                  {legalCopy.footerLinks.terms}
                </Text>
                <Text style={styles.legalDisclaimer}>•</Text>
                <Text
                  style={styles.legalLink}
                  onPress={() => setLegalModalTab('refund')}
                >
                  {legalCopy.footerLinks.refund}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ── FOOTER COM DISCLAIMER & SUPPORTO ── */}
        {currentStep !== 12 && currentStep !== 13 && (
          <View style={styles.betterMeFooter}>
            <Text style={styles.legalDisclaimer}>
              {q.footer.legalPrefix}{' '}
              <Text
                style={styles.legalLink}
                onPress={() => setLegalModalTab('terms')}
              >
                {q.footer.termsLink}
              </Text>{' '}
              |{' '}
              <Text
                style={styles.legalLink}
                onPress={() => setLegalModalTab('privacy')}
              >
                {q.footer.privacyLink}
              </Text>{' '}
              |{' '}
              <Text
                style={styles.legalLink}
                onPress={() => setLegalModalTab('refund')}
              >
                {legalCopy.footerLinks.refund}
              </Text>
            </Text>
            <Text style={styles.readBeforeNotice}>{q.footer.readBefore}</Text>
          </View>
        )}
      </ScrollView>

      {/* ── BARRA FLUTUANTE INFERIOR ── */}
      {[4, 5, 6, 7, 8, 10, 11].includes(currentStep) && (() => {
        let label = q.cta.nextStep;
        let action = handleNextStep;

        if (currentStep === 4) {
          action = handleProceedFromGain;
        } else if (currentStep === 7 || currentStep === 8) {
          label = q.cta.continue;
        } else if (currentStep === 10) {
          label = q.cta.confirmWeight;
        } else if (currentStep === 11) {
          label = q.cta.createPlan;
          action = handleFinishBiometrics;
        }

        return (
          <View style={styles.floatingBottomBarContainer}>
            <TouchableOpacity
              style={styles.betterMeFloatingBtn}
              activeOpacity={0.88}
              onPress={action}
            >
              <Text style={styles.betterMeFloatingBtnText}>{label}</Text>
              <View style={styles.startArrowCircle}>
                <ChevronRight size={16} color="#FFFFFF" strokeWidth={3} />
              </View>
            </TouchableOpacity>
          </View>
        );
      })()}

      {/* Floating Help Button */}
      {![4, 5, 6, 7, 8, 10, 11, 12, 13].includes(currentStep) && (
        <TouchableOpacity style={styles.floatingHelpBtn} activeOpacity={0.8}>
          <HelpCircle size={15} color="#FFFFFF" />
          <Text style={styles.floatingHelpText}>{q.footer.helpBtn}</Text>
        </TouchableOpacity>
      )}

      {/* Modal di Checkout Incorporato Stripe su Pagina */}
      <StripeEmbeddedCheckoutModal
        visible={isCheckoutModalVisible}
        onClose={() => setIsCheckoutModalVisible(false)}
        planId={selectedPlan}
        planName={
          selectedPlan === '1_month'
            ? q.step13.plan1Name
            : selectedPlan === '3_months'
            ? `${q.step13.plan3Name} (${q.step13.popularBadge})`
            : q.step13.plan6Name
        }
        planPrice={pricing.plans[selectedPlan].totalDisplay}
      />

      {/* Modal de Seleção de Idioma (11 Idiomas - sincronizado com todo o app) */}
      <Modal
        visible={isLangModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsLangModalVisible(false)}
      >
        <Pressable
          style={styles.loginModalOverlay}
          onPress={() => setIsLangModalVisible(false)}
        >
          <Pressable
            style={styles.langModalSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.langModalHeader}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.langModalTitle}>{q.header.selectLanguageTitle}</Text>
                <Text style={styles.langModalSub}>{q.header.selectLanguageSub}</Text>
              </View>
              <TouchableOpacity
                style={styles.langModalCloseBtn}
                onPress={() => setIsLangModalVisible(false)}
                activeOpacity={0.75}
              >
                <X size={16} color="#A1A1AA" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.langModalList} showsVerticalScrollIndicator={false}>
              {SUPPORTED_LANGUAGES.map((item, idx) => {
                const isSelected = item.code === language;
                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[
                      styles.langModalRow,
                      idx > 0 && styles.langModalRowBorder,
                      isSelected && styles.langModalRowActive,
                    ]}
                    onPress={() => handleSelectLanguage(item.code)}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.langCodePill,
                        isSelected && styles.langCodePillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.langCodeText,
                          isSelected && styles.langCodeTextActive,
                        ]}
                      >
                        {item.badge}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.langNativeName,
                          isSelected && styles.langNativeNameActive,
                        ]}
                      >
                        {item.nativeName}
                      </Text>
                      <Text style={styles.langEnglishName}>{item.englishName}</Text>
                    </View>

                    {isSelected && (
                      <View style={styles.langCheckCircle}>
                        <Check size={12} color="#FFFFFF" strokeWidth={3} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal Legal (Privacy GDPR, Termos e Cancelamento) */}
      <LegalDocumentModal
        visible={legalModalTab !== null}
        initialTab={legalModalTab || 'privacy'}
        onClose={() => setLegalModalTab(null)}
      />

      {/* Modal di Accesso / Login Rapido con Email e Password */}
      <Modal
        visible={isLoginModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsLoginModalVisible(false)}
      >
        <View style={styles.loginModalOverlay}>
          <View style={styles.loginModalCard}>
            <TouchableOpacity
              style={styles.loginCloseBtn}
              onPress={() => setIsLoginModalVisible(false)}
              activeOpacity={0.7}
            >
              <X size={18} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.loginHeaderBox}>
              <View style={styles.loginBadgePill}>
                <Lock size={12} color={Colors.primary} strokeWidth={2.5} />
                <Text style={styles.loginBadgeText}>{q.login.badge}</Text>
              </View>
              <Text style={styles.loginTitle}>{q.login.title}</Text>
              <Text style={styles.loginSubtitle}>
                {q.login.subtitle}
              </Text>
            </View>

            {loginError && (
              <View style={styles.loginErrorBox}>
                <Text style={styles.loginErrorText}>{loginError}</Text>
              </View>
            )}

            {/* Input Email */}
            <View style={styles.loginInputWrapper}>
              <Mail size={18} color="#64748B" style={styles.loginInputIcon} />
              <TextInput
                style={styles.loginInput}
                value={loginEmail}
                onChangeText={setLoginEmail}
                placeholder={q.login.emailPlaceholder}
                placeholderTextColor="#475569"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Input Password */}
            <View style={styles.loginInputWrapper}>
              <Lock size={18} color="#64748B" style={styles.loginInputIcon} />
              <TextInput
                style={[styles.loginInput, { paddingRight: 40 }]}
                value={loginPassword}
                onChangeText={setLoginPassword}
                placeholder={q.login.passwordPlaceholder}
                placeholderTextColor="#475569"
                secureTextEntry={!showLoginPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.loginEyeBtn}
                onPress={() => setShowLoginPassword(!showLoginPassword)}
                activeOpacity={0.7}
              >
                {showLoginPassword ? (
                  <EyeOff size={18} color="#64748B" />
                ) : (
                  <Eye size={18} color="#64748B" />
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.loginPrimaryBtn, loginLoading && { opacity: 0.7 }]}
              onPress={handleDirectLogin}
              disabled={loginLoading}
              activeOpacity={0.88}
            >
              {loginLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.loginPrimaryBtnText}>{q.login.submitBtn}</Text>
                  <ArrowRight size={18} color="#FFFFFF" strokeWidth={3} />
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.loginSecondaryBtn}
              onPress={handleStartActivation}
              activeOpacity={0.8}
            >
              <Text style={styles.loginSecondaryBtnText}>{q.login.createAccountBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
    backgroundColor: '#0A0A0B',
    position: 'relative',
    minHeight: '100%' as any,
  },

  // ── HEADER & BARRA DE PROGRESSO ESTILO BETTERME ──
  headerContainer: {
    width: '100%',
    backgroundColor: '#0A0A0B',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    zIndex: 100,
  },
  headerBar: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    height: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
  },
  headerBarMobile: {
    height: 68,
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  headerBarOffer: {
    height: 76,
    paddingHorizontal: 24,
  },
  headerBarOfferMobile: {
    height: 68,
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  headerLeftMobile: {
    gap: 10,
    flexShrink: 1,
  },
  headerCategoryText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headerBackBtn: {
    width: Buttons.iconSize,
    height: Buttons.iconSize,
    borderRadius: 11,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBackBtnMobile: {
    width: Buttons.iconSizeMobile,
    height: Buttons.iconSizeMobile,
    borderRadius: 11,
  },
  betterMeLogoText: {
    fontSize: TypeScale.h1Mobile.fontSize,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  betterMeLogoTextMobile: {
    fontSize: TypeScale.h2.fontSize,
  },
  headerLoginBtn: {
    height: Buttons.iconSize,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLoginBtnMobile: {
    height: Buttons.iconSizeMobile,
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  headerLoginText: {
    color: '#FFFFFF',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  headerLoginTextMobile: {
    fontSize: TypeScale.caption.fontSize,
  },
  headerLangBtn: {
    height: Buttons.iconSize,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: '#18181B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  headerLangBtnMobile: {
    height: Buttons.iconSizeMobile,
    paddingHorizontal: 10,
    borderRadius: 11,
    gap: 5,
  },
  headerLangBtnText: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  // ── MODAL DE SELEÇÃO DE IDIOMA (11 IDIOMAS) ──
  langModalSheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 20,
  },
  langModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  langModalTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h2.fontSize,
    lineHeight: TypeScale.h2.lineHeight,
    fontWeight: '800',
  },
  langModalSub: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    lineHeight: TypeScale.caption.lineHeight,
    marginTop: 2,
  },
  langModalCloseBtn: {
    width: Buttons.iconSizeMobile,
    height: Buttons.iconSizeMobile,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langModalList: {
    width: '100%',
  },
  langModalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 13,
    gap: 12,
  },
  langModalRowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  langModalRowActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.09)',
  },
  langCodePill: {
    width: 34,
    height: 26,
    borderRadius: Radii.xs,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langCodePillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  langCodeText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
  },
  langCodeTextActive: {
    color: '#FFFFFF',
  },
  langNativeName: {
    color: '#FFFFFF',
    fontSize: TypeScale.body.fontSize,
    fontWeight: '700',
  },
  langNativeNameActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  langEnglishName: {
    color: '#71717A',
    fontSize: TypeScale.caption.fontSize,
  },
  langCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: Radii.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── MODAL DI ACCESSO RAPIDO ──
  loginModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 10, 11, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  loginModalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 24,
    shadowColor: '#E61E2A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.1,
    shadowRadius: 32,
    elevation: 20,
    position: 'relative',
  },
  loginCloseBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: Buttons.iconSizeMobile,
    height: Buttons.iconSizeMobile,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  loginHeaderBox: {
    alignItems: 'center',
    marginBottom: 20,
  },
  loginBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.xs,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    marginBottom: 10,
  },
  loginBadgeText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  loginTitle: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h2.fontSize,
    lineHeight: TypeScale.h2.lineHeight,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
    textAlign: 'center',
  },
  loginSubtitle: {
    fontSize: TypeScale.caption.fontSize,
    color: '#A1A1AA',
    textAlign: 'center',
    lineHeight: TypeScale.caption.lineHeight,
  },
  loginInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111114',
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 16,
  },
  loginInputIcon: {
    marginRight: 10,
  },
  loginInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: TypeScale.body.fontSize,
    height: '100%',
  },
  loginErrorBox: {
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  loginErrorText: {
    color: '#EF4444',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '600',
    textAlign: 'center',
  },
  loginEyeBtn: {
    padding: 6,
  },
  loginPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    height: Buttons.primaryHeight,
    borderRadius: Buttons.primaryRadius,
    marginBottom: 12,
  },
  loginPrimaryBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: Buttons.primaryFontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  loginSecondaryBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  loginSecondaryBtnText: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '600',
  },
  segmentedProgressBarContainer: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingBottom: 8,
    gap: 7,
  },
  segmentedProgressBarContainerMobile: {
    paddingHorizontal: 20,
    paddingBottom: 8,
    gap: 6,
  },
  mobileCategoryBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  mobileCategoryText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  mobileStepCounterText: {
    fontFamily: Fonts.mono,
    color: '#71717A',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  segmentTrack: {
    flex: 1,
    height: 4.5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: Radii.xs,
    overflow: 'hidden',
  },
  segmentFill: {
    height: '100%',
    backgroundColor: '#E61E2A',
    borderRadius: Radii.xs,
  },

  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  scrollContainerMobile: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
  },
  stepContainer: {
    width: '100%',
    maxWidth: 1240,
    alignItems: 'center',
  },

  // ── BADGE IA & TECNOLOGIA NO TOPO ──
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: Radii.xs,
    marginBottom: 14,
    alignSelf: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  aiBadgeText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },

  // ── TÍTULOS CENTRALIZADOS PADRONIZADOS VERTICAM ──
  mainTitle: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h1Desktop.fontSize,
    lineHeight: TypeScale.h1Desktop.lineHeight,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 8,
    textTransform: 'none',
    maxWidth: 680,
  },
  mainTitleMobile: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h1Mobile.fontSize,
    lineHeight: TypeScale.h1Mobile.lineHeight,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 6,
    textTransform: 'none',
  },
  mainSubtitle: {
    fontSize: TypeScale.bodyLg.fontSize,
    lineHeight: TypeScale.bodyLg.lineHeight,
    fontWeight: '400',
    color: '#A1A1AA',
    letterSpacing: 0,
    textAlign: 'center',
    textTransform: 'none',
    marginBottom: 20,
    maxWidth: 560,
  },
  mainSubtitleMobile: {
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
    letterSpacing: 0,
    marginBottom: 16,
    textTransform: 'none',
  },

  // ── STEP 0: IMMAGINE DI TRASFORMAZIONE ELEVAZIONE (800x800 -> 1:1) ──
  proofImageCard: {
    width: '100%',
    maxWidth: Media.heroSquareMaxDesktop,
    aspectRatio: 1,
    backgroundColor: '#111114',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: Radii.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
    elevation: 8,
  },
  proofImageCardMobile: {
    maxWidth: Media.heroSquareMaxMobile,
    marginBottom: 18,
  },
  proofImage: {
    width: '100%',
    height: '100%',
  },
  proofBadgesOverlay: {
    position: 'absolute',
    top: '5.5%',
    left: 0,
    right: 0,
    height: '11%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  proofBadgeHalf: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofBadgePill: {
    minWidth: '50%',
    height: '100%',
    paddingHorizontal: 14,
    borderRadius: Radii.sm,
    backgroundColor: '#0A0A0B',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofBadgeBefore: {
    borderColor: 'rgba(212, 175, 55, 0.72)',
  },
  proofBadgeAfter: {
    borderColor: 'rgba(16, 185, 129, 0.85)',
  },
  proofBadgeText: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.body.fontSize,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },

  // ── BOTÃO COMEÇAR (PADRÃO TÉCNICO VERTICAM: 54px / radius 14 / 15px Bold) ──
  startPillButton: {
    width: '100%',
    maxWidth: Buttons.primaryMaxWidth,
    height: Buttons.primaryHeight,
    backgroundColor: '#E61E2A',
    borderRadius: Buttons.primaryRadius,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  startPillButtonText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: Buttons.primaryFontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  startArrowCircle: {
    width: 26,
    height: 26,
    borderRadius: Radii.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  startFootnote: {
    color: '#71717A',
    fontSize: TypeScale.caption.fontSize,
    lineHeight: TypeScale.caption.lineHeight,
    fontWeight: '600',
    textAlign: 'center',
  },

  // ── GRID DE CARDS PADRONIZADO (2 COLUNAS NO MOBILE EM TODOS OS STEPS DE FOTO) ──
  cardsGrid: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardsGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'center',
    gap: 16,
  },
  cardsGrid5Desktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    width: '100%',
    maxWidth: 720,
  },
  cardsGrid6Desktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    width: '100%',
    maxWidth: 700,
  },
  cardsGridMobile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 440,
  },

  // ── CARD COM FOTO 1:1 & BARRA TÉCNICA PADRONIZADA ──
  betterMeCard: {
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    position: 'relative',
    justifyContent: 'space-between',
    padding: 8,
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
  },
  betterMeCardDesktop: {
    width: Media.photoCardWidthDesktop,
  },
  betterMeCardMobile: {
    width: '48%',
    maxWidth: 214,
    padding: 8,
    gap: 8,
    borderRadius: Radii.lg,
  },
  betterMeCardSelected: {
    borderColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
  },
  cardImageContainer: {
    width: '100%',
    aspectRatio: Media.photoCardPhotoAspect,
    borderRadius: Radii.sm,
    overflow: 'hidden',
    backgroundColor: '#111114',
  },
  cardImageContainerMobile: {
    borderRadius: Radii.sm,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },

  // ── BARRA DE SELEÇÃO TÉCNICA INFERIOR DO CARD ──
  cardBottomPill: {
    height: 46,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: Radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  cardBottomPillMobile: {
    height: 48,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
  },
  cardBottomPillSelected: {
    backgroundColor: '#E61E2A',
    borderWidth: 1.5,
    borderColor: '#E61E2A',
  },
  cardPillText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.bodyLg.fontSize,
    fontWeight: '800',
    flex: 1,
    marginRight: 4,
  },
  cardPillTextMobile: {
    fontSize: TypeScale.body.fontSize,
    fontWeight: '800',
  },
  cardPillTextMobileCompact: {
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardArrowCircle: {
    width: 24,
    height: 24,
    borderRadius: Radii.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardArrowCircleMobile: {
    width: 20,
    height: 20,
    borderRadius: Radii.xs,
  },

  // ── STEP 4: RULER & JUMPING ATHLETE STAGE ──
  rulerScreenLayout: {
    width: '100%',
    maxWidth: 860,
    flexDirection: 'column',
    gap: 10,
    marginBottom: 12,
  },
  rulerScreenLayoutDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 24,
    marginBottom: 20,
  },
  rulerControlsCard: {
    width: '100%',
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
  },
  rulerControlsCardDesktop: {
    flex: 1,
    padding: 24,
    borderRadius: Radii.lg,
    minHeight: 400,
    justifyContent: 'space-between',
  },
  rulerCardSubtitle: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  rulerHeroNumberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 8,
  },
  rulerStepBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    backgroundColor: '#27272A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rulerHeroValueBox: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: '#0A0A0B',
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: Radii.sm,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  rulerHeroPlus: {
    fontFamily: Fonts.display,
    color: Colors.primary,
    fontSize: TypeScale.h2.fontSize,
    fontWeight: '900',
    marginRight: 2,
  },
  rulerHeroDigits: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.heroMetric.fontSize,
    lineHeight: TypeScale.heroMetric.lineHeight,
    fontWeight: '900',
    minWidth: 48,
    textAlign: 'center',
  },
  rulerHeroUnit: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.h2.fontSize,
    fontWeight: '800',
    marginLeft: 4,
  },
  rulerLevelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: Radii.xs,
    marginBottom: 8,
  },
  rulerLevelText: {
    color: Colors.primary,
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '700',
  },
  rulerBoxContainer: {
    width: '100%',
    height: 54,
    backgroundColor: '#111114',
    borderRadius: Radii.sm,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 2,
  },
  rulerBoxContainerDesktop: {
    cursor: 'grab' as any,
    userSelect: 'none' as any,
  },
  rulerPointerMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 2.5,
    marginLeft: -1.25,
    backgroundColor: Colors.primary,
    zIndex: 10,
    borderRadius: Radii.xs,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  rulerScrollContent: {
    alignItems: 'center',
  },
  rulerTickCol: {
    width: 14,
    alignItems: 'center',
    justifyContent: 'flex-start',
    height: 44,
  },
  rulerTickLine: {
    width: 1.5,
    backgroundColor: '#444444',
  },
  rulerTickMinor: {
    height: 10,
  },
  rulerTickMajor: {
    height: 18,
    backgroundColor: '#AAAAAA',
    width: 2,
  },
  rulerTickActive: {
    backgroundColor: Colors.primary,
    width: 2.5,
    height: 22,
  },
  rulerTickText: {
    fontFamily: Fonts.mono,
    color: '#777777',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    marginTop: 2,
  },
  rulerTickTextActive: {
    color: Colors.primary,
    fontWeight: '900',
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    marginBottom: 2,
  },
  quickChip: {
    backgroundColor: '#18181B',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: Radii.xs,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  quickChipActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.15)',
    borderColor: Colors.primary,
  },
  quickChipText: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '700',
  },
  quickChipTextActive: {
    color: Colors.primary,
    fontWeight: '900',
  },

  // ── PALCO DO ATLETA (405x928 -> ratio 0.44) ──
  athleteStageCard: {
    width: '100%',
    backgroundColor: '#111114',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    position: 'relative',
    overflow: 'hidden',
    height: 244,
    minHeight: 244,
    alignItems: 'center',
  },
  athleteStageCardDesktop: {
    flex: 1,
    height: 400,
    minHeight: 400,
    borderRadius: Radii.lg,
  },
  stageCourtBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  stageVolleyNetLine: {
    position: 'absolute',
    top: 40,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  stageVolleyAntenna: {
    position: 'absolute',
    top: 15,
    right: 25,
    width: 2,
    height: 50,
    backgroundColor: 'rgba(255, 23, 68, 0.4)',
  },
  athleteFigureWrapper: {
    position: 'absolute',
    alignSelf: 'center',
    width: 104,
    height: 238,
    zIndex: 5,
  },
  athleteFigureWrapperMobile: {
    width: 72,
    height: 164,
  },
  athleteFigureImage: {
    width: '100%',
    height: '100%',
  },
  feetElevationMarker: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 6,
  },
  feetElevationLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#00E676',
    borderStyle: 'dashed',
  },
  feetElevationBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#00E676',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: Radii.xs,
    marginLeft: 6,
  },
  feetElevationBadgeText: {
    fontFamily: Fonts.mono,
    color: '#00E676',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
  },
  measurementArrowTrack: {
    position: 'absolute',
    left: 36,
    width: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 6,
  },
  measurementArrowTrackMobile: {
    left: 18,
  },
  arrowTopHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderBottomWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FFD700',
  },
  arrowShaft: {
    width: 2,
    flex: 1,
    backgroundColor: '#FFD700',
  },
  arrowBottomHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFD700',
  },
  groundBaseContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 40,
    justifyContent: 'flex-end',
    zIndex: 4,
  },
  groundBaseContainerMobile: {
    height: 32,
  },
  groundRedLine: {
    height: 2,
    backgroundColor: '#E61E2A',
    width: '100%',
  },
  groundFloorBar: {
    height: 38,
    backgroundColor: '#1E140F',
    borderTopWidth: 1,
    borderTopColor: '#3E2723',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groundFloorBarMobile: {
    height: 30,
  },
  groundFloorText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  groundFloorTextMobile: {
    fontSize: TypeScale.micro.fontSize,
    letterSpacing: 0.6,
  },

  // ── ESTILOS DAS NOVAS OPÇÕES EM LISTA / CARDS HORIZONTAIS ──
  optionsListWrap: {
    width: '100%',
    maxWidth: 580,
    gap: 12,
  },
  choiceRowCard: {
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    padding: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  choiceRowCardHighlight: {
    borderColor: 'rgba(230, 30, 42, 0.35)',
    backgroundColor: 'rgba(230, 30, 42, 0.03)',
  },
  choiceRowCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
  },
  choiceRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  choiceBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: Radii.xs,
  },
  choiceBadgeHighlight: {
    backgroundColor: 'rgba(230, 30, 42, 0.2)',
  },
  choiceBadgeText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  choiceBadgeTextHighlight: {
    color: Colors.primary,
  },
  choiceRowTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h2.fontSize,
    lineHeight: TypeScale.h2.lineHeight,
    fontWeight: '800',
    marginBottom: 4,
  },
  choiceRowDesc: {
    color: '#A1A1AA',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
  },

  // ── STEP 5 (4/1): TEMPO STIMATO & CASO STUDIO (LAYOUT CLEAN) ──
  projectionScreenLayout: {
    width: '100%',
    maxWidth: 960,
    flexDirection: 'column',
    gap: 16,
    marginBottom: 16,
  },
  projectionScreenLayoutDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 36,
    marginBottom: 20,
  },
  projectionTextCol: {
    width: '100%',
  },
  projectionTextColDesktop: {
    flex: 1.1,
    maxWidth: 460,
  },
  cleanHeaderGoalLabel: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 4,
  },
  cleanHeroTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h1Mobile.fontSize,
    lineHeight: TypeScale.h1Mobile.lineHeight,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  cleanHeroTitleDesktop: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h1Desktop.fontSize,
    lineHeight: TypeScale.h1Desktop.lineHeight,
    marginBottom: 16,
  },
  heroTimeCard: {
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    padding: 16,
    marginBottom: 12,
    shadowColor: '#E61E2A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
  },
  heroTimeCardLabel: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  heroTimeDigitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  heroTimeDigitsText: {
    fontFamily: Fonts.display,
    color: Colors.primary,
    fontSize: TypeScale.h1Mobile.fontSize,
    lineHeight: TypeScale.h1Mobile.lineHeight,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroTimeWeeksSub: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '600',
  },
  heroTimeDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 8,
  },
  heroTimeDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroTimeDateText: {
    color: '#D4D4D8',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '500',
  },
  cleanFooterInsight: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '500',
    lineHeight: TypeScale.caption.lineHeight,
  },

  // Coluna Direita (Prova Social Clean com Foto 16:9 sem corte)
  proofCardWrapper: {
    width: '100%',
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    padding: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  proofCardWrapperDesktop: {
    flex: 1,
    maxWidth: 440,
    padding: 16,
    borderRadius: Radii.lg,
  },
  cleanProofHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  proofAthleteInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  proofAvatarCircle: {
    width: 32,
    height: 32,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
  },
  proofAthleteName: {
    color: '#FFFFFF',
    fontSize: TypeScale.body.fontSize,
    fontWeight: '700',
  },
  proofAthleteRole: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '600',
  },
  proofResultBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: Radii.xs,
    paddingVertical: 3,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  proofResultBadgeText: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
  },
  proofResultBadgeSub: {
    fontFamily: Fonts.mono,
    color: '#A7F3D0',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '600',
  },
  cleanProofImageWrapper: {
    width: '100%',
    aspectRatio: Media.comparisonAspect,
    borderRadius: Radii.sm,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0A0A0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofCardImage: {
    width: '100%',
    height: '100%',
  },
  proofOverlayBadgeLeft: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(10, 10, 11, 0.82)',
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: Radii.xs,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  proofOverlayText: {
    fontFamily: Fonts.mono,
    color: '#E4E4E7',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
  },
  proofOverlayBadgeRight: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(10, 10, 11, 0.86)',
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: Radii.xs,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  proofOverlayTextGreen: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
  },

  // ── MULTI-SELECT INSTRUCTION (STEP 6) ──
  multiSelectInstruction: {
    fontSize: TypeScale.body.fontSize,
    color: '#A1A1AA',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    fontWeight: '500',
  },

  // ── PERSONAS CARD (STEP 6) ──
  personaChoiceCard: {
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
  },
  personaChoiceCardSelected: {
    backgroundColor: '#18181B',
    borderColor: Colors.primary,
  },
  personaIconContainer: {
    width: 40,
    height: 40,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  personaIconContainerSelected: {
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
  },
  personaCardTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: TypeScale.bodyLg.fontSize,
    fontWeight: '600',
    lineHeight: TypeScale.bodyLg.lineHeight,
    marginRight: 12,
  },
  personaCardTitleSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  personaCheckbox: {
    width: 24,
    height: 24,
    borderRadius: Radii.xs,
    borderWidth: 1.8,
    borderColor: '#52525B',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  personaCheckboxActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },

  // ── BARRA FLUTUANTE INFERIORE (PADRÃO TÉCNICO VERTICAM: 54px / radius 14 / 15px Bold) ──
  floatingBottomBarContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 12,
    paddingBottom: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 10, 11, 0.94)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    zIndex: 999,
  },
  betterMeFloatingBtn: {
    backgroundColor: '#E61E2A',
    borderRadius: Buttons.primaryRadius,
    height: Buttons.primaryHeight,
    width: '100%',
    maxWidth: Buttons.primaryMaxWidth,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
  betterMeFloatingBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: Buttons.primaryFontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  // ── SOLUZIONE & SCIENZA (STEP 7: STILE BETTERME DUAL-PANE) ──
  solutionScreenContainer: {
    width: '100%',
    maxWidth: 1040,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  solutionSplitLayout: {
    width: '100%',
    flexDirection: 'column',
    gap: 28,
    alignItems: 'stretch',
    marginTop: 40,
    paddingTop: 36,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  solutionSplitLayoutRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 36,
  },
  solutionLeftCol: {
    flex: 1,
    alignItems: 'flex-start',
  },
  solutionLeftColDesktop: {
    maxWidth: 520,
  },
  solutionAiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: Radii.xs,
    marginBottom: 14,
  },
  solutionAiBadgeText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  solutionHeadline: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h1Desktop.fontSize,
    fontWeight: '800',
    lineHeight: TypeScale.h1Desktop.lineHeight,
    letterSpacing: -0.4,
    marginBottom: 20,
    textAlign: 'left',
  },
  solutionPointsList: {
    width: '100%',
    gap: 12,
  },
  solutionPointCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: Radii.lg,
    padding: 16,
  },
  solutionPointIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  solutionPointContent: {
    flex: 1,
  },
  solutionPointTitle: {
    color: '#FFFFFF',
    fontSize: TypeScale.bodyLg.fontSize,
    lineHeight: TypeScale.bodyLg.lineHeight,
    fontWeight: '800',
    marginBottom: 4,
  },
  solutionPointDesc: {
    color: '#A1A1AA',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
  },
  boldWhite: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // ── COLONNA DESTRA: DASHBOARD & COMPARATIVO ──
  solutionRightCol: {
    width: '100%',
  },
  solutionRightColDesktop: {
    flex: 1,
    maxWidth: 480,
  },
  techDashboardCard: {
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    padding: 18,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  techCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  techStatusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  greenPulseDot: {
    width: 8,
    height: 8,
    borderRadius: Radii.full,
    backgroundColor: Colors.accentGreen,
  },
  techStatusText: {
    fontFamily: Fonts.mono,
    color: Colors.accentGreen,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  techAccuracyBadge: {
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.xs,
  },
  techAccuracyText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  techMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  techMetricBox: {
    alignItems: 'center',
    flex: 1,
  },
  techMetricVal: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h2.fontSize,
    fontWeight: '800',
    marginBottom: 2,
  },
  techMetricLbl: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '600',
  },
  techMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  compareSection: {
    paddingTop: 14,
  },
  compareSectionTitle: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
  },
  compareTable: {
    backgroundColor: '#0A0A0B',
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
  },
  compareTableRow: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  compareFeatureName: {
    color: '#FFFFFF',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    marginBottom: 6,
  },
  compareColsWrap: {
    flexDirection: 'column',
    gap: 6,
  },
  compareColOld: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    opacity: 0.65,
  },
  compareColOldText: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
  },
  compareColNew: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compareColNewText: {
    color: Colors.accentGreen,
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '700',
  },
  techCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  techCardFooterText: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '600',
    textAlign: 'center',
  },

  // ── SEZIONE SMARTPHONE COL SALTO IN ALTO (STEP 7 - 583x1173 -> 1:2) ──
  solutionPhoneSection: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 10,
  },
  solutionSubHeaderPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: Radii.xs,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  solutionSubHeaderPillText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  solutionSubHeadline: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h1Mobile.fontSize,
    fontWeight: '800',
    lineHeight: TypeScale.h1Mobile.lineHeight,
    letterSpacing: -0.3,
    marginBottom: 16,
    textAlign: 'left',
  },
  solutionPhoneHeader: {
    alignItems: 'center',
    maxWidth: 640,
    marginBottom: 20,
    gap: 6,
  },
  solutionPhonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: Radii.xs,
    marginBottom: 4,
  },
  solutionPhonePillText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  solutionPhoneTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h1Desktop.fontSize,
    lineHeight: TypeScale.h1Desktop.lineHeight,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  solutionPhoneSubtitle: {
    color: '#A1A1AA',
    fontSize: TypeScale.bodyLg.fontSize,
    lineHeight: TypeScale.bodyLg.lineHeight,
    textAlign: 'center',
  },
  solutionPhoneDisplayWrapper: {
    width: '100%',
    maxWidth: 480,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: 8,
    marginBottom: 8,
  },
  solutionPhoneGlowBlob: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: Radii.full,
    backgroundColor: 'rgba(230, 30, 42, 0.15)',
    filter: 'blur(60px)' as any,
    alignSelf: 'center',
  },
  solutionPhoneImage: {
    width: Media.phoneShowcaseDesktop.width,
    height: Media.phoneShowcaseDesktop.height,
    alignSelf: 'center',
  },
  solutionPhoneImageMobile: {
    width: Media.phoneShowcaseMobile.width,
    height: Media.phoneShowcaseMobile.height,
  },
  floatingTelemetryBadge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(24, 24, 27, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: Radii.sm,
    zIndex: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  floatingBadgeLeft: {
    left: 8,
    top: 76,
  },
  floatingBadgeLeftMobile: {
    left: 2,
    top: 52,
  },
  floatingBadgeRight: {
    right: 8,
    top: 220,
    borderColor: 'rgba(230, 30, 42, 0.35)',
  },
  floatingBadgeRightMobile: {
    right: 2,
    top: 184,
  },
  telemetryDotGreen: {
    width: 8,
    height: 8,
    borderRadius: Radii.full,
    backgroundColor: '#10B981',
  },
  telemetryBadgeLabel: {
    fontFamily: Fonts.mono,
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    color: '#A1A1AA',
    letterSpacing: 0.5,
  },
  telemetryBadgeVal: {
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 1,
  },
  telemetryBadgeValCyan: {
    fontFamily: Fonts.mono,
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    color: Colors.primary,
    marginTop: 1,
  },

  // ── TRANSIZIONE BIOMETRICA (STEP 8 / 6-1) ──
  transitionCard: {
    width: '100%',
    maxWidth: 580,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(230, 30, 42, 0.25)',
  },
  transitionIconRing: {
    width: 68,
    height: 68,
    borderRadius: Radii.lg,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  transitionTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h1Desktop.fontSize,
    lineHeight: TypeScale.h1Desktop.lineHeight,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  transitionSubtitle: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    letterSpacing: 0.8,
    textAlign: 'center',
    marginBottom: 14,
  },
  transitionBody: {
    color: '#D4D4D8',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
    textAlign: 'center',
    marginBottom: 20,
  },
  transitionCheckList: {
    width: '100%',
    gap: 10,
    marginBottom: 8,
    backgroundColor: '#111114',
    padding: 16,
    borderRadius: Radii.md,
  },
  checkListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkListText: {
    color: '#FFFFFF',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
    fontWeight: '700',
    flex: 1,
  },

  // ── BIOMETRIC INPUT CARD (STEPS 10 & 11) ──
  biometricInputCard: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  biometricCardLabel: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 18,
  },
  biometricStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginBottom: 22,
    width: '100%',
  },
  biometricStepBtn: {
    width: Buttons.stepperSize,
    height: Buttons.stepperSize,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  biometricInputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111114',
    borderWidth: 1.5,
    borderColor: 'rgba(230, 30, 42, 0.4)',
    borderRadius: Radii.md,
    paddingHorizontal: 18,
    height: 62,
    minWidth: 156,
    maxWidth: 190,
  },
  biometricNumberInput: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.heroMetric.fontSize,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    minWidth: 64,
    maxWidth: 84,
    padding: 0,
    margin: 0,
  },
  biometricUnitLabel: {
    fontFamily: Fonts.mono,
    fontSize: TypeScale.h2.fontSize,
    fontWeight: '800',
    color: Colors.primary,
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  biometricInsightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.2)',
    borderRadius: Radii.md,
    padding: 14,
  },
  biometricInsightText: {
    color: '#D4D4D8',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
    flex: 1,
  },
  reachEstimateBox: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    borderRadius: Radii.md,
    padding: 14,
    alignItems: 'center',
  },
  reachEstimateText: {
    color: '#D4D4D8',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
    flex: 1,
  },
  continuePillBtn: {
    width: '100%',
    maxWidth: Buttons.primaryMaxWidth,
    alignSelf: 'center',
    height: Buttons.primaryHeight,
    paddingHorizontal: 20,
    backgroundColor: '#E61E2A',
    borderRadius: Buttons.primaryRadius,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  continuePillText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: Buttons.primaryFontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  // ── BETTERME STEP 12: LOADER BIOMECCANICO ──
  betterMeLoaderWrapper: {
    width: '100%',
    maxWidth: 580,
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 12,
  },
  circularLoaderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingVertical: 10,
  },
  circleSvgWrapper: {
    width: 140,
    height: 140,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  circleCenterPercentBox: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCenterPercentText: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.heroMetric.fontSize,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  loaderStatusMessage: {
    fontSize: TypeScale.bodyLg.fontSize,
    color: '#FFFFFF',
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: TypeScale.bodyLg.lineHeight,
    minHeight: 42,
  },
  loaderDividerLine: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 28,
  },
  loaderSocialProofSection: {
    width: '100%',
    alignItems: 'center',
  },
  loaderSocialCount: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.heroMetric.fontSize,
    lineHeight: TypeScale.heroMetric.lineHeight,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 6,
  },
  loaderSocialSub: {
    fontSize: TypeScale.bodyLg.fontSize,
    lineHeight: TypeScale.bodyLg.lineHeight,
    color: '#A1A1AA',
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 24,
  },
  loaderTestimonialCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  loaderTestimonialHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  trustpilotStarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trustpilotStarBox: {
    width: 20,
    height: 20,
    borderRadius: Radii.xs,
    backgroundColor: '#00B67A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderAuthorName: {
    fontSize: TypeScale.body.fontSize,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  loaderReviewHeadline: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h2.fontSize,
    lineHeight: TypeScale.h2.lineHeight,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  loaderReviewBody: {
    fontSize: TypeScale.body.fontSize,
    color: '#D4D4D8',
    lineHeight: TypeScale.body.lineHeight,
  },

  // ── HEADER OFFERTA (STEP 13 - PADRÃO TÉCNICO) ──
  headerOfferTimerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.28)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  headerOfferTimerBoxMobile: {
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  headerOfferTimerLabel: {
    color: '#E4E4E7',
    fontSize: TypeScale.body.fontSize,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  betterMeTimerWidget: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
  },
  betterMeTimerWidgetMobile: {
    gap: 3,
  },
  timerDigitUnitCol: {
    alignItems: 'center',
    minWidth: 38,
  },
  timerDigitUnitColMobile: {
    minWidth: 30,
  },
  betterMeTimerDigits: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 32,
    letterSpacing: 0.5,
  },
  betterMeTimerDigitsMobile: {
    fontSize: 24,
    lineHeight: 26,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  betterMeTimerColon: {
    color: '#E61E2A',
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 30,
    marginHorizontal: 1,
  },
  betterMeTimerColonMobile: {
    fontSize: 22,
    lineHeight: 24,
    marginHorizontal: 0,
  },
  betterMeTimerUnitText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  betterMeTimerUnitTextMobile: {
    fontSize: 9,
    marginTop: 0,
  },
  headerOfferCtaBtn: {
    height: 44,
    backgroundColor: '#E61E2A',
    borderRadius: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerOfferCtaBtnMobile: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 11,
  },
  headerOfferCtaText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.body.fontSize,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  headerOfferCtaTextMobile: {
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  // ── STEP 13: OFFERTA PADRONIZADA VERTICAM ──
  offerPageWrapper: {
    width: '100%',
    maxWidth: 1040,
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 8,
  },
  offerHeadline: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h1Mobile.fontSize,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 18,
    maxWidth: 620,
    lineHeight: TypeScale.h1Mobile.lineHeight,
  },
  offerHeadlineDesktop: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h1Desktop.fontSize,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 22,
    lineHeight: TypeScale.h1Desktop.lineHeight,
  },
  offerComparisonCard: {
    width: '100%',
    maxWidth: 680,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    marginBottom: 32,
  },
  offerComparisonCardMobile: {
    borderRadius: Radii.lg,
    marginBottom: 24,
  },
  offerComparisonTabsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  offerTabHalf: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  offerTabLabel: {
    fontSize: TypeScale.body.fontSize,
    fontWeight: '800',
    color: '#A1A1AA',
    letterSpacing: 0.4,
  },
  offerTabDividerVertical: {
    width: 1,
    height: '60%',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  offerAthleteImageWrap: {
    width: '100%',
    aspectRatio: Media.comparisonAspect,
    backgroundColor: '#111114',
    overflow: 'hidden',
  },
  offerAthleteImage: {
    width: '100%',
    height: '100%',
  },
  offerMetricsComparisonRow: {
    flexDirection: 'row',
    padding: 18,
    backgroundColor: '#111114',
  },
  offerMetricsComparisonRowMobile: {
    padding: 14,
  },
  offerMetricCol: {
    flex: 1,
  },
  offerMetricColDivider: {
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 14,
  },
  offerMetricCategory: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '700',
    marginBottom: 3,
  },
  offerMetricValue: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.bodyLg.fontSize,
    fontWeight: '800',
    marginBottom: 6,
  },
  offerLevelBarRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  offerLevelSegment: {
    flex: 1,
    height: 4,
    borderRadius: Radii.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  offerLevelSegmentActive: {
    backgroundColor: '#FFFFFF',
  },
  offerLevelSegmentActiveCream: {
    backgroundColor: '#E61E2A',
  },

  // ── SEZIONE PREZZI & PIANI ──
  offerPricingSection: {
    width: '100%',
    maxWidth: 1040,
    alignItems: 'center',
    marginBottom: 40,
  },
  offerSectionTitle: {
    fontFamily: Fonts.display,
    fontSize: TypeScale.h1Desktop.fontSize,
    lineHeight: TypeScale.h1Desktop.lineHeight,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: 20,
  },

  // Grid Planos
  pricingCardsGrid: {
    width: '100%',
    maxWidth: 1000,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 14,
    marginBottom: 24,
  },
  pricingCardsGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  pricingCardItem: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    paddingVertical: 22,
    paddingHorizontal: 18,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
    justifyContent: 'space-between',
    minHeight: 260,
  },
  pricingCardItemDesktop: {
    flex: 1,
    minWidth: 260,
    maxWidth: 310,
  },
  cardTopContent: {
    width: '100%',
  },
  cardBottomContent: {
    width: '100%',
    marginTop: 'auto',
  },
  pricingCardPopular: {
    borderColor: '#E61E2A',
    paddingTop: 34,
  },
  pricingCardItemSelected: {
    borderColor: '#E61E2A',
  },
  popularTopBadge: {
    position: 'absolute',
    top: -2,
    left: -2,
    right: -2,
    backgroundColor: '#E61E2A',
    borderTopLeftRadius: Radii.md,
    borderTopRightRadius: Radii.md,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popularTopBadgeText: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  pricingCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pricingPlanName: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.h2.fontSize,
    lineHeight: TypeScale.h2.lineHeight,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  planRadioCircle: {
    width: 22,
    height: 22,
    borderRadius: Radii.full,
    borderWidth: 1.5,
    borderColor: '#666666',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  planRadioCircleActive: {
    borderColor: '#E61E2A',
    backgroundColor: '#E61E2A',
  },
  planDurationBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: Radii.xs,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  planDurationBadgeText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  planTotalPriceText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.body.fontSize,
    fontWeight: '500',
    marginBottom: 14,
  },
  planDailyPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    marginBottom: 8,
  },
  planDailyPriceDigits: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: TypeScale.heroMetric.fontSize,
    lineHeight: TypeScale.heroMetric.lineHeight,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  planDailySubText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '600',
  },
  planGiftBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#222227',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radii.sm,
    marginTop: 12,
  },
  planGiftText: {
    color: '#D4D4D8',
    fontSize: TypeScale.caption.fontSize,
    lineHeight: TypeScale.caption.lineHeight,
    flex: 1,
  },

  offerPrimaryCtaBtn: {
    backgroundColor: '#E61E2A',
    borderRadius: Buttons.primaryRadius,
    height: Buttons.primaryHeight,
    paddingHorizontal: 20,
    width: '100%',
    maxWidth: Buttons.primaryMaxWidth,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
    marginTop: 14,
    marginBottom: 16,
  },
  offerPrimaryCtaText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: Buttons.primaryFontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  subscriptionTermsBox: {
    width: '100%',
    maxWidth: 580,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: Radii.md,
    padding: 14,
    marginBottom: 20,
  },
  subscriptionTermsText: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    lineHeight: TypeScale.caption.lineHeight,
    textAlign: 'center',
  },
  securityBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  securityBadgesRowMobile: {
    gap: 8,
    maxWidth: 340,
    paddingHorizontal: 8,
  },
  securityBadgeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  securityBadgeText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: TypeScale.micro.fontSize,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  securityBrandBadge: {
    color: '#D4D4D8',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  // ── SEZIONE: COSA INCLUDE IL TUO PIANO (SHOWCASE TELEFONI 1:2) ──
  offerWhatIncludesSection: {
    width: '100%',
    maxWidth: 1040,
    alignItems: 'center',
    marginBottom: 44,
    alignSelf: 'center',
  },
  screensShowcaseRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 16,
    marginTop: 20,
    marginBottom: 28,
  },
  mobileShowcaseContainer: {
    width: '100%',
    alignItems: 'center',
  },
  screensShowcaseScroll: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 14,
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  showcaseDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 20,
    marginTop: 4,
  },
  showcaseDot: {
    width: 6,
    height: 6,
    borderRadius: Radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  showcaseDotActive: {
    width: 20,
    height: 6,
    borderRadius: Radii.full,
    backgroundColor: Colors.primary,
  },
  showcaseDotTouchArea: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  screenMockupCard: {
    width: 180,
    alignItems: 'center',
  },
  screenMockupCardMobile: {
    width: 165,
    alignItems: 'center',
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  screenMockupCardMobileActive: {
    opacity: 1,
    transform: [{ scale: 1 }],
  },
  phoneFrameContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    backgroundColor: 'transparent',
  },
  phoneFrameHighlight: {
    zIndex: 2,
  },
  phoneGlowBlob: {
    position: 'absolute',
    top: '6%',
    bottom: '6%',
    left: '4%',
    right: '4%',
    borderRadius: Radii.full,
    backgroundColor: 'rgba(230, 30, 42, 0.45)',
    ...(Platform.OS === 'web' && {
      filter: 'blur(38px)',
    }),
    ...(Platform.OS !== 'web' && {
      shadowColor: '#E61E2A',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 40,
      backgroundColor: 'rgba(230, 30, 42, 0.18)',
    }),
  },
  phoneMockupImage: {
    width: Media.mockupDesktop.width,
    height: Media.mockupDesktop.height,
    ...(Platform.OS === 'web' && {
      filter: 'drop-shadow(0px 8px 14px rgba(0, 0, 0, 0.55))',
    }),
  },
  phoneMockupImageHighlight: {
    width: Media.mockupDesktopHighlight.width,
    height: Media.mockupDesktopHighlight.height,
    transform: [{ translateY: -6 }],
    ...(Platform.OS === 'web' && {
      filter: 'drop-shadow(0px 0px 4px rgba(230, 30, 42, 0.35))',
    }),
  },
  phoneMockupImageHighlightMobile: {
    width: Media.mockupMobileHighlight.width,
    height: Media.mockupMobileHighlight.height,
    transform: [{ translateY: -4 }],
  },
  phoneMockupImageMobile: {
    width: Media.mockupMobile.width,
    height: Media.mockupMobile.height,
  },
  mockupCardTitle: {
    color: '#FFFFFF',
    fontSize: TypeScale.body.fontSize,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: TypeScale.body.lineHeight,
    marginBottom: 4,
    minHeight: 38,
  },
  mockupCardSubtitle: {
    color: '#A1A1AA',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  showcaseBottomBanner: {
    width: '100%',
    maxWidth: 760,
    backgroundColor: '#18181B',
    borderRadius: Radii.lg,
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.28)',
    marginTop: 8,
  },
  showcaseBottomTitle: {
    color: '#FFFFFF',
    fontSize: TypeScale.bodyLg.fontSize,
    lineHeight: TypeScale.bodyLg.lineHeight,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  showcaseBottomDesc: {
    color: '#A1A1AA',
    fontSize: TypeScale.body.fontSize,
    lineHeight: TypeScale.body.lineHeight,
    textAlign: 'center',
  },

  // ── SEZIONE: RE-PITCH RISULTATI ──
  rePitchSection: {
    width: '100%',
    maxWidth: 1040,
    alignItems: 'center',
    marginTop: 10,
  },
  guaranteeFinalBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    borderRadius: Radii.md,
    padding: 16,
    width: '100%',
    maxWidth: 580,
    marginTop: 8,
  },
  guaranteeFinalTitle: {
    fontFamily: Fonts.mono,
    color: Colors.accentGreen,
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  guaranteeFinalText: {
    color: '#D4D4D8',
    fontSize: TypeScale.caption.fontSize,
    lineHeight: TypeScale.caption.lineHeight,
  },

  // ── FOOTER ──
  betterMeFooter: {
    width: '100%',
    maxWidth: 620,
    alignItems: 'center',
    marginTop: 32,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  legalDisclaimer: {
    color: '#71717A',
    fontSize: TypeScale.caption.fontSize,
    lineHeight: TypeScale.caption.lineHeight,
    textAlign: 'center',
    marginBottom: 4,
  },
  legalLink: {
    color: '#A1A1AA',
    textDecorationLine: 'underline',
  },
  readBeforeNotice: {
    color: '#71717A',
    fontSize: TypeScale.caption.fontSize,
  },
  floatingHelpBtn: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    height: Buttons.compactHeight,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: Buttons.compactRadius,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 99,
  },
  floatingHelpText: {
    color: '#FFFFFF',
    fontSize: TypeScale.caption.fontSize,
    fontWeight: '700',
  },
});
