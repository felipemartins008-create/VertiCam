// Recebe as etapas do funil enviadas pelo app (src/services/attribution.ts) e grava no Supabase.
// Anônimo: só um id aleatório do navegador e de onde a pessoa veio. Sem IP, nome ou e-mail.
const { sanitizeTouch, sanitizeFirst, isVisitorId, normalizeFunnel, supabaseInsert, key, str } = require('./_lib/attribution');

const EVENTS = new Set(['visit', 'quiz_start', 'offer_view', 'checkout_start']);
const ALLOWED_HOST_RE = /^verticam\.vercel\.app$|^verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$|^(.+\.)?verticam\.app$/i;

function hostOf(url) {
  try {
    return new URL(String(url)).hostname;
  } catch {
    return '';
  }
}

function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === 'string') return Promise.resolve(JSON.parse(req.body));
  if (Buffer.isBuffer(req.body)) return Promise.resolve(JSON.parse(req.body.toString('utf8')));
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 4096) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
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

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  // Só aceita eventos vindos do próprio site
  const origin = hostOf(req.headers.origin || req.headers.referer || '');
  if (origin && !ALLOWED_HOST_RE.test(origin)) return res.status(403).end();

  let body;
  try {
    body = await readBody(req);
  } catch {
    return res.status(400).end();
  }
  if (!body || !EVENTS.has(body.e) || !isVisitorId(body.v)) return res.status(400).end();

  const touch = sanitizeTouch(body.a);
  const row = {
    visitor_id: body.v,
    event: body.e,
    funnel: normalizeFunnel(body.fn) || 'quiz',
    ...touch,
    ...sanitizeFirst(body.f),
    in_app_browser: key(body.iab),
    device: key(body.d),
    lang: str(body.l, 10),
    country: str(req.headers['x-vercel-ip-country'], 2),
  };

  try {
    const r = await supabaseInsert('funnel_events', row);
    if (!r.ok) console.error('[e] insert failed', r.status);
  } catch (err) {
    console.error('[e] insert error', err && err.message);
  }
  return res.status(204).end();
};
