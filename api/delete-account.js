// POST /api/delete-account  { confirm: true }  — exclusão de conta pelo próprio usuário (GDPR / LGPD).
//
// Ordem (para nunca apagar a conta e continuar cobrando):
//  1. Stripe: cancela na hora as assinaturas ativas e apaga o cliente (remove o cartão salvo).
//     As faturas já emitidas continuam na Stripe, como a lei fiscal exige.
//  2. Imagens enviadas para treinar a IA: apaga as linhas e os arquivos do Storage.
//  3. Apaga o usuário no Supabase Auth → o banco apaga em cascata perfil, avaliações,
//     treinos, séries, logs e contagem de uso da IA.
const {
  ACTIVE_STATUSES,
  stripe,
  httpsJson,
  supabaseAdminHeaders,
  isServerConfigured,
  getUserFromRequest,
  getProfileByUserId,
} = require('./_lib/billing');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');

async function closeStripeCustomer(customerId) {
  const subs = await stripe(`/v1/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=20`);
  if (subs.status === 404) return true; // cliente já não existe
  if (subs.status !== 200) return false;
  for (const s of (subs.data && subs.data.data) || []) {
    if (ACTIVE_STATUSES.has(s.status) || s.status === 'incomplete' || s.status === 'unpaid') {
      const del = await stripe(`/v1/subscriptions/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
      if (del.status >= 400 && del.status !== 404) return false;
    }
  }
  const delCustomer = await stripe(`/v1/customers/${encodeURIComponent(customerId)}`, { method: 'DELETE' });
  return delCustomer.status < 400 || delCustomer.status === 404;
}

async function purgeTrainingImages(userId) {
  const rpc = await httpsJson(`${SUPABASE_URL}/rest/v1/rpc/purge_user_training_samples`, {
    method: 'POST',
    headers: supabaseAdminHeaders(),
    body: { p_user: userId },
  });
  if (rpc.status !== 200 || !Array.isArray(rpc.data)) return false;
  const paths = rpc.data.map((r) => (typeof r === 'string' ? r : r && r.purge_user_training_samples)).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) {
    const del = await httpsJson(`${SUPABASE_URL}/storage/v1/object/jump-training-crops`, {
      method: 'DELETE',
      headers: supabaseAdminHeaders(),
      body: { prefixes: paths.slice(i, i + 100) },
    });
    if (del.status >= 400) return false;
  }
  return true;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!isServerConfigured()) return res.status(500).json({ error: 'Server env not configured' });

  try {
    const user = await getUserFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (body.confirm !== true) return res.status(400).json({ error: 'confirmation_required' });

    const profile = await getProfileByUserId(user.id);
    if (profile && profile.stripe_customer_id) {
      const ok = await closeStripeCustomer(profile.stripe_customer_id);
      if (!ok) return res.status(502).json({ error: 'stripe_cleanup_failed' });
    }

    if (!(await purgeTrainingImages(user.id))) {
      return res.status(502).json({ error: 'storage_cleanup_failed' });
    }

    const del = await httpsJson(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
      method: 'DELETE',
      headers: supabaseAdminHeaders(),
    });
    if (del.status >= 400 && del.status !== 404) {
      console.error('[delete-account] auth delete failed', del.status, del.data);
      return res.status(502).json({ error: 'auth_delete_failed' });
    }
    console.log(`[delete-account] conta excluída ${user.id}`);
    return res.status(200).json({ deleted: true });
  } catch (err) {
    console.error('[delete-account] error:', err);
    return res.status(502).json({ error: 'delete_failed' });
  }
};
