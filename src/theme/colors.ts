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
