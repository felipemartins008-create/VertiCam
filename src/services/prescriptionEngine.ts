import {
  AthleteBaseline,
  PrescriptionOutput,
  PrescribedExercise,
  ReadinessZone,
  NeuromuscularTrainingLevel,
} from '../types';
import { fmt, getAppCopy, getLanguage, getWorkoutCoreCopy, SupportedLanguage } from './i18n';

/**
 * MOTORE DI PRESCRIZIONE E AUTOREGOLAZIONE NEUROMUSCOLARE
 * Specializzato nello sviluppo dell'elevazione verticale tramite monitoraggio della prontezza con il salto.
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

  /**
   * Determina l'altezza del box nel Drop Jump in base al livello dell'atleta
   */
  private static getBoxHeight(level: NeuromuscularTrainingLevel, isYellowZone: boolean = false): number {
    let baseHeight = 40;
    switch (level) {
      case 'Iniciante':
      case 'Principiante':
      case 'beginner':
        baseHeight = 25; // fascia 20-30cm
        break;
      case 'Intermediário':
      case 'Intermedio':
      case 'intermediate':
        baseHeight = 40; // fascia 35-45cm
        break;
      case 'Avançado':
      case 'Avanzato':
      case 'advanced':
        baseHeight = 55; // fascia 50-60cm
        break;
      default:
        baseHeight = 40;
    }

    if (isYellowZone) {
      return Math.max(20, baseHeight - 15);
    }
    return baseHeight;
  }

  /**
   * Arrotonda i carichi in kg con scatti di 0.5kg
   */
  private static calculateLoad(oneRepMaxKg: number, percentage: number): number {
    const raw = oneRepMaxKg * (percentage / 100);
    return Math.round(raw * 2) / 2;
  }

  /**
   * Genera la prescrizione giornaliera 100% autoregolata dal test CMJ del giorno
   */
  public static generateDailyPrescription(
    baseline: AthleteBaseline,
    dailyCMJHeightCm: number,
    lang: SupportedLanguage = getLanguage()
  ): PrescriptionOutput {
    const p = getWorkoutCoreCopy(lang).prescription;

    const rawScore = (dailyCMJHeightCm / baseline.baseline_cmj_height) * 100;
    const scorePercentage = Math.round(rawScore * 10) / 10;

    let zone: ReadinessZone = 'GREEN';
    let statusMessage = '';

    if (scorePercentage >= 95) {
      zone = 'GREEN';
      statusMessage = p.greenStatus;
    } else if (scorePercentage >= 85) {
      zone = 'YELLOW';
      statusMessage = p.yellowStatus;
    } else {
      zone = 'RED';
      statusMessage = p.redStatus;
    }

    const warmupLoad30 = this.calculateLoad(baseline.user_squat_1rm, 30);
    const warmupLoad40 = this.calculateLoad(baseline.user_squat_1rm, 40);

    const warmup = {
      mobility_protocol: p.warmupMobility,
      submaximal_jumps: p.warmupSubmax,
      barbell_activation: fmt(p.warmupBarbell, { w30: warmupLoad30, w40: warmupLoad40 }),
      rest_before_test_seconds: 150,
    };

    const workoutPrescription: PrescribedExercise[] = [];
    let velocityCutoffPercent = 10;

    if (zone === 'GREEN') {
      velocityCutoffPercent = 10;
      const loadCMJ = this.calculateLoad(baseline.user_squat_1rm, 35);
      const loadSJ = this.calculateLoad(baseline.user_squat_1rm, 35);
      const boxHeight = this.getBoxHeight(baseline.training_level, false);

      workoutPrescription.push(
        {
          exercise_name: p.loadedCmjName,
          sets: 4,
          reps: 3,
          load_kg: loadCMJ,
          load_percentage_1rm: 35,
          rest_seconds: 180,
          execution_notes: p.loadedCmjGreenNote,
        },
        {
          exercise_name: p.loadedSjName,
          sets: 3,
          reps: 3,
          load_kg: loadSJ,
          load_percentage_1rm: 35,
          rest_seconds: 180,
          execution_notes: p.loadedSjGreenNote,
        },
        {
          exercise_name: p.dropJumpName,
          box_height_cm: boxHeight,
          sets: 4,
          reps: 4,
          rest_seconds: 120,
          execution_notes: p.dropJumpGreenNote,
        }
      );
    } else if (zone === 'YELLOW') {
      velocityCutoffPercent = 8;
      const loadModerate = this.calculateLoad(baseline.user_squat_1rm, 30);
      const boxHeight = this.getBoxHeight(baseline.training_level, true);

      if (baseline.eur_ratio < 1.10) {
        workoutPrescription.push(
          {
            exercise_name: p.loadedCmjYellowName,
            sets: 3,
            reps: 3,
            load_kg: loadModerate,
            load_percentage_1rm: 30,
            rest_seconds: 180,
            execution_notes: p.loadedCmjYellowElasticNote,
          },
          {
            exercise_name: p.dropJumpYellowElasticName,
            box_height_cm: boxHeight,
            sets: 3,
            reps: 3,
            rest_seconds: 120,
            execution_notes: p.dropJumpYellowElasticNote,
          },
          {
            exercise_name: p.loadedSjYellowName,
            sets: 2,
            reps: 2,
            load_kg: loadModerate,
            load_percentage_1rm: 30,
            rest_seconds: 150,
            execution_notes: p.loadedSjYellowElasticNote,
          }
        );
      } else {
        workoutPrescription.push(
          {
            exercise_name: p.loadedSjYellowName,
            sets: 3,
            reps: 3,
            load_kg: loadModerate,
            load_percentage_1rm: 30,
            rest_seconds: 180,
            execution_notes: p.loadedSjYellowStrengthNote,
          },
          {
            exercise_name: p.loadedCmjYellowName,
            sets: 3,
            reps: 3,
            load_kg: loadModerate,
            load_percentage_1rm: 30,
            rest_seconds: 180,
            execution_notes: p.loadedCmjYellowStrengthNote,
          },
          {
            exercise_name: p.dropJumpYellowStrengthName,
            box_height_cm: boxHeight,
            sets: 2,
            reps: 3,
            rest_seconds: 120,
            execution_notes: p.dropJumpYellowStrengthNote,
          }
        );
      }
    } else {
      velocityCutoffPercent = 0;
      workoutPrescription.push(
        {
          exercise_name: p.spanishSquatName,
          sets: 4,
          reps: p.spanishSquatReps,
          rest_seconds: 90,
          execution_notes: p.spanishSquatNote,
        },
        {
          exercise_name: p.calfIsoName,
          sets: 4,
          reps: p.calfIsoReps,
          rest_seconds: 75,
          execution_notes: p.calfIsoNote,
        },
        {
          exercise_name: p.mobilityReleaseName,
          sets: 3,
          reps: p.mobilityReleaseReps,
          rest_seconds: 60,
          execution_notes: p.mobilityReleaseNote,
        }
      );
    }

    return {
      readiness: {
        score_percentage: scorePercentage,
        zone,
        status_message: statusMessage,
      },
      warmup,
      workout_prescription: workoutPrescription,
      velocity_loss_cutoff_percent: velocityCutoffPercent,
    };
  }
}
