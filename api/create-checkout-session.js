const https = require('https');

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY;
const STRIPE_PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

const PRICES_EUR = {
  '1_month': 'price_1UTol4GS4W9CZHGineHZpAN2',
  '3_months': 'price_1UTol5GS4W9CZHGiNLpulrOw',
  '6_months': 'price_1UTol6GS4W9CZHGiPfsbJceK'
};

const PRODUCTS = {
  '1_month': { id: 'prod_VUoNiDMn2Tvads', intervalCount: 1 },
  '3_months': { id: 'prod_VUoNNVxxJTlPf5', intervalCount: 3 },
  '6_months': { id: 'prod_VUoNBAsJB2KNpc', intervalCount: 6 }
};

// Tabela espelhada de preços PPP por moeda (sincronizada com src/config/pricing.ts)
const CURRENCY_PRICING = {
  brl: { currency: 'brl', amounts: { '1_month': 3990, '3_months': 7490, '6_months': 11990 } },
  eur: { currency: 'eur', amounts: { '1_month': 1999, '3_months': 3799, '6_months': 5999 } },
  usd: { currency: 'usd', amounts: { '1_month': 1999, '3_months': 3799, '6_months': 5999 } },
  pln: { currency: 'pln', amounts: { '1_month': 4999, '3_months': 9499, '6_months': 14999 } },
  try: { currency: 'try', amounts: { '1_month': 24990, '3_months': 46990, '6_months': 74990 } },
  jpy: { currency: 'jpy', amounts: { '1_month': 2480, '3_months': 4680, '6_months': 7480 } },
  krw: { currency: 'krw', amounts: { '1_month': 22900, '3_months': 42900, '6_months': 68900 } }
};

const LANG_TO_LOCALE = {
  pt: 'pt-BR', it: 'it', fr: 'fr', de: 'de', es: 'es',
  ru: 'ru', en: 'en', pl: 'pl', tr: 'tr', ja: 'ja', ko: 'ko'
};

const LANG_TO_DEFAULT_CURRENCY = {
  pt: 'brl', it: 'eur', fr: 'eur', de: 'eur', es: 'eur',
  ru: 'eur', en: 'usd', pl: 'pln', tr: 'try', ja: 'jpy', ko: 'krw'
};

const EURO_COUNTRIES = new Set([
  'IT', 'FR', 'DE', 'ES', 'PT', 'AT', 'BE', 'NL', 'IE', 'FI', 'GR',
  'SK', 'SI', 'LT', 'LV', 'EE', 'CY', 'MT', 'LU', 'HR', 'CH', 'SE',
  'DK', 'NO', 'CZ', 'HU', 'RO', 'BG', 'GB', 'RU'
]);

function resolveCurrencyByCountry(countryCode, fallbackLang) {
  const cc = String(countryCode || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && cc !== 'XX') {
    if (cc === 'BR') return 'brl';
    if (cc === 'PL') return 'pln';
    if (cc === 'TR') return 'try';
    if (cc === 'JP') return 'jpy';
    if (cc === 'KR') return 'krw';
    if (EURO_COUNTRIES.has(cc)) return 'eur';
    return 'usd';
  }
  return LANG_TO_DEFAULT_CURRENCY[fallbackLang] || 'usd';
}

module.exports = async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const planId = PRODUCTS[body.planId] ? body.planId : '3_months';
    const email = body.email || undefined;
    const uiMode = body.uiMode || 'embedded_page';
    const langCode = String(body.language || 'en').toLowerCase().split('-')[0];
    const ipCountry = req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || '';
    const currencyKey = resolveCurrencyByCountry(ipCountry, langCode);
    const region = CURRENCY_PRICING[currencyKey] || CURRENCY_PRICING.usd;
    const stripeLocale = LANG_TO_LOCALE[langCode] || 'en';
    const product = PRODUCTS[planId];

    const origin = req.headers.origin || 'https://verticam.vercel.app';
    const returnUrl = `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`;

    const params = [
      `ui_mode=${encodeURIComponent(uiMode)}`,
      `mode=subscription`,
      `line_items[0][quantity]=1`,
      `allow_promotion_codes=true`,
      `locale=${encodeURIComponent(stripeLocale)}`,
      `metadata[plan_id]=${encodeURIComponent(planId)}`,
      `metadata[country]=${encodeURIComponent(ipCountry || 'XX')}`,
      `subscription_data[metadata][plan_id]=${encodeURIComponent(planId)}`
    ];

    if (region.currency === 'eur' && PRICES_EUR[planId]) {
      params.push(`line_items[0][price]=${encodeURIComponent(PRICES_EUR[planId])}`);
    } else {
      params.push(`line_items[0][price_data][currency]=${encodeURIComponent(region.currency)}`);
      params.push(`line_items[0][price_data][product]=${encodeURIComponent(product.id)}`);
      params.push(`line_items[0][price_data][unit_amount]=${encodeURIComponent(region.amounts[planId])}`);
      params.push(`line_items[0][price_data][recurring][interval]=month`);
      params.push(`line_items[0][price_data][recurring][interval_count]=${encodeURIComponent(product.intervalCount)}`);
    }

    if (uiMode === 'embedded_page') {
      params.push(`return_url=${encodeURIComponent(returnUrl)}`);
    } else {
      params.push(`success_url=${encodeURIComponent(`${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`)}`);
      params.push(`cancel_url=${encodeURIComponent(`${origin}/?payment=cancel`)}`);
    }

    if (email && email.includes('@')) {
      params.push(`customer_email=${encodeURIComponent(email.trim())}`);
    }

    const postData = params.join('&');

    const options = {
      hostname: 'api.stripe.com',
      port: 443,
      path: '/v1/checkout/sessions',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const stripeReq = https.request(options, (stripeRes) => {
      let data = '';
      stripeRes.on('data', chunk => data += chunk);
      stripeRes.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (stripeRes.statusCode >= 400) {
            return res.status(stripeRes.statusCode).json({ error: parsed.error?.message || 'Stripe error' });
          }
          return res.status(200).json({ 
            clientSecret: parsed.client_secret, 
            sessionId: parsed.id,
            url: parsed.url,
            publishableKey: STRIPE_PUBLISHABLE_KEY
          });
        } catch (e) {
          return res.status(500).json({ error: 'Failed to parse Stripe response' });
        }
      });
    });

    stripeReq.on('error', (err) => {
      return res.status(500).json({ error: err.message });
    });

    stripeReq.write(postData);
    stripeReq.end();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
