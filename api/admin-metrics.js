// Painel de métricas (/admin): funil e vendas por origem. Só para os ids de usuário em
// ADMIN_USER_IDS (padrão: a conta do dono). Os dados vêm de public.admin_metrics (service_role).
const { getUserFromRequest, httpsJson, supabaseAdminHeaders } = require('./_lib/billing');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const ADMIN_USER_IDS = new Set(
  String(process.env.ADMIN_USER_IDS || '06107c1a-5c29-496e-8b7b-cee3ae881772')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);
const GROUPS = new Set(['channel', 'campaign', 'adset', 'ad']);
const DAY_MS = 86400000;

// Início do dia em São Paulo (UTC-3, sem horário de verão desde 2019)
function startOfDaySaoPaulo(date) {
  const sp = new Date(date.getTime() - 3 * 3600000);
  return new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate()) + 3 * 3600000);
}

function resolveRange(query) {
  const now = new Date();
  const range = String(query.range || '30d');
  if (range === 'custom' && query.from && query.to) {
    const from = new Date(`${query.from}T00:00:00-03:00`);
    const to = new Date(new Date(`${query.to}T00:00:00-03:00`).getTime() + DAY_MS);
    if (!isNaN(from) && !isNaN(to) && from < to) return { from, to };
  }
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

  // Modo VSL Analytics (?mode=vsl) consolidado aqui para respeitar limite de 12 funções da Vercel
  if (String(query.mode) === 'vsl') {
    const lang = ['pt', 'it', 'en'].includes(String(query.lang)) ? String(query.lang) : null;
    const page = ['vsl', 'lp'].includes(String(query.page)) ? String(query.page) : null;
    const ad = query.ad && String(query.ad) !== 'all' ? String(query.ad).slice(0, 120) : null;
    try {
      const r = await httpsJson(`${SUPABASE_URL}/rest/v1/rpc/vsl_analytics`, {
        method: 'POST',
        headers: supabaseAdminHeaders(),
        body: { p_from: from.toISOString(), p_to: to.toISOString(), p_lang: lang, p_page: page, p_ad: ad },
      });
      if (r.status !== 200) {
        return res.status(502).json({ error: 'vsl_migration_pending', detail: r.data });
      }
      return res.status(200).json({ from: from.toISOString(), to: to.toISOString(), ...r.data });
    } catch (err) {
      console.error('[admin-metrics/vsl] error', err && err.message);
      return res.status(500).json({ error: 'vsl_analytics_error' });
    }
  }

  const group = GROUPS.has(String(query.group)) ? String(query.group) : 'channel';
  const funnel = query.funnel === 'quiz' || query.funnel === 'lp' ? query.funnel : null;

  try {
    const r = await httpsJson(`${SUPABASE_URL}/rest/v1/rpc/admin_metrics`, {
      method: 'POST',
      headers: supabaseAdminHeaders(),
      body: { p_from: from.toISOString(), p_to: to.toISOString(), p_group: group, p_funnel: funnel },
    });
    if (r.status !== 200) {
      console.error('[admin-metrics] rpc failed', r.status);
      return res.status(502).json({ error: 'metrics_unavailable' });
    }
    return res.status(200).json({ from: from.toISOString(), to: to.toISOString(), ...r.data });
  } catch (err) {
    console.error('[admin-metrics] error', err && err.message);
    return res.status(500).json({ error: 'metrics_error' });
  }
};
