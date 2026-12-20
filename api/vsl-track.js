// Endpoint de telemetria da VSL (estilo VTurb): grava view, play, progress (a cada 5s), pitch e cta_click
const { supabaseInsert, str } = require('./_lib/attribution');

const EVENTS = new Set(['view', 'play', 'progress', 'pitch', 'cta_click']);
const ALLOWED_HOST_RE = /^verticam\.vercel\.app$|^verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$|^(.+\.)?verticam\.app$|^localhost$|^127\.0\.0\.1$/i;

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

function detectBrowser(ua) {
  const s = String(ua || '').toLowerCase();
  if (s.includes('instagram')) return 'Instagram';
  if (s.includes('tiktok') || s.includes('bytedance') || s.includes('musical_ly')) return 'TikTok';
  if (s.includes('fban') || s.includes('fbav')) return 'Facebook';
  if (s.includes('edg/')) return 'Edge';
  if (s.includes('crios') || (s.includes('chrome') && !s.includes('edg'))) return 'Chrome';
  if (s.includes('safari') && !s.includes('chrome')) return 'Safari';
  if (s.includes('firefox')) return 'Firefox';
  return 'Outro';
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const origin = hostOf(req.headers.origin || req.headers.referer || '');
  if (origin && !ALLOWED_HOST_RE.test(origin)) return res.status(403).end();

  let body;
  try {
    body = await readBody(req);
  } catch {
    return res.status(400).end();
  }

  if (!body || !EVENTS.has(body.e)) return res.status(400).end();
  const vid = str(body.v, 80);
  const sid = str(body.s, 80);
  if (!vid || !sid) return res.status(400).end();

  const sec = Math.max(0, Math.min(3600, Math.floor(Number(body.sec) || 0)));
  const dur = Math.max(30, Math.min(3600, Math.floor(Number(body.dur) || 377)));
  const lang = ['pt', 'it', 'en'].includes(String(body.l)) ? String(body.l) : 'pt';
  const device = body.d === 'desktop' ? 'Desktop' : 'Mobile';
  const country = (str(req.headers['x-vercel-ip-country'], 2) || 'XX').toUpperCase();
  const browser = detectBrowser(req.headers['user-agent']);
  const page = str(body.p, 40) || '/vsl';
  const source = (str(body.src, 40) || 'direct').toLowerCase();

  try {
    const r = await supabaseInsert('vsl_events', {
      visitor_id: vid,
      session_id: sid,
      event: body.e,
      lang,
      page,
      sec,
      duration: dur,
      device,
      browser,
      country,
      source,
    });
    if (!r.ok) console.error('[vsl-track] insert failed', r.status);
  } catch (err) {
    console.error('[vsl-track] error', err && err.message);
  }
  return res.status(204).end();
};
