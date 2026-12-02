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

    req.on('error', (err) => {
      resolve({ status: 500, error: err.message });
    });

    req.write(bodyStr);
    req.end();
  });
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
    if (!body.eventName) {
      return res.status(400).json({ error: 'eventName is required' });
    }

    const clientIp =
      req.headers['x-forwarded-for'] ||
      req.headers['x-real-ip'] ||
      (req.socket && req.socket.remoteAddress) ||
      '';
    const userAgent = req.headers['user-agent'] || '';
    const ipCountry = req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || '';

    const result = await sendMetaCapiEvent({
      eventName: body.eventName,
      eventId: body.eventId,
      eventSourceUrl: body.eventSourceUrl || req.headers.referer || '',
      email: body.email,
      clientIpAddress: clientIp,
      clientUserAgent: userAgent,
      fbp: body.fbp,
      fbc: body.fbc,
      country: ipCountry,
      customData: body.customData,
      testEventCode: body.testEventCode,
    });

    return res.status(200).json({ ok: true, result });
  } catch (err) {
    console.error('[meta-capi] error:', err);
    return res.status(500).json({ error: 'Failed to forward Meta CAPI event' });
  }
};

module.exports = handler;
module.exports.sendMetaCapiEvent = sendMetaCapiEvent;
