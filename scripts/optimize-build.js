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

// Set lang to it
html = html.replace(/<html lang="[^"]*">/, '<html lang="it">');

// Lock mobile viewport so iOS Safari never auto-zooms on input focus or rapid taps
const mobileViewport = '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />';
if (/<meta name="viewport"[^>]*>/i.test(html)) {
  html = html.replace(/<meta name="viewport"[^>]*>/i, mobileViewport);
} else {
  html = html.replace('</head>', `    ${mobileViewport}\n  </head>`);
}

// Add performance head tags: instant dark background, anti-zoom mobile rules, preload LCP image
const preloadTags = [
  '    <meta name="theme-color" content="#07070A" />',
  '    <meta name="color-scheme" content="dark" />',
  '    <style>html, body, #root { background-color: #07070A !important; color: #FFFFFF; touch-action: manipulation; -webkit-text-size-adjust: 100%; overscroll-behavior-x: none; } input, textarea, select { font-size: 16px !important; }</style>',
];

if (proofAssetPath) {
  console.log(`Preloading LCP image: ${proofAssetPath}`);
  preloadTags.push(`    <link rel="preload" as="image" href="${proofAssetPath}" type="image/webp" fetchpriority="high" />`);
}

const headInsertion = '\n' + preloadTags.join('\n') + '\n  </head>';
html = html.replace('</head>', headInsertion);

fs.writeFileSync(indexPath, html, 'utf8');
console.log('dist/index.html successfully optimized for maximum performance & instant LCP!');
