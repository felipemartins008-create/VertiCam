// Rastreio próprio de origem: normalização, gravação no Supabase e receita vinda da Stripe.
const { httpsJson, stripe, supabaseAdminHeaders, planFromSubscription } = require('./billing');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');

const TOUCH_FIELDS = [
  'source', 'medium', 'campaign', 'adset', 'ad', 'campaign_id', 'adset_id', 'ad_id',
  'placement', 'referrer_host', 'landing_path', 'click_id_type',
];
const KEY_FIELDS = new Set(['source', 'medium', 'placement', 'click_id_type']);
const FIRST_FIELDS = ['source', 'medium', 'campaign'];

// Metadata da Stripe: chaves curtas (limite de 40 caracteres na chave e 500 no valor)
const META_KEYS = {
  visitor_id: 'vc_vid',
  source: 'vc_src',
  medium: 'vc_med',
  campaign: 'vc_cmp',
  adset: 'vc_set',
  ad: 'vc_ad',
  campaign_id: 'vc_cmp_id',
  adset_id: 'vc_set_id',
  ad_id: 'vc_ad_id',
  placement: 'vc_pl',
  referrer_host: 'vc_ref',
  landing_path: 'vc_lp',
  first_source: 'vc_fsrc',
  first_medium: 'vc_fmed',
  first_campaign: 'vc_fcmp',
  funnel: 'vc_fn',
};

function str(value, max = 150) {
  if (value === null || value === undefined) return null;
  const v = String(value).replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
  return v || null;
}

function key(value) {
  const v = str(value, 60);
  return v ? v.toLowerCase().replace(/\s+/g, '_') : null;
}

const FUNNELS = new Set(['quiz', 'lp', 'vsl']);
function normalizeFunnel(v) {
  return typeof v === 'string' && FUNNELS.has(v) ? v : null;
}

function isVisitorId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v);
}

/** Origem vinda do navegador → campos permitidos, com tamanho limitado. */
function sanitizeTouch(touch) {
  const out = {};
  if (!touch || typeof touch !== 'object') return out;
  for (const field of TOUCH_FIELDS) {
    const value = KEY_FIELDS.has(field) ? key(touch[field]) : str(touch[field], field.endsWith('_id') ? 40 : 150);
    if (value) out[field] = value;
  }
  return out;
}

function sanitizeFirst(first) {
  const out = {};
  if (!first || typeof first !== 'object') return out;
  if (key(first.source)) out.first_source = key(first.source);
  if (key(first.medium)) out.first_medium = key(first.medium);
  if (str(first.campaign)) out.first_campaign = str(first.campaign);
  return out;
}

/** Objeto plano do checkout (getCheckoutAttribution no app) → metadata da Stripe. */
function attributionToMetadata(attribution) {
  const meta = {};
  if (!attribution || typeof attribution !== 'object') return meta;
  const touch = sanitizeTouch(attribution);
  const first = {};
  for (const f of FIRST_FIELDS) {
    const v = f === 'campaign' ? str(attribution[`first_${f}`]) : key(attribution[`first_${f}`]);
    if (v) first[`first_${f}`] = v;
  }
  const flat = { ...touch, ...first };
  if (isVisitorId(attribution.visitor_id)) flat.visitor_id = attribution.visitor_id;
  const funnel = normalizeFunnel(attribution.funnel);
  if (funnel) flat.funnel = funnel;
  for (const [field, metaKey] of Object.entries(META_KEYS)) {
    if (flat[field]) meta[metaKey] = String(flat[field]).slice(0, 490);
  }
  return meta;
}

function metadataToAttribution(metadata) {
  const out = {};
  if (!metadata || typeof metadata !== 'object') return out;
  for (const [field, metaKey] of Object.entries(META_KEYS)) {
    if (metadata[metaKey]) out[field] = String(metadata[metaKey]);
  }
  return out;
}

async function supabaseInsert(table, row, { upsert = false, onConflict } = {}) {
  if (!SUPABASE_URL) return { ok: false, status: 0 };
  const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
  const res = await httpsJson(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'POST',
    headers: supabaseAdminHeaders({
      Prefer: `${upsert ? 'resolution=merge-duplicates' : 'resolution=ignore-duplicates'},return=minimal`,
    }),
    body: row,
  });
  // 409 = já registrado (ex.: mesma etapa do mesmo visitante no mesmo dia)
  return { ok: (res.status >= 200 && res.status < 300) || res.status === 409, status: res.status };
}

/** Grava a origem de uma compra concluída (checkout.session.completed). */
async function recordSaleAttribution(session, { userId, subscriptionId, customerId, planId } = {}) {
  if (!session || !session.id) return { ok: false };
  const attr = metadataToAttribution(session.metadata);
  const row = {
    checkout_session_id: session.id,
    created_at: session.created ? new Date(session.created * 1000).toISOString() : new Date().toISOString(),
    stripe_customer_id: customerId || null,
    stripe_subscription_id: subscriptionId || null,
    user_id: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : null,
    plan: planId || null,
    country: (session.metadata && session.metadata.country) || null,
    ...attr,
  };
  return supabaseInsert('sale_attributions', row, { upsert: true, onConflict: 'checkout_session_id' });
}

const ZERO_DECIMAL = new Set(['jpy', 'krw']);

function toBrl(amountMinor, currency) {
  if (typeof amountMinor !== 'number') return null;
  return ZERO_DECIMAL.has(String(currency || '').toLowerCase()) ? amountMinor : amountMinor / 100;
}

/** Valor que caiu na conta (BRL) de uma cobrança: bruto, taxa e líquido. */
async function chargeSettlement(chargeId) {
  if (!chargeId) return null;
  const res = await stripe(`/v1/charges/${encodeURIComponent(chargeId)}?expand[]=balance_transaction`);
  const bt = res.status === 200 && res.data && res.data.balance_transaction;
  if (!bt || typeof bt !== 'object') return null;
  return {
    gross: toBrl(bt.amount, bt.currency),
    fee: toBrl(bt.fee, bt.currency),
    net: toBrl(bt.net, bt.currency),
    settlementCurrency: bt.currency,
  };
}

async function invoiceChargeId(invoiceId) {
  const res = await stripe(
    `/v1/invoices/${encodeURIComponent(invoiceId)}?expand[]=payments.data.payment.payment_intent`
  );
  if (res.status !== 200 || !res.data) return { invoice: null, chargeId: null };
  const payments = (res.data.payments && res.data.payments.data) || [];
  for (const p of payments) {
    const payment = p && p.payment;
    if (!payment) continue;
    if (typeof payment.charge === 'string') return { invoice: res.data, chargeId: payment.charge };
    const pi = payment.payment_intent;
    if (pi && typeof pi === 'object' && pi.latest_charge) {
      return { invoice: res.data, chargeId: typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge.id };
    }
  }
  return { invoice: res.data, chargeId: null };
}

function invoiceSubscriptionId(invoice) {
  if (!invoice) return null;
  if (typeof invoice.subscription === 'string') return invoice.subscription;
  const details = invoice.parent && invoice.parent.subscription_details;
  return details && typeof details.subscription === 'string' ? details.subscription : null;
}

async function subscriptionPlan(subscriptionId) {
  if (!subscriptionId) return null;
  try {
    const res = await stripe(`/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
    return res.status === 200 ? planFromSubscription(res.data) : null;
  } catch {
    return null;
  }
}

/** Registra uma fatura paga (1ª compra ou renovação) com o valor em BRL. Idempotente. */
async function recordInvoiceRevenue(invoiceLike) {
  if (!invoiceLike || !invoiceLike.id || typeof invoiceLike.amount_paid !== 'number') return { ok: false };
  if (invoiceLike.amount_paid <= 0) return { ok: true, skipped: 'zero_amount' };
  let invoice = invoiceLike;
  let settlement = null;
  try {
    const found = await invoiceChargeId(invoiceLike.id);
    if (found.invoice) invoice = found.invoice;
    settlement = await chargeSettlement(found.chargeId);
  } catch {
    settlement = null;
  }
  const reason = invoice.billing_reason;
  const kind = reason === 'subscription_create' ? 'new' : reason === 'subscription_cycle' ? 'renewal' : 'other';
  const currency = String(invoice.currency || '').toLowerCase() || null;
  const paidAt =
    (invoice.status_transitions && invoice.status_transitions.paid_at) || invoice.created || Math.floor(Date.now() / 1000);
  const row = {
    id: invoice.id,
    occurred_at: new Date(paidAt * 1000).toISOString(),
    kind,
    stripe_customer_id: typeof invoice.customer === 'string' ? invoice.customer : null,
    stripe_subscription_id: invoiceSubscriptionId(invoice),
    plan: await subscriptionPlan(invoiceSubscriptionId(invoice)),
    currency,
    amount_minor: invoice.amount_paid,
    // Sem o valor convertido (falha momentânea na Stripe) só fica certo se já for em BRL;
    // a rotina diária completa depois.
    gross_brl: settlement ? settlement.gross : currency === 'brl' ? invoice.amount_paid / 100 : null,
    fee_brl: settlement ? settlement.fee : null,
    net_brl: settlement ? settlement.net : null,
  };
  return supabaseInsert('revenue_events', row, { upsert: true, onConflict: 'id' });
}

/** Registra um reembolso (valores negativos). Idempotente. */
async function recordRefund(refund) {
  if (!refund || !refund.id || refund.status === 'failed' || refund.status === 'canceled') return { ok: false };
  const charge = refund.charge && typeof refund.charge === 'object' ? refund.charge : null;
  const bt = refund.balance_transaction && typeof refund.balance_transaction === 'object' ? refund.balance_transaction : null;
  const currency = String(refund.currency || '').toLowerCase() || null;
  const row = {
    id: refund.id,
    occurred_at: new Date((refund.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    kind: 'refund',
    stripe_customer_id: charge && typeof charge.customer === 'string' ? charge.customer : null,
    stripe_subscription_id: null,
    plan: null,
    currency,
    amount_minor: -Math.abs(refund.amount || 0),
    gross_brl: bt ? toBrl(bt.amount, bt.currency) : currency === 'brl' ? -Math.abs(refund.amount || 0) / 100 : null,
    fee_brl: bt ? toBrl(bt.fee, bt.currency) : null,
    net_brl: bt ? toBrl(bt.net, bt.currency) : null,
  };
  return supabaseInsert('revenue_events', row, { upsert: true, onConflict: 'id' });
}

/** Rotina diária: garante faturas pagas e reembolsos dos últimos dias (se o webhook falhou). */
async function syncRecentRevenue(days = 4) {
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  let invoices = 0;
  let refunds = 0;
  let startingAfter = '';
  for (let page = 0; page < 10; page++) {
    const res = await stripe(
      `/v1/invoices?status=paid&limit=100&created[gte]=${since}${startingAfter ? `&starting_after=${startingAfter}` : ''}`
    );
    if (res.status !== 200) throw new Error('stripe_invoices_list_failed');
    const list = (res.data && res.data.data) || [];
    for (const inv of list) {
      const r = await recordInvoiceRevenue(inv);
      if (r.ok) invoices++;
    }
    if (!res.data.has_more || !list.length) break;
    startingAfter = list[list.length - 1].id;
  }
  startingAfter = '';
  for (let page = 0; page < 10; page++) {
    const res = await stripe(
      `/v1/refunds?limit=100&created[gte]=${since}&expand[]=data.charge&expand[]=data.balance_transaction${
        startingAfter ? `&starting_after=${startingAfter}` : ''
      }`
    );
    if (res.status !== 200) throw new Error('stripe_refunds_list_failed');
    const list = (res.data && res.data.data) || [];
    for (const refund of list) {
      const r = await recordRefund(refund);
      if (r.ok) refunds++;
    }
    if (!res.data.has_more || !list.length) break;
    startingAfter = list[list.length - 1].id;
  }
  return { invoices, refunds };
}

module.exports = {
  sanitizeTouch,
  sanitizeFirst,
  isVisitorId,
  normalizeFunnel,
  attributionToMetadata,
  metadataToAttribution,
  supabaseInsert,
  recordSaleAttribution,
  recordInvoiceRevenue,
  recordRefund,
  syncRecentRevenue,
  str,
  key,
};
