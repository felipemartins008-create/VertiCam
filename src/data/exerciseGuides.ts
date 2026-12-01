import { SupportedLanguage } from '../locales/appTranslations';
import {
  EXERCISE_CATALOG_TRANSLATIONS,
  ExerciseSlug,
} from '../locales/exerciseCatalogTranslations';

export interface ExerciseGuideContent {
  slug: string;
  defaultVideoUrl: string;
  focusTag: string;
  steps: [string, string, string];
  avoid: string;
}

const DEFAULT_VIDEO_URLS: Record<ExerciseSlug, string> = {
  ankle_mobility: '/exercises/ankle_mobility.mp4',
  hip_mobility: '/exercises/hip_mobility.mp4',
  ankle_hip_mobility_flow: '/exercises/ankle_mobility.mp4',
  submax_cmj_priming: '/exercises/submax_cmj_priming.mp4',
  barbell_jump_squat: '/exercises/barbell_jump_squat.mp4',
  dumbbell_jump_squat: '/exercises/dumbbell_jump_squat.mp4',
  homemade_jump_squat: '/exercises/homemade_jump_squat.mp4',
  barbell_squat_jump_pause: '/exercises/barbell_squat_jump_pause.mp4',
  dumbbell_squat_jump_pause: '/exercises/dumbbell_squat_jump_pause.mp4',
  homemade_squat_jump_pause: '/exercises/homemade_squat_jump_pause.mp4',
  foundation_cmj_free: '/exercises/submax_cmj_priming.mp4',
  pogo_jumps: '/exercises/pogo_jumps.mp4',
  drop_jump_low_step: '/exercises/drop_jump_low_step.mp4',
  continuous_rebound_cmj: '/exercises/continuous_rebound_cmj.mp4',
  max_free_cmj_pape: '/exercises/max_free_cmj_pape.mp4',
  approach_vertical_jump: '/exercises/max_free_cmj_pape.mp4',
  squat_jump_pause_2s: '/exercises/squat_jump_pause_2s.mp4',
  split_squat_jump: '/exercises/split_squat_jump.mp4',
  wall_sit_iso_60: '/exercises/wall_sit_iso_60.mp4',
};

export function getExerciseGuide(
  slug: string,
  language: SupportedLanguage
): ExerciseGuideContent {
  const dict = EXERCISE_CATALOG_TRANSLATIONS[language] || EXERCISE_CATALOG_TRANSLATIONS.en;
  const safeSlug: ExerciseSlug =
    slug in dict ? (slug as ExerciseSlug) : 'foundation_cmj_free';
  const entry = dict[safeSlug];

  return {
    slug,
    defaultVideoUrl: DEFAULT_VIDEO_URLS[safeSlug] || DEFAULT_VIDEO_URLS.foundation_cmj_free,
    focusTag: entry.focusTag,
    steps: entry.steps,
    avoid: entry.avoid,
  };
}
