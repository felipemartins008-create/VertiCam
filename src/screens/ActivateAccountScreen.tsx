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

export const ActivateAccountScreen: React.FC = () => {
  const {
    navigate,
    updateProfile,
    updateBaseline,
    reloadUserData,
    language,
  } = useApp();
  const copy = getAuthPaywallCopy(language).activate;

  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [step, setStep] = useState<'credentials' | 'biometrics'>('credentials');

  // Credenciais
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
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

  const handleCredentialsNext = () => {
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
    if (password.length < 6) {
      setErrorMessage(copy.errors.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(copy.errors.passwordsMismatch);
      return;
    }

    setStep('biometrics');
  };

  const handleFinalSignupSubmit = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    const weightNum = parseFloat(weightKg);
    const heightNum = parseFloat(heightCm);
    const parsedLeg = legLengthCm.trim() ? parseFloat(legLengthCm) : NaN;

    if (isNaN(weightNum) || weightNum < 40 || weightNum > 160) {
      setErrorMessage(copy.errors.invalidWeight);
      return;
    }
    if (isNaN(heightNum) || heightNum < 140 || heightNum > 230) {
      setErrorMessage(copy.errors.invalidHeight);
      return;
    }
    // Comprimento da perna é opcional (não é usado no cálculo da câmera): se vazio, estima 53% da altura.
    if (legLengthCm.trim() && (isNaN(parsedLeg) || parsedLeg < 60 || parsedLeg > 130)) {
      setErrorMessage(copy.errors.invalidLegLength);
      return;
    }
    const legNum = !isNaN(parsedLeg) ? parsedLeg : Math.round(heightNum * 0.53);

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
            setStep('credentials');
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
        setStep('credentials');
        setInfoMessage(copy.errors.confirmEmailInfo);
        return;
      }

      clearAllLocalUserCaches();

      await updateProfile({
        fullName: cleanName,
        email: cleanEmail,
        weightKg: weightNum,
        heightCm: heightNum,
        legLengthCm: legNum,
        position,
        availableEquipment: equipment,
        hasCompletedInitialEvaluation: false,
      });

      updateBaseline({
        user_weight: weightNum,
        user_height: heightNum,
        user_leg_length_cm: legNum,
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
          {/* Logo VertiCam */}
          <View style={styles.logoWrapper}>
            <VertiCamLogo size="medium" />
          </View>

          {/* Alternador Criar Conta / Entrar */}
          <View style={styles.modeToggleRow}>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'signup' && styles.modeTabActive]}
              onPress={() => {
                setMode('signup');
                setStep('credentials');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.modeTabText, mode === 'signup' && styles.modeTabTextActive]}>
                {copy.tabSignup}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
              onPress={() => {
                setMode('login');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.modeTabText, mode === 'login' && styles.modeTabTextActive]}>
                {copy.tabLogin}
              </Text>
            </TouchableOpacity>
          </View>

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
            </View>
          ) : step === 'credentials' ? (
            /* ═══════════════════ CRIAR CONTA — PASSO 1 ═══════════════════ */
            <View style={styles.formSection}>
              <View style={styles.stepperRow}>
                <View style={[styles.stepRail, styles.stepRailActive]} />
                <View style={styles.stepRail} />
              </View>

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
                style={styles.primaryBtn}
                onPress={handleCredentialsNext}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryBtnText}>{copy.continueBiometricsBtn}</Text>
                <ArrowRight size={17} color="#FFFFFF" strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          ) : (
            /* ═══════════════════ CRIAR CONTA — PASSO 2 (BIOMETRIA) ═══════════════════ */
            <View style={styles.formSection}>
              <View style={styles.stepperRow}>
                <View style={[styles.stepRail, styles.stepRailDone]} />
                <View style={[styles.stepRail, styles.stepRailActive]} />
              </View>

              <View style={styles.headerBox}>
                <Text style={styles.title}>{copy.biometricsTitle}</Text>
                <Text style={styles.subtitle}>{copy.biometricsSubtitle}</Text>
              </View>

              <View style={styles.rowTwoCols}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>{copy.weightLabel}</Text>
                  <View style={styles.inputWrapper}>
                    <Weight size={16} color="#71717A" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      value={weightKg}
                      onChangeText={setWeightKg}
                      placeholder={copy.weightPlaceholder}
                      placeholderTextColor="#52525B"
                      keyboardType="numeric"
                    />
                  </View>
                </View>

                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>{copy.heightLabel}</Text>
                  <View style={styles.inputWrapper}>
                    <Ruler size={16} color="#71717A" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      value={heightCm}
                      onChangeText={setHeightCm}
                      placeholder={copy.heightPlaceholder}
                      placeholderTextColor="#52525B"
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelWithHelp}>
                  <Text style={styles.inputLabel}>{copy.legLengthLabel}</Text>
                  <TouchableOpacity
                    onPress={() => setShowLegHelp(!showLegHelp)}
                    activeOpacity={0.7}
                    style={styles.helpBtn}
                  >
                    <HelpCircle size={13} color="#A1A1AA" />
                    <Text style={styles.helpBtnText}>{copy.howToMeasure}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.inputWrapper}>
                  <Ruler size={16} color="#71717A" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={legLengthCm}
                    onChangeText={setLegLengthCm}
                    placeholder={copy.legLengthPlaceholder}
                    placeholderTextColor="#52525B"
                    keyboardType="numeric"
                  />
                </View>

                {showLegHelp && (
                  <View style={styles.legHelpCard}>
                    <Text style={styles.legHelpBody}>{copy.legHelpBody}</Text>
                  </View>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.primaryPositionLabel}</Text>
                <View style={styles.chipsGrid}>
                  {positions.map((p) => {
                    const selected = position === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.chipItem, selected && styles.chipItemSelected]}
                        onPress={() => setPosition(p.id)}
                        activeOpacity={0.8}
                      >
                        {selected && <Check size={12} color="#FFFFFF" strokeWidth={3} />}
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {p.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{copy.primaryEquipmentLabel}</Text>
                <View style={styles.equipmentColumn}>
                  {equipments.map((eq) => {
                    const selected = equipment === eq.id;
                    return (
                      <TouchableOpacity
                        key={eq.id}
                        style={[styles.equipmentItem, selected && styles.equipmentItemSelected]}
                        onPress={() => setEquipment(eq.id)}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.radioCircle, selected && styles.radioCircleActive]}>
                          {selected && <Check size={10} color="#FFFFFF" strokeWidth={3} />}
                        </View>
                        <Text style={[styles.equipmentLabel, selected && styles.equipmentLabelSelected]}>
                          {eq.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleFinalSignupSubmit}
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
                onPress={() => setStep('credentials')}
                style={styles.backBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.backBtnText}>{copy.backToCredentials}</Text>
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
