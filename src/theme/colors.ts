import { Platform } from 'react-native';

/**
 * VertiCam Official Identity — Design Tokens
 * - Preto Carbono (Base): #0A0A0B
 * - Carmesim Cinético (Ação): #E61E2A
 * - Branco Óptico (Dados): #FFFFFF
 * - Grafite Técnico (Superfície): #18181B
 * - Tipografia Display: Space Grotesk
 * - Tipografia Telemetria: JetBrains Mono / Inter
 */
export const Fonts = {
  display: Platform.select({
    web: '"Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif',
    default: undefined,
  }),
  body: Platform.select({
    web: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    default: undefined,
  }),
  mono: Platform.select({
    web: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    default: undefined,
  }),
} as const;

/**
 * Escala Oficial VertiCam — Tipografia (8 níveis)
 */
export const TypeScale = {
  heroMetric: { fontSize: 42, lineHeight: 46 },
  h1Desktop: { fontSize: 30, lineHeight: 36 },
  h1Mobile: { fontSize: 26, lineHeight: 32 },
  h2: { fontSize: 20, lineHeight: 26 },
  bodyLg: { fontSize: 16, lineHeight: 23 },
  body: { fontSize: 15, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18 },
  micro: { fontSize: 11, lineHeight: 15 },
} as const;

/**
 * Escala Oficial VertiCam — Raios de Borda (5 níveis técnicos)
 */
export const Radii = {
  xs: 6,    // Badges, checkboxes, micro-tags
  sm: 10,   // Botões compactos, inputs, molduras internas de foto
  md: 14,   // Todos os botões principais (Padrão Técnico), sub-cards
  lg: 16,   // Cards principais, modais, hero cards de imagem
  full: 999,// Avatares, dots, indicadores circulares
} as const;

/**
 * Escala Oficial VertiCam — Botões (Padrão Técnico)
 */
export const Buttons = {
  primaryHeight: 58,
  primaryRadius: Radii.md,
  primaryMaxWidth: 440,
  primaryFontSize: TypeScale.bodyLg.fontSize, // 16px Space Grotesk Bold
  compactHeight: 40,
  compactHeightMobile: 38,
  compactRadius: Radii.sm,
  iconSize: 38,
  iconSizeMobile: 38,
  stepperSize: 50,
} as const;

/**
 * Escala Oficial VertiCam — Imagens & Mídia do Quiz
 */
export const Media = {
  heroSquareMaxDesktop: 390,
  heroSquareMaxMobile: 400,
  photoCardWidthDesktop: 220,
  photoCardPhotoAspect: 1,       // 600x600 assets (1:1 sem corte)
  comparisonAspect: 16 / 9,      // 1376x768 assets (16:9 sem corte)
  phoneShowcaseDesktop: { width: 270, height: 540 },
  phoneShowcaseMobile: { width: 256, height: 512 },
  mockupDesktop: { width: 150, height: 300 },
  mockupDesktopHighlight: { width: 160, height: 320 },
  mockupMobile: { width: 168, height: 336 },
  mockupMobileHighlight: { width: 184, height: 368 },
} as const;

export const Colors = {
  // Backgrounds — Preto Carbono & Grafite Técnico (Identidade VertiCam)
  background: '#0A0A0B',       // Preto Carbono (Base)
  cardBackground: '#18181B',   // Grafite Técnico (Superfície)
  cardBorder: 'rgba(255, 255, 255, 0.08)', // Borda sutil de alto contraste
  surfaceHighlight: '#222227', // Superfície ativa / selecionada sobre Grafite Técnico
  surfaceDark: '#111114',      // Superfície rebaixada interna (inset dentro de cards #18181B)

  // Brand Accents — Carmesim Cinético (Ação)
  primary: '#E61E2A',          // Carmesim Cinético (Ação, PRs, picos de potência, vetores)
  primaryHover: '#C81722',     // Carmesim Cinético escuro / hover
  primaryGlow: 'rgba(230, 30, 42, 0.28)', // Brilho cinético
  primarySubtle: 'rgba(230, 30, 42, 0.14)', // Fundo sutil de tags/pílulas

  secondary: '#F43F4A',        // Carmesim claro / secundário dinâmico
  secondaryGlow: 'rgba(230, 30, 42, 0.22)',

  accentRed: '#E61E2A',        // Carmesim Cinético
  accentCrimson: '#B91620',    // Carmesim profundo
  accentCoral: '#FF5252',      // Coral claro para detalhes
  accentGreen: '#10B981',      // Esmeralda semântico (confirmação/prontidão ótima)
  accentYellow: '#F59E0B',     // Âmbar semântico (alerta/fadiga moderada)
  accentBlue: '#38BDF8',       // Azul técnico discreto se necessário

  // Typography — Branco Óptico (Dados)
  textPrimary: '#FFFFFF',      // Branco Óptico
  textSecondary: '#A1A1AA',    // Cinza neutro (Zinc 400)
  textMuted: '#71717A',        // Cinza médio para legendas (Zinc 500)
  textRed: '#E61E2A',          // Texto de ênfase Carmesim Cinético

  // System
  success: '#10B981',
  warning: '#F59E0B',
  error: '#E61E2A',
  black: '#000000',
  white: '#FFFFFF',

  // Gradients (Linear gradient arrays)
  gradientHero: ['#18181B', '#0A0A0B'] as const,
  gradientAccent: ['#E61E2A', '#B91620'] as const,
  gradientRedGlow: ['#E61E2A', '#991B1B'] as const,
  gradientCard: ['#18181B', '#121215'] as const,
  gradientFire: ['#F43F4A', '#E61E2A', '#991B1B'] as const,
  gradientGold: ['#FBBF24', '#D97706'] as const,
};
