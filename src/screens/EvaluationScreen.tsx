import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Modal,
  Pressable,
} from 'react-native';
import {
  Camera,
  TrendingUp,
  Calendar,
  Award,
  Lock,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { PrescriptionEngine } from '../services/prescriptionEngine';
import { fmt, getAppCopy, getEvaluationExtrasCopy } from '../services/i18n';
import { getStrategyDisplayName } from '../services/adaptiveStrategyEngine';
import { clearEvalDraft } from '../utils/sessionDraftStorage';
import { CheckinHistoryItem, TrainingSupabaseService } from '../services/trainingSupabaseService';
import { getCheckinHistoryCopy, READINESS_ZONE_COLORS } from '../locales/checkinHistoryTranslations';

interface HistoryRowItem {
  id: string;
  date: string;
  cmjCm: number;
  sjCm?: number;
  eurRatio?: number;
  flightTimeSeconds: number;
  isRecord: boolean;
}

export const EvaluationScreen: React.FC = () => {
  const {
    jumpHistory,
    officialEvaluations,
    latestJumpResult,
    userProfile,
    athleteBaseline,
    navigate,
    startRecalibration,
    activeStrategy,
    latestAudit,
    language,
  } = useApp();
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [historyTab, setHistoryTab] = useState<'evaluations' | 'checkins'>('evaluations');
  const [checkins, setCheckins] = useState<CheckinHistoryItem[]>([]);
  const ciCopy = getCheckinHistoryCopy(language);
  useEffect(() => {
    let alive = true;
    TrainingSupabaseService.getCheckinHistory().then((rows) => {
      if (alive) setCheckins(rows);
    });
    return () => {
      alive = false;
    };
  }, [officialEvaluations.length]);
  const [recalModalOpen, setRecalModalOpen] = useState(false);
  const copy = getAppCopy(language).evaluations;
  const extras = getEvaluationExtrasCopy(language);

  const handleRequestRecalibration = () => {
    setRecalModalOpen(true);
  };

  const handleConfirmRecalibration = () => {
    setRecalModalOpen(false);
    startRecalibration();
  };

  const isCalibrated = Boolean(
    userProfile.hasCompletedInitialEvaluation ||
      jumpHistory.length > 0 ||
      officialEvaluations.length > 0
  );
  const latestOfficialEval =
    officialEvaluations.length > 0
      ? officialEvaluations[officialEvaluations.length - 1]
      : null;
  const firstOfficialEval =
    officialEvaluations.length > 0 ? officialEvaluations[0] : null;

  const currentJump =
    latestOfficialEval?.cmjBestCm ||
    latestJumpResult?.jumpHeightCm ||
    (isCalibrated ? athleteBaseline.baseline_cmj_height : 0) ||
    userProfile.currentJumpCm ||
    0;
  const initialJump =
    firstOfficialEval?.cmjBestCm ||
    (jumpHistory.length > 0 ? jumpHistory[0].jumpHeightCm : 0) ||
    userProfile.initialJumpCm ||
    currentJump;
  const totalGain = isCalibrated
    ? Math.round((currentJump - initialJump) * 10) / 10
    : 0;
  // Calcula a data exata da próxima avaliação (30 dias após a última ou nextEvaluationDate do perfil)
  const { nextDateLabel, daysRemaining, canEvaluateNow } = (() => {
    if (!isCalibrated) {
      return {
        nextDateLabel: copy.availableNow,
        daysRemaining: 0,
        canEvaluateNow: true,
      };
    }

    const parseDateStr = (raw?: string): Date | null => {
      if (!raw) return null;
      const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (isoMatch) {
        return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
      }
      const brMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (brMatch) {
        return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]));
      }
      return null;
    };

    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let target = parseDateStr(userProfile.nextEvaluationDate);
    if (!target) {
      const lastEvalDate = latestOfficialEval
        ? parseDateStr(latestOfficialEval.evaluatedAt)
        : jumpHistory.length > 0
        ? parseDateStr(jumpHistory[jumpHistory.length - 1].date)
        : null;
      const base = lastEvalDate || todayMidnight;
      target = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 30);
    }

    const diffMs = target.getTime() - todayMidnight.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const formatted = `${String(target.getDate()).padStart(2, '0')}/${String(
      target.getMonth() + 1
    ).padStart(2, '0')}/${target.getFullYear()}`;

    return {
      nextDateLabel: diffDays <= 0 ? copy.unlockedToday : formatted,
      daysRemaining: Math.max(0, diffDays),
      canEvaluateNow: diffDays <= 0,
    };
  })();

  const cmjVal = currentJump;
  const sjVal =
    latestOfficialEval?.sjBestCm ||
    (isCalibrated ? athleteBaseline.baseline_sj_height : 0) ||
    0;
  const eurVal =
    cmjVal > 0 && sjVal > 0 ? PrescriptionEngine.calculateEUR(cmjVal, sjVal) : 0;
  const eurDiagnostic =
    eurVal > 0 ? PrescriptionEngine.getEURDiagnostic(eurVal, language) : null;
  const eurOptimal = eurVal >= 1.08 && eurVal <= 1.22;

  // Posição do marcador na barra EUR (faixa visual 0.95 .. 1.30)
  const eurMarkerPct = Math.max(
    4,
    Math.min(96, ((eurVal - 0.95) / (1.3 - 0.95)) * 100)
  );

  // Histórico unificado ordenado do mais recente para o mais antigo:
  // Prioriza avaliações oficiais (3 CMJ + 3 SJ), depois testes legados e fallback do perfil calibrado.
  const reversedHistory: HistoryRowItem[] = (() => {
    const calcFlightSec = (cm: number) =>
      cm > 0 ? Math.round(Math.sqrt((8 * (cm / 100)) / 9.80665) * 1000) / 1000 : 0;

    if (officialEvaluations.length > 0) {
      let bestSoFar = 0;
      const chronological: HistoryRowItem[] = officialEvaluations.map((ev) => {
        const isRecord = ev.cmjBestCm > bestSoFar;
        if (ev.cmjBestCm > bestSoFar) bestSoFar = ev.cmjBestCm;
        return {
          id: ev.id,
          date: ev.evaluatedAt,
          cmjCm: ev.cmjBestCm,
          sjCm: ev.sjBestCm,
          eurRatio: ev.eurRatio,
          flightTimeSeconds:
            ev.cmjFlightSec && ev.cmjFlightSec > 0
              ? ev.cmjFlightSec
              : calcFlightSec(ev.cmjBestCm),
          isRecord,
        };
      });
      return chronological.reverse();
    }

    if (jumpHistory.length > 0) {
      return [...jumpHistory]
        .map((j) => ({
          id: j.id,
          date: j.date,
          cmjCm: j.jumpHeightCm,
          flightTimeSeconds:
            j.flightTimeSeconds > 0 ? j.flightTimeSeconds : calcFlightSec(j.jumpHeightCm),
          isRecord: Boolean(j.isRecord),
        }))
        .reverse();
    }

    if (isCalibrated && cmjVal > 0) {
      let inferredDate = '';
      const rawNext = userProfile.nextEvaluationDate;
      if (rawNext && /^\d{4}-\d{2}-\d{2}/.test(rawNext)) {
        const d = new Date(
          Number(rawNext.slice(0, 4)),
          Number(rawNext.slice(5, 7)) - 1,
          Number(rawNext.slice(8, 10)) - 30
        );
        inferredDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
      } else {
        const now = new Date();
        inferredDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
          now.getDate()
        ).padStart(2, '0')}`;
      }
      return [
        {
          id: 'baseline-initial',
          date: inferredDate,
          cmjCm: cmjVal,
          sjCm: sjVal > 0 ? sjVal : undefined,
          eurRatio: eurVal > 0 ? eurVal : undefined,
          flightTimeSeconds: calcFlightSec(cmjVal),
          isRecord: true,
        },
      ];
    }

    return [];
  })();

  const windowWidth = Dimensions.get('window').width;
  const isDesktop = windowWidth >= 768;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isDesktop && styles.scrollContentDesktop,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── HEADER MINIMALISTA ── */}
        <View style={styles.titleSection}>
          <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
          <Text style={styles.title}>{copy.title}</Text>
        </View>

        {/* ── CARD PRINCIPAL: MÉTRICAS BIOMECÂNICAS + ÍNDICE EUR ── */}
        <View style={styles.heroCard}>
          <View style={styles.metricsStrip}>
            <View style={styles.metricCol}>
              <Text style={styles.metricLabel}>CMJ</Text>
              <Text style={styles.metricValue}>
                {cmjVal > 0 ? cmjVal.toFixed(1) : '--'}
                <Text style={styles.metricUnit}> cm</Text>
              </Text>
              {isCalibrated && (
                <View style={styles.gainPill}>
                  <TrendingUp size={10} color="#34D399" />
                  <Text style={styles.gainPillText}>
                    {`${totalGain >= 0 ? '+' : ''}${totalGain.toFixed(1)} cm`}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricCol}>
              <Text style={styles.metricLabel}>SJ</Text>
              <Text style={styles.metricValue}>
                {sjVal > 0 ? sjVal.toFixed(1) : '--'}
                <Text style={styles.metricUnit}> cm</Text>
              </Text>
              <Text style={styles.metricSub}>{copy.concentric}</Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricCol}>
              <Text style={styles.metricLabel}>EUR</Text>
              <Text
                style={[
                  styles.metricValue,
                  eurVal > 0 && { color: eurOptimal ? '#34D399' : Colors.primary },
                ]}
              >
                {eurVal > 0 ? eurVal.toFixed(2) : '--'}
              </Text>
              <Text style={styles.metricSub}>CMJ ÷ SJ</Text>
            </View>
          </View>

          {/* Barra visual da zona de equilíbrio elástico (EUR) */}
          {eurVal > 0 && (
            <View style={styles.eurVisualSection}>
              <View style={styles.eurScaleHeader}>
                <Text style={styles.eurScaleTitle}>{copy.eurBalance}</Text>
                <Text
                  style={[
                    styles.eurScaleStatus,
                    { color: eurOptimal ? '#34D399' : '#F59E0B' },
                  ]}
                >
                  {eurOptimal
                    ? copy.optimalZone
                    : eurVal < 1.08
                    ? copy.elasticFocus
                    : copy.strengthFocus}
                </Text>
              </View>

              <View style={styles.eurTrack}>
                {/* Zona ótima 1.08..1.22 */}
                <View style={styles.eurOptimalZone} />
                <View
                  style={[
                    styles.eurMarkerDot,
                    { left: `${eurMarkerPct}%` as any },
                  ]}
                />
              </View>

              <View style={styles.eurAxisRow}>
                <Text style={styles.eurAxisLabel}>0.95</Text>
                <Text style={styles.eurAxisLabel}>1.10</Text>
                <Text style={styles.eurAxisLabel}>1.30</Text>
              </View>
            </View>
          )}

          <Text style={styles.eurDiagnosticText}>
            {eurDiagnostic ? eurDiagnostic.recommendation : copy.noBaselineDesc}
          </Text>
        </View>

        {/* ── CARD EXECUTIVO: ESTRATÉGIA ADAPTATIVA ATIVA (MEMÓRIA FORENSE) ── */}
        {isCalibrated && (
          <View style={styles.strategyCard}>
            <View style={styles.strategyHeaderRow}>
              <Text style={styles.strategyEyebrow}>{extras.strategyEyebrow}</Text>
              <View style={styles.strategyBadge}>
                <Text style={styles.strategyBadgeText}>
                  {getStrategyDisplayName(activeStrategy, language)}
                </Text>
              </View>
            </View>
            <Text style={styles.strategyHeadline}>
              {latestAudit ? latestAudit.headline : extras.strategyDefaultHeadline}
            </Text>
            <Text style={styles.strategyBody}>
              {latestAudit ? latestAudit.explanation : extras.strategyDefaultBody}
            </Text>
          </View>
        )}

        {/* ── CARD COMPACTO: PRÓXIMA AVALIAÇÃO + CTA ── */}
        <View style={styles.evalActionCard}>
          <View style={styles.evalActionTop}>
            <View style={styles.evalIconBadge}>
              <Calendar size={17} color={Colors.primary} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.evalActionLabel}>{copy.nextReeval}</Text>
              <Text style={styles.evalActionDate}>{nextDateLabel}</Text>
            </View>
            <Text style={styles.evalCycleTag}>
              {canEvaluateNow
                ? copy.unlockedTag
                : fmt(copy.inDaysTag, { days: daysRemaining })}
            </Text>
          </View>

          <Text style={styles.evalActionDesc}>{copy.reevalDesc}</Text>

          <TouchableOpacity
            style={[
              styles.retestCtaBtn,
              !canEvaluateNow && styles.retestCtaBtnLocked,
            ]}
            onPress={() => {
              if (!canEvaluateNow) return;
              clearEvalDraft();
              navigate('BaselineEvaluation');
            }}
            disabled={!canEvaluateNow}
            activeOpacity={canEvaluateNow ? 0.88 : 1}
          >
            {canEvaluateNow ? (
              <Camera size={16} color="#FFFFFF" strokeWidth={2.4} />
            ) : (
              <Lock size={15} color="#71717A" strokeWidth={2.2} />
            )}
            <Text
              style={[
                styles.retestCtaBtnText,
                !canEvaluateNow && styles.retestCtaBtnTextLocked,
              ]}
            >
              {!isCalibrated
                ? copy.startInitialBtn
                : canEvaluateNow
                ? copy.newCameraEvalBtn
                : fmt(copy.unlockedOnBtn, { date: nextDateLabel })}
            </Text>
          </TouchableOpacity>

          {isCalibrated && !canEvaluateNow && (
            <TouchableOpacity
              style={styles.recalibrateLinkBtn}
              onPress={handleRequestRecalibration}
              activeOpacity={0.75}
            >
              <RotateCcw size={12} color="#71717A" />
              <Text style={styles.recalibrateLinkText}>
                {extras.redoCalibrationLink}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── HISTÓRICO RETRÁTIL (ABRE E FECHA AO CLICAR) ── */}
        <View style={styles.historyGroupCard}>
          <TouchableOpacity
            style={styles.historyAccordionHeader}
            onPress={() => setHistoryExpanded((prev) => !prev)}
            activeOpacity={0.75}
          >
            <View>
              <Text style={styles.historyAccordionTitle}>
                {copy.historyTitle}
              </Text>
              <Text style={styles.historyAccordionSub}>
                {reversedHistory.length > 0
                  ? reversedHistory.length === 1
                    ? extras.savedRecordSingular
                    : fmt(copy.savedRecords, { count: reversedHistory.length })
                  : copy.noRecordsYet}
              </Text>
            </View>

            <View style={styles.historyChevronCircle}>
              {historyExpanded ? (
                <ChevronUp size={16} color="#FFFFFF" />
              ) : (
                <ChevronDown size={16} color="#A1A1AA" />
              )}
            </View>
          </TouchableOpacity>

          {historyExpanded && (
            <View style={styles.historyAccordionBody}>
              {/* Abas: avaliações oficiais × check-ins diários (treinos concluídos) */}
              <View style={styles.historyTabs}>
                {(['evaluations', 'checkins'] as const).map((tab) => {
                  const active = historyTab === tab;
                  return (
                    <TouchableOpacity
                      key={tab}
                      style={[styles.historyTab, active && styles.historyTabActive]}
                      onPress={() => setHistoryTab(tab)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.historyTabText, active && styles.historyTabTextActive]}>
                        {tab === 'evaluations'
                          ? ciCopy.tabEvaluations
                          : `${ciCopy.tabCheckins}${checkins.length ? ` (${checkins.length})` : ''}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {historyTab === 'checkins' ? (
                checkins.length === 0 ? (
                  <View style={styles.emptyHistoryInline}>
                    <Text style={styles.emptyHistoryDesc}>{ciCopy.emptyCheckins}</Text>
                  </View>
                ) : (
                  [...checkins].reverse().map((c) => {
                    const zoneColor = c.readinessZone ? READINESS_ZONE_COLORS[c.readinessZone] : '#71717A';
                    return (
                      <View key={c.date} style={[styles.historyRow, styles.historyRowBorder]}>
                        <View style={styles.historyRowLeft}>
                          <View style={[styles.checkinZoneDot, { backgroundColor: zoneColor }]} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.historyItemDate}>
                              {`${c.date.slice(8, 10)}/${c.date.slice(5, 7)}/${c.date.slice(0, 4)}`}
                            </Text>
                            <Text style={styles.historyFlightSub}>
                              {c.readinessPct
                                ? `${ciCopy.readiness}: ${Math.round(c.readinessPct)}%`
                                : ciCopy.checkinLabel}
                            </Text>
                          </View>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.historyItemJump}>
                            {c.cmjCm.toFixed(1)}
                            <Text style={styles.historyItemUnit}> cm</Text>
                          </Text>
                          <Text style={styles.historyCmjTag}>{ciCopy.legendCheckin}</Text>
                        </View>
                      </View>
                    );
                  })
                )
              ) : reversedHistory.length === 0 ? (
                <View style={styles.emptyHistoryInline}>
                  <Text style={styles.emptyHistoryDesc}>
                    {copy.noHistoryDesc}
                  </Text>
                </View>
              ) : (
                reversedHistory.map((item, idx) => {
                  const origNumber = reversedHistory.length - idx;
                  const formattedDate =
                    item.date && item.date.length >= 10
                      ? `${item.date.slice(8, 10)}/${item.date.slice(5, 7)}/${item.date.slice(0, 4)}`
                      : item.date;

                  return (
                    <View
                      key={item.id || idx}
                      style={[
                        styles.historyRow,
                        styles.historyRowBorder,
                      ]}
                    >
                      <View style={styles.historyRowLeft}>
                        <Text style={styles.historyIndex}>{`#${origNumber}`}</Text>
                        <View style={{ flex: 1 }}>
                          <View style={styles.historyTitleLine}>
                            <Text style={styles.historyItemDate}>
                              {formattedDate}
                            </Text>
                            {item.isRecord && (
                              <View style={styles.prBadge}>
                                <Award size={10} color="#E61E2A" />
                                <Text style={styles.prBadgeText}>PR</Text>
                              </View>
                            )}
                          </View>
                          {item.sjCm && item.sjCm > 0 ? (
                            <Text style={styles.historyFlightSub}>
                              {`SJ ${item.sjCm.toFixed(1)} cm${item.eurRatio ? ` · EUR ${item.eurRatio.toFixed(2)}` : ''}`}
                            </Text>
                          ) : null}
                          <Text style={styles.historyFlightSub}>
                            {`${copy.flightTime}: ${item.flightTimeSeconds.toFixed(3)}s`}
                          </Text>
                        </View>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.historyItemJump}>
                          {item.cmjCm.toFixed(1)}
                          <Text style={styles.historyItemUnit}> cm</Text>
                        </Text>
                        {item.sjCm && item.sjCm > 0 ? (
                          <Text style={styles.historyCmjTag}>CMJ</Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal de confirmação para Refazer Calibração (funciona em Web, iOS e Android) */}
      <Modal
        visible={recalModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRecalModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setRecalModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>{extras.redoModalTitle}</Text>
            <Text style={styles.modalDesc}>{extras.redoModalDesc}</Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRecalModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCancelText}>{extras.redoModalCancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleConfirmRecalibration}
                activeOpacity={0.85}
              >
                <Text style={styles.modalConfirmText}>{extras.redoModalConfirm}</Text>
              </TouchableOpacity>
            </View>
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
  titleSection: {
    gap: 3,
    paddingHorizontal: 2,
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
    fontSize: 26,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },

  // Hero Metrics + EUR Card
  heroCard: {
    backgroundColor: '#18181B',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 16,
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  metricDivider: {
    width: 1,
    height: 44,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  metricLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.0,
  },
  metricValue: {
    fontFamily: Fonts.display,
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  metricUnit: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
  },
  gainPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 2,
  },
  gainPillText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#34D399',
  },
  metricSub: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: '#71717A',
    marginTop: 2,
  },

  // EUR Visual Scale
  eurVisualSection: {
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  eurScaleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  eurScaleTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A1A1AA',
  },
  eurScaleStatus: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
  },
  eurTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    position: 'relative',
    justifyContent: 'center',
  },
  eurOptimalZone: {
    position: 'absolute',
    left: '37%',
    width: '40%',
    height: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(52, 211, 153, 0.32)',
  },
  eurMarkerDot: {
    position: 'absolute',
    marginLeft: -5,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#0A0A0B',
  },
  eurAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  eurAxisLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '600',
    color: '#52525B',
  },
  eurDiagnosticText: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 18,
  },

  // Active Adaptive Strategy Card
  strategyCard: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.42)',
    gap: 8,
  },
  strategyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  strategyEyebrow: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.1,
  },
  strategyBadge: {
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.45)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  strategyBadgeText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  strategyHeadline: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  strategyBody: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 18,
  },

  // Compact Next Evaluation Card
  evalActionCard: {
    backgroundColor: '#18181B',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 14,
  },
  evalActionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  evalIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  evalActionLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.0,
  },
  evalActionDate: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 1,
  },
  evalCycleTag: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
  },
  evalActionDesc: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 18,
  },
  retestCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: Colors.primary,
    height: 50,
    borderRadius: 14,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  retestCtaBtnLocked: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowOpacity: 0,
    elevation: 0,
  },
  retestCtaBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  retestCtaBtnTextLocked: {
    color: '#71717A',
    fontWeight: '700',
  },
  recalibrateLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
  recalibrateLinkText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
    textDecorationLine: 'underline',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#18181B',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 12,
  },
  modalTitle: {
    fontFamily: Fonts.display,
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalDesc: {
    fontSize: 13,
    color: '#A1A1AA',
    lineHeight: 19,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  modalConfirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontFamily: Fonts.display,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Grouped History List
  historySection: {
    gap: 10,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  historySectionTitle: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1.2,
  },
  historyCountText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: '#52525B',
  },
  historyTabs: {
    flexDirection: 'row',
    gap: 6,
    padding: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    marginBottom: 6,
  },
  historyTab: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTabActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  historyTabText: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: '600',
  },
  historyTabTextActive: {
    color: '#FFFFFF',
  },
  checkinZoneDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  historyGroupCard: {
    backgroundColor: '#18181B',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  historyAccordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  historyAccordionTitle: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  historyAccordionSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
    marginTop: 2,
  },
  historyChevronCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyAccordionBody: {
    paddingBottom: 4,
  },
  emptyHistoryInline: {
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  historyRowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  historyRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 10,
  },
  historyIndex: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#52525B',
    width: 26,
  },
  historyTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  historyItemDate: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  prBadgeText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#E61E2A',
    letterSpacing: 0.4,
  },
  historyFlightSub: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
  },
  historyItemJump: {
    fontFamily: Fonts.display,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  historyItemUnit: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
  },
  historyCmjTag: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.8,
    marginTop: 1,
  },
  emptyHistoryBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#18181B',
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  emptyHistoryTitle: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  emptyHistoryDesc: {
    color: '#71717A',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 320,
  },
});
