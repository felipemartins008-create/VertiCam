import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Dimensions,
  TextInput,
} from 'react-native';
import {
  Activity,
  Calendar,
  Camera,
  ArrowRight,
  ArrowLeft,
  Check,
  Zap,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  Play,
  LogOut,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors, Fonts } from '../theme/colors';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { JumpTutorialPlayer } from '../components/JumpTutorialPlayer';
import { fmt, getAppCopy, getFlowsCopy } from '../services/i18n';
import { loadOnboardingStep, saveOnboardingStep } from '../utils/sessionDraftStorage';

const INTRO_WATCHED_KEY = 'vc_intro_app_video_watched';
const DAY_CYCLE = [1, 2, 3, 4, 5, 6, 0]; // Seg, Ter, Qua, Qui, Sex, Sáb, Dom
const getCycleIndex = (dayId: number) => DAY_CYCLE.indexOf(dayId);

const areDaysConsecutive = (dayA: number, dayB: number): boolean => {
  const idxA = getCycleIndex(dayA);
  const idxB = getCycleIndex(dayB);
  if (idxA === -1 || idxB === -1) return false;
  const diff = Math.abs(idxA - idxB);
  return diff === 1 || diff === 6; // diff === 6 é Dom (idx 6) e Seg (idx 0)
};

export const OnboardingTutorialScreen: React.FC = () => {
  const {
    navigate,
    logout,
    userProfile,
    updateProfile,
    updateBaseline,
    jumpHistory,
    officialEvaluations,
    language,
  } = useApp();
  const copy = getFlowsCopy(language).onboarding;
  const logoutLabel = getAppCopy(language).profile.logout;

  // Se Peso e Altura já foram salvos no cadastro (ActivateAccountScreen), pula o passo 1 repetido
  // e cai direto na escolha dos dias de treino (Passo 1 de 5 -> Passo 2 de 5 Aquecimento).
  const hasSavedBiometrics = Boolean(userProfile.weightKg > 0 && userProfile.heightCm > 0);
  // Quem já escolheu os dias e ainda não enviou a avaliação inicial volta sempre para o
  // vídeo de apresentação do app (Passo 3), com o botão para a avaliação inicial.
  const hasChosenDays = Boolean(userProfile.workoutDays && userProfile.workoutDays.length > 0);
  const isEvaluatedAtStart = Boolean(
    userProfile.hasCompletedInitialEvaluation || officialEvaluations.length > 0 || jumpHistory.length > 0
  );
  const [step, setStep] = useState<1 | 2 | 3>(() => {
    const saved = loadOnboardingStep();
    if (saved) return hasSavedBiometrics && saved === 1 ? 2 : saved;
    if (hasSavedBiometrics && hasChosenDays && !isEvaluatedAtStart) return 3;
    return hasSavedBiometrics ? 2 : 1;
  });

  // Passo 3 tem duas fases: o vídeo de apresentação do app (obrigatório) e, depois do botão
  // "Ir para a avaliação inicial", o vídeo de aquecimento da avaliação. Ao voltar para esta tela,
  // começa sempre pelo vídeo de apresentação.
  const [prepPhase, setPrepPhase] = useState<'intro' | 'warmup'>('intro');
  const [introWatched, setIntroWatched] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(INTRO_WATCHED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const scrollRef = useRef<ScrollView | null>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step, prepPhase]);
  const markIntroWatched = () => {
    setIntroWatched(true);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(INTRO_WATCHED_KEY, '1');
    } catch {}
  };

  useEffect(() => {
    if (hasSavedBiometrics && step === 1) {
      setStep(2);
    }
  }, [hasSavedBiometrics, step]);

  const hasEditedWeightRef = useRef(false);
  const hasEditedHeightRef = useRef(false);
  const hasEditedDaysRef = useRef(false);

  // Dados físicos do perfil (vazios se ainda não preenchidos)
  const [weightInput, setWeightInput] = useState<string>(
    userProfile.weightKg > 0 ? String(userProfile.weightKg) : ''
  );
  const [heightInput, setHeightInput] = useState<string>(
    userProfile.heightCm > 0 ? String(userProfile.heightCm) : ''
  );
  const [bioError, setBioError] = useState<string | null>(null);

  // Dias de treino selecionados
  const [selectedDays, setSelectedDays] = useState<number[]>(
    userProfile.workoutDays && userProfile.workoutDays.length > 0 ? userProfile.workoutDays : []
  );
  const [consecutiveWarning, setConsecutiveWarning] = useState<string | null>(null);

  useEffect(() => {
    saveOnboardingStep(step);
  }, [step]);

  useEffect(() => {
    if (!hasEditedWeightRef.current && userProfile.weightKg > 0) {
      setWeightInput(String(userProfile.weightKg));
    }
  }, [userProfile.weightKg]);

  useEffect(() => {
    if (!hasEditedHeightRef.current && userProfile.heightCm > 0) {
      setHeightInput(String(userProfile.heightCm));
    }
  }, [userProfile.heightCm]);

  useEffect(() => {
    if (
      !hasEditedDaysRef.current &&
      userProfile.workoutDays &&
      userProfile.workoutDays.length > 0
    ) {
      setSelectedDays(userProfile.workoutDays);
    }
  }, [userProfile.workoutDays]);

  const daysOfWeek = [1, 2, 3, 4, 5, 6, 0].map((id, idx) => ({
    id,
    label: copy.dayShortLabels[idx] || '',
  }));

  const toggleDay = (dayId: number) => {
    hasEditedDaysRef.current = true;
    if (selectedDays.includes(dayId)) {
      setSelectedDays(selectedDays.filter((d) => d !== dayId));
      setConsecutiveWarning(null);
    } else {
      // Verifica se o dia clicado é consecutivo a algum dia já selecionado
      const hasConsecutive = selectedDays.some((existingDay) =>
        areDaysConsecutive(dayId, existingDay)
      );

      if (hasConsecutive) {
        setConsecutiveWarning(copy.consecutiveWarning);
        return;
      }

      setConsecutiveWarning(null);
      setSelectedDays([...selectedDays, dayId]);
    }
  };

  const applyPreset = (presetDays: number[]) => {
    hasEditedDaysRef.current = true;
    setSelectedDays(presetDays);
    setConsecutiveWarning(null);
  };

  const handleStep1Continue = async () => {
    setBioError(null);
    const w = parseFloat(weightInput);
    const h = parseFloat(heightInput);
    if (isNaN(w) || w < 40 || w > 180) {
      setBioError(copy.invalidWeight);
      return;
    }
    if (isNaN(h) || h < 130 || h > 235) {
      setBioError(copy.invalidHeight);
      return;
    }
    await updateProfile({ weightKg: w, heightCm: h });
    updateBaseline({ user_weight: w, user_height: h });
    setStep(2);
  };

  const handleStep2Continue = async () => {
    if (selectedDays.length === 0) {
      setConsecutiveWarning(copy.selectAtLeastOne);
      return;
    }
    const alreadyEvaluated = Boolean(
      userProfile.hasCompletedInitialEvaluation ||
        officialEvaluations.length > 0 ||
        jumpHistory.length > 0
    );
    if (alreadyEvaluated) {
      await updateProfile({
        workoutDays: selectedDays,
        hasCompletedInitialEvaluation: true,
      });
      navigate('Dashboard');
      return;
    }
    await updateProfile({ workoutDays: selectedDays });
    setStep(3);
  };

  const handleStartInitialEvaluation = async () => {
    await updateProfile({
      workoutDays: selectedDays,
    });
    navigate('BaselineEvaluation');
  };

  const windowWidth = Dimensions.get('window').width;
  const isDesktop = windowWidth >= 768;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Logo & Voltar */}
        <View style={styles.topHeader}>
          <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            {step > (hasSavedBiometrics ? 2 : 1) ? (
              <TouchableOpacity
                onPress={() => {
                  if (step === 3 && prepPhase === 'warmup') {
                    setPrepPhase('intro');
                    return;
                  }
                  setStep((step - 1) as 1 | 2);
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  backgroundColor: '#18181B',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                accessibilityLabel={copy.back}
                activeOpacity={0.8}
              >
                <ArrowLeft size={16} color="#D4D4D8" />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 38 }} />
            )}
            <VertiCamLogo size="large" />
            <TouchableOpacity
              onPress={() => {
                logout();
              }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: '#18181B',
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.1)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityLabel={logoutLabel}
              activeOpacity={0.8}
            >
              <LogOut size={16} color="#A1A1AA" />
            </TouchableOpacity>
          </View>

          {/* Barra de Progresso Unificada (Passo 1..5 até Resultados da Avaliação) */}
          {(() => {
            const displayStep = hasSavedBiometrics ? step - 1 : step;
            const totalSteps = hasSavedBiometrics ? 5 : 6;
            const stepText =
              language === 'pt'
                ? `PASSO ${displayStep} DE ${totalSteps}`
                : language === 'it'
                ? `FASE ${displayStep} DI ${totalSteps}`
                : `STEP ${displayStep} OF ${totalSteps}`;
            return (
              <View style={{ width: '100%', marginTop: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.primary, letterSpacing: 0.6 }}>
                    {stepText}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#94A3B8', fontWeight: '600' }}>
                    {step === 1 && copy.step1Label}
                    {step === 2 && copy.step2Label}
                    {step === 3 && copy.step3Label}
                  </Text>
                </View>
                <View style={{ height: 6, width: '100%', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${(displayStep / totalSteps) * 100}%`, backgroundColor: Colors.primary, borderRadius: 3 }} />
                </View>
              </View>
            );
          })()}
        </View>

        {/* ══════════════════════════════════════════════════════════════
            PASSO 1: DADOS BÁSICOS + BOAS-VINDAS DIDÁTICAS
        ══════════════════════════════════════════════════════════════ */}
        {step === 1 && (
          <View style={{ width: '100%', gap: 16 }}>
            <View style={{ alignItems: 'center', marginBottom: 4 }}>
              <Text style={styles.mainTitle}>{copy.step1Title}</Text>
              <Text style={styles.mainSubtitle}>{copy.step1Subtitle}</Text>
            </View>

            <View style={styles.tutorialCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>1</Text>
                </View>
                <View style={styles.cardHeaderTexts}>
                  <Text style={styles.cardCategory}>{copy.paramsEyebrow}</Text>
                  <Text style={styles.cardTitle}>{copy.paramsTitle}</Text>
                </View>
              </View>

              <Text style={styles.cardDescription}>{copy.paramsDesc}</Text>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#94A3B8' }}>
                    {copy.weightLabel}
                  </Text>
                  <TextInput
                    value={weightInput}
                    onChangeText={(val) => {
                      hasEditedWeightRef.current = true;
                      setWeightInput(val);
                    }}
                    keyboardType="numeric"
                    placeholder="78"
                    placeholderTextColor="#475569"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.14)',
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      color: '#FFFFFF',
                      fontSize: 16,
                      fontWeight: '700',
                    }}
                  />
                </View>

                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#94A3B8' }}>
                    {copy.heightLabel}
                  </Text>
                  <TextInput
                    value={heightInput}
                    onChangeText={(val) => {
                      hasEditedHeightRef.current = true;
                      setHeightInput(val);
                    }}
                    keyboardType="numeric"
                    placeholder="185"
                    placeholderTextColor="#475569"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.14)',
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      color: '#FFFFFF',
                      fontSize: 16,
                      fontWeight: '700',
                    }}
                  />
                </View>
              </View>

              {bioError && (
                <Text style={{ color: '#EF4444', fontSize: 12, fontWeight: '700' }}>{bioError}</Text>
              )}
            </View>

            <View style={styles.ctaBottomContainer}>
              <TouchableOpacity
                style={styles.singleActionButton}
                onPress={handleStep1Continue}
                activeOpacity={0.88}
              >
                <Text style={styles.singleActionButtonText}>{copy.continueBtn}</Text>
                <ArrowRight size={20} color="#FFFFFF" strokeWidth={3} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════
            PASSO 2: ESCOLHA DOS DIAS DE TREINO
        ══════════════════════════════════════════════════════════════ */}
        {step === 2 && (
          <View style={{ width: '100%', gap: 16 }}>
            <View style={{ alignItems: 'center', marginBottom: 4 }}>
              <Text style={styles.mainTitle}>{copy.step2Title}</Text>
              <Text style={styles.mainSubtitle}>{copy.step2Subtitle}</Text>
            </View>

            <View style={styles.tutorialCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>2</Text>
                </View>
                <View style={styles.cardHeaderTexts}>
                  <Text style={styles.cardCategory}>{copy.weeklyPlanEyebrow}</Text>
                  <Text style={styles.cardTitle}>{copy.weeklyPlanTitle}</Text>
                </View>
                <View style={styles.iconCircle}>
                  <Calendar size={20} color={Colors.primary} strokeWidth={2.5} />
                </View>
              </View>

              {/* Seletor Dias da Semana */}
              <View style={styles.daysSelectorRow}>
                {daysOfWeek.map((day) => {
                  const isSelected = selectedDays.includes(day.id);
                  return (
                    <TouchableOpacity
                      key={day.id}
                      style={[styles.dayButton, isSelected && styles.dayButtonSelected]}
                      onPress={() => toggleDay(day.id)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.dayButtonText, isSelected && styles.dayButtonTextSelected]}>
                        {day.label}
                      </Text>
                      {isSelected && (
                        <View style={styles.daySelectedDot}>
                          <Check size={8} color="#000000" strokeWidth={3.5} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Alerta de Dias Consecutivos Bloqueados */}
              {consecutiveWarning && (
                <View style={styles.consecutiveWarningBox}>
                  <AlertTriangle size={18} color="#F59E0B" style={{ marginTop: 2 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.consecutiveWarningTitle}>
                      {copy.restRequiredTitle}
                    </Text>
                    <Text style={styles.consecutiveWarningText}>{consecutiveWarning}</Text>
                  </View>
                </View>
              )}

              {/* Sugestões Rápidas Seguras */}
              <View style={styles.presetsContainer}>
                <Text style={styles.presetsLabel}>{copy.quickPresets}</Text>
                <View style={styles.presetButtonsRow}>
                  <TouchableOpacity
                    style={[
                      styles.presetBtn,
                      selectedDays.length === 3 && selectedDays.includes(1) && selectedDays.includes(3) && selectedDays.includes(5) && styles.presetBtnActive,
                    ]}
                    onPress={() => applyPreset([1, 3, 5])}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.presetBtnText}>{copy.presetMonWedFri}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.presetBtn,
                      selectedDays.length === 3 && selectedDays.includes(2) && selectedDays.includes(4) && selectedDays.includes(6) && styles.presetBtnActive,
                    ]}
                    onPress={() => applyPreset([2, 4, 6])}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.presetBtnText}>{copy.presetTueThuSat}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.daysSummaryRow}>
                <Zap size={13} color={selectedDays.length > 0 ? "#10B981" : "#94A3B8"} />
                <Text style={styles.daysSummaryText}>
                  {selectedDays.length > 0 ? (
                    <>
                      {copy.selectedPrefix}
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                        {`${selectedDays.length} ${selectedDays.length === 1 ? copy.daySingular : copy.dayPlural}${copy.perWeek ? ` ${copy.perWeek}` : ''}`}
                      </Text>
                    </>
                  ) : (
                    copy.noDaysSelected
                  )}
                </Text>
              </View>
            </View>

            <View style={styles.ctaBottomContainer}>
              <TouchableOpacity
                style={[styles.singleActionButton, selectedDays.length === 0 && { opacity: 0.5 }]}
                onPress={handleStep2Continue}
                activeOpacity={0.88}
              >
                <Text style={styles.singleActionButtonText}>{copy.confirmDaysBtn}</Text>
                <ArrowRight size={20} color="#FFFFFF" strokeWidth={3} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ══════════════════════════════════════════════════════════════
            PASSO 3: EXPLICAÇÃO DIDÁTICA DA AVALIAÇÃO INICIAL
        ══════════════════════════════════════════════════════════════ */}
        {step === 3 && prepPhase === 'intro' && (
          <View style={{ width: '100%', gap: 14 }}>
            <View style={styles.tutorialHeroTitleBox}>
              <View style={styles.tutorialHeroPill}>
                <View style={styles.tutorialHeroPillDot} />
                <Text style={styles.tutorialHeroPillText}>
                  {language === 'pt'
                    ? 'VÍDEO OBRIGATÓRIO'
                    : language === 'it'
                    ? 'VIDEO OBBLIGATORIO'
                    : 'REQUIRED VIDEO'}
                </Text>
              </View>
              <Text style={styles.tutorialHeroTitle}>
                {language === 'pt' ? 'Conheça o ' : language === 'it' ? 'Scopri ' : 'Meet '}
                <Text style={styles.tutorialHeroTitleRed}>
                  {language === 'pt'
                    ? 'VertiCam por dentro'
                    : language === 'it'
                    ? 'VertiCam da dentro'
                    : 'VertiCam inside out'}
                </Text>
              </Text>
              <View style={styles.tutorialHeroUnderline} />
            </View>

            {/* Apresentação do app: obrigatória; o botão para a avaliação inicial aparece no fim do vídeo
                (e já fica liberado para quem assistiu inteiro uma vez neste aparelho). */}
            <JumpTutorialPlayer
              singleVideo="intro"
              requireComplete={!introWatched}
              preventSkip
              hideCtaUntilComplete
              showLanguageSelector
              hideHeader
              onCompleted={markIntroWatched}
              ctaLabel={
                language === 'pt'
                  ? 'IR PARA A AVALIAÇÃO INICIAL'
                  : language === 'it'
                  ? 'VAI ALLA VALUTAZIONE INIZIALE'
                  : 'GO TO THE INITIAL ASSESSMENT'
              }
              onReadyToRecord={() => setPrepPhase('warmup')}
            />
          </View>
        )}

        {step === 3 && prepPhase === 'warmup' && (
          <View style={{ width: '100%', gap: 14 }}>
            {/* TÍTULO BONITO E CHAMATIVO */}
            <View style={styles.tutorialHeroTitleBox}>
              <View style={styles.tutorialHeroPill}>
                <View style={styles.tutorialHeroPillDot} />
                <Text style={styles.tutorialHeroPillText}>{copy.prepVideoPill}</Text>
              </View>

              <Text style={styles.tutorialHeroTitle}>
                {copy.tutorialTitlePrefix}
                <Text style={styles.tutorialHeroTitleRed}>
                  {copy.tutorialTitleHighlight}
                </Text>
              </Text>

              <View style={styles.tutorialHeroUnderline} />
            </View>

            {/* PASSO 1 DA AVALIAÇÃO: VÍDEO DE AQUECIMENTO OBRIGATÓRIO + BOTÃO FINALIZEI O AQUECIMENTO */}
            <JumpTutorialPlayer
              singleVideo="warmup"
              requireComplete
              showLanguageSelector
              hideHeader
              ctaLabel={
                language === 'pt'
                  ? 'FINALIZEI O AQUECIMENTO'
                  : language === 'it'
                  ? 'HO FINITO IL RISCALDAMENTO'
                  : 'I FINISHED THE WARM-UP'
              }
              onReadyToRecord={handleStartInitialEvaluation}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0B',
  },
  scrollContent: {
    padding: 16,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 16,
  },
  scrollContentDesktop: {
    maxWidth: 680,
    alignSelf: 'center',
    width: '100%',
  },

  // Banner Alerta Vídeo Tutorial
  videoAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.38)',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  videoAlertIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  videoAlertBannerTitle: {
    fontFamily: Fonts.display,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
    lineHeight: 18,
  },
  videoAlertBannerSub: {
    fontSize: 11,
    color: '#A1A1AA',
    lineHeight: 15,
  },
  topHeader: {
    width: '100%',
    alignItems: 'center',
    textAlign: 'center',
    paddingTop: 6,
    marginBottom: 8,
  },
  welcomePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
    marginTop: 14,
    marginBottom: 10,
  },
  welcomePillText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  // Tutorial Hero Title (Estilo Destaque Carmesim Cinético & Preto Carbono)
  tutorialHeroTitleBox: {
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 6,
    gap: 4,
  },
  tutorialHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.32)',
    marginBottom: 4,
  },
  tutorialHeroPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
  },
  tutorialHeroPillText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  tutorialHeroTitle: {
    fontFamily: Fonts.display,
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.6,
  },
  tutorialHeroTitleRed: {
    color: Colors.primary,
    textShadowColor: 'rgba(230, 30, 42, 0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  tutorialHeroUnderline: {
    width: 44,
    height: 3,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginTop: 4,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
  },

  mainTitle: {
    fontFamily: Fonts.display,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  mainSubtitle: {
    fontSize: 13,
    color: '#A1A1AA',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 480,
  },
  tutorialCard: {
    width: '100%',
    backgroundColor: '#18181B',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  cardHeaderTexts: {
    flex: 1,
  },
  cardCategory: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.6,
  },
  cardTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardDescription: {
    fontSize: 13,
    color: '#D4D4D8',
    lineHeight: 19,
    marginBottom: 12,
  },
  subItemsBox: {
    gap: 8,
    backgroundColor: '#111114',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 10,
  },
  subItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.primary,
    marginTop: 6,
  },
  subItemText: {
    flex: 1,
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17,
  },
  boldText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  formulaPill: {
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
    padding: 8,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  formulaPillText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: '#A1A1AA',
    lineHeight: 15,
  },

  // Dias da Semana
  daysSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginVertical: 12,
  },
  dayButton: {
    flex: 1,
    height: 48,
    backgroundColor: '#111114',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    position: 'relative',
  },
  dayButtonSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dayButtonText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
  },
  dayButtonTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  daySelectedDot: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
  daysSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  daysSummaryText: {
    fontSize: 11,
    color: '#A1A1AA',
  },
  consecutiveWarningBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    marginVertical: 4,
  },
  consecutiveWarningTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#F59E0B',
    marginBottom: 2,
  },
  consecutiveWarningText: {
    fontSize: 11,
    color: '#D4D4D8',
    lineHeight: 16,
  },
  presetsContainer: {
    gap: 6,
    marginVertical: 4,
  },
  presetsLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.5,
  },
  presetButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    backgroundColor: '#111114',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  presetBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
  },
  presetBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Loturco Box
  loturcoHighlightBox: {
    backgroundColor: '#18181B',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
    gap: 6,
  },
  loturcoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loturcoTitle: {
    fontFamily: Fonts.display,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  loturcoBody: {
    fontSize: 12,
    color: '#D4D4D8',
    lineHeight: 17,
  },

  // CTA Bottom
  ctaBottomContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
    gap: 8,
  },
  singleActionButton: {
    width: '100%',
    height: 56,
    backgroundColor: Colors.primary,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  singleActionButtonText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  ctaSubtext: {
    fontSize: 11,
    color: '#71717A',
    textAlign: 'center',
  },
});
