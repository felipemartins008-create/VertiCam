const { CURRENCY_PRICING, getUserFromRequest, getProfileByUserId, getPriceId, isPlanId, stripe } = require('./_lib/billing');
const { attributionToMetadata } = require('./_lib/attribution');

const PIX_MANDATE_BY_PLAN = {
  '1_month': { schedule: 'monthly', reference: 'VertiCam Pro Mensal' },
  '3_months': { schedule: 'quarterly', reference: 'VertiCam Pro Trimestral' },
  '6_months': { schedule: 'halfyearly', reference: 'VertiCam Pro Semestral' },
};

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY;
const STRIPE_PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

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
    const planId = isPlanId(body.planId) ? body.planId : '3_months';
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
    let currency = resolveCurrencyByCountry(ipCountry, langCode);
    // Diagnóstico (só com o segredo das rotinas): força a moeda para testar o que a conta Stripe aceita
    const cronSecret = process.env.CRON_SECRET || '';
    const isDiagnostic = Boolean(cronSecret) && String(req.headers.authorization || '') === `Bearer ${cronSecret}`;
    if (isDiagnostic && typeof body.testCurrency === 'string' && /^[a-z]{3}$/.test(body.testCurrency)) {
      currency = body.testCurrency;
    }
    const stripeLocale = LANG_TO_LOCALE[langCode] || 'en';

    // Cliente que volta: reaproveita o cadastro na Stripe (cartão salvo aparece no checkout)
    // e mantém a moeda da assinatura anterior.
    let customerId = null;
    if (authUser && authUser.id) {
      const profile = await getProfileByUserId(authUser.id).catch(() => null);
      if (profile && profile.stripe_customer_id) {
        const c = await stripe(`/v1/customers/${encodeURIComponent(profile.stripe_customer_id)}`);
        if (c.status === 200 && c.data && !c.data.deleted) {
          customerId = c.data.id;
          if (c.data.currency) currency = String(c.data.currency).toLowerCase();
          else if (profile.subscription_currency) currency = String(profile.subscription_currency).toLowerCase();
        }
      }
    }

    // Se a conta Stripe não aceitar a moeda do cliente, cobra em real (nunca trava a venda)
    let priceId;
    try {
      priceId = await getPriceId(planId, currency);
    } catch (e) {
      console.error(`[create-checkout-session] preço em ${currency} indisponível, usando BRL:`, e && e.message);
      currency = 'brl';
      priceId = await getPriceId(planId, 'brl');
    }

    const origin = req.headers.origin || 'https://verticam.vercel.app';
    const returnUrl = `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`;

    const form = {
      ui_mode: uiMode,
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      allow_promotion_codes: 'true',
      locale: stripeLocale,
      metadata: {
        plan_id: planId,
        country: ipCountry || 'XX',
        ads_consent: body.adsConsent === true ? '1' : '0',
      },
      subscription_data: { metadata: { plan_id: planId } },
    };

    // Origem do visitante (UTMs/links curtos): fica na compra e na assinatura, para o painel
    // saber de onde veio cada venda e cada renovação, sem depender do pixel.
    const attributionMeta = attributionToMetadata(body.attribution);
    Object.assign(form.metadata, attributionMeta);
    Object.assign(form.subscription_data.metadata, attributionMeta);

    if (uiMode === 'embedded_page') {
      form.return_url = returnUrl;
    } else {
      form.success_url = returnUrl;
      form.cancel_url = `${origin}/?payment=cancel`;
    }

    if (authUser && authUser.id) {
      form.client_reference_id = authUser.id;
      form.metadata.user_id = authUser.id;
      form.subscription_data.metadata.user_id = authUser.id;
    }

    if (customerId) {
      form.customer = customerId;
      form.saved_payment_method_options = { allow_redisplay_filters: ['always', 'limited', 'unspecified'] };
    } else if (email && typeof email === 'string' && email.includes('@')) {
      form.customer_email = email.trim();
    }

    if (currency === 'brl' && PIX_MANDATE_BY_PLAN[planId] && CURRENCY_PRICING.brl[planId]) {
      const pixPlan = PIX_MANDATE_BY_PLAN[planId];
      form.payment_method_options = {
        pix: {
          mandate_options: {
            payment_schedule: pixPlan.schedule,
            amount_type: 'maximum',
            amount: CURRENCY_PRICING.brl[planId],
            reference: pixPlan.reference,
          },
        },
      };
    }

    let created = await stripe('/v1/checkout/sessions', { method: 'POST', form });
    const errMsg = String((created.data && created.data.error && created.data.error.message) || '').toLowerCase();
    if (created.status === 400 && currency !== 'brl' && /currenc|moeda/.test(errMsg)) {
      console.error(`[create-checkout-session] Stripe recusou ${currency}, usando BRL:`, errMsg);
      currency = 'brl';
      form.line_items = [{ price: await getPriceId(planId, 'brl'), quantity: 1 }];
      created = await stripe('/v1/checkout/sessions', { method: 'POST', form });
    }
    let badParam = String((created.data && created.data.error && created.data.error.param) || '');
    if (created.status === 400 && badParam.startsWith('payment_method_options')) {
      // Versão da API ou conta sem suporte a pix.mandate_options no Checkout: segue com padrão da Stripe
      console.warn('[create-checkout-session] removendo payment_method_options.pix:', created.data && created.data.error && created.data.error.message);
      delete form.payment_method_options;
      created = await stripe('/v1/checkout/sessions', { method: 'POST', form });
      badParam = String((created.data && created.data.error && created.data.error.param) || '');
    }
    if (created.status === 400 && badParam.startsWith('saved_payment_method_options')) {
      // Conta/versão da API sem esse recurso: segue sem listar cartões salvos
      delete form.saved_payment_method_options;
      created = await stripe('/v1/checkout/sessions', { method: 'POST', form });
    }
    if (created.status >= 400 || !created.data) {
      console.error('[create-checkout-session] stripe error:', created.data && created.data.error);
      return res.status(502).json({ error: 'checkout_unavailable' });
    }
    return res.status(200).json({
      clientSecret: created.data.client_secret,
      sessionId: created.data.id,
      url: created.data.url,
      publishableKey: STRIPE_PUBLISHABLE_KEY,
      currency,
      ...(isDiagnostic ? { diagnostic: true } : {}),
    });
  } catch (err) {
    console.error('[create-checkout-session] error:', err);
    return res.status(500).json({ error: 'checkout_unavailable' });
  }
};
