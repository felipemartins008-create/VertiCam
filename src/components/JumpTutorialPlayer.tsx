import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Camera,
  ArrowRight,
  ChevronRight,
  Lock,
  CheckCircle2,
  Globe,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { getFlowsCopy } from '../services/i18n';

export type TutorialVideoKey = 'intro' | 'warmup' | 'cmj' | 'marking' | 'sj' | 'opl';
export type TutorialLang = 'pt' | 'it' | 'en';

interface JumpTutorialPlayerProps {
  initialTab?: TutorialVideoKey | 'setup';
  singleVideo?: TutorialVideoKey;
  onReadyToRecord?: () => void;
  ctaLabel?: string;
  requireComplete?: boolean;
  showLanguageSelector?: boolean;
  hideHeader?: boolean;
  compact?: boolean;
  /** Chamado uma vez quando o vídeo é assistido até o fim (≥ 96%). */
  onCompleted?: () => void;
  /** Esconde o botão principal até o vídeo terminar (em vez de mostrá-lo travado). */
  hideCtaUntilComplete?: boolean;
  /** Impede avançar a barra além do ponto já assistido enquanto o vídeo não foi concluído. */
  preventSkip?: boolean;
}

const LANG_OPTIONS: { code: TutorialLang; label: string }[] = [
  { code: 'pt', label: 'PT' },
  { code: 'it', label: 'IT' },
  { code: 'en', label: 'EN' },
];

const TUTORIAL_META: Record<
  TutorialLang,
  {
    tabs: Record<TutorialVideoKey, { short: string; badge: string; desc: string }>;
    nextVideoLabel: string;
    langLabel: string;
    watchToUnlock: string;
    videoCompleted: string;
    unsupportedBrowser: string;
  }
> = {
  pt: {
    tabs: {
      intro: {
        short: 'Conheça o app',
        badge: 'APRESENTAÇÃO · COMO O VERTICAM FUNCIONA',
        desc: 'Câmera, carga ótima, avaliações, controle de carga e treinos',
      },
      warmup: {
        short: '1. Aquecimento',
        badge: 'PASSO 1 · AQUECIMENTO',
        desc: '2 séries × 4 saltos a 75% do máximo + 2 min de descanso',
      },
      cmj: {
        short: '2. Salto CMJ',
        badge: 'PASSO 2 · COM CONTRAMOVIMENTO',
        desc: '3 saltos máximos com 3s de pausa entre cada (mesmo vídeo)',
      },
      marking: {
        short: '3. Marcação',
        badge: 'PASSO 3 · DECOLAGEM E POUSO',
        desc: 'Confira a IA quadro a quadro para garantir 100% de precisão',
      },
      sj: {
        short: '4. Salto SJ',
        badge: 'PASSO 4 · SEM CONTRAMOVIMENTO',
        desc: 'Agache até 90°, pausa total de 2s e exploda sem impulso',
      },
      opl: {
        short: '5. Treino OPL',
        badge: 'GUIA DO TREINO · POTÊNCIA OPL',
        desc: 'Check-in SNC, Zona Ótima (~20 cm), ajuste +2/-2 kg e corte por fadiga',
      },
    },
    nextVideoLabel: 'Próximo vídeo',
    langLabel: 'Idioma do vídeo:',
    watchToUnlock: 'Assista o vídeo até o final para continuar',
    videoCompleted: 'Vídeo concluído! Você já pode avançar.',
    unsupportedBrowser: 'Seu navegador não suporta reprodução de vídeo.',
  },
  it: {
    tabs: {
      intro: {
        short: "Scopri l'app",
        badge: 'PRESENTAZIONE · COME FUNZIONA VERTICAM',
        desc: 'Fotocamera, carico ottimale, valutazioni, controllo del carico e allenamenti',
      },
      warmup: {
        short: '1. Riscaldamento',
        badge: 'FASE 1 · RISCALDAMENTO',
        desc: '2 serie × 4 salti al 75% del massimo + 2 min di riposo',
      },
      cmj: {
        short: '2. Salto CMJ',
        badge: 'FASE 2 · CON CONTROMOVIMENTO',
        desc: '3 salti massimali con 3s di pausa tra uno e l’altro',
      },
      marking: {
        short: '3. Marcatura',
        badge: 'FASE 3 · STACCO E ATTERRAGGIO',
        desc: 'Controlla l’IA frame per frame per il 100% di precisione',
      },
      sj: {
        short: '4. Salto SJ',
        badge: 'FASE 4 · SENZA CONTROMOVIMENTO',
        desc: 'Scendi a 90°, pausa fermo 2s ed esplodi senza rimbalzo',
      },
      opl: {
        short: '5. Allenamento OPL',
        badge: 'GUIDA ALLENAMENTO · POTENZA OPL',
        desc: 'Check-in SNC, Zona Ottimale (~20 cm), carico +2/-2 kg e stop fatica',
      },
    },
    nextVideoLabel: 'Prossimo video',
    langLabel: 'Lingua video:',
    watchToUnlock: 'Guarda il video fino alla fine per continuare',
    videoCompleted: 'Video completato! Ora puoi proseguire.',
    unsupportedBrowser: 'Il tuo browser non supporta la riproduzione video.',
  },
  en: {
    tabs: {
      intro: {
        short: 'Meet the app',
        badge: 'WALKTHROUGH · HOW VERTICAM WORKS',
        desc: 'Camera, optimal load, assessments, load control and workouts',
      },
      warmup: {
        short: '1. Warm-up',
        badge: 'STEP 1 · WARM-UP',
        desc: '2 sets × 4 jumps at 75% effort + 2 min full rest',
      },
      cmj: {
        short: '2. CMJ Jump',
        badge: 'STEP 2 · COUNTERMOVEMENT JUMP',
        desc: '3 max jumps, not back-to-back (wait 3s between each)',
      },
      marking: {
        short: '3. Marking',
        badge: 'STEP 3 · TAKEOFF & LANDING',
        desc: 'Check the AI frame by frame for 100% human accuracy',
      },
      sj: {
        short: '4. Squat Jump',
        badge: 'STEP 4 · SQUAT JUMP (NO DIP)',
        desc: 'Squat to 90°, 2s dead pause, explode with zero dip',
      },
      opl: {
        short: '5. OPL Workout',
        badge: 'WORKOUT GUIDE · OPL POWER',
        desc: 'CNS Check-in, Optimum Zone (~8 in), load +5/-5 lb & fatigue cutoff',
      },
    },
    nextVideoLabel: 'Next video',
    langLabel: 'Video language:',
    watchToUnlock: 'Watch the full video to continue',
    videoCompleted: 'Video completed! You can continue now.',
    unsupportedBrowser: 'Your browser does not support video playback.',
  },
};

const TAB_ORDER: TutorialVideoKey[] = ['warmup', 'cmj', 'marking', 'sj'];

function resolveTutorialLang(language: string): TutorialLang {
  if (language === 'pt' || language === 'it' || language === 'en') {
    return language;
  }
  return 'en';
}

function normalizeInitialTab(tab?: TutorialVideoKey | 'setup'): TutorialVideoKey {
  if (!tab || tab === 'setup') return 'warmup';
  return tab;
}

const STALL_COPY: Record<string, { title: string; body: string; how: string; skip: string; steps: string }> = {
  pt: { title: "O vídeo travou", body: "O iPhone está com uma falha que trava vídeos nos apps da tela inicial. Para assistir, reinicie o celular e abra o VertiCam de novo.", how: "Como reiniciar", skip: "Continuar sem o vídeo", steps: "1. Segure o botão lateral e um dos botões de volume até aparecer o controle deslizante.\n2. Arraste para desligar.\n3. Espere 30 segundos e segure o botão lateral até aparecer a maçã.\n4. Abra o VertiCam pela tela inicial." },
  it: { title: "Il video si è bloccato", body: "L’iPhone ha un problema che blocca i video nelle app della schermata Home. Per guardarlo, riavvia il telefono e riapri VertiCam.", how: "Come riavviare", skip: "Continua senza video", steps: "1. Tieni premuti il tasto laterale e uno dei tasti volume finché compare il cursore.\n2. Trascinalo per spegnere.\n3. Aspetta 30 secondi e tieni premuto il tasto laterale finché compare la mela.\n4. Apri VertiCam dalla schermata Home." },
  en: { title: "The video froze", body: "iPhone has a bug that freezes videos in Home Screen apps. To watch it, restart your phone and open VertiCam again.", how: "How to restart", skip: "Continue without the video", steps: "1. Press and hold the side button and either volume button until the slider appears.\n2. Drag it to power off.\n3. Wait 30 seconds, then hold the side button until the Apple logo appears.\n4. Open VertiCam from your Home Screen." },
  es: { title: "El video se trabó", body: "El iPhone tiene una falla que traba los videos en las apps de la pantalla de inicio. Para verlo, reinicia el teléfono y vuelve a abrir VertiCam.", how: "Cómo reiniciar", skip: "Continuar sin el video", steps: "1. Mantén pulsados el botón lateral y uno de volumen hasta que aparezca el control deslizante.\n2. Deslízalo para apagar.\n3. Espera 30 segundos y mantén pulsado el botón lateral hasta ver la manzana.\n4. Abre VertiCam desde la pantalla de inicio." },
  fr: { title: "La vidéo est bloquée", body: "L’iPhone a un bug qui bloque les vidéos dans les apps de l’écran d’accueil. Pour la regarder, redémarrez le téléphone et rouvrez VertiCam.", how: "Comment redémarrer", skip: "Continuer sans la vidéo", steps: "1. Maintenez le bouton latéral et un bouton de volume jusqu’à l’apparition du curseur.\n2. Faites-le glisser pour éteindre.\n3. Attendez 30 secondes puis maintenez le bouton latéral jusqu’à la pomme.\n4. Ouvrez VertiCam depuis l’écran d’accueil." },
  de: { title: "Das Video hängt", body: "Das iPhone hat einen Fehler, der Videos in Home-Bildschirm-Apps einfrieren lässt. Starte das Handy neu und öffne VertiCam erneut, um es anzusehen.", how: "So startest du neu", skip: "Ohne Video weiter", steps: "1. Halte die Seitentaste und eine Lautstärketaste gedrückt, bis der Schieberegler erscheint.\n2. Schiebe ihn zum Ausschalten.\n3. Warte 30 Sekunden und halte die Seitentaste, bis der Apfel erscheint.\n4. Öffne VertiCam über den Home-Bildschirm." },
  pl: { title: "Wideo się zacięło", body: "iPhone ma błąd, który blokuje wideo w aplikacjach z ekranu początkowego. Aby je obejrzeć, uruchom telefon ponownie i otwórz VertiCam.", how: "Jak uruchomić ponownie", skip: "Kontynuuj bez wideo", steps: "1. Przytrzymaj przycisk boczny i jeden z przycisków głośności, aż pojawi się suwak.\n2. Przesuń go, aby wyłączyć.\n3. Odczekaj 30 sekund i przytrzymaj przycisk boczny, aż pojawi się jabłko.\n4. Otwórz VertiCam z ekranu początkowego." },
  tr: { title: "Video takıldı", body: "iPhone’da ana ekran uygulamalarında videoları donduran bir hata var. İzlemek için telefonu yeniden başlatıp VertiCam’i tekrar aç.", how: "Nasıl yeniden başlatılır", skip: "Videosuz devam et", steps: "1. Kaydırıcı görünene kadar yan tuşa ve ses tuşlarından birine basılı tut.\n2. Kapatmak için kaydır.\n3. 30 saniye bekle, elma görünene kadar yan tuşa basılı tut.\n4. VertiCam’i ana ekrandan aç." },
  ru: { title: "Видео зависло", body: "На iPhone есть ошибка, из‑за которой видео зависает в приложениях с экрана «Домой». Чтобы посмотреть, перезагрузите телефон и снова откройте VertiCam.", how: "Как перезагрузить", skip: "Продолжить без видео", steps: "1. Удерживайте боковую кнопку и одну из кнопок громкости, пока не появится ползунок.\n2. Сдвиньте его, чтобы выключить.\n3. Подождите 30 секунд и удерживайте боковую кнопку до появления логотипа Apple.\n4. Откройте VertiCam с экрана «Домой»." },
  ja: { title: "動画が止まりました", body: "iPhone の不具合で、ホーム画面のアプリでは動画が止まることがあります。見るには iPhone を再起動して VertiCam を開き直してください。", how: "再起動の方法", skip: "動画なしで続ける", steps: "1. サイドボタンと音量ボタンのどちらかを、スライダが表示されるまで長押しします。\n2. スライダをドラッグして電源を切ります。\n3. 30秒待ってから、Appleロゴが表示されるまでサイドボタンを長押しします。\n4. ホーム画面から VertiCam を開きます。" },
  ko: { title: "동영상이 멈췄습니다", body: "iPhone 홈 화면 앱에서 동영상이 멈추는 버그가 있습니다. 보려면 iPhone을 재시동한 뒤 VertiCam을 다시 여세요.", how: "재시동 방법", skip: "동영상 없이 계속", steps: "1. 슬라이더가 나타날 때까지 측면 버튼과 음량 버튼 중 하나를 길게 누릅니다.\n2. 밀어서 전원을 끕니다.\n3. 30초 기다린 뒤 Apple 로고가 나타날 때까지 측면 버튼을 길게 누릅니다.\n4. 홈 화면에서 VertiCam을 엽니다." },
};

export const JumpTutorialPlayer: React.FC<JumpTutorialPlayerProps> = ({
  initialTab,
  singleVideo,
  onReadyToRecord,
  ctaLabel,
  requireComplete = false,
  showLanguageSelector = true,
  compact = false,
  onCompleted,
  hideCtaUntilComplete = false,
  preventSkip = false,
}) => {
  const { language } = useApp();
  const copy = getFlowsCopy(language).onboarding;

  const [selectedLang, setSelectedLang] = useState<TutorialLang>(() =>
    resolveTutorialLang(language)
  );
  const [isLangMenuOpen, setIsLangMenuOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TutorialVideoKey>(
    singleVideo ?? normalizeInitialTab(initialTab)
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);
  const [playError, setPlayError] = useState<string | null>(null);
  const [isStalled, setIsStalled] = useState<boolean>(false);
  const [stallBypassed, setStallBypassed] = useState<boolean>(false);
  const [showRestartHelp, setShowRestartHelp] = useState<boolean>(false);
  const [hasCompleted, setHasCompleted] = useState<boolean>(false);
  // ponto mais distante já assistido (para impedir pular o vídeo obrigatório)
  const maxWatchedSecRef = useRef<number>(0);
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;
  useEffect(() => {
    if (hasCompleted) onCompletedRef.current?.();
  }, [hasCompleted]);
  const [watchProgress, setWatchProgress] = useState<number>(0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);


  const currentVideo: TutorialVideoKey = singleVideo ?? activeTab;
  const meta = TUTORIAL_META[selectedLang];
  const currentMeta = meta.tabs[currentVideo];
  // ?v= força o iPhone a baixar de novo (o web app da tela inicial pode ter guardado uma cópia quebrada)
  const videoSrc = `/tutorials/${currentVideo}-${selectedLang}.mp4?v=20261215`;

  useEffect(() => {
    setSelectedLang(resolveTutorialLang(language));
  }, [language]);

  useEffect(() => {
    if (singleVideo) {
      setActiveTab(singleVideo);
    }
  }, [singleVideo]);

  // Reseta o bloqueio apenas quando muda o vídeo (trocar de idioma mantém o progresso se já concluiu)
  useEffect(() => {
    setHasCompleted(false);
    maxWatchedSecRef.current = 0;
    setIsStalled(false);
    setShowRestartHelp(false);
    setWatchProgress(0);
    setCurrentTimeSec(0);
    setDurationSec(0);
  }, [currentVideo]);

  useEffect(() => {
    setHasError(false);
    const el = videoRef.current;
    if (!el) return;

    // Garante que nenhum outro <video> na página fique tocando áudio em paralelo
    if (typeof document !== 'undefined') {
      document.querySelectorAll('video').forEach((other) => {
        if (other !== el && !other.paused) {
          other.pause();
        }
      });
    }

    let cancelled = false;
    // Sem play automático: o vídeo começa parado e só toca quando a pessoa toca no play.
    // (No web app do iPhone, a tentativa automática deixava o vídeo preso e o toque não destravava.)
    el.muted = isMuted;
    setIsPlaying(false);

    // Cleanup obrigatório: ao desmontar ou trocar de vídeo, interrompe áudio imediatamente
    return () => {
      cancelled = true;
      try {
        el.pause();
        el.muted = true;
        el.currentTime = 0;
      } catch {}
    };
  }, [videoSrc]);

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !el.duration || !isFinite(el.duration)) return;

    setCurrentTimeSec(el.currentTime);
    if (el.currentTime > maxWatchedSecRef.current) maxWatchedSecRef.current = el.currentTime;
    if (durationSec !== el.duration) setDurationSec(el.duration);

    const pct = Math.min(100, Math.round((el.currentTime / el.duration) * 100));
    setWatchProgress((prev) => (pct > prev ? pct : prev));
    if (pct >= 96 && !hasCompleted) {
      setHasCompleted(true);
      setWatchProgress(100);
    }
  };

  const handleSeek = (nextSec: number) => {
    const el = videoRef.current;
    if (!el || !el.duration || !isFinite(el.duration)) return;
    const limit = preventSkip && requireComplete && !hasCompleted ? maxWatchedSecRef.current + 0.5 : el.duration;
    const clamped = Math.max(0, Math.min(el.duration, limit, nextSec));
    el.currentTime = clamped;
    setCurrentTimeSec(clamped);
    const pct = Math.min(100, Math.round((clamped / el.duration) * 100));
    setWatchProgress((prev) => (pct > prev ? pct : prev));
    if (pct >= 96) {
      setHasCompleted(true);
      setWatchProgress(100);
    }
  };

  const formatTime = (sec: number) => {
    if (!sec || !isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleEnded = () => {
    setHasCompleted(true);
    setWatchProgress(100);
    setIsPlaying(false);
  };

  // Play iniciado pelo toque. No iPhone (principalmente no web app da tela inicial) o play() pode
  // ser recusado; antes ficava travado sem resposta. Agora tenta de novo recarregando o vídeo e,
  // se ainda falhar, mostra o motivo na tela.
  // Web app da tela inicial no iPhone (iOS 26): falha conhecida do sistema deixa o vídeo
  // "tocando" parado no 1º quadro depois que o app é reaberto. Só reiniciar o celular destrava.
  const isIOSStandalone = () =>
    typeof navigator !== 'undefined' &&
    /iPhone|iPad|iPod/.test(navigator.userAgent) &&
    ((navigator as any).standalone === true ||
      (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));

  const playFromGesture = () => {
    const el = videoRef.current;
    if (!el) return;
    setPlayError(null);
    if (el.ended) el.currentTime = 0;
    const startCt = el.currentTime;
    // Vigia: se o tempo não andar em 2,5 s com o vídeo "tocando", mostra o aviso de reiniciar
    if (isIOSStandalone()) {
      setTimeout(() => {
        if (!el.paused && el.currentTime <= startCt + 0.2) {
          el.pause();
          setIsPlaying(false);
          setIsStalled(true);
        }
      }, 2500);
    }
    const p = el.play();
    if (!p || typeof p.then !== 'function') {
      setIsPlaying(true);
      return;
    }
    p.then(() => setIsPlaying(true)).catch(() => {
      // 2ª tentativa: recarrega a fonte e toca (se recusar com som, tenta mudo)
      try {
        el.load();
      } catch {}
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          el.muted = true;
          setIsMuted(true);
          el.play()
            .then(() => setIsPlaying(true))
            .catch((err: any) => {
              setIsPlaying(false);
              setPlayError((err && err.name) || 'Error');
            });
        });
    });
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused || videoRef.current.ended) {
        playFromGesture();
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      const nextMuted = !isMuted;
      videoRef.current.muted = nextMuted;
      setIsMuted(nextMuted);
    }
  };

  const restartVideo = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      playFromGesture();
    }
  };

  const currentIdx = TAB_ORDER.indexOf(currentVideo);
  const nextTab: TutorialVideoKey | null =
    !singleVideo && currentIdx >= 0 && currentIdx < TAB_ORDER.length - 1
      ? TAB_ORDER[currentIdx + 1]
      : null;

  // Se o vídeo não carregar (arquivo ausente ou erro de rede), não prende o usuário no botão travado.
  const isCtaLocked = requireComplete && Platform.OS === 'web' && !hasCompleted && !hasError && !stallBypassed;

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {/* ── SELETOR DOS 3 VÍDEOS (QUANDO EM MODO ABAS) ── */}
      {!singleVideo && (
        <View style={styles.tabsRow}>
          {TAB_ORDER.map((tabKey) => {
            const isActive = currentVideo === tabKey;
            return (
              <TouchableOpacity
                key={tabKey}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                onPress={() => setActiveTab(tabKey)}
                activeOpacity={0.85}
              >
                <Text
                  style={[styles.tabPillText, isActive && styles.tabPillTextActive]}
                  numberOfLines={1}
                >
                  {meta.tabs[tabKey].short}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* ── RESUMO CURTO DO VÍDEO ATIVO ── */}
      <View style={styles.captionBox}>
        <Text style={styles.captionBadge}>{currentMeta.badge}</Text>
        <Text style={styles.captionDesc}>{currentMeta.desc}</Text>
      </View>

      {/* ── PLAYER DE VÍDEO 9:16 ── */}
      <View style={styles.videoWrapper}>
        {Platform.OS === 'web' ? (
          <div
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: compact ? '290px' : '340px',
              margin: '0 auto',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow:
                '0 12px 36px rgba(0, 0, 0, 0.7), 0 0 20px rgba(230, 30, 42, 0.16)',
              border: '1px solid rgba(230, 30, 42, 0.32)',
              backgroundColor: '#0A0A0B',
            }}
          >
            {hasError ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '30px',
                  textAlign: 'center',
                  backgroundColor: '#18181B',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '24px',
                    backgroundColor: 'rgba(230, 30, 42, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Play size={24} color="#E61E2A" />
                </div>
                <div style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 'bold' }}>
                  {copy.videoReady}
                </div>
                <button
                  onClick={() => {
                    setHasError(false);
                    if (videoRef.current) {
                      videoRef.current.load();
                      videoRef.current.play();
                    }
                  }}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#E61E2A',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                  }}
                >
                  {copy.play}
                </button>
              </div>
            ) : (
              <video
                key={videoSrc}
                ref={videoRef}
                src={videoSrc}
                playsInline
                loop={!requireComplete}
                muted={isMuted}
                preload="auto"
                onClick={togglePlay}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (d && isFinite(d)) setDurationSec(d);
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={handleTimeUpdate}
                onEnded={handleEnded}
                onError={() => setHasError(true)}
                style={{
                  width: '100%',
                  height: 'auto',
                  aspectRatio: '9 / 16',
                  maxHeight: compact ? '420px' : '480px',
                  borderRadius: '20px',
                  objectFit: 'cover',
                  display: 'block',
                  backgroundColor: '#0A0A0B',
                  cursor: 'pointer',
                }}
              >
                {meta.unsupportedBrowser}
              </video>
            )}

            {/* Barra de tempo estilo YouTube sempre visível na base do vídeo (clicar/arrastar) */}
            {!hasError && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  padding: '22px 14px 10px 14px',
                  background:
                    'linear-gradient(to top, rgba(0, 0, 0, 0.88) 0%, rgba(0, 0, 0, 0.45) 60%, rgba(0, 0, 0, 0) 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                  zIndex: 12,
                }}
              >
                <div style={{ position: 'relative', width: '100%', height: '18px', display: 'flex', alignItems: 'center' }}>
                  {/* Trilha visual vermelha estilo YouTube */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      height: '5px',
                      borderRadius: '3px',
                      backgroundColor: 'rgba(255, 255, 255, 0.28)',
                      overflow: 'hidden',
                      pointerEvents: 'none',
                    }}
                  >
                    <div
                      style={{
                        width: `${durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0}%`,
                        height: '100%',
                        backgroundColor: '#E61E2A',
                      }}
                    />
                  </div>
                  {/* Bolinha arrastável */}
                  <div
                    style={{
                      position: 'absolute',
                      left: `${durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0}%`,
                      transform: 'translateX(-50%)',
                      width: '14px',
                      height: '14px',
                      borderRadius: '7px',
                      backgroundColor: '#E61E2A',
                      border: '2px solid #FFFFFF',
                      boxShadow: '0 0 8px rgba(0,0,0,0.65)',
                      pointerEvents: 'none',
                    }}
                  />
                  {/* Input range nativo transparente por cima para clicar/arrastar no desktop e mobile */}
                  <input
                    type="range"
                    min={0}
                    max={durationSec || 1}
                    step={0.05}
                    value={Math.min(currentTimeSec, durationSec || 1)}
                    onChange={(e) => handleSeek(parseFloat(e.target.value))}
                    aria-label="Timeline"
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '22px',
                      margin: 0,
                      opacity: 0,
                      cursor: 'pointer',
                      zIndex: 2,
                    }}
                  />
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#E4E4E7',
                  }}
                >
                  <span>{formatTime(currentTimeSec)}</span>
                  <span style={{ color: '#A1A1AA' }}>{formatTime(durationSec)}</span>
                </div>
              </div>
            )}

            {/* Ícone minimalista de idioma no canto superior esquerdo do vídeo */}
            {!hasError && showLanguageSelector && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: '12px',
                  left: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  zIndex: 13,
                }}
              >
                <button
                  onClick={() => setIsLangMenuOpen((v) => !v)}
                  aria-label={meta.langLabel}
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '18px',
                    backgroundColor: isLangMenuOpen ? 'rgba(230, 30, 42, 0.92)' : 'rgba(10, 10, 11, 0.65)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Globe size={16} color="#FFFFFF" />
                </button>
                {isLangMenuOpen && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px',
                      borderRadius: '18px',
                      backgroundColor: 'rgba(10, 10, 11, 0.88)',
                      border: '1px solid rgba(255, 255, 255, 0.18)',
                    }}
                  >
                    {LANG_OPTIONS.map((opt) => {
                      const active = selectedLang === opt.code;
                      return (
                        <button
                          key={opt.code}
                          onClick={() => {
                            setSelectedLang(opt.code);
                            setIsLangMenuOpen(false);
                          }}
                          style={{
                            padding: '5px 9px',
                            borderRadius: '14px',
                            border: 'none',
                            backgroundColor: active ? '#E61E2A' : 'transparent',
                            color: active ? '#FFFFFF' : '#A1A1AA',
                            fontFamily: '"JetBrains Mono", monospace',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Botão discreto de som/mudo no canto superior direito do vídeo */}
            {!hasError && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMute();
                }}
                aria-label={isMuted ? copy.enableAudio : copy.audioOn}
                style={{
                  position: 'absolute',
                  top: '12px',
                  right: '12px',
                  width: '36px',
                  height: '36px',
                  borderRadius: '18px',
                  backgroundColor: isMuted ? 'rgba(245, 158, 11, 0.9)' : 'rgba(10, 10, 11, 0.65)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  zIndex: 13,
                }}
              >
                {isMuted ? (
                  <VolumeX size={16} color="#0A0A0B" />
                ) : (
                  <Volume2 size={16} color="#FFFFFF" />
                )}
              </button>
            )}

            {/* Overlay Play Central quando pausado */}
            {!isPlaying && !hasError && !isStalled && (
              <div
                onClick={togglePlay}
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '64px',
                  height: '64px',
                  borderRadius: '32px',
                  backgroundColor: 'rgba(230, 30, 42, 0.92)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 0 25px rgba(230, 30, 42, 0.6)',
                  zIndex: 10,
                }}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="#FFFFFF">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </div>
            )}
            {playError && !isPlaying && !hasError && (
              <div
                style={{
                  position: 'absolute',
                  left: '12px',
                  right: '12px',
                  top: 'calc(50% + 44px)',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(10, 10, 11, 0.82)',
                  color: '#FCA5A5',
                  fontSize: '12px',
                  lineHeight: '16px',
                  textAlign: 'center',
                  zIndex: 11,
                  pointerEvents: 'none',
                }}
              >
                {(language === 'it'
                  ? 'Il video non è partito. Tocca di nuovo. Codice: '
                  : language === 'pt'
                  ? 'O vídeo não iniciou. Toque de novo. Código: '
                  : 'The video did not start. Tap again. Code: ') + playError}
              </div>
            )}
            {isStalled && !hasError && (() => {
              const sc = STALL_COPY[language] || STALL_COPY.en;
              return (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '20px',
                    background: 'rgba(10, 10, 11, 0.9)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '22px',
                    gap: '12px',
                    textAlign: 'center',
                    zIndex: 12,
                  }}
                >
                  <div style={{ color: '#FFFFFF', fontSize: '17px', fontWeight: 800 }}>{sc.title}</div>
                  <div style={{ color: '#D4D4D8', fontSize: '14px', lineHeight: '20px' }}>{sc.body}</div>
                  {showRestartHelp ? (
                    <div
                      style={{
                        color: '#E4E4E7',
                        fontSize: '13px',
                        lineHeight: '19px',
                        textAlign: 'left',
                        whiteSpace: 'pre-line',
                        background: 'rgba(255,255,255,0.06)',
                        borderRadius: '12px',
                        padding: '12px',
                      }}
                    >
                      {sc.steps}
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowRestartHelp(true)}
                      style={{
                        padding: '10px 16px',
                        borderRadius: '10px',
                        backgroundColor: '#E61E2A',
                        color: '#FFFFFF',
                        border: 'none',
                        fontWeight: 800,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      {sc.how}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setStallBypassed(true);
                      setIsStalled(false);
                      onCompletedRef.current?.();
                    }}
                    style={{
                      padding: '8px 12px',
                      background: 'none',
                      border: 'none',
                      color: '#A1A1AA',
                      fontSize: '13px',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    {sc.skip}
                  </button>
                </div>
              );
            })()}
          </div>
        ) : (
          <View style={styles.mobilePlaceholder}>
            <Camera size={36} color={Colors.primary} />
            <Text style={styles.mobilePlaceholderText}>{copy.videoReady}</Text>
          </View>
        )}

        {/* ── INFORMATIVO LIMPO (SEM BOTÕES REDUNDANTES E SEM BARRA) ── */}
        {requireComplete && Platform.OS === 'web' && (
          <View style={styles.progressHeader}>
            {hasCompleted ? (
              <CheckCircle2 size={14} color="#10B981" />
            ) : (
              <Lock size={13} color="#F59E0B" />
            )}
            <Text
              style={[
                styles.progressText,
                hasCompleted && { color: '#10B981' },
              ]}
            >
              {hasCompleted ? meta.videoCompleted : meta.watchToUnlock}
            </Text>
          </View>
        )}

        {/* ── BOTÃO SUTIL PARA PRÓXIMO VÍDEO DA SEQUÊNCIA (MODO ABAS) ── */}
        {nextTab && (
          <TouchableOpacity
            style={styles.nextVideoBtn}
            onPress={() => setActiveTab(nextTab)}
            activeOpacity={0.85}
          >
            <Text style={styles.nextVideoBtnText}>
              {meta.nextVideoLabel}: {meta.tabs[nextTab].short}
            </Text>
            <ChevronRight size={16} color="#38BDF8" />
          </TouchableOpacity>
        )}
      </View>

      {/* ── BOTÃO PRINCIPAL PARA AVANÇAR ── */}
      {onReadyToRecord && !(hideCtaUntilComplete && isCtaLocked) && (
        <TouchableOpacity
          style={[styles.readyBtn, isCtaLocked && styles.readyBtnLocked]}
          onPress={() => {
            if (!isCtaLocked) onReadyToRecord();
          }}
          disabled={isCtaLocked}
          activeOpacity={isCtaLocked ? 1 : 0.88}
        >
          {isCtaLocked ? (
            <Lock size={17} color="#71717A" />
          ) : null}
          <Text
            style={[
              styles.readyBtnText,
              isCtaLocked && styles.readyBtnTextLocked,
            ]}
          >
            {ctaLabel ?? copy.sendVideoBtn}
          </Text>
          {!isCtaLocked && (
            <ArrowRight size={20} color="#FFFFFF" strokeWidth={3} />
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  containerCompact: {
    gap: 10,
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#111114',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  langLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langLabelText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '600',
  },
  langPills: {
    flexDirection: 'row',
    gap: 4,
  },
  langPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  langPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  langPillText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
  },
  langPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  tabsRow: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#111114',
    borderRadius: 14,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  tabPill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  tabPillText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
  },
  tabPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  captionBox: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    gap: 3,
  },
  captionBadge: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  captionDesc: {
    color: '#E4E4E7',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
  },
  videoWrapper: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  mobilePlaceholder: {
    height: 380,
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#18181B',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  mobilePlaceholderText: {
    color: '#A1A1AA',
    fontSize: 14,
    fontWeight: '700',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 360,
  },
  controlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  controlBtnHighlight: {
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  controlBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  controlBtnIconOnly: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressContainer: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  progressText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    width: '100%',
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  nextVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.32)',
  },
  nextVideoBtnText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '700',
  },
  readyBtn: {
    width: '100%',
    maxWidth: 380,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.primary,
    borderRadius: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 8,
    marginTop: 4,
    marginBottom: 16,
  },
  readyBtnLocked: {
    backgroundColor: '#27272A',
    shadowOpacity: 0,
    elevation: 0,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  readyBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  readyBtnTextLocked: {
    color: '#71717A',
  },
});
