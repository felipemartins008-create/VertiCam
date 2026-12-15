import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  TextInput,
} from 'react-native';
import {
  CreditCard,
  ExternalLink,
  Repeat,
  RotateCcw,
  Check,
  X,
  CalendarClock,
  ChevronLeft,
  Tag,
  AlertTriangle,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { SubscriptionService, SubscriptionStatus, SubscriptionPlanId } from '../services/supabase';
import { getSubscriptionCopy, formatMoney, formatDate } from '../locales/subscriptionTranslations';
import { getCancelFunnelCopy, CancelReasonId } from '../locales/cancelFunnelTranslations';
import { fmt } from '../services/i18n';
import { showAlert } from '../utils/showAlert';

const PLAN_ORDER: SubscriptionPlanId[] = ['1_month', '3_months', '6_months'];
const REASON_ORDER: CancelReasonId[] = ['too_expensive', 'no_time', 'no_results', 'injury', 'other'];

type FunnelStep = 'manage' | 'reason' | 'offer' | 'last_chance' | 'canceled' | 'refund_confirm' | 'refunded';

interface Props {
  eyebrow: string;
  fallbackSubtitle: string;
  manageLabel: string;
  onManage: () => void;
}

function openUrl(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
  else Linking.openURL(url);
}

/** Cartão "Assinatura" do Perfil: plano atual, gerenciar plano (troca + funil de cancelamento) e reativação. */
export const SubscriptionPlanCard: React.FC<Props> = ({ eyebrow, fallbackSubtitle, manageLabel, onManage }) => {
  const { language, reloadUserData } = useApp();
  const copy = getSubscriptionCopy(language);
  const funnel = getCancelFunnelCopy(language);

  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<FunnelStep>('manage');
  const [picked, setPicked] = useState<SubscriptionPlanId | null>(null);
  const [selectedReason, setSelectedReason] = useState<CancelReasonId | null>(null);
  const [cancelNote, setCancelNote] = useState('');
  const [refundedText, setRefundedText] = useState('');

  const load = useCallback(async () => {
    const s = await SubscriptionService.getStatus();
    if (s && !s.error) setStatus(s);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const planName = (p: SubscriptionStatus['plan']) =>
    p === 'comp' ? copy.compPlan : p ? copy.planNames[p] : '';
  const isComp = status?.access === 'comp' || status?.plan === 'comp';
  const isCanceling = status?.access === 'canceling';
  const isPastDue = status?.status === 'past_due';
  const isActivePaid = status?.access === 'active' && !isComp && Boolean(status?.plan);
  const effectivePlan = (status?.scheduledPlan || status?.plan) as SubscriptionPlanId | null;

  let subtitle = fallbackSubtitle;
  if (status && isComp) subtitle = copy.compPlan;
  else if (status && status.plan) {
    const when = formatDate(isCanceling ? status.cancelAt : status.currentPeriodEnd, language);
    subtitle = fmt(copy.currentPlan, { plan: planName(status.plan) });
    if (when) subtitle += ` · ${isCanceling ? fmt(copy.canceledNotice, { date: when }) : fmt(copy.nextCharge, { date: when })}`;
  }

  const pill = isPastDue ? copy.statusPastDue : isCanceling ? copy.statusCanceling : copy.statusActive;

  const openManageModal = () => {
    setPicked(effectivePlan);
    setSelectedReason(null);
    setCancelNote('');
    setStep('manage');
    setModalOpen(true);
  };

  const finishRefundRef = React.useRef<() => void>(() => {});
  const closeModal = () => {
    if (busy) return;
    if (step === 'refunded') {
      finishRefundRef.current();
      return;
    }
    setModalOpen(false);
  };

  const handleReactivate = async () => {
    setBusy(true);
    const r = await SubscriptionService.resubscribe((status?.plan as SubscriptionPlanId) || '1_month');
    setBusy(false);
    if (r && !r.error && !r.needsCheckout) setStatus(r);
    else showAlert(copy.reactivate, copy.genericError);
  };

  const handleConfirmPlan = async () => {
    if (!picked || !status) return;
    setBusy(true);
    const r = await SubscriptionService.changePlan(picked);
    setBusy(false);
    setModalOpen(false);
    if (r && !r.error) {
      setStatus(r);
      if (r.scheduledPlan) {
        showAlert(
          copy.planChangedTitle,
          fmt(copy.scheduledNotice, { date: formatDate(r.scheduledAt, language), plan: planName(r.scheduledPlan) })
        );
      }
    } else {
      showAlert(copy.changePlan, copy.genericError);
    }
  };

  const handleChangeCard = async () => {
    setBusy(true);
    const url = await SubscriptionService.getUpdateCardUrl();
    setBusy(false);
    if (url) openUrl(url);
    else showAlert(copy.changeCard, copy.genericError);
  };

  const handleAcceptDiscount = async () => {
    setBusy(true);
    const r = await SubscriptionService.applyRetentionDiscount(selectedReason || 'other', cancelNote.trim());
    setBusy(false);
    if (r && !r.error) {
      setStatus(r);
      setModalOpen(false);
      showAlert(funnel.offerAppliedTitle, funnel.offerAppliedBody);
    } else {
      showAlert(funnel.offerTitle, copy.genericError);
    }
  };

  const handleConfirmCancel = async () => {
    setBusy(true);
    const r = await SubscriptionService.cancelSubscription(selectedReason || 'other', cancelNote.trim());
    setBusy(false);
    if (r && !r.error) {
      setStatus(r);
      // Fica no modal: mostra que cancelou e, se ainda estiver na garantia, a opção pequena de reembolso
      setStep('canceled');
    } else {
      showAlert(funnel.cancelSmallLink, copy.genericError);
    }
  };

  const refundAmountText =
    status && status.refundAmount ? formatMoney(status.refundAmount, status.refundCurrency || status.currency, language) : '';
  const refundDeadlineText = formatDate(status?.refundDeadline, language);

  const handleRequestRefund = async () => {
    setBusy(true);
    const r = await SubscriptionService.requestRefund();
    setBusy(false);
    if (r && !r.error && r.refunded) {
      setStatus(r);
      setRefundedText(
        fmt(funnel.refundDoneBody, {
          amount: formatMoney(r.refundedAmount || 0, r.refundedCurrency || r.currency, language),
        })
      );
      setStep('refunded');
    } else {
      showAlert(funnel.refundConfirmTitle, copy.genericError);
    }
  };

  const finishRefund = () => {
    setModalOpen(false);
    // Acesso foi encerrado no servidor: recarrega o app para ele mostrar a tela de assinatura
    reloadUserData().catch(() => {});
  };
  finishRefundRef.current = finishRefund;

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.title}>VertiCam Pro</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={[styles.pill, (isCanceling || isPastDue) && styles.pillWarn]}>
          <Text style={styles.pillText}>{pill}</Text>
        </View>
      </View>

      {status?.scheduledPlan && !isCanceling ? (
        <View style={styles.infoRow}>
          <CalendarClock size={14} color={Colors.textSecondary} />
          <Text style={styles.infoText}>
            {fmt(copy.scheduledNotice, { date: formatDate(status.scheduledAt, language), plan: planName(status.scheduledPlan) })}
          </Text>
        </View>
      ) : null}

      {isPastDue ? <Text style={styles.warnText}>{copy.pastDueNotice}</Text> : null}

      {isCanceling ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={handleReactivate} disabled={busy} activeOpacity={0.85}>
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <RotateCcw size={15} color="#FFFFFF" />}
          <Text style={styles.btnText}>{copy.reactivate}</Text>
        </TouchableOpacity>
      ) : null}


      {isActivePaid ? (
        <TouchableOpacity style={styles.btn} onPress={openManageModal} disabled={busy} activeOpacity={0.85}>
          <Repeat size={15} color="#FFFFFF" />
          <Text style={styles.btnText}>{funnel.managePlanBtn}</Text>
        </TouchableOpacity>
      ) : null}

      {isPastDue ? (
        <TouchableOpacity style={styles.btn} onPress={handleChangeCard} disabled={busy} activeOpacity={0.85}>
          <CreditCard size={15} color="#FFFFFF" />
          <Text style={styles.btnText}>{copy.changeCard}</Text>
        </TouchableOpacity>
      ) : null}

      {!isComp && !isActivePaid ? (
        <TouchableOpacity style={styles.btn} onPress={isCanceling ? openManageModal : onManage} activeOpacity={0.85}>
          <CreditCard size={15} color="#FFFFFF" />
          <Text style={styles.btnText}>{manageLabel}</Text>
          <ExternalLink size={13} color="#71717A" />
        </TouchableOpacity>
      ) : null}

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={closeModal}>
        <Pressable style={styles.backdrop} onPress={closeModal}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {/* ── ETAPA 0: GERENCIAR PLANO (Trocar plano + Cartão + Cancelamento discreto) ── */}
              {step === 'manage' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>{funnel.managePlanTitle}</Text>
                    <TouchableOpacity onPress={closeModal} hitSlop={10}>
                      <X size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  {!isCanceling ? <Text style={styles.sectionLabel}>{funnel.switchPlanSection}</Text> : null}
                  {status && !isCanceling
                    ? PLAN_ORDER.map((p) => {
                        const active = picked === p;
                        return (
                          <TouchableOpacity
                            key={p}
                            style={[styles.option, active && styles.optionActive]}
                            onPress={() => setPicked(p)}
                            activeOpacity={0.9}
                          >
                            <View style={[styles.radio, active && styles.radioActive]}>
                              {active ? <Check size={12} color="#FFFFFF" /> : null}
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={styles.optionName}>{copy.planNames[p]}</Text>
                                {status.plan === p ? <Text style={styles.currentTag}>{copy.currentTag}</Text> : null}
                              </View>
                              <Text style={styles.optionCadence}>{copy.planCadence[p]}</Text>
                            </View>
                            <Text style={styles.optionPrice}>{formatMoney(status.amounts[p], status.currency, language)}</Text>
                          </TouchableOpacity>
                        );
                      })
                    : null}

                  {isCanceling ? (
                    <Text style={styles.sheetNote}>
                      {fmt(funnel.canceledDoneBody, { date: formatDate(status?.cancelAt || status?.currentPeriodEnd, language) })}
                    </Text>
                  ) : (
                  <>
                  <Text style={styles.sheetNote}>
                    {fmt(copy.changePlanNote, { date: formatDate(status?.currentPeriodEnd, language) })}
                  </Text>

                  <TouchableOpacity
                    style={[styles.primaryBtn, (!picked || picked === effectivePlan || busy) && { opacity: 0.45 }]}
                    onPress={handleConfirmPlan}
                    disabled={!picked || picked === effectivePlan || busy}
                    activeOpacity={0.85}
                  >
                    {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                    <Text style={styles.btnText}>
                      {picked && picked === status?.plan && status?.scheduledPlan ? copy.keepCurrentPlan : copy.confirmChange}
                    </Text>
                  </TouchableOpacity>
                  </>
                  )}

                  <TouchableOpacity
                    style={styles.btn}
                    onPress={() => {
                      setModalOpen(false);
                      onManage();
                    }}
                    disabled={busy}
                    activeOpacity={0.85}
                  >
                    <CreditCard size={15} color="#FFFFFF" />
                    <Text style={styles.btnText}>{funnel.billingPortalBtn}</Text>
                    <ExternalLink size={13} color="#71717A" />
                  </TouchableOpacity>

                  {/* Rodapé discreto: cancelar (assinatura ativa) ou pedir reembolso (já cancelou, dentro da garantia) */}
                  {!isCanceling ? (
                    <TouchableOpacity
                      style={styles.cancelSmallBtn}
                      onPress={() => setStep('reason')}
                      disabled={busy}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.cancelSmallText}>{funnel.cancelSmallLink}</Text>
                    </TouchableOpacity>
                  ) : status?.refundEligible ? (
                    <TouchableOpacity onPress={() => setStep('refund_confirm')} disabled={busy} activeOpacity={0.7} style={styles.refundLinkWrap}>
                      <Text style={styles.refundLink}>{fmt(funnel.refundSmallLink, { date: refundDeadlineText })}</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : null}

              {/* ── ETAPA 1: POR QUE VOCÊ QUER CANCELAR? ── */}
              {step === 'reason' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <TouchableOpacity onPress={() => setStep('manage')} style={styles.backRow} hitSlop={10}>
                      <ChevronLeft size={18} color={Colors.textSecondary} />
                      <Text style={styles.backText}>{funnel.back}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={closeModal} hitSlop={10}>
                      <X size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.sheetTitle}>{funnel.step1Title}</Text>
                  <Text style={styles.sheetNote}>{funnel.step1Subtitle}</Text>

                  {REASON_ORDER.map((r) => {
                    const active = selectedReason === r;
                    return (
                      <TouchableOpacity
                        key={r}
                        style={[styles.reasonOption, active && styles.optionActive]}
                        onPress={() => setSelectedReason(r)}
                        activeOpacity={0.9}
                      >
                        <View style={[styles.radio, active && styles.radioActive]}>
                          {active ? <Check size={12} color="#FFFFFF" /> : null}
                        </View>
                        <Text style={styles.reasonText}>{funnel.reasons[r]}</Text>
                      </TouchableOpacity>
                    );
                  })}

                  <TextInput
                    value={cancelNote}
                    onChangeText={setCancelNote}
                    placeholder={funnel.notePlaceholder}
                    placeholderTextColor="#71717A"
                    style={styles.noteInput}
                    multiline
                    maxLength={280}
                  />

                  {/* Botão de cancelar só aparece depois que o usuário informa o motivo */}
                  {selectedReason ? (
                    <TouchableOpacity
                      style={styles.secondaryDangerBtn}
                      onPress={() => setStep(status?.retentionDiscountUsed ? 'last_chance' : 'offer')}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.secondaryDangerText}>{funnel.continueToCancel}</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : null}

              {/* ── ETAPA 2: PROPOSTA DE RETENÇÃO (10% DE DESCONTO) ── */}
              {step === 'offer' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <TouchableOpacity onPress={() => setStep('reason')} style={styles.backRow} hitSlop={10}>
                      <ChevronLeft size={18} color={Colors.textSecondary} />
                      <Text style={styles.backText}>{funnel.back}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={closeModal} hitSlop={10}>
                      <X size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.offerBox}>
                    <View style={styles.offerBadge}>
                      <Tag size={12} color="#10B981" />
                      <Text style={styles.offerBadgeText}>{funnel.offerBadge}</Text>
                    </View>
                    <Text style={styles.offerTitle}>{funnel.offerTitle}</Text>
                    <Text style={styles.offerBody}>{funnel.offerBody}</Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.acceptOfferBtn, busy && { opacity: 0.6 }]}
                    onPress={handleAcceptDiscount}
                    disabled={busy}
                    activeOpacity={0.85}
                  >
                    {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                    <Text style={styles.btnText}>{funnel.offerAccept}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.cancelSmallBtn}
                    onPress={() => setStep('last_chance')}
                    disabled={busy}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelSmallText}>{funnel.offerDecline}</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              {/* ── ETAPA 3: ÚLTIMA CHANCE (AVISO DE PERDA DE DADOS) ── */}
              {step === 'last_chance' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <TouchableOpacity
                      onPress={() => setStep(status?.retentionDiscountUsed ? 'reason' : 'offer')}
                      style={styles.backRow}
                      hitSlop={10}
                    >
                      <ChevronLeft size={18} color={Colors.textSecondary} />
                      <Text style={styles.backText}>{funnel.back}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={closeModal} hitSlop={10}>
                      <X size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.dangerBox}>
                    <View style={styles.dangerIconWrap}>
                      <AlertTriangle size={22} color="#EF4444" />
                    </View>
                    <Text style={styles.offerTitle}>{funnel.lastChanceTitle}</Text>
                    <Text style={styles.offerBody}>{funnel.lastChanceBody}</Text>
                  </View>

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={closeModal}
                    disabled={busy}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnText}>{funnel.keepSubscription}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.secondaryDangerBtn, busy && { opacity: 0.6 }]}
                    onPress={handleConfirmCancel}
                    disabled={busy}
                    activeOpacity={0.85}
                  >
                    {busy ? <ActivityIndicator size="small" color="#FCA5A5" /> : null}
                    <Text style={styles.secondaryDangerText}>{funnel.confirmCancel}</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              {/* ── CANCELADO: confirmação + (se na garantia) opção pequena de reembolso ── */}
              {step === 'canceled' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>{funnel.canceledDoneTitle}</Text>
                    <TouchableOpacity onPress={closeModal} hitSlop={10}>
                      <X size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.sheetNote}>
                    {fmt(funnel.canceledDoneBody, { date: formatDate(status?.cancelAt || status?.currentPeriodEnd, language) })}
                  </Text>
                  <TouchableOpacity style={styles.primaryBtn} onPress={closeModal} activeOpacity={0.85}>
                    <Text style={styles.btnText}>{funnel.okBtn}</Text>
                  </TouchableOpacity>
                  {status?.refundEligible ? (
                    <TouchableOpacity onPress={() => setStep('refund_confirm')} activeOpacity={0.7} style={styles.refundLinkWrap}>
                      <Text style={styles.refundLink}>{fmt(funnel.refundSmallLink, { date: refundDeadlineText })}</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : null}

              {/* ── CONFIRMAR REEMBOLSO (garantia) ── */}
              {step === 'refund_confirm' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>{funnel.refundConfirmTitle}</Text>
                    <TouchableOpacity onPress={closeModal} hitSlop={10}>
                      <X size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.sheetNote}>{fmt(funnel.refundConfirmBody, { amount: refundAmountText })}</Text>
                  <TouchableOpacity
                    style={[styles.secondaryDangerBtn, busy && { opacity: 0.6 }]}
                    onPress={handleRequestRefund}
                    disabled={busy}
                    activeOpacity={0.85}
                  >
                    {busy ? <ActivityIndicator size="small" color="#FCA5A5" /> : null}
                    <Text style={styles.secondaryDangerText}>{funnel.refundConfirmBtn}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={closeModal} disabled={busy} activeOpacity={0.7} style={styles.refundLinkWrap}>
                    <Text style={styles.refundLink}>{funnel.back}</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              {/* ── REEMBOLSO FEITO ── */}
              {step === 'refunded' ? (
                <>
                  <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>{funnel.refundDoneTitle}</Text>
                  </View>
                  <Text style={styles.sheetNote}>{refundedText}</Text>
                  <TouchableOpacity style={styles.primaryBtn} onPress={finishRefund} activeOpacity={0.85}>
                    <Text style={styles.btnText}>{funnel.okBtn}</Text>
                  </TouchableOpacity>
                </>
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 18,
    gap: 14,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  eyebrow: { fontFamily: Fonts.mono, fontSize: 10, fontWeight: '600', color: '#71717A', letterSpacing: 1.2 },
  title: { fontFamily: Fonts.display, fontSize: 16, fontWeight: '700', color: '#FFFFFF', marginTop: 2, letterSpacing: -0.2 },
  subtitle: { fontSize: 12, color: '#A1A1AA', marginTop: 4, lineHeight: 17 },
  pill: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  pillWarn: { borderColor: 'rgba(245, 158, 11, 0.5)', backgroundColor: 'rgba(245, 158, 11, 0.12)' },
  pillText: { fontFamily: Fonts.mono, fontSize: 10, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.5 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoText: { flex: 1, color: '#A1A1AA', fontSize: 12 },
  warnText: { color: Colors.accentYellow, fontSize: 12, lineHeight: 17 },
  btn: {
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
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    height: 46,
    borderRadius: 11,
  },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.8)', justifyContent: 'center', padding: 20 },
  sheet: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 18,
    maxWidth: 460,
    maxHeight: '88%',
    width: '100%',
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  sheetTitle: { fontFamily: Fonts.display, fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  sectionLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: '#71717A',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111114',
    borderRadius: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  optionActive: { borderColor: Colors.primary, backgroundColor: 'rgba(230, 30, 42, 0.08)' },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#71717A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  optionName: { fontFamily: Fonts.display, color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  currentTag: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: '#A1A1AA',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  optionCadence: { color: '#71717A', fontSize: 12, marginTop: 2 },
  optionPrice: { fontFamily: Fonts.display, color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  sheetNote: { color: '#A1A1AA', fontSize: 12, lineHeight: 17, marginVertical: 2 },
  cancelSmallBtn: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 2,
  },
  cancelSmallText: {
    color: '#71717A',
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { color: '#A1A1AA', fontSize: 13, fontWeight: '500' },
  reasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111114',
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  reasonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '500', flex: 1 },
  noteInput: {
    backgroundColor: '#111114',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    color: '#FFFFFF',
    fontSize: 13,
    padding: 12,
    minHeight: 68,
    textAlignVertical: 'top',
  },
  secondaryDangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    height: 44,
    borderRadius: 11,
    marginTop: 4,
  },
  secondaryDangerText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
  refundLinkWrap: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 8 },
  refundLink: { color: '#A1A1AA', fontSize: 12.5, textDecorationLine: 'underline', textAlign: 'center' },
  offerBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  offerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  offerBadgeText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#10B981',
    letterSpacing: 0.6,
  },
  offerTitle: { fontFamily: Fonts.display, fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  offerBody: { color: '#D4D4D8', fontSize: 13, lineHeight: 19 },
  acceptOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    height: 46,
    borderRadius: 11,
    marginTop: 4,
  },
  dangerBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.32)',
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  dangerIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
