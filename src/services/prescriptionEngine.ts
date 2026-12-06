import { getAppCopy, SupportedLanguage } from './i18n';

/**
 * Cálculo e diagnóstico do EUR (CMJ ÷ SJ) usados na avaliação.
 * A prescrição do treino fica em trainingEngine.ts (o antigo motor diário por 1RM foi removido).
 */
export class PrescriptionEngine {
  /**
   * Calcola il rapporto EUR (Elastic Utilization Ratio) = CMJ / SJ
   */
  public static calculateEUR(cmjHeightCm: number, sjHeightCm: number): number {
    if (sjHeightCm <= 0) return 1.0;
    return Math.round((cmjHeightCm / sjHeightCm) * 100) / 100;
  }

  /**
   * Diagnostica il profilo neuromuscolare in base all'EUR
   */
  public static getEURDiagnostic(eur: number, lang: SupportedLanguage = 'pt'): {
    deficitType: 'elastic' | 'concentric_strength' | 'balanced';
    recommendation: string;
  } {
    const evalCopy = getAppCopy(lang).evaluations;
    if (eur < 1.10) {
      return {
        deficitType: 'elastic',
        recommendation: evalCopy.eurElasticDeficit,
      };
    }
    if (eur > 1.20) {
      return {
        deficitType: 'concentric_strength',
        recommendation: evalCopy.eurStrengthDeficit,
      };
    }
    return {
      deficitType: 'balanced',
      recommendation: evalCopy.eurBalanced,
    };
  }
}
