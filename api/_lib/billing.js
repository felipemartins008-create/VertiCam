// Utilitários de servidor compartilhados pelos endpoints de assinatura.
// Pasta com "_" na Vercel não vira rota pública.
const https = require('https');

// EXPO_PUBLIC_STRIPE_SECRET_KEY mantido só por compatibilidade com a config atual da Vercel — prefira STRIPE_SECRET_KEY.
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

// past_due = Stripe ainda tentando cobrar: acesso mantido durante as novas tentativas
const ACTIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);

// Contas com acesso cortesia (dono, testers). Separe por vírgula na variável COMP_ACCESS_EMAILS.
const COMP_ACCESS_EMAILS = new Set(
  String(process.env.COMP_ACCESS_EMAILS || 'felipemartins008@gmail.com,feh97@hotmail.com,minakauan4@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

function httpsJson(urlString, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const payload = body === null ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const reqHeaders = { ...headers };
    if (payload !== null) reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let data = null;
          try {
            data = raw ? JSON.parse(raw) : null;
          } catch {
            data = { raw };
          }
          resolve({ status: res.statusCode || 500, data });
        });
      }
    );
    req.setTimeout(15000, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function stripe(path, { method = 'GET', form = null, idempotencyKey = null } = {}) {
  const headers = { Authorization: `Bearer ${STRIPE_SECRET_KEY}` };
  if (form !== null) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const body = form !== null && typeof form === 'object' ? toForm(form) : form;
  return httpsJson(`https://api.stripe.com${path}`, { method, headers, body });
}

/** { a: { b: 1 }, items: [{ price: 'x' }] } → a[b]=1&items[0][price]=x */
function toForm(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') toForm(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.join('&');
}

// ---------------------------------------------------------------------------
// Planos e preços. Os preços ficam fixos na Stripe (produto verticam_pro) e são
// achados pelo lookup_key verticam_pro_<plano>_<moeda>. Se algum ainda não existir,
// o servidor cria na primeira vez (idempotente).
// ---------------------------------------------------------------------------
const PRODUCT_ID = 'verticam_pro';
const PLANS = {
  '1_month': { name: 'VertiCam Pro — 1 Month', intervalCount: 1 },
  '3_months': { name: 'VertiCam Pro — 3 Months', intervalCount: 3 },
  '6_months': { name: 'VertiCam Pro — 6 Months', intervalCount: 6 },
};
const PLAN_BY_INTERVAL = { 1: '1_month', 3: '3_months', 6: '6_months' };

const CURRENCY_PRICING = {
  brl: { '1_month': 3990, '3_months': 7490, '6_months': 11990 },
  eur: { '1_month': 1999, '3_months': 3799, '6_months': 5999 },
  usd: { '1_month': 1999, '3_months': 3799, '6_months': 5999 },
  pln: { '1_month': 4999, '3_months': 9499, '6_months': 14999 },
  try: { '1_month': 24990, '3_months': 46990, '6_months': 74990 },
  jpy: { '1_month': 2480, '3_months': 4680, '6_months': 7480 },
  krw: { '1_month': 22900, '3_months': 42900, '6_months': 68900 },
};

function isPlanId(x) {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(PLANS, x);
}

function normalizeCurrency(c) {
  const k = String(c || '').toLowerCase();
  return CURRENCY_PRICING[k] ? k : 'usd';
}

function lookupKey(planId, currency) {
  return `verticam_pro_${planId}_${normalizeCurrency(currency)}`;
}

const priceCache = new Map();

async function ensureProduct() {
  const got = await stripe(`/v1/products/${PRODUCT_ID}`);
  if (got.status === 200) return;
  const created = await stripe('/v1/products', {
    method: 'POST',
    form: { id: PRODUCT_ID, name: 'VertiCam Pro', metadata: { app: 'verticam' } },
    idempotencyKey: `verticam-product-${PRODUCT_ID}-v1`,
  });
  if (created.status >= 400 && !(created.data && created.data.error && created.data.error.code === 'resource_already_exists')) {
    throw new Error('stripe_product_create_failed');
  }
}

/** id do preço fixo do plano nesta moeda (cria na Stripe se faltar). */
async function getPriceId(planId, currency) {
  if (!isPlanId(planId)) throw new Error('invalid_plan');
  const cur = normalizeCurrency(currency);
  const key = lookupKey(planId, cur);
  if (priceCache.has(key)) return priceCache.get(key);
  const found = await stripe(`/v1/prices?active=true&limit=1&lookup_keys[]=${encodeURIComponent(key)}`);
  let price = found.status === 200 && found.data && found.data.data && found.data.data[0];
  if (!price) {
    await ensureProduct();
    const created = await stripe('/v1/prices', {
      method: 'POST',
      form: {
        product: PRODUCT_ID,
        currency: cur,
        unit_amount: CURRENCY_PRICING[cur][planId],
        recurring: { interval: 'month', interval_count: PLANS[planId].intervalCount },
        lookup_key: key,
        nickname: PLANS[planId].name,
        metadata: { plan_id: planId },
      },
      idempotencyKey: `verticam-price-${key}-v1`,
    });
    if (created.status >= 400 || !created.data || !created.data.id) throw new Error('stripe_price_create_failed');
    price = created.data;
  }
  priceCache.set(key, price.id);
  return price.id;
}

/** Plano a partir do preço da assinatura (não depende de metadata, que fica velho após troca). */
function planFromPrice(price) {
  if (!price) return null;
  if (price.metadata && isPlanId(price.metadata.plan_id)) return price.metadata.plan_id;
  const m = /^verticam_pro_(1_month|3_months|6_months)_/.exec(String(price.lookup_key || ''));
  if (m) return m[1];
  const rec = price.recurring;
  if (rec && rec.interval === 'month') return PLAN_BY_INTERVAL[rec.interval_count] || null;
  if (rec && rec.interval === 'year') return null;
  return null;
}

function planFromSubscription(sub) {
  const item = sub && sub.items && sub.items.data && sub.items.data[0];
  return planFromPrice(item && item.price) || (sub && sub.metadata && isPlanId(sub.metadata.plan_id) ? sub.metadata.plan_id : null);
}

/**
 * Deixa o cartão usado na assinatura como padrão do cliente e visível no checkout,
 * para "assinar de novo com um clique" funcionar depois de um cancelamento.
 */
async function promoteDefaultPaymentMethod(customerId, subscriptionId) {
  if (!customerId || !subscriptionId) return null;
  try {
    const sub = await stripe(`/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
    const pm = sub.status === 200 && sub.data ? sub.data.default_payment_method : null;
    const pmId = typeof pm === 'string' ? pm : pm && pm.id;
    if (!pmId) return null;
    await stripe(`/v1/payment_methods/${encodeURIComponent(pmId)}`, { method: 'POST', form: { allow_redisplay: 'always' } });
    await stripe(`/v1/customers/${encodeURIComponent(customerId)}`, {
      method: 'POST',
      form: { invoice_settings: { default_payment_method: pmId } },
    });
    return pmId;
  } catch {
    return null;
  }
}

/** Cartão padrão do cliente (ou o mais recente) — { id, brand, last4, expMonth, expYear } */
async function getCustomerCard(customerId) {
  if (!customerId) return null;
  const c = await stripe(`/v1/customers/${encodeURIComponent(customerId)}?expand[]=invoice_settings.default_payment_method`);
  if (c.status !== 200 || !c.data || c.data.deleted) return null;
  let pm = c.data.invoice_settings && c.data.invoice_settings.default_payment_method;
  if (!pm || typeof pm !== 'object') {
    const list = await stripe(`/v1/payment_methods?customer=${encodeURIComponent(customerId)}&type=card&limit=1`);
    pm = list.status === 200 && list.data && list.data.data && list.data.data[0];
  }
  if (!pm || !pm.card) return null;
  return { id: pm.id, brand: pm.card.brand, last4: pm.card.last4, expMonth: pm.card.exp_month, expYear: pm.card.exp_year };
}

function supabaseAdminHeaders(extra = {}) {
  const headers = { apikey: SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', ...extra };
  // Chaves novas sb_secret_ não são JWT: vão só no header apikey
  if (SUPABASE_SERVICE_ROLE_KEY && !SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;
  }
  return headers;
}

function isServerConfigured() {
  return Boolean(STRIPE_SECRET_KEY && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}

/** Valida o access token do Supabase enviado pelo app e devolve o usuário real. */
async function getUserFromRequest(req) {
  const auth = String(req.headers.authorization || '');
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  if (!token || !SUPABASE_URL) return null;
  const res = await httpsJson(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` },
  });
  if (res.status !== 200 || !res.data || !res.data.id) return null;
  return {
    id: res.data.id,
    email: String(res.data.email || '').trim().toLowerCase(),
    emailConfirmed: Boolean(res.data.email_confirmed_at || res.data.confirmed_at),
    // O Supabase do projeto confirma e-mail automaticamente no cadastro, então "confirmado"
    // não prova nada. Prova de que a pessoa é dona do e-mail = esta sessão nasceu de um link
    // enviado ao e-mail (magic link / código / "esqueci a senha").
    emailProven: tokenProvesEmail(token),
  };
}

const EMAIL_PROOF_METHODS = new Set(['otp', 'magiclink', 'recovery', 'email/signup', 'invite', 'email_change']);

/** O token (já validado pelo Supabase acima) veio de um login por link/código enviado ao e-mail? */
function tokenProvesEmail(token) {
  try {
    const payload = JSON.parse(Buffer.from(String(token).split('.')[1] || '', 'base64url').toString('utf8'));
    const amr = Array.isArray(payload.amr) ? payload.amr : [];
    return amr.some((a) => a && EMAIL_PROOF_METHODS.has(String(a.method || a)));
  } catch {
    return false;
  }
}

async function getProfileByUserId(userId) {
  const res = await httpsJson(
    `${SUPABASE_URL}/rest/v1/profiles?user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
    { headers: supabaseAdminHeaders() }
  );
  return res.status === 200 && Array.isArray(res.data) && res.data[0] ? res.data[0] : null;
}

/** Há outro usuário já vinculado a este cliente Stripe? */
async function customerLinkedToOtherUser(customerId, userId) {
  const res = await httpsJson(
    `${SUPABASE_URL}/rest/v1/profiles?stripe_customer_id=eq.${encodeURIComponent(customerId)}` +
      `&user_id=neq.${encodeURIComponent(userId)}&select=user_id&limit=1`,
    { headers: supabaseAdminHeaders() }
  );
  return res.status === 200 && Array.isArray(res.data) && res.data.length > 0;
}

function periodEndIso(sub) {
  const ts =
    (sub && typeof sub.current_period_end === 'number' && sub.current_period_end) ||
    (sub && sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end) ||
    null;
  return typeof ts === 'number' ? new Date(ts * 1000).toISOString() : null;
}

function subscriptionToState(sub, customerId) {
  const status = String((sub && sub.status) || 'inactive');
  return {
    isSubscribed: ACTIVE_STATUSES.has(status),
    status,
    customerId: customerId || (sub && (typeof sub.customer === 'string' ? sub.customer : sub.customer && sub.customer.id)) || null,
    subscriptionId: (sub && sub.id) || null,
    plan: planFromSubscription(sub),
    currency: (sub && sub.currency) || null,
    currentPeriodEnd: periodEndIso(sub),
  };
}

const STATUS_RANK = { active: 5, trialing: 4, past_due: 3, unpaid: 2, incomplete: 1 };

/** Procura no Stripe a melhor assinatura de todos os clientes com este e-mail. */
async function findSubscriptionByEmail(email) {
  const customers = await stripe(`/v1/customers?email=${encodeURIComponent(email)}&limit=10`);
  if (customers.status >= 400) throw new Error('stripe_customers_lookup_failed');
  let best = null;
  for (const c of (customers.data && customers.data.data) || []) {
    const subs = await stripe(`/v1/subscriptions?customer=${encodeURIComponent(c.id)}&status=all&limit=10`);
    if (subs.status >= 400) throw new Error('stripe_subscriptions_lookup_failed');
    for (const s of (subs.data && subs.data.data) || []) {
      const rank = STATUS_RANK[s.status] || 0;
      if (!best || rank > best.rank || (rank === best.rank && (s.created || 0) > (best.sub.created || 0))) {
        best = { rank, sub: s, customerId: c.id };
      }
    }
  }
  return best ? subscriptionToState(best.sub, best.customerId) : null;
}

/** Grava o status no perfil do usuário (cria a linha se ainda não existir). */
async function writeProfileSubscription(user, state) {
  const now = new Date().toISOString();
  const full = {
    user_id: user.id,
    email: user.email,
    is_subscribed: Boolean(state.isSubscribed),
    subscription_status: state.status || (state.isSubscribed ? 'active' : 'inactive'),
    updated_at: now,
  };
  if (state.customerId) full.stripe_customer_id = state.customerId;
  if (state.subscriptionId) full.stripe_subscription_id = state.subscriptionId;
  if (state.plan) full.subscription_plan = state.plan;
  if (state.currency) full.subscription_currency = state.currency;
  if (state.currentPeriodEnd) full.subscription_current_period_end = state.currentPeriodEnd;

  const url = `${SUPABASE_URL}/rest/v1/profiles?on_conflict=user_id`;
  const headers = supabaseAdminHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' });
  let res = await httpsJson(url, { method: 'POST', headers, body: full });
  if (res.status === 400) {
    // Colunas estendidas ainda não migradas → grava o mínimo
    res = await httpsJson(url, {
      method: 'POST',
      headers,
      body: { user_id: user.id, email: user.email, is_subscribed: Boolean(state.isSubscribed), updated_at: now },
    });
  }
  return res.status >= 200 && res.status < 300;
}

module.exports = {
  PLANS,
  CURRENCY_PRICING,
  isPlanId,
  normalizeCurrency,
  getPriceId,
  planFromPrice,
  planFromSubscription,
  promoteDefaultPaymentMethod,
  getCustomerCard,
  toForm,
  periodEndIso,
  ACTIVE_STATUSES,
  COMP_ACCESS_EMAILS,
  STRIPE_SECRET_KEY,
  httpsJson,
  stripe,
  supabaseAdminHeaders,
  isServerConfigured,
  getUserFromRequest,
  getProfileByUserId,
  customerLinkedToOtherUser,
  subscriptionToState,
  findSubscriptionByEmail,
  writeProfileSubscription,
};
