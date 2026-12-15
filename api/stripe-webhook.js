const crypto = require('crypto');
const { sendMetaCapiEvent } = require('./meta-capi');
const { recordSaleAttribution, recordInvoiceRevenue } = require('./_lib/attribution');
const { sendWelcomeEmail } = require('./_lib/welcomeEmail');
const {
  ACTIVE_STATUSES,
  STRIPE_SECRET_KEY,
  httpsJson: httpsJsonRequest,
  stripe,
  supabaseAdminHeaders: buildSupabaseAdminHeaders,
  planFromSubscription,
  promoteDefaultPaymentMethod,
} = require('./_lib/billing');

const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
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

async function fetchStripeCustomerEmail(customerId) {
  if (!customerId || !STRIPE_SECRET_KEY) return null;
  try {
    const res = await stripe(`/v1/customers/${encodeURIComponent(customerId)}`);
    if (res.status === 200 && res.data && res.data.email) {
      return String(res.data.email).trim().toLowerCase();
    }
  } catch {
    // Non-fatal
  }
  return null;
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
  // 1º o id do usuário (vem do checkout feito logado), depois o cliente Stripe.
  // NUNCA pelo e-mail: como o Supabase confirma e-mail automaticamente, qualquer um poderia
  // criar conta com o e-mail de quem acabou de pagar e ficar com a assinatura. Quem compra
  // antes de criar a conta é ligado depois pelo /api/sync-subscription com a sessão do checkout.
  if (userId && /^[0-9a-f-]{36}$/i.test(userId)) {
    filters.push(`user_id=eq.${encodeURIComponent(userId)}`);
  }
  if (stripeCustomerId) {
    filters.push(`stripe_customer_id=eq.${encodeURIComponent(stripeCustomerId)}`);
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

    if (res.status >= 200 && res.status < 300 && Array.isArray(res.data) && res.data.length > 0) {
      return { updated: true, count: res.data.length, mode: 'full' };
    }
  }

  return { updated: false, reason: 'profile_not_found_yet' };
}

// Reembolso total = fim da assinatura na hora (sem esperar o fim do período e sem nova cobrança).
// Descobre a assinatura daquela cobrança pela fatura; se não achar, só cancela quando o cliente
// tiver exatamente uma assinatura ativa (nunca cancela "no escuro" mais de uma).
async function cancelSubscriptionForRefundedCharge(charge) {
  const customerId = typeof charge.customer === 'string' ? charge.customer : null;
  const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : null;
  if (!customerId) return { canceled: [], reason: 'no_customer' };

  let subscriptionIds = [];
  if (paymentIntentId) {
    const ip = await stripe(
      `/v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=${encodeURIComponent(paymentIntentId)}&limit=1&expand[]=data.invoice`
    );
    const inv = ip.status < 300 && ip.data && ip.data.data && ip.data.data[0] ? ip.data.data[0].invoice : null;
    const subId =
      inv && typeof inv === 'object' && inv.parent && inv.parent.subscription_details
        ? inv.parent.subscription_details.subscription
        : null;
    if (typeof subId === 'string') subscriptionIds = [subId];
  }
  if (subscriptionIds.length === 0) {
    const list = await stripe(`/v1/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=10`);
    const alive = ((list.data && list.data.data) || []).filter((s) =>
      ['active', 'trialing', 'past_due', 'unpaid', 'incomplete'].includes(s.status)
    );
    if (alive.length === 1) subscriptionIds = [alive[0].id];
    else return { canceled: [], reason: alive.length ? 'ambiguous_subscriptions' : 'no_active_subscription' };
  }

  const canceled = [];
  for (const subId of subscriptionIds) {
    // Já encerrada (ex.: reembolso pedido pelo app, que cancela antes do webhook chegar): nada a fazer.
    const cur = await stripe(`/v1/subscriptions/${encodeURIComponent(subId)}`);
    if (cur.status < 300 && cur.data && ['canceled', 'incomplete_expired'].includes(cur.data.status)) {
      canceled.push(subId);
      continue;
    }
    const r = await stripe(`/v1/subscriptions/${encodeURIComponent(subId)}`, {
      method: 'DELETE',
      form: { invoice_now: 'false', prorate: 'false' },
      idempotencyKey: `refund-cancel-${charge.id}-${subId}`,
    });
    const errMsg = String((r.data && r.data.error && r.data.error.message) || '');
    if (r.status < 300 || /canceled/i.test(errMsg) || (r.status === 404 && /No such subscription/i.test(errMsg))) {
      canceled.push(subId);
    } else {
      throw new Error(`cancel ${subId} failed: ${r.status} ${(r.data && r.data.error && r.data.error.message) || ''}`);
    }
  }
  return { canceled };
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
    if (eventType === 'checkout.session.completed' || eventType === 'checkout.session.async_payment_succeeded') {
      const paid =
        eventType === 'checkout.session.async_payment_succeeded' ||
        obj.payment_status === 'paid' ||
        obj.payment_status === 'no_payment_required';
      if (paid) {
        syncResult = await updateSupabaseProfile({
          userId,
          stripeCustomerId,
          stripeSubscriptionId,
          isSubscribed: true,
          subscriptionStatus: 'active',
          subscriptionPlan: planId,
          subscriptionCurrency: currency,
        });

        // Cartão do checkout vira o padrão do cliente → "assinar de novo" com um clique
        await promoteDefaultPaymentMethod(stripeCustomerId, stripeSubscriptionId);

        // Painel de origem: grava de onde veio esta venda (metadata vc_* do checkout)
        try {
          await recordSaleAttribution(obj, {
            userId,
            subscriptionId: stripeSubscriptionId,
            customerId: stripeCustomerId,
            planId,
          });
        } catch (err) {
          console.error('[stripe-webhook] attribution error:', err && err.message);
        }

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

        // E-mail automático de boas-vindas com botão direto para ativar/entrar no app (PT, IT, EN)
        await sendWelcomeEmail({
          to: email,
          sessionId: obj.id || null,
          locale: obj.locale || null,
          currency,
        });
      }
    } else if (eventType === 'invoice.paid') {
      // Painel: receita real (1ª cobrança ou renovação), convertida em BRL pela Stripe
      try {
        await recordInvoiceRevenue(obj);
      } catch (err) {
        console.error('[stripe-webhook] revenue error:', err && err.message);
      }
      syncResult = await updateSupabaseProfile({
        userId,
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
        stripeCustomerId,
        stripeSubscriptionId,
        isSubscribed: ACTIVE_STATUSES.has(status),
        subscriptionStatus: status,
        subscriptionPlan: planId,
        subscriptionCurrency: currency,
        currentPeriodEndIso,
        onlyIfSubscriptionId: stripeSubscriptionId,
      });
    } else if (eventType === 'charge.refunded') {
      // Só reembolso TOTAL cancela; reembolso parcial (ex.: desconto) não mexe na assinatura.
      if (obj.refunded === true) {
        const result = await cancelSubscriptionForRefundedCharge(obj);
        if (result.canceled.length > 0) {
          for (const subId of result.canceled) {
            syncResult = await updateSupabaseProfile({
              stripeCustomerId,
              stripeSubscriptionId: subId,
              isSubscribed: false,
              subscriptionStatus: 'canceled',
              onlyIfSubscriptionId: subId,
            });
          }
          stripeSubscriptionId = result.canceled[0];
        } else {
          console.warn('[stripe-webhook] refund without subscription to cancel:', obj.id, result.reason);
          syncResult = { skipped: true, reason: result.reason };
        }
      } else {
        syncResult = { skipped: true, reason: 'partial_refund' };
      }
    } else if (eventType === 'customer.subscription.deleted') {
      syncResult = await updateSupabaseProfile({
        userId,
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
