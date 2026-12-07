import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Dumbbell,
  Lock,
  ShieldCheck,
  Target,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { Colors, Fonts } from '../theme/colors';
import { VertiCamLogo } from '../components/VertiCamLogo';
import { StripeEmbeddedCheckoutModal } from '../components/StripeEmbeddedCheckoutModal';
import { getPricingForRegion } from '../config/pricing';
import { getShowcasePhoneImages } from '../config/showcaseAssets';
import { getLandingCopy, toLandingLanguage, TESTIMONIALS, LandingLanguage } from '../locales/landingTranslations';
import { trackInitiateCheckout, trackOfferView } from '../services/metaPixel';

/**
 * Landing page (/lp): funil alternativo ao quiz, com o mesmo checkout, os mesmos planos e o
 * mesmo rastreio de origem. Português, italiano e inglês.
 */

type PlanId = '1_month' | '3_months' | '6_months';

const LANGS: Array<[LandingLanguage, string]> = [
  ['pt', 'PT'],
  ['it', 'IT'],
  ['en', 'EN'],
];

const PROBLEM_ICONS = [Target, Dumbbell, AlertTriangle, Activity];
const STEP_ICONS = [Camera, Zap, TrendingUp];

const Section: React.FC<{ children: React.ReactNode; alt?: boolean; onLayoutY?: (y: number) => void }> = ({
  children,
  alt,
  onLayoutY,
}) => (
  <View
    style={[styles.section, alt && styles.sectionAlt]}
    onLayout={onLayoutY ? (e) => onLayoutY(e.nativeEvent.layout.y) : undefined}
  >
    <View style={styles.sectionInner}>{children}</View>
  </View>
);

const Kicker: React.FC<{ text: string }> = ({ text }) => (
  <View style={styles.kickerPill}>
    <View style={styles.kickerDot} />
    <Text style={styles.kickerText}>{text}</Text>
  </View>
);

const CtaButton: React.FC<{ label: string; onPress: () => void; full?: boolean }> = ({ label, onPress, full }) => (
  <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.cta, full && { alignSelf: 'stretch' }]}>
    <Text style={styles.ctaText}>{label}</Text>
    <View style={styles.ctaArrow}>
      <ChevronRight size={16} color="#FFFFFF" strokeWidth={3} />
    </View>
  </TouchableOpacity>
);


export const LandingScreen: React.FC = () => {
  const { language, setLanguage, countryCode } = useApp();
  const lang = toLandingLanguage(language);
  const t = getLandingCopy(lang);
  const pricing = getPricingForRegion(language, countryCode);
  const showcaseImages = getShowcasePhoneImages(lang === 'pt' ? 'pt' : 'it');
  const testimonials = TESTIMONIALS[lang];

  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const heroImageSize = isDesktop ? Math.min(480, Math.round(width * 0.38)) : Math.min(width - 36, 520);

  const scrollRef = useRef<ScrollView>(null);
  const pricingY = useRef(0);
  const heroBottom = useRef(600);
  const offerTracked = useRef(false);
  const [showSticky, setShowSticky] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('3_months');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const planValue = (plan: PlanId) => {
    const digits = pricing.plans[plan].totalDisplay.replace(/[^\d,.]/g, '');
    // "74,90" | "37.99" | "1.990" (JPY/KRW) → número
    const normalized = /,\d{2}$/.test(digits) ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, '');
    const n = parseFloat(normalized);
    return isNaN(n) ? 0 : n;
  };

  const planNames: Record<PlanId, string> = { '1_month': t.pricing.plan1, '3_months': t.pricing.plan3, '6_months': t.pricing.plan6 };

  const scrollToPricing = () => {
    scrollRef.current?.scrollTo({ y: Math.max(0, pricingY.current - 12), animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const viewport = e.nativeEvent.layoutMeasurement.height;
    const nearPricing = y + viewport > pricingY.current + 120 && y < pricingY.current + 900;
    if (nearPricing && !offerTracked.current && pricingY.current > 0) {
      offerTracked.current = true;
      trackOfferView({ sport: 'volleyball', currency: pricing.currency, value: planValue('3_months') });
    }
    const shouldShow = !isDesktop && y > heroBottom.current && !nearPricing;
    if (shouldShow !== showSticky) setShowSticky(shouldShow);
  };

  const startCheckout = () => {
    trackInitiateCheckout({
      planId: selectedPlan,
      value: planValue(selectedPlan),
      currency: pricing.currency,
      sport: 'volleyball',
    });
    setCheckoutOpen(true);
  };

  const legalHref = (doc: 'terms' | 'privacy' | 'refund') => `/${doc}`;
  const openLink = (href: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = href;
  };

  const costNew = useMemo(
    () => t.compare.costNew.replace('{{price}}', pricing.plans['6_months'].perDayDisplay),
    [t, pricing]
  );

  const planCard = (plan: PlanId) => {
    const p = pricing.plans[plan];
    const selected = selectedPlan === plan;
    const popular = plan === '3_months';
    const badge = plan === '3_months' ? t.pricing.save3 : plan === '6_months' ? t.pricing.save6 : null;
    const billed = plan === '1_month' ? t.pricing.billed1 : plan === '3_months' ? t.pricing.billed3 : t.pricing.billed6;
    return (
      <TouchableOpacity
        key={plan}
        activeOpacity={0.9}
        onPress={() => setSelectedPlan(plan)}
        style={[styles.planCard, isDesktop && styles.planCardDesktop, selected && styles.planCardSelected]}
      >
        {popular ? (
          <View style={styles.popularBadge}>
            <Text style={styles.popularText}>{t.pricing.popular}</Text>
          </View>
        ) : null}
        <View style={styles.planTop}>
          <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
          <Text style={styles.planName}>{planNames[plan]}</Text>
          {badge ? (
            <View style={[styles.saveBadge, plan === '6_months' && styles.saveBadgeGreen]}>
              <Text style={[styles.saveText, plan === '6_months' && { color: Colors.accentGreen }]}>{badge}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.planPriceRow}>
          <Text style={styles.planPerDay}>{p.perDayDisplay}</Text>
          <Text style={styles.planPerDayLabel}>{t.pricing.perDay}</Text>
        </View>
        <Text style={styles.planBilled}>
          {p.totalDisplay} · {billed}
          {plan !== '1_month' ? ` (${p.perMonthDisplay}${t.pricing.perMonth})` : ''}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      <ScrollView ref={scrollRef} style={styles.root} onScroll={onScroll} scrollEventThrottle={64}>
        {/* Topo */}
        <View style={styles.nav}>
          <View style={styles.navInner}>
            <VertiCamLogo size="small" />
            <View style={styles.navRight}>
              <View style={styles.langRow}>
                {LANGS.map(([code, label]) => (
                  <TouchableOpacity key={code} onPress={() => setLanguage(code)} style={[styles.langChip, lang === code && styles.langChipOn]}>
                    <Text style={[styles.langText, lang === code && styles.langTextOn]}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity onPress={() => openLink('/')} style={styles.loginBtn}>
                <Text style={styles.loginText}>{t.nav.login}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Hero */}
        <View style={styles.hero} onLayout={(e) => (heroBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          <View style={[styles.sectionInner, isDesktop && styles.heroRow]}>
            <View style={[styles.heroText, isDesktop && { flex: 1.1 }]}>
              <View style={styles.heroBadge}>
                <Zap size={13} color={Colors.primary} strokeWidth={2.6} />
                <Text style={styles.heroBadgeText}>{t.hero.badge}</Text>
              </View>
              <Text style={[styles.heroTitle, isDesktop && styles.heroTitleDesktop]}>
                {t.hero.title} <Text style={{ color: Colors.primary }}>{t.hero.titleAccent}</Text>
              </Text>
              <Text style={styles.heroSubtitle}>{t.hero.subtitle}</Text>
              <CtaButton label={t.hero.cta} onPress={scrollToPricing} full={!isDesktop} />
              <Text style={styles.heroMicro}>{t.hero.micro}</Text>
            </View>
            <View style={[styles.heroImageWrap, isDesktop && { flex: 0.9 }]}>
              <View style={[styles.heroImage, { width: heroImageSize, height: heroImageSize }]}>
                <Image
                  source={require('../../assets/proof-jump.webp')}
                  style={{ width: heroImageSize, height: heroImageSize }}
                  resizeMode="cover"
                />
                {/* Rótulos Antes/Depois traduzidos (cobrem os rótulos fixos da imagem), como no quiz */}
                <View style={styles.proofBadges} pointerEvents="none">
                  <View style={styles.proofHalf}>
                    <View style={[styles.proofPill, { borderColor: 'rgba(212,175,55,0.72)' }]}>
                      <Text style={styles.proofPillText} numberOfLines={1}>
                        {t.hero.before}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.proofHalf}>
                    <View style={[styles.proofPill, { borderColor: 'rgba(16,185,129,0.85)' }]}>
                      <Text style={styles.proofPillText} numberOfLines={1}>
                        {t.hero.after}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
              <Text style={styles.imageCaption}>{t.hero.imageCaption}</Text>
            </View>
          </View>
        </View>

        {/* Problema */}
        <Section alt>
          <Kicker text={t.problem.kicker} />
          <Text style={styles.h2}>{t.problem.title}</Text>
          <View style={styles.grid}>
            {t.problem.items.map((item, i) => {
              const Icon = PROBLEM_ICONS[i % PROBLEM_ICONS.length];
              return (
                <View key={item.title} style={[styles.card, isDesktop && styles.cardHalf]}>
                  <View style={styles.iconBubbleRed}>
                    <Icon size={18} color={Colors.primary} strokeWidth={2.4} />
                  </View>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardText}>{item.text}</Text>
                </View>
              );
            })}
          </View>
        </Section>

        {/* Mecanismo */}
        <Section>
          <Kicker text={t.mechanism.kicker} />
          <Text style={styles.h2}>{t.mechanism.title}</Text>
          <Text style={styles.body}>{t.mechanism.body}</Text>
          <Text style={[styles.body, styles.bodyStrong]}>{t.mechanism.body2}</Text>
          <View style={[styles.statsRow, !isDesktop && styles.statsCol]}>
            {t.mechanism.stats.map((s) => (
              <View key={s.value} style={styles.statBox}>
                <Text style={styles.statValue}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>
        </Section>

        {/* Como funciona */}
        <Section alt>
          <Kicker text={t.how.kicker} />
          <Text style={styles.h2}>{t.how.title}</Text>
          <View style={[styles.stepsRow, !isDesktop && styles.stepsCol]}>
            {t.how.steps.map((step, i) => {
              const Icon = STEP_ICONS[i % STEP_ICONS.length];
              return (
                <View key={step.title} style={[styles.stepCard, isDesktop && { flex: 1 }]}>
                  <View style={styles.stepHead}>
                    <Text style={styles.stepNumber}>{i + 1}</Text>
                    <Icon size={20} color={Colors.primary} strokeWidth={2.4} />
                  </View>
                  <Text style={styles.cardTitle}>{step.title}</Text>
                  <Text style={styles.cardText}>{step.text}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.noteRow}>
            <Clock size={15} color={Colors.textSecondary} />
            <Text style={styles.noteText}>{t.how.note}</Text>
          </View>
        </Section>

        {/* Comparativo */}
        <Section>
          <Kicker text={t.compare.kicker} />
          <Text style={styles.h2}>{t.compare.title}</Text>
          <View style={styles.table}>
            <View style={[styles.tableRow, styles.tableHead]}>
              <Text style={[styles.tableFeature, styles.tableHeadText]} />
              <Text style={[styles.tableCell, styles.tableHeadText]}>{t.compare.oldLabel}</Text>
              <Text style={[styles.tableCell, styles.tableHeadText, { color: Colors.primary }]}>{t.compare.newLabel}</Text>
            </View>
            {[...t.compare.rows, { feature: t.compare.costFeature, old: t.compare.costOld, modern: costNew }].map((row) => (
              <View key={row.feature} style={styles.tableRow}>
                <Text style={styles.tableFeature}>{row.feature}</Text>
                <View style={styles.tableCellBox}>
                  <X size={14} color={Colors.textMuted} strokeWidth={2.6} />
                  <Text style={styles.tableOld}>{row.old}</Text>
                </View>
                <View style={styles.tableCellBox}>
                  <Check size={14} color={Colors.accentGreen} strokeWidth={3} />
                  <Text style={styles.tableNew}>{row.modern}</Text>
                </View>
              </View>
            ))}
          </View>
        </Section>

        {/* Telas do app */}
        <Section alt>
          <Kicker text={t.showcase.kicker} />
          <Text style={styles.h2}>{t.showcase.title}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.showcaseRow}>
            {t.showcase.items.map((item, i) => (
              <View key={item.title} style={styles.showcaseItem}>
                <Image source={showcaseImages[i]} style={styles.phoneImage} resizeMode="contain" />
                <Text style={styles.showcaseTitle}>{item.title}</Text>
                <Text style={styles.showcaseText}>{item.text}</Text>
              </View>
            ))}
          </ScrollView>
        </Section>

        {/* O que recebe + para quem */}
        <Section>
          <View style={[isDesktop && styles.twoCol]}>
            <View style={[isDesktop && { flex: 1 }]}>
              <Kicker text={t.includes.kicker} />
              <Text style={styles.h2}>{t.includes.title}</Text>
              {t.includes.items.map((item) => (
                <View key={item} style={styles.checkRow}>
                  <View style={styles.checkBubble}>
                    <Check size={13} color="#FFFFFF" strokeWidth={3.2} />
                  </View>
                  <Text style={styles.checkText}>{item}</Text>
                </View>
              ))}
            </View>
            <View style={[isDesktop ? { flex: 1 } : { marginTop: 36 }]}>
              <Kicker text={t.forWho.kicker} />
              <Text style={styles.h2}>{t.forWho.title}</Text>
              {t.forWho.items.map((item) => (
                <View key={item} style={styles.checkRow}>
                  <View style={[styles.checkBubble, { backgroundColor: Colors.surfaceHighlight }]}>
                    <ChevronRight size={13} color={Colors.primary} strokeWidth={3.2} />
                  </View>
                  <Text style={styles.checkText}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        </Section>

        {/* Depoimentos reais (só aparece quando houver) */}
        {testimonials.length > 0 ? (
          <Section alt>
            <Kicker text={t.testimonials.kicker} />
            <Text style={styles.h2}>{t.testimonials.title}</Text>
            <View style={styles.grid}>
              {testimonials.map((item) => (
                <View key={item.name} style={[styles.card, isDesktop && styles.cardHalf]}>
                  {typeof item.resultCm === 'number' ? (
                    <Text style={styles.testimonialGain}>{t.testimonials.gain.replace('{{cm}}', String(item.resultCm))}</Text>
                  ) : null}
                  <Text style={styles.cardText}>“{item.text}”</Text>
                  <Text style={styles.testimonialName}>
                    {item.name} · <Text style={styles.testimonialDetail}>{item.detail}</Text>
                  </Text>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {/* Planos */}
        <Section alt={testimonials.length === 0} onLayoutY={(y) => (pricingY.current = y)}>
          <View style={{ alignItems: 'center' }}>
            <Kicker text={t.pricing.kicker} />
          </View>
          <Text style={[styles.h2, { textAlign: 'center' }]}>{t.pricing.title}</Text>
          <Text style={[styles.body, { textAlign: 'center' }]}>{t.pricing.subtitle}</Text>
          <View style={[styles.plans, isDesktop && styles.plansDesktop]}>
            {(['1_month', '3_months', '6_months'] as PlanId[]).map(planCard)}
          </View>
          <View style={styles.pricingCtaWrap}>
            <CtaButton label={t.pricing.cta} onPress={startCheckout} full />
            <Text style={styles.renews}>{t.pricing.renews}</Text>
            <View style={styles.secureRow}>
              <Lock size={13} color={Colors.textSecondary} />
              <Text style={styles.secureText}>{t.pricing.secure}</Text>
            </View>
            <View style={styles.brandsRow}>
              {['VISA', 'Mastercard', 'Apple Pay', 'Google Pay'].map((b) => (
                <Text key={b} style={styles.brand}>
                  {b}
                </Text>
              ))}
            </View>
          </View>
          <View style={styles.guarantee}>
            <ShieldCheck size={34} color={Colors.accentGreen} strokeWidth={2} />
            <View style={{ flex: 1 }}>
              <Text style={styles.guaranteeTitle}>{t.guarantee.title}</Text>
              <Text style={styles.cardText}>{t.guarantee.text}</Text>
            </View>
          </View>
        </Section>

        {/* FAQ */}
        <Section>
          <Kicker text={t.faq.kicker} />
          <Text style={styles.h2}>{t.faq.title}</Text>
          {t.faq.items.map((item, i) => {
            const open = openFaq === i;
            return (
              <TouchableOpacity key={item.q} activeOpacity={0.85} onPress={() => setOpenFaq(open ? null : i)} style={styles.faqItem}>
                <View style={styles.faqHead}>
                  <Text style={styles.faqQ}>{item.q}</Text>
                  <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
                    <ChevronDown size={18} color={Colors.textSecondary} />
                  </View>
                </View>
                {open ? <Text style={styles.faqA}>{item.a}</Text> : null}
              </TouchableOpacity>
            );
          })}
        </Section>

        {/* CTA final */}
        <View style={styles.finalWrap}>
          <View style={[styles.sectionInner, { alignItems: 'center' }]}>
            <Text style={[styles.h2, { textAlign: 'center' }]}>{t.final.title}</Text>
            <Text style={[styles.body, { textAlign: 'center', maxWidth: 560 }]}>{t.final.subtitle}</Text>
            <CtaButton label={t.final.cta} onPress={scrollToPricing} />
          </View>
        </View>

        {/* Rodapé */}
        <View style={styles.footer}>
          <View style={styles.footerLinks}>
            <Text style={styles.footerLink} onPress={() => openLink(legalHref('terms'))}>
              {t.footer.terms}
            </Text>
            <Text style={styles.footerDot}>•</Text>
            <Text style={styles.footerLink} onPress={() => openLink(legalHref('privacy'))}>
              {t.footer.privacy}
            </Text>
            <Text style={styles.footerDot}>•</Text>
            <Text style={styles.footerLink} onPress={() => openLink(legalHref('refund'))}>
              {t.footer.refund}
            </Text>
          </View>
          <Text style={styles.footerRights}>
            © {new Date().getFullYear()} VertiCam. {t.footer.rights}
          </Text>
        </View>
      </ScrollView>

      {/* CTA fixo no celular */}
      {showSticky ? (
        <View style={styles.sticky}>
          <View style={{ flex: 1 }}>
            <Text style={styles.stickyPrice}>
              {pricing.plans['3_months'].perDayDisplay} <Text style={styles.stickyPriceLabel}>{t.pricing.perDay}</Text>
            </Text>
            <Text style={styles.stickySub}>{t.guarantee.title}</Text>
          </View>
          <TouchableOpacity activeOpacity={0.9} onPress={scrollToPricing} style={styles.stickyBtn}>
            <Text style={styles.stickyBtnText}>{t.stickyCta}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <StripeEmbeddedCheckoutModal
        visible={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        planId={selectedPlan}
        planName={planNames[selectedPlan]}
        planPrice={pricing.plans[selectedPlan].totalDisplay}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  nav: { borderBottomWidth: 1, borderBottomColor: Colors.cardBorder },
  navInner: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  langRow: { flexDirection: 'row', gap: 4 },
  langChip: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  langChipOn: { backgroundColor: Colors.surfaceHighlight },
  langText: { color: Colors.textMuted, fontSize: 12, fontWeight: '700' },
  langTextOn: { color: Colors.textPrimary },
  loginBtn: { borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  loginText: { color: Colors.textPrimary, fontSize: 13, fontWeight: '700' },

  hero: { paddingTop: 28, paddingBottom: 44 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 48 },
  heroText: { gap: 16 },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(230,30,42,0.45)',
    backgroundColor: Colors.primarySubtle,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  heroBadgeText: { color: Colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1, fontFamily: Fonts.mono },
  heroTitle: { color: Colors.textPrimary, fontSize: 32, lineHeight: 38, fontWeight: '800', fontFamily: Fonts.display },
  heroTitleDesktop: { fontSize: 50, lineHeight: 56 },
  heroSubtitle: { color: Colors.textSecondary, fontSize: 16, lineHeight: 24, fontFamily: Fonts.body },
  heroMicro: { color: Colors.textMuted, fontSize: 12.5, fontFamily: Fonts.body },
  heroImageWrap: { marginTop: 28, gap: 6 },
  heroImage: { alignSelf: 'center', borderRadius: 18, borderWidth: 1, borderColor: Colors.cardBorder, overflow: 'hidden' },
  proofBadges: { position: 'absolute', top: '5.5%', left: 0, right: 0, height: '11%', flexDirection: 'row', alignItems: 'center' },
  proofHalf: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  proofPill: {
    minWidth: '50%',
    height: '100%',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#0A0A0B',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofPillText: { fontFamily: Fonts.display, fontSize: 15, fontWeight: '800', color: '#FFFFFF', letterSpacing: 1.1 },
  imageCaption: { color: Colors.textMuted, fontSize: 11, textAlign: 'right' },

  section: { paddingVertical: 52 },
  sectionAlt: { backgroundColor: '#0F0F11', borderTopWidth: 1, borderBottomWidth: 1, borderColor: Colors.cardBorder },
  sectionInner: { maxWidth: 1080, width: '100%', alignSelf: 'center', paddingHorizontal: 18, gap: 14 },
  kickerPill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  kickerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  kickerText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 2, fontFamily: Fonts.mono },
  h2: { color: Colors.textPrimary, fontSize: 27, lineHeight: 33, fontWeight: '800', fontFamily: Fonts.display },
  body: { color: Colors.textSecondary, fontSize: 16, lineHeight: 25, fontFamily: Fonts.body },
  bodyStrong: { color: Colors.textPrimary, fontWeight: '600' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  card: {
    width: '100%',
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 18,
    gap: 8,
  },
  cardHalf: { width: '48.8%' },
  iconBubbleRed: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.primarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: '800', fontFamily: Fonts.display },
  cardText: { color: Colors.textSecondary, fontSize: 15, lineHeight: 22, fontFamily: Fonts.body },

  statsRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  statsCol: { flexDirection: 'column' },
  statBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(230,30,42,0.35)',
    backgroundColor: 'rgba(230,30,42,0.06)',
    padding: 18,
    gap: 4,
  },
  statValue: { color: Colors.primary, fontSize: 28, fontWeight: '800', fontFamily: Fonts.mono },
  statLabel: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },

  stepsRow: { flexDirection: 'row', gap: 12, marginTop: 6 },
  stepsCol: { flexDirection: 'column' },
  stepCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 18,
    gap: 8,
  },
  stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepNumber: { color: Colors.textMuted, fontSize: 30, fontWeight: '800', fontFamily: Fonts.mono },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  noteText: { color: Colors.textSecondary, fontSize: 14, flex: 1 },

  table: { borderRadius: 16, borderWidth: 1, borderColor: Colors.cardBorder, overflow: 'hidden', marginTop: 6 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 8,
    backgroundColor: Colors.cardBackground,
  },
  tableHead: { borderTopWidth: 0, backgroundColor: Colors.surfaceDark },
  tableHeadText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 1, fontFamily: Fonts.mono },
  tableFeature: { width: '28%', color: Colors.textPrimary, fontSize: 13.5, fontWeight: '700' },
  tableCell: { flex: 1 },
  tableCellBox: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  tableOld: { flex: 1, color: Colors.textMuted, fontSize: 13.5, lineHeight: 19 },
  tableNew: { flex: 1, color: Colors.textPrimary, fontSize: 13.5, lineHeight: 19, fontWeight: '600' },

  showcaseRow: { gap: 16, paddingVertical: 8, paddingRight: 18 },
  showcaseItem: { width: 210, gap: 6 },
  phoneImage: { width: 210, height: 420 },
  showcaseTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 4 },
  showcaseText: { color: Colors.textSecondary, fontSize: 13.5, lineHeight: 19 },

  twoCol: { flexDirection: 'row', gap: 48 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 10 },
  checkBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkText: { flex: 1, color: Colors.textPrimary, fontSize: 15.5, lineHeight: 23 },

  testimonialGain: { color: Colors.accentGreen, fontSize: 13, fontWeight: '800', fontFamily: Fonts.mono },
  testimonialName: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700' },
  testimonialDetail: { color: Colors.textMuted, fontWeight: '500' },

  plans: { gap: 12, marginTop: 12 },
  plansDesktop: { flexDirection: 'row', alignItems: 'stretch' },
  planCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.cardBorder,
    padding: 18,
    paddingTop: 20,
    gap: 8,
  },
  planCardDesktop: { flex: 1 },
  planCardSelected: { borderColor: Colors.primary, backgroundColor: 'rgba(230,30,42,0.07)' },
  popularBadge: {
    position: 'absolute',
    top: -11,
    right: 16,
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  popularText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: Colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  planName: { color: Colors.textPrimary, fontSize: 17, fontWeight: '800', fontFamily: Fonts.display },
  saveBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: Colors.primarySubtle },
  saveBadgeGreen: { backgroundColor: 'rgba(16,185,129,0.14)' },
  saveText: { color: Colors.primary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 },
  planPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  planPerDay: { color: Colors.textPrimary, fontSize: 30, fontWeight: '800', fontFamily: Fonts.mono },
  planPerDayLabel: { color: Colors.textSecondary, fontSize: 14 },
  planBilled: { color: Colors.textMuted, fontSize: 13 },
  pricingCtaWrap: { maxWidth: 460, width: '100%', alignSelf: 'center', gap: 10, marginTop: 18, alignItems: 'center' },
  renews: { color: Colors.textMuted, fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secureText: { color: Colors.textSecondary, fontSize: 12.5 },
  brandsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  brand: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  guarantee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 22,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
    backgroundColor: 'rgba(16,185,129,0.06)',
    padding: 18,
  },
  guaranteeTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: '800', marginBottom: 4 },

  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    alignSelf: 'flex-start',
    backgroundColor: Colors.primary,
    borderRadius: 14,
    height: 58,
    paddingHorizontal: 26,
    shadowColor: Colors.primary,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', letterSpacing: 0.5, fontFamily: Fonts.display },
  ctaArrow: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  faqItem: { borderBottomWidth: 1, borderBottomColor: Colors.cardBorder, paddingVertical: 16 },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  faqQ: { flex: 1, color: Colors.textPrimary, fontSize: 16, fontWeight: '700' },
  faqA: { color: Colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 10 },

  finalWrap: {
    paddingVertical: 56,
    backgroundColor: '#120A0B',
    borderTopWidth: 1,
    borderTopColor: 'rgba(230,30,42,0.25)',
  },
  footer: { paddingVertical: 28, paddingBottom: 100, alignItems: 'center', gap: 8, paddingHorizontal: 18 },
  footerLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  footerLink: { color: Colors.textSecondary, fontSize: 12.5, textDecorationLine: 'underline' },
  footerDot: { color: Colors.textMuted, fontSize: 12.5 },
  footerRights: { color: Colors.textMuted, fontSize: 12 },

  sticky: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'web' ? ('calc(12px + env(safe-area-inset-bottom, 0px))' as any) : 12,
    backgroundColor: 'rgba(10,10,11,0.96)',
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
  },
  stickyPrice: { color: Colors.textPrimary, fontSize: 18, fontWeight: '800', fontFamily: Fonts.mono },
  stickyPriceLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '500' },
  stickySub: { color: Colors.textMuted, fontSize: 11.5 },
  stickyBtn: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 20, height: 48, justifyContent: 'center' },
  stickyBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
});
