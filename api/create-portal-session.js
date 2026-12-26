// POST /api/create-portal-session
// Abre o Portal do Cliente Stripe SOMENTE para o dono da conta logada.
// Antes: qualquer pessoa enviava um e-mail qualquer e recebia o portal daquele cliente.
// Agora: exige o access token do Supabase e usa o cliente Stripe vinculado ao perfil
// (ou, se ainda não houver vínculo, o e-mail CONFIRMADO do próprio login).
const {
  stripe,
  isServerConfigured,
  getUserFromRequest,
  getProfileByUserId,
} = require('./_lib/billing');

const DEFAULT_SITE_URL = 'https://verticam.vercel.app';

function safeReturnUrl(req) {
  const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
  if (site) return `${site}/`;
  const origin = String(req.headers.origin || '');
  // Só aceita o domínio do VertiCam, as prévias deste projeto na Vercel ou localhost
  if (
    /^https:\/\/verticam\.vercel\.app$/i.test(origin) ||
    /^https:\/\/verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$/i.test(origin) ||
    /^https:\/\/([a-z0-9-]+\.)?verticam\.app$/i.test(origin) ||
    /^http:\/\/localhost(:\d+)?$/.test(origin)
  ) {
    return `${origin}/`;
  }
  return `${DEFAULT_SITE_URL}/`;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!isServerConfigured()) return res.status(500).json({ error: 'Server billing env not configured' });

  try {
    const user = await getUserFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    let customerId = null;
    const profile = await getProfileByUserId(user.id);
    if (profile && profile.stripe_customer_id) {
      customerId = profile.stripe_customer_id;
    } else if (user.email && user.emailProven) {
      // Sem cliente ligado à conta: só procura pelo e-mail se a sessão provou o e-mail
      const customers = await stripe(`/v1/customers?email=${encodeURIComponent(user.email)}&limit=1`);
      if (customers.status >= 400) {
        return res.status(502).json({ error: 'Stripe customer lookup failed' });
      }
      const c = customers.data && customers.data.data && customers.data.data[0];
      customerId = c && c.id ? c.id : null;
    }

    if (!customerId) {
      return res.status(404).json({ error: 'Stripe customer not found for this account' });
    }

    const form = [
      `customer=${encodeURIComponent(customerId)}`,
      `return_url=${encodeURIComponent(safeReturnUrl(req))}`,
    ].join('&');
    const portal = await stripe('/v1/billing_portal/sessions', { method: 'POST', form });
    if (portal.status >= 400 || !portal.data || !portal.data.url) {
      return res.status(502).json({
        error: (portal.data && portal.data.error && portal.data.error.message) || 'Failed to create billing portal session',
      });
    }
    return res.status(200).json({ url: portal.data.url });
  } catch (err) {
    console.error('[create-portal-session] error:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};
