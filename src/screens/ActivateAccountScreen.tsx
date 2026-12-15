import React, { useState, useEffect } from 'react';
import { getPasswordCopy } from '../locales/passwordTranslations';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
} from 'react-native';
import {
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  Check,
  Ruler,
  Weight,
  HelpCircle,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Fonts } from '../theme/colors';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { VolleyballPosition } from '../types';
import { AuthService } from '../services/supabase';
import { clearAllLocalUserCaches } from '../utils/sessionDraftStorage';
import { getAuthPaywallCopy } from '../services/i18n';
import {
  InstallAppGuideModal,
  isRunningAsInstalledPwa,
} from '../components/InstallAppGuideModal';

const BACK_LABELS: Record<string, string> = {
  pt: 'Voltar',
  it: 'Indietro',
  en: 'Back',
  es: 'Volver',
  fr: 'Retour',
  de: 'Zurück',
  pl: 'Wstecz',
  tr: 'Geri',
  ru: 'Назад',
  ja: '戻る',
  ko: '뒤로',
};

function hasPaidActivationParams(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('login') === 'true') return false;
    return (
      params.get('payment') === 'success' ||
      Boolean(params.get('session_id')) ||
      params.get('activate') === 'true'
    );
  } catch {
    return false;
  }
}

export const ActivateAccountScreen: React.FC = () => {
  const {
    navigate,
    updateProfile,
    updateBaseline,
    reloadUserData,
    language,
  } = useApp();
  const copy = getAuthPaywallCopy(language).activate;
  const backLabel = BACK_LABELS[language] || BACK_LABELS.en;

  // Só libera criação de conta quando o usuário retornou do pagamento (Stripe).
  // No acesso direto / "Entrar", mostra exclusivamente o login.
  const [canSignup] = useState<boolean>(() => hasPaidActivationParams());
  const [mode, setMode] = useState<'signup' | 'login'>(() =>
    hasPaidActivationParams() ? 'signup' : 'login'
  );
  const [step, setStep] = useState<'credentials' | 'biometrics'>('credentials');

  // Credenciais
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [confirmEmail, setConfirmEmail] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Dados Biométricos essenciais para o motor VertiCam (sempre começam vazios para o atleta preencher os reais)
  const [weightKg, setWeightKg] = useState<string>('');
  const [heightCm, setHeightCm] = useState<string>('');
  const [legLengthCm, setLegLengthCm] = useState<string>('');
  const [position, setPosition] = useState<VolleyballPosition>('outside');
  const [equipment, setEquipment] = useState<'dumbbells' | 'barbell' | 'bodyweight'>('dumbbells');
  const [showLegHelp, setShowLegHelp] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [showInstallGuideAfterSignup, setShowInstallGuideAfterSignup] = useState<boolean>(false);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlEmail =
          params.get('email') || params.get('customer_email') || params.get('prefilled_email');
        if (urlEmail) {
          setEmail(decodeURIComponent(urlEmail));
        }
        if (params.get('login') === 'true') {
          setMode('login');
        }
      } catch {}
    }
  }, []);

  const handleBack = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const sameOriginRef =
          document.referrer &&
          new URL(document.referrer).origin === window.location.origin;
        if (sameOriginRef && window.history.length > 1) {
          window.history.back();
          return;
        }
      } catch {}
      window.location.href = '/lp';
      return;
    }
    navigate('Quiz');
  };

  const passwordCopy = getPasswordCopy(language);

  const handleForgotPassword = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage(passwordCopy.enterEmailFirst);
      return;
    }
    const res = await AuthService.requestPasswordReset(email);
    if (res.success) {
      setInfoMessage(`${passwordCopy.resetSentMsg} ${email.trim().toLowerCase()}`);
    } else {
      setErrorMessage(passwordCopy.resetError);
    }
  };

  const handleLoginSubmit = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    if (!email.trim() || !email.includes('@')) {
      setErrorMessage(copy.errors.invalidEmail);
      return;
    }
    if (password.length < 6) {
      setErrorMessage(copy.errors.passwordTooShort);
      return;
    }

    setLoading(true);
    try {
      const authRes = await AuthService.signIn(email.trim(), password);
      if (!authRes.success) {
        setLoading(false);
        setErrorMessage(copy.errors.invalidCredentials);
        return;
      }

      clearAllLocalUserCaches();
      // reloadUserData confere a assinatura no servidor; sem pagamento a trava mostra o paywall
      await reloadUserData();
      setLoading(false);
      navigate('Dashboard');
    } catch (err: any) {
      setLoading(false);
      setErrorMessage(err?.message || copy.errors.signInFailed);
    }
  };

  // Só avisa depois que a pessoa digitou o e-mail inteiro de novo (ou já passou do tamanho dele)
  const emailConfirmMismatch =
    confirmEmail.trim().length > 0 &&
    confirmEmail.trim().length >= email.trim().length &&
    confirmEmail.trim().toLowerCase() !== email.trim().toLowerCase();

  const handleSignupSubmit = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    if (fullName.trim().length < 2) {
      setErrorMessage(copy.errors.fullNameRequired);
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage(copy.errors.invalidEmail);
      return;
    }
    if (email.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
      setErrorMessage(copy.errors.emailsMismatch);
      return;
    }
    if (password.length < 6) {
      setErrorMessage(copy.errors.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(copy.errors.passwordsMismatch);
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = fullName.trim();

      const authResult = await AuthService.signUp(cleanEmail, password, cleanName);

      if (!authResult.success) {
        const msg = authResult.error || '';
        if (msg.toLowerCase().includes('already registered')) {
          const loginFallback = await AuthService.signIn(cleanEmail, password);
          if (!loginFallback.success) {
            setLoading(false);
            setMode('login');
            setErrorMessage(copy.errors.alreadyRegistered);
            return;
          }
        } else {
          setLoading(false);
          setErrorMessage(msg || copy.errors.createAccountError);
          return;
        }
      }

      if (authResult.needsEmailConfirmation) {
        setLoading(false);
        setMode('login');
        setInfoMessage(copy.errors.confirmEmailInfo);
        return;
      }

      clearAllLocalUserCaches();

      await updateProfile({
        fullName: cleanName,
        email: cleanEmail,
        hasCompletedInitialEvaluation: false,
      });

      await reloadUserData();
      setLoading(false);
      if (!isRunningAsInstalledPwa()) {
        setShowInstallGuideAfterSignup(true);
      } else {
        navigate('OnboardingTutorial');
      }
    } catch (err: any) {
      setLoading(false);
      setErrorMessage(err?.message || copy.errors.saveProfileError);
    }
  };

  const positions: { id: VolleyballPosition; label: string }[] = [
    { id: 'outside', label: copy.positions.outside },
    { id: 'opposite', label: copy.positions.opposite },
    { id: 'middle', label: copy.positions.middle },
    { id: 'setter', label: copy.positions.setter },
    { id: 'libero', label: copy.positions.libero },
    { id: 'beach', label: copy.positions.beach },
  ];

  const equipments: { id: 'dumbbells' | 'barbell' | 'bodyweight'; label: string }[] = [
    { id: 'dumbbells', label: copy.equipments.dumbbells },
    { id: 'barbell', label: copy.equipments.barbell },
    { id: 'bodyweight', label: copy.equipments.bodyweight },
  ];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.keyboardContainer}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {/* Botão Voltar */}
          <TouchableOpacity
            onPress={handleBack}
            activeOpacity={0.75}
            style={styles.topBackBtn}
          >
            <ArrowLeft size={15} color="#A1A1AA" strokeWidth={2.3} />
            <Text style={styles.topBackBtnText}>{backLabel}</Text>
          </TouchableOpacity>

          {/* Logo VertiCam */}
          <View style={styles.logoWrapper}>
            <VertiCamLogo size="medium" />
          </View>

          {/* Quem volta do pagamento: confirmação de que a compra deu certo (sem abas Criar/Entrar) */}
          {canSignup && mode === 'signup' ? (
            <View style={styles.infoBox}>
              <Text style={styles.paidBannerTitle}>{copy.paidBannerTitle}</Text>
              <Text style={styles.infoText}>{copy.paidBannerText}</Text>
            </View>
          ) : null}

          {infoMessage && (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>{infoMessage}</Text>
            </View>
          )}

          {errorMessage && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          {/* ═══════════════════ MODO ENTRAR ═══════════════════ */}
          {mode === 'login' ? (
            <View style={styles.formSection}>
              <View style={styles.headerBox}>
                <Text style={styles.title}>{copy.loginTitle}</Text>
                <Text style={styles.subtitle}>{copy.loginSubtitle}</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.emailLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Mail size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder={copy.emailPlaceholder}
                    placeholderTextColor="#52525B"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.passwordLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Lock size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { paddingRight: 44 }]}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor="#52525B"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setShowPassword(!showPassword)}
                    activeOpacity={0.7}
                  >
                    {showPassword ? <EyeOff size={16} color="#71717A" /> : <Eye size={16} color="#71717A" />}
                  </TouchableOpacity>
                </View>
                <TouchableOpacity onPress={handleForgotPassword} activeOpacity={0.7} style={{ alignSelf: 'flex-end', marginTop: 8 }}>
                  <Text style={{ color: '#A1A1AA', fontSize: 13, textDecorationLine: 'underline' }}>
                    {passwordCopy.forgotLink}
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleLoginSubmit}
                disabled={loading}
                activeOpacity={0.88}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.primaryBtnText}>{copy.signInBtn}</Text>
                    <ArrowRight size={17} color="#FFFFFF" strokeWidth={2.5} />
                  </>
                )}
              </TouchableOpacity>
              {canSignup ? (
                <TouchableOpacity
                  onPress={() => {
                    setMode('signup');
                    setStep('credentials');
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                  activeOpacity={0.7}
                  style={styles.switchModeLink}
                >
                  <Text style={styles.switchModeLinkText}>{copy.noAccountLink}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            /* ═══════════════════ CRIAR CONTA (APENAS NOME, E-MAIL E SENHA) ═══════════════════ */
            <View style={styles.formSection}>
              <View style={styles.headerBox}>
                <Text style={styles.title}>{copy.signupTitle}</Text>
                <Text style={styles.subtitle}>{copy.signupSubtitle}</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.fullNameLabel}</Text>
                <View style={styles.inputWrapper}>
                  <User size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder={copy.fullNamePlaceholder}
                    placeholderTextColor="#52525B"
                    autoCapitalize="words"
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.emailLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Mail size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder={copy.emailPlaceholder}
                    placeholderTextColor="#52525B"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.confirmEmailLabel}</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    emailConfirmMismatch ? styles.inputWrapperError : null,
                  ]}
                >
                  <Mail size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={confirmEmail}
                    onChangeText={setConfirmEmail}
                    placeholder={copy.confirmEmailPlaceholder}
                    placeholderTextColor="#52525B"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="off"
                    importantForAutofill="no"
                    {...({ onPaste: (e: any) => e?.preventDefault?.() } as any)}
                  />
                </View>
                {emailConfirmMismatch ? (
                  <Text style={styles.fieldErrorText}>{copy.errors.emailsMismatch}</Text>
                ) : null}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.createPasswordLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Lock size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { paddingRight: 44 }]}
                    value={password}
                    onChangeText={setPassword}
                    placeholder={copy.minCharsPlaceholder}
                    placeholderTextColor="#52525B"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setShowPassword(!showPassword)}
                    activeOpacity={0.7}
                  >
                    {showPassword ? <EyeOff size={16} color="#71717A" /> : <Eye size={16} color="#71717A" />}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.confirmPasswordLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Lock size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder={copy.repeatPasswordPlaceholder}
                    placeholderTextColor="#52525B"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleSignupSubmit}
                disabled={loading}
                activeOpacity={0.88}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.primaryBtnText}>{copy.createProfileBtn}</Text>
                    <ArrowRight size={17} color="#FFFFFF" strokeWidth={2.5} />
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setInfoMessage(null);
                }}
                activeOpacity={0.7}
                style={styles.switchModeLink}
              >
                <Text style={styles.switchModeLinkText}>{copy.haveAccountLink}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
      <InstallAppGuideModal
        visible={showInstallGuideAfterSignup}
        onClose={() => {
          setShowInstallGuideAfterSignup(false);
          navigate('OnboardingTutorial');
        }}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: '#0A0A0B',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 36,
    paddingBottom: 56,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#18181B',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 22,
    gap: 16,
  },
  logoWrapper: {
    alignItems: 'center',
    marginBottom: 2,
  },
  modeToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#111114',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: '#E61E2A',
  },
  modeTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#A1A1AA',
  },
  topBackBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  topBackBtnText: {
    color: '#A1A1AA',
    fontSize: 12.5,
    fontWeight: '600',
  },
  modeTabTextActive: {
    color: '#FFFFFF',
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 6,
  },
  stepRail: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  stepRailDone: {
    backgroundColor: '#A3151E',
  },
  stepRailActive: {
    backgroundColor: '#E61E2A',
  },
  headerBox: {
    gap: 4,
  },
  title: {
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    color: '#A1A1AA',
    lineHeight: 18,
  },
  infoBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderRadius: 12,
    padding: 12,
  },
  paidBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#34D399',
    marginBottom: 2,
  },
  switchModeLink: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 2,
  },
  switchModeLinkText: {
    fontSize: 12.5,
    color: '#A1A1AA',
    textDecorationLine: 'underline',
  },
  infoText: {
    fontSize: 12,
    color: '#6EE7B7',
    lineHeight: 17,
  },
  errorBox: {
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.4)',
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
    color: '#FCA5A5',
    lineHeight: 17,
  },
  formSection: {
    gap: 14,
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 10,
  },
  inputGroup: {
    gap: 6,
  },
  labelWithHelp: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  helpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  helpBtnText: {
    fontSize: 11,
    color: '#A1A1AA',
    fontWeight: '600',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  inputIcon: {
    marginRight: 9,
  },
  inputWrapperError: {
    borderColor: 'rgba(244, 63, 74, 0.75)',
  },
  fieldErrorText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 16,
    color: '#F87171',
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
  },
  eyeBtn: {
    position: 'absolute',
    right: 12,
    padding: 4,
  },
  legHelpCard: {
    backgroundColor: '#111114',
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  legHelpBody: {
    fontSize: 11.5,
    color: '#A1A1AA',
    lineHeight: 16,
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  chipItemSelected: {
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    borderColor: '#E61E2A',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  chipTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  equipmentColumn: {
    gap: 8,
  },
  equipmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  equipmentItemSelected: {
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    borderColor: '#E61E2A',
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    backgroundColor: '#E61E2A',
    borderColor: '#E61E2A',
  },
  equipmentLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A1A1AA',
    flex: 1,
  },
  equipmentLabelSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: '#E61E2A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    height: 50,
    borderRadius: 14,
    marginTop: 4,
  },
  primaryBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  backBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  backBtnText: {
    color: '#A1A1AA',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
