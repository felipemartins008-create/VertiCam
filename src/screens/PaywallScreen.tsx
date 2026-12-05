import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import {
  CheckCircle2,
  ShieldCheck,
  Zap,
  TrendingUp,
  Video,
  Lock,
  Sparkles,
  CreditCard,
  Check,
} from 'lucide-react-native';
import { Colors, Fonts } from '../theme/colors';
import { Header } from '../components/Header';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useApp } from '../context/AppContext';
import { fmt, getAuthPaywallCopy } from '../services/i18n';
import { getPricingForRegion } from '../config/pricing';
import { getLegalCopy, LegalDocTab } from '../locales/legalTranslations';
import { LegalDocumentModal } from '../components/LegalDocumentModal';
import { StripeEmbeddedCheckoutModal } from '../components/StripeEmbeddedCheckoutModal';

export const PaywallScreen: React.FC = () => {
  const { navigate, language, countryCode, userProfile } = useApp();
  const copy = getAuthPaywallCopy(language).paywall;
  const legalCopy = getLegalCopy(language);
  const pricing = getPricingForRegion(language, countryCode);
  const [selectedPlan, setSelectedPlan] = useState<'6m' | '1m'>('6m');
  const [isCheckoutVisible, setIsCheckoutVisible] = useState<boolean>(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);

  const benefitIcons = [
    <Lock key="lock" size={20} color={Colors.primary} />,
    <TrendingUp key="trend" size={20} color={Colors.accentGreen} />,
    <ShieldCheck key="shield" size={20} color={Colors.secondary} />,
    <Video key="video" size={20} color={Colors.accentBlue} />,
  ];

  const benefits = copy.benefits.map((b, idx) => ({
    icon: benefitIcons[idx] || benefitIcons[0],
    title: b.title,
    desc: b.desc,
  }));

  // Abre o checkout real do Stripe. A liberação do PRO só acontece depois que o
  // servidor confirma o pagamento (/api/sync-subscription ao voltar do checkout).
  const handleSubscribe = () => {
    setIsCheckoutVisible(true);
  };
  const checkoutPlanId = selectedPlan === '6m' ? '6_months' : '1_month';

  return (
    <SafeAreaView style={styles.container}>
      <Header
        showBack
        onBack={() => navigate('Quiz')}
        title="VertiCam PRO"
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBox}>
          <View style={styles.proBadge}>
            <Sparkles size={14} color="#FFFFFF" />
            <Text style={styles.proBadgeText}>{copy.badge}</Text>
          </View>
          <Text style={styles.mainTitle}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
        </View>

        <View style={styles.benefitsList}>
          {benefits.map((b, idx) => (
            <View key={idx} style={styles.benefitCard}>
              <View style={styles.iconCircle}>{b.icon}</View>
              <View style={styles.benefitTextWrap}>
                <Text style={styles.benefitTitle}>{b.title}</Text>
                <Text style={styles.benefitDesc}>{b.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.plansContainer}>
          {/* 6-Month Plan (Best Value) */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.planCard, selectedPlan === '6m' && styles.planCardActive]}
            onPress={() => setSelectedPlan('6m')}
          >
            <View style={styles.discountBadge}>
              <Text style={styles.discountBadgeText}>{copy.saveBadge}</Text>
            </View>

            <View style={styles.planHeader}>
              <View>
                <Text style={styles.planName}>{copy.plan6mName}</Text>
                <Text style={styles.planPerMonth}>
                  {fmt(copy.plan6mPerMonth, { price: pricing.plans['6_months'].perMonthDisplay })}
                </Text>
              </View>
              <View style={styles.checkCircle}>
                {selectedPlan === '6m' && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
              </View>
            </View>

            <View style={styles.planPriceRow}>
              <Text style={styles.planPrice}>{pricing.plans['6_months'].totalDisplay}</Text>
              <Text style={styles.planPeriod}>{copy.plan6mPeriod}</Text>
            </View>
          </TouchableOpacity>

          {/* Monthly Plan */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.planCard, selectedPlan === '1m' && styles.planCardActive]}
            onPress={() => setSelectedPlan('1m')}
          >
            <View style={styles.planHeader}>
              <View>
                <Text style={styles.planName}>{copy.plan1mName}</Text>
                <Text style={styles.planPerMonth}>{copy.plan1mSub}</Text>
              </View>
              <View style={styles.checkCircle}>
                {selectedPlan === '1m' && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
              </View>
            </View>

            <View style={styles.planPriceRow}>
              <Text style={styles.planPrice}>{pricing.plans['1_month'].totalDisplay}</Text>
              <Text style={styles.planPeriod}>{copy.plan1mPeriod}</Text>
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.paymentsSection}>
          <Text style={styles.paymentsLabel}>{copy.paymentMethodsLabel}</Text>
          <View style={styles.methodsRow}>
            <View style={styles.methodBadge}>
              <Text style={styles.satispayText}>{copy.localPaymentMethod}</Text>
            </View>
            <View style={styles.methodBadge}>
              <Text style={styles.methodText}> Pay</Text>
            </View>
            <View style={styles.methodBadge}>
              <Text style={styles.methodText}>G Pay</Text>
            </View>
            <View style={styles.methodBadge}>
              <CreditCard size={14} color={Colors.textPrimary} />
              <Text style={styles.methodText}>{copy.cardLabel}</Text>
            </View>
          </View>
        </View>

        <View style={styles.guaranteeBox}>
          <ShieldCheck size={16} color={Colors.accentGreen} />
          <Text style={styles.guaranteeText}>{copy.guarantee}</Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={copy.cta}
          variant="primary"
          size="large"
          onPress={handleSubscribe}
          icon={<Zap size={20} color="#FFFFFF" fill="#FFFFFF" />}
        />
        <Text style={styles.termsText}>{copy.terms}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 8 }}>
          <Text
            style={{ fontSize: 11, color: '#A1A1AA', textDecorationLine: 'underline' }}
            onPress={() => setLegalModalTab('privacy')}
          >
            {legalCopy.footerLinks.privacy}
          </Text>
          <Text style={{ fontSize: 11, color: '#52525B' }}>•</Text>
          <Text
            style={{ fontSize: 11, color: '#A1A1AA', textDecorationLine: 'underline' }}
            onPress={() => setLegalModalTab('terms')}
          >
            {legalCopy.footerLinks.terms}
          </Text>
          <Text style={{ fontSize: 11, color: '#52525B' }}>•</Text>
          <Text
            style={{ fontSize: 11, color: '#A1A1AA', textDecorationLine: 'underline' }}
            onPress={() => setLegalModalTab('refund')}
          >
            {legalCopy.footerLinks.refund}
          </Text>
        </View>
      </View>

      <LegalDocumentModal
        visible={legalModalTab !== null}
        initialTab={legalModalTab || 'privacy'}
        onClose={() => setLegalModalTab(null)}
      />
      <StripeEmbeddedCheckoutModal
        visible={isCheckoutVisible}
        onClose={() => setIsCheckoutVisible(false)}
        planId={checkoutPlanId}
        planName={checkoutPlanId === '6_months' ? copy.plan6mName : copy.plan1mName}
        planPrice={pricing.plans[checkoutPlanId].totalDisplay}
        userEmail={userProfile?.email || undefined}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 30,
  },
  headerBox: {
    alignItems: 'center',
    marginBottom: 20,
  },
  proBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginBottom: 12,
  },
  proBadgeText: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  mainTitle: {
    fontFamily: Fonts.display,
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    lineHeight: 30,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 10,
  },
  benefitsList: {
    gap: 12,
    marginBottom: 24,
  },
  benefitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.cardBackground,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#111114',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitTextWrap: {
    flex: 1,
  },
  benefitTitle: {
    fontFamily: Fonts.display,
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  benefitDesc: {
    color: Colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  plansContainer: {
    gap: 14,
    marginBottom: 20,
  },
  planCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: 18,
    borderWidth: 2,
    borderColor: Colors.cardBorder,
    position: 'relative',
  },
  planCardActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(230, 30, 42, 0.08)',
  },
  discountBadge: {
    position: 'absolute',
    top: -10,
    right: 18,
    backgroundColor: Colors.primary,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  discountBadgeText: {
    fontFamily: Fonts.mono,
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 10,
    letterSpacing: 0.5,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  planName: {
    fontFamily: Fonts.display,
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  planPerMonth: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  planPrice: {
    fontFamily: Fonts.display,
    fontSize: 26,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  planPeriod: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  paymentsSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  paymentsLabel: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  methodsRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  methodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.cardBackground,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  satispayText: {
    color: '#E61E2A',
    fontWeight: '900',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  methodText: {
    color: Colors.textPrimary,
    fontWeight: '700',
    fontSize: 12,
  },
  guaranteeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  guaranteeText: {
    color: Colors.accentGreen,
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    padding: 16,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
    alignItems: 'center',
  },
  termsText: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 8,
    textAlign: 'center',
  },
});
