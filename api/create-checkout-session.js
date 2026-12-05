const https = require('https');
const { getUserFromRequest } = require('./_lib/billing');

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY;
const STRIPE_PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

const PLANS = {
  '1_month': { name: 'VertiCam Pro — 1 Month', intervalCount: 1 },
  '3_months': { name: 'VertiCam Pro — 3 Months', intervalCount: 3 },
  '6_months': { name: 'VertiCam Pro — 6 Months', intervalCount: 6 }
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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!STRIPE_SECRET_KEY) {
      return res.status(500).json({ error: 'STRIPE_SECRET_KEY is not configured' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const planId = PLANS[body.planId] ? body.planId : '3_months';
    // Se o atleta já está logado, a compra fica vinculada ao id dele (não depende do e-mail)
    let authUser = null;
    try {
      authUser = await getUserFromRequest(req);
    } catch {
      authUser = null;
    }
    const email = (authUser && authUser.email) || body.email || undefined;
    const uiMode = body.uiMode === 'hosted' ? 'hosted' : 'embedded_page';
    const langCode = String(body.language || 'en').toLowerCase().split('-')[0];
    const ipCountry = req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || '';
    const currencyKey = resolveCurrencyByCountry(ipCountry, langCode);
    const region = CURRENCY_PRICING[currencyKey] || CURRENCY_PRICING.usd;
    const stripeLocale = LANG_TO_LOCALE[langCode] || 'en';
    const plan = PLANS[planId];

    const origin = req.headers.origin || 'https://verticam.vercel.app';
    const returnUrl = `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`;

    const params = [
      `ui_mode=${encodeURIComponent(uiMode)}`,
      `mode=subscription`,
      `line_items[0][quantity]=1`,
      `line_items[0][price_data][currency]=${encodeURIComponent(region.currency)}`,
      `line_items[0][price_data][product_data][name]=${encodeURIComponent(plan.name)}`,
      `line_items[0][price_data][unit_amount]=${encodeURIComponent(region.amounts[planId])}`,
      `line_items[0][price_data][recurring][interval]=month`,
      `line_items[0][price_data][recurring][interval_count]=${encodeURIComponent(plan.intervalCount)}`,
      `allow_promotion_codes=true`,
      `locale=${encodeURIComponent(stripeLocale)}`,
      `metadata[plan_id]=${encodeURIComponent(planId)}`,
      `metadata[country]=${encodeURIComponent(ipCountry || 'XX')}`,
      `subscription_data[metadata][plan_id]=${encodeURIComponent(planId)}`,
      `metadata[ads_consent]=${body.adsConsent === true ? '1' : '0'}`
    ];

    if (uiMode === 'embedded_page') {
      params.push(`return_url=${encodeURIComponent(returnUrl)}`);
    } else {
      params.push(`success_url=${encodeURIComponent(`${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`)}`);
      params.push(`cancel_url=${encodeURIComponent(`${origin}/?payment=cancel`)}`);
    }

    if (authUser && authUser.id) {
      params.push(`client_reference_id=${encodeURIComponent(authUser.id)}`);
      params.push(`metadata[user_id]=${encodeURIComponent(authUser.id)}`);
      params.push(`subscription_data[metadata][user_id]=${encodeURIComponent(authUser.id)}`);
    }

    if (email && typeof email === 'string' && email.includes('@')) {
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
