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
  heroMetric: { fontSize: 36, lineHeight: 40 },
  h1Desktop: { fontSize: 28, lineHeight: 34 },
  h1Mobile: { fontSize: 22, lineHeight: 28 },
  h2: { fontSize: 18, lineHeight: 24 },
  bodyLg: { fontSize: 15, lineHeight: 21 },
  body: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12, lineHeight: 17 },
  micro: { fontSize: 10, lineHeight: 14 },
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
  primaryHeight: 54,
  primaryRadius: Radii.md,
  primaryMaxWidth: 360,
  primaryFontSize: TypeScale.bodyLg.fontSize, // 15px Space Grotesk Bold
  compactHeight: 36,
  compactHeightMobile: 32,
  compactRadius: Radii.sm,
  iconSize: 34,
  iconSizeMobile: 32,
  stepperSize: 44,
} as const;

/**
 * Escala Oficial VertiCam — Imagens & Mídia do Quiz
 */
export const Media = {
  heroSquareMaxDesktop: 360,
  heroSquareMaxMobile: 310,
  photoCardWidthDesktop: 216,
  photoCardPhotoAspect: 1,       // 600x600 assets (1:1 sem corte)
  comparisonAspect: 16 / 9,      // 1376x768 assets (16:9 sem corte)
  phoneShowcaseDesktop: { width: 260, height: 520 },
  phoneShowcaseMobile: { width: 210, height: 420 },
  mockupDesktop: { width: 140, height: 280 },
  mockupDesktopHighlight: { width: 148, height: 296 },
  mockupMobile: { width: 136, height: 272 },
  mockupMobileHighlight: { width: 144, height: 288 },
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
