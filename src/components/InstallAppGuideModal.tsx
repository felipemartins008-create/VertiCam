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

type GuideLang = 'pt' | 'it' | 'en';

function resolveLang(lang: string): GuideLang {
  if (lang === 'pt' || lang === 'it' || lang === 'en') return lang;
  return 'en';
}

const GUIDE_COPY: Record<
  GuideLang,
  {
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
  }
> = {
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
  const copy = GUIDE_COPY[resolveLang(language)];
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
