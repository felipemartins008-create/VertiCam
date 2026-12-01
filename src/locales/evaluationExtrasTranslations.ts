import { SupportedLanguage } from './appTranslations';

export interface EvaluationExtrasDictionary {
  strategyEyebrow: string;
  strategyDefaultHeadline: string;
  strategyDefaultBody: string;
  redoCalibrationLink: string;
  savedRecordSingular: string;
  redoModalTitle: string;
  redoModalDesc: string;
  redoModalCancel: string;
  redoModalConfirm: string;
}

export const EVALUATION_EXTRAS_TRANSLATIONS: Record<
  SupportedLanguage,
  EvaluationExtrasDictionary
> = {
  pt: {
    strategyEyebrow: 'ESTRATÉGIA ADAPTATIVA ATIVA',
    strategyDefaultHeadline: 'Ciclo calibrado pela sua avaliação oficial',
    strategyDefaultBody:
      'O algoritmo monitora cada sessão, perda de velocidade, dor patelar e evolução CMJ/SJ para ajustar a estratégia automaticamente se detectar platô ou fadiga.',
    redoCalibrationLink: 'Algo deu errado? Refazer calibração',
    savedRecordSingular: '1 registro salvo',
    redoModalTitle: 'Refazer Calibração',
    redoModalDesc:
      'Se algo deu errado no vídeo ou na marcação, você pode refazer agora. Isso substitui sua avaliação atual sem contar como uma nova avaliação mensal.',
    redoModalCancel: 'Cancelar',
    redoModalConfirm: 'Refazer Agora',
  },
  it: {
    strategyEyebrow: 'STRATEGIA ADATTIVA ATTIVA',
    strategyDefaultHeadline: 'Ciclo calibrato dalla tua valutazione ufficiale',
    strategyDefaultBody:
      'L’algoritmo monitora ogni sessione, calo di velocità, dolore rotuleo e trend CMJ/SJ per adattare la strategia in caso di stallo o fatica.',
    redoCalibrationLink: 'Qualcosa è andato storto? Rifai calibrazione',
    savedRecordSingular: '1 misurazione salvata',
    redoModalTitle: 'Rifai Calibrazione',
    redoModalDesc:
      'Se qualcosa è andato storto nel video o nell’inquadratura, puoi rifarla ora. Sostituisce la valutazione attuale senza contare come nuovo ciclo mensile.',
    redoModalCancel: 'Annulla',
    redoModalConfirm: 'Rifai Ora',
  },
  en: {
    strategyEyebrow: 'ACTIVE ADAPTIVE STRATEGY',
    strategyDefaultHeadline: 'Cycle calibrated from your official evaluation',
    strategyDefaultBody:
      'The engine monitors every session, velocity loss, patellar pain, and CMJ/SJ trend to automatically adapt strategy if plateau or fatigue occurs.',
    redoCalibrationLink: 'Something went wrong? Redo calibration',
    savedRecordSingular: '1 saved record',
    redoModalTitle: 'Redo Calibration',
    redoModalDesc:
      'If something went wrong with your video or framing, you can redo it now. This replaces your current evaluation without counting as a new monthly cycle.',
    redoModalCancel: 'Cancel',
    redoModalConfirm: 'Redo Now',
  },
  es: {
    strategyEyebrow: 'ESTRATEGIA ADAPTATIVA ACTIVA',
    strategyDefaultHeadline: 'Ciclo calibrado desde tu evaluación oficial',
    strategyDefaultBody:
      'El motor analiza cada sesión, pérdida de velocidad, dolor rotuliano y evolución CMJ/SJ para adaptar tu estrategia automáticamente ante estancamiento o fatiga.',
    redoCalibrationLink: '¿Algo salió mal? Repetir calibración',
    savedRecordSingular: '1 registro guardado',
    redoModalTitle: 'Repetir Calibración',
    redoModalDesc:
      'Si algo falló en el vídeo o el encuadre, puedes repetirlo ahora. Esto reemplaza tu evaluación actual sin contar como un nuevo ciclo mensual.',
    redoModalCancel: 'Cancelar',
    redoModalConfirm: 'Repetir Ahora',
  },
  fr: {
    strategyEyebrow: 'STRATÉGIE ADAPTATIVE ACTIVE',
    strategyDefaultHeadline: 'Cycle calibré à partir de votre évaluation officielle',
    strategyDefaultBody:
      'Le moteur suit chaque séance, perte de vitesse, douleur rotulienne et évolution CMJ/SJ pour ajuster la stratégie en cas de plateau ou de fatigue.',
    redoCalibrationLink: 'Un souci ? Refaire la calibration',
    savedRecordSingular: '1 mesure enregistrée',
    redoModalTitle: 'Refaire la Calibration',
    redoModalDesc:
      'En cas de problème vidéo ou de cadrage, vous pouvez la refaire maintenant. Elle remplace votre évaluation actuelle sans compter comme un nouveau cycle mensuel.',
    redoModalCancel: 'Annuler',
    redoModalConfirm: 'Refaire Maintenant',
  },
  de: {
    strategyEyebrow: 'AKTIVE ADAPTIVE STRATEGIE',
    strategyDefaultHeadline: 'Zyklus aus deiner offiziellen Messung kalibriert',
    strategyDefaultBody:
      'Die Engine überwacht jede Einheit, Geschwindigkeitsverlust, Knieschmerz und CMJ/SJ-Trend, um bei Plateau oder Ermüdung automatisch anzupassen.',
    redoCalibrationLink: 'Etwas schiefgelaufen? Kalibrierung wiederholen',
    savedRecordSingular: '1 gespeicherter Eintrag',
    redoModalTitle: 'Kalibrierung wiederholen',
    redoModalDesc:
      'Falls beim Video oder Bildausschnitt etwas schiefging, kannst du es jetzt wiederholen. Deine aktuelle Messung wird ersetzt, ohne als neuer Monatszyklus zu zählen.',
    redoModalCancel: 'Abbrechen',
    redoModalConfirm: 'Jetzt wiederholen',
  },
  pl: {
    strategyEyebrow: 'AKTYWNA STRATEGIA ADAPTACYJNA',
    strategyDefaultHeadline: 'Cykl skalibrowany na podstawie oficjalnego testu',
    strategyDefaultBody:
      'Silnik monitoruje każdą sesję, spadek prędkości, ból rzepki oraz trend CMJ/SJ, aby automatycznie zmienić strategię w razie zastoju lub zmęczenia.',
    redoCalibrationLink: 'Coś poszło nie tak? Powtórz kalibrację',
    savedRecordSingular: '1 zapisany pomiar',
    redoModalTitle: 'Powtórz Kalibrację',
    redoModalDesc:
      'Jeśli coś poszło nie tak z wideo lub kadrem, możesz powtórzyć test teraz. Zastąpi to obecny wynik bez liczenia jako nowy cykl miesięczny.',
    redoModalCancel: 'Anuluj',
    redoModalConfirm: 'Powtórz Teraz',
  },
  tr: {
    strategyEyebrow: 'AKTİF ADAPTİF STRATEJİ',
    strategyDefaultHeadline: 'Döngü resmi değerlendirmene göre kalibre edildi',
    strategyDefaultBody:
      'Motor her seansı, hız kaybını, patellar ağrıyı ve CMJ/SJ trendini izleyerek plato veya yorgunlukta stratejiyi otomatik günceller.',
    redoCalibrationLink: 'Bir sorun mu oldu? Kalibrasyonu yenile',
    savedRecordSingular: '1 kayıtlı ölçüm',
    redoModalTitle: 'Kalibrasyonu Yenile',
    redoModalDesc:
      'Videoda veya kadrajda sorun olduysa şimdi tekrarlayabilirsin. Bu işlem yeni aylık döngü sayılmadan mevcut değerlendirmenin yerini alır.',
    redoModalCancel: 'İptal',
    redoModalConfirm: 'Şimdi Yenile',
  },
  ru: {
    strategyEyebrow: 'АКТИВНАЯ АДАПТИВНАЯ СТРАТЕГИЯ',
    strategyDefaultHeadline: 'Цикл откалиброван по вашей официальной оценке',
    strategyDefaultBody:
      'Движок отслеживает каждую сессию, потерю скорости, боль в колене и динамику CMJ/SJ, автоматически меняя стратегию при плато или усталости.',
    redoCalibrationLink: 'Что-то пошло не так? Повторить калибровку',
    savedRecordSingular: '1 сохранённая запись',
    redoModalTitle: 'Повторить калибровку',
    redoModalDesc:
      'Если возникла ошибка с видео или кадром, можно переснять сейчас. Текущий замер будет заменён и не засчитается как новый месячный цикл.',
    redoModalCancel: 'Отмена',
    redoModalConfirm: 'Повторить сейчас',
  },
  ja: {
    strategyEyebrow: 'アクティブ適応戦略',
    strategyDefaultHeadline: '公式測定結果に基づきサイクルを最適化',
    strategyDefaultBody:
      '毎回のセッション、速度低下、膝の痛み、CMJ/SJ推移を監視し、停滞や疲労を検知すると戦略を自動調整します。',
    redoCalibrationLink: 'うまく撮影できませんでしたか？再キャリブレーション',
    savedRecordSingular: '1件の記録を保存済み',
    redoModalTitle: 'キャリブレーションをやり直す',
    redoModalDesc:
      '動画や画角に問題があった場合、今すぐやり直せます。現在の評価を上書きし、新しい月次サイクルにはカウントされません。',
    redoModalCancel: 'キャンセル',
    redoModalConfirm: '今すぐやり直す',
  },
  ko: {
    strategyEyebrow: '활성 적응형 전략',
    strategyDefaultHeadline: '공식 측정 결과를 기반으로 사이클이 보정됨',
    strategyDefaultBody:
      '엔진이 매 세션, 속도 저하, 슬개건 통증, CMJ/SJ 추세를 추적해 정체나 피로가 감지되면 전략을 자동 조정합니다.',
    redoCalibrationLink: '문제가 있었나요? 캘리브레이션 다시 하기',
    savedRecordSingular: '저장된 기록 1건',
    redoModalTitle: '캘리브레이션 다시 하기',
    redoModalDesc:
      '영상이나 구도에 문제가 있었다면 지금 다시 측정할 수 있습니다. 새 월간 주기로 계산되지 않고 현재 평가를 대체합니다.',
    redoModalCancel: '취소',
    redoModalConfirm: '지금 다시 하기',
  },
};
