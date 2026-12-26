// Recebe as etapas do funil enviadas pelo app (src/services/attribution.ts) e grava no Supabase.
// Anônimo: só um id aleatório do navegador e de onde a pessoa veio. Sem IP, nome ou e-mail.
const { sanitizeTouch, sanitizeFirst, isVisitorId, normalizeFunnel, supabaseInsert, key, str } = require('./_lib/attribution');
const { httpsJson, supabaseAdminHeaders } = require('./_lib/billing');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const DEFAULT_SPEED_CFG = { speed_mode: 'ab', speed_variants: [1.0, 1.1, 1.2], fixed_speed: 1.0 };

function parseSpeed(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0.75 || n > 2.0) return 1.0;
  return Math.round(n * 100) / 100;
}

const EVENTS = new Set(['visit', 'quiz_start', 'offer_view', 'checkout_start']);
const VSL_EVENTS = new Set(['view', 'play', 'progress', 'pitch', 'cta_click']);
const ALLOWED_HOST_RE = /^verticam\.vercel\.app$|^verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$|^(.+\.)?verticam\.app$|^localhost$|^127\.0\.0\.1$/i;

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


// ── Filtro de robôs de revisão de anúncios (Meta etc.) ──
// Quando um anúncio é publicado/editado, o Meta abre o link de vários países (EUA, Irlanda, Suécia...)
// fora do app do Instagram/Facebook. Gente de verdade clica dentro do app e está no país do anúncio.
// Visita paga FORA do app e FORA do país do mercado do link = robô → vai para *_bots, não conta no painel.
const MARKET_COUNTRIES = { br: ['BR'], pt: ['BR', 'PT'], it: ['IT', 'SM', 'VA', 'CH'] };
const IN_APP_BROWSERS = new Set(['instagram', 'facebook', 'tiktok', 'messenger', 'threads']);
const PAID_SOURCES = new Set(['meta', 'facebook', 'instagram', 'tiktok', 'google']);

function marketOf(path) {
  const m = String(path || '').toLowerCase().match(/^\/(?:ab|vsl|tt|ig|yt|fb)-(br|pt|it)\b/);
  return m ? m[1] : null;
}

function isAdReviewBot({ paid, inApp, country, path }) {
  if (!paid || inApp) return false;
  const market = marketOf(path);
  if (!market) return false;
  const c = String(country || '').toUpperCase();
  if (!c || c === 'XX') return false;
  return !MARKET_COUNTRIES[market].includes(c);
}

// Limite simples por IP: até RATE_MAX eventos por minuto em cada instância da função.
// Uma sessão normal da VSL manda bem menos que isso (progresso a cada poucos segundos).
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 240;
const rateHits = new Map();

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req.headers['x-real-ip'] || '') || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  let entry = rateHits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    entry = { start: now, count: 0 };
    rateHits.set(ip, entry);
  }
  entry.count += 1;
  if (rateHits.size > 5000) {
    for (const [k, v] of rateHits) if (now - v.start > RATE_WINDOW_MS) rateHits.delete(k);
  }
  return entry.count > RATE_MAX;
}

module.exports = async (req, res) => {
  // Configuração pública do Teste A/B de Velocidade da VSL (GET /api/e?vsl_cfg=1)
  if (req.method === 'GET') {
    const query = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    if (String(query.vsl_cfg) !== '1') {
      res.setHeader('Allow', 'POST');
      return res.status(405).end();
    }
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    try {
      if (SUPABASE_URL) {
        const r = await httpsJson(
          `${SUPABASE_URL}/rest/v1/vsl_settings?id=eq.1&select=speed_mode,speed_variants,fixed_speed`,
          { method: 'GET', headers: supabaseAdminHeaders() }
        );
        if (r.status === 200 && Array.isArray(r.data) && r.data[0]) {
          const row = r.data[0];
          const variants = Array.isArray(row.speed_variants)
            ? row.speed_variants.map(parseSpeed).filter((v, i, arr) => arr.indexOf(v) === i)
            : DEFAULT_SPEED_CFG.speed_variants;
          return res.status(200).json({
            speed_mode: row.speed_mode === 'fixed' ? 'fixed' : 'ab',
            speed_variants: variants.length > 0 ? variants : DEFAULT_SPEED_CFG.speed_variants,
            fixed_speed: parseSpeed(row.fixed_speed),
          });
        }
      }
    } catch {}
    return res.status(200).json(DEFAULT_SPEED_CFG);
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  // Só aceita eventos vindos do próprio site (navegadores sempre mandam Origin ou Referer)
  const origin = hostOf(req.headers.origin || req.headers.referer || '');
  if (!origin || !ALLOWED_HOST_RE.test(origin)) return res.status(403).end();

  // Limite de eventos por IP (por instância), contra quem tenta inflar as métricas
  if (isRateLimited(clientIp(req))) return res.status(429).end();

  let body;
  try {
    body = await readBody(req);
  } catch {
    return res.status(400).end();
  }
  if (!body) return res.status(400).end();

  // Telemetria da VSL (estilo VTurb) consolidada aqui para manter <= 12 funções na Vercel
  if (body.vsl === 1) {
    if (!VSL_EVENTS.has(body.e)) return res.status(400).end();
    const vid = str(body.v, 80);
    const sid = str(body.s, 80);
    if (!vid || !sid) return res.status(400).end();
    try {
      const baseRow = {
        visitor_id: vid,
        session_id: sid,
        event: body.e,
        lang: ['pt', 'it', 'en'].includes(String(body.l)) ? String(body.l) : 'pt',
        page: str(body.p, 40) || '/vsl',
        sec: Math.max(0, Math.min(3600, Math.floor(Number(body.sec) || 0))),
        duration: Math.max(30, Math.min(3600, Math.floor(Number(body.dur) || 377))),
        device: body.d === 'desktop' ? 'Desktop' : 'Mobile',
        browser: detectBrowser(req.headers['user-agent']),
        country: (str(req.headers['x-vercel-ip-country'], 2) || 'XX').toUpperCase(),
        source: (str(body.src, 40) || 'direct').toLowerCase(),
        campaign: str(body.cmp, 120) || '(sem campanha)',
        adset: str(body.ads, 120) || '(sem conjunto)',
        ad: str(body.ad, 120) || '(sem criativo)',
      };
      const vslBot = isAdReviewBot({
        paid: PAID_SOURCES.has(baseRow.source),
        inApp: IN_APP_BROWSERS.has(String(baseRow.browser || '').toLowerCase()),
        country: baseRow.country,
        // Página Aberta (/lp) não tem mercado no caminho: usa o idioma do vídeo
        path: baseRow.page === '/lp' && baseRow.lang !== 'en' ? `/ab-${baseRow.lang}` : baseRow.page,
      });
      const vslTable = vslBot ? 'vsl_events_bots' : 'vsl_events';
      let r = await supabaseInsert(vslTable, { ...baseRow, speed: parseSpeed(body.spd) });
      // Fallback caso a coluna speed ainda não tenha sido criada pela migration v3
      if (!r.ok && r.status === 400) {
        r = await supabaseInsert(vslTable, baseRow);
      }
      if (!r.ok) console.error('[e/vsl] insert failed', r.status);
    } catch (err) {
      console.error('[e/vsl] error', err && err.message);
    }
    return res.status(204).end();
  }

  if (!EVENTS.has(body.e) || !isVisitorId(body.v)) return res.status(400).end();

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
    const bot = isAdReviewBot({
      paid: row.medium === 'paid',
      inApp: IN_APP_BROWSERS.has(String(row.in_app_browser || '').toLowerCase()),
      country: row.country,
      path: row.landing_path,
    });
    const r = await supabaseInsert(bot ? 'funnel_events_bots' : 'funnel_events', row);
    if (!r.ok) console.error('[e] insert failed', r.status);
  } catch (err) {
    console.error('[e] insert error', err && err.message);
  }
  return res.status(204).end();
};
