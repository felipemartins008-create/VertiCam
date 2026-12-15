// Envio automático de e-mail de boas-vindas pós-compra via Resend (sem dependências externas).
// Requer apenas RESEND_API_KEY na Vercel (e opcionalmente RESEND_FROM_EMAIL, ex.: "VertiCam <appverticam@gmail.com>").
const https = require('https');

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const RESEND_FROM = process.env.RESEND_FROM_EMAIL || 'VertiCam <onboarding@resend.dev>';
const DEFAULT_SITE_URL = 'https://verticam.vercel.app';

const COPY = {
  pt: {
    subject: 'VERTICAM | Bem-vindo ao VertiCam Pro — acesse seu app',
    eyebrow: 'ASSINATURA CONFIRMADA',
    title: 'Seu acesso ao VertiCam Pro está pronto',
    body: 'Obrigado por se juntar ao VertiCam! Toque no botão abaixo para ativar sua conta (ou fazer login) e começar sua primeira medição de salto pela câmera.',
    cta: 'Acessar o VertiCam',
    tipTitle: 'Dica rápida no celular:',
    tipBody: 'Depois de abrir o app no Safari (iPhone) ou Chrome (Android), toque em "Adicionar à Tela de Início" para usar o VertiCam como um aplicativo nativo.',
    fallbackLink: 'Se o botão não abrir, copie e cole este link no navegador:',
    footer: 'Qualquer dúvida, basta responder a este e-mail ou escrever para appverticam@gmail.com.',
  },
  it: {
    subject: 'VERTICAM | Benvenuto in VertiCam Pro — accedi all’app',
    eyebrow: 'ABBONAMENTO CONFERMATO',
    title: 'Il tuo accesso a VertiCam Pro è pronto',
    body: 'Grazie per aver scelto VertiCam! Tocca il pulsante qui sotto per attivare il tuo account (o accedere) e iniziare subito la tua prima misurazione del salto con la fotocamera.',
    cta: 'Accedi a VertiCam',
    tipTitle: 'Consiglio rapido da smartphone:',
    tipBody: 'Una volta aperta l’app su Safari (iPhone) o Chrome (Android), seleziona "Aggiungi alla schermata Home" per usare VertiCam come un’app nativa.',
    fallbackLink: 'Se il pulsante non si apre, copia e incolla questo link nel browser:',
    footer: 'Per qualsiasi domanda, rispondi a questa email o scrivi a appverticam@gmail.com.',
  },
  en: {
    subject: 'VERTICAM | Welcome to VertiCam Pro — open your app',
    eyebrow: 'SUBSCRIPTION CONFIRMED',
    title: 'Your VertiCam Pro access is ready',
    body: 'Thanks for joining VertiCam! Tap the button below to activate your account (or log in) and start measuring your vertical jump with your phone camera.',
    cta: 'Open VertiCam',
    tipTitle: 'Quick mobile tip:',
    tipBody: 'Once opened in Safari (iPhone) or Chrome (Android), tap "Add to Home Screen" to use VertiCam just like a native app.',
    fallbackLink: 'If the button doesn’t open, copy and paste this link into your browser:',
    footer: 'Need help? Just reply to this email or contact appverticam@gmail.com.',
  },
};

function resolveLang(locale, currency) {
  const l = String(locale || '').toLowerCase();
  if (l.startsWith('pt') || String(currency || '').toLowerCase() === 'brl') return 'pt';
  if (l.startsWith('it')) return 'it';
  return 'en';
}

function buildHtml(c, accessUrl) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#0A0A0B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#FFFFFF;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0A0A0B;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#141417;border:1px solid #27272A;border-radius:16px;padding:32px 28px;">
          <tr>
            <td style="font-size:11px;font-weight:700;letter-spacing:1.4px;color:#10B981;text-transform:uppercase;padding-bottom:10px;">
              ${c.eyebrow}
            </td>
          </tr>
          <tr>
            <td style="font-size:24px;font-weight:800;line-height:1.25;color:#FFFFFF;padding-bottom:14px;">
              ${c.title}
            </td>
          </tr>
          <tr>
            <td style="font-size:15px;line-height:1.6;color:#D4D4D8;padding-bottom:26px;">
              ${c.body}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:26px;">
              <a href="${accessUrl}" style="display:inline-block;background-color:#E61E2A;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:15px 28px;border-radius:11px;">
                ${c.cta} &rarr;
              </a>
            </td>
          </tr>
          <tr>
            <td style="background-color:#1C1C21;border:1px solid #27272A;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.5;color:#A1A1AA;">
              <strong style="color:#FFFFFF;">${c.tipTitle}</strong> ${c.tipBody}
            </td>
          </tr>
          <tr>
            <td style="font-size:12px;line-height:1.5;color:#71717A;padding-top:22px;word-break:break-all;">
              ${c.fallbackLink}<br/>
              <a href="${accessUrl}" style="color:#A1A1AA;">${accessUrl}</a>
            </td>
          </tr>
          <tr>
            <td style="font-size:12px;line-height:1.5;color:#71717A;padding-top:18px;border-top:1px solid #27272A;margin-top:18px;">
              ${c.footer}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function sendWelcomeEmail({ to, sessionId, locale, currency }) {
  if (!RESEND_API_KEY) {
    console.log('[welcomeEmail] RESEND_API_KEY not configured, skipping welcome email.');
    return Promise.resolve({ skipped: true });
  }
  if (!to || !String(to).includes('@')) {
    return Promise.resolve({ skipped: true, reason: 'no_email' });
  }

  const site = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
  const accessUrl = sessionId
    ? `${site}/?payment=success&session_id=${encodeURIComponent(sessionId)}`
    : `${site}/?login=true`;
  const lang = resolveLang(locale, currency);
  const c = COPY[lang];

  const payload = JSON.stringify({
    from: RESEND_FROM,
    to: [String(to).trim()],
    reply_to: 'appverticam@gmail.com',
    subject: c.subject,
    html: buildHtml(c, accessUrl),
  });

  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: 'api.resend.com',
        path: '/emails',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...(sessionId ? { 'Idempotency-Key': `welcome-${sessionId}` } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ sent: true, status: res.statusCode });
          } else {
            console.error('[welcomeEmail] Resend error:', res.statusCode, data);
            resolve({ sent: false, status: res.statusCode });
          }
        });
      }
    );
    req.setTimeout(8000, () => {
      req.destroy();
      resolve({ sent: false, reason: 'timeout' });
    });
    req.on('error', (err) => {
      console.error('[welcomeEmail] network error:', err && err.message);
      resolve({ sent: false, reason: 'network_error' });
    });
    req.write(payload);
    req.end();
  });
}

module.exports = { sendWelcomeEmail };
