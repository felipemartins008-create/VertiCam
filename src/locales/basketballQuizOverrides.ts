import { SupportedLanguage } from './appTranslations';
import { QuizDictionary } from './quizTranslations';

export type SportSlug = 'volleyball' | 'basketball';

interface BasketballQuizPatch {
  step0: { title: string; subtitle: string };
  step3: {
    title: string;
    subtitle: string;
    positions: {
      middle: string;
      opposite: string;
      outside: string;
      setter: string;
      libero: string;
      beach: string;
    };
  };
  step5: {
    femaleAthleteRole: string;
    maleAthleteRole: string;
  };
  step6: {
    title: string;
    subtitle: string;
    options: {
      power_spike: string;
      dominant_block: string;
      competitive_team: string;
      team_standout: string;
    };
  };
  step11: {
    aboveNet: string;
    fullNetHeight: string;
  };
  step12: {
    socialSub: string;
    reviewBodyFemale: string;
    reviewBodyMale: string;
  };
  step13: {
    readyHeadline: string;
  };
}

export const BASKETBALL_QUIZ_PATCHES: Record<SupportedLanguage, BasketballQuizPatch> = {
  pt: {
    step0: {
      title: 'Plano de Salto Vertical para Basquete',
      subtitle: 'Responda ao teste para personalizar seu programa e chegar ao aro de 3,05 m',
    },
    step3: {
      title: 'Qual é a sua posição em quadra?',
      subtitle: 'Cada posição exige um perfil diferente de impulsão, rebote e explosão',
      positions: {
        setter: 'Armador (PG)',
        libero: 'Ala-Armador (SG)',
        outside: 'Ala (SF)',
        opposite: 'Ala-Pivô (PF)',
        middle: 'Pivô (C)',
        beach: 'Basquete 3x3',
      },
    },
    step5: {
      femaleAthleteRole: 'Ala • Basquete Universitário',
      maleAthleteRole: 'Armador • Basquete 5x5 & 3x3',
    },
    step6: {
      title: 'Qual é o seu principal objetivo no basquete?',
      subtitle: 'Vamos calibrar sua curva de potência para esse resultado em quadra',
      options: {
        power_spike: 'Chegar no aro e enterrar (3,05 m)',
        dominant_block: 'Dominar rebotes e dar mais tocos',
        competitive_team: 'Jogar em uma liga mais competitiva',
        team_standout: 'Mais elevação no arremesso e bandeja',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm acima do aro',
      fullNetHeight: 'altura oficial do aro (3,05 m)',
    },
    step12: {
      socialSub: 'jogadores de basquete já aumentaram a impulsão com VertiCam',
      reviewBodyFemale: 'Em 3 semanas já senti muito mais explosão nos rebotes e nas bandejas. O controle de carga pela câmera eliminou a dor no joelho!',
      reviewBodyMale: 'Incrível! Depois de 4 semanas já consegui segurar no aro de 3,05 m com facilidade e minha dor no tendão patelar sumiu.',
    },
    step13: {
      readyHeadline: 'Seu plano de salto para Basquete está pronto!',
    },
  },

  it: {
    step0: {
      title: 'Piano di Elevazione per Basket',
      subtitle: 'Rispondi al test per personalizzare il programma e dominare sopra il ferro (3,05 m)',
    },
    step3: {
      title: 'Qual è il tuo ruolo in campo?',
      subtitle: 'Ogni ruolo richiede un profilo diverso di esplosività, rimbalzo e stacco',
      positions: {
        setter: 'Playmaker (PG)',
        libero: 'Guardia (SG)',
        outside: 'Ala Piccola (SF)',
        opposite: 'Ala Grande (PF)',
        middle: 'Centro (C)',
        beach: 'Basket 3x3',
      },
    },
    step5: {
      femaleAthleteRole: 'Ala • Serie B Basket',
      maleAthleteRole: 'Playmaker • Basket 5v5 & 3x3',
    },
    step6: {
      title: 'Qual è il tuo obiettivo principale nel basket?',
      subtitle: 'Calibriamo la tua curva di potenza su questo risultato in partita',
      options: {
        power_spike: 'Arrivare al ferro e schiacciare (3,05 m)',
        dominant_block: 'Dominare a rimbalzo e stoppare',
        competitive_team: 'Giocare in una categoria superiore',
        team_standout: 'Più elevazione nel tiro in sospensione',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm sopra il ferro',
      fullNetHeight: 'altezza ufficiale del canestro (3,05 m)',
    },
    step12: {
      socialSub: 'giocatori di basket hanno già aumentato l’elevazione con VertiCam',
      reviewBodyFemale: 'Dopo 3 settimane sento una reattività incredibile a rimbalzo e in penetrazione, senza alcun fastidio al ginocchio!',
      reviewBodyMale: 'Fantastico! In 4 settimane ho iniziato a toccare il ferro con facilità e il dolore al tendine rotuleo è sparito.',
    },
    step13: {
      readyHeadline: 'Il tuo piano di salto per Basket è pronto!',
    },
  },

  en: {
    step0: {
      title: 'Basketball Vertical Jump Plan',
      subtitle: 'Take the quick test to build your custom dunk & vertical jump program',
    },
    step3: {
      title: 'What is your main position on court?',
      subtitle: 'Each position demands a distinct vertical takeoff, rebound, and speed profile',
      positions: {
        setter: 'Point Guard (PG)',
        libero: 'Shooting Guard (SG)',
        outside: 'Small Forward (SF)',
        opposite: 'Power Forward (PF)',
        middle: 'Center (C)',
        beach: '3x3 Streetball',
      },
    },
    step5: {
      femaleAthleteRole: 'Forward • College Basketball',
      maleAthleteRole: 'Point Guard • 5v5 & 3x3 Hoops',
    },
    step6: {
      title: 'What is your #1 basketball jump goal?',
      subtitle: 'We calibrate your power-load curve around this exact on-court outcome',
      options: {
        power_spike: 'Touch rim & dunk on 10 ft (3.05 m)',
        dominant_block: 'Dominate rebounds & rim protection',
        competitive_team: 'Make a higher-level varsity/pro team',
        team_standout: 'Higher lift on jump shots & finishes',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm above the rim',
      fullNetHeight: 'regulation 10 ft rim (3.05 m)',
    },
    step12: {
      socialSub: 'basketball players have already boosted their vertical with VertiCam',
      reviewBodyFemale: 'Within 3 weeks my lift on rebounds and finishes felt way snappier — and zero knee soreness after games!',
      reviewBodyMale: 'Game changer. Four weeks in I grabbed rim effortlessly and finally threw down my first clean dunk with zero patellar pain.',
    },
    step13: {
      readyHeadline: 'Your Basketball Vertical Jump Plan is ready!',
    },
  },

  es: {
    step0: {
      title: 'Plan de Salto Vertical para Baloncesto',
      subtitle: 'Responde el test para personalizar tu programa y llegar al aro de 3,05 m',
    },
    step3: {
      title: '¿Cuál es tu posición en la cancha?',
      subtitle: 'Cada posición exige un perfil distinto de explosividad, rebote y despegue',
      positions: {
        setter: 'Base (PG)',
        libero: 'Escolta (SG)',
        outside: 'Alero (SF)',
        opposite: 'Ala-Pívot (PF)',
        middle: 'Pívot (C)',
        beach: 'Baloncesto 3x3',
      },
    },
    step5: {
      femaleAthleteRole: 'Alero • Baloncesto Universitario',
      maleAthleteRole: 'Base • Baloncesto 5x5 y 3x3',
    },
    step6: {
      title: '¿Cuál es tu objetivo principal en baloncesto?',
      subtitle: 'Calibramos tu curva de potencia para ese resultado en partido',
      options: {
        power_spike: 'Tocar el aro y hacer mates (3,05 m)',
        dominant_block: 'Dominar rebotes y tapones',
        competitive_team: 'Competir en una liga superior',
        team_standout: 'Más elevación en tiro en suspensión',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm por encima del aro',
      fullNetHeight: 'altura oficial del aro (3,05 m)',
    },
    step12: {
      socialSub: 'jugadores de baloncesto ya aumentaron su salto con VertiCam',
      reviewBodyFemale: 'En 3 semanas noté mucha más explosión en rebotes y entradas a canasta, ¡y sin molestias en la rodilla!',
      reviewBodyMale: 'Brutal: en 4 semanas ya tocaba el aro de 3,05 m con soltura y desapareció el dolor en el tendón rotuliano.',
    },
    step13: {
      readyHeadline: '¡Tu plan de salto para Baloncesto está listo!',
    },
  },

  fr: {
    step0: {
      title: 'Plan Détente Verticale Basketball',
      subtitle: 'Répondez au test pour personnaliser votre programme et viser le cercle (3,05 m)',
    },
    step3: {
      title: 'Quel est votre poste sur le terrain ?',
      subtitle: 'Chaque poste exige un profil précis d’explosivité, de rebond et d’impulsion',
      positions: {
        setter: 'Meneur (PG)',
        libero: 'Arrière (SG)',
        outside: 'Ailier (SF)',
        opposite: 'Ailier Fort (PF)',
        middle: 'Pivot (C)',
        beach: 'Basket 3x3',
      },
    },
    step5: {
      femaleAthleteRole: 'Ailière • Basket Universitaire',
      maleAthleteRole: 'Meneur • Basket 5x5 & 3x3',
    },
    step6: {
      title: 'Quel est votre objectif n°1 au basket ?',
      subtitle: 'Nous calibrons votre courbe de puissance sur cet objectif précis',
      options: {
        power_spike: 'Toucher le cercle et dunker (3,05 m)',
        dominant_block: 'Dominer au rebond et au contre',
        competitive_team: 'Intégrer un niveau supérieur',
        team_standout: 'Plus de hauteur au jump shot et drive',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm au-dessus du cercle',
      fullNetHeight: 'hauteur officielle du cercle (3,05 m)',
    },
    step12: {
      socialSub: 'basketteurs ont déjà augmenté leur détente avec VertiCam',
      reviewBodyFemale: 'En 3 semaines, ma détente au rebond a explosé et je n’ai plus aucune gêne au genou après les matchs !',
      reviewBodyMale: 'Incroyable : en 4 semaines j’attrape le cercle de 3,05 m facilement et ma tendinite rotulienne a disparu.',
    },
    step13: {
      readyHeadline: 'Votre plan de détente Basketball est prêt !',
    },
  },

  de: {
    step0: {
      title: 'Basketball-Sprungkraft-Plan',
      subtitle: 'Starte den Kurztest für deinen individuellen Dunk- & Vertikalsprung-Plan',
    },
    step3: {
      title: 'Was ist deine Hauptposition auf dem Court?',
      subtitle: 'Jede Position erfordert ein eigenes Profil aus Explosivität, Rebound und Absprung',
      positions: {
        setter: 'Point Guard (PG)',
        libero: 'Shooting Guard (SG)',
        outside: 'Small Forward (SF)',
        opposite: 'Power Forward (PF)',
        middle: 'Center (C)',
        beach: '3x3 Streetball',
      },
    },
    step5: {
      femaleAthleteRole: 'Forward • Vereins-Basketball',
      maleAthleteRole: 'Point Guard • 5v5 & 3x3',
    },
    step6: {
      title: 'Was ist dein Hauptziel im Basketball?',
      subtitle: 'Wir kalibrieren deine Leistungskurve gezielt auf dieses Ziel',
      options: {
        power_spike: 'Ring berühren & dunken (3,05 m)',
        dominant_block: 'Rebounds & Blocks dominieren',
        competitive_team: 'In einer höheren Liga spielen',
        team_standout: 'Mehr Höhe bei Jumpshot & Layup',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm über dem Ring',
      fullNetHeight: 'offizielle Korbhöhe (3,05 m)',
    },
    step12: {
      socialSub: 'Basketballspieler haben ihre Sprungkraft mit VertiCam gesteigert',
      reviewBodyFemale: 'Nach 3 Wochen spüre ich deutlich mehr Explosivität beim Rebound — und null Knieschmerzen!',
      reviewBodyMale: 'Stark: Nach 4 Wochen greife ich locker an den 3,05-m-Ring und die Patellasehne bleibt komplett ruhig.',
    },
    step13: {
      readyHeadline: 'Dein Basketball-Sprungkraft-Plan ist bereit!',
    },
  },

  pl: {
    step0: {
      title: 'Plan Wyskoku do Koszykówki',
      subtitle: 'Wypełnij test, aby dopasować program pod wsady i obręcz 3,05 m',
    },
    step3: {
      title: 'Na jakiej pozycji grasz na boisku?',
      subtitle: 'Każda pozycja wymaga innego profilu dynamiki, zbiórki i wybicia',
      positions: {
        setter: 'Rozgrywający (PG)',
        libero: 'Rzucający (SG)',
        outside: 'Niski Skrzydłowy (SF)',
        opposite: 'Silny Skrzydłowy (PF)',
        middle: 'Środkowy (C)',
        beach: 'Koszykówka 3x3',
      },
    },
    step5: {
      femaleAthleteRole: 'Skrzydłowa • Koszykówka Akademicka',
      maleAthleteRole: 'Rozgrywający • 5x5 i 3x3',
    },
    step6: {
      title: 'Jaki jest Twój główny cel w koszykówce?',
      subtitle: 'Skalibrujemy krzywą mocy dokładnie pod ten wynik na parkiecie',
      options: {
        power_spike: 'Dotknąć obręczy i zrobić wsad (3,05 m)',
        dominant_block: 'Dominować na tablicach i w blokach',
        competitive_team: 'Awansować do wyższej ligi',
        team_standout: 'Wyższy wyskok przy rzucie i wejściu',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm nad obręczą',
      fullNetHeight: 'oficjalna wysokość obręczy (3,05 m)',
    },
    step12: {
      socialSub: 'koszykarzy zwiększyło już swój wyskok z VertiCam',
      reviewBodyFemale: 'Po 3 tygodniach czuję ogromną dynamikę przy zbiórkach i zero bólu kolan po meczach!',
      reviewBodyMale: 'Rewelacja! Po 4 tygodniach łapię obręcz 3,05 m bez problemu, a ból rzepki całkowicie ustąpił.',
    },
    step13: {
      readyHeadline: 'Twój plan wyskoku do Koszykówki jest gotowy!',
    },
  },

  tr: {
    step0: {
      title: 'Basketbol Dikey Sıçrama Planı',
      subtitle: 'Kısa testi tamamla, 3,05 m çembere özel smaç ve sıçrama programını oluştur',
    },
    step3: {
      title: 'Sahadaki ana pozisyonun nedir?',
      subtitle: 'Her pozisyon farklı bir sıçrama, ribaund ve patlayıcılık profili ister',
      positions: {
        setter: 'Oyun Kurucu (PG)',
        libero: 'Şutör Gard (SG)',
        outside: 'Kısa Forvet (SF)',
        opposite: 'Uzun Forvet (PF)',
        middle: 'Pivot (C)',
        beach: '3x3 Basketbol',
      },
    },
    step5: {
      femaleAthleteRole: 'Forvet • Üniversite Basketbolu',
      maleAthleteRole: 'Oyun Kurucu • 5x5 & 3x3',
    },
    step6: {
      title: 'Basketboldaki 1 numaralı sıçrama hedefin ne?',
      subtitle: 'Güç eğrini tam olarak bu saha performansına göre kalibre ediyoruz',
      options: {
        power_spike: 'Çembere dokunmak ve smaç basmak (3,05 m)',
        dominant_block: 'Ribaund ve bloklarda üstünlük',
        competitive_team: 'Daha üst ligde oynamak',
        team_standout: 'Şut ve turnikede daha yüksek sıçrama',
      },
    },
    step11: {
      aboveNet: '+{{cm}} cm çember üstü',
      fullNetHeight: 'resmi çember yüksekliği (3,05 m)',
    },
    step12: {
      socialSub: 'basketbolcu VertiCam ile sıçramasını artırdı',
      reviewBodyFemale: '3 haftada ribaundlarda ve turnikelerde belirgin patlayıcılık kazandım, dizimde hiç ağrı yok!',
      reviewBodyMale: 'Harika! 4 haftada 3,05 m çembere rahatça tutunmaya başladım ve diz ağrım tamamen geçti.',
    },
    step13: {
      readyHeadline: 'Basketbol Dikey Sıçrama Planın hazır!',
    },
  },

  ru: {
    step0: {
      title: 'План прыжка для Баскетбола',
      subtitle: 'Пройдите тест, чтобы собрать персональную программу для кольца 3,05 м',
    },
    step3: {
      title: 'Какая у вас основная позиция на площадке?',
      subtitle: 'Каждая позиция требует своего профиля прыжка, подбора и взрывной силы',
      positions: {
        setter: 'Разыгрывающий (PG)',
        libero: 'Атакующий защитник (SG)',
        outside: 'Лёгкий форвард (SF)',
        opposite: 'Тяжёлый форвард (PF)',
        middle: 'Центровой (C)',
        beach: 'Стритбол 3x3',
      },
    },
    step5: {
      femaleAthleteRole: 'Форвард • Студенческий баскетбол',
      maleAthleteRole: 'Разыгрывающий • 5x5 и 3x3',
    },
    step6: {
      title: 'Ваша главная цель в баскетболе?',
      subtitle: 'Мы откалибруем кривую мощности именно под этот игровой результат',
      options: {
        power_spike: 'Достать кольцо и забить сверху (3,05 м)',
        dominant_block: 'Доминировать на подборах и блок-шотах',
        competitive_team: 'Выйти на более высокий уровень лиги',
        team_standout: 'Выше вылетать в броске и проходе',
      },
    },
    step11: {
      aboveNet: '+{{cm}} см выше кольца',
      fullNetHeight: 'официальная высота кольца (3,05 м)',
    },
    step12: {
      socialSub: 'баскетболистов уже увеличили прыжок с VertiCam',
      reviewBodyFemale: 'За 3 недели прыжок на подборах стал заметно резче, а колени перестали болеть после игр!',
      reviewBodyMale: 'Топ! Через 4 недели я уверенно хватаюсь за кольцо 3,05 м, и дискомфорт в колене полностью ушёл.',
    },
    step13: {
      readyHeadline: 'Ваш план прыжка для Баскетбола готов!',
    },
  },

  ja: {
    step0: {
      title: 'バスケットボール垂直跳びプラン',
      subtitle: '簡単な診断でリング（3.05m）到達・ダンク向け個別メニューを作成',
    },
    step3: {
      title: 'コートでの主なポジションは？',
      subtitle: 'ポジションごとに最適な跳躍力・リバウンド・瞬発力プロファイルを設計',
      positions: {
        setter: 'ポイントガード (PG)',
        libero: 'シューティングガード (SG)',
        outside: 'スモールフォワード (SF)',
        opposite: 'パワーフォワード (PF)',
        middle: 'センター (C)',
        beach: '3x3 バスケ',
      },
    },
    step5: {
      femaleAthleteRole: 'フォワード • 大学バスケ',
      maleAthleteRole: 'ポイントガード • 5on5 & 3x3',
    },
    step6: {
      title: 'バスケでの一番のジャンプ目標は？',
      subtitle: 'この目標に合わせてパワー負荷カーブを最適化します',
      options: {
        power_spike: '3.05mリングに届く・ダンクする',
        dominant_block: 'リバウンドとブロックで圧倒する',
        competitive_team: 'より高いカテゴリーで活躍する',
        team_standout: 'ジャンプシュートとレイアップの打点UP',
      },
    },
    step11: {
      aboveNet: 'リング上 +{{cm}} cm',
      fullNetHeight: '公式リング高（3.05 m）',
    },
    step12: {
      socialSub: '人のバスケ選手がVertiCamで跳躍力を伸ばしています',
      reviewBodyFemale: '3週間でリバウンド時の踏み切りが劇的に軽くなり、試合後の膝の痛みもゼロになりました！',
      reviewBodyMale: '最高です！4週間で3.05mのリングを楽に掴めるようになり、膝蓋腱の違和感も消えました。',
    },
    step13: {
      readyHeadline: 'あなた専用のバスケ垂直跳びプランが完成！',
    },
  },

  ko: {
    step0: {
      title: '농구 수직 점프 트레이닝 플랜',
      subtitle: '간단한 테스트로 3.05m 림 터치 & 덩크 맞춤 프로그램을 만들어 드립니다',
    },
    step3: {
      title: '코트에서 주 포지션은 무엇인가요?',
      subtitle: '포지션마다 필요한 점프력, 리바운드, 폭발력 프로필이 다릅니다',
      positions: {
        setter: '포인트 가드 (PG)',
        libero: '슈팅 가드 (SG)',
        outside: '스몰 포워드 (SF)',
        opposite: '파워 포워드 (PF)',
        middle: '센터 (C)',
        beach: '3x3 농구',
      },
    },
    step5: {
      femaleAthleteRole: '포워드 • 대학 농구',
      maleAthleteRole: '포인트 가드 • 5대5 & 3x3',
    },
    step6: {
      title: '농구에서 가장 큰 점프 목표는?',
      subtitle: '이 목표에 맞춰 파워 부하 곡선을 정밀하게 보정합니다',
      options: {
        power_spike: '3.05m 림 터치 및 덩크 성공',
        dominant_block: '리바운드와 블록슛 장악',
        competitive_team: '더 높은 리그/팀에서 경쟁',
        team_standout: '점프슛·레이업 타점 극대화',
      },
    },
    step11: {
      aboveNet: '림 위 +{{cm}} cm',
      fullNetHeight: '공식 림 높이 (3.05 m)',
    },
    step12: {
      socialSub: '명의 농구 선수가 VertiCam으로 점프력을 끌어올렸습니다',
      reviewBodyFemale: '3주 만에 리바운드와 레이업 탄력이 확 달라졌고, 경기 후 무릎 통증도 전혀 없습니다!',
      reviewBodyMale: '대박입니다! 4주 만에 3.05m 림을 가볍게 잡게 됐고 슬개건 통증도 말끔히 사라졌어요.',
    },
    step13: {
      readyHeadline: '나만의 농구 수직 점프 플랜이 준비되었습니다!',
    },
  },
};

export function detectSportFromUrl(): SportSlug {
  if (typeof window === 'undefined') return 'volleyball';
  try {
    const params = new URLSearchParams(window.location.search);
    const paramSport = (params.get('sport') || '').toLowerCase().trim();
    if (
      paramSport === 'basketball' ||
      paramSport === 'basquete' ||
      paramSport === 'basket' ||
      paramSport === 'bball'
    ) {
      return 'basketball';
    }
    const path = (window.location.pathname || '').toLowerCase();
    if (path.startsWith('/basketball') || path.startsWith('/basquete') || path.startsWith('/basket')) {
      return 'basketball';
    }
  } catch {}
  return 'volleyball';
}

export function applyBasketballQuizCopy(
  base: QuizDictionary,
  lang: SupportedLanguage
): QuizDictionary {
  const patch = BASKETBALL_QUIZ_PATCHES[lang] || BASKETBALL_QUIZ_PATCHES.en;
  return {
    ...base,
    step0: { ...base.step0, ...patch.step0 },
    step3: {
      ...base.step3,
      title: patch.step3.title,
      subtitle: patch.step3.subtitle,
      positions: patch.step3.positions,
    },
    step5: { ...base.step5, ...patch.step5 },
    step6: {
      ...base.step6,
      title: patch.step6.title,
      subtitle: patch.step6.subtitle,
      options: patch.step6.options,
    },
    step11: { ...base.step11, ...patch.step11 },
    step12: { ...base.step12, ...patch.step12 },
    step13: { ...base.step13, ...patch.step13 },
  };
}
