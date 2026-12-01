import { SupportedLanguage } from '../locales/appTranslations';

export type PlanId = '1_month' | '3_months' | '6_months';

export interface LocalizedPlanPrice {
  unitAmount: number;       // Menor unidade Stripe (centavos; inteiro para JPY/KRW)
  totalDisplay: string;     // Ex: "R$ 74,90" | "€37,99" | "$37.99"
  perMonthDisplay: string;  // Ex: "R$ 24,97" | "€12,66" | "$12.66"
  perDayDisplay: string;    // Ex: "R$ 0,83" | "€0,42" | "$0.42"
  installment3Display: string; // Ex: "R$ 24,97" (PayPal 3x sem juros)
}

export interface RegionalPricing {
  currency: 'eur' | 'brl' | 'usd' | 'pln' | 'try' | 'jpy' | 'krw';
  stripeLocale: string;
  monthUnitShort: string;
  plans: Record<PlanId, LocalizedPlanPrice>;
}

const EUR_BASE: Omit<RegionalPricing, 'stripeLocale' | 'monthUnitShort'> = {
  currency: 'eur',
  plans: {
    '1_month': {
      unitAmount: 1999,
      totalDisplay: '€19,99',
      perMonthDisplay: '€19,99',
      perDayDisplay: '€0,66',
      installment3Display: '€6,66',
    },
    '3_months': {
      unitAmount: 3799,
      totalDisplay: '€37,99',
      perMonthDisplay: '€12,66',
      perDayDisplay: '€0,42',
      installment3Display: '€12,66',
    },
    '6_months': {
      unitAmount: 5999,
      totalDisplay: '€59,99',
      perMonthDisplay: '€9,99',
      perDayDisplay: '€0,33',
      installment3Display: '€19,99',
    },
  },
};

/**
 * Tabela oficial de preços proporcionais ao poder de compra (PPP) por idioma/mercado.
 * Todos os mercados preservam exatamente 37% OFF no plano Trimestral e 50% OFF no Semestral.
 */
export const REGIONAL_PRICING: Record<SupportedLanguage, RegionalPricing> = {
  pt: {
    currency: 'brl',
    stripeLocale: 'pt-BR',
    monthUnitShort: 'mês',
    plans: {
      '1_month': {
        unitAmount: 3990,
        totalDisplay: 'R$ 39,90',
        perMonthDisplay: 'R$ 39,90',
        perDayDisplay: 'R$ 1,33',
        installment3Display: 'R$ 13,30',
      },
      '3_months': {
        unitAmount: 7490,
        totalDisplay: 'R$ 74,90',
        perMonthDisplay: 'R$ 24,97',
        perDayDisplay: 'R$ 0,83',
        installment3Display: 'R$ 24,97',
      },
      '6_months': {
        unitAmount: 11990,
        totalDisplay: 'R$ 119,90',
        perMonthDisplay: 'R$ 19,98',
        perDayDisplay: 'R$ 0,66',
        installment3Display: 'R$ 39,97',
      },
    },
  },
  it: {
    ...EUR_BASE,
    stripeLocale: 'it',
    monthUnitShort: 'mese',
  },
  fr: {
    ...EUR_BASE,
    stripeLocale: 'fr',
    monthUnitShort: 'mois',
  },
  de: {
    ...EUR_BASE,
    stripeLocale: 'de',
    monthUnitShort: 'Monat',
  },
  es: {
    ...EUR_BASE,
    stripeLocale: 'es',
    monthUnitShort: 'mes',
  },
  ru: {
    ...EUR_BASE,
    stripeLocale: 'ru',
    monthUnitShort: 'мес',
  },
  en: {
    currency: 'usd',
    stripeLocale: 'en',
    monthUnitShort: 'mo',
    plans: {
      '1_month': {
        unitAmount: 1999,
        totalDisplay: '$19.99',
        perMonthDisplay: '$19.99',
        perDayDisplay: '$0.66',
        installment3Display: '$6.66',
      },
      '3_months': {
        unitAmount: 3799,
        totalDisplay: '$37.99',
        perMonthDisplay: '$12.66',
        perDayDisplay: '$0.42',
        installment3Display: '$12.66',
      },
      '6_months': {
        unitAmount: 5999,
        totalDisplay: '$59.99',
        perMonthDisplay: '$9.99',
        perDayDisplay: '$0.33',
        installment3Display: '$19.99',
      },
    },
  },
  pl: {
    currency: 'pln',
    stripeLocale: 'pl',
    monthUnitShort: 'mies.',
    plans: {
      '1_month': {
        unitAmount: 4999,
        totalDisplay: '49,99 zł',
        perMonthDisplay: '49,99 zł',
        perDayDisplay: '1,66 zł',
        installment3Display: '16,66 zł',
      },
      '3_months': {
        unitAmount: 9499,
        totalDisplay: '94,99 zł',
        perMonthDisplay: '31,66 zł',
        perDayDisplay: '1,05 zł',
        installment3Display: '31,66 zł',
      },
      '6_months': {
        unitAmount: 14999,
        totalDisplay: '149,99 zł',
        perMonthDisplay: '25,00 zł',
        perDayDisplay: '0,83 zł',
        installment3Display: '50,00 zł',
      },
    },
  },
  tr: {
    currency: 'try',
    stripeLocale: 'tr',
    monthUnitShort: 'ay',
    plans: {
      '1_month': {
        unitAmount: 24990,
        totalDisplay: '₺249,90',
        perMonthDisplay: '₺249,90',
        perDayDisplay: '₺8,33',
        installment3Display: '₺83,30',
      },
      '3_months': {
        unitAmount: 46990,
        totalDisplay: '₺469,90',
        perMonthDisplay: '₺156,63',
        perDayDisplay: '₺5,22',
        installment3Display: '₺156,63',
      },
      '6_months': {
        unitAmount: 74990,
        totalDisplay: '₺749,90',
        perMonthDisplay: '₺124,98',
        perDayDisplay: '₺4,16',
        installment3Display: '₺249,97',
      },
    },
  },
  ja: {
    currency: 'jpy',
    stripeLocale: 'ja',
    monthUnitShort: '月',
    plans: {
      '1_month': {
        unitAmount: 2480,
        totalDisplay: '¥2,480',
        perMonthDisplay: '¥2,480',
        perDayDisplay: '¥83',
        installment3Display: '¥827',
      },
      '3_months': {
        unitAmount: 4680,
        totalDisplay: '¥4,680',
        perMonthDisplay: '¥1,560',
        perDayDisplay: '¥52',
        installment3Display: '¥1,560',
      },
      '6_months': {
        unitAmount: 7480,
        totalDisplay: '¥7,480',
        perMonthDisplay: '¥1,247',
        perDayDisplay: '¥42',
        installment3Display: '¥2,493',
      },
    },
  },
  ko: {
    currency: 'krw',
    stripeLocale: 'ko',
    monthUnitShort: '월',
    plans: {
      '1_month': {
        unitAmount: 22900,
        totalDisplay: '₩22,900',
        perMonthDisplay: '₩22,900',
        perDayDisplay: '₩763',
        installment3Display: '₩7,633',
      },
      '3_months': {
        unitAmount: 42900,
        totalDisplay: '₩42,900',
        perMonthDisplay: '₩14,300',
        perDayDisplay: '₩477',
        installment3Display: '₩14,300',
      },
      '6_months': {
        unitAmount: 68900,
        totalDisplay: '₩68,900',
        perMonthDisplay: '₩11,483',
        perDayDisplay: '₩383',
        installment3Display: '₩22,967',
      },
    },
  },
};

export function getPricingForLanguage(lang: SupportedLanguage): RegionalPricing {
  return REGIONAL_PRICING[lang] || REGIONAL_PRICING.en;
}

const EURO_COUNTRIES = new Set([
  'IT', 'FR', 'DE', 'ES', 'PT', 'AT', 'BE', 'NL', 'IE', 'FI', 'GR',
  'SK', 'SI', 'LT', 'LV', 'EE', 'CY', 'MT', 'LU', 'HR', 'CH', 'SE',
  'DK', 'NO', 'CZ', 'HU', 'RO', 'BG', 'GB', 'RU',
]);

/**
 * Resolve a moeda e tabela PPP pelo país real do IP (x-vercel-ip-country),
 * preservando o idioma (stripeLocale e monthUnitShort) escolhido pelo usuário.
 * Exemplo: brasileiro na Itália (?lang=pt, country=IT) -> textos em PT, cobrança em EUR (€).
 * Brasileiro no Brasil com iPhone em inglês (?lang=en, country=BR) -> textos em EN, cobrança em BRL (R$).
 */
export function getPricingForRegion(
  lang: SupportedLanguage,
  countryCode?: string | null
): RegionalPricing {
  const langPricing = getPricingForLanguage(lang);
  const cc = (countryCode || '').trim().toUpperCase();
  if (!cc || cc.length !== 2) {
    return langPricing;
  }

  let baseSource: RegionalPricing;
  if (cc === 'BR') {
    baseSource = REGIONAL_PRICING.pt;
  } else if (cc === 'PL') {
    baseSource = REGIONAL_PRICING.pl;
  } else if (cc === 'TR') {
    baseSource = REGIONAL_PRICING.tr;
  } else if (cc === 'JP') {
    baseSource = REGIONAL_PRICING.ja;
  } else if (cc === 'KR') {
    baseSource = REGIONAL_PRICING.ko;
  } else if (EURO_COUNTRIES.has(cc)) {
    baseSource = REGIONAL_PRICING.it;
  } else {
    baseSource = REGIONAL_PRICING.en;
  }

  return {
    currency: baseSource.currency,
    plans: baseSource.plans,
    stripeLocale: langPricing.stripeLocale,
    monthUnitShort: langPricing.monthUnitShort,
  };
}
