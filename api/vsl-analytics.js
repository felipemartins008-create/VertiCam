// Endpoint autenticado do painel VSL Analytics (/admin): retorna KPIs, curva de retenção 5s, evolução diária e breakdowns
const { getUserFromRequest, httpsJson, supabaseAdminHeaders } = require('./_lib/billing');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const ADMIN_USER_IDS = new Set(
  String(process.env.ADMIN_USER_IDS || '06107c1a-5c29-496e-8b7b-cee3ae881772')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);
const DAY_MS = 86400000;

function startOfDaySaoPaulo(date) {
  const sp = new Date(date.getTime() - 3 * 3600000);
  return new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate()) + 3 * 3600000);
}

function resolveRange(query) {
  const now = new Date();
  const range = String(query.range || '30d');
  const today = startOfDaySaoPaulo(now);
  if (range === 'today') return { from: today, to: new Date(now.getTime() + 60000) };
  if (range === 'yesterday') return { from: new Date(today.getTime() - DAY_MS), to: today };
  if (range === 'all') return { from: new Date('2026-01-01T00:00:00Z'), to: new Date(now.getTime() + 60000) };
  const days = { '7d': 7, '30d': 30, '90d': 90 }[range] || 30;
  return { from: new Date(today.getTime() - (days - 1) * DAY_MS), to: new Date(now.getTime() + 60000) };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  let user = null;
  try {
    user = await getUserFromRequest(req);
  } catch {
    user = null;
  }
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  if (!ADMIN_USER_IDS.has(String(user.id).toLowerCase())) return res.status(403).json({ error: 'forbidden' });

  const query = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const { from, to } = resolveRange(query);
  const lang = ['pt', 'it', 'en'].includes(String(query.lang)) ? String(query.lang) : null;
  const page = ['vsl', 'lp'].includes(String(query.page)) ? String(query.page) : null;

  try {
    const r = await httpsJson(`${SUPABASE_URL}/rest/v1/rpc/vsl_analytics`, {
      method: 'POST',
      headers: supabaseAdminHeaders(),
      body: { p_from: from.toISOString(), p_to: to.toISOString(), p_lang: lang, p_page: page },
    });
    if (r.status !== 200) {
      return res.status(502).json({ error: 'vsl_migration_pending', detail: r.data });
    }
    return res.status(200).json({ from: from.toISOString(), to: to.toISOString(), ...r.data });
  } catch (err) {
    console.error('[vsl-analytics] error', err && err.message);
    return res.status(500).json({ error: 'vsl_analytics_error' });
  }
};
