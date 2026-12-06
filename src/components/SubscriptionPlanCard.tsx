import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Pressable, ActivityIndicator, Linking, Platform } from 'react-native';
import { CreditCard, ExternalLink, Repeat, RotateCcw, Check, X, CalendarClock } from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { SubscriptionService, SubscriptionStatus, SubscriptionPlanId } from '../services/supabase';
import { getSubscriptionCopy, formatMoney, formatDate } from '../locales/subscriptionTranslations';
import { fmt } from '../services/i18n';
import { showAlert } from '../utils/showAlert';

const PLAN_ORDER: SubscriptionPlanId[] = ['1_month', '3_months', '6_months'];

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

/** Cartão "Assinatura" do Perfil: plano atual, próxima cobrança, troca de plano e reativação. */
export const SubscriptionPlanCard: React.FC<Props> = ({ eyebrow, fallbackSubtitle, manageLabel, onManage }) => {
  const { language } = useApp();
  const copy = getSubscriptionCopy(language);
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picked, setPicked] = useState<SubscriptionPlanId | null>(null);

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
  const canChangePlan = status?.access === 'active' && !isComp && Boolean(status?.plan);
  const effectivePlan = (status?.scheduledPlan || status?.plan) as SubscriptionPlanId | null;

  let subtitle = fallbackSubtitle;
  if (status && isComp) subtitle = copy.compPlan;
  else if (status && status.plan) {
    const when = formatDate(isCanceling ? status.cancelAt : status.currentPeriodEnd, language);
    subtitle = fmt(copy.currentPlan, { plan: planName(status.plan) });
    if (when) subtitle += ` · ${isCanceling ? fmt(copy.canceledNotice, { date: when }) : fmt(copy.nextCharge, { date: when })}`;
  }

  const pill = isPastDue ? copy.statusPastDue : isCanceling ? copy.statusCanceling : copy.statusActive;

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
    setPickerOpen(false);
    if (r && !r.error) {
      setStatus(r);
      if (r.scheduledPlan) {
        showAlert(copy.planChangedTitle, fmt(copy.scheduledNotice, { date: formatDate(r.scheduledAt, language), plan: planName(r.scheduledPlan) }));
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

      {canChangePlan ? (
        <TouchableOpacity
          style={styles.btn}
          onPress={() => {
            setPicked(effectivePlan);
            setPickerOpen(true);
          }}
          disabled={busy}
          activeOpacity={0.85}
        >
          <Repeat size={15} color="#FFFFFF" />
          <Text style={styles.btnText}>{copy.changePlan}</Text>
        </TouchableOpacity>
      ) : null}

      {isPastDue ? (
        <TouchableOpacity style={styles.btn} onPress={handleChangeCard} disabled={busy} activeOpacity={0.85}>
          <CreditCard size={15} color="#FFFFFF" />
          <Text style={styles.btnText}>{copy.changeCard}</Text>
        </TouchableOpacity>
      ) : null}

      {!isComp ? (
        <TouchableOpacity style={styles.btn} onPress={onManage} activeOpacity={0.85}>
          <CreditCard size={15} color="#FFFFFF" />
          <Text style={styles.btnText}>{manageLabel}</Text>
          <ExternalLink size={13} color="#71717A" />
        </TouchableOpacity>
      ) : null}

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{copy.changePlan}</Text>
              <TouchableOpacity onPress={() => setPickerOpen(false)} hitSlop={10}>
                <X size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
            {status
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
            <Text style={styles.sheetNote}>
              {fmt(copy.changePlanNote, { date: formatDate(status?.currentPeriodEnd, language) })}
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, (!picked || picked === effectivePlan || busy) && { opacity: 0.5 }]}
              onPress={handleConfirmPlan}
              disabled={!picked || picked === effectivePlan || busy}
              activeOpacity={0.85}
            >
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
              <Text style={styles.btnText}>
                {picked && picked === status?.plan && status?.scheduledPlan ? copy.keepCurrentPlan : copy.confirmChange}
              </Text>
            </TouchableOpacity>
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
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.78)', justifyContent: 'center', padding: 20 },
  sheet: {
    backgroundColor: '#18181B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 18,
    gap: 10,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sheetTitle: { fontFamily: Fonts.display, fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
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
  sheetNote: { color: '#A1A1AA', fontSize: 12, lineHeight: 17, marginVertical: 4 },
});
