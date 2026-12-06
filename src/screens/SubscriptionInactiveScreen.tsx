import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { CreditCard, Lock, LogOut, RotateCcw, ShieldCheck, Check, Mail } from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { AuthService, SubscriptionService, SubscriptionStatus, SubscriptionPlanId } from '../services/supabase';
import { getSubscriptionCopy, formatMoney } from '../locales/subscriptionTranslations';
import { LegalDocumentModal } from '../components/LegalDocumentModal';
import { StripeEmbeddedCheckoutModal } from '../components/StripeEmbeddedCheckoutModal';
import { PaywallScreen } from './PaywallScreen';
import { DeleteAccountButton } from '../components/DeleteAccountModal';
import { showAlert } from '../utils/showAlert';
import { fmt } from '../services/i18n';

const PLAN_ORDER: SubscriptionPlanId[] = ['1_month', '3_months', '6_months'];

function openUrl(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
  else Linking.openURL(url);
}

/**
 * Tela única para quem está logado mas sem assinatura ativa.
 *  - Nunca assinou → mostra o Paywall normal.
 *  - Assinatura terminou → bloqueia o app e oferece "assinar de novo" com o cartão salvo,
 *    escolha de plano e troca de cartão. Os dados do atleta continuam guardados.
 */
export const SubscriptionInactiveScreen: React.FC = () => {
  const { language, logout, reloadUserData, navigate } = useApp();
  const copy = getSubscriptionCopy(language);
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [plan, setPlan] = useState<SubscriptionPlanId>('6_months');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [linkSent, setLinkSent] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const s = await SubscriptionService.getStatus();
    if (!s || s.error) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setStatus(s);
    if (s.plan && s.plan !== 'comp') setPlan(s.plan);
    setLoading(false);
    // Acesso voltou (pagou em outra aba, reativou no portal…) → libera o app
    if (s.access === 'active' || s.access === 'canceling' || s.access === 'comp') {
      await reloadUserData();
      navigate('Dashboard');
    }
  }, [reloadUserData, navigate]);

  useEffect(() => {
    AuthService.getCurrentEmail().then((e) => setAccountEmail(e || ''));
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color={Colors.primary} />
      </View>
    );
  }

  if (failed || !status) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.body}>{copy.genericError}</Text>
          <TouchableOpacity style={styles.secondaryBtn} onPress={load} activeOpacity={0.85}>
            <RotateCcw size={15} color="#FFFFFF" />
            <Text style={styles.secondaryBtnText}>OK</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => logout()}>
            <LogOut size={14} color={Colors.textMuted} />
            <Text style={styles.linkText}>{copy.logout}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Pagou antes de criar a conta, mas esta sessão não provou o e-mail: manda link de acesso
  if (status.access === 'none' && status.emailProofRequired) {
    const sendLink = async () => {
      setBusy(true);
      const r = await AuthService.sendEmailAccessLink(accountEmail);
      setBusy(false);
      if (r.success) setLinkSent(true);
      else setNotice(copy.genericError);
    };
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.headerBox}>
            <View style={styles.badge}>
              <Mail size={12} color="#FFFFFF" />
              <Text style={styles.badgeText}>VERTICAM PRO</Text>
            </View>
            <Text style={styles.title}>{copy.emailProofTitle}</Text>
            <Text style={styles.body}>{fmt(copy.emailProofBody, { email: accountEmail })}</Text>
          </View>
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          {linkSent ? (
            <Text style={[styles.body, { color: Colors.textPrimary }]}>{fmt(copy.emailProofSent, { email: accountEmail })}</Text>
          ) : (
            <TouchableOpacity
              style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
              onPress={sendLink}
              disabled={busy || !accountEmail}
              activeOpacity={0.9}
            >
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>{copy.emailProofCta}</Text>}
            </TouchableOpacity>
          )}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.linkRow} onPress={() => logout()}>
              <LogOut size={14} color={Colors.textMuted} />
              <Text style={styles.linkText}>{copy.logout}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Nunca assinou: funil normal de compra
  if (status.access === 'none') return <PaywallScreen />;

  const price = (p: SubscriptionPlanId) => formatMoney(status.amounts[p], status.currency, language);

  const handleResubscribe = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const r = await SubscriptionService.resubscribe(plan);
    setBusy(false);
    if (!r || r.error) {
      setNotice(copy.genericError);
      return;
    }
    if (r.needsCheckout) {
      if (r.reason && r.reason !== 'no_card' && r.reason !== 'no_customer') setNotice(copy.bankConfirm);
      setCheckoutVisible(true);
      return;
    }
    if (r.access === 'active' || r.access === 'canceling') {
      showAlert(copy.welcomeBackTitle, copy.welcomeBackBody);
      await reloadUserData();
      navigate('Dashboard');
    }
  };

  const handleChangeCard = async () => {
    setBusy(true);
    const url = await SubscriptionService.getUpdateCardUrl();
    setBusy(false);
    if (url) openUrl(url);
    else setNotice(copy.genericError);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBox}>
          <View style={styles.badge}>
            <Lock size={12} color="#FFFFFF" />
            <Text style={styles.badgeText}>{copy.inactiveBadge}</Text>
          </View>
          <Text style={styles.title}>{copy.inactiveTitle}</Text>
          <Text style={styles.body}>{copy.inactiveBody}</Text>
        </View>

        <Text style={styles.sectionLabel}>{copy.choosePlan}</Text>
        <View style={styles.plans}>
          {PLAN_ORDER.map((p) => {
            const active = plan === p;
            return (
              <TouchableOpacity
                key={p}
                style={[styles.planCard, active && styles.planCardActive]}
                onPress={() => setPlan(p)}
                activeOpacity={0.9}
              >
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active ? <Check size={12} color="#FFFFFF" /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planName}>{copy.planNames[p]}</Text>
                  <Text style={styles.planCadence}>{copy.planCadence[p]}</Text>
                </View>
                <Text style={styles.planPrice}>{price(p)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {status.card ? (
          <View style={styles.cardRow}>
            <CreditCard size={16} color={Colors.textSecondary} />
            <Text style={styles.cardText}>
              {fmt(copy.savedCard, { brand: status.card.brand.toUpperCase(), last4: status.card.last4 })}
            </Text>
            <TouchableOpacity onPress={handleChangeCard} disabled={busy}>
              <Text style={styles.cardLink}>{copy.changeCard}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
          onPress={handleResubscribe}
          disabled={busy}
          activeOpacity={0.9}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {copy.resubscribeCta} · {price(plan)}
            </Text>
          )}
        </TouchableOpacity>
        <Text style={styles.note}>{status.card ? copy.oneClickNote : copy.noCardNote}</Text>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.linkRow} onPress={() => setLegalOpen(true)}>
            <ShieldCheck size={14} color={Colors.textMuted} />
            <Text style={styles.linkText}>{copy.privacy}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => logout()}>
            <LogOut size={14} color={Colors.textMuted} />
            <Text style={styles.linkText}>{copy.logout}</Text>
          </TouchableOpacity>
        </View>
        <View style={{ alignItems: 'center', marginTop: 6 }}>
          <DeleteAccountButton variant="link" />
        </View>
      </ScrollView>

      <LegalDocumentModal visible={legalOpen} initialTab="privacy" onClose={() => setLegalOpen(false)} />
      <StripeEmbeddedCheckoutModal
        visible={checkoutVisible}
        onClose={() => {
          setCheckoutVisible(false);
          load();
        }}
        planId={plan}
        planName={`VertiCam Pro · ${copy.planNames[plan]}`}
        planPrice={price(plan)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  content: { padding: 20, paddingBottom: 36, maxWidth: 520, width: '100%', alignSelf: 'center' },
  headerBox: { alignItems: 'center', marginTop: 24, marginBottom: 24 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceHighlight,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginBottom: 14,
  },
  badgeText: { fontFamily: Fonts.mono, color: '#FFFFFF', fontWeight: '700', fontSize: 11, letterSpacing: 0.5 },
  title: {
    fontFamily: Fonts.display,
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    lineHeight: 30,
    marginBottom: 8,
  },
  body: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20, paddingHorizontal: 6 },
  sectionLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textMuted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  plans: { gap: 10, marginBottom: 16 },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    padding: 16,
    borderWidth: 2,
    borderColor: Colors.cardBorder,
  },
  planCardActive: { borderColor: Colors.primary, backgroundColor: 'rgba(230, 30, 42, 0.08)' },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  planName: { fontFamily: Fonts.display, color: Colors.textPrimary, fontSize: 15, fontWeight: '700' },
  planCadence: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  planPrice: { fontFamily: Fonts.display, color: Colors.textPrimary, fontSize: 16, fontWeight: '700' },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surfaceDark,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  cardText: { flex: 1, color: Colors.textSecondary, fontSize: 13 },
  cardLink: { color: Colors.primary, fontSize: 13, fontWeight: '600' },
  notice: { color: Colors.accentYellow, fontSize: 13, textAlign: 'center', marginBottom: 12, lineHeight: 18 },
  primaryBtn: {
    backgroundColor: Colors.primary,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  note: { color: Colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 10, lineHeight: 16 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#111114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 11,
  },
  secondaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 26, marginTop: 30, flexWrap: 'wrap' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  linkText: { color: Colors.textMuted, fontSize: 13 },
});
