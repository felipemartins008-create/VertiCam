const crypto = require('crypto');
const https = require('https');

const DEFAULT_PIXEL_ID = '1452797156487544';

function sha256Normalized(value) {
  if (!value) return undefined;
  const clean = String(value).trim().toLowerCase();
  if (!clean) return undefined;
  return crypto.createHash('sha256').update(clean, 'utf8').digest('hex');
}

function sendMetaCapiEvent({
  eventName,
  eventId,
  eventTime,
  eventSourceUrl,
  email,
  clientIpAddress,
  clientUserAgent,
  fbp,
  fbc,
  country,
  customData,
  testEventCode,
}) {
  const pixelId = process.env.META_PIXEL_ID || process.env.EXPO_PUBLIC_META_PIXEL_ID || DEFAULT_PIXEL_ID;
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN || '';

  if (!pixelId || !accessToken) {
    return Promise.resolve({ skipped: true, reason: 'missing_meta_capi_token' });
  }

  const userData = {};
  const hashedEmail = sha256Normalized(email);
  if (hashedEmail) userData.em = [hashedEmail];
  if (clientIpAddress) userData.client_ip_address = String(clientIpAddress).split(',')[0].trim();
  if (clientUserAgent) userData.client_user_agent = String(clientUserAgent);
  if (fbp) userData.fbp = String(fbp);
  if (fbc) userData.fbc = String(fbc);
  const hashedCountry = sha256Normalized(country);
  if (hashedCountry) userData.country = [hashedCountry];

  const eventPayload = {
    event_name: eventName,
    event_time: eventTime || Math.floor(Date.now() / 1000),
    action_source: 'website',
    user_data: userData,
  };

  if (eventId) eventPayload.event_id = String(eventId);
  if (eventSourceUrl) eventPayload.event_source_url = String(eventSourceUrl);
  if (customData && Object.keys(customData).length > 0) {
    eventPayload.custom_data = customData;
  }

  const bodyObj = { data: [eventPayload] };
  const resolvedTestCode = testEventCode || process.env.META_TEST_EVENT_CODE || '';
  if (resolvedTestCode) {
    bodyObj.test_event_code = resolvedTestCode;
  }

  const bodyStr = JSON.stringify(bodyObj);

  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: 'graph.facebook.com',
        port: 443,
        path: `/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            const parsed = raw ? JSON.parse(raw) : {};
            resolve({ status: res.statusCode || 500, data: parsed });
          } catch {
            resolve({ status: res.statusCode || 500, raw });
          }
        });
      }
    );

    // A Meta nunca pode segurar o webhook da Stripe: desiste após 5 s
    req.setTimeout(5000, () => req.destroy(new Error('meta_capi_timeout')));
    req.on('error', (err) => {
      resolve({ status: 500, error: err.message });
    });

    req.write(bodyStr);
    req.end();
  });
}

// Eventos que o navegador pode pedir. "Purchase" NÃO está aqui: só o webhook do Stripe
// (pagamento confirmado) envia Purchase, para ninguém forjar vendas e bagunçar os anúncios.
const BROWSER_ALLOWED_EVENTS = new Set(['PageView', 'ViewContent', 'InitiateCheckout', 'Lead', 'CompleteRegistration']);
// Só o domínio do app e as prévias deste projeto na Vercel (não qualquer *.vercel.app)
const ALLOWED_HOST_RE = /^verticam\.vercel\.app$|^verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$|^localhost$|^127\.0\.0\.1$/i;

function hostOf(url) {
  try {
    return new URL(String(url)).hostname;
  } catch {
    return '';
  }
}

function isAllowedHost(host) {
  if (!host) return false;
  const site = hostOf(process.env.SITE_URL || '');
  return (site && (host === site || host.endsWith(`.${site}`))) || ALLOWED_HOST_RE.test(host);
}

function sanitizeCustomData(cd) {
  if (!cd || typeof cd !== 'object' || Array.isArray(cd)) return undefined;
  const out = {};
  for (const key of ['currency', 'value', 'content_name', 'content_type', 'content_category', 'content_ids']) {
    const v = cd[key];
    if (v === undefined || v === null) continue;
    if (key === 'value') {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n < 100000) out.value = n;
    } else if (key === 'content_ids') {
      if (Array.isArray(v)) out.content_ids = v.slice(0, 5).map((x) => String(x).slice(0, 64));
    } else {
      out[key] = String(v).slice(0, 100);
    }
  }
  return Object.keys(out).length ? out : undefined;
}

const handler = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!body.eventName || !BROWSER_ALLOWED_EVENTS.has(String(body.eventName))) {
      return res.status(400).json({ error: 'eventName not allowed' });
    }
    // Só aceita chamadas vindas das páginas do próprio site
    const originHost = hostOf(req.headers.origin || req.headers.referer || '');
    if (!isAllowedHost(originHost)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    const sourceUrl = body.eventSourceUrl && isAllowedHost(hostOf(body.eventSourceUrl))
      ? String(body.eventSourceUrl).slice(0, 500)
      : req.headers.referer || '';

    const clientIp =
      req.headers['x-forwarded-for'] ||
      req.headers['x-real-ip'] ||
      (req.socket && req.socket.remoteAddress) ||
      '';
    const userAgent = req.headers['user-agent'] || '';
    const ipCountry = req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || '';

    const result = await sendMetaCapiEvent({
      eventName: String(body.eventName),
      eventId: body.eventId ? String(body.eventId).slice(0, 100) : undefined,
      eventSourceUrl: sourceUrl,
      email: typeof body.email === 'string' && body.email.length < 200 ? body.email : undefined,
      clientIpAddress: clientIp,
      clientUserAgent: userAgent,
      fbp: typeof body.fbp === 'string' ? body.fbp.slice(0, 200) : undefined,
      fbc: typeof body.fbc === 'string' ? body.fbc.slice(0, 300) : undefined,
      country: ipCountry,
      customData: sanitizeCustomData(body.customData),
      // testEventCode só pela variável de ambiente META_TEST_EVENT_CODE (nunca pelo navegador)
    });

    return res.status(200).json({ ok: true, status: result && result.status });
  } catch (err) {
    console.error('[meta-capi] error:', err);
    return res.status(500).json({ error: 'Failed to forward Meta CAPI event' });
  }
};

module.exports = handler;
module.exports.sendMetaCapiEvent = sendMetaCapiEvent;
