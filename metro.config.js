const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Suporte a react-native-svg no web
config.resolver.sourceExts.push('mjs');

// Ícones (web): `import { X } from 'lucide-react-native'` trazia a biblioteca inteira
// (1.500+ ícones, ~3 MB) para o download inicial. Aqui geramos um módulo só com os ícones
// que o código importa e redirecionamos o pacote para ele. A lista é refeita a cada vez
// que o Metro inicia (build da Vercel ou `expo start`); um ícone novo pede reiniciar o
// servidor local. Se o nome não existir na biblioteca, o build para com erro.
const LUCIDE = 'lucide-react-native';

function listSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSourceFiles(full, out);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function buildLucideShim() {
  const pkgDir = path.dirname(require.resolve(`${LUCIDE}/package.json`, { paths: [__dirname] }));
  const barrel = fs.readFileSync(path.join(pkgDir, 'dist/esm/lucide-react-native.js'), 'utf8');

  // Nome exportado (inclui nomes antigos/aliases) -> arquivo do ícone
  const iconFiles = new Map();
  for (const m of barrel.matchAll(/export \{([^}]+)\} from '\.\/(icons\/[^']+\.js)';/g)) {
    for (const part of m[1].split(',')) {
      const alias = part.trim().match(/^default as (\w+)$/);
      if (alias) iconFiles.set(alias[1], m[2]);
    }
  }

  const files = [path.join(__dirname, 'App.tsx'), ...listSourceFiles(path.join(__dirname, 'src'))];
  const used = new Set();
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    if (!source.includes(LUCIDE)) continue;
    const named = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]lucide-react-native['"]/g;
    const consumed = source.replace(named, (_, names) => {
      for (const raw of names.split(',')) {
        const name = raw.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
        if (name) used.add(name);
      }
      return '';
    });
    // Outro formato de import (namespace, default, require): usa o pacote inteiro, sem risco.
    if (consumed.includes(`'${LUCIDE}'`) || consumed.includes(`"${LUCIDE}"`)) return null;
  }

  const outDir = path.join(__dirname, 'node_modules', '.cache', 'verticam-lucide');
  const lines = [];
  for (const name of [...used].sort()) {
    if (name === 'LucideIcon' || name === 'LucideProps') continue; // só tipos
    const file = iconFiles.get(name);
    if (!file) throw new Error(`[metro] Ícone "${name}" não existe em ${LUCIDE}.`);
    lines.push(`export { default as ${name} } from ${JSON.stringify(path.relative(outDir, path.join(pkgDir, 'dist/esm', file)).split(path.sep).join('/'))};`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'index.js');
  const content = `// Gerado por metro.config.js — não editar.\n${lines.join('\n')}\n`;
  if (!fs.existsSync(outFile) || fs.readFileSync(outFile, 'utf8') !== content) fs.writeFileSync(outFile, content);
  return outFile;
}

const lucideShim = buildLucideShim();
if (lucideShim) {
  const upstreamResolve = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'web' && moduleName === LUCIDE) {
      return { type: 'sourceFile', filePath: lucideShim };
    }
    return upstreamResolve
      ? upstreamResolve(context, moduleName, platform)
      : context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
