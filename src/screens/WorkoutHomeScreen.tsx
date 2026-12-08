import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import Svg, {
  Path,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
  Circle as SvgCircle,
} from 'react-native-svg';
import {
  Play,
  ShieldCheck,
  Flame,
  Activity,
  Dumbbell,
  ArrowRight,
  TrendingUp,
  Camera,
  Bell,
  ChevronRight,
  Trophy,
  Calendar,
  Edit2,
  Smartphone,
  X,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { WorkoutDaysModal } from '../components/WorkoutDaysModal';
import { InstallAppGuideModal, isRunningAsInstalledPwa } from '../components/InstallAppGuideModal';
import { getAppCopy, getLanguageOption } from '../services/i18n';
import { CheckinHistoryItem, TrainingSupabaseService } from '../services/trainingSupabaseService';
import { getCheckinHistoryCopy } from '../locales/checkinHistoryTranslations';

export const WorkoutHomeScreen: React.FC = () => {
  const {
    navigate,
    setDashboardTab,
    userProfile,
    athleteBaseline,
    jumpHistory,
    officialEvaluations,
    language,
  } = useApp();
  const [selectedPointIdx, setSelectedPointIdx] = React.useState<number | null>(null);
  const [isDaysModalOpen, setIsDaysModalOpen] = React.useState<boolean>(false);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = React.useState<boolean>(false);
  const [hideInstallBanner, setHideInstallBanner] = React.useState<boolean>(() => {
    if (isRunningAsInstalledPwa()) return true;
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('vc_hide_install_banner') === '1';
    } catch {
      return false;
    }
  });
  const [checkins, setCheckins] = React.useState<CheckinHistoryItem[]>([]);
  React.useEffect(() => {
    let alive = true;
    TrainingSupabaseService.getCheckinHistory().then((rows) => {
      if (alive) setCheckins(rows);
    });
    return () => {
      alive = false;
    };
  }, [officialEvaluations.length]);
  const ciCopy = getCheckinHistoryCopy(language);
  // Dias desta semana com treino concluído (antes vinha de uma tabela antiga que o treino não preenche)
  const [doneDates, setDoneDates] = React.useState<string[]>([]);
  React.useEffect(() => {
    let alive = true;
    const now = new Date();
    const dow = now.getDay();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (dow === 0 ? -6 : 1 - dow));
    TrainingSupabaseService.getCompletedSessionDates(monday.toISOString()).then((d) => {
      if (alive) setDoneDates(d);
    });
    return () => {
      alive = false;
    };
  }, []);

  const copy = getAppCopy(language).home;
  const activeLangOption = getLanguageOption(language);

  const athleteName = userProfile?.fullName
    ? userProfile.fullName.split(' ')[0]
    : copy.athleteFallback;

  const isCalibrated = Boolean(
    userProfile.hasCompletedInitialEvaluation ||
      jumpHistory.length > 0 ||
      officialEvaluations.length > 0
  );
  const hasWorkoutDays = Boolean(
    userProfile.workoutDays && userProfile.workoutDays.length > 0
  );
  const workoutDays = userProfile.workoutDays || [];

  // Dia atual (0 = Dom, 1 = Seg, 2 = Ter, ...)
  const todayDayIndex = new Date().getDay();
  const isTodayWorkoutDay = workoutDays.includes(todayDayIndex);

  // Datas reais da semana atual (Seg -> Dom) e contagem de sessões feitas nesta semana
  const currentWeekDays = (() => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0=Dom, 1=Seg...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
    const dayIds = [1, 2, 3, 4, 5, 6, 0];

    const historyDateSet = new Set(doneDates);

    return dayIds.map((id, idx) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        id,
        letter: copy.weekdayLetters[idx] || '',
        fullName: copy.weekdayNames[idx] || '',
        dateNum: d.getDate(),
        iso,
        isToday: id === todayDayIndex,
        isWorkout: workoutDays.includes(id),
        isDone: historyDateSet.has(iso),
      };
    });
  })();

  const completedThisWeek = currentWeekDays.filter((d) => d.isWorkout && d.isDone).length;
  const totalScheduledWeek = Math.max(1, workoutDays.length);

  // Próximo dia de treino agendado (nome completo)
  const nextWorkoutDayLabel = (() => {
    if (workoutDays.length === 0) return null;
    if (isTodayWorkoutDay) {
      return copy.today;
    }
    for (let offset = 1; offset <= 7; offset++) {
      const candidateId = (todayDayIndex + offset) % 7;
      if (workoutDays.includes(candidateId)) {
        const found = currentWeekDays.find((d) => d.id === candidateId);
        return found ? found.fullName : null;
      }
    }
    return null;
  })();

  // Métricas reais do Atleta (sem valores mockados)
  const athleteWeight =
    userProfile.weightKg || athleteBaseline.user_weight || 0;
  const initialLoadKg =
    athleteWeight > 0 ? Math.round(athleteWeight * 0.2) : 0;
  const baselineCmj = Number(
    (athleteBaseline.baseline_cmj_height || userProfile.initialJumpCm || 0).toFixed(1)
  );
  const nextGoalCm = baselineCmj > 0 ? Math.round((baselineCmj + 3) * 10) / 10 : 40;
  const windowWidth = Dimensions.get('window').width;
  const isDesktop = windowWidth >= 768;

  // Histórico EXCLUSIVO de Avaliações Oficiais (CMJ + SJ) para o gráfico de 2 linhas
  const officialPointsSource =
    officialEvaluations.length > 0
      ? officialEvaluations.map((ev, idx) => ({
          cmj: ev.cmjBestCm,
          sj: ev.sjBestCm,
          eur: ev.eurRatio,
          label:
            ev.evaluatedAt && ev.evaluatedAt.length >= 10
              ? `${ev.evaluatedAt.slice(8, 10)}/${ev.evaluatedAt.slice(5, 7)}`
              : `#${idx + 1}`,
        }))
      : jumpHistory
          .filter((j) => typeof j.jumpHeightCm === 'number' && j.jumpHeightCm > 0)
          .map((j, idx) => {
            const cmj = Number(j.jumpHeightCm.toFixed(1));
            const sj = Number((cmj / 1.12).toFixed(1));
            return {
              cmj,
              sj,
              eur: Number((cmj / sj).toFixed(2)),
              label:
                j.date && j.date.length >= 10
                  ? `${j.date.slice(8, 10)}/${j.date.slice(5, 7)}`
                  : `#${idx + 1}`,
            };
          });

  const currentJumpCm = officialPointsSource.length
    ? Number(officialPointsSource[officialPointsSource.length - 1].cmj.toFixed(1))
    : baselineCmj;
  const currentSjCm = officialPointsSource.length
    ? Number(officialPointsSource[officialPointsSource.length - 1].sj.toFixed(1))
    : athleteBaseline.baseline_sj_height || 0;
  const firstJumpCm = officialPointsSource.length
    ? Number(officialPointsSource[0].cmj.toFixed(1))
    : baselineCmj;
  const bestJumpCm = officialPointsSource.length
    ? Number(Math.max(...officialPointsSource.map((p) => p.cmj)).toFixed(1))
    : baselineCmj;

  // Gráfico de evolução com 2 linhas (CMJ vermelho + SJ prata)
  const chartWidth = isDesktop ? 340 : Math.min(windowWidth - 72, 316);
  const chartHeight = 118;
  const padX = 12;
  const padY = 14;
  // Linha do tempo: avaliações oficiais (pontos marcados, linhas CMJ/SJ) + check-ins diários dos
  // treinos concluídos (pontos menores). Os recordes continuam vindo só das avaliações.
  const useTimeline =
    officialEvaluations.length >= 1 && (officialEvaluations.length >= 2 || checkins.length >= 1);
  const hasRealHistory = officialPointsSource.length >= 2 || useTimeline;

  type ChartPoint = {
    kind: 'eval' | 'checkin' | 'plan';
    cmj: number;
    sj: number | null;
    eur: number | null;
    label: string;
    t: number | null;
    readinessPct?: number | null;
  };
  const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const dayMs = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();

  const historyPoints: ChartPoint[] = useTimeline
    ? [
        ...officialEvaluations.map((ev, idx): ChartPoint => ({
          kind: 'eval',
          cmj: ev.cmjBestCm,
          sj: ev.sjBestCm,
          eur: ev.eurRatio,
          label: ev.evaluatedAt && ev.evaluatedAt.length >= 10 ? dayLabel(ev.evaluatedAt) : `#${idx + 1}`,
          t: ev.evaluatedAt ? dayMs(ev.evaluatedAt) : null,
        })),
        ...checkins.map((c): ChartPoint => ({
          kind: 'checkin',
          cmj: c.cmjCm,
          sj: null,
          eur: null,
          label: dayLabel(c.date),
          t: dayMs(c.date),
          readinessPct: c.readinessPct,
        })),
      ]
        .filter((p) => p.t !== null && Number.isFinite(p.t))
        .sort((a, b) => (a.t as number) - (b.t as number) || (a.kind === 'eval' ? -1 : 1))
    : officialPointsSource.length >= 2
    ? officialPointsSource.map((p): ChartPoint => ({ kind: 'eval', ...p, t: null }))
    : [
        {
          kind: 'plan',
          cmj: currentJumpCm,
          sj: currentSjCm || Number((currentJumpCm / 1.12).toFixed(1)),
          eur: currentSjCm > 0 ? Number((currentJumpCm / currentSjCm).toFixed(2)) : 1.12,
          label: copy.baseLabel,
          t: null,
        },
        {
          kind: 'plan',
          cmj: nextGoalCm,
          sj: Number((nextGoalCm / 1.12).toFixed(1)),
          eur: 1.12,
          label: copy.goalLabel,
          t: null,
        },
      ];

  const allSeriesVals = historyPoints.flatMap((p) => (p.sj !== null ? [p.cmj, p.sj] : [p.cmj]));
  const rawMin = Math.min(...allSeriesVals);
  const rawMax = Math.max(...allSeriesVals);
  const minVal = Math.max(0, rawMin - 2);
  const maxVal = rawMax + 2;
  const spanVal = Math.max(1, maxVal - minVal);
  const tVals = historyPoints.map((p) => p.t).filter((t): t is number => t !== null);
  const tMin = tVals.length ? Math.min(...tVals) : 0;
  const tSpan = tVals.length ? Math.max(...tVals) - tMin : 0;

  const plottedPoints = historyPoints.map((p, idx) => {
    const x =
      useTimeline && p.t !== null
        ? tSpan > 0
          ? padX + ((p.t - tMin) / tSpan) * (chartWidth - padX * 2)
          : chartWidth / 2
        : historyPoints.length === 1
        ? chartWidth / 2
        : padX + (idx / (historyPoints.length - 1)) * (chartWidth - padX * 2);
    const yOf = (v: number) => chartHeight - padY - ((v - minVal) / spanVal) * (chartHeight - padY * 2);
    return {
      x,
      y: yOf(p.cmj),
      ySj: p.sj !== null ? yOf(p.sj) : null,
      val: p.cmj,
      sj: p.sj,
      eur: p.eur,
      label: p.label,
      kind: p.kind,
      readinessPct: p.readinessPct ?? null,
    };
  });
  // As linhas CMJ/SJ ligam só as avaliações; check-ins ficam como pontos soltos
  const linePoints = plottedPoints.filter((p) => p.kind !== 'checkin');

  const sparklinePath = linePoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const sjLinePath = linePoints
    .filter((pt) => pt.ySj !== null)
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.ySj as number).toFixed(1)}`)
    .join(' ');
  const lastPt = plottedPoints[plottedPoints.length - 1];
  const firstPt = plottedPoints[0];
  const lineFirst = linePoints[0] || firstPt;
  const lineLast = linePoints[linePoints.length - 1] || lastPt;
  const sparklineFill =
    linePoints.length >= 2
      ? `${sparklinePath} L ${lineLast.x.toFixed(1)} ${chartHeight} L ${lineFirst.x.toFixed(1)} ${chartHeight} Z`
      : '';

  // Ponto atualmente inspecionado pelo toque/clique no gráfico
  const safeSelectedIdx =
    selectedPointIdx !== null && selectedPointIdx < plottedPoints.length
      ? selectedPointIdx
      : null;
  const inspectedPoint = safeSelectedIdx !== null ? plottedPoints[safeSelectedIdx] : null;
  const displayJumpCm = inspectedPoint
    ? Number(inspectedPoint.val.toFixed(1))
    : currentJumpCm;
  const displaySjCm = inspectedPoint
    ? inspectedPoint.sj !== null
      ? Number(inspectedPoint.sj.toFixed(1))
      : 0
    : currentSjCm;
  const inspectedCaption = (p: (typeof plottedPoints)[number]) =>
    p.kind === 'checkin'
      ? `${p.label} • ${ciCopy.checkinLabel}${p.readinessPct ? ` • ${ciCopy.readiness} ${Math.round(p.readinessPct)}%` : ''}`
      : `${p.label} • SJ ${(p.sj ?? 0).toFixed(1)} cm • EUR ${(p.eur ?? 0).toFixed(2)}`;
  const displayGainCm = Math.round((displayJumpCm - firstJumpCm) * 10) / 10;

  const selectNearestPoint = (clientX: number, rect: DOMRect) => {
    if (!plottedPoints.length || rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * chartWidth;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < plottedPoints.length; i++) {
      const dist = Math.abs(plottedPoints[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    setSelectedPointIdx(bestIdx);
  };

  // Rótulos limpos do eixo X (mesmo com dezenas/centenas de saltos, nunca se sobrepõem)
  const axisLabels = (() => {
    if (plottedPoints.length <= 4) {
      return plottedPoints.map((p) => `${p.label} (${p.val.toFixed(1)})`);
    }
    const mid = plottedPoints[Math.floor(plottedPoints.length / 2)];
    return [firstPt.label, mid.label, lastPt.label];
  })();

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          isDesktop && styles.scrollContentDesktop,
        ]}
      >
        {/* ── TOP BAR: LOGO, GREETING & NOTIFICATION ── */}
        <View style={styles.topHeader}>
          <View style={styles.greetingHeader}>
            <Text style={styles.greetingText}>
              {copy.greeting}
              <Text style={styles.greetingNameHighlight}>{athleteName}</Text>
            </Text>
            <Text style={styles.greetingSubText}>
              {isCalibrated ? copy.readyToday : copy.completeCalibration}
            </Text>
          </View>

          <View style={styles.headerRightActions}>
            <TouchableOpacity
              onPress={() => {
                setDashboardTab('profile');
                navigate('Dashboard');
              }}
              style={styles.langHeaderToggle}
              activeOpacity={0.8}
            >
              <Text style={styles.langHeaderToggleText}>
                {activeLangOption.badge}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.notificationButton}
              activeOpacity={0.8}
            >
              <Bell size={20} color="#FFFFFF" />
              <View style={styles.notificationDot} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── NOVO ATLETA: ONBOARDING E AVALIAÇÃO INICIAL OBRIGATÓRIA ── */}
        {!isCalibrated ? (
          <View style={styles.newAthleteCard}>
            <View style={styles.newAthleteHeader}>
              <View style={styles.cameraIconCircle}>
                <Camera size={22} color="#FFFFFF" strokeWidth={2.5} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.newAthleteCategory}>
                  {copy.firstStepEyebrow}
                </Text>
                <Text style={styles.newAthleteTitle}>
                  {!hasWorkoutDays ? copy.setupRoutineTitle : copy.startBaselineTitle}
                </Text>
              </View>
            </View>

            <Text style={styles.newAthleteDesc}>{copy.newAthleteDesc}</Text>

            <TouchableOpacity
              style={styles.firstTestButton}
              onPress={() => navigate('OnboardingTutorial')}
              activeOpacity={0.88}
            >
              <Camera size={18} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={styles.firstTestButtonText}>
                {!hasWorkoutDays ? copy.setupDaysBtn : copy.startBaselineBtn}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* ── CARD PRINCIPAL: EVOLUÇÃO COMPLETA DO SALTO (INTERATIVO) ── */}
            <View style={styles.progressCard}>
              <TouchableOpacity
                style={styles.progressCardHeader}
                activeOpacity={0.75}
                onPress={() => {
                  setDashboardTab('evaluations');
                  navigate('Dashboard');
                }}
              >
                <Text style={styles.progressCategoryLabel}>
                  {copy.yourProgress}
                </Text>
                <ChevronRight size={17} color="#71717A" />
              </TouchableOpacity>

              {/* Valor Principal (atual ou do dia clicado no gráfico) + Recorde / Ganho */}
              <View style={styles.progressHeroRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.progressHeroValue}>
                    {displayJumpCm.toFixed(1)}{' '}
                    <Text style={styles.progressHeroUnit}>cm</Text>
                  </Text>
                  <Text style={styles.progressHeroSub} numberOfLines={1}>
                    {inspectedPoint
                      ? inspectedCaption(inspectedPoint)
                      : `CMJ • SJ ${displaySjCm > 0 ? displaySjCm.toFixed(1) : '--'} cm • ${Math.max(1, officialPointsSource.length)} ${officialPointsSource.length > 1 ? copy.recordsPlural : copy.recordSingular}`}
                  </Text>
                </View>

                <View style={styles.progressHeroRight}>
                  {inspectedPoint ? (
                    <TouchableOpacity
                      style={styles.resetInspectPill}
                      onPress={() => setSelectedPointIdx(null)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.resetInspectText}>
                        {copy.viewCurrent}
                      </Text>
                    </TouchableOpacity>
                  ) : hasRealHistory ? (
                    <View
                      style={[
                        styles.progressDeltaPill,
                        displayGainCm < 0 && styles.progressDeltaPillNeg,
                      ]}
                    >
                      <Text
                        style={[
                          styles.progressDeltaText,
                          displayGainCm < 0 && { color: '#F87171' },
                        ]}
                      >
                        {`${displayGainCm >= 0 ? '+' : ''}${displayGainCm.toFixed(1)} cm`}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={styles.progressPrLabel}>
                    {`${copy.bestRecord}: ${bestJumpCm} cm`}
                  </Text>
                </View>
              </View>

              {/* Gráfico Interativo de Avaliações Oficiais (2 Linhas: CMJ + SJ) */}
              <View style={styles.sparklineContainer}>
                <View style={styles.chartScaleRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 8, height: 2.5, borderRadius: 2, backgroundColor: '#E61E2A' }} />
                      <Text style={styles.chartScaleText}>CMJ</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 8, height: 2.5, borderRadius: 2, backgroundColor: '#94A3B8' }} />
                      <Text style={styles.chartScaleText}>SJ</Text>
                    </View>
                    {useTimeline && checkins.length > 0 ? (
                      <>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#E61E2A' }} />
                          <Text style={styles.chartScaleText}>{ciCopy.legendEvaluation}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(230, 30, 42, 0.55)' }} />
                          <Text style={styles.chartScaleText}>{ciCopy.legendCheckin}</Text>
                        </View>
                      </>
                    ) : null}
                  </View>
                  <Text style={styles.chartScaleText}>
                    {inspectedPoint
                      ? inspectedPoint.kind === 'checkin'
                        ? `${inspectedPoint.label} • ${ciCopy.legendCheckin} ${inspectedPoint.val.toFixed(1)}`
                        : `${inspectedPoint.label} • CMJ ${inspectedPoint.val.toFixed(1)} / SJ ${(inspectedPoint.sj ?? 0).toFixed(1)}`
                      : hasRealHistory
                      ? copy.tapChartHint
                      : copy.firstGoalHint}
                  </Text>
                </View>

                <div
                  onPointerDown={(e) => {
                    selectNearestPoint(e.clientX, e.currentTarget.getBoundingClientRect());
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1) {
                      selectNearestPoint(e.clientX, e.currentTarget.getBoundingClientRect());
                    }
                  }}
                  style={{
                    width: chartWidth,
                    height: chartHeight,
                    cursor: 'crosshair',
                    touchAction: 'none',
                    userSelect: 'none',
                  }}
                >
                  <Svg
                    width={chartWidth}
                    height={chartHeight}
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  >
                    <Defs>
                      <SvgLinearGradient
                        id="sparklineFillGrad"
                        x1="0%"
                        y1="0%"
                        x2="0%"
                        y2="100%"
                      >
                        <Stop offset="0%" stopColor="#E61E2A" stopOpacity="0.32" />
                        <Stop offset="100%" stopColor="#E61E2A" stopOpacity="0.0" />
                      </SvgLinearGradient>
                    </Defs>

                    {/* Linhas de referência horizontais sutis */}
                    <Path
                      d={`M ${padX} ${padY} L ${chartWidth - padX} ${padY}`}
                      stroke="rgba(255, 255, 255, 0.05)"
                      strokeWidth={1}
                      strokeDasharray="3,4"
                    />
                    <Path
                      d={`M ${padX} ${chartHeight / 2} L ${chartWidth - padX} ${chartHeight / 2}`}
                      stroke="rgba(255, 255, 255, 0.05)"
                      strokeWidth={1}
                      strokeDasharray="3,4"
                    />
                    <Path
                      d={`M ${padX} ${chartHeight - padY} L ${chartWidth - padX} ${chartHeight - padY}`}
                      stroke="rgba(255, 255, 255, 0.05)"
                      strokeWidth={1}
                    />

                    {/* Linha vertical guia no ponto clicado */}
                    {inspectedPoint && (
                      <Path
                        d={`M ${inspectedPoint.x.toFixed(1)} ${padY} L ${inspectedPoint.x.toFixed(1)} ${chartHeight - padY}`}
                        stroke="rgba(255, 255, 255, 0.35)"
                        strokeWidth={1}
                        strokeDasharray="2,3"
                      />
                    )}

                    {sparklineFill ? <Path d={sparklineFill} fill="url(#sparklineFillGrad)" /> : null}
                    {/* Linha 2: SJ (Prata / Concêntrico) */}
                    <Path
                      d={sjLinePath}
                      stroke="#94A3B8"
                      strokeWidth={2}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="4,3"
                    />
                    {/* Linha 1: CMJ (Carmesim Cinético / Elástico) */}
                    <Path
                      d={sparklinePath}
                      stroke="#E61E2A"
                      strokeWidth={2.6}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {plottedPoints.map((pt, idx) => {
                      const isSelected = safeSelectedIdx === idx;
                      if (pt.kind === 'checkin') {
                        // Check-in diário: ponto pequeno e mais claro
                        return (
                          <SvgCircle
                            key={idx}
                            cx={pt.x}
                            cy={pt.y}
                            r={isSelected ? 4.2 : 2.4}
                            fill={isSelected ? '#E61E2A' : 'rgba(230, 30, 42, 0.55)'}
                            stroke="#FFFFFF"
                            strokeWidth={isSelected ? 1.5 : 0}
                          />
                        );
                      }
                      const isFirst = idx === 0;
                      const isLast = pt === linePoints[linePoints.length - 1];
                      const isDense = !useTimeline && plottedPoints.length > 14;
                      if (isDense && !isFirst && !isLast && !isSelected) return null;
                      // Avaliação oficial: sempre marcada (é o que diferencia do check-in diário)
                      const isEval = pt.kind === 'eval' && useTimeline;
                      return (
                        <React.Fragment key={idx}>
                          {pt.ySj !== null ? (
                            <SvgCircle
                              cx={pt.x}
                              cy={pt.ySj}
                              r={isSelected ? 4.5 : isLast ? 3.5 : 2.5}
                              fill={isSelected || isLast ? '#94A3B8' : '#71717A'}
                              stroke="#FFFFFF"
                              strokeWidth={isSelected ? 1.5 : 0}
                            />
                          ) : null}
                          <SvgCircle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSelected ? 5.5 : isEval || isLast ? 4.2 : 2.8}
                            fill={isSelected || isLast ? '#E61E2A' : '#FFFFFF'}
                            stroke={isEval && !isSelected && !isLast ? '#E61E2A' : '#FFFFFF'}
                            strokeWidth={isSelected ? 2 : isEval || isLast ? 1.5 : 0}
                          />
                        </React.Fragment>
                      );
                    })}
                  </Svg>
                </div>

                {/* Marcadores limpos abaixo do gráfico */}
                <View style={styles.chartLabelsRow}>
                  {axisLabels.map((lbl, idx) => (
                    <Text key={idx} style={styles.chartLabelText}>
                      {lbl}
                    </Text>
                  ))}
                </View>
              </View>
            </View>

            {/* ── BOTÃO DIRETO: INICIAR TREINO ── */}
            <TouchableOpacity
              style={styles.startWorkoutButton}
              onPress={() => navigate('LoturcoWorkout')}
              activeOpacity={0.88}
            >
              <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
              <Text style={styles.startWorkoutButtonText}>
                {isTodayWorkoutDay ? copy.startWorkoutBtn : copy.startExtraBtn}
              </Text>
            </TouchableOpacity>

            {/* ── ROTINA SEMANAL PREMIUM (CALENDÁRIO MINIMALISTA) ── */}
            <View style={styles.routineCard}>
              <View style={styles.routineHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.routineCategory}>{copy.yourWeek}</Text>
                  <Text style={styles.routineTitle}>{copy.routineTitle}</Text>
                </View>

                <View style={styles.routineMetaCol}>
                  <Text style={styles.routineProgressRatio}>
                    <Text style={{ color: '#FFFFFF' }}>{completedThisWeek}</Text>
                    {`/${totalScheduledWeek}`}
                  </Text>
                  <Text style={styles.routineProgressLabel}>
                    {copy.sessionsLabel}
                  </Text>
                </View>
              </View>

              {/* Barra segmentada fina de progresso semanal */}
              <View style={styles.weekSegmentsRow}>
                {Array.from({ length: totalScheduledWeek }).map((_, segIdx) => (
                  <View
                    key={segIdx}
                    style={[
                      styles.weekSegmentBar,
                      segIdx < completedThisWeek && styles.weekSegmentBarFilled,
                    ]}
                  />
                ))}
              </View>

              {/* Calendário limpo de 7 dias (sem caixinhas dentro de caixinhas) */}
              <View style={styles.weekCalendarRow}>
                {currentWeekDays.map((day) => {
                  const isTodayWorkout = day.isToday && day.isWorkout;
                  const isTodayRest = day.isToday && !day.isWorkout;

                  return (
                    <View key={day.id} style={styles.calDayCol}>
                      <Text
                        style={[
                          styles.calWeekdayLetter,
                          day.isToday && styles.calWeekdayLetterToday,
                        ]}
                      >
                        {day.letter}
                      </Text>

                      <View
                        style={[
                          styles.calDateRing,
                          day.isWorkout && !day.isToday && styles.calDateRingWorkout,
                          isTodayWorkout && styles.calDateRingTodayWorkout,
                          isTodayRest && styles.calDateRingTodayRest,
                        ]}
                      >
                        <Text
                          style={[
                            styles.calDateNumber,
                            day.isWorkout && !day.isToday && styles.calDateNumberWorkout,
                            day.isToday && styles.calDateNumberToday,
                          ]}
                        >
                          {day.dateNum}
                        </Text>
                      </View>

                      <View style={styles.calIndicatorSlot}>
                        {day.isWorkout ? (
                          <View
                            style={[
                              styles.calWorkoutDot,
                              day.isDone && styles.calWorkoutDotDone,
                            ]}
                          />
                        ) : day.isToday ? (
                          <View style={styles.calTodayRestDot} />
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Rodapé limpo e direto */}
              <View style={styles.routineFooterRow}>
                <View style={styles.routineNextInfo}>
                  <View
                    style={[
                      styles.routineStatusDot,
                      { backgroundColor: isTodayWorkoutDay ? Colors.primary : '#71717A' },
                    ]}
                  />
                  <Text style={styles.routineNextLabel}>
                    {nextWorkoutDayLabel ? copy.nextSession : copy.configureDays}
                    {nextWorkoutDayLabel && (
                      <Text style={styles.routineNextValue}>{nextWorkoutDayLabel}</Text>
                    )}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => setIsDaysModalOpen(true)}
                  style={styles.editDaysPill}
                  activeOpacity={0.8}
                >
                  <Edit2 size={11} color={Colors.primary} />
                  <Text style={styles.editDaysPillText}>
                    {language === 'pt'
                      ? 'Alterar dias'
                      : language === 'it'
                      ? 'Cambia giorni'
                      : 'Edit days'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
        <WorkoutDaysModal
          visible={isDaysModalOpen}
          onClose={() => setIsDaysModalOpen(false)}
        />
        {!hideInstallBanner && (
          <View
            style={{
              width: '100%',
              backgroundColor: '#141418',
              borderRadius: 16,
              padding: 13,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.09)',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: 'rgba(230, 30, 42, 0.14)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Smartphone size={17} color={Colors.primary} />
            </View>
            <TouchableOpacity
              style={{ flex: 1, gap: 2 }}
              onPress={() => setIsInstallGuideOpen(true)}
              activeOpacity={0.85}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
                {language === 'pt'
                  ? 'Instale o VertiCam como App'
                  : language === 'it'
                  ? 'Installa VertiCam come App'
                  : 'Install VertiCam as an App'}
              </Text>
              <Text style={{ color: '#A1A1AA', fontSize: 11.5 }}>
                {language === 'pt'
                  ? 'Passo a passo para iPhone e Android →'
                  : language === 'it'
                  ? 'Guida rapida per iPhone e Android →'
                  : 'Quick guide for iPhone & Android →'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setHideInstallBanner(true);
                try {
                  if (typeof window !== 'undefined') {
                    window.localStorage.setItem('vc_hide_install_banner', '1');
                  }
                } catch {}
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={15} color="#71717A" />
            </TouchableOpacity>
          </View>
        )}
        <InstallAppGuideModal
          visible={isInstallGuideOpen}
          onClose={() => setIsInstallGuideOpen(false)}
        />
      </ScrollView>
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
    paddingVertical: 18,
    gap: 16,
  },
  scrollContentDesktop: {
    maxWidth: 680,
    alignSelf: 'center',
    width: '100%',
  },

  // Top Header
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 4,
  },
  greetingHeader: {
    flex: 1,
  },
  greetingText: {
    fontFamily: Fonts.display,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  greetingNameHighlight: {
    color: Colors.primary,
  },
  greetingSubText: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  langHeaderToggle: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  langHeaderToggleText: {
    fontFamily: Fonts.mono,
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
  },
  notificationButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notificationDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: Colors.primary,
  },

  // Progress Card (Seu Progresso)
  progressCard: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  progressCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressCardTitle: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  gaugeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: 6,
  },
  gaugeCenterTextWrapper: {
    position: 'absolute',
    bottom: 8,
    alignItems: 'center',
  },
  gaugeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A1A1AA',
    marginBottom: 2,
    letterSpacing: 0.3,
  },
  gaugeValue: {
    fontFamily: Fonts.display,
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  gaugeUnit: {
    fontFamily: Fonts.mono,
    fontSize: 15,
    fontWeight: '700',
    color: '#71717A',
  },
  progressCategoryLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.4,
  },
  progressHeroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 2,
  },
  progressHeroValue: {
    fontFamily: Fonts.display,
    fontSize: 36,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -1.0,
  },
  progressHeroUnit: {
    fontFamily: Fonts.mono,
    fontSize: 16,
    fontWeight: '700',
    color: '#71717A',
  },
  progressHeroSub: {
    fontFamily: Fonts.body,
    fontSize: 10.5,
    fontWeight: '600',
    color: '#71717A',
    marginTop: 2,
  },
  progressHeroRight: {
    alignItems: 'flex-end',
    flexShrink: 0,
    gap: 5,
  },
  progressDeltaPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  progressDeltaPillNeg: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
  },
  progressDeltaText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#34D399',
  },
  progressPrLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#E61E2A',
  },
  resetInspectPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  resetInspectText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  chartScaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  chartScaleText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    fontWeight: '600',
    color: '#71717A',
  },
  sparklineContainer: {
    alignItems: 'center',
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    paddingTop: 12,
  },
  chartLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 8,
    marginTop: 6,
  },
  chartLabelText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#52525B',
  },

  // Unified 3-Metric Strip
  statsUnifiedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  statNumberDark: {
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  statLabelDark: {
    fontSize: 10,
    fontWeight: '600',
    color: '#71717A',
    textAlign: 'center',
  },

  // Today Workout Card
  todayCard: {
    backgroundColor: '#18181B',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 16,
  },
  todayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDotSmall: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusBadgeText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.0,
  },
  exerciseMainName: {
    fontFamily: Fonts.display,
    fontSize: 21,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  exerciseSubtitle: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 17,
  },
  exerciseSpecsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  specCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 4,
  },
  specDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  specLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  specValue: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  loturcoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 2,
  },
  loturcoBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 17,
  },
  startWorkoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.primary,
    height: 50,
    borderRadius: 14,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  startWorkoutButtonText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // Routine (Premium Minimalist Calendar)
  routineCard: {
    backgroundColor: '#18181B',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 16,
  },
  routineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
  },
  routineCategory: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.4,
  },
  routineTitle: {
    fontFamily: Fonts.display,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
    letterSpacing: -0.3,
  },
  routineMetaCol: {
    alignItems: 'flex-end',
  },
  routineProgressRatio: {
    fontFamily: Fonts.mono,
    fontSize: 18,
    fontWeight: '700',
    color: '#52525B',
    letterSpacing: -0.5,
  },
  routineProgressLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#71717A',
    marginTop: -2,
  },
  weekSegmentsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  weekSegmentBar: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  weekSegmentBarFilled: {
    backgroundColor: Colors.primary,
  },
  weekCalendarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  calDayCol: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  calWeekdayLetter: {
    fontSize: 11,
    fontWeight: '700',
    color: '#52525B',
    letterSpacing: 0.4,
  },
  calWeekdayLetterToday: {
    color: '#FFFFFF',
  },
  calDateRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDateRingWorkout: {
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(230, 30, 42, 0.55)',
  },
  calDateRingTodayWorkout: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55,
    shadowRadius: 12,
    elevation: 6,
  },
  calDateRingTodayRest: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  calDateNumber: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    fontWeight: '600',
    color: '#71717A',
  },
  calDateNumberWorkout: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calDateNumberToday: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calIndicatorSlot: {
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calWorkoutDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
  },
  calWorkoutDotDone: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
  },
  calTodayRestDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  routineFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  routineNextInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  routineStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  routineNextLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#A1A1AA',
  },
  routineNextValue: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  routineFreqBadge: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.3,
  },

  // Onboarding Uncalibrated
  newAthleteCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
    padding: 18,
    gap: 12,
  },
  newAthleteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cameraIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newAthleteCategory: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  newAthleteTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  newAthleteDesc: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 18,
  },
  firstTestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.primary,
    height: 48,
    borderRadius: 12,
    marginTop: 4,
  },
  firstTestButtonText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  editDaysPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(230, 30, 42, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.32)',
  },
  editDaysPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
