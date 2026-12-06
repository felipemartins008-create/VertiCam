import { SupportedLanguage } from './appTranslations';

// Check-ins diários no gráfico de evolução e no histórico de avaliações.
export interface CheckinHistoryCopy {
  legendEvaluation: string;
  legendCheckin: string;
  checkinLabel: string;
  readiness: string;
  tabEvaluations: string;
  tabCheckins: string;
  emptyCheckins: string;
}

export const CHECKIN_HISTORY_TRANSLATIONS: Record<SupportedLanguage, CheckinHistoryCopy> = {
  pt: {
    legendEvaluation: 'Avaliação',
    legendCheckin: 'Check-in',
    checkinLabel: 'Check-in diário',
    readiness: 'Prontidão',
    tabEvaluations: 'Avaliações',
    tabCheckins: 'Check-ins',
    emptyCheckins: 'Seus check-ins aparecem aqui depois de cada treino concluído.',
  },
  en: {
    legendEvaluation: 'Assessment',
    legendCheckin: 'Check-in',
    checkinLabel: 'Daily check-in',
    readiness: 'Readiness',
    tabEvaluations: 'Assessments',
    tabCheckins: 'Check-ins',
    emptyCheckins: 'Your check-ins show up here after each completed workout.',
  },
  es: {
    legendEvaluation: 'Evaluación',
    legendCheckin: 'Check-in',
    checkinLabel: 'Check-in diario',
    readiness: 'Disposición',
    tabEvaluations: 'Evaluaciones',
    tabCheckins: 'Check-ins',
    emptyCheckins: 'Tus check-ins aparecen aquí después de cada entrenamiento completado.',
  },
  it: {
    legendEvaluation: 'Valutazione',
    legendCheckin: 'Check-in',
    checkinLabel: 'Check-in giornaliero',
    readiness: 'Prontezza',
    tabEvaluations: 'Valutazioni',
    tabCheckins: 'Check-in',
    emptyCheckins: 'I tuoi check-in compaiono qui dopo ogni allenamento completato.',
  },
  fr: {
    legendEvaluation: 'Évaluation',
    legendCheckin: 'Check-in',
    checkinLabel: 'Check-in du jour',
    readiness: 'Disponibilité',
    tabEvaluations: 'Évaluations',
    tabCheckins: 'Check-ins',
    emptyCheckins: 'Tes check-ins apparaissent ici après chaque séance terminée.',
  },
  de: {
    legendEvaluation: 'Test',
    legendCheckin: 'Check-in',
    checkinLabel: 'Täglicher Check-in',
    readiness: 'Bereitschaft',
    tabEvaluations: 'Tests',
    tabCheckins: 'Check-ins',
    emptyCheckins: 'Deine Check-ins erscheinen hier nach jedem abgeschlossenen Training.',
  },
  ru: {
    legendEvaluation: 'Тест',
    legendCheckin: 'Чек-ин',
    checkinLabel: 'Ежедневный чек-ин',
    readiness: 'Готовность',
    tabEvaluations: 'Тесты',
    tabCheckins: 'Чек-ины',
    emptyCheckins: 'Чек-ины появятся здесь после каждой завершённой тренировки.',
  },
  pl: {
    legendEvaluation: 'Test',
    legendCheckin: 'Check-in',
    checkinLabel: 'Codzienny check-in',
    readiness: 'Gotowość',
    tabEvaluations: 'Testy',
    tabCheckins: 'Check-iny',
    emptyCheckins: 'Twoje check-iny pojawią się tutaj po każdym ukończonym treningu.',
  },
  tr: {
    legendEvaluation: 'Değerlendirme',
    legendCheckin: 'Check-in',
    checkinLabel: 'Günlük check-in',
    readiness: 'Hazırlık',
    tabEvaluations: 'Değerlendirmeler',
    tabCheckins: 'Check-in’ler',
    emptyCheckins: 'Check-in’lerin, tamamlanan her antrenmandan sonra burada görünür.',
  },
  ja: {
    legendEvaluation: '測定',
    legendCheckin: 'チェックイン',
    checkinLabel: '毎日のチェックイン',
    readiness: 'コンディション',
    tabEvaluations: '測定',
    tabCheckins: 'チェックイン',
    emptyCheckins: 'トレーニングを完了するたびに、ここにチェックインが表示されます。',
  },
  ko: {
    legendEvaluation: '측정',
    legendCheckin: '체크인',
    checkinLabel: '일일 체크인',
    readiness: '컨디션',
    tabEvaluations: '측정',
    tabCheckins: '체크인',
    emptyCheckins: '훈련을 완료할 때마다 체크인이 여기에 표시돼요.',
  },
};

export function getCheckinHistoryCopy(language: SupportedLanguage): CheckinHistoryCopy {
  return CHECKIN_HISTORY_TRANSLATIONS[language] || CHECKIN_HISTORY_TRANSLATIONS.en;
}

export const READINESS_ZONE_COLORS: Record<'GREEN' | 'YELLOW' | 'RED', string> = {
  GREEN: '#22C55E',
  YELLOW: '#F59E0B',
  RED: '#EF4444',
};
