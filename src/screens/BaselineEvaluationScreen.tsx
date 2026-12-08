import React, { useState, useEffect, useRef } from 'react';
import type { JumpHeightMethod } from '../utils/jumpVideoAnalyzer';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Dimensions,
} from 'react-native';
import {
  ArrowRight,
  ArrowLeft,
  Activity,
  Calendar,
  Sparkles,
  Play,
  X,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors, Fonts } from '../theme/colors';
import { PrescriptionEngine } from '../services/prescriptionEngine';
import { RealJumpCamera } from '../components/RealJumpCamera';
import { JumpTutorialPlayer, TutorialVideoKey } from '../components/JumpTutorialPlayer';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { getFlowsCopy, getAuthPaywallCopy } from '../services/i18n';
import {
  clearEvalDraft,
  clearOnboardingStep,
  loadEvalDraft,
  saveEvalDraft,
} from '../utils/sessionDraftStorage';

const { width } = Dimensions.get('window');
const isDesktop = width >= 768;

type EvalPhase = 'warmup_tutorial' | 'cmj_tutorial' | 'marking_tutorial' | 'sj_tutorial' | 'tutorial' | 'camera_test' | 'results';
type JumpType = 'CMJ' | 'SJ';

export const BaselineEvaluationScreen: React.FC = () => {
  const {
    navigate,
    updateProfile,
    updateBaseline,
    saveOfficialEvaluation,
    isRecalibratingEvaluation,
    language,
    userProfile,
    jumpHistory,
    officialEvaluations,
  } = useApp();
  const copy = getFlowsCopy(language).baseline;

  // Restaura avaliação em andamento se o celular recarregou a aba ao abrir a câmera (validade 20 min)
  const initialDraft = React.useMemo(() => loadEvalDraft(), []);

  const isAlreadyCalibrated = Boolean(
    userProfile?.hasCompletedInitialEvaluation ||
      jumpHistory.length > 0 ||
      officialEvaluations.length > 0
  );

  // Novo usuário já passou pelo Aquecimento no Onboarding Passo 3 -> entra direto no vídeo do CMJ.
  // Usuário já calibrado refazendo avaliação pelo Dashboard -> começa pelo vídeo de Aquecimento.
  const defaultInitialPhase: EvalPhase = isAlreadyCalibrated ? 'warmup_tutorial' : 'cmj_tutorial';
  const [phase, setPhase] = useState<EvalPhase>(
    initialDraft?.phase && initialDraft.phase !== 'tutorial'
      ? initialDraft.phase
      : defaultInitialPhase
  );

  // Avaliação: 3 CMJ + 3 SJ
  const [currentJumpType, setCurrentJumpType] = useState<JumpType>(
    initialDraft?.currentJumpType ?? 'CMJ'
  );
  const [currentAttempt, setCurrentAttempt] = useState<number>(initialDraft?.currentAttempt ?? 1); // 1, 2, 3

  // Resultados registrados (salvos diretamente da câmera real)
  const [cmjScores, setCmjScores] = useState<number[]>(initialDraft?.cmjScores ?? []);
  const [sjScores, setSjScores] = useState<number[]>(initialDraft?.sjScores ?? []);
  const [openTutorialVideo, setOpenTutorialVideo] = useState<TutorialVideoKey | null>(null);

  useEffect(() => {
    setOpenTutorialVideo(null);
  }, [currentJumpType]);

  useEffect(() => {
    saveEvalDraft({
      phase,
      currentJumpType,
      currentAttempt,
      cmjScores,
      sjScores,
      isRecalibrating: isRecalibratingEvaluation,
    });
  }, [phase, currentJumpType, currentAttempt, cmjScores, sjScores, isRecalibratingEvaluation]);

  // Método de cálculo usado em TODAS as tentativas (avaliação retomada de rascunho = desconhecido → antigo)
  const allTakeoffVelocityRef = useRef<boolean>(cmjScores.length === 0 && sjScores.length === 0);

  const handleGoBack = () => {
    if (currentAttempt > 1) {
      setCurrentAttempt(currentAttempt - 1);
      if (currentJumpType === 'CMJ') {
        setCmjScores((prev) => prev.slice(0, -1));
      } else {
        setSjScores((prev) => prev.slice(0, -1));
      }
    } else if (currentJumpType === 'SJ') {
      setPhase('sj_tutorial');
    } else {
      setPhase('cmj_tutorial');
    }
  };

  // Lote de saltos detectados em um único vídeo (ex: 3 CMJ ou 3 SJ)
  const handleBatchJumpsRecorded = (heightsCm: number[], methods?: JumpHeightMethod[]) => {
    if (!methods || methods.some((m) => m !== 'takeoff_velocity')) allTakeoffVelocityRef.current = false;
    if (currentJumpType === 'CMJ') {
      const nextScores = [...cmjScores, ...heightsCm].slice(0, 3);
      setCmjScores(nextScores);
      if (nextScores.length >= 3) {
        setCurrentJumpType('SJ');
        setCurrentAttempt(1);
        setPhase('sj_tutorial');
      } else {
        setCurrentAttempt(nextScores.length + 1);
      }
    } else {
      const nextScores = [...sjScores, ...heightsCm].slice(0, 3);
      setSjScores(nextScores);
      if (nextScores.length >= 3) {
        finishEvaluation(cmjScores, nextScores);
      } else {
        setCurrentAttempt(nextScores.length + 1);
      }
    }
  };

  // Salto Confirmado diretamente pelo Scrubber da Câmera Real
  const handleJumpRecorded = (heightCm: number, method?: JumpHeightMethod) => {
    if (method !== 'takeoff_velocity') allTakeoffVelocityRef.current = false;
    if (currentJumpType === 'CMJ') {
      const nextScores = [...cmjScores, heightCm];
      setCmjScores(nextScores);

      if (currentAttempt < 3) {
        setCurrentAttempt(currentAttempt + 1);
      } else {
        // Passa para o vídeo tutorial do SJ (Squat Jump) antes da câmera SJ
        setCurrentJumpType('SJ');
        setCurrentAttempt(1);
        setPhase('sj_tutorial');
      }
    } else {
      // JumpType === 'SJ'
      const nextScores = [...sjScores, heightCm];
      setSjScores(nextScores);

      if (currentAttempt < 3) {
        setCurrentAttempt(currentAttempt + 1);
      } else {
        // Avaliação Concluída!
        finishEvaluation(cmjScores, nextScores);
      }
    }
  };

  // Trava: a avaliação só pode ser gravada uma vez (toque duplo gerava duas avaliações)
  const isFinishingEvalRef = useRef<boolean>(false);

  const finishEvaluation = async (finalCmj: number[], finalSj: number[]) => {
    if (isFinishingEvalRef.current) return;
    isFinishingEvalRef.current = true;
    try {
      await finishEvaluationOnce(finalCmj, finalSj);
    } catch (err) {
      isFinishingEvalRef.current = false;
      throw err;
    }
  };

  const finishEvaluationOnce = async (finalCmj: number[], finalSj: number[]) => {
    const bestCmj = finalCmj.length > 0 ? Math.round(Math.max(...finalCmj) * 10) / 10 : 0;
    const bestSj = finalSj.length > 0 ? Math.round(Math.max(...finalSj) * 10) / 10 : 0;
    const eur = PrescriptionEngine.calculateEUR(bestCmj, bestSj);

    // Próxima avaliação: hoje + 30 dias (formato ISO YYYY-MM-DD para compatibilidade universal)
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 30);
    const nextDateString = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;

    await saveOfficialEvaluation(
      finalCmj,
      finalSj,
      isRecalibratingEvaluation,
      allTakeoffVelocityRef.current ? 'takeoff_velocity' : 'flight_time'
    );

    await updateProfile({
      hasCompletedInitialEvaluation: true,
      nextEvaluationDate: nextDateString,
      initialJumpCm: userProfile.initialJumpCm || bestCmj,
      currentJumpCm: bestCmj,
    });

    updateBaseline({
      baseline_cmj_height: bestCmj,
      baseline_sj_height: bestSj,
      eur_ratio: eur,
    });

    clearEvalDraft();
    clearOnboardingStep();
    setPhase('results');
  };

  const bestCmj = cmjScores.length > 0 ? Math.round(Math.max(...cmjScores) * 10) / 10 : 0;
  const bestSj = sjScores.length > 0 ? Math.round(Math.max(...sjScores) * 10) / 10 : 0;
  const eurRatio = bestCmj > 0 && bestSj > 0 ? PrescriptionEngine.calculateEUR(bestCmj, bestSj) : 0;

  const getDiagnosisText = (eur: number) => {
    return PrescriptionEngine.getEURDiagnostic(eur, language).recommendation;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* ── ETAPAS SEQUENCIAIS DE VÍDEO OBRIGATÓRIO (AQUECIMENTO -> CMJ -> SJ) ── */}
      {(phase === 'warmup_tutorial' ||
        phase === 'cmj_tutorial' ||
        phase === 'marking_tutorial' ||
        phase === 'sj_tutorial') && (() => {
        const stepConfig =
          phase === 'warmup_tutorial'
            ? {
                video: 'warmup' as TutorialVideoKey,
                badge:
                  language === 'pt'
                    ? 'PASSO 2 DE 5 · AQUECIMENTO'
                    : language === 'it'
                    ? 'FASE 2 DI 5 · RISCALDAMENTO'
                    : 'STEP 2 OF 5 · WARM-UP',
                progressPct: 40,
                heading:
                  language === 'pt'
                    ? 'Faça o aquecimento antes de começar'
                    : language === 'it'
                    ? 'Fai il riscaldamento prima di iniziare'
                    : 'Complete your warm-up first',
                cta:
                  language === 'pt'
                    ? 'FINALIZEI O AQUECIMENTO'
                    : language === 'it'
                    ? 'HO FINITO IL RISCALDAMENTO'
                    : 'I FINISHED THE WARM-UP',
                onNext: () => setPhase('cmj_tutorial'),
                onBack: () => {
                  clearEvalDraft();
                  navigate(isAlreadyCalibrated ? 'Dashboard' : 'OnboardingTutorial');
                },
              }
            : phase === 'cmj_tutorial'
            ? {
                video: 'cmj' as TutorialVideoKey,
                badge:
                  language === 'pt'
                    ? 'PASSO 3 DE 5 · SALTO CMJ'
                    : language === 'it'
                    ? 'FASE 3 DI 5 · SALTO CMJ'
                    : 'STEP 3 OF 5 · CMJ JUMP',
                progressPct: 60,
                heading:
                  language === 'pt'
                    ? 'Como gravar o Salto com Contramovimento'
                    : language === 'it'
                    ? 'Come registrare il Salto con Contromovimento'
                    : 'How to record your Countermovement Jump',
                cta:
                  language === 'pt'
                    ? 'ENTENDI, ENVIAR VÍDEO DO CMJ'
                    : language === 'it'
                    ? 'CAPITO, INVIA IL VIDEO CMJ'
                    : 'GOT IT, UPLOAD CMJ VIDEO',
                onNext: () => {
                  setCurrentJumpType('CMJ');
                  setPhase('camera_test');
                },
                onBack: () => {
                  if (isAlreadyCalibrated) {
                    setPhase('warmup_tutorial');
                  } else {
                    clearEvalDraft();
                    navigate('OnboardingTutorial');
                  }
                },
              }
            : phase === 'marking_tutorial'
            ? {
                video: 'marking' as TutorialVideoKey,
                badge:
                  language === 'pt'
                    ? 'PASSO 3 DE 5 · MARCAÇÃO PRECISA'
                    : language === 'it'
                    ? 'FASE 3 DI 5 · MARCATURA PRECISA'
                    : 'STEP 3 OF 5 · PRECISE MARKING',
                progressPct: 65,
                heading:
                  language === 'pt'
                    ? 'Como marcar Decolagem e Pouso no vídeo'
                    : language === 'it'
                    ? 'Come segnare Stacco e Atterraggio nel video'
                    : 'How to mark Takeoff & Landing in your video',
                cta:
                  language === 'pt'
                    ? 'ENTENDI, ENVIAR E MARCAR CMJ'
                    : language === 'it'
                    ? 'CAPITO, INVIA E SEGNA CMJ'
                    : 'GOT IT, UPLOAD & MARK CMJ',
                onNext: () => {
                  setCurrentJumpType('CMJ');
                  setPhase('camera_test');
                },
                onBack: () => setPhase('cmj_tutorial'),
              }
            : {
                video: 'sj' as TutorialVideoKey,
                badge:
                  language === 'pt'
                    ? 'PASSO 4 DE 5 · SALTO SJ'
                    : language === 'it'
                    ? 'FASE 4 DI 5 · SALTO SJ'
                    : 'STEP 4 OF 5 · SQUAT JUMP',
                progressPct: 80,
                heading:
                  language === 'pt'
                    ? 'Agora o Salto sem Contramovimento (SJ)'
                    : language === 'it'
                    ? 'Ora il Salto senza Contromovimento (SJ)'
                    : 'Now the Squat Jump (No Countermovement)',
                cta:
                  language === 'pt'
                    ? 'ENTENDI, ENVIAR VÍDEO DO SJ'
                    : language === 'it'
                    ? 'CAPITO, INVIA IL VIDEO SJ'
                    : 'GOT IT, UPLOAD SJ VIDEO',
                onNext: () => {
                  setCurrentJumpType('SJ');
                  setPhase('camera_test');
                },
                onBack: () => {
                  setCurrentJumpType('CMJ');
                  setCurrentAttempt(3);
                  setCmjScores((prev) => prev.slice(0, 2));
                  setPhase('camera_test');
                },
              };

        return (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.topHeader}>
              <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <TouchableOpacity
                  onPress={stepConfig.onBack}
                  style={styles.backBtn}
                  activeOpacity={0.8}
                >
                  <ArrowLeft size={16} color="#94A3B8" />
                  <Text style={styles.backBtnText}>{copy.back}</Text>
                </TouchableOpacity>
                <VertiCamLogo size="large" />
                <View style={{ width: 64 }} />
              </View>
            </View>

            <View style={styles.topBadge}>
              <Activity size={12} color={Colors.primary} />
              <Text style={styles.topBadgeText}>{stepConfig.badge}</Text>
            </View>

            <Text style={styles.screenHeading}>{stepConfig.heading}</Text>

            <JumpTutorialPlayer
              key={stepConfig.video}
              singleVideo={stepConfig.video}
              requireComplete
              showLanguageSelector
              hideHeader
              ctaLabel={stepConfig.cta}
              onReadyToRecord={stepConfig.onNext}
            />
          </ScrollView>
        );
      })()}

      {/* ── FASE LEGADA: TUTORIAL E REGRAS DE EXECUÇÃO ── */}
      {phase === 'tutorial' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.topBadge}>
            <Activity size={12} color={Colors.primary} />
            <Text style={styles.topBadgeText}>{copy.protocolBadge}</Text>
          </View>
          <Text style={styles.screenHeading}>{copy.rulesHeading}</Text>
          <Text style={styles.screenSubheading}>{copy.rulesSubheading}</Text>

          {/* Regra 1 */}
          <View style={styles.ruleCard}>
            <View style={styles.ruleNumberCircle}>
              <Text style={styles.ruleNumber}>1</Text>
            </View>
            <View style={styles.ruleTextContent}>
              <Text style={styles.ruleTitle}>{copy.rule1Title}</Text>
              <Text style={styles.ruleDescription}>{copy.rule1Desc}</Text>
            </View>
          </View>

          {/* Regra 2 */}
          <View style={styles.ruleCard}>
            <View style={styles.ruleNumberCircle}>
              <Text style={styles.ruleNumber}>2</Text>
            </View>
            <View style={styles.ruleTextContent}>
              <Text style={styles.ruleTitle}>{copy.rule2Title}</Text>
              <Text style={styles.ruleDescription}>{copy.rule2Desc}</Text>
            </View>
          </View>

          {/* Demonstração em Vídeo Tutorial Real */}
          <JumpTutorialPlayer onReadyToRecord={() => setPhase('camera_test')} />

          {/* Sequência do Teste */}
          <View style={styles.sequenceCard}>
            <Text style={styles.sequenceTitle}>{copy.sequenceTitle}</Text>
            <View style={styles.sequenceRow}>
              <View style={styles.sequenceBadge}>
                <Text style={styles.sequenceBadgeLabel}>{copy.phase1}</Text>
                <Text style={styles.sequenceBadgeName}>{copy.cmjName}</Text>
                <Text style={styles.sequenceBadgeSub}>{copy.cmjSub}</Text>
              </View>
              <ArrowRight size={18} color="#64748B" />
              <View style={styles.sequenceBadge}>
                <Text style={styles.sequenceBadgeLabel}>{copy.phase2}</Text>
                <Text style={styles.sequenceBadgeName}>{copy.sjName}</Text>
                <Text style={styles.sequenceBadgeSub}>{copy.sjSub}</Text>
              </View>
            </View>
          </View>

          {/* Botão para Iniciar os Testes de Salto Diretamente */}
          <TouchableOpacity
            style={styles.mainActionBtn}
            onPress={() => setPhase('camera_test')}
            activeOpacity={0.88}
          >
            <Text style={styles.mainActionBtnText}>{copy.startTestsBtn}</Text>
            <ArrowRight size={18} color="#000000" strokeWidth={3} />
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ── FASE 2: TESTE COM CÂMERA REAL EM 240FPS & SCRUBBER REAL ── */}
      {phase === 'camera_test' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header com Logo, Botão Voltar e Progresso */}
          <View style={styles.topHeader}>
            <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <TouchableOpacity
                onPress={handleGoBack}
                style={styles.backBtn}
                activeOpacity={0.8}
              >
                <ArrowLeft size={16} color="#94A3B8" />
                <Text style={styles.backBtnText}>{copy.back}</Text>
              </TouchableOpacity>
              <VertiCamLogo size="large" />
              <View style={{ width: 64 }} />
            </View>

            {/* Barra de Progresso Unificada (Passo 3 ou 4 de 5) */}
            {!userProfile?.hasCompletedInitialEvaluation ? (
              <View style={{ width: '100%', marginTop: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.primary, letterSpacing: 0.6 }}>
                    {language === 'pt'
                      ? `PASSO ${currentJumpType === 'CMJ' ? 3 : 4} DE 5`
                      : language === 'it'
                      ? `FASE ${currentJumpType === 'CMJ' ? 3 : 4} DI 5`
                      : `STEP ${currentJumpType === 'CMJ' ? 3 : 4} OF 5`}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#94A3B8', fontWeight: '600' }}>
                    {currentJumpType === 'CMJ' ? 'CMJ (3×)' : 'SJ (3×)'}
                  </Text>
                </View>
                <View style={{ height: 6, width: '100%', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: currentJumpType === 'CMJ' ? '65%' : '85%', backgroundColor: Colors.primary, borderRadius: 3 }} />
                </View>
              </View>
            ) : (
              <View style={{ width: '100%', marginTop: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.primary, letterSpacing: 0.6, textAlign: 'center' }}>
                  {copy.officialEvalLabel}
                </Text>
              </View>
            )}
          </View>

          {currentJumpType === 'CMJ' && currentAttempt === 1 && (() => {
            const warmup = getAuthPaywallCopy(language).baselineWarmup;
            return (
              <View style={styles.warmupBanner}>
                <Text style={styles.warmupEyebrow}>{warmup.eyebrow}</Text>
                <Text style={styles.warmupLine}>{warmup.line}</Text>
                <Text style={styles.warmupSub}>{warmup.sub}</Text>
              </View>
            );
          })()}

          {/* Acesso rápido aos vídeos tutoriais da etapa atual (CMJ / Marcação / SJ) */}
          {(() => {
            const videoLabels =
              language === 'pt'
                ? {
                    cmj: 'Vídeo: Salto CMJ',
                    marking: 'Vídeo: Como marcar',
                    sj: 'Vídeo: Salto SJ',
                    close: 'Fechar vídeo',
                  }
                : language === 'it'
                ? {
                    cmj: 'Video: Salto CMJ',
                    marking: 'Video: Come segnare',
                    sj: 'Video: Salto SJ',
                    close: 'Chiudi video',
                  }
                : {
                    cmj: 'Video: CMJ Jump',
                    marking: 'Video: How to mark',
                    sj: 'Video: Squat Jump',
                    close: 'Close video',
                  };

            const toggleVideo = (key: TutorialVideoKey) => {
              setOpenTutorialVideo((prev) => (prev === key ? null : key));
            };

            return (
              <View style={styles.inlineTutorialWrap}>
                <View style={styles.inlineTutorialBtnRow}>
                  {currentJumpType === 'CMJ' ? (
                    <>
                      <TouchableOpacity
                        style={[
                          styles.inlineTutorialBtn,
                          openTutorialVideo === 'cmj' && styles.inlineTutorialBtnActive,
                        ]}
                        onPress={() => toggleVideo('cmj')}
                        activeOpacity={0.85}
                      >
                        <Play size={13} color={openTutorialVideo === 'cmj' ? '#FFFFFF' : Colors.primary} />
                        <Text style={styles.inlineTutorialBtnText}>{videoLabels.cmj}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.inlineTutorialBtn,
                          styles.inlineTutorialBtnSj,
                          openTutorialVideo === 'marking' && styles.inlineTutorialBtnActive,
                        ]}
                        onPress={() => toggleVideo('marking')}
                        activeOpacity={0.85}
                      >
                        <Play size={13} color={openTutorialVideo === 'marking' ? '#FFFFFF' : '#38BDF8'} />
                        <Text style={styles.inlineTutorialBtnText}>{videoLabels.marking}</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <TouchableOpacity
                        style={[
                          styles.inlineTutorialBtn,
                          openTutorialVideo === 'sj' && styles.inlineTutorialBtnActive,
                        ]}
                        onPress={() => toggleVideo('sj')}
                        activeOpacity={0.85}
                      >
                        <Play size={13} color={openTutorialVideo === 'sj' ? '#FFFFFF' : Colors.primary} />
                        <Text style={styles.inlineTutorialBtnText}>{videoLabels.sj}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.inlineTutorialBtn,
                          styles.inlineTutorialBtnSj,
                          openTutorialVideo === 'marking' && styles.inlineTutorialBtnActive,
                        ]}
                        onPress={() => toggleVideo('marking')}
                        activeOpacity={0.85}
                      >
                        <Play size={13} color={openTutorialVideo === 'marking' ? '#FFFFFF' : '#38BDF8'} />
                        <Text style={styles.inlineTutorialBtnText}>{videoLabels.marking}</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>

                {openTutorialVideo && (
                  <View style={styles.inlineTutorialDrawer}>
                    <TouchableOpacity
                      style={styles.inlineTutorialCloseBtn}
                      onPress={() => setOpenTutorialVideo(null)}
                      activeOpacity={0.8}
                    >
                      <X size={14} color="#A1A1AA" />
                      <Text style={styles.inlineTutorialCloseText}>{videoLabels.close}</Text>
                    </TouchableOpacity>
                    <JumpTutorialPlayer singleVideo={openTutorialVideo} compact />
                  </View>
                )}
              </View>
            );
          })()}

          <RealJumpCamera
            key={`${currentJumpType}-${currentAttempt}`}
            jumpType={currentJumpType}
            attemptNumber={currentAttempt}
            totalAttempts={3}
            requireMarkingTutorialBeforeReview={currentJumpType === 'CMJ'}
            onJumpConfirmed={handleJumpRecorded}
            onBatchJumpsConfirmed={handleBatchJumpsRecorded}
            onBack={handleGoBack}
          />
        </ScrollView>
      )}

      {/* ── FASE 4: RESULTADOS & LINHA DE BASE ── */}
      {phase === 'results' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.topBadge}>
            <Sparkles size={12} color="#10B981" />
            <Text style={[styles.topBadgeText, { color: '#10B981' }]}>
              {copy.evalCompleted}
            </Text>
          </View>

          <Text style={styles.screenHeading}>{copy.baselineHeading}</Text>
          <Text style={styles.screenSubheading}>{copy.baselineSub}</Text>

          <View
            style={{
              width: '100%',
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
              borderRadius: 14,
              padding: 12,
              borderWidth: 1,
              borderColor: 'rgba(16, 185, 129, 0.3)',
            }}
          >
            <Text style={{ color: '#D1FAE5', fontSize: 12, lineHeight: 17, textAlign: 'center', fontWeight: '600' }}>
              {language === 'pt'
                ? 'Seu 1º treino começa no próximo dia agendado — ou, se quiser treinar ainda hoje, seu CMJ de hoje já vale como prontidão (sem repetir aquecimento).'
                : language === 'it'
                ? 'Il tuo primo allenamento inizia nel prossimo giorno programmato — oppure, se vuoi allenarti oggi, il tuo CMJ di oggi vale già come prontezza.'
                : 'Your first workout starts on your next scheduled day — or if you train today, your CMJ from this test already counts as readiness (no repeat warm-up needed).'}
            </Text>
          </View>

          {/* Grid Resultados CMJ e SJ */}
          <View style={styles.resultsGrid}>
            <View style={styles.resultMetricBox}>
              <Text style={styles.resultMetricLabel}>{copy.bestCmjLabel}</Text>
              <Text style={styles.resultMetricValue}>{bestCmj} <Text style={{ fontSize: 16 }}>cm</Text></Text>
              <Text style={styles.resultMetricSub}>{copy.bestOf3}</Text>
            </View>

            <View style={styles.resultMetricBox}>
              <Text style={styles.resultMetricLabel}>{copy.bestSjLabel}</Text>
              <Text style={styles.resultMetricValue}>{bestSj} <Text style={{ fontSize: 16 }}>cm</Text></Text>
              <Text style={styles.resultMetricSub}>{copy.bestOf3}</Text>
            </View>
          </View>

          {/* Índice EUR */}
          <View style={styles.eurCard}>
            <View style={styles.eurHeaderRow}>
              <Text style={styles.eurCardTitle}>{copy.eurCardTitle}</Text>
              <View style={styles.eurBadge}>
                <Text style={styles.eurBadgeValue}>{eurRatio.toFixed(2)}</Text>
              </View>
            </View>
            <Text style={styles.eurDiagnosis}>{getDiagnosisText(eurRatio)}</Text>
          </View>

          {/* Card Próxima Avaliação */}
          <View style={styles.nextEvalCard}>
            <View style={styles.nextEvalHeader}>
              <Calendar size={18} color={Colors.primary} />
              <Text style={styles.nextEvalTitle}>{copy.nextEvalTitle}</Text>
            </View>
            <Text style={styles.nextEvalText}>{copy.nextEvalDesc}</Text>
          </View>

          {/* Botão Único Final */}
          <TouchableOpacity
            style={styles.mainActionBtn}
            onPress={() => navigate('Dashboard')}
            activeOpacity={0.88}
          >
            <Text style={styles.mainActionBtnText}>{copy.viewPlanBtn}</Text>
            <ArrowRight size={20} color="#FFFFFF" strokeWidth={3} />
          </TouchableOpacity>
        </ScrollView>
      )}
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
    paddingVertical: 24,
    maxWidth: 620,
    alignSelf: 'center',
    width: '100%',
    gap: 16,
  },
  topHeader: {
    alignItems: 'center',
    textAlign: 'center',
    paddingTop: 6,
    marginBottom: 8,
    width: '100%',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    minWidth: 64,
  },
  backBtnText: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '700',
  },
  topBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
  },
  topBadgeText: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  screenHeading: {
    fontFamily: Fonts.display,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  screenSubheading: {
    fontSize: 13,
    color: '#A1A1AA',
    lineHeight: 18,
  },
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  ruleNumberCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleNumber: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  ruleTextContent: {
    flex: 1,
  },
  ruleTitle: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  ruleDescription: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17,
  },
  sequenceCard: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.25)',
    gap: 10,
  },
  sequenceTitle: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 0.8,
  },
  sequenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sequenceBadge: {
    flex: 1,
    backgroundColor: '#111114',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  sequenceBadgeLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
  },
  sequenceBadgeName: {
    fontFamily: Fonts.display,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  sequenceBadgeSub: {
    fontSize: 10,
    color: '#A1A1AA',
    marginTop: 2,
  },
  mainActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.primary,
    height: 54,
    borderRadius: 16,
    marginTop: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  mainActionBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  // Aquecimento
  warmupProgressCard: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  warmupCardTitle: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 1,
  },
  warmupCardReps: {
    fontFamily: Fonts.display,
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  warmupCardSub: {
    fontSize: 12,
    color: '#A1A1AA',
  },
  restTimerBox: {
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(230, 30, 42, 0.1)',
    padding: 16,
    borderRadius: 14,
    width: '100%',
    marginVertical: 8,
  },
  restTimerText: {
    fontFamily: Fonts.mono,
    fontSize: 18,
    fontWeight: '700',
    color: Colors.primary,
  },
  restTimerSub: {
    fontSize: 11,
    color: '#A1A1AA',
  },
  warmupCompleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    width: '100%',
    height: 50,
    borderRadius: 14,
    marginTop: 10,
  },
  warmupCompleteBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  warmupDotsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  warmupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#27272A',
  },
  warmupDotDone: {
    backgroundColor: Colors.primary,
  },
  warmupDotActive: {
    width: 24,
    borderRadius: 5,
  },
  warmupTipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#18181B',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  warmupTipText: {
    flex: 1,
    fontSize: 12,
    color: '#D4D4D8',
    lineHeight: 16,
  },
  inlineTutorialWrap: {
    width: '100%',
    gap: 10,
  },
  inlineTutorialBtnRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  inlineTutorialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  inlineTutorialBtnSj: {
    borderColor: 'rgba(56, 189, 248, 0.35)',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  inlineTutorialBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  inlineTutorialBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  inlineTutorialDrawer: {
    width: '100%',
    backgroundColor: '#111114',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.28)',
    gap: 8,
  },
  inlineTutorialCloseBtn: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#18181B',
  },
  inlineTutorialCloseText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
  },

  // Câmera
  cameraWrapper: {
    flex: 1,
    backgroundColor: '#0A0A0B',
  },
  cameraTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: 'rgba(10, 10, 11, 0.92)',
  },
  cameraTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cameraTypeLabel: {
    fontFamily: Fonts.display,
    fontSize: 13,
    color: '#FFFFFF',
  },
  cameraAttemptLabel: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    color: '#A1A1AA',
  },
  fpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  fpsDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  fpsText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#10B981',
  },
  cameraViewfinder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    position: 'relative',
  },
  cameraCenterInstruction: {
    alignItems: 'center',
    maxWidth: 420,
    textAlign: 'center',
  },
  viewfinderTitle: {
    fontFamily: Fonts.display,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  viewfinderSub: {
    fontSize: 13,
    color: '#A1A1AA',
    textAlign: 'center',
    marginBottom: 10,
  },
  viewfinderRule: {
    fontSize: 12,
    color: Colors.primary,
    textAlign: 'center',
    marginBottom: 20,
    fontWeight: '600',
  },
  startRecordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
  },
  startRecordBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  countdownNumber: {
    fontFamily: Fonts.display,
    fontSize: 84,
    fontWeight: '700',
    color: Colors.primary,
  },
  countdownLabel: {
    fontSize: 15,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  recordingDotPulse: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E61E2A',
    marginBottom: 14,
  },
  recordingTitle: {
    fontFamily: Fonts.display,
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  recordingSub: {
    fontSize: 13,
    color: '#A1A1AA',
    textAlign: 'center',
  },
  analyzingText: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 12,
  },
  analyzingSub: {
    fontSize: 12,
    color: '#A1A1AA',
    marginTop: 4,
  },
  scrubberCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    gap: 16,
  },
  scrubberHeader: {
    alignItems: 'center',
  },
  scrubberResultValue: {
    fontFamily: Fonts.display,
    fontSize: 42,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: -1,
  },
  scrubberResultSub: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    color: '#A1A1AA',
    fontWeight: '600',
  },
  timeMarkersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111114',
    padding: 12,
    borderRadius: 12,
  },
  timeMarkerBox: {
    alignItems: 'center',
  },
  timeMarkerLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
  },
  timeMarkerValue: {
    fontFamily: Fonts.mono,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  confirmJumpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    height: 50,
    borderRadius: 14,
  },
  confirmJumpBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  // Resultados
  resultsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  resultMetricBox: {
    flex: 1,
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  resultMetricLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.5,
  },
  resultMetricValue: {
    fontFamily: Fonts.display,
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginVertical: 4,
  },
  resultMetricSub: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: '#A1A1AA',
  },
  eurCard: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.3)',
    gap: 8,
  },
  eurHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eurCardTitle: {
    fontFamily: Fonts.display,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  eurBadge: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  eurBadgeValue: {
    fontFamily: Fonts.mono,
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  eurDiagnosis: {
    fontSize: 12,
    color: '#D4D4D8',
    lineHeight: 17,
  },
  nextEvalCard: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  nextEvalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nextEvalTitle: {
    fontFamily: Fonts.display,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  nextEvalText: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17,
  },
  warmupBanner: {
    width: '100%',
    backgroundColor: '#18181B',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.28)',
    borderLeftWidth: 3,
    borderLeftColor: '#10B981',
    gap: 4,
    marginBottom: 12,
  },
  warmupEyebrow: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#34D399',
    letterSpacing: 0.7,
  },
  warmupLine: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 17,
  },
  warmupSub: {
    fontSize: 11,
    color: '#A1A1AA',
    lineHeight: 15,
  },
});
