import { SupportedLanguage } from './appTranslations';

export interface MockupDictionary {
  camera: {
    badge: string;
    takeoff: string;
    flightLabel: string;
    heightLabel: string;
    cta: string;
  };
  readiness: {
    eyebrow: string;
    status: string;
    todayCmj: string;
    baseline: string;
    zoneLabel: string;
    cta: string;
  };
  workout: {
    eyebrow: string;
    exercise: string;
    loadLabel: string;
    setsLabel: string;
    velocityLabel: string;
    optimalTag: string;
    cta: string;
  };
  evaluation: {
    eyebrow: string;
    title: string;
    gainTag: string;
    cmjLabel: string;
    sjLabel: string;
    eurLabel: string;
  };
  recovery: {
    eyebrow: string;
    title: string;
    kneePainLabel: string;
    lowRisk: string;
    protocolTitle: string;
    protocolDetail: string;
    readyBadge: string;
  };
}

export const MOCKUP_TRANSLATIONS: Record<SupportedLanguage, MockupDictionary> = {
  pt: {
    camera: {
      badge: 'CÂMERA IA • 60 FPS',
      takeoff: 'DECOLAGEM',
      flightLabel: 'VOO',
      heightLabel: 'ALTURA CMJ',
      cta: 'GRAVAR SALTO',
    },
    readiness: {
      eyebrow: 'CHECK-IN NEURAL',
      status: 'Prontidão Ótima',
      todayCmj: 'CMJ Hoje',
      baseline: 'Base',
      zoneLabel: 'ZONA VERDE • CARGA 100%',
      cta: 'INICIAR TREINO',
    },
    workout: {
      eyebrow: 'TREINO ADAPTATIVO',
      exercise: 'Agachamento c/ Salto',
      loadLabel: 'CARGA ÓTIMA',
      setsLabel: '3 × 4 REPS',
      velocityLabel: 'QUEDA VELOCIDADE',
      optimalTag: 'POTÊNCIA PICO',
      cta: 'CONCLUIR SÉRIE',
    },
    evaluation: {
      eyebrow: 'EVOLUÇÃO OFICIAL',
      title: 'Progresso Vertical',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'SAÚDE ARTICULAR',
      title: 'Proteção Tendínea',
      kneePainLabel: 'Dor no Joelho',
      lowRisk: '1/10 • Baixo',
      protocolTitle: 'Isometria Patelar',
      protocolDetail: '3 × 30s • Alívio & Rigidez',
      readyBadge: 'PRONTO PARA SALTAR',
    },
  },

  it: {
    camera: {
      badge: 'CAMERA IA • 60 FPS',
      takeoff: 'STACCO',
      flightLabel: 'VOLO',
      heightLabel: 'ALTEZZA CMJ',
      cta: 'REGISTRA SALTO',
    },
    readiness: {
      eyebrow: 'CHECK-IN NEURALE',
      status: 'Prontezza Ottimale',
      todayCmj: 'CMJ Oggi',
      baseline: 'Base',
      zoneLabel: 'ZONA VERDE • CARICO 100%',
      cta: 'INIZIA ALLENAMENTO',
    },
    workout: {
      eyebrow: 'ALLENAMENTO ADATTIVO',
      exercise: 'Jump Squat Carico',
      loadLabel: 'CARICO OTTIMALE',
      setsLabel: '3 × 4 REP',
      velocityLabel: 'CALO VELOCITÀ',
      optimalTag: 'PICCO POTENZA',
      cta: 'COMPLETA SERIE',
    },
    evaluation: {
      eyebrow: 'VALUTAZIONE UFFICIALE',
      title: 'Crescita Verticale',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'SALUTE ARTICOLARE',
      title: 'Protezione Tendinea',
      kneePainLabel: 'Dolore Ginocchio',
      lowRisk: '1/10 • Basso',
      protocolTitle: 'Isometria Rotulea',
      protocolDetail: '3 × 30s • Recupero Rapido',
      readyBadge: 'PRONTO A SALTARE',
    },
  },

  en: {
    camera: {
      badge: 'AI CAMERA • 60 FPS',
      takeoff: 'TAKEOFF',
      flightLabel: 'FLIGHT',
      heightLabel: 'CMJ HEIGHT',
      cta: 'RECORD JUMP',
    },
    readiness: {
      eyebrow: 'NEURAL CHECK-IN',
      status: 'Peak Readiness',
      todayCmj: 'Today CMJ',
      baseline: 'Base',
      zoneLabel: 'GREEN ZONE • 100% LOAD',
      cta: 'START WORKOUT',
    },
    workout: {
      eyebrow: 'ADAPTIVE WORKOUT',
      exercise: 'Loaded Jump Squat',
      loadLabel: 'OPTIMAL LOAD',
      setsLabel: '3 × 4 REPS',
      velocityLabel: 'VELOCITY LOSS',
      optimalTag: 'PEAK POWER',
      cta: 'COMPLETE SET',
    },
    evaluation: {
      eyebrow: 'OFFICIAL EVALUATION',
      title: 'Vertical Progress',
      gainTag: '+8.6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'JOINT HEALTH',
      title: 'Tendon Shield',
      kneePainLabel: 'Knee Soreness',
      lowRisk: '1/10 • Low',
      protocolTitle: 'Patellar Isometric',
      protocolDetail: '3 × 30s • Tendon Relief',
      readyBadge: 'CLEARED TO JUMP',
    },
  },

  es: {
    camera: {
      badge: 'CÁMARA IA • 60 FPS',
      takeoff: 'DESPEGUE',
      flightLabel: 'VUELO',
      heightLabel: 'ALTURA CMJ',
      cta: 'GRABAR SALTO',
    },
    readiness: {
      eyebrow: 'CHECK-IN NEURAL',
      status: 'Disponibilidad Óptima',
      todayCmj: 'CMJ Hoy',
      baseline: 'Base',
      zoneLabel: 'ZONA VERDE • CARGA 100%',
      cta: 'INICIAR SESIÓN',
    },
    workout: {
      eyebrow: 'ENTRENO ADAPTATIVO',
      exercise: 'Sentadilla con Salto',
      loadLabel: 'CARGA ÓPTIMA',
      setsLabel: '3 × 4 REPS',
      velocityLabel: 'PÉRDIDA VEL.',
      optimalTag: 'PICO POTENCIA',
      cta: 'COMPLETAR SERIE',
    },
    evaluation: {
      eyebrow: 'EVALUACIÓN OFICIAL',
      title: 'Progreso Vertical',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'SALUD ARTICULAR',
      title: 'Protección Tendinosa',
      kneePainLabel: 'Dolor Rodilla',
      lowRisk: '1/10 • Bajo',
      protocolTitle: 'Isometría Rotuliana',
      protocolDetail: '3 × 30s • Alivio Rápido',
      readyBadge: 'LISTO PARA SALTAR',
    },
  },

  fr: {
    camera: {
      badge: 'CAMÉRA IA • 60 FPS',
      takeoff: 'DÉCOLLAGE',
      flightLabel: 'VOL',
      heightLabel: 'HAUTEUR CMJ',
      cta: 'FILMER LE SAUT',
    },
    readiness: {
      eyebrow: 'CHECK-IN NEURAL',
      status: 'Préparation Optimale',
      todayCmj: 'CMJ Jour',
      baseline: 'Base',
      zoneLabel: 'ZONE VERTE • 100% CHARGE',
      cta: 'LANCER LA SÉANCE',
    },
    workout: {
      eyebrow: 'SÉANCE ADAPTATIVE',
      exercise: 'Jump Squat Chargé',
      loadLabel: 'CHARGE OPTIMALE',
      setsLabel: '3 × 4 REPS',
      velocityLabel: 'PERTE VITESSE',
      optimalTag: 'PUISSANCE MAX',
      cta: 'VALIDER SÉRIE',
    },
    evaluation: {
      eyebrow: 'BILAN OFFICIEL',
      title: 'Progression Détente',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'SANTÉ TENDINEUSE',
      title: 'Bouclier Genoux',
      kneePainLabel: 'Douleur Genou',
      lowRisk: '1/10 • Faible',
      protocolTitle: 'Isométrie Rotulienne',
      protocolDetail: '3 × 30s • Récupération',
      readyBadge: 'PRÊT À SAUTER',
    },
  },

  de: {
    camera: {
      badge: 'KI-KAMERA • 60 FPS',
      takeoff: 'ABSPRUNG',
      flightLabel: 'FLUG',
      heightLabel: 'CMJ HÖHE',
      cta: 'SPRUNG MESSEN',
    },
    readiness: {
      eyebrow: 'NEURAL CHECK-IN',
      status: 'Top-Bereitschaft',
      todayCmj: 'Heute CMJ',
      baseline: 'Basis',
      zoneLabel: 'GRÜNE ZONE • 100% LAST',
      cta: 'TRAINING STARTEN',
    },
    workout: {
      eyebrow: 'ADAPTIVES TRAINING',
      exercise: 'Jump Squat',
      loadLabel: 'OPTIMALLAST',
      setsLabel: '3 × 4 WDH',
      velocityLabel: 'TEMPOVERLUST',
      optimalTag: 'MAX LEISTUNG',
      cta: 'SATZ ABSCHLIESSEN',
    },
    evaluation: {
      eyebrow: 'OFFIZIELLER TEST',
      title: 'Sprungkraft-Verlauf',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'SEHNENGESUNDHEIT',
      title: 'Knie-Schutz',
      kneePainLabel: 'Knieschmerz',
      lowRisk: '1/10 • Gering',
      protocolTitle: 'Patella-Isometrie',
      protocolDetail: '3 × 30s • Regeneration',
      readyBadge: 'BEREIT ZUM SPRUNG',
    },
  },

  pl: {
    camera: {
      badge: 'KAMERA AI • 60 FPS',
      takeoff: 'WYBICIE',
      flightLabel: 'LOT',
      heightLabel: 'WYSOKOŚĆ CMJ',
      cta: 'NAGRAJ SKOK',
    },
    readiness: {
      eyebrow: 'CHECK-IN NEURALNY',
      status: 'Pełna Gotowość',
      todayCmj: 'CMJ Dziś',
      baseline: 'Baza',
      zoneLabel: 'STREFA ZIELONA • 100%',
      cta: 'ROZPOCZNIJ TRENING',
    },
    workout: {
      eyebrow: 'TRENING ADAPTACYJNY',
      exercise: 'Jump Squat z Obc.',
      loadLabel: 'OPTYMALNY CIĘŻAR',
      setsLabel: '3 × 4 POWT.',
      velocityLabel: 'SPADEK PRĘDK.',
      optimalTag: 'SZCZYT MOCY',
      cta: 'ZAKOŃCZ SERIĘ',
    },
    evaluation: {
      eyebrow: 'OFICJALNY TEST',
      title: 'Postęp Wyskoku',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'ZDROWIE ŚCIĘGIEN',
      title: 'Ochrona Kolan',
      kneePainLabel: 'Ból Kolana',
      lowRisk: '1/10 • Niski',
      protocolTitle: 'Izometria Rzepki',
      protocolDetail: '3 × 30s • Regeneracja',
      readyBadge: 'GOTOWY DO SKOKU',
    },
  },

  tr: {
    camera: {
      badge: 'YZ KAMERA • 60 FPS',
      takeoff: 'SIÇRAMA',
      flightLabel: 'UÇUŞ',
      heightLabel: 'CMJ YÜKSEKLİK',
      cta: 'SIÇRAMA KAYDET',
    },
    readiness: {
      eyebrow: 'NÖRAL KONTROL',
      status: 'Zirve Hazırlık',
      todayCmj: 'Bugün CMJ',
      baseline: 'Baz',
      zoneLabel: 'YEŞİL BÖLGE • %100 YÜK',
      cta: 'ANTRENMANA BAŞLA',
    },
    workout: {
      eyebrow: 'ADAPTİF ANTRENMAN',
      exercise: 'Ağırlıklı Jump Squat',
      loadLabel: 'OPTİMAL YÜK',
      setsLabel: '3 × 4 TEKRAR',
      velocityLabel: 'HIZ KAYBI',
      optimalTag: 'ZİRVE GÜÇ',
      cta: 'SETİ TAMAMLA',
    },
    evaluation: {
      eyebrow: 'RESMİ TEST',
      title: 'Dikey Gelişim',
      gainTag: '+8,6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'TENDON SAĞLIĞI',
      title: 'Diz Koruması',
      kneePainLabel: 'Diz Ağrısı',
      lowRisk: '1/10 • Düşük',
      protocolTitle: 'Patellar İzometri',
      protocolDetail: '3 × 30sn • Hızlı Rahatlama',
      readyBadge: 'SIÇRAMAYA HAZIR',
    },
  },

  ru: {
    camera: {
      badge: 'ИИ-КАМЕРА • 60 FPS',
      takeoff: 'ОТРЫВ',
      flightLabel: 'ПОЛЁТ',
      heightLabel: 'ВЫСОТА CMJ',
      cta: 'ЗАПИСАТЬ ПРЫЖОК',
    },
    readiness: {
      eyebrow: 'НЕЙРО-ЧЕКИН',
      status: 'Пик Готовности',
      todayCmj: 'CMJ Сегодня',
      baseline: 'База',
      zoneLabel: 'ЗЕЛЁНАЯ ЗОНА • 100%',
      cta: 'НАЧАТЬ ТРЕНИРОВКУ',
    },
    workout: {
      eyebrow: 'АДАПТИВНЫЙ ПЛАН',
      exercise: 'Выпрыгивания с весом',
      loadLabel: 'ОПТИМ. ВЕС',
      setsLabel: '3 × 4 ПОВТ.',
      velocityLabel: 'ПОТЕРЯ СКОР.',
      optimalTag: 'ПИК МОЩНОСТИ',
      cta: 'ЗАВЕРШИТЬ СЕТ',
    },
    evaluation: {
      eyebrow: 'ОФИЦ. ОЦЕНКА',
      title: 'Прогресс Прыжка',
      gainTag: '+8,6 см PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: 'ЗДОРОВЬЕ СВЯЗОК',
      title: 'Защита Коленей',
      kneePainLabel: 'Боль в колене',
      lowRisk: '1/10 • Низкая',
      protocolTitle: 'Изометрия связки',
      protocolDetail: '3 × 30с • Восстановление',
      readyBadge: 'ГОТОВ К ПРЫЖКАМ',
    },
  },

  ja: {
    camera: {
      badge: 'AIカメラ • 60 FPS',
      takeoff: '離陸',
      flightLabel: '滞空',
      heightLabel: 'CMJ 跳躍高',
      cta: 'ジャンプ計測',
    },
    readiness: {
      eyebrow: '神経チェックイン',
      status: '最適コンディション',
      todayCmj: '本日のCMJ',
      baseline: '基準',
      zoneLabel: 'グリーンゾーン • 負荷100%',
      cta: 'トレ開始',
    },
    workout: {
      eyebrow: '適応型ワークアウト',
      exercise: 'ジャンプスクワット',
      loadLabel: '最適負荷',
      setsLabel: '3 × 4 回',
      velocityLabel: '速度低下',
      optimalTag: '最大パワー',
      cta: 'セット完了',
    },
    evaluation: {
      eyebrow: '公式テスト',
      title: '垂直跳び推移',
      gainTag: '+8.6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: '腱・関節ケア',
      title: '膝プロテクト',
      kneePainLabel: '膝の違和感',
      lowRisk: '1/10 • 軽微',
      protocolTitle: '膝蓋腱アイソメトリック',
      protocolDetail: '3 × 30秒 • 回復促進',
      readyBadge: '跳躍準備OK',
    },
  },

  ko: {
    camera: {
      badge: 'AI 카메라 • 60 FPS',
      takeoff: '이륙',
      flightLabel: '체공',
      heightLabel: 'CMJ 높이',
      cta: '점프 측정',
    },
    readiness: {
      eyebrow: '신경 체크인',
      status: '최상 컨디션',
      todayCmj: '오늘 CMJ',
      baseline: '기준',
      zoneLabel: '그린존 • 부하 100%',
      cta: '운동 시작',
    },
    workout: {
      eyebrow: '적응형 트레이닝',
      exercise: '중량 점프 스쿼트',
      loadLabel: '최적 중량',
      setsLabel: '3 × 4 회',
      velocityLabel: '속도 저하',
      optimalTag: '최대 파워',
      cta: '세트 완료',
    },
    evaluation: {
      eyebrow: '공식 평가',
      title: '점프 성장 그래프',
      gainTag: '+8.6 cm PR',
      cmjLabel: 'CMJ',
      sjLabel: 'SJ',
      eurLabel: 'EUR',
    },
    recovery: {
      eyebrow: '힘줄·관절 케어',
      title: '무릎 보호',
      kneePainLabel: '무릎 통증',
      lowRisk: '1/10 • 낮음',
      protocolTitle: '슬개건 등척성',
      protocolDetail: '3 × 30초 • 회복 케어',
      readyBadge: '점프 준비 완료',
    },
  },
};

export function getMockupCopy(language: SupportedLanguage): MockupDictionary {
  return MOCKUP_TRANSLATIONS[language] || MOCKUP_TRANSLATIONS.en;
}
