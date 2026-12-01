const https = require('https');

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY || '';

function stripeRequest(path, { method = 'GET', formBody = null } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {
      Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
    };
    if (formBody !== null) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['Content-Length'] = Buffer.byteLength(formBody);
    }

    const req = https.request(
      {
        hostname: 'api.stripe.com',
        port: 443,
        path,
        method,
        headers,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = raw ? JSON.parse(raw) : null;
          } catch {
            parsed = { raw };
          }
          resolve({ status: res.statusCode || 500, data: parsed });
        });
      }
    );

    req.on('error', reject);
    if (formBody !== null) req.write(formBody);
    req.end();
  });
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!STRIPE_SECRET_KEY) {
    return res.status(500).json({ error: 'STRIPE_SECRET_KEY is not configured' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    const origin = req.headers.origin || 'https://verticam.vercel.app';
    const returnUrl = body.returnUrl || origin;

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid customer email is required' });
    }

    const customersRes = await stripeRequest(
      `/v1/customers?email=${encodeURIComponent(email)}&limit=1`,
      { method: 'GET' }
    );

    if (customersRes.status >= 400) {
      return res.status(customersRes.status).json({
        error: customersRes.data?.error?.message || 'Stripe customer lookup failed',
      });
    }

    const customer = customersRes.data?.data?.[0];
    if (!customer || !customer.id) {
      return res.status(404).json({ error: 'Stripe customer not found for this email' });
    }

    const formBody = [
      `customer=${encodeURIComponent(customer.id)}`,
      `return_url=${encodeURIComponent(returnUrl)}`,
    ].join('&');

    const portalRes = await stripeRequest('/v1/billing_portal/sessions', {
      method: 'POST',
      formBody,
    });

    if (portalRes.status >= 400 || !portalRes.data?.url) {
      return res.status(portalRes.status).json({
        error: portalRes.data?.error?.message || 'Failed to create Stripe billing portal session',
      });
    }

    return res.status(200).json({ url: portalRes.data.url });
  } catch (err) {
    console.error('[create-portal-session] error:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};
