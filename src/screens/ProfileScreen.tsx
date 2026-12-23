import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  Linking,
  Platform,
  Switch,
} from 'react-native';
import {
  CreditCard,
  Lock,
  Mail,
  ShieldCheck,
  Ruler,
  Weight,
  ExternalLink,
  LogOut,
  ChevronRight,
  Check,
  Edit2,
  Globe,
  X,
  Calendar,
  Smartphone,
  BarChart3,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import {
  getAppCopy,
  getFlowsCopy,
  getLanguageOption,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
} from '../services/i18n';
import { WorkoutDaysModal } from '../components/WorkoutDaysModal';
import { InstallAppGuideModal } from '../components/InstallAppGuideModal';
import { getLegalCopy, LegalDocTab } from '../locales/legalTranslations';
import { LegalDocumentModal } from '../components/LegalDocumentModal';
import { SubscriptionPlanCard } from '../components/SubscriptionPlanCard';
import { DeleteAccountButton } from '../components/DeleteAccountModal';
import { AuthService, SubscriptionService } from '../services/supabase';
import { supabase } from '../services/supabaseClient';

// Conta(s) com acesso ao painel /admin (o servidor confere de novo em api/admin-metrics).
const ADMIN_USER_IDS = new Set(['06107c1a-5c29-496e-8b7b-cee3ae881772']);
import { showAlert } from '../utils/showAlert';
import { getPasswordCopy } from '../locales/passwordTranslations';
import { getConsentCopy } from '../locales/consentTranslations';
import {
  hasMarketingConsent,
  hasMlConsent,
  setMarketingConsent,
  setMlConsent,
} from '../services/consent';
import { initMetaPixel } from '../services/metaPixel';

export const ProfileScreen: React.FC = () => {
  const { userProfile, updateProfile, logout, language, setLanguage } = useApp();
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let alive = true;
    supabase.auth
      .getUser()
      .then((res: { data?: { user?: { id?: string } | null } }) => {
        const id = res?.data?.user?.id;
        if (alive) setIsAdmin(!!id && ADMIN_USER_IDS.has(id));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const consentCopy = getConsentCopy(language);
  const [marketingOn, setMarketingOn] = useState<boolean>(() => hasMarketingConsent());
  const [mlOn, setMlOn] = useState<boolean>(() => hasMlConsent());

  const toggleMarketing = (value: boolean) => {
    setMarketingOn(value);
    setMarketingConsent(value);
    if (value) {
      initMetaPixel();
    } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
      // Revogação: recarrega para descarregar o script do Pixel já carregado
      window.location.reload();
    }
  };

  const toggleMl = (value: boolean) => {
    setMlOn(value);
    setMlConsent(value);
  };
  const copy = getAppCopy(language).profile;
  const legalCopy = getLegalCopy(language);
  const activeLangOption = getLanguageOption(language);

  const [isEditingBiometrics, setIsEditingBiometrics] = useState<boolean>(false);
  const [isDaysModalOpen, setIsDaysModalOpen] = useState<boolean>(false);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState<boolean>(false);
  const [isLangModalOpen, setIsLangModalOpen] = useState<boolean>(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);
  const [weight, setWeight] = useState<string>(userProfile.weightKg ? String(userProfile.weightKg) : '');
  const [height, setHeight] = useState<string>(userProfile.heightCm ? String(userProfile.heightCm) : '');
  const [legLength, setLegLength] = useState<string>(
    userProfile.legLengthCm ? String(userProfile.legLengthCm) : ''
  );
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const displayName = userProfile.fullName || copy.athleteFallback;
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const handleSaveBiometrics = async () => {
    const w = parseFloat(weight);
    const h = parseFloat(height);
    const parsedLeg = legLength.trim() ? parseFloat(legLength) : NaN;

    if (isNaN(w) || isNaN(h)) {
      showAlert(copy.errorTitle, copy.invalidNumbers);
      return;
    }
    const l = !isNaN(parsedLeg) ? parsedLeg : Math.round(h * 0.53);

    await updateProfile({
      weightKg: w,
      heightCm: h,
      legLengthCm: l,
    });

    setIsEditingBiometrics(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleChangePassword = async () => {
    // Antes só mostrava "link enviado" sem enviar nada. Agora envia o e-mail de redefinição de verdade.
    const pc = getPasswordCopy(language);
    const email = userProfile.email || '';
    const res = await AuthService.requestPasswordReset(email);
    if (res.success) {
      showAlert(pc.resetSentTitle, `${pc.resetSentMsg} ${email}`);
    } else {
      showAlert(copy.changePassword, pc.resetError);
    }
  };

  const handleStripePortal = async () => {
    // O servidor identifica o cliente Stripe pelo login (token), nunca por um e-mail enviado pelo app
    const url = await SubscriptionService.getPortalUrl();
    if (url) {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.href = url;
      } else {
        await Linking.openURL(url);
      }
      return;
    }

    showAlert(copy.managePaymentsTitle, copy.managePaymentsMsg);
  };

  const handleSelectLanguage = (code: SupportedLanguage) => {
    setLanguage(code);
    setIsLangModalOpen(false);
  };

  const handleLogout = async () => {
    await logout();
  };

  const windowWidth = Dimensions.get('window').width;
  const isDesktop = windowWidth >= 768;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── HEADER MINIMALISTA ── */}
        <View style={styles.topHeader}>
          <View style={styles.titleSection}>
            <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
            <Text style={styles.title}>{copy.title}</Text>
          </View>

          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} activeOpacity={0.75}>
            <LogOut size={14} color="#A1A1AA" />
            <Text style={styles.logoutBtnText}>{copy.logout}</Text>
          </TouchableOpacity>
        </View>

        {/* ── CARD IDENTIDADE DO ATLETA ── */}
        <View style={styles.athleteCard}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitials}>{initials || 'AV'}</Text>
          </View>

          <View style={styles.athleteInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.athleteName} numberOfLines={1}>
                {displayName}
              </Text>
              <View style={styles.proBadge}>
                <Text style={styles.proBadgeText}>PRO</Text>
              </View>
            </View>
            <Text style={styles.athleteEmail} numberOfLines={1}>
              {userProfile.email || 'atleta@verticam.com'}
            </Text>
          </View>
        </View>

        {/* ── DADOS BIOMÉTRICOS (3 COLUNAS IGUAIS E ALINHADAS) ── */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionCategory}>{copy.biometricsEyebrow}</Text>
              <Text style={styles.sectionTitle}>{copy.biometricsTitle}</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                if (!isEditingBiometrics) {
                  setWeight(userProfile.weightKg ? String(userProfile.weightKg) : '');
                  setHeight(userProfile.heightCm ? String(userProfile.heightCm) : '');
                  setLegLength(userProfile.legLengthCm ? String(userProfile.legLengthCm) : '');
                }
                setIsEditingBiometrics(!isEditingBiometrics);
              }}
              style={styles.editActionBtn}
              activeOpacity={0.75}
            >
              <Edit2 size={12} color="#D4D4D8" />
              <Text style={styles.editActionBtnText}>
                {isEditingBiometrics ? copy.cancel : copy.edit}
              </Text>
            </TouchableOpacity>
          </View>

          {saveSuccess && (
            <View style={styles.saveAlert}>
              <Check size={14} color="#34D399" />
              <Text style={styles.saveAlertText}>{copy.savedSuccess}</Text>
            </View>
          )}

          {isEditingBiometrics ? (
            <View style={styles.editForm}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.weightInput}</Text>
                <TextInput
                  style={styles.input}
                  value={weight}
                  onChangeText={setWeight}
                  keyboardType="numeric"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.heightInput}</Text>
                <TextInput
                  style={styles.input}
                  value={height}
                  onChangeText={setHeight}
                  keyboardType="numeric"
                />
              </View>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveBiometrics}
                activeOpacity={0.88}
              >
                <Text style={styles.saveBtnText}>{copy.saveDataBtn}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.biometricsRow}>
              <View style={styles.bioItem}>
                <Weight size={15} color="#71717A" strokeWidth={2.2} />
                <Text style={styles.bioValue}>
                  {userProfile.weightKg ? userProfile.weightKg : '--'}
                  {userProfile.weightKg ? <Text style={styles.bioUnit}> kg</Text> : null}
                </Text>
                <Text style={styles.bioLabel}>{copy.weightShort}</Text>
              </View>

              <View style={styles.bioDivider} />

              <View style={styles.bioItem}>
                <Ruler size={15} color="#71717A" strokeWidth={2.2} />
                <Text style={styles.bioValue}>
                  {userProfile.heightCm ? userProfile.heightCm : '--'}
                  {userProfile.heightCm ? <Text style={styles.bioUnit}> cm</Text> : null}
                </Text>
                <Text style={styles.bioLabel}>{copy.heightShort}</Text>
              </View>
            </View>
          )}
        </View>

        {/* ── DIAS DE TREINO NA SEMANA (EDITÁVEL A QUALQUER MOMENTO) ── */}
        {(() => {
          const dayCycle = [1, 2, 3, 4, 5, 6, 0];
          const shortLabels = getFlowsCopy(language).onboarding.dayShortLabels;
          const activeDays = userProfile.workoutDays || [];
          const formattedDays = dayCycle
            .map((id, idx) => (activeDays.includes(id) ? shortLabels[idx] : null))
            .filter(Boolean)
            .join(' · ');
          const daysTitle =
            language === 'pt'
              ? 'Dias de treino'
              : language === 'it'
              ? 'Giorni di allenamento'
              : 'Workout days';
          const editLabel =
            language === 'pt' ? 'Alterar' : language === 'it' ? 'Modifica' : 'Edit';
          const noneLabel =
            language === 'pt'
              ? 'Nenhum dia selecionado'
              : language === 'it'
              ? 'Nessun giorno selezionato'
              : 'No days selected';

          return (
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Calendar size={15} color={Colors.primary} />
                  <Text style={styles.sectionTitle}>{daysTitle}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setIsDaysModalOpen(true)}
                  style={styles.editActionBtn}
                  activeOpacity={0.75}
                >
                  <Edit2 size={12} color="#D4D4D8" />
                  <Text style={styles.editActionBtnText}>{editLabel}</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ color: '#E4E4E7', fontSize: 14, fontWeight: '700' }}>
                {formattedDays || noneLabel}
              </Text>
            </View>
          );
        })()}

        <WorkoutDaysModal
          visible={isDaysModalOpen}
          onClose={() => setIsDaysModalOpen(false)}
        />

        {/* ── PAINEL ADMIN (só a conta do dono) ── */}
        {isAdmin && Platform.OS === 'web' ? (
          <TouchableOpacity
            style={styles.sectionCard}
            onPress={() => {
              if (typeof window !== 'undefined') window.location.href = '/admin';
            }}
            activeOpacity={0.82}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <BarChart3 size={16} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Painel admin</Text>
                  <Text style={{ color: '#A1A1AA', fontSize: 12, marginTop: 2 }}>
                    Vendas, origem do tráfego, teste A/B e VSL
                  </Text>
                </View>
              </View>
              <ChevronRight size={16} color="#71717A" />
            </View>
          </TouchableOpacity>
        ) : null}

        {/* ── INSTALAR COMO APP (IPHONE / ANDROID) ── */}
        <TouchableOpacity
          style={styles.sectionCard}
          onPress={() => setIsInstallGuideOpen(true)}
          activeOpacity={0.82}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Smartphone size={16} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>
                  {language === 'pt'
                    ? 'Instalar como App no celular'
                    : language === 'it'
                    ? 'Installa come App sul telefono'
                    : 'Install as App on your phone'}
                </Text>
                <Text style={{ color: '#A1A1AA', fontSize: 12, marginTop: 2 }}>
                  {language === 'pt'
                    ? 'Passo a passo para iPhone (Safari) e Android (Chrome)'
                    : language === 'it'
                    ? 'Guida passo-passo per iPhone (Safari) e Android (Chrome)'
                    : 'Step-by-step guide for iPhone (Safari) & Android (Chrome)'}
                </Text>
              </View>
            </View>
            <ChevronRight size={16} color="#71717A" />
          </View>
        </TouchableOpacity>

        <InstallAppGuideModal
          visible={isInstallGuideOpen}
          onClose={() => setIsInstallGuideOpen(false)}
        />

        {/* ── PREFERÊNCIAS & CONTA (CARD UNIFICADO) ── */}
        <View style={styles.sectionCard}>
          <View>
            <Text style={styles.sectionCategory}>{copy.settingsEyebrow}</Text>
            <Text style={styles.sectionTitle}>{copy.settingsTitle}</Text>
          </View>

          {/* Idioma clicável -> abre modal com os 11 idiomas */}
          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setIsLangModalOpen(true)}
            activeOpacity={0.7}
          >
            <View style={styles.settingsRowLeft}>
              <Globe size={16} color="#71717A" />
              <View style={{ flex: 1 }}>
                <Text style={styles.accountItemLabel}>{copy.languageLabel}</Text>
                <Text style={styles.accountItemValue} numberOfLines={1}>
                  {activeLangOption.nativeName}
                </Text>
              </View>
            </View>

            <View style={styles.langRowRight}>
              <View style={styles.langCodeBadge}>
                <Text style={styles.langCodeBadgeText}>{activeLangOption.badge}</Text>
              </View>
              <ChevronRight size={16} color="#52525B" />
            </View>
          </TouchableOpacity>

          {/* E-mail */}
          <View style={styles.settingsRow}>
            <View style={styles.settingsRowLeft}>
              <Mail size={16} color="#71717A" />
              <View style={{ flex: 1 }}>
                <Text style={styles.accountItemLabel}>{copy.accessEmail}</Text>
                <Text style={styles.accountItemValue} numberOfLines={1}>
                  {userProfile.email || 'atleta@verticam.com'}
                </Text>
              </View>
            </View>
          </View>

          {/* Senha */}
          <TouchableOpacity
            style={styles.settingsRow}
            onPress={handleChangePassword}
            activeOpacity={0.7}
          >
            <View style={styles.settingsRowLeft}>
              <Lock size={16} color="#71717A" />
              <View style={{ flex: 1 }}>
                <Text style={styles.accountItemLabel}>{copy.changePassword}</Text>
                <Text style={styles.accountItemSub}>••••••••••••</Text>
              </View>
            </View>
            <ChevronRight size={16} color="#52525B" />
          </TouchableOpacity>
        </View>

        {/* ── ASSINATURA & FATURAMENTO ── */}
        <SubscriptionPlanCard
          eyebrow={copy.subscriptionEyebrow}
          fallbackSubtitle={copy.unlimitedAccess}
          manageLabel={copy.managePayments}
          onManage={handleStripePortal}
        />

        {/* ── LEGAL & PRIVACIDADE (GDPR / LGPD) ── */}
        <View style={styles.sectionCard}>
          <View style={styles.subCardTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionCategory}>GDPR</Text>
              <Text style={styles.sectionTitle}>{legalCopy.profileCardTitle}</Text>
              <Text style={styles.subPlanCadence}>{legalCopy.profileCardSubtitle}</Text>
            </View>
            <ShieldCheck size={20} color={Colors.accentGreen} />
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            <TouchableOpacity
              style={[styles.stripePortalBtn, { flex: 1, minWidth: 120, marginTop: 0 }]}
              onPress={() => setLegalModalTab('privacy')}
              activeOpacity={0.85}
            >
              <Text style={styles.stripePortalBtnText}>{legalCopy.tabs.privacy}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.stripePortalBtn, { flex: 1, minWidth: 120, marginTop: 0 }]}
              onPress={() => setLegalModalTab('terms')}
              activeOpacity={0.85}
            >
              <Text style={styles.stripePortalBtnText}>{legalCopy.tabs.terms}</Text>
            </TouchableOpacity>
          </View>

          {/* Consentimentos (podem ser alterados a qualquer momento) */}
          <View style={[styles.settingsRow, { marginTop: 10 }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.accountItemLabel}>{consentCopy.marketingLabel}</Text>
              <Text style={styles.accountItemSub}>{consentCopy.marketingDesc}</Text>
            </View>
            <Switch value={marketingOn} onValueChange={toggleMarketing} />
          </View>
          <View style={styles.settingsRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.accountItemLabel}>{consentCopy.mlLabel}</Text>
              <Text style={styles.accountItemSub}>{consentCopy.mlDesc}</Text>
            </View>
            <Switch value={mlOn} onValueChange={toggleMl} />
          </View>
        </View>

        {/* ── EXCLUIR CONTA (GDPR / LGPD) ── */}
        <View style={{ marginTop: 18 }}>
          <DeleteAccountButton />
        </View>
      </ScrollView>

      <LegalDocumentModal
        visible={legalModalTab !== null}
        initialTab={legalModalTab || 'privacy'}
        onClose={() => setLegalModalTab(null)}
      />

      {/* ── MODAL PREMIUM DE SELEÇÃO DE IDIOMA (11 IDIOMAS) ── */}
      <Modal
        visible={isLangModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLangModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setIsLangModalOpen(false)}
        >
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{copy.selectLanguageTitle}</Text>
                <Text style={styles.modalSub}>{copy.selectLanguageSub}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsLangModalOpen(false)}
                activeOpacity={0.75}
              >
                <X size={16} color="#A1A1AA" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
            >
              {SUPPORTED_LANGUAGES.map((item, idx) => {
                const isSelected = item.code === language;
                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[
                      styles.modalLangRow,
                      idx > 0 && styles.modalLangRowBorder,
                      isSelected && styles.modalLangRowActive,
                    ]}
                    onPress={() => handleSelectLanguage(item.code)}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.modalCodePill,
                        isSelected && styles.modalCodePillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modalCodeText,
                          isSelected && styles.modalCodeTextActive,
                        ]}
                      >
                        {item.badge}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.modalLangName,
                          isSelected && styles.modalLangNameActive,
                        ]}
                      >
                        {item.nativeName}
                      </Text>
                      <Text style={styles.modalLangEng}>{item.englishName}</Text>
                    </View>

                    {isSelected && (
                      <View style={styles.modalCheckCircle}>
                        <Check size={12} color="#09090B" strokeWidth={3} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0B',
  },
  scrollContent: {
    padding: 16,
    paddingTop: 18,
    paddingBottom: 28,
    gap: 16,
  },
  scrollContentDesktop: {
    maxWidth: 680,
    alignSelf: 'center',
    width: '100%',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  titleSection: {
    gap: 3,
  },
  eyebrow: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.4,
  },
  title: {
    fontFamily: Fonts.display,
    fontSize: 25,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  logoutBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },

  // Identity Card
  athleteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#111114',
    borderWidth: 1.5,
    borderColor: '#E61E2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  athleteInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  athleteName: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  proBadge: {
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.45)',
  },
  proBadgeText: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  athleteEmail: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
  },

  // Sections
  sectionCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  sectionCategory: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: '#71717A',
    letterSpacing: 1.2,
  },
  sectionTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
    letterSpacing: -0.2,
  },
  editActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.55)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  editActionBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  saveAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 10,
    borderRadius: 10,
  },
  saveAlertText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // Equal 3-column Biometrics
  biometricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  bioItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  bioValue: {
    fontFamily: Fonts.mono,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
    marginTop: 2,
  },
  bioUnit: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '500',
    color: '#71717A',
  },
  bioLabel: {
    fontSize: 11,
    color: '#71717A',
    fontWeight: '500',
  },
  bioDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },

  // Edit Form
  editForm: {
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  input: {
    backgroundColor: '#111114',
    borderRadius: 10,
    height: 44,
    color: '#FFFFFF',
    paddingHorizontal: 14,
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  saveBtn: {
    backgroundColor: '#E61E2A',
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
    letterSpacing: 0.4,
  },

  // Unified Settings Rows
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    gap: 12,
  },
  settingsRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  langRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langCodeBadge: {
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.55)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  langCodeBadgeText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  accountItemLabel: {
    fontSize: 11,
    color: '#71717A',
    fontWeight: '500',
  },
  accountItemValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 1,
  },
  accountItemSub: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A1A1AA',
    letterSpacing: 2,
    marginTop: 1,
  },

  // Subscription
  subCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  subPlanCadence: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
  },
  activePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  activePillText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  stripeAuditLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  stripeAuditText: {
    fontSize: 11,
    color: '#71717A',
    flex: 1,
  },
  stripePortalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    height: 44,
    borderRadius: 11,
  },
  stripePortalBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },

  // Language Picker Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '78%',
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  modalTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  modalSub: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalList: {
    maxHeight: 380,
  },
  modalLangRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  modalLangRowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.04)',
  },
  modalLangRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  modalCodePill: {
    width: 34,
    height: 26,
    borderRadius: 7,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCodePillActive: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderColor: '#E61E2A',
  },
  modalCodeText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#A1A1AA',
    letterSpacing: 0.5,
  },
  modalCodeTextActive: {
    color: '#FFFFFF',
  },
  modalLangName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  modalLangNameActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modalLangEng: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 1,
  },
  modalCheckCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
