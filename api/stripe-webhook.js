const crypto = require('crypto');
const https = require('https');
const { sendMetaCapiEvent } = require('./meta-capi');
const { planFromSubscription, promoteDefaultPaymentMethod } = require('./_lib/billing');

const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// past_due = Stripe ainda está tentando cobrar: mantém o acesso durante as novas tentativas
const ACTIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);
const TIMESTAMP_TOLERANCE_SEC = 300; // 5 minutes

// Lê os bytes EXATOS enviados pelo Stripe (necessário para validar a assinatura).
// Lê o stream primeiro, sem tocar em req.body (na Vercel, acessar req.body dispara o
// parser JSON e o texto re-serializado não bate com a assinatura).
function readRawBody(req) {
  return new Promise((resolve, reject) => {
    if (req.readableEnded) {
      // Stream já consumido por outra camada: só serve se veio como Buffer/string
      const b = req.body;
      if (Buffer.isBuffer(b)) return resolve(b);
      if (typeof b === 'string') return resolve(Buffer.from(b, 'utf8'));
      return reject(new Error('raw_body_unavailable'));
    }
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function verifyStripeSignature(rawBodyBuffer, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;

  const parts = String(signatureHeader).split(',');
  let timestamp = null;
  const signatures = [];

  for (const part of parts) {
    const [key, value] = part.trim().split('=');
    if (key === 't') timestamp = Number(value);
    if (key === 'v1' && value) signatures.push(value);
  }

  if (!timestamp || !signatures.length) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > TIMESTAMP_TOLERANCE_SEC) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBodyBuffer.toString('utf8')}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSig, 'hex');
  return signatures.some((sig) => {
    try {
      const sigBuf = Buffer.from(sig, 'hex');
      if (sigBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

function httpsJsonRequest(urlString, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(urlString);
    const payload = body !== null ? (typeof body === 'string' ? body : JSON.stringify(body)) : null;

    const reqHeaders = { ...headers };
    if (payload !== null && !reqHeaders['Content-Length']) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = https.request(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch {
            json = { raw };
          }
          resolve({ status: res.statusCode || 500, data: json });
        });
      }
    );

    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function fetchStripeCustomerEmail(customerId) {
  if (!customerId || !STRIPE_SECRET_KEY) return null;
  try {
    const res = await httpsJsonRequest(`https://api.stripe.com/v1/customers/${encodeURIComponent(customerId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${STRIPE_SECRET_KEY}` },
    });
    if (res.status === 200 && res.data && res.data.email) {
      return String(res.data.email).trim().toLowerCase();
    }
  } catch {
    // Non-fatal
  }
  return null;
}

function buildSupabaseAdminHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    'Content-Type': 'application/json',
    ...extra,
  };
  // New Supabase opaque secret keys (sb_secret_...) must NOT be sent as Bearer JWT;
  // legacy JWT service_role keys (eyJ...) require Authorization: Bearer.
  if (SUPABASE_SERVICE_ROLE_KEY && !SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;
  }
  return headers;
}

async function recordWebhookEvent(eventRow) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    await httpsJsonRequest(`${SUPABASE_URL}/rest/v1/stripe_webhook_events`, {
      method: 'POST',
      headers: buildSupabaseAdminHeaders({
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      }),
      body: eventRow,
    });
  } catch {
    // Table may not exist yet before migration — non-fatal
  }
}

async function updateSupabaseProfile({
  userId,
  email,
  stripeCustomerId,
  stripeSubscriptionId,
  isSubscribed,
  subscriptionStatus,
  subscriptionPlan,
  subscriptionCurrency,
  currentPeriodEndIso,
  onlyIfSubscriptionId,
}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return { updated: false, reason: 'missing_supabase_env' };
  }

  const baseHeaders = buildSupabaseAdminHeaders({
    Prefer: 'return=representation',
  });

  const fullPatch = { updated_at: new Date().toISOString() };
  // isSubscribed undefined = não mexe no acesso (ex.: falha de cobrança em nova tentativa)
  if (typeof isSubscribed === 'boolean') fullPatch.is_subscribed = isSubscribed;

  if (stripeCustomerId) fullPatch.stripe_customer_id = stripeCustomerId;
  if (stripeSubscriptionId) fullPatch.stripe_subscription_id = stripeSubscriptionId;
  if (subscriptionStatus) fullPatch.subscription_status = subscriptionStatus;
  if (subscriptionPlan) fullPatch.subscription_plan = subscriptionPlan;
  if (subscriptionCurrency) fullPatch.subscription_currency = subscriptionCurrency;
  if (currentPeriodEndIso) fullPatch.subscription_current_period_end = currentPeriodEndIso;

  const filters = [];
  // 1º o id do usuário (vem do checkout feito logado), depois o cliente Stripe, por último o e-mail
  if (userId && /^[0-9a-f-]{36}$/i.test(userId)) {
    filters.push(`user_id=eq.${encodeURIComponent(userId)}`);
  }
  if (stripeCustomerId) {
    filters.push(`stripe_customer_id=eq.${encodeURIComponent(stripeCustomerId)}`);
  }
  if (email) {
    filters.push(`email=eq.${encodeURIComponent(email.trim().toLowerCase())}`);
  }

  // Eventos de uma assinatura antiga (ex.: a cancelada, depois que o atleta assinou de novo)
  // não podem mexer no perfil que já aponta para a assinatura nova.
  const guard = onlyIfSubscriptionId
    ? `&or=(stripe_subscription_id.is.null,stripe_subscription_id.eq.${encodeURIComponent(onlyIfSubscriptionId)})`
    : '';

  for (const filter of filters) {
    const res = await httpsJsonRequest(`${SUPABASE_URL}/rest/v1/profiles?${filter}${guard}`, {
      method: 'PATCH',
      headers: baseHeaders,
      body: fullPatch,
    });

    // If extended columns don't exist yet (400), retry with minimal patch
    if (res.status === 400 && email && typeof isSubscribed === 'boolean') {
      const minimalRes = await httpsJsonRequest(
        `${SUPABASE_URL}/rest/v1/profiles?email=eq.${encodeURIComponent(email.trim().toLowerCase())}`,
        {
          method: 'PATCH',
          headers: baseHeaders,
          body: {
            is_subscribed: Boolean(isSubscribed),
            updated_at: new Date().toISOString(),
          },
        }
      );
      if (minimalRes.status >= 200 && minimalRes.status < 300 && Array.isArray(minimalRes.data) && minimalRes.data.length > 0) {
        return { updated: true, count: minimalRes.data.length, mode: 'minimal' };
      }
    }

    if (res.status >= 200 && res.status < 300 && Array.isArray(res.data) && res.data.length > 0) {
      return { updated: true, count: res.data.length, mode: 'full' };
    }
  }

  return { updated: false, reason: 'profile_not_found_yet' };
}

const handler = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!STRIPE_WEBHOOK_SECRET) {
    return res.status(500).json({ error: 'STRIPE_WEBHOOK_SECRET is not configured' });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch (err) {
    console.error('[stripe-webhook] raw body unavailable — signature cannot be verified:', err && err.message);
    return res.status(400).json({ error: 'Failed to read raw request body' });
  }

  const sigHeader = req.headers['stripe-signature'];
  if (!verifyStripeSignature(rawBody, sigHeader, STRIPE_WEBHOOK_SECRET)) {
    return res.status(400).json({ error: 'Invalid Stripe webhook signature' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }

  const eventType = event.type;
  const obj = (event.data && event.data.object) || {};

  let email =
    (obj.customer_details && obj.customer_details.email) ||
    obj.customer_email ||
    obj.receipt_email ||
    null;
  const stripeCustomerId = typeof obj.customer === 'string' ? obj.customer : null;
  // API nova do Stripe: na fatura o id da assinatura fica em parent.subscription_details
  const parentSubscription =
    obj.parent && obj.parent.subscription_details && typeof obj.parent.subscription_details.subscription === 'string'
      ? obj.parent.subscription_details.subscription
      : null;
  let stripeSubscriptionId =
    typeof obj.subscription === 'string'
      ? obj.subscription
      : parentSubscription
      ? parentSubscription
      : eventType.startsWith('customer.subscription.')
      ? obj.id
      : null;

  if (!email && stripeCustomerId) {
    email = await fetchStripeCustomerEmail(stripeCustomerId);
  }

  // Plano: na assinatura vem do preço (metadata fica velha depois de uma troca de plano);
  // no checkout vem da metadata da sessão; nas faturas não mexemos no plano.
  const planId = eventType.startsWith('customer.subscription.')
    ? planFromSubscription(obj)
    : eventType === 'checkout.session.completed'
    ? (obj.metadata && obj.metadata.plan_id) || null
    : null;
  const userId =
    obj.client_reference_id ||
    (obj.metadata && obj.metadata.user_id) ||
    (obj.subscription_details && obj.subscription_details.metadata && obj.subscription_details.metadata.user_id) ||
    (obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.metadata &&
      obj.parent.subscription_details.metadata.user_id) ||
    null;
  const currency = obj.currency ? String(obj.currency).toLowerCase() : null;
  const amountTotal = typeof obj.amount_total === 'number'
    ? obj.amount_total
    : typeof obj.amount_paid === 'number'
    ? obj.amount_paid
    : null;
  // Versões novas da API do Stripe movem current_period_end para os itens da assinatura
  const periodEndTs =
    typeof obj.current_period_end === 'number'
      ? obj.current_period_end
      : obj.items && obj.items.data && obj.items.data[0] && typeof obj.items.data[0].current_period_end === 'number'
      ? obj.items.data[0].current_period_end
      : null;
  const currentPeriodEndIso = periodEndTs ? new Date(periodEndTs * 1000).toISOString() : null;

  let syncResult = { skipped: true };

  try {
    if (eventType === 'checkout.session.completed') {
      const paid = obj.payment_status === 'paid' || obj.payment_status === 'no_payment_required';
      if (paid) {
        syncResult = await updateSupabaseProfile({
          userId,
          email,
          stripeCustomerId,
          stripeSubscriptionId,
          isSubscribed: true,
          subscriptionStatus: 'active',
          subscriptionPlan: planId,
          subscriptionCurrency: currency,
        });

        // Cartão do checkout vira o padrão do cliente → "assinar de novo" com um clique
        await promoteDefaultPaymentMethod(stripeCustomerId, stripeSubscriptionId);

        // Dispara Purchase server-side na Meta CAPI (desduplicado via event_id = purchase_<session_id>)
        // GDPR: só se o comprador aceitou cookies de marketing no site (metadata.ads_consent = '1')
        const adsConsent = Boolean(obj.metadata && obj.metadata.ads_consent === '1');
        const isZeroDecimal = currency === 'jpy' || currency === 'krw';
        const purchaseValue =
          typeof amountTotal === 'number'
            ? isZeroDecimal
              ? amountTotal
              : Math.round(amountTotal) / 100
            : undefined;
        if (adsConsent) await sendMetaCapiEvent({
          eventName: 'Purchase',
          eventId: obj.id ? `purchase_${obj.id}` : `purchase_${event.id}`,
          eventSourceUrl: obj.success_url || 'https://verticam.vercel.app',
          email,
          country: (obj.metadata && obj.metadata.country) || (obj.customer_details && obj.customer_details.address && obj.customer_details.address.country) || undefined,
          customData: {
            currency: (currency || 'eur').toUpperCase(),
            value: purchaseValue ?? 0,
            content_name: planId ? `VertiCam Pro (${planId})` : 'VertiCam Pro',
            content_type: 'product',
          },
        });
      }
    } else if (eventType === 'invoice.paid') {
      syncResult = await updateSupabaseProfile({
        userId,
        email,
        stripeCustomerId,
        stripeSubscriptionId,
        isSubscribed: true,
        subscriptionStatus: 'active',
        subscriptionCurrency: currency,
      });
    } else if (eventType === 'invoice.payment_failed') {
      // Não corta o acesso aqui: o Stripe tenta cobrar de novo. Se todas falharem,
      // chega customer.subscription.updated/deleted com o status final.
      syncResult = await updateSupabaseProfile({
        userId,
        email,
        stripeCustomerId,
        stripeSubscriptionId,
        isSubscribed: undefined,
        subscriptionStatus: 'past_due',
        subscriptionCurrency: currency,
        onlyIfSubscriptionId: stripeSubscriptionId,
      });
    } else if (eventType === 'customer.subscription.updated') {
      const status = String(obj.status || 'inactive');
      syncResult = await updateSupabaseProfile({
        userId,
        email,
        stripeCustomerId,
        stripeSubscriptionId,
        isSubscribed: ACTIVE_STATUSES.has(status),
        subscriptionStatus: status,
        subscriptionPlan: planId,
        subscriptionCurrency: currency,
        currentPeriodEndIso,
        onlyIfSubscriptionId: stripeSubscriptionId,
      });
    } else if (eventType === 'customer.subscription.deleted') {
      syncResult = await updateSupabaseProfile({
        userId,
        email,
        stripeCustomerId,
        stripeSubscriptionId,
        isSubscribed: false,
        subscriptionStatus: 'canceled',
        subscriptionPlan: planId,
        subscriptionCurrency: currency,
        currentPeriodEndIso,
        onlyIfSubscriptionId: stripeSubscriptionId,
      });
    }

    await recordWebhookEvent({
      event_id: event.id,
      event_type: eventType,
      customer_email: email,
      stripe_customer_id: stripeCustomerId,
      stripe_subscription_id: stripeSubscriptionId,
      status: obj.status || obj.payment_status || null,
      amount_total: amountTotal,
      currency,
    });
  } catch (err) {
    console.error('[stripe-webhook] sync error:', err);
    return res.status(500).json({ error: 'Webhook processing error' });
  }

  return res.status(200).json({
    received: true,
    eventType,
    syncResult,
  });
};

module.exports = handler;
module.exports.config = {
  api: {
    bodyParser: false,
  },
};
