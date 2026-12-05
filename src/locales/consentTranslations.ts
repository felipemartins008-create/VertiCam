import { SupportedLanguage } from './appTranslations';

export interface ConsentCopy {
  bannerText: string;
  accept: string;
  reject: string;
  privacyLink: string;
  marketingLabel: string;
  marketingDesc: string;
  mlLabel: string;
  mlDesc: string;
}

export const CONSENT_TRANSLATIONS: Record<SupportedLanguage, ConsentCopy> = {
  pt: {
    bannerText:
      'Usamos cookies essenciais para o app funcionar. Com a sua permissão, também usamos cookies de marketing (Meta) para medir nossos anúncios.',
    accept: 'Aceitar',
    reject: 'Recusar',
    privacyLink: 'Política de Privacidade',
    marketingLabel: 'Cookies de marketing',
    marketingDesc: 'Permite medir nossos anúncios com o Meta Pixel.',
    mlLabel: 'Ajudar a melhorar a IA',
    mlDesc: 'Envia recortes anônimos dos pés (sem rosto) para treinar o detector de salto.',
  },
  it: {
    bannerText:
      'Utilizziamo cookie tecnici necessari al funzionamento dell’app. Con il tuo consenso, utilizziamo anche cookie di marketing (Meta) per misurare le nostre campagne pubblicitarie.',
    accept: 'Accetta',
    reject: 'Rifiuta',
    privacyLink: 'Informativa Privacy',
    marketingLabel: 'Cookie di marketing',
    marketingDesc: 'Consente di misurare le nostre campagne con il Meta Pixel.',
    mlLabel: 'Aiuta a migliorare l’IA',
    mlDesc: 'Invia ritagli anonimi dei piedi (senza volto) per addestrare il rilevatore del salto.',
  },
  en: {
    bannerText:
      'We use essential cookies to make the app work. With your permission, we also use marketing cookies (Meta) to measure our ads.',
    accept: 'Accept',
    reject: 'Decline',
    privacyLink: 'Privacy Policy',
    marketingLabel: 'Marketing cookies',
    marketingDesc: 'Lets us measure our ads with the Meta Pixel.',
    mlLabel: 'Help improve the AI',
    mlDesc: 'Sends anonymous foot crops (no face) to train the jump detector.',
  },
  es: {
    bannerText:
      'Usamos cookies esenciales para que la app funcione. Con tu permiso, también usamos cookies de marketing (Meta) para medir nuestros anuncios.',
    accept: 'Aceptar',
    reject: 'Rechazar',
    privacyLink: 'Política de Privacidad',
    marketingLabel: 'Cookies de marketing',
    marketingDesc: 'Nos permite medir nuestros anuncios con el Meta Pixel.',
    mlLabel: 'Ayudar a mejorar la IA',
    mlDesc: 'Envía recortes anónimos de los pies (sin rostro) para entrenar el detector de salto.',
  },
  fr: {
    bannerText:
      'Nous utilisons des cookies essentiels au fonctionnement de l’app. Avec votre accord, nous utilisons aussi des cookies marketing (Meta) pour mesurer nos publicités.',
    accept: 'Accepter',
    reject: 'Refuser',
    privacyLink: 'Politique de confidentialité',
    marketingLabel: 'Cookies marketing',
    marketingDesc: 'Nous permet de mesurer nos publicités avec le Meta Pixel.',
    mlLabel: 'Aider à améliorer l’IA',
    mlDesc: 'Envoie des extraits anonymes des pieds (sans visage) pour entraîner le détecteur de saut.',
  },
  de: {
    bannerText:
      'Wir verwenden notwendige Cookies, damit die App funktioniert. Mit Ihrer Zustimmung nutzen wir außerdem Marketing-Cookies (Meta), um unsere Werbung zu messen.',
    accept: 'Akzeptieren',
    reject: 'Ablehnen',
    privacyLink: 'Datenschutzerklärung',
    marketingLabel: 'Marketing-Cookies',
    marketingDesc: 'Ermöglicht uns, unsere Werbung mit dem Meta Pixel zu messen.',
    mlLabel: 'KI verbessern helfen',
    mlDesc: 'Sendet anonyme Fußausschnitte (ohne Gesicht), um den Sprungdetektor zu trainieren.',
  },
  pl: {
    bannerText:
      'Używamy niezbędnych plików cookie, aby aplikacja działała. Za Twoją zgodą używamy też marketingowych plików cookie (Meta) do pomiaru naszych reklam.',
    accept: 'Akceptuję',
    reject: 'Odrzucam',
    privacyLink: 'Polityka prywatności',
    marketingLabel: 'Marketingowe pliki cookie',
    marketingDesc: 'Pozwalają mierzyć nasze reklamy za pomocą Meta Pixel.',
    mlLabel: 'Pomóż ulepszać AI',
    mlDesc: 'Wysyła anonimowe wycinki obrazu stóp (bez twarzy) do trenowania detektora skoku.',
  },
  tr: {
    bannerText:
      'Uygulamanın çalışması için zorunlu çerezler kullanıyoruz. İzin verirseniz reklamlarımızı ölçmek için pazarlama çerezleri (Meta) de kullanırız.',
    accept: 'Kabul et',
    reject: 'Reddet',
    privacyLink: 'Gizlilik Politikası',
    marketingLabel: 'Pazarlama çerezleri',
    marketingDesc: 'Reklamlarımızı Meta Pikseli ile ölçmemizi sağlar.',
    mlLabel: 'Yapay zekâyı geliştirmeye yardım et',
    mlDesc: 'Sıçrama dedektörünü eğitmek için anonim ayak kesitleri (yüz olmadan) gönderir.',
  },
  ru: {
    bannerText:
      'Мы используем необходимые cookie для работы приложения. С вашего согласия мы также используем маркетинговые cookie (Meta), чтобы оценивать эффективность рекламы.',
    accept: 'Принять',
    reject: 'Отклонить',
    privacyLink: 'Политика конфиденциальности',
    marketingLabel: 'Маркетинговые cookie',
    marketingDesc: 'Позволяют оценивать рекламу с помощью Meta Pixel.',
    mlLabel: 'Помочь улучшить ИИ',
    mlDesc: 'Отправляет анонимные фрагменты изображения стоп (без лица) для обучения детектора прыжка.',
  },
  ja: {
    bannerText:
      'アプリの動作に必要なCookieを使用しています。同意いただいた場合に限り、広告効果の測定のためにマーケティングCookie（Meta）も使用します。',
    accept: '同意する',
    reject: '拒否する',
    privacyLink: 'プライバシーポリシー',
    marketingLabel: 'マーケティングCookie',
    marketingDesc: 'Metaピクセルで広告効果を測定します。',
    mlLabel: 'AIの改善に協力する',
    mlDesc: 'ジャンプ検出器の学習のため、匿名の足元切り抜き画像（顔なし）を送信します。',
  },
  ko: {
    bannerText:
      '앱 작동에 필요한 필수 쿠키를 사용합니다. 동의하시면 광고 성과 측정을 위해 마케팅 쿠키(Meta)도 사용합니다.',
    accept: '동의',
    reject: '거부',
    privacyLink: '개인정보 처리방침',
    marketingLabel: '마케팅 쿠키',
    marketingDesc: 'Meta 픽셀로 광고 성과를 측정합니다.',
    mlLabel: 'AI 개선에 참여하기',
    mlDesc: '점프 감지기 학습을 위해 익명의 발 부분 이미지 조각(얼굴 제외)을 전송합니다.',
  },
};

export function getConsentCopy(language: SupportedLanguage): ConsentCopy {
  return CONSENT_TRANSLATIONS[language] || CONSENT_TRANSLATIONS.en;
}
