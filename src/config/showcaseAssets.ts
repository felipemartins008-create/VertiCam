import { SupportedLanguage } from '../locales/appTranslations';

const SHOWCASE_PT = [
  require('../../assets/showcase-real-1-camera.png'),
  require('../../assets/showcase-real-2-home.png'),
  require('../../assets/showcase-real-3-eval.png'),
  require('../../assets/showcase-real-4-activation.png'),
  require('../../assets/showcase-real-5-tendon.png'),
];

const SHOWCASE_IT = [
  require('../../assets/showcase-it-1-camera.png'),
  require('../../assets/showcase-it-2-home.png'),
  require('../../assets/showcase-it-3-eval.png'),
  require('../../assets/showcase-it-4-activation.png'),
  require('../../assets/showcase-it-5-tendon.png'),
];

const SHOWCASE_BY_LANG: Partial<Record<SupportedLanguage, any[]>> = {
  pt: SHOWCASE_PT,
  it: SHOWCASE_IT,
};

export function getShowcasePhoneImages(language: SupportedLanguage): any[] {
  return SHOWCASE_BY_LANG[language] || SHOWCASE_IT;
}
