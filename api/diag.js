// Diagnóstico temporário do player de vídeo (web app do iPhone). Só registra no log da Vercel.
const ALLOWED_HOST_RE = /^verticam\.vercel\.app$|^verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$|^(.+\.)?verticam\.app$/i;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  let origin = '';
  try {
    origin = new URL(req.headers.origin || req.headers.referer || '').hostname;
  } catch {}
  if (origin && !ALLOWED_HOST_RE.test(origin)) return res.status(403).end();
  let raw = '';
  await new Promise((resolve) => {
    req.on('data', (c) => {
      if (raw.length < 8000) raw += c;
    });
    req.on('end', resolve);
    req.on('error', resolve);
  });
  console.log('[video-diag]', raw.slice(0, 8000));
  return res.status(204).end();
};
