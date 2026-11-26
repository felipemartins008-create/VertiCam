export const Colors = {
  // Backgrounds - High-Contrast Deep Black & Carbon (Estilo IMPULSÃO)
  background: '#070709',       // Preto profundo / Ônix
  cardBackground: '#121216',   // Carbono escuro elevado
  cardBorder: 'rgba(255, 255, 255, 0.08)', // Borda sutil de alto contraste
  surfaceHighlight: '#1A1A22', // Superfície ativa / selecionada
  surfaceDark: '#0A0A0D',      // Fundo rebaixado

  // Brand Accents - Vermelho Elétrico & Carmesim (Identidade IMPULSÃO)
  primary: '#FF1E27',          // Vermelho Elétrico Primário (botões de ação, badges)
  primaryHover: '#E50914',     // Vermelho Intenso / Hover
  primaryGlow: 'rgba(255, 30, 39, 0.28)', // Brilho neon vermelho
  primarySubtle: 'rgba(255, 30, 39, 0.12)', // Fundo de tags/pílulas

  secondary: '#FF3B44',        // Vermelho Coral / Secundário dinâmico
  secondaryGlow: 'rgba(255, 59, 68, 0.22)',

  accentRed: '#FF1E27',        // Vermelho Destaque
  accentCrimson: '#DC2626',    // Vermelho Escuro
  accentCoral: '#FF5252',      // Coral claro para detalhes
  accentGreen: '#10B981',      // Verde apenas para confirmação/sucesso
  accentYellow: '#F59E0B',     // Amarelo para alertas
  accentBlue: '#38BDF8',       // Azul técnico discreto se necessário

  // Typography
  textPrimary: '#FFFFFF',      // Branco puro
  textSecondary: '#A1A1AA',    // Cinza claro neutro (Zinc 400)
  textMuted: '#71717A',        // Cinza médio para legendas (Zinc 500)
  textRed: '#FF2A33',          // Texto de ênfase vermelho

  // System
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  black: '#000000',
  white: '#FFFFFF',

  // Gradients (Linear gradient arrays)
  gradientHero: ['#121216', '#070709'] as const,
  gradientAccent: ['#FF1E27', '#DC2626'] as const, // Gradiente Vermelho IMPULSÃO
  gradientRedGlow: ['#FF2A33', '#B91C1C'] as const,
  gradientCard: ['#141419', '#0D0D11'] as const,
  gradientFire: ['#FF3B30', '#FF1E27', '#991B1B'] as const,
  gradientGold: ['#FBBF24', '#D97706'] as const,
};
