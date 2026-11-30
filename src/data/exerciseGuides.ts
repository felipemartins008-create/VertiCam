import { SupportedLanguage } from '../locales/appTranslations';

export interface ExerciseGuideContent {
  slug: string;
  defaultVideoUrl: string;
  focusTag: string;
  steps: [string, string, string];
  avoid: string;
}

interface BilingualGuide {
  defaultVideoUrl: string;
  pt: {
    focusTag: string;
    steps: [string, string, string];
    avoid: string;
  };
  en: {
    focusTag: string;
    steps: [string, string, string];
    avoid: string;
  };
}

const EXERCISE_GUIDES: Record<string, BilingualGuide> = {
  ankle_mobility: {
    defaultVideoUrl: '/exercises/ankle_mobility.mp4',
    pt: {
      focusTag: 'TORNOZELO',
      steps: [
        'Pé inteiro firme no chão',
        'Avance o joelho além da ponta do pé',
        '10 reps fluidas por lado',
      ],
      avoid: 'Descolar o calcanhar do chão',
    },
    en: {
      focusTag: 'ANKLE',
      steps: [
        'Keep front foot flat on floor',
        'Drive knee past your toes',
        '10 smooth reps per side',
      ],
      avoid: 'Lifting your heel off the floor',
    },
  },

  hip_mobility: {
    defaultVideoUrl: '/exercises/hip_mobility.mp4',
    pt: {
      focusTag: 'QUADRIL 90/90',
      steps: [
        'Joelhos dobrados a 90° no chão',
        'Tronco alto, gire os dois joelhos juntos',
        '10 trocas fluidas lado a lado',
      ],
      avoid: 'Arredondar a lombar ou jogar o tronco atrás',
    },
    en: {
      focusTag: 'HIP 90/90',
      steps: [
        'Sit tall with both knees at 90°',
        'Rotate both knees across smoothly',
        '10 controlled side-to-side switches',
      ],
      avoid: 'Rounding your lower back',
    },
  },

  ankle_hip_mobility_flow: {
    defaultVideoUrl: '/exercises/ankle_mobility.mp4',
    pt: {
      focusTag: 'MOBILIDADE',
      steps: [
        'Avanço de joelho sem tirar o calcanhar',
        'Trocas 90/90 de quadril com tronco alto',
        'Ritmo contínuo, zero impacto',
      ],
      avoid: 'Apressar sem atingir amplitude total',
    },
    en: {
      focusTag: 'MOBILITY',
      steps: [
        'Knee-over-toe drive, heel glued down',
        'Upright 90/90 hip rotations',
        'Smooth, zero-impact tempo',
      ],
      avoid: 'Rushing through end range',
    },
  },

  submax_cmj_priming: {
    defaultVideoUrl: '/exercises/submax_cmj_priming.mp4',
    pt: {
      focusTag: 'ATIVAÇÃO SNC',
      steps: [
        'Mãos firmes na cintura',
        'Desça rápido (~90°) e salte a ~75%',
        'Aterrisse macio · pause 2s por rep',
      ],
      avoid: 'Saltar no máximo a frio',
    },
    en: {
      focusTag: 'CNS PRIMING',
      steps: [
        'Hands locked on hips',
        'Brisk dip (~90°), jump at ~75%',
        'Soft landing · 2s reset',
      ],
      avoid: 'Going 100% all-out cold',
    },
  },

  barbell_jump_squat: {
    defaultVideoUrl: '/exercises/barbell_jump_squat.mp4',
    pt: {
      focusTag: 'OPL • ~20 CM',
      steps: [
        'Barra travada firme no trapézio',
        'Desça rápido a ~90° e exploda (~20 cm)',
        'Amorteça macio · pause 2–3s por rep',
      ],
      avoid: 'Barra solta batendo nos ombros',
    },
    en: {
      focusTag: 'OPL • ~20 CM',
      steps: [
        'Pull bar tight into upper traps',
        'Fast dip (~90°), explode to ~20 cm',
        'Soft catch · 2–3s reset per rep',
      ],
      avoid: 'Letting the bar bounce off shoulders',
    },
  },

  dumbbell_jump_squat: {
    defaultVideoUrl: '/exercises/dumbbell_jump_squat.mp4',
    pt: {
      focusTag: 'OPL • ~20 CM',
      steps: [
        'Braços estendidos firmes ao lado',
        'Tronco alto, desça a ~90° e exploda',
        'Amorteça macio · pause 2s por rep',
      ],
      avoid: 'Balançar halteres ou encolher joelhos',
    },
    en: {
      focusTag: 'OPL • ~20 CM',
      steps: [
        'Arms locked straight at sides',
        'Tall chest, dip ~90° and explode',
        'Soft landing · 2s reset per rep',
      ],
      avoid: 'Swinging dumbbells or tucking knees',
    },
  },

  homemade_jump_squat: {
    defaultVideoUrl: '/exercises/homemade_jump_squat.mp4',
    pt: {
      focusTag: 'OPL • CONTRAMOVIMENTO',
      steps: [
        'Mochila bem justa nas costas · mãos na cintura',
        'Desça rápido a ~90° e exploda (~20 cm)',
        'Amorteça macio · pause 2–3s no chão por rep',
      ],
      avoid: 'Mochila frouxa balançando nas costas',
    },
    en: {
      focusTag: 'OPL • COUNTERMOVEMENT',
      steps: [
        'Cinch backpack tight · hands on hips',
        'Fast dip (~90°), explode to ~20 cm',
        'Soft landing · 2–3s floor reset per rep',
      ],
      avoid: 'Loose backpack bouncing on back',
    },
  },

  // Variantes OPL Sem Contramovimento (Squat Jump · Pausa estática 2s a 90°)
  // Prontas para receber os vídeos editados no Google Flow assim que forem adicionados em public/exercises/
  barbell_squat_jump_pause: {
    defaultVideoUrl: '/exercises/barbell_jump_squat.mp4',
    pt: {
      focusTag: 'OPL • PAUSA 2S (90°)',
      steps: [
        'Barra travada firme no trapézio · desça a ~90°',
        'Segure 2 segundos imóvel embaixo, sem embalo',
        'Exploda direto para cima (~20 cm) · pouso macio',
      ],
      avoid: 'Fazer um "soco" para baixo antes de saltar',
    },
    en: {
      focusTag: 'OPL • 2S PAUSE (90°)',
      steps: [
        'Lock bar tight on traps · descend to ~90°',
        'Hold completely still for 2s at the bottom',
        'Explode straight up (~20 cm) · soft landing',
      ],
      avoid: 'Dipping downward before takeoff',
    },
  },

  dumbbell_squat_jump_pause: {
    defaultVideoUrl: '/exercises/dumbbell_jump_squat.mp4',
    pt: {
      focusTag: 'OPL • PAUSA 2S (90°)',
      steps: [
        'Braços estendidos firmes ao lado · desça a ~90°',
        'Segure 2 segundos imóvel embaixo, sem embalo',
        'Exploda direto para cima (~20 cm) · pouso macio',
      ],
      avoid: 'Balançar halteres ou fazer contramovimento',
    },
    en: {
      focusTag: 'OPL • 2S PAUSE (90°)',
      steps: [
        'Arms locked straight at sides · descend to ~90°',
        'Hold completely still for 2s at the bottom',
        'Explode straight up (~20 cm) · soft landing',
      ],
      avoid: 'Swinging dumbbells or dipping before takeoff',
    },
  },

  homemade_squat_jump_pause: {
    defaultVideoUrl: '/exercises/homemade_jump_squat.mp4',
    pt: {
      focusTag: 'OPL • PAUSA 2S (90°)',
      steps: [
        'Mochila bem justa nas costas · desça a ~90°',
        'Segure 2 segundos imóvel embaixo, sem embalo',
        'Exploda direto para cima (~20 cm) · pouso macio',
      ],
      avoid: 'Dar embalo para baixo ou mochila frouxa',
    },
    en: {
      focusTag: 'OPL • 2S PAUSE (90°)',
      steps: [
        'Cinch backpack tight · descend to ~90°',
        'Hold completely still for 2s at the bottom',
        'Explode straight up (~20 cm) · soft landing',
      ],
      avoid: 'Dipping downward or letting backpack bounce',
    },
  },

  foundation_cmj_free: {
    defaultVideoUrl: '/exercises/submax_cmj_priming.mp4',
    pt: {
      focusTag: 'FUNDAÇÃO • 0 KG',
      steps: [
        'Mãos na cintura, pés na largura dos ombros',
        'Contra-movimento rápido e salto máximo',
        'Extensão total no ar, pouso macio',
      ],
      avoid: 'Pausar no fundo ou dobrar joelhos no ar',
    },
    en: {
      focusTag: 'FOUNDATION • 0 KG',
      steps: [
        'Hands on hips, shoulder-width stance',
        'Fast countermovement, max takeoff',
        'Full triple extension, soft catch',
      ],
      avoid: 'Pausing at bottom or tucking knees',
    },
  },

  pogo_jumps: {
    defaultVideoUrl: '/exercises/pogo_jumps.mp4',
    pt: {
      focusTag: 'RIGIDEZ ELÁSTICA',
      steps: [
        'Pernas quase estendidas, ponta dos pés',
        'Rebote vertical instantâneo (chão quente)',
        'Puxe a ponta dos pés no ar',
      ],
      avoid: 'Dobrar muito os joelhos ou bater calcanhar',
    },
    en: {
      focusTag: 'ELASTIC STIFFNESS',
      steps: [
        'Stiff legs on balls of feet',
        'Instant vertical rebound ("hot floor")',
        'Pull toes up mid-air',
      ],
      avoid: 'Deep knee bend or heel slap',
    },
  },

  drop_jump_low_step: {
    defaultVideoUrl: '/exercises/drop_jump_low_step.mp4',
    pt: {
      focusTag: 'REATIVIDADE',
      steps: [
        'Dê 1 passo saindo do degrau (20–35 cm)',
        'Toque o chão e exploda sem perder tempo',
        'Pause 10–15s entre repetições',
      ],
      avoid: 'Pular para cima ao sair do degrau',
    },
    en: {
      focusTag: 'REACTIVITY',
      steps: [
        'Step off a 20–35 cm box (don’t jump)',
        'Rebound upward instantaneously',
        'Rest 10–15s between reps',
      ],
      avoid: 'Jumping upward off the step',
    },
  },

  continuous_rebound_cmj: {
    defaultVideoUrl: '/exercises/continuous_rebound_cmj.mp4',
    pt: {
      focusTag: 'REBOTE CONTÍNUO',
      steps: [
        '1º salto vertical com intenção máxima',
        'Converta o pouso direto no próximo salto',
        'Mantenha a altura máxima até o fim',
      ],
      avoid: 'Parar no chão ou fechar joelhos',
    },
    en: {
      focusTag: 'CONTINUOUS REBOUND',
      steps: [
        'First vertical jump at max intent',
        'Turn each landing straight into takeoff',
        'Sustain peak height every rep',
      ],
      avoid: 'Pausing on the ground or knee valgus',
    },
  },

  max_free_cmj_pape: {
    defaultVideoUrl: '/exercises/max_free_cmj_pape.mp4',
    pt: {
      focusTag: 'CONTRASTE PAPE',
      steps: [
        'Sem peso extra — máximo recrutamento',
        'Use braços fortes + explosão total',
        'Pause 5–8s para manter 100% por rep',
      ],
      avoid: 'Fazer repetições apressadas sem pausa',
    },
    en: {
      focusTag: 'PAPE CONTRAST',
      steps: [
        'Bodyweight only — peak neural drive',
        'Forceful arm swing + maximal takeoff',
        'Reset 5–8s to stay at 100%',
      ],
      avoid: 'Rushing reps without resetting',
    },
  },

  approach_vertical_jump: {
    defaultVideoUrl: '/exercises/max_free_cmj_pape.mp4',
    pt: {
      focusTag: 'ABORDAGEM',
      steps: [
        '2 passos rápidos + bloqueio firme no chão',
        'Arremesse os braços para o teto',
        'Pouso controlado nos dois pés',
      ],
      avoid: 'Saltar para frente em vez de para cima',
    },
    en: {
      focusTag: 'APPROACH JUMP',
      steps: [
        '2 quick steps into a crisp plant',
        'Drive both arms skyward at takeoff',
        'Controlled two-foot landing',
      ],
      avoid: 'Drifting forward instead of upward',
    },
  },

  squat_jump_pause_2s: {
    defaultVideoUrl: '/exercises/squat_jump_pause_2s.mp4',
    pt: {
      focusTag: 'FORÇA CONCÊNTRICA',
      steps: [
        'Desça controlado até ~90°',
        'Congele imóvel por 2 segundos (1... 2...)',
        'Exploda direto para cima sem embalo',
      ],
      avoid: 'Fazer mini-afundamento antes de subir',
    },
    en: {
      focusTag: 'CONCENTRIC FORCE',
      steps: [
        'Lower smoothly to ~90°',
        'Freeze motionless for 2 full seconds',
        'Explode straight up with zero dip',
      ],
      avoid: 'Dipping down before takeoff',
    },
  },

  split_squat_jump: {
    defaultVideoUrl: '/exercises/split_squat_jump.mp4',
    pt: {
      focusTag: 'FORÇA UNILATERAL',
      steps: [
        'Base de afundo com tronco ereto',
        'Exploda verticalmente trocando as pernas',
        'Joelho frontal alinhado ao pé no pouso',
      ],
      avoid: 'Inclinar o peito ou fechar o joelho',
    },
    en: {
      focusTag: 'UNILATERAL POWER',
      steps: [
        'Split lunge stance, torso tall',
        'Explode upward switching legs mid-air',
        'Land with knee tracking over toes',
      ],
      avoid: 'Collapsing torso or front knee inward',
    },
  },

  wall_sit_iso_60: {
    defaultVideoUrl: '/exercises/wall_sit_iso_60.mp4',
    pt: {
      focusTag: 'ISOMETRIA 60°',
      steps: [
        'Costas e cabeça totalmente na parede',
        'Joelhos em ~60° (mais alto que 90°)',
        'Empurre o chão firme por 45s',
      ],
      avoid: 'Descer além de 90° ou apoiar mãos na coxa',
    },
    en: {
      focusTag: '60° ISOMETRIC',
      steps: [
        'Back and head flat against wall',
        'Knees at ~60° (higher than 90°)',
        'Hold steady pressure for 45s',
      ],
      avoid: 'Dropping past 90° or resting hands on thighs',
    },
  },
};

export function getExerciseGuide(
  slug: string,
  language: SupportedLanguage
): ExerciseGuideContent {
  const entry = EXERCISE_GUIDES[slug] || EXERCISE_GUIDES.foundation_cmj_free;
  const localized = language === 'pt' ? entry.pt : entry.en;
  return {
    slug,
    defaultVideoUrl: entry.defaultVideoUrl,
    focusTag: localized.focusTag,
    steps: localized.steps,
    avoid: localized.avoid,
  };
}
