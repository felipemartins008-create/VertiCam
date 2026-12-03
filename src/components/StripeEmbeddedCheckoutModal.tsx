import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Linking,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import {
  ShieldCheck,
  Lock,
  X,
  ExternalLink,
  AlertCircle,
  Check,
  RotateCcw,
  Sparkles,
  CreditCard,
  ChevronRight,
} from 'lucide-react-native';
import { Colors, Fonts, TypeScale, Radii, Buttons } from '../theme/colors';
import { VertiCamLogo } from './VertiCamLogo';
import { createEmbeddedCheckoutSession, getStripeCheckoutUrl, STRIPE_PUBLISHABLE_KEY } from '../config/stripe';
import { getPricingForRegion } from '../config/pricing';
import { useApp } from '../context/AppContext';
import { fmt, getQuizCopy } from '../services/i18n';

interface StripeEmbeddedCheckoutModalProps {
  visible: boolean;
  onClose: () => void;
  planId: '1_month' | '3_months' | '6_months';
  planName: string;
  planPrice: string;
  userEmail?: string;
}

export const StripeEmbeddedCheckoutModal: React.FC<StripeEmbeddedCheckoutModalProps> = ({
  visible,
  onClose,
  planId,
  planName,
  planPrice,
  userEmail,
}) => {
  const { language, countryCode } = useApp();
  const c = getQuizCopy(language).checkout;
  const regionalPricing = getPricingForRegion(language, countryCode);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'paypal'>('card');
  const [paypalLoading, setPaypalLoading] = useState<boolean>(false);
  const checkoutInstanceRef = useRef<any>(null);

  // Helper per caricare Stripe.js v3 su Web
  const loadStripeScript = (): Promise<any> => {
    if (typeof window === 'undefined') return Promise.reject(new Error('Non in ambiente Web'));
    if ((window as any).Stripe) {
      return Promise.resolve((window as any).Stripe);
    }
    return new Promise((resolve, reject) => {
      const existing = document.getElementById('stripe-js-script');
      if (existing) {
        existing.addEventListener('load', () => resolve((window as any).Stripe));
        existing.addEventListener('error', reject);
        return;
      }
      const script = document.createElement('script');
      script.id = 'stripe-js-script';
      script.src = 'https://js.stripe.com/v3/';
      script.async = true;
      script.onload = () => resolve((window as any).Stripe);
      script.onerror = () => reject(new Error('Impossibile caricare Stripe.js'));
      document.head.appendChild(script);
    });
  };

  useEffect(() => {
    let isMounted = true;

    if (!visible) {
      if (checkoutInstanceRef.current) {
        try {
          checkoutInstanceRef.current.destroy();
        } catch (e) {
          // ignore
        }
        checkoutInstanceRef.current = null;
      }
      return;
    }

    if (Platform.OS !== 'web') {
      setLoading(false);
      return;
    }

    const initCheckout = async () => {
      try {
        setLoading(true);
        setErrorMessage(null);

        // 1. Chiamiamo l'endpoint serverless per generare la sessione (moeda PPP + locale ativo)
        const session = await createEmbeddedCheckoutSession(planId, userEmail, 'embedded_page', language);
        if (!session || !session.clientSecret) {
          throw new Error('Impossibile avviare la sessione di pagamento.');
        }

        let pubKey = session.publishableKey || STRIPE_PUBLISHABLE_KEY;
        if (!pubKey || pubKey.startsWith('sk_')) {
          setErrorMessage('Per completare il pagamento, procedi sulla pagina sicura Stripe.');
          setLoading(false);
          return;
        }

        // 2. Carichiamo Stripe.js
        const StripeFactory = await loadStripeScript();
        const stripe = StripeFactory(pubKey);

        // 3. Inizializziamo l'embedded checkout
        const embeddedCheckout = await stripe.initEmbeddedCheckout({
          clientSecret: session.clientSecret,
        });

        if (!isMounted) {
          embeddedCheckout.destroy();
          return;
        }

        checkoutInstanceRef.current = embeddedCheckout;
        setLoading(false);

        // 4. Montiamo nell'elemento DOM
        setTimeout(() => {
          const mountEl = document.getElementById('stripe-checkout-mount');
          if (mountEl && checkoutInstanceRef.current) {
            mountEl.innerHTML = '';
            checkoutInstanceRef.current.mount('#stripe-checkout-mount');
          }
        }, 80);
      } catch (err: any) {
        if (!isMounted) return;
        setLoading(false);
        setErrorMessage(err?.message || 'Si è verificato un errore nel caricamento del checkout.');
      }
    };

    initCheckout();

    return () => {
      isMounted = false;
      if (checkoutInstanceRef.current) {
        try {
          checkoutInstanceRef.current.destroy();
        } catch (e) {
          // ignore
        }
        checkoutInstanceRef.current = null;
      }
    };
  }, [visible, planId, userEmail, language]);

  const handleFallbackDirectCheckout = async () => {
    try {
      setLoading(true);
      const session = await createEmbeddedCheckoutSession(planId, userEmail, 'hosted', language);
      if (session?.url) {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.location.href = session.url;
        } else {
          Linking.openURL(session.url);
        }
        return;
      }
      setLoading(false);
    } catch {
      setLoading(false);
    }
  };

  const installmentAmount = regionalPricing.plans[planId]?.installment3Display || regionalPricing.plans['3_months'].installment3Display;

  const handlePayPalCheckout = async () => {
    try {
      setPaypalLoading(true);
      // Cria a sessão com uiMode 'hosted' para redirecionar ao checkout oficial com PayPal no idioma/moeda ativos
      const session = await createEmbeddedCheckoutSession(planId, userEmail, 'hosted', language);
      if (session?.url) {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.location.href = session.url;
        } else {
          Linking.openURL(session.url);
        }
        return;
      }
      setPaypalLoading(false);
    } catch {
      setPaypalLoading(false);
    }
  };

  const { width: windowWidth } = useWindowDimensions();
  const isDesktop = windowWidth >= 860;

  const planInfo = {
    '1_month': {
      title: c.plan1Title,
      duration: c.plan1Duration,
      priceTotal: regionalPricing.plans['1_month'].totalDisplay,
      cadence: c.plan1Cadence,
      savings: null,
      highlight: false,
    },
    '3_months': {
      title: c.plan3Title,
      duration: c.plan3Duration,
      priceTotal: regionalPricing.plans['3_months'].totalDisplay,
      cadence: fmt(c.plan3Cadence, { perMonth: regionalPricing.plans['3_months'].perMonthDisplay }),
      savings: c.plan3Savings,
      highlight: true,
    },
    '6_months': {
      title: c.plan6Title,
      duration: c.plan6Duration,
      priceTotal: regionalPricing.plans['6_months'].totalDisplay,
      cadence: fmt(c.plan6Cadence, { perMonth: regionalPricing.plans['6_months'].perMonthDisplay }),
      savings: c.plan6Savings,
      highlight: false,
    },
  }[planId] || {
    title: planName,
    duration: c.plan3Duration,
    priceTotal: planPrice,
    cadence: fmt(c.plan3Cadence, { perMonth: regionalPricing.plans['3_months'].perMonthDisplay }),
    savings: null,
    highlight: false,
  };

  const renderSummaryContentDesktop = () => (
    <>
      {/* Brand & Security Header */}
      <View style={styles.brandRow}>
        <View style={styles.brandBadge}>
          <VertiCamLogo variant="wordmark" size="xs" />
          <View style={styles.proPill}>
            <Text style={styles.proPillText}>PRO</Text>
          </View>
        </View>

        <View style={styles.securityLiveBadge}>
          <Lock size={12} color="#10B981" strokeWidth={2.5} />
          <Text style={styles.securityLiveText}>256-Bit SSL</Text>
        </View>
      </View>

      {/* Box Piano Selezionato */}
      <View style={styles.planOverviewCard}>
        <View style={styles.planHeaderRow}>
          <View>
            <Text style={styles.planCategoryLabel}>{c.selectedProgram}</Text>
            <Text style={styles.planMainTitle}>{planInfo.title}</Text>
          </View>
          {planInfo.savings && (
            <View style={styles.savingsBadge}>
              <Sparkles size={11} color="#E61E2A" strokeWidth={2.5} />
              <Text style={styles.savingsBadgeText}>{planInfo.savings}</Text>
            </View>
          )}
        </View>

        <View style={styles.priceHighlightRow}>
          <Text style={styles.priceHighlightValue}>{planInfo.priceTotal}</Text>
          <Text style={styles.priceHighlightCadence}>/ {planInfo.duration}</Text>
        </View>

        <Text style={styles.cadenceExplainer}>{planInfo.cadence}</Text>
      </View>

      {/* Cosa include il programma */}
      <View style={styles.featuresSection}>
        <Text style={styles.featuresSectionTitle}>{c.whatIncludes}</Text>

        <View style={styles.featureItemRow}>
          <View style={styles.featureCheckCircle}>
            <Check size={11} color="#E61E2A" strokeWidth={3} />
          </View>
          <Text style={styles.featureItemText}>
            <Text style={styles.featureItemBold}>{c.feat1Bold}</Text> {c.feat1Text}
          </Text>
        </View>

        <View style={styles.featureItemRow}>
          <View style={styles.featureCheckCircle}>
            <Check size={11} color="#E61E2A" strokeWidth={3} />
          </View>
          <Text style={styles.featureItemText}>
            <Text style={styles.featureItemBold}>{c.feat2Bold}</Text> {c.feat2Text}
          </Text>
        </View>

        <View style={styles.featureItemRow}>
          <View style={styles.featureCheckCircle}>
            <Check size={11} color="#E61E2A" strokeWidth={3} />
          </View>
          <Text style={styles.featureItemText}>
            <Text style={styles.featureItemBold}>{c.feat3Bold}</Text> {c.feat3Text}
          </Text>
        </View>

        <View style={styles.featureItemRow}>
          <View style={styles.featureCheckCircle}>
            <Check size={11} color="#E61E2A" strokeWidth={3} />
          </View>
          <Text style={styles.featureItemText}>
            <Text style={styles.featureItemBold}>{c.feat4Bold}</Text> {c.feat4Text}
          </Text>
        </View>
      </View>

      {/* Garanzia Rimborso 7 Giorni */}
      <View style={styles.guaranteeBox}>
        <View style={styles.guaranteeHeader}>
          <RotateCcw size={15} color="#FBBF24" strokeWidth={2.5} />
          <Text style={styles.guaranteeTitle}>{c.guaranteeTitle}</Text>
        </View>
        <Text style={styles.guaranteeText}>
          {c.guaranteeText}
        </Text>
      </View>

      {/* Verified by Stripe Banner */}
      <View style={styles.stripeAuditRow}>
        <ShieldCheck size={14} color="#94A3B8" strokeWidth={2} />
        <Text style={styles.stripeAuditText}>
          {c.stripeAuditPrefix} <Text style={styles.stripeAuditBrand}>stripe</Text>
        </Text>
      </View>
    </>
  );

  const renderSummaryContentMobile = () => (
    <View style={styles.mobileSummaryContainer}>
      {/* iOS Sheet Grabber Handle */}
      <View style={styles.appleGrabberRow}>
        <View style={styles.appleGrabberPill} />
      </View>

      {/* 1. Apple Clean Top Bar: Lock + VertiCam Pro on Left, Soft Circular Close on Right */}
      <View style={styles.mobileTopBar}>
        <View style={styles.mobileBrandWrap}>
          <View style={styles.appleLockCircle}>
            <Lock size={12} color="#1D1D1F" strokeWidth={2.4} />
          </View>
          <Text style={styles.mobileBrandTitle}>VertiCam Pro</Text>
        </View>

        <TouchableOpacity
          onPress={onClose}
          style={styles.mobileCloseBtn}
          activeOpacity={0.75}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <X size={15} color="#6E6E73" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      {/* 2. Apple Soft Gray Order Summary Card (#F5F5F7) */}
      <View style={styles.mobilePlanHeroCard}>
        <View style={styles.mobilePlanHeroLeft}>
          <View style={styles.mobilePlanTitleRow}>
            <Text style={styles.mobilePlanTitle}>{planInfo.title}</Text>
            {planInfo.savings && (
              <View style={styles.mobileSavingsPill}>
                <Text style={styles.mobileSavingsPillText}>{planInfo.savings}</Text>
              </View>
            )}
          </View>
          <Text style={styles.mobilePlanCadence}>{planInfo.cadence}</Text>
        </View>

        <View style={styles.mobilePriceColumn}>
          <Text style={styles.mobilePriceValue}>{planInfo.priceTotal}</Text>
          <Text style={styles.mobilePriceCadence}>/ {planInfo.duration}</Text>
        </View>
      </View>

      {/* 3. Subtle Apple Trust Strip */}
      <View style={styles.mobileTrustLine}>
        <View style={styles.mobileTrustItem}>
          <Lock size={10} color="#34C759" strokeWidth={2.4} />
          <Text style={styles.mobileTrustText}>SSL 256-Bit</Text>
        </View>
        <Text style={styles.mobileTrustDot}>•</Text>
        <View style={styles.mobileTrustItem}>
          <RotateCcw size={10} color="#34C759" strokeWidth={2.4} />
          <Text style={styles.mobileTrustText}>{c.mobileTrustGuarantee}</Text>
        </View>
        <Text style={styles.mobileTrustDot}>•</Text>
        <View style={styles.mobileTrustItem}>
          <ShieldCheck size={10} color="#34C759" strokeWidth={2.4} />
          <Text style={styles.mobileTrustText}>{c.mobileTrustStripe}</Text>
        </View>
      </View>
    </View>
  );

  const renderPaymentHeader = () => (
    <View style={[styles.paymentHeader, !isDesktop && styles.paymentHeaderMobile]}>
      <View style={styles.paymentHeaderLeft}>
        <View style={[styles.lockBadgeSolid, !isDesktop && styles.lockBadgeSolidMobile]}>
          <Lock size={isDesktop ? 15 : 12} color="#0A0A0B" strokeWidth={2.5} />
        </View>
        <View>
          <Text style={[styles.paymentHeaderTitle, !isDesktop && styles.paymentHeaderTitleMobile]}>
            {isDesktop ? c.paymentTitleDesktop : c.paymentTitleMobile}
          </Text>
          <Text style={styles.paymentHeaderSubtitle}>
            {isDesktop ? c.paymentSubDesktop : c.paymentSubMobile}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderPaymentTabs = () => (
    <View style={[styles.paymentMethodTabsRow, !isDesktop && styles.paymentMethodTabsRowMobile]}>
      <TouchableOpacity
        style={[
          styles.paymentMethodTab,
          !isDesktop && styles.paymentMethodTabMobile,
          paymentMethod === 'card' && styles.paymentMethodTabActive,
        ]}
        onPress={() => setPaymentMethod('card')}
        activeOpacity={0.85}
      >
        <CreditCard size={isDesktop ? 15 : 14} color={paymentMethod === 'card' ? '#0A0A0B' : '#71717A'} strokeWidth={2.2} />
        <Text
          style={[
            styles.paymentMethodTabText,
            !isDesktop && styles.paymentMethodTabTextMobile,
            paymentMethod === 'card' && styles.paymentMethodTabTextActive,
          ]}
        >
          {isDesktop ? c.tabCardDesktop : c.tabCardMobile}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.paymentMethodTab,
          !isDesktop && styles.paymentMethodTabMobile,
          paymentMethod === 'paypal' && styles.paymentMethodTabActivePaypal,
        ]}
        onPress={() => setPaymentMethod('paypal')}
        activeOpacity={0.85}
      >
        <View style={styles.paypalTabLogoIcon}>
          <Text style={styles.paypalTabLogoP1}>P</Text>
          <Text style={styles.paypalTabLogoP2}>P</Text>
        </View>
        <Text
          style={[
            styles.paymentMethodTabText,
            !isDesktop && styles.paymentMethodTabTextMobile,
            paymentMethod === 'paypal' && styles.paymentMethodTabTextActivePaypal,
          ]}
        >
          PayPal
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderCardBadges = () => (
    <View style={[styles.cardBadgesRow, !isDesktop && styles.cardBadgesRowMobile]}>
      <View style={[styles.cardBadgePill, !isDesktop && styles.cardBadgePillMobile]}>
        <Text style={[styles.cardBadgeText, !isDesktop && styles.cardBadgeTextMobile]}>VISA</Text>
      </View>
      <View style={[styles.cardBadgePill, !isDesktop && styles.cardBadgePillMobile]}>
        <Text style={[styles.cardBadgeText, !isDesktop && styles.cardBadgeTextMobile]}>Mastercard</Text>
      </View>
      <View style={[styles.cardBadgePill, !isDesktop && styles.cardBadgePillMobile]}>
        <Text style={[styles.cardBadgeText, !isDesktop && styles.cardBadgeTextMobile]}>Apple Pay</Text>
      </View>
      <View style={[styles.cardBadgePill, !isDesktop && styles.cardBadgePillMobile]}>
        <Text style={[styles.cardBadgeText, !isDesktop && styles.cardBadgeTextMobile]}>Google Pay</Text>
      </View>
      <View style={[styles.cardBadgePill, styles.cardBadgePillPaypal, !isDesktop && styles.cardBadgePillMobile]}>
        <Text style={[styles.cardBadgePaypalText, !isDesktop && styles.cardBadgeTextMobile]}>PayPal</Text>
      </View>
      <View style={[styles.cardBadgePill, { borderColor: '#E2E8F0' }, !isDesktop && styles.cardBadgePillMobile]}>
        <Text style={[styles.cardBadgeText, !isDesktop && styles.cardBadgeTextMobile, { color: '#6366F1' }]}>Klarna</Text>
      </View>
    </View>
  );

  const renderPaymentBody = () => (
    <>
      {paymentMethod === 'paypal' ? (
        <View style={styles.paypalContainer}>
          {/* Banner Informativo PayPal */}
          <View style={styles.paypalInfoCard}>
            <View style={styles.paypalHeaderBadge}>
              <View style={styles.paypalLogoIconBig}>
                <Text style={styles.paypalBigP1}>P</Text>
                <Text style={styles.paypalBigP2}>P</Text>
              </View>
              <Text style={styles.paypalBrandTitle}>PayPal Checkout</Text>
            </View>
            <Text style={styles.paypalExplainerText}>
              {c.paypalExplainer}
            </Text>
          </View>

          {/* Prezzo e Riepilogo per PayPal */}
          <View style={styles.paypalOrderSummaryRow}>
            <View>
              <Text style={styles.paypalOrderLabel}>{c.paypalTotalLabel}</Text>
              <Text style={styles.paypalOrderPlanName}>{planInfo.title}</Text>
            </View>
            <Text style={styles.paypalOrderTotal}>{planInfo.priceTotal}</Text>
          </View>

          {/* Botão Oficial PayPal Amarelo */}
          <TouchableOpacity
            style={styles.paypalMainBtn}
            onPress={handlePayPalCheckout}
            disabled={paypalLoading}
            activeOpacity={0.88}
          >
            {paypalLoading ? (
              <ActivityIndicator size="small" color="#003087" />
            ) : (
              <View style={styles.paypalBtnContent}>
                <View style={styles.paypalLogoBtnIcon}>
                  <Text style={styles.paypalBtnP1}>P</Text>
                  <Text style={styles.paypalBtnP2}>P</Text>
                </View>
                <Text style={styles.paypalBtnLabel}>
                  {c.paypalPayWith} <Text style={styles.paypalBtnBrand}>PayPal</Text>
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Botão Secundário Paga in 3 Rate */}
          <TouchableOpacity
            style={styles.paypalInstallmentBtn}
            onPress={handlePayPalCheckout}
            disabled={paypalLoading}
            activeOpacity={0.88}
          >
            <View style={styles.installmentBtnContent}>
              <Text style={styles.installmentBtnTitle}>
                {fmt(c.paypalInstallmentsTitle, { amount: installmentAmount })}
              </Text>
              <Text style={styles.installmentBtnSub}>
                {c.paypalInstallmentsSub}
              </Text>
            </View>
            <ChevronRight size={18} color="#003087" strokeWidth={2.5} />
          </TouchableOpacity>

          {/* Vantaggi Sicurezza PayPal */}
          <View style={styles.paypalSecurityList}>
            <View style={styles.paypalSecurityItem}>
              <ShieldCheck size={16} color="#0079C1" strokeWidth={2.2} />
              <Text style={styles.paypalSecurityItemText}>
                <Text style={styles.boldDark}>{c.paypalSec1Bold}</Text> {c.paypalSec1Text}
              </Text>
            </View>
            <View style={styles.paypalSecurityItem}>
              <Lock size={16} color="#0079C1" strokeWidth={2.2} />
              <Text style={styles.paypalSecurityItemText}>
                <Text style={styles.boldDark}>{c.paypalSec2Bold}</Text> {c.paypalSec2Text}
              </Text>
            </View>
            <View style={styles.paypalSecurityItem}>
              <Sparkles size={16} color="#0079C1" strokeWidth={2.2} />
              <Text style={styles.paypalSecurityItemText}>
                <Text style={styles.boldDark}>{c.paypalSec3Bold}</Text> {c.paypalSec3Text}
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <>
          {loading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#E61E2A" />
              <Text style={styles.loadingMainText}>{c.loadingMain}</Text>
              <Text style={styles.loadingSubText}>{c.loadingSub}</Text>
            </View>
          )}

          {errorMessage && (
            <View style={styles.errorBox}>
              <AlertCircle size={28} color="#D97706" style={{ marginBottom: 10 }} />
              <Text style={styles.errorBoxTitle}>{c.errorTitle}</Text>
              <Text style={styles.errorBoxText}>
                {c.errorText}
              </Text>
              <TouchableOpacity
                style={styles.errorFallbackBtn}
                onPress={handleFallbackDirectCheckout}
                activeOpacity={0.88}
              >
                <Text style={styles.errorFallbackBtnText}>
                  {fmt(c.errorBtn, { price: planInfo.priceTotal })}
                </Text>
                <ExternalLink size={15} color="#FFFFFF" strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          )}

          {Platform.OS === 'web' && (
            <View
              // @ts-ignore
              id="stripe-checkout-mount"
              style={[
                styles.stripeMountArea,
                (loading || errorMessage) && { display: 'none' },
              ]}
            />
          )}
        </>
      )}

      {/* Footer di Fiducia */}
      <View style={styles.paymentFooterNote}>
        <Lock size={12} color="#94A3B8" />
        <Text style={styles.paymentFooterText}>
          {c.footerTls}
        </Text>
      </View>
    </>
  );

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, isDesktop ? styles.modalCardDesktop : styles.modalCardMobile]}>
          {/* Close button float (Desktop only - mobile has integrated button) */}
          {isDesktop && (
            <TouchableOpacity
              onPress={onClose}
              style={styles.floatingCloseBtn}
              activeOpacity={0.75}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <X size={18} color="#64748B" strokeWidth={2.5} />
            </TouchableOpacity>
          )}

          {isDesktop ? (
            <View style={styles.mainLayoutDesktop}>
              {/* ── COLONNA SINISTRA: RIEPILOGO ORDINE & GARANZIE (DARK FINTECH AUTHORITY) ── */}
              <ScrollView
                style={styles.leftSummaryColumnDesktop}
                contentContainerStyle={styles.leftSummaryContentDesktop}
                showsVerticalScrollIndicator={false}
              >
                {renderSummaryContentDesktop()}
              </ScrollView>

              {/* ── COLONNA DESTRA: PAGAMENTO STRIPE SEAMLESS (#FFFFFF) ── */}
              <View style={styles.rightPaymentColumnDesktop}>
                {renderPaymentHeader()}
                {renderPaymentTabs()}
                {renderCardBadges()}

                <ScrollView
                  style={styles.paymentScroll}
                  contentContainerStyle={styles.paymentScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  {renderPaymentBody()}
                </ScrollView>
              </View>
            </View>
          ) : (
            <ScrollView
              style={styles.mobileMainScroll}
              contentContainerStyle={styles.mobileMainScrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
              bounces={true}
            >
              {/* ── TOP: APPLE SHEET CLEAN SUMMARY (#FFFFFF / #F5F5F7) ── */}
              {renderSummaryContentMobile()}

              {/* ── BOTTOM: SEAMLESS STRIPE PAYMENT (#FFFFFF) ── */}
              <View style={styles.rightPaymentColumnMobile}>
                {renderPaymentTabs()}
                <View style={styles.paymentBodyMobile}>
                  {renderPaymentBody()}
                </View>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 10, 11, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  modalCard: {
    width: '100%',
    maxWidth: 960,
    maxHeight: '94%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.35,
    shadowRadius: 40,
    elevation: 25,
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
  },
  modalCardMobile: {
    maxHeight: '94%',
    width: '100%',
    maxWidth: 440,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
  },
  modalCardDesktop: {
    minHeight: 640,
    maxHeight: '94%',
    height: 680,
  },
  mobileMainScroll: {
    width: '100%',
    flex: 1,
  },
  mobileMainScrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  floatingCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  floatingCloseBtnMobile: {
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  mainLayout: {
    flex: 1,
    flexDirection: 'column',
  },
  mainLayoutDesktop: {
    flex: 1,
    flexDirection: 'row',
  },

  // ── APPLE SHEET MOBILE SUMMARY (#FFFFFF + #F5F5F7) ──
  appleGrabberRow: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  appleGrabberPill: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D2D2D7',
  },
  appleLockCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F2F2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileSummaryContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 12,
  },
  mobileTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  mobileBrandWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mobileBrandTitle: {
    fontFamily: Fonts.display,
    fontSize: 17,
    fontWeight: '700',
    color: '#1D1D1F',
    letterSpacing: -0.4,
  },
  mobileProBadge: {
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  mobileProText: {
    fontFamily: Fonts.mono,
    color: '#1D1D1F',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  mobileCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F2F2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobilePlanHeroCard: {
    backgroundColor: '#F5F5F7',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  mobilePlanHeroLeft: {
    flex: 1,
  },
  mobilePlanTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginBottom: 2,
  },
  mobilePlanTitle: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#1D1D1F',
    letterSpacing: -0.2,
  },
  mobileSavingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F7EE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  mobileSavingsPillText: {
    fontFamily: Fonts.body,
    color: '#0A7F42',
    fontSize: 10.5,
    fontWeight: '700',
  },
  mobilePlanCadence: {
    fontSize: 12,
    color: '#6E6E73',
  },
  mobilePriceColumn: {
    alignItems: 'flex-end',
  },
  mobilePriceValue: {
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '700',
    color: '#1D1D1F',
    letterSpacing: -0.5,
  },
  mobilePriceCadence: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: '#86868B',
    fontWeight: '500',
  },
  mobileTrustLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 2,
  },
  mobileTrustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mobileTrustText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: '#6E6E73',
    fontWeight: '600',
  },
  mobileTrustDot: {
    fontSize: 11,
    color: '#D2D2D7',
  },

  // ── COLONNA SINISTRA DESKTOP (VertiCam Preto Carbono Authority) ──
  leftSummaryColumn: {
    backgroundColor: '#0A0A0B',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  leftSummaryColumnMobile: {
    backgroundColor: '#0A0A0B',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  leftSummaryColumnDesktop: {
    width: 380,
    maxWidth: 380,
    backgroundColor: '#0A0A0B',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
    height: '100%',
  },
  leftSummaryContentDesktop: {
    padding: 28,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  brandRowMobile: {
    paddingRight: 40,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontFamily: Fonts.display,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  proPill: {
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    borderWidth: 1,
    borderColor: '#E61E2A',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  proPillText: {
    fontFamily: Fonts.mono,
    color: '#E61E2A',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  securityLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  securityLiveText: {
    fontFamily: Fonts.mono,
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
  },

  planOverviewCard: {
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 20,
  },
  planHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  planCategoryLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.6,
  },
  planMainTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  savingsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(230, 30, 42, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(230, 30, 42, 0.35)',
  },
  savingsBadgeText: {
    fontFamily: Fonts.mono,
    color: '#E61E2A',
    fontSize: 11,
    fontWeight: '700',
  },
  priceHighlightRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  priceHighlightValue: {
    fontFamily: Fonts.display,
    fontSize: 26,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  priceHighlightCadence: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    color: '#A1A1AA',
    fontWeight: '500',
  },
  cadenceExplainer: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 4,
  },

  featuresSection: {
    marginBottom: 20,
    gap: 10,
  },
  featuresSectionTitle: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    color: '#A1A1AA',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  featureItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  featureCheckCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(230, 30, 42, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  featureItemText: {
    flex: 1,
    fontSize: 12,
    color: '#CBD5E1',
    lineHeight: 17,
  },
  featureItemBold: {
    fontWeight: '700',
    color: '#FFFFFF',
  },

  guaranteeBox: {
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.25)',
    marginBottom: 16,
  },
  guaranteeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  guaranteeTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FBBF24',
    letterSpacing: 0.2,
  },
  guaranteeText: {
    fontSize: 11,
    color: '#D1D5DB',
    lineHeight: 16,
  },

  stripeAuditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 8,
  },
  stripeAuditText: {
    fontSize: 11,
    color: '#64748B',
  },
  stripeAuditBrand: {
    fontWeight: '800',
    color: '#94A3B8',
  },

  // ── COLONNA DESTRA (Clean White Payment Canvas) ──
  rightPaymentColumn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 520,
  },
  rightPaymentColumnMobile: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    display: 'flex',
    flexDirection: 'column',
  },
  rightPaymentColumnDesktop: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    minHeight: 640,
  },
  paymentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 12,
  },
  paymentHeaderMobile: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  paymentHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lockBadgeSolid: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBadgeSolidMobile: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  paymentHeaderTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    fontWeight: '700',
    color: '#0A0A0B',
    letterSpacing: -0.2,
  },
  paymentHeaderTitleMobile: {
    fontSize: 13.5,
  },
  paymentHeaderSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  cardBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 28,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    flexWrap: 'wrap',
  },
  cardBadgesRowMobile: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 4,
  },
  cardBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardBadgePillMobile: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  cardBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.3,
  },
  cardBadgeTextMobile: {
    fontSize: 9,
  },
  cardBadgePillPaypal: {
    borderColor: '#0079C1',
    backgroundColor: '#F0F9FF',
  },
  cardBadgePaypalText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#003087',
    letterSpacing: 0.3,
  },

  // Apple iOS Segmented Control for Payment Method Selection
  paymentMethodTabsRow: {
    flexDirection: 'row',
    gap: 4,
    marginHorizontal: 28,
    marginBottom: 14,
    padding: 3,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
  },
  paymentMethodTabsRowMobile: {
    marginHorizontal: 18,
    marginBottom: 10,
    padding: 3,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    gap: 4,
  },
  paymentMethodTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 40,
    borderRadius: 9,
    backgroundColor: 'transparent',
  },
  paymentMethodTabMobile: {
    height: 36,
    borderRadius: 9,
    gap: 6,
  },
  paymentMethodTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  paymentMethodTabActivePaypal: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  paymentMethodTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6E6E73',
  },
  paymentMethodTabTextMobile: {
    fontSize: 12.5,
  },
  paymentMethodTabTextActive: {
    color: '#1D1D1F',
    fontWeight: '700',
  },
  paymentMethodTabTextActivePaypal: {
    color: '#003087',
    fontWeight: '700',
  },
  paypalTabLogoIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: -2,
  },
  paypalTabLogoP1: {
    fontSize: 14,
    fontWeight: '900',
    color: '#003087',
  },
  paypalTabLogoP2: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0079C1',
    marginLeft: -4,
  },

  // Sezione PayPal Checkout
  paypalContainer: {
    paddingVertical: 12,
    gap: 16,
  },
  paypalInfoCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  paypalHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  paypalLogoIconBig: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paypalBigP1: {
    fontSize: 20,
    fontWeight: '900',
    color: '#003087',
  },
  paypalBigP2: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0079C1',
    marginLeft: -6,
  },
  paypalBrandTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#003087',
    letterSpacing: -0.3,
  },
  paypalExplainerText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },

  paypalOrderSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    padding: 14,
    borderRadius: 12,
  },
  paypalOrderLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
  },
  paypalOrderPlanName: {
    fontFamily: Fonts.display,
    fontSize: 14,
    fontWeight: '700',
    color: '#0A0A0B',
    marginTop: 2,
  },
  paypalOrderTotal: {
    fontFamily: Fonts.display,
    fontSize: 22,
    fontWeight: '700',
    color: '#0A0A0B',
  },

  paypalMainBtn: {
    backgroundColor: '#FFC439',
    height: Buttons.primaryHeight,
    borderRadius: Buttons.primaryRadius,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFC439',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  paypalBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  paypalLogoBtnIcon: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paypalBtnP1: {
    fontSize: 18,
    fontWeight: '900',
    color: '#003087',
  },
  paypalBtnP2: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0079C1',
    marginLeft: -5,
  },
  paypalBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#003087',
  },
  paypalBtnBrand: {
    fontSize: 17,
    fontWeight: '900',
    color: '#003087',
    letterSpacing: -0.4,
  },

  paypalInstallmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0F9FF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
  },
  installmentBtnContent: {
    gap: 2,
  },
  installmentBtnTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#003087',
  },
  installmentBtnSub: {
    fontSize: 11,
    color: '#0369A1',
  },

  paypalSecurityList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 14,
    gap: 10,
  },
  paypalSecurityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  paypalSecurityItemText: {
    flex: 1,
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  boldDark: {
    fontWeight: '700',
    color: '#0A0A0B',
  },

  paymentScroll: {
    flex: 1,
  },
  paymentScrollContent: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 460,
  },
  paymentBodyMobile: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  stripeMountArea: {
    width: '100%',
    minHeight: 460,
  },

  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 12,
  },
  loadingMainText: {
    fontFamily: Fonts.display,
    fontSize: 15,
    fontWeight: '700',
    color: '#0A0A0B',
    marginTop: 8,
  },
  loadingSubText: {
    fontSize: 12,
    color: '#64748B',
  },

  errorBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginVertical: 20,
  },
  errorBoxTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#92400E',
    marginBottom: 6,
    textAlign: 'center',
  },
  errorBoxText: {
    fontSize: 12,
    color: '#B45309',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  errorFallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E61E2A',
    height: Buttons.primaryHeight,
    paddingHorizontal: 20,
    borderRadius: Buttons.primaryRadius,
  },
  errorFallbackBtnText: {
    fontFamily: Fonts.display,
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: Buttons.primaryFontSize,
    letterSpacing: 0.6,
  },

  paymentFooterNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingTop: 16,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 12,
  },
  paymentFooterText: {
    flex: 1,
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 15,
  },
});
