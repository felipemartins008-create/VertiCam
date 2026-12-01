#!/usr/bin/env node
/**
 * VertiCam Automated 11-Language i18n Audit & Regression Shield
 * Run: node scripts/audit-i18n.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REQUIRED_LANGS = ['pt', 'it', 'en', 'es', 'fr', 'de', 'pl', 'tr', 'ru', 'ja', 'ko'];
const FORBIDDEN_PATTERNS = [
  /VolleyJump/i,
  /Irineu\s+Loturco/i,
  /M[eé]todo\s+Loturco/i,
  /t w powietrzu/i,
];

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

let failures = 0;

function fail(msg) {
  console.error(`❌ ${msg}`);
  failures++;
}

function pass(msg) {
  console.log(`✅ ${msg}`);
}

// 1. Check all 11 languages exist in every TS locale dictionary
const localeFiles = walk(path.join(ROOT, 'src', 'locales'), ['.ts']);
for (const file of localeFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  const missing = REQUIRED_LANGS.filter(
    (lang) => !new RegExp(`^\\s{2}${lang}:\\s*\\{`, 'm').test(content)
  );
  if (missing.length > 0) {
    fail(`${rel}: missing language blocks -> ${missing.join(', ')}`);
  } else {
    pass(`${rel}: 11/11 languages present`);
  }
}

// 2. Check forbidden brand/method strings across locales, screens, components, services
const checkDirs = ['locales', 'screens', 'components', 'services', 'utils', 'config'];
const allSrcFiles = checkDirs.flatMap((d) =>
  walk(path.join(ROOT, 'src', d), ['.ts', '.tsx', '.json'])
);
let forbiddenHits = 0;
for (const file of allSrcFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  for (const rx of FORBIDDEN_PATTERNS) {
    if (rx.test(content)) {
      fail(`${rel}: forbidden pattern matched ${rx}`);
      forbiddenHits++;
    }
  }
}
if (forbiddenHits === 0) {
  pass('0 forbidden brand/method terms (VolleyJump / Irineu Loturco / Polish leak)');
}

// 3. Check for bilingual PT/EN shortcuts (isPt / language === 'pt') in UI & engines
const uiAndEngineFiles = ['screens', 'components', 'services'].flatMap((d) =>
  walk(path.join(ROOT, 'src', d), ['.ts', '.tsx'])
);
const bilingualHits = [];
for (const file of uiAndEngineFiles) {
  const rel = path.relative(ROOT, file);
  if (rel.endsWith('i18n.ts')) continue;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (
      /\bconst\s+isPt\b|\blanguage\s*===\s*['"]pt['"]/.test(line) &&
      !/language\s*===\s*['"]pt['"]\s*\|\|\s*language\s*===\s*['"]es['"]/.test(line)
    ) {
      bilingualHits.push(`${rel}:${idx + 1}: ${line.trim()}`);
    }
  });
}
if (bilingualHits.length > 0) {
  bilingualHits.forEach((h) => fail(`Bilingual shortcut found: ${h}`));
} else {
  pass('0 bilingual PT/EN shortcuts in screens, components, and services');
}

// 4. Check for legacy t('...') calls in screens & components
const uiFiles = ['screens', 'components'].flatMap((d) =>
  walk(path.join(ROOT, 'src', d), ['.tsx'])
);
const legacyTHits = [];
for (const file of uiFiles) {
  const rel = path.relative(ROOT, file);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (/(?<![\w.])t\(['"][a-zA-Z0-9_.-]+['"]/.test(line)) {
      legacyTHits.push(`${rel}:${idx + 1}: ${line.trim()}`);
    }
  });
}
if (legacyTHits.length > 0) {
  legacyTHits.forEach((h) => fail(`Legacy t() call found: ${h}`));
} else {
  pass('0 legacy t() calls in screens and components');
}

// 5. Check for hardcoded Euro symbol in pricing screens
const pricingScreens = [
  'src/screens/QuizScreen.tsx',
  'src/screens/PaywallScreen.tsx',
  'src/components/StripeEmbeddedCheckoutModal.tsx',
];
let euroHits = 0;
for (const rel of pricingScreens) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const content = fs.readFileSync(full, 'utf8');
  if (content.includes('€')) {
    fail(`${rel}: contains hardcoded € symbol`);
    euroHits++;
  }
}
if (euroHits === 0) {
  pass('0 hardcoded € symbols in Quiz, Paywall, and Checkout modal');
}

console.log('\n────────────────────────────────────────');
if (failures === 0) {
  console.log('🎉 ALL i18n AUDIT CHECKS PASSED (11/11 languages)');
  process.exit(0);
} else {
  console.error(`⚠️  i18n AUDIT FAILED with ${failures} issue(s)`);
  process.exit(1);
}
