const fs = require('fs');
const path = require('path');

const distDir = path.resolve(__dirname, '..', 'dist');
const indexPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error('dist/index.html not found, skipping optimization.');
  process.exit(0);
}

// Find the hashed proof-jump webp asset in dist/assets
let proofAssetPath = '';
const assetsNestedDir = path.join(distDir, 'assets', 'assets');
if (fs.existsSync(assetsNestedDir)) {
  const files = fs.readdirSync(assetsNestedDir);
  const found = files.find(f => f.startsWith('proof-jump') && f.endsWith('.webp'));
  if (found) {
    proofAssetPath = `/assets/assets/${found}`;
  }
}

if (!proofAssetPath) {
  // Try directly under dist/assets
  const assetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    const files = fs.readdirSync(assetsDir);
    const found = files.find(f => f.startsWith('proof-jump') && f.endsWith('.webp'));
    if (found) {
      proofAssetPath = `/assets/${found}`;
    }
  }
}

let html = fs.readFileSync(indexPath, 'utf8');

// Default lang (synced dynamically on client by i18n.ts to user's detected language)
html = html.replace(/<html lang="[^"]*">/, '<html lang="en">');

// Lock mobile viewport so iOS Safari never auto-zooms on input focus or rapid taps
const mobileViewport = '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />';
if (/<meta name="viewport"[^>]*>/i.test(html)) {
  html = html.replace(/<meta name="viewport"[^>]*>/i, mobileViewport);
} else {
  html = html.replace('</head>', `    ${mobileViewport}\n  </head>`);
}

// Add PWA / Apple & Android Home Screen icons + VertiCam Design Tokens
const preloadTags = [
  '    <meta name="theme-color" content="#0A0A0B" />',
  '    <meta name="color-scheme" content="dark" />',
  '    <meta name="apple-mobile-web-app-capable" content="yes" />',
  '    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '    <meta name="apple-mobile-web-app-title" content="VertiCam" />',
  '    <meta name="mobile-web-app-capable" content="yes" />',
  '    <link rel="manifest" href="/manifest.json" />',
  '    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
  '    <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />',
  '    <link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png" />',
  '    <link rel="preconnect" href="https://fonts.googleapis.com" />',
  '    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
  '    <link rel="dns-prefetch" href="https://connect.facebook.net" />',
  '    <link rel="dns-prefetch" href="https://js.stripe.com" />',
  '    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" />',
  '    <style>html, body, #root { background-color: #0A0A0B !important; color: #FFFFFF; touch-action: manipulation; -webkit-text-size-adjust: 100%; overscroll-behavior-x: none; } :where(html, body, #root, [dir="auto"]) { font-family: "Inter", -apple-system, BlinkMacSystemFont, sans-serif; } input, textarea, select { font-size: 16px !important; }</style>',
  `    <noscript><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${process.env.EXPO_PUBLIC_META_PIXEL_ID || '1452797156487544'}&ev=PageView&noscript=1" /></noscript>`,
];

if (proofAssetPath) {
  console.log(`Preloading LCP image: ${proofAssetPath}`);
  preloadTags.push(`    <link rel="preload" as="image" href="${proofAssetPath}" type="image/webp" fetchpriority="high" />`);
}

const headInsertion = '\n' + preloadTags.join('\n') + '\n  </head>';
html = html.replace('</head>', headInsertion);

fs.writeFileSync(indexPath, html, 'utf8');
console.log('dist/index.html successfully optimized for maximum performance & instant LCP!');
