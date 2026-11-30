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
      focusTag: 'TORNOZELO • MOBILIDADE',
      steps: [
        'Em base de afundo ajoelhado, alinhe o pé da frente inteiro firme no chão.',
        'Avance o joelho à frente da ponta do pé empurrando suavemente até o limite confortável.',
        'Faça 10 repetições controladas por lado sem deixar o calcanhar descolar do solo.',
      ],
      avoid: 'Tirar o calcanhar do chão ou deixar o joelho cair para dentro durante o avanço.',
    },
    en: {
      focusTag: 'ANKLE MOBILITY',
      steps: [
        'Start in a half-kneeling lunge with your front foot planted flat on the floor.',
        'Drive the front knee smoothly forward past your toes to end-range dorsiflexion.',
        'Complete 10 controlled reps per side keeping the heel glued down.',
      ],
      avoid: 'Lifting your heel off the floor or letting your knee cave inward.',
    },
  },

  hip_mobility: {
    defaultVideoUrl: '/exercises/hip_mobility.mp4',
    pt: {
      focusTag: 'QUADRIL • FLUXO 90/90',
      steps: [
        'Sente no chão com as duas pernas dobradas a 90° (uma em rotação externa, outra interna).',
        'Mantendo o tronco alto e firme, gire os dois joelhos juntos para o lado oposto.',
        'Alterne de forma fluida por 10 trocas totais abrindo bem o quadril a cada lado.',
      ],
      avoid: 'Arredondar demais a lombar ou jogar o tronco para trás para compensar a rotação.',
    },
    en: {
      focusTag: 'HIP MOBILITY (90/90)',
      steps: [
        'Sit tall with both knees bent at 90° (front leg externally rotated, trail leg internally rotated).',
        'Keeping your torso upright, smoothly rotate both knees across to the opposite side.',
        'Flow through 10 controlled transitions opening the hips fully on each side.',
      ],
      avoid: 'Slouching your lower back or leaning far backward to force the switch.',
    },
  },

  ankle_hip_mobility_flow: {
    defaultVideoUrl: '/exercises/ankle_mobility.mp4',
    pt: {
      focusTag: 'MOBILIDADE ARTICULAR',
      steps: [
        'Em base ajoelhada, avance o joelho à frente da ponta do pé mantendo o calcanhar colado no chão (10×/lado).',
        'Em seguida, faça o fluxo 90/90 de quadril alternando a rotação dos joelhos com tronco ereto.',
        'Execute em ritmo fluido, sem dor e sem impacto para lubrificar tornozelos e quadris.',
      ],
      avoid: 'Tirar o calcanhar do chão ou apressar o movimento sem chegar ao final da amplitude.',
    },
    en: {
      focusTag: 'JOINT MOBILITY',
      steps: [
        'In a half-kneeling stance, drive the knee forward over your toes keeping the heel flat (10×/side).',
        'Follow with seated 90/90 hip switches keeping your chest tall and controlled.',
        'Move smoothly at a steady, pain-free, zero-impact tempo.',
      ],
      avoid: 'Lifting your heel off the ground or rushing before reaching end-range mobility.',
    },
  },

  submax_cmj_priming: {
    defaultVideoUrl: '/exercises/submax_cmj_priming.mp4',
    pt: {
      focusTag: 'ATIVAÇÃO NEURAL (SNC)',
      steps: [
        'Fique em pé com pés na largura dos ombros e mãos firmes na cintura.',
        'Agache rápido até ~90° e salte de forma elástica usando ~75% da sua força máxima.',
        'Amorteça suavemente na ponta dos pés e aguarde 2 segundos antes do próximo salto.',
      ],
      avoid: 'Saltar no esforço máximo já na ativação ou aterrissar com os joelhos travados.',
    },
    en: {
      focusTag: 'CNS PRIMING',
      steps: [
        'Stand shoulder-width apart with hands locked on your hips.',
        'Dip briskly toward ~90° and jump elastically at roughly ~75% of maximal effort.',
        'Land softly through the balls of your feet and reset 2 seconds before the next jump.',
      ],
      avoid: 'Going 100% all-out during warm-up or landing stiff-legged.',
    },
  },

  barbell_jump_squat: {
    defaultVideoUrl: '/exercises/barbell_jump_squat.mp4',
    pt: {
      focusTag: 'POTÊNCIA OPL • ALVO ~20 CM',
      steps: [
        'Encaixe a barra firme no trapézio (puxando-a contra as costas) para ela não saltar nos ombros.',
        'Faça um contra-movimento rápido até ~90° e exploda verticalmente mirando ~20 cm de voo.',
        'Aterrissagem macia absorvendo o impacto no agachamento; pausa de 2–3s entre repetições.',
      ],
      avoid: 'Deixar a barra solta batendo no pescoço ou continuar saltando após perder velocidade.',
    },
    en: {
      focusTag: 'OPL POWER • ~20 CM TARGET',
      steps: [
        'Pull the barbell tightly into your upper traps so it stays locked to your torso.',
        'Dip quickly toward ~90° and explode straight up targeting ~20 cm jump height.',
        'Absorb the landing smoothly into a partial squat and pause 2–3s between reps.',
      ],
      avoid: 'Letting the bar bounce off your shoulders or grinding reps once speed drops.',
    },
  },

  dumbbell_jump_squat: {
    defaultVideoUrl: '/exercises/dumbbell_jump_squat.mp4',
    pt: {
      focusTag: 'POTÊNCIA OPL • ALVO ~20 CM',
      steps: [
        'Segure um haltere em cada mão com os braços estendidos e firmes ao lado das coxas.',
        'Agache rápido até ~90° mantendo o tronco ereto e exploda para cima mirando ~20 cm.',
        'Aterrisse suavemente dobrando joelhos e quadris; estabilize 2s antes do próximo salto.',
      ],
      avoid: 'Balançar os halteres para frente ou encolher os joelhos no ar para "roubar" altura.',
    },
    en: {
      focusTag: 'OPL POWER • ~20 CM TARGET',
      steps: [
        'Hold one dumbbell per hand with arms locked straight beside your thighs.',
        'Dip briskly to ~90° with an upright chest and explode upward targeting ~20 cm.',
        'Land softly flexing hips and knees, then stabilize 2s before the next rep.',
      ],
      avoid: 'Swinging the dumbbells forward or tucking your knees mid-air to fake height.',
    },
  },

  homemade_jump_squat: {
    defaultVideoUrl: '/exercises/homemade_jump_squat.mp4',
    pt: {
      focusTag: 'POTÊNCIA OPL • CARGA CASEIRA',
      steps: [
        'Apoie as garrafas firmes nos ombros ou ajuste a mochila bem justa nas costas (sem folga).',
        'Agache rápido até ~90° mantendo a carga estável e exploda verticalmente mirando ~20 cm.',
        'Amorteça o impacto na descida e reorganize a postura por 2s antes de saltar novamente.',
      ],
      avoid: 'Deixar a carga balançando nos ombros ou inclinar demais o tronco para frente.',
    },
    en: {
      focusTag: 'OPL POWER • HOME LOAD',
      steps: [
        'Hold weighted bottles firmly on shoulders or cinch a snug backpack tightly on your upper back.',
        'Dip briskly to ~90° keeping the load stable and explode vertically targeting ~20 cm.',
        'Absorb the landing smoothly and reset posture for 2s before each jump.',
      ],
      avoid: 'Using a loose bouncing load or collapsing your torso forward.',
    },
  },

  foundation_cmj_free: {
    defaultVideoUrl: '/exercises/submax_cmj_priming.mp4',
    pt: {
      focusTag: 'BASE EXPLOSIVA (0 KG)',
      steps: [
        'Fique ereto com pés na largura dos ombros e mãos firmes na cintura para isolar as pernas.',
        'Desça rápido num contra-movimento contínuo e empurre o chão com intenção máxima.',
        'Estenda totalmente tornozelos, joelhos e quadril no ar e aterrisse com controle suave.',
      ],
      avoid: 'Fazer pausa no fundo do agachamento ou dobrar os joelhos no ar antes de pousar.',
    },
    en: {
      focusTag: 'FOUNDATION POWER (0 KG)',
      steps: [
        'Stand tall shoulder-width apart with hands on hips to isolate lower-body drive.',
        'Perform a brisk continuous countermovement and push the floor away maximally.',
        'Fully extend ankles, knees, and hips in flight, landing softly under control.',
      ],
      avoid: 'Pausing at the bottom of the dip or tucking knees mid-air before touchdown.',
    },
  },

  pogo_jumps: {
    defaultVideoUrl: '/exercises/pogo_jumps.mp4',
    pt: {
      focusTag: 'RIGIDEZ ELÁSTICA (EUR)',
      steps: [
        'Mantenha pernas quase estendidas (microflexão de joelhos) e ponta dos pés ativa.',
        'Salte verticalmente usando a mola do tornozelo, buscando o menor tempo possível no chão.',
        'Puxe a ponta dos pés para cima no ar (dorsiflexão) para preparar o contato seguinte.',
      ],
      avoid: 'Dobrar muito os joelhos ou encostar o calcanhar no chão entre os saltos.',
    },
    en: {
      focusTag: 'ELASTIC STIFFNESS (EUR)',
      steps: [
        'Keep legs nearly straight with a slight soft knee bend and stay on the balls of your feet.',
        'Bounce vertically off stiff ankles aiming for minimal ground contact time ("hot floor").',
        'Pull toes up (dorsiflex) mid-air to pre-tension the calves for the next rebound.',
      ],
      avoid: 'Bending the knees deeply or letting heels slap the floor between hops.',
    },
  },

  drop_jump_low_step: {
    defaultVideoUrl: '/exercises/drop_jump_low_step.mp4',
    pt: {
      focusTag: 'REATIVIDADE ELÁSTICA (EUR)',
      steps: [
        'Em cima de um degrau firme (20–35 cm), dê um passo à frente deixando o corpo cair — sem pular da caixa.',
        'Assim que tocar o chão com os dois pés, reaja instantaneamente para cima o mais alto possível.',
        'Descanse 10–15s entre repetições para manter o contato ultra rápido.',
      ],
      avoid: 'Saltar para cima ao sair do degrau ou afundar demais os joelhos na recepção.',
    },
    en: {
      focusTag: 'ELASTIC REACTIVITY (EUR)',
      steps: [
        'Stand on a sturdy 20–35 cm step and simply step off forward—do not jump upward off the box.',
        'Upon two-foot touchdown, rebound upward instantaneously for maximal height.',
        'Take 10–15s between reps to keep ground contact razor-fast.',
      ],
      avoid: 'Jumping off the box or collapsing deep into a squat on impact.',
    },
  },

  continuous_rebound_cmj: {
    defaultVideoUrl: '/exercises/continuous_rebound_cmj.mp4',
    pt: {
      focusTag: 'CICLO ELÁSTICO CONTÍNUO',
      steps: [
        'Execute o 1º salto vertical máximo mantendo o tronco firme e alinhado.',
        'Ao tocar o chão, transforme imediatamente a aterrissagem no embalo do próximo salto.',
        'Mantenha a mesma altura explosiva do 1º ao último salto da série sem parar.',
      ],
      avoid: 'Parar entre um salto e outro ou deixar os joelhos fecharem para dentro (valgo).',
    },
    en: {
      focusTag: 'CONTINUOUS ELASTIC REBOUND',
      steps: [
        'Perform your first maximal vertical jump with crisp alignment.',
        'The moment your feet touch down, immediately rebound into the next maximal jump.',
        'Keep your torso tall and sustain peak height from rep 1 to the final rep.',
      ],
      avoid: 'Pausing between jumps or letting your knees cave inward on rebound.',
    },
  },

  max_free_cmj_pape: {
    defaultVideoUrl: '/exercises/max_free_cmj_pape.mp4',
    pt: {
      focusTag: 'CONTRASTE NEURAL (PAPE)',
      steps: [
        'Aproveite o sistema nervoso altamente ativado após o bloco OPL (sem peso extra).',
        'Use o balanço coordenado dos braços + contra-movimento rápido com intenção máxima.',
        'Descanse 5–8 segundos entre cada repetição para garantir 100% de explosão em todas.',
      ],
      avoid: 'Executar saltos seguidos sem pausa ou relaxar o foco achando que é "só peso corporal".',
    },
    en: {
      focusTag: 'NEURAL CONTRAST (PAPE)',
      steps: [
        'Capitalize on the heightened neural drive right after your loaded OPL block (bodyweight only).',
        'Use a forceful arm swing + brisk countermovement with 100% maximal jump intent.',
        'Reset 5–8 seconds between reps so every jump stays truly maximal.',
      ],
      avoid: 'Rushing reps without resetting or treating bodyweight jumps casually.',
    },
  },

  approach_vertical_jump: {
    defaultVideoUrl: '/exercises/max_free_cmj_pape.mp4',
    pt: {
      focusTag: 'TRANSFERÊNCIA DE QUADRA',
      steps: [
        'Dê 2 passos curtos e acelerados convertendo a velocidade horizontal em bloqueio firme no último apoio.',
        'Lance os dois braços vigorosamente para trás no penúltimo passo e arremesse-os para o teto na decolagem.',
        'Aterrisse com os dois pés absorvendo o impacto nos quadris e joelhos.',
      ],
      avoid: 'Correr demais sem frear no último passo (saltar para frente em vez de para cima).',
    },
    en: {
      focusTag: 'COURT TRANSFER',
      steps: [
        'Take 2 brisk accelerating steps and plant firmly on the penultimate-to-block step.',
        'Swing both arms back hard on approach and drive them forcefully skyward at takeoff.',
        'Land softly on two feet absorbing force through hips and knees.',
      ],
      avoid: 'Drifting forward horizontally instead of converting momentum straight up.',
    },
  },

  squat_jump_pause_2s: {
    defaultVideoUrl: '/exercises/squat_jump_pause_2s.mp4',
    pt: {
      focusTag: 'FORÇA CONCÊNTRICA PURA (EUR)',
      steps: [
        'Desça de forma controlada até ~90° de flexão de joelhos com tronco estável.',
        'Fique 100% imóvel por 2 segundos completos (1... 2...) para zerar toda energia elástica.',
        'Exploda direto para cima sem fazer nenhum mini-afundamento antes de subir.',
      ],
      avoid: 'Dar um "tranco" para baixo antes de saltar (isso transforma o SJ em CMJ).',
    },
    en: {
      focusTag: 'PURE CONCENTRIC FORCE (EUR)',
      steps: [
        'Lower smoothly to a ~90° knee-bend position with a stable torso.',
        'Hold completely motionless for 2 full seconds (1... 2...) to eliminate elastic recoil.',
        'Explode straight upward with zero downward dip prior to takeoff.',
      ],
      avoid: 'Doing a tiny downward dip before jumping (turns SJ into a CMJ).',
    },
  },

  split_squat_jump: {
    defaultVideoUrl: '/exercises/split_squat_jump.mp4',
    pt: {
      focusTag: 'FORÇA UNILATERAL (EUR)',
      steps: [
        'Posicione um pé à frente e outro atrás em base de afundo com tronco ereto.',
        'Desça controlando o joelho traseiro próximo ao chão e exploda verticalmente alternando as pernas no ar.',
        'Aterrisse alinhado com o joelho frontal apontando na mesma direção da ponta do pé.',
      ],
      avoid: 'Deixar o joelho da frente cair para dentro ou inclinar o peito sobre a coxa.',
    },
    en: {
      focusTag: 'UNILATERAL POWER (EUR)',
      steps: [
        'Set a split lunge stance with torso tall and weight balanced.',
        'Lower under control and drive explosively straight up switching legs mid-air.',
        'Land softly with the front knee tracking cleanly over the toes.',
      ],
      avoid: 'Letting the front knee collapse inward or pitching the torso forward.',
    },
  },

  wall_sit_iso_60: {
    defaultVideoUrl: '/exercises/wall_sit_iso_60.mp4',
    pt: {
      focusTag: 'ISOMETRIA ANALGÉSICA PATELAR',
      steps: [
        'Apoie totalmente as costas e a cabeça na parede, com os pés afastados na largura dos ombros.',
        'Deslize até os joelhos ficarem em torno de 60° (mais alto que 90° para poupar a patela).',
        'Empurre o chão de forma firme e constante durante os 45 segundos respirando normalmente.',
      ],
      avoid: 'Descer além de 90° ou apoiar as mãos nas coxas aliviando a carga das pernas.',
    },
    en: {
      focusTag: 'PATELLAR ANALGESIC ISOMETRIC',
      steps: [
        'Rest your full back flat against the wall with feet shoulder-width apart.',
        'Slide down to ~60° knee flexion (slightly higher than 90° to load the tendon safely).',
        'Hold firm steady pressure through the feet for 45 seconds while breathing steadily.',
      ],
      avoid: 'Dropping deeper than 90° or resting hands on your thighs.',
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
