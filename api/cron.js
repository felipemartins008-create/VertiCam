// Rotinas automáticas (Vercel Cron). Protegidas por CRON_SECRET: a Vercel envia
// "Authorization: Bearer <CRON_SECRET>" nas chamadas agendadas.
//
//  /api/cron?job=reconcile  (diário)  → confere cada perfil com a Stripe e corrige o acesso
//                                        se algum webhook se perdeu; registra entregas de
//                                        webhook que falharam nas últimas 24 h; confere a
//                                        receita (faturas pagas e reembolsos) do painel.
//  /api/cron?job=backup     (semanal) → exporta as tabelas do app e a lista de usuários para
//                                        o bucket privado "backups" (mantém as 8 mais novas).
const https = require('https');
const zlib = require('zlib');
const {
  ACTIVE_STATUSES,
  COMP_ACCESS_EMAILS,
  stripe,
  httpsJson,
  supabaseAdminHeaders,
  isServerConfigured,
  subscriptionToState,
  writeProfileSubscription,
} = require('./_lib/billing');
const { syncRecentRevenue } = require('./_lib/attribution');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const CRON_SECRET = process.env.CRON_SECRET || '';
const BACKUP_BUCKET = 'backups';
const BACKUPS_TO_KEEP = 8;
const BACKUP_TABLES = [
  'profiles',
  'official_evaluations',
  'workout_sessions',
  'workout_sets',
  'athlete_adaptation_logs',
  'jump_tests',
  'jump_training_samples',
  'training_exercises',
  'stripe_webhook_events',
  'ai_usage_events',
  'sale_attributions',
  'revenue_events',
  'funnel_events',
];

async function fetchAll(table) {
  const rows = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const r = await httpsJson(`${SUPABASE_URL}/rest/v1/${table}?select=*&order=created_at.asc.nullsfirst`, {
      headers: supabaseAdminHeaders({ Range: `${from}-${from + page - 1}`, 'Range-Unit': 'items' }),
    });
    if (r.status === 400) {
      // tabela sem created_at: busca sem ordenação
      const r2 = await httpsJson(`${SUPABASE_URL}/rest/v1/${table}?select=*`, {
        headers: supabaseAdminHeaders({ Range: `${from}-${from + page - 1}`, 'Range-Unit': 'items' }),
      });
      if (r2.status >= 300 || !Array.isArray(r2.data)) throw new Error(`backup_read_failed:${table}:${r2.status}`);
      rows.push(...r2.data);
      if (r2.data.length < page) break;
      continue;
    }
    if (r.status >= 300 || !Array.isArray(r.data)) throw new Error(`backup_read_failed:${table}:${r.status}`);
    rows.push(...r.data);
    if (r.data.length < page) break;
  }
  return rows;
}

async function fetchAuthUsers() {
  const users = [];
  for (let page = 1; page < 100; page++) {
    const r = await httpsJson(`${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=500`, {
      headers: supabaseAdminHeaders(),
    });
    const list = (r.data && r.data.users) || [];
    if (r.status !== 200) throw new Error(`backup_auth_failed:${r.status}`);
    for (const u of list) {
      users.push({
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        user_metadata: u.user_metadata || {},
      });
    }
    if (list.length < 500) break;
  }
  return users;
}

function uploadBinary(path, buffer, contentType) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${SUPABASE_URL}/storage/v1/object/${BACKUP_BUCKET}/${path}`);
    const headers = supabaseAdminHeaders({ 'Content-Type': contentType, 'x-upsert': 'true' });
    headers['Content-Length'] = buffer.length;
    const req = https.request(
      { hostname: url.hostname, path: url.pathname, method: 'POST', headers },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode || 500, body: raw }));
      }
    );
    req.setTimeout(30000, () => req.destroy(new Error('upload_timeout')));
    req.on('error', reject);
    req.write(buffer);
    req.end();
  });
}

async function runBackup() {
  // Garante o bucket privado
  await httpsJson(`${SUPABASE_URL}/storage/v1/bucket`, {
    method: 'POST',
    headers: supabaseAdminHeaders(),
    body: { id: BACKUP_BUCKET, name: BACKUP_BUCKET, public: false },
  });

  const tables = {};
  const counts = {};
  for (const t of BACKUP_TABLES) {
    tables[t] = await fetchAll(t);
    counts[t] = tables[t].length;
  }
  const authUsers = await fetchAuthUsers();
  counts.auth_users = authUsers.length;

  const createdAt = new Date().toISOString();
  const payload = JSON.stringify({ app: 'verticam', format: 1, created_at: createdAt, counts, tables, auth_users: authUsers });
  const gz = zlib.gzipSync(Buffer.from(payload, 'utf8'));
  const name = `verticam-${createdAt.slice(0, 10)}.json.gz`;
  const up = await uploadBinary(name, gz, 'application/gzip');
  if (up.status >= 300) throw new Error(`backup_upload_failed:${up.status}:${up.body.slice(0, 200)}`);

  // Mantém só as últimas N cópias
  const list = await httpsJson(`${SUPABASE_URL}/storage/v1/object/list/${BACKUP_BUCKET}`, {
    method: 'POST',
    headers: supabaseAdminHeaders(),
    body: { prefix: '', limit: 200, sortBy: { column: 'name', order: 'desc' } },
  });
  const names = Array.isArray(list.data) ? list.data.map((o) => o.name).filter((n) => /^verticam-.*\.json\.gz$/.test(n)) : [];
  const old = names.sort().reverse().slice(BACKUPS_TO_KEEP);
  if (old.length) {
    await httpsJson(`${SUPABASE_URL}/storage/v1/object/${BACKUP_BUCKET}`, {
      method: 'DELETE',
      headers: supabaseAdminHeaders(),
      body: { prefixes: old },
    });
  }
  return { file: name, bytes: gz.length, counts, removedOld: old.length };
}

async function runReconcile() {
  const r = await httpsJson(
    `${SUPABASE_URL}/rest/v1/profiles?stripe_customer_id=not.is.null&select=user_id,email,is_subscribed,subscription_status,subscription_plan,stripe_customer_id,stripe_subscription_id`,
    { headers: supabaseAdminHeaders() }
  );
  if (r.status !== 200 || !Array.isArray(r.data)) throw new Error(`reconcile_profiles_failed:${r.status}`);

  const fixed = [];
  let checked = 0;
  for (const p of r.data) {
    if (p.email && COMP_ACCESS_EMAILS.has(String(p.email).toLowerCase())) continue;
    const subs = await stripe(`/v1/subscriptions?customer=${encodeURIComponent(p.stripe_customer_id)}&status=all&limit=20`);
    if (subs.status === 404) continue;
    if (subs.status !== 200) throw new Error(`reconcile_stripe_failed:${subs.status}`);
    checked++;
    const list = (subs.data && subs.data.data) || [];
    const sorted = list.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
    const best = sorted.find((s) => ACTIVE_STATUSES.has(s.status)) || sorted[0];
    const state = best
      ? subscriptionToState(best, p.stripe_customer_id)
      : { isSubscribed: false, status: 'inactive', customerId: p.stripe_customer_id };
    const differs =
      Boolean(p.is_subscribed) !== Boolean(state.isSubscribed) ||
      (state.status && p.subscription_status !== state.status) ||
      (state.subscriptionId && p.stripe_subscription_id !== state.subscriptionId) ||
      (state.plan && p.subscription_plan !== state.plan);
    if (differs) {
      await writeProfileSubscription({ id: p.user_id, email: p.email }, state);
      fixed.push({ user: p.user_id, from: { sub: p.is_subscribed, status: p.subscription_status }, to: { sub: state.isSubscribed, status: state.status } });
    }
  }

  // Perfis com acesso, sem cliente Stripe e fora da cortesia: não corta sozinho, só avisa
  const orphans = await httpsJson(
    `${SUPABASE_URL}/rest/v1/profiles?is_subscribed=is.true&stripe_customer_id=is.null&select=user_id,email`,
    { headers: supabaseAdminHeaders() }
  );
  const orphanList = Array.isArray(orphans.data)
    ? orphans.data.filter((o) => !(o.email && COMP_ACCESS_EMAILS.has(String(o.email).toLowerCase())))
    : [];

  // Entregas de webhook que falharam nas últimas 24 h
  const since = Math.floor(Date.now() / 1000) - 86400;
  const ev = await stripe(`/v1/events?delivery_success=false&created[gte]=${since}&limit=100`);
  const failed = ev.status === 200 && ev.data && Array.isArray(ev.data.data) ? ev.data.data : [];

  if (fixed.length) console.error(`[cron:reconcile] ${fixed.length} perfil(is) corrigido(s) — webhook perdido?`, JSON.stringify(fixed));
  if (orphanList.length) console.error(`[cron:reconcile] ${orphanList.length} perfil(is) com acesso sem cliente Stripe`, JSON.stringify(orphanList));
  if (failed.length) console.error(`[cron:reconcile] ${failed.length} entrega(s) de webhook falharam nas últimas 24 h`, JSON.stringify(failed.map((e) => ({ id: e.id, type: e.type }))));

  return { checked, fixed: fixed.length, orphans: orphanList.length, failedWebhookDeliveries24h: failed.length };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const auth = String(req.headers.authorization || '');
  if (!CRON_SECRET || auth !== `Bearer ${CRON_SECRET}`) return res.status(401).json({ error: 'unauthorized' });
  if (!isServerConfigured()) return res.status(500).json({ error: 'Server env not configured' });

  const job = String((req.query && req.query.job) || new URL(req.url, 'http://x').searchParams.get('job') || '');
  try {
    if (job === 'reconcile') {
      const result = await runReconcile();
      // Painel: confere faturas pagas e reembolsos dos últimos 4 dias (caso algum webhook tenha falhado)
      try {
        result.revenue = await syncRecentRevenue(4);
      } catch (err) {
        console.error('[cron:reconcile] revenue sync falhou:', err && err.message);
        result.revenue = { error: true };
      }
      console.log('[cron:reconcile]', JSON.stringify(result));
      return res.status(200).json(result);
    }
    if (job === 'backup') {
      const result = await runBackup();
      console.log('[cron:backup]', JSON.stringify(result));
      return res.status(200).json(result);
    }
    return res.status(400).json({ error: 'unknown_job' });
  } catch (err) {
    console.error(`[cron:${job}] falhou:`, err);
    return res.status(500).json({ error: 'job_failed', job });
  }
};
