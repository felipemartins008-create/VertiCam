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

function stripe(path, { method = 'GET', form = null } = {}) {
  const headers = { Authorization: `Bearer ${STRIPE_SECRET_KEY}` };
  if (form !== null) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  return httpsJson(`https://api.stripe.com${path}`, { method, headers, body: form });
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
  };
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
    plan: (sub && sub.metadata && sub.metadata.plan_id) || null,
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
