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

function parseSpeedVal(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0.75 || n > 2.0) return 1.0;
  return Math.round(n * 100) / 100;
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === 'string') return Promise.resolve(JSON.parse(req.body));
  if (Buffer.isBuffer(req.body)) return Promise.resolve(JSON.parse(req.body.toString('utf8')));
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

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


// ── Painel de Tráfego: gasto do Meta (Marketing API) + visitas/vendas nossas por anúncio ──
const META_ADS_TOKEN = process.env.META_ADS_TOKEN || '';
const META_AD_ACCOUNT_ID = String(process.env.META_AD_ACCOUNT_ID || '1741825227660760').replace(/^act_/, '');
const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v23.0';
let fxCache = { at: 0, rates: {} };

function spDateString(date) {
  const sp = new Date(date.getTime() - 3 * 3600000);
  return sp.toISOString().slice(0, 10);
}

async function fxToBrl(currency) {
  const cur = String(currency || 'BRL').toUpperCase();
  if (cur === 'BRL') return { rate: 1, source: 'none' };
  if (fxCache.rates[cur] && Date.now() - fxCache.at < 6 * 3600000) return { rate: fxCache.rates[cur], source: 'cache' };
  try {
    const r = await httpsJson(`https://open.er-api.com/v6/latest/${encodeURIComponent(cur)}`);
    const rate = r.status === 200 && r.data && r.data.rates ? Number(r.data.rates.BRL) : NaN;
    if (Number.isFinite(rate) && rate > 0) {
      fxCache = { at: Date.now(), rates: { ...fxCache.rates, [cur]: rate } };
      return { rate, source: 'open.er-api.com' };
    }
  } catch {}
  const fallback = Number(process.env.META_FX_FALLBACK || (cur === 'USD' ? 5.5 : 6));
  return { rate: fallback, source: 'fallback' };
}

async function metaGet(path, params) {
  const qs = new URLSearchParams({ ...params, access_token: META_ADS_TOKEN }).toString();
  const r = await httpsJson(`https://graph.facebook.com/${META_GRAPH_VERSION}/${path}?${qs}`);
  if (r.status !== 200) {
    const msg = (r.data && r.data.error && r.data.error.message) || `HTTP ${r.status}`;
    throw new Error(msg);
  }
  return r.data;
}

async function metaPaged(path, params, maxPages = 10) {
  const out = [];
  let data = await metaGet(path, params);
  for (let i = 0; i < maxPages; i++) {
    out.push(...((data && data.data) || []));
    const next = data && data.paging && data.paging.next;
    if (!next) break;
    const r = await httpsJson(next);
    if (r.status !== 200) break;
    data = r.data;
  }
  return out;
}

function actionCount(actions, types) {
  if (!Array.isArray(actions)) return 0;
  for (const t of types) {
    const a = actions.find((x) => x && x.action_type === t);
    if (a) return Number(a.value) || 0;
  }
  return 0;
}

async function loadTraffic(from, to) {
  const since = spDateString(from);
  const until = spDateString(new Date(Math.min(to.getTime() - 1, Date.now())));
  const time_range = JSON.stringify({ since, until });

  const oursPromise = httpsJson(`${SUPABASE_URL}/rest/v1/rpc/admin_traffic`, {
    method: 'POST',
    headers: supabaseAdminHeaders(),
    body: { p_from: from.toISOString(), p_to: to.toISOString() },
  });

  const meta = { connected: false, error: null, source: 'api', synced_at: null, currency: null, fx_rate: 1, fx_source: null, account_name: null, account_id: META_AD_ACCOUNT_ID };
  let metaAds = [];
  let metaDaily = [];
  let statuses = {};
  if (!META_ADS_TOKEN) {
    // Sem chave própria: usa o gasto sincronizado pelo Claude (conector do Meta) em public.meta_ad_spend
    try {
      const [rowsRes, stateRes] = await Promise.all([
        httpsJson(
          `${SUPABASE_URL}/rest/v1/meta_ad_spend?day=gte.${since}&day=lte.${until}&select=*&order=day.asc&limit=10000`,
          { method: 'GET', headers: supabaseAdminHeaders() }
        ),
        httpsJson(`${SUPABASE_URL}/rest/v1/meta_sync_state?id=eq.1&select=*`, { method: 'GET', headers: supabaseAdminHeaders() }),
      ]);
      const state = stateRes.status === 200 && Array.isArray(stateRes.data) ? stateRes.data[0] : null;
      if (rowsRes.status !== 200 || !state) {
        meta.error = 'missing_token';
      } else {
        meta.source = 'sync';
        meta.synced_at = state.last_synced_at || null;
        meta.account_id = state.account_id || META_AD_ACCOUNT_ID;
        meta.account_name = state.account_name || null;
        meta.currency = state.currency || 'BRL';
        const fx = await fxToBrl(meta.currency);
        meta.fx_rate = fx.rate;
        meta.fx_source = fx.source;
        meta.connected = true;
        const byAd = {};
        const byDay = {};
        for (const r of rowsRes.data) {
          const cur = byAd[r.ad_id] || {
            ad_id: r.ad_id, ad_name: r.ad_name, adset_id: r.adset_id, adset_name: r.adset_name,
            campaign_id: r.campaign_id, campaign_name: r.campaign_name,
            spend: 0, impressions: 0, reach: 0, inline_link_clicks: 0, landing_page_views: 0,
          };
          // nomes/status mais recentes
          cur.ad_name = r.ad_name || cur.ad_name;
          cur.adset_name = r.adset_name || cur.adset_name;
          cur.campaign_name = r.campaign_name || cur.campaign_name;
          cur.spend += Number(r.spend) || 0;
          cur.impressions += Number(r.impressions) || 0;
          cur.reach += Number(r.reach) || 0;
          cur.inline_link_clicks += Number(r.link_clicks) || 0;
          cur.landing_page_views += Number(r.landing_page_views) || 0;
          byAd[r.ad_id] = cur;
          if (r.status) statuses[r.ad_id] = r.status;
          byDay[r.day] = (byDay[r.day] || 0) + (Number(r.spend) || 0);
        }
        metaAds = Object.values(byAd).map((a) => ({
          ...a,
          spend: String(Math.round(a.spend * 100) / 100),
          actions: [{ action_type: 'landing_page_view', value: String(a.landing_page_views) }],
        }));
        metaDaily = Object.entries(byDay).map(([date_start, spend]) => ({ date_start, spend: String(spend) }));
      }
    } catch (err) {
      meta.error = 'missing_token';
    }
  } else {
    try {
      const acct = await metaGet(`act_${META_AD_ACCOUNT_ID}`, { fields: 'name,currency,timezone_name' });
      meta.currency = acct.currency || 'BRL';
      meta.account_name = acct.name || null;
      const [ads, daily, adStatus, fx] = await Promise.all([
        metaPaged(`act_${META_AD_ACCOUNT_ID}/insights`, {
          level: 'ad',
          fields: 'campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,reach,frequency,inline_link_clicks,actions',
          time_range,
          limit: '500',
        }),
        metaPaged(`act_${META_AD_ACCOUNT_ID}/insights`, { level: 'account', fields: 'spend', time_range, time_increment: '1', limit: '500' }),
        metaPaged(`act_${META_AD_ACCOUNT_ID}/ads`, { fields: 'id,effective_status', limit: '500' }, 4).catch(() => []),
        fxToBrl(meta.currency),
      ]);
      meta.fx_rate = fx.rate;
      meta.fx_source = fx.source;
      meta.connected = true;
      metaAds = ads;
      metaDaily = daily;
      for (const a of adStatus) statuses[a.id] = a.effective_status;
    } catch (err) {
      meta.error = String((err && err.message) || err).slice(0, 300);
    }
  }

  const oursRes = await oursPromise;
  if (oursRes.status !== 200) throw new Error(`admin_traffic rpc ${oursRes.status}`);
  const ours = oursRes.data || {};
  const oursByAd = {};
  for (const row of ours.by_ad || []) oursByAd[row.ad_id || ''] = row;

  const fx = meta.fx_rate || 1;
  const seen = new Set();
  const ads = metaAds.map((m) => {
    const o = oursByAd[m.ad_id] || {};
    seen.add(m.ad_id);
    const spend = Number(m.spend) || 0;
    return {
      ad_id: m.ad_id,
      ad_name: m.ad_name,
      adset_id: m.adset_id,
      adset_name: m.adset_name,
      campaign_id: m.campaign_id,
      campaign_name: m.campaign_name,
      status: statuses[m.ad_id] || null,
      spend,
      spend_brl: Math.round(spend * fx * 100) / 100,
      impressions: Number(m.impressions) || 0,
      reach: Number(m.reach) || 0,
      link_clicks: Number(m.inline_link_clicks) || 0,
      landing_page_views: actionCount(m.actions, ['landing_page_view', 'omni_landing_page_view']),
      visitors: Number(o.visitors) || 0,
      offer_views: Number(o.offer_views) || 0,
      checkouts: Number(o.checkouts) || 0,
      new_sales: Number(o.new_sales) || 0,
      new_revenue_brl: Number(o.new_revenue_brl) || 0,
      refunds: Number(o.refunds) || 0,
    };
  });
  // Visitas/vendas pagas cujo anúncio não veio do Meta (outra conta, TikTok, sem ad_id)
  const other = { visitors: 0, offer_views: 0, checkouts: 0, new_sales: 0, new_revenue_brl: 0 };
  for (const [adId, o] of Object.entries(oursByAd)) {
    if (seen.has(adId)) continue;
    other.visitors += Number(o.visitors) || 0;
    other.offer_views += Number(o.offer_views) || 0;
    other.checkouts += Number(o.checkouts) || 0;
    other.new_sales += Number(o.new_sales) || 0;
    other.new_revenue_brl += Number(o.new_revenue_brl) || 0;
  }

  const spendByDay = {};
  for (const d of metaDaily) spendByDay[d.date_start] = Math.round((Number(d.spend) || 0) * fx * 100) / 100;
  const daily = (ours.daily || []).map((d) => ({ ...d, spend_brl: spendByDay[d.day] || 0 }));

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    since,
    until,
    meta,
    ads,
    other,
    by_funnel: ours.by_funnel || [],
    totals_ours: ours.totals || {},
    daily,
  };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const query = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  if (req.method !== 'GET' && !(req.method === 'POST' && String(query.mode) === 'vsl_speed_cfg')) {
    res.setHeader('Allow', 'GET, POST');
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

  // Atualizar configuração do Teste A/B de Velocidade da VSL (POST ?mode=vsl_speed_cfg)
  if (req.method === 'POST' && String(query.mode) === 'vsl_speed_cfg') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return res.status(400).json({ error: 'invalid_json' });
    }
    const speed_mode = body.speed_mode === 'fixed' ? 'fixed' : 'ab';
    const rawVariants = Array.isArray(body.speed_variants) ? body.speed_variants : [1.0, 1.1, 1.2];
    const speed_variants = rawVariants.map(parseSpeedVal).filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 5);
    const fixed_speed = parseSpeedVal(body.fixed_speed);
    const row = {
      id: 1,
      speed_mode,
      speed_variants: speed_variants.length > 0 ? speed_variants : [1.0, 1.1, 1.2],
      fixed_speed,
      updated_at: new Date().toISOString(),
    };
    try {
      const r = await httpsJson(`${SUPABASE_URL}/rest/v1/vsl_settings?on_conflict=id`, {
        method: 'POST',
        headers: supabaseAdminHeaders({ Prefer: 'resolution=merge-duplicates,return=representation' }),
        body: row,
      });
      if (r.status < 200 || r.status >= 300) {
        return res.status(502).json({ error: 'vsl_speed_migration_pending', detail: r.data });
      }
      return res.status(200).json({ ok: true, speed_settings: row });
    } catch (err) {
      console.error('[admin-metrics/vsl_speed_cfg] error', err && err.message);
      return res.status(500).json({ error: 'vsl_speed_cfg_error' });
    }
  }

  const { from, to } = resolveRange(query);

  // Modo Tráfego (?mode=traffic): gasto do Meta x visitas/checkouts/vendas por anúncio
  if (String(query.mode) === 'traffic') {
    try {
      return res.status(200).json(await loadTraffic(from, to));
    } catch (err) {
      console.error('[admin-metrics/traffic] error', err && err.message);
      return res.status(500).json({ error: 'traffic_error' });
    }
  }

  // Modo VSL Analytics (?mode=vsl) consolidado aqui para respeitar limite de 12 funções na Vercel
  if (String(query.mode) === 'vsl') {
    const lang = ['pt', 'it', 'en'].includes(String(query.lang)) ? String(query.lang) : null;
    const page = ['vsl', 'lp'].includes(String(query.page)) ? String(query.page) : null;
    const ad = query.ad && String(query.ad) !== 'all' ? String(query.ad).slice(0, 120) : null;
    const speedNum = query.speed && String(query.speed) !== 'all' ? Number(query.speed) : null;
    const p_speed = speedNum && Number.isFinite(speedNum) ? Math.round(speedNum * 100) / 100 : null;
    try {
      const rpcBody = { p_from: from.toISOString(), p_to: to.toISOString(), p_lang: lang, p_page: page, p_ad: ad };
      if (p_speed !== null) rpcBody.p_speed = p_speed;

      const [r, cfgRes] = await Promise.all([
        httpsJson(`${SUPABASE_URL}/rest/v1/rpc/vsl_analytics`, {
          method: 'POST',
          headers: supabaseAdminHeaders(),
          body: rpcBody,
        }),
        httpsJson(`${SUPABASE_URL}/rest/v1/vsl_settings?id=eq.1&select=speed_mode,speed_variants,fixed_speed`, {
          method: 'GET',
          headers: supabaseAdminHeaders(),
        }).catch(() => ({ status: 500, data: null })),
      ]);
      if (r.status !== 200) {
        return res.status(502).json({ error: 'vsl_migration_pending', detail: r.data });
      }
      const cfgRow = cfgRes.status === 200 && Array.isArray(cfgRes.data) && cfgRes.data[0] ? cfgRes.data[0] : null;
      const speed_settings = cfgRow
        ? {
            speed_mode: cfgRow.speed_mode === 'fixed' ? 'fixed' : 'ab',
            speed_variants: Array.isArray(cfgRow.speed_variants) ? cfgRow.speed_variants.map(parseSpeedVal) : [1.0, 1.1, 1.2],
            fixed_speed: parseSpeedVal(cfgRow.fixed_speed),
          }
        : { speed_mode: 'ab', speed_variants: [1.0, 1.1, 1.2], fixed_speed: 1.0 };
      return res.status(200).json({ from: from.toISOString(), to: to.toISOString(), speed_settings, ...r.data });
    } catch (err) {
      console.error('[admin-metrics/vsl] error', err && err.message);
      return res.status(500).json({ error: 'vsl_analytics_error' });
    }
  }

  const group = GROUPS.has(String(query.group)) ? String(query.group) : 'channel';
  const funnel = ['quiz', 'lp', 'vsl'].includes(String(query.funnel)) ? String(query.funnel) : null;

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
