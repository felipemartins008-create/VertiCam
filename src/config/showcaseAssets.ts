import { SupportedLanguage } from '../locales/appTranslations';

const SHOWCASE_PT = [
  require('../../assets/showcase-real-1-camera.webp'),
  require('../../assets/showcase-real-2-home.webp'),
  require('../../assets/showcase-real-3-eval.webp'),
  require('../../assets/showcase-real-4-activation.webp'),
  require('../../assets/showcase-real-5-tendon.webp'),
];

const SHOWCASE_IT = [
  require('../../assets/showcase-it-1-camera.webp'),
  require('../../assets/showcase-it-2-home.webp'),
  require('../../assets/showcase-it-3-eval.webp'),
  require('../../assets/showcase-it-4-activation.webp'),
  require('../../assets/showcase-it-5-tendon.webp'),
];

const SHOWCASE_EN = [
  require('../../assets/showcase-en-1-camera.webp'),
  require('../../assets/showcase-en-2-home.webp'),
  require('../../assets/showcase-en-3-eval.webp'),
  require('../../assets/showcase-en-4-activation.webp'),
  require('../../assets/showcase-en-5-tendon.webp'),
];

const SHOWCASE_BY_LANG: Partial<Record<SupportedLanguage, any[]>> = {
  pt: SHOWCASE_PT,
  it: SHOWCASE_IT,
  en: SHOWCASE_EN,
};

export function getShowcasePhoneImages(language: SupportedLanguage): any[] {
  return SHOWCASE_BY_LANG[language] || SHOWCASE_EN;
}
