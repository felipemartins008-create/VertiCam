import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { SupportedLanguage } from '../services/i18n';

export function isRunningAsInstalledPwa(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const standaloneMatch =
      window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((window.navigator as any)?.standalone);
    return Boolean(standaloneMatch || iosStandalone);
  } catch {
    return false;
  }
}

function detectMobileOs(): 'ios' | 'android' {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return 'ios';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  return 'ios';
}

type GuideEntry = {
  eyebrow: string;
  title: string;
  subtitle: string;
  iosTab: string;
  androidTab: string;
  iosSteps: Array<{ title: string; desc: string }>;
  androidSteps: Array<{ title: string; desc: string }>;
  installNowBtn: string;
  tip: string;
  closeBtn: string;
};

const GUIDE_COPY: Record<SupportedLanguage, GuideEntry> = {
  pt: {
    eyebrow: 'INSTALAR NA TELA INICIAL',
    title: 'Use o VertiCam como App',
    subtitle: 'Abre em tela cheia, mais rápido e com ícone direto no seu celular.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      {
        title: '1. Abra no Safari',
        desc: 'Se você abriu pelo link do Instagram ou WhatsApp, toque nos três pontinhos ou ícone do Safari para abrir direto no navegador Safari.',
      },
      {
        title: '2. Toque em Compartilhar',
        desc: 'Toque no ícone de compartilhar (quadrado com seta para cima) na barra inferior da tela.',
      },
      {
        title: '3. Adicionar à Tela de Início',
        desc: 'Role o menu para baixo, toque em "Adicionar à Tela de Início" e depois confirme em "Adicionar" no canto superior direito.',
      },
    ],
    androidSteps: [
      {
        title: '1. Abra no Google Chrome',
        desc: 'Certifique-se de estar usando o navegador Chrome no seu Android.',
      },
      {
        title: '2. Toque no menu (⋮)',
        desc: 'Toque nos três pontinhos verticais no canto superior direito da tela.',
      },
      {
        title: '3. Instalar aplicativo',
        desc: 'Toque em "Instalar aplicativo" (ou "Adicionar à tela inicial") e confirme em "Instalar". O ícone do VertiCam aparecerá junto dos seus apps.',
      },
    ],
    installNowBtn: 'INSTALAR APP AGORA',
    tip: 'Pronto! Depois de instalar, abra sempre pelo ícone do VertiCam na sua tela inicial.',
    closeBtn: 'ENTENDI',
  },
  it: {
    eyebrow: 'INSTALLA SULLA SCHERMATA HOME',
    title: 'Usa VertiCam come App',
    subtitle: 'Si apre a schermo intero, più veloce e con l’icona diretta sul telefono.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      {
        title: '1. Apri in Safari',
        desc: 'Se hai aperto il link da Instagram o WhatsApp, tocca l’icona Safari per aprire direttamente nel browser Safari.',
      },
      {
        title: '2. Tocca Condividi',
        desc: 'Tocca l’icona di condivisione (quadrato con freccia verso l’alto) nella barra in basso.',
      },
      {
        title: '3. Aggiungi alla schermata Home',
        desc: 'Scorri il menu verso il basso, tocca "Aggiungi alla schermata Home" e poi conferma su "Aggiungi".',
      },
    ],
    androidSteps: [
      {
        title: '1. Apri in Google Chrome',
        desc: 'Assicurati di usare il browser Chrome sul tuo smartphone Android.',
      },
      {
        title: '2. Tocca il menu (⋮)',
        desc: 'Tocca i tre puntini verticali nell’angolo in alto a destra.',
      },
      {
        title: '3. Installa app',
        desc: 'Tocca "Installa app" (o "Aggiungi a schermata Home") e conferma su "Installa". Troverai l’icona di VertiCam tra le tue app.',
      },
    ],
    installNowBtn: 'INSTALLA APP ORA',
    tip: 'Fatto! Dopo l’installazione, apri sempre VertiCam direttamente dalla tua schermata Home.',
    closeBtn: 'HO CAPITO',
  },
  en: {
    eyebrow: 'ADD TO HOME SCREEN',
    title: 'Use VertiCam as an App',
    subtitle: 'Full-screen experience, faster loading, and one-tap access from your phone.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      {
        title: '1. Open in Safari',
        desc: 'If you opened this link inside Instagram or WhatsApp, tap "Open in Safari" first.',
      },
      {
        title: '2. Tap Share',
        desc: 'Tap the Share icon (square with an upward arrow) at the bottom of Safari.',
      },
      {
        title: '3. Add to Home Screen',
        desc: 'Scroll down, tap "Add to Home Screen", then tap "Add" in the top-right corner.',
      },
    ],
    androidSteps: [
      {
        title: '1. Open in Google Chrome',
        desc: 'Make sure you have VertiCam open in the Chrome browser on Android.',
      },
      {
        title: '2. Tap the menu (⋮)',
        desc: 'Tap the three vertical dots in the top-right corner of Chrome.',
      },
      {
        title: '3. Install app',
        desc: 'Tap "Install app" (or "Add to Home screen") and confirm "Install". VertiCam will appear right alongside your apps.',
      },
    ],
    installNowBtn: 'INSTALL APP NOW',
    tip: 'All set! Once added, always launch VertiCam straight from your home screen icon.',
    closeBtn: 'GOT IT',
  },
  es: {
    eyebrow: 'AÑADIR A LA PANTALLA DE INICIO',
    title: 'Usa VertiCam como App',
    subtitle: 'Pantalla completa, más rápido y acceso directo desde tu teléfono.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Abre en Safari', desc: 'Si abriste el enlace desde Instagram o WhatsApp, toca "Abrir en Safari".' },
      { title: '2. Toca Compartir', desc: 'Toca el icono de compartir (cuadrado con flecha hacia arriba) abajo.' },
      { title: '3. Añadir a pantalla de inicio', desc: 'Desplázate, toca "Añadir a pantalla de inicio" y luego "Añadir".' },
    ],
    androidSteps: [
      { title: '1. Abre en Google Chrome', desc: 'Asegúrate de usar el navegador Chrome en tu Android.' },
      { title: '2. Toca el menú (⋮)', desc: 'Toca los tres puntos verticales en la esquina superior derecha.' },
      { title: '3. Instalar aplicación', desc: 'Toca "Instalar aplicación" (o "Añadir a pantalla de inicio") y confirma.' },
    ],
    installNowBtn: 'INSTALAR APP AHORA',
    tip: '¡Listo! Ábrelo siempre desde el icono de VertiCam en tu pantalla de inicio.',
    closeBtn: 'ENTENDIDO',
  },
  fr: {
    eyebrow: 'AJOUTER À L’ÉCRAN D’ACCUEIL',
    title: 'Utilisez VertiCam comme App',
    subtitle: 'Plein écran, plus rapide et accessible en un clic depuis votre téléphone.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Ouvrir dans Safari', desc: 'Si vous venez d’Instagram ou WhatsApp, touchez « Ouvrir dans Safari ».' },
      { title: '2. Toucher Partager', desc: 'Touchez l’icône de partage (carré avec flèche vers le haut) en bas.' },
      { title: '3. Sur l’écran d’accueil', desc: 'Faites défiler, touchez « Sur l’écran d’accueil » puis « Ajouter ».' },
    ],
    androidSteps: [
      { title: '1. Ouvrir dans Chrome', desc: 'Assurez-vous d’utiliser Google Chrome sur votre Android.' },
      { title: '2. Toucher le menu (⋮)', desc: 'Touchez les trois points verticaux en haut à droite.' },
      { title: '3. Installer l’application', desc: 'Touchez « Installer l’application » (ou « Ajouter à l’écran d’accueil »).' },
    ],
    installNowBtn: 'INSTALLER L’APP',
    tip: 'C’est prêt ! Lancez désormais VertiCam directement depuis votre écran d’accueil.',
    closeBtn: 'COMPRIS',
  },
  de: {
    eyebrow: 'ZUM HOME-BILDSCHIRM HINZUFÜGEN',
    title: 'VertiCam als App nutzen',
    subtitle: 'Vollbildmodus, schnellerer Start und direkter Zugriff auf deinem Handy.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. In Safari öffnen', desc: 'Falls du den Link über Instagram/WhatsApp geöffnet hast, tippe auf „In Safari öffnen“.' },
      { title: '2. Teilen antippen', desc: 'Tippe unten auf das Teilen-Symbol (Quadrat mit Pfeil nach oben).' },
      { title: '3. Zum Home-Bildschirm', desc: 'Scrolle nach unten, tippe auf „Zum Home-Bildschirm“ und dann auf „Hinzufügen“.' },
    ],
    androidSteps: [
      { title: '1. In Google Chrome öffnen', desc: 'Öffne VertiCam im Chrome-Browser auf deinem Android-Gerät.' },
      { title: '2. Menü (⋮) antippen', desc: 'Tippe oben rechts auf die drei vertikalen Punkte.' },
      { title: '3. App installieren', desc: 'Tippe auf „App installieren“ (oder „Zum Startbildschirm hinzufügen“).' },
    ],
    installNowBtn: 'APP JETZT INSTALLIEREN',
    tip: 'Fertig! Starte VertiCam ab sofort direkt über das App-Symbol auf deinem Homescreen.',
    closeBtn: 'VERSTANDEN',
  },
  pl: {
    eyebrow: 'DODAJ DO EKRANU GŁÓWNEGO',
    title: 'Używaj VertiCam jako aplikacji',
    subtitle: 'Pełny ekran, szybsze działanie i ikona prosto na Twoim telefonie.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Otwórz w Safari', desc: 'Jeśli otworzyłeś link z Instagrama lub WhatsAppa, wybierz „Otwórz w Safari”.' },
      { title: '2. Kliknij Udostępnij', desc: 'Kliknij ikonę udostępniania (kwadrat ze strzałką w górę) na dole.' },
      { title: '3. Do ekranu początkowego', desc: 'Przewiń w dół, wybierz „Do ekranu początkowego” i kliknij „Dodaj”.' },
    ],
    androidSteps: [
      { title: '1. Otwórz w Google Chrome', desc: 'Upewnij się, że korzystasz z przeglądarki Chrome na Androidzie.' },
      { title: '2. Kliknij menu (⋮)', desc: 'Kliknij trzy pionowe kropki w prawym górnym rogu.' },
      { title: '3. Zainstaluj aplikację', desc: 'Wybierz „Zainstaluj aplikację” (lub „Dodaj do ekranu głównego”).' },
    ],
    installNowBtn: 'ZAINSTALUJ APLIKACJĘ',
    tip: 'Gotowe! Od teraz uruchamiaj VertiCam prosto z ikony na ekranie głównym.',
    closeBtn: 'ROZUMIEM',
  },
  tr: {
    eyebrow: 'ANA EKRANA EKLE',
    title: 'VertiCam’i Uygulama Gibi Kullan',
    subtitle: 'Tam ekran, daha hızlı açılış ve telefonundan tek dokunuşla erişim.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Safari’de Aç', desc: 'Instagram veya WhatsApp üzerinden açtıysan önce "Safari’de Aç" seçeneğine dokun.' },
      { title: '2. Paylaş’a Dokun', desc: 'Alt bardaki Paylaş simgesine (yukarı oklu kare) dokun.' },
      { title: '3. Ana Ekrana Ekle', desc: 'Aşağı kaydır, "Ana Ekrana Ekle" ve ardından "Ekle" butonuna dokun.' },
    ],
    androidSteps: [
      { title: '1. Google Chrome’da Aç', desc: 'Android telefonunda Chrome tarayıcısını kullandığından emin ol.' },
      { title: '2. Menüye (⋮) Dokun', desc: 'Sağ üst köşedeki üç dikey noktaya dokun.' },
      { title: '3. Uygulamayı Yükle', desc: '"Uygulamayı yükle" (veya "Ana ekrana ekle") seçeneğine dokunup onayla.' },
    ],
    installNowBtn: 'UYGULAMAYI ŞİMDİ YÜKLE',
    tip: 'Hazır! Artık VertiCam’i doğrudan ana ekranındaki simgeden açabilirsin.',
    closeBtn: 'ANLADIM',
  },
  ru: {
    eyebrow: 'ДОБАВИТЬ НА ГЛАВНЫЙ ЭКРАН',
    title: 'Используйте VertiCam как приложение',
    subtitle: 'Полный экран, быстрый запуск и иконка прямо на вашем смартфоне.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Откройте в Safari', desc: 'Если ссылка открылась в Instagram или WhatsApp, нажмите «Открыть в Safari».' },
      { title: '2. Нажмите «Поделиться»', desc: 'Нажмите иконку «Поделиться» (квадрат со стрелкой вверх) внизу экрана.' },
      { title: '3. На экран «Домой»', desc: 'Прокрутите вниз, выберите «На экран „Домой“» и нажмите «Добавить».' },
    ],
    androidSteps: [
      { title: '1. Откройте в Google Chrome', desc: 'Убедитесь, что VertiCam открыт в браузере Chrome на Android.' },
      { title: '2. Нажмите меню (⋮)', desc: 'Нажмите три вертикальные точки в правом верхнем углу.' },
      { title: '3. Установить приложение', desc: 'Выберите «Установить приложение» (или «Добавить на главный экран»).' },
    ],
    installNowBtn: 'УСТАНОВИТЬ ПРИЛОЖЕНИЕ',
    tip: 'Готово! Теперь запускайте VertiCam прямо с иконки на главном экране.',
    closeBtn: 'ПОНЯТНО',
  },
  ja: {
    eyebrow: 'ホーム画面に追加',
    title: 'VertiCamをアプリとして使う',
    subtitle: '全画面表示・高速起動で、スマホのホーム画面からすぐ開けます。',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Safariで開く', desc: 'InstagramやLINEなどから開いた場合は「Safariで開く」をタップしてください。' },
      { title: '2. 共有をタップ', desc: '画面下の共有アイコン（上向き矢印の四角）をタップします。' },
      { title: '3. ホーム画面に追加', desc: '下にスクロールして「ホーム画面に追加」→「追加」をタップします。' },
    ],
    androidSteps: [
      { title: '1. Google Chromeで開く', desc: 'AndroidのChromeブラウザでVertiCamを開いていることを確認してください。' },
      { title: '2. メニュー (⋮) をタップ', desc: '画面右上の縦3点アイコンをタップします。' },
      { title: '3. アプリをインストール', desc: '「アプリをインストール」（または「ホーム画面に追加」）をタップします。' },
    ],
    installNowBtn: '今すぐアプリをインストール',
    tip: '完了！次回からはホーム画面のVertiCamアイコンから直接起動できます。',
    closeBtn: 'わかりました',
  },
  ko: {
    eyebrow: '홈 화면에 추가',
    title: 'VertiCam을 앱처럼 사용하기',
    subtitle: '전체 화면, 빠른 실행, 휴대폰 홈 화면에서 바로 접속할 수 있습니다.',
    iosTab: 'iPhone (Safari)',
    androidTab: 'Android (Chrome)',
    iosSteps: [
      { title: '1. Safari에서 열기', desc: '인스타그램이나 카카오톡에서 열었다면 먼저 "Safari로 열기"를 누르세요.' },
      { title: '2. 공유 버튼 탭', desc: '하단의 공유 아이콘(위쪽 화살표가 있는 사각형)을 누르세요.' },
      { title: '3. 홈 화면에 추가', desc: '아래로 스크롤해 "홈 화면에 추가"를 누른 뒤 "추가"를 선택하세요.' },
    ],
    androidSteps: [
      { title: '1. Google Chrome에서 열기', desc: '안드로이드 Chrome 브라우저에서 VertiCam을 열었는지 확인하세요.' },
      { title: '2. 메뉴 (⋮) 탭', desc: '오른쪽 상단의 점 세 개 아이콘을 누르세요.' },
      { title: '3. 앱 설치', desc: '"앱 설치"(또는 "홈 화면에 추가")를 누르고 설치를 확인하세요.' },
    ],
    installNowBtn: '지금 앱 설치하기',
    tip: '완료! 이제 홈 화면의 VertiCam 아이콘으로 바로 실행하세요.',
    closeBtn: '확인',
  },
};

interface InstallAppGuideModalProps {
  visible: boolean;
  onClose: () => void;
}

export const InstallAppGuideModal: React.FC<InstallAppGuideModalProps> = ({
  visible,
  onClose,
}) => {
  const { language } = useApp();
  const copy = GUIDE_COPY[language] || GUIDE_COPY.en;
  const [osTab, setOsTab] = useState<'ios' | 'android'>(() => detectMobileOs());
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      onClose();
    } catch {}
  };

  const steps = osTab === 'ios' ? copy.iosSteps : copy.androidSteps;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Smartphone size={18} color={Colors.primary} strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
                <Text style={styles.title}>{copy.title}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.75}>
              <X size={16} color="#A1A1AA" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>{copy.subtitle}</Text>

          {/* Abas iPhone / Android */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tabBtn, osTab === 'ios' && styles.tabBtnActive]}
              onPress={() => setOsTab('ios')}
              activeOpacity={0.85}
            >
              <Text style={[styles.tabText, osTab === 'ios' && styles.tabTextActive]}>
                {copy.iosTab}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, osTab === 'android' && styles.tabBtnActive]}
              onPress={() => setOsTab('android')}
              activeOpacity={0.85}
            >
              <Text style={[styles.tabText, osTab === 'android' && styles.tabTextActive]}>
                {copy.androidTab}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Botão de instalação direta no Android quando o Chrome disponibilizar */}
          {osTab === 'android' && deferredPrompt && (
            <TouchableOpacity
              style={styles.nativeInstallBtn}
              onPress={handleNativeInstall}
              activeOpacity={0.88}
            >
              <Download size={16} color="#052E16" strokeWidth={2.6} />
              <Text style={styles.nativeInstallText}>{copy.installNowBtn}</Text>
            </TouchableOpacity>
          )}

          {/* Lista de 3 passos */}
          <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 10 }}>
              {steps.map((step, idx) => (
                <View key={step.title} style={styles.stepCard}>
                  <View style={styles.stepIconWrap}>
                    {osTab === 'ios' ? (
                      idx === 0 ? (
                        <Smartphone size={16} color={Colors.primary} />
                      ) : idx === 1 ? (
                        <Share size={16} color="#38BDF8" />
                      ) : (
                        <PlusSquare size={16} color="#10B981" />
                      )
                    ) : idx === 0 ? (
                      <Smartphone size={16} color={Colors.primary} />
                    ) : idx === 1 ? (
                      <MoreVertical size={16} color="#38BDF8" />
                    ) : (
                      <Download size={16} color="#10B981" />
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepDesc}>{step.desc}</Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>

          <View style={styles.tipBox}>
            <Text style={styles.tipText}>{copy.tip}</Text>
          </View>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.88}>
            <Text style={styles.doneBtnText}>{copy.closeBtn}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#111114',
    borderRadius: 20,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: '#A1A1AA',
    fontSize: 12,
    lineHeight: 17,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#18181B',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  nativeInstallBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nativeInstallText: {
    fontFamily: Fonts.display,
    color: '#052E16',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  stepIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#111114',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  stepDesc: {
    color: '#D4D4D8',
    fontSize: 12,
    lineHeight: 17,
  },
  tipBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.28)',
  },
  tipText: {
    color: '#D1FAE5',
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 16,
  },
  doneBtn: {
    height: 46,
    borderRadius: 13,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
