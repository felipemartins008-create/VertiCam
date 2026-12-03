export interface StripePlanConfig {
  id: '1_month' | '3_months' | '6_months';
  intervalCount: number;
}

export const StripeConfig: Record<'1_month' | '3_months' | '6_months', StripePlanConfig> = {
  '1_month': { id: '1_month', intervalCount: 1 },
  '3_months': { id: '3_months', intervalCount: 3 },
  '6_months': { id: '6_months', intervalCount: 6 },
};

export const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

/**
 * Cria uma sessão do Stripe Checkout (Embedded ou Hosted/PayPal) via endpoint serverless da Vercel,
 * usando price_data + product_data inline (100% compatível com Modo Live em todas as moedas PPP).
 */
export async function createEmbeddedCheckoutSession(
  planId: string,
  email?: string,
  uiMode: 'embedded_page' | 'hosted' = 'embedded_page',
  language?: string
): Promise<{ clientSecret?: string; url?: string; sessionId?: string; publishableKey?: string } | null> {
  try {
    const res = await fetch('/api/create-checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId, email, uiMode, language }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      clientSecret: data.clientSecret,
      url: data.url,
      sessionId: data.sessionId,
      publishableKey: data.publishableKey || STRIPE_PUBLISHABLE_KEY,
    };
  } catch {
    return null;
  }
}

/**
 * Mantido por compatibilidade — prefira sempre createEmbeddedCheckoutSession(..., 'hosted', language).
 */
export function getStripeCheckoutUrl(_planId: string, _email?: string): string {
  return 'https://verticam.vercel.app';
}
