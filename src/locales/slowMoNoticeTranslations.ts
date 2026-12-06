import { SupportedLanguage } from './appTranslations';

export interface SlowMoNoticeCopy {
  correctedTitle: string;
  correctedBody: string;
  uncertainTitle: string;
  uncertainBody: string;
}

export const SLOWMO_NOTICE_TRANSLATIONS: Record<SupportedLanguage, SlowMoNoticeCopy> = {
  pt: {
    correctedTitle: 'Velocidade do vídeo ajustada',
    correctedBody:
      'Pela física do salto, identificamos que a câmera lenta deste vídeo é diferente da opção escolhida. O cálculo já foi corrigido automaticamente.',
    uncertainTitle: 'Confira a velocidade do vídeo',
    uncertainBody:
      'Não conseguimos confirmar se o vídeo está em câmera lenta. Verifique se escolheu a opção certa ou grave de novo com o celular apoiado, parado, e o corpo inteiro no quadro.',
  },
  it: {
    correctedTitle: 'Velocità del video corretta',
    correctedBody:
      'Dalla fisica del salto abbiamo rilevato che il rallentatore di questo video è diverso dall’opzione scelta. Il calcolo è già stato corretto automaticamente.',
    uncertainTitle: 'Controlla la velocità del video',
    uncertainBody:
      'Non siamo riusciti a confermare se il video è al rallentatore. Verifica di aver scelto l’opzione giusta oppure registra di nuovo con il telefono appoggiato, fermo, e il corpo intero nell’inquadratura.',
  },
  en: {
    correctedTitle: 'Video speed adjusted',
    correctedBody:
      'From the physics of the jump, we detected that this video’s slow motion is different from the option you chose. The calculation has already been corrected automatically.',
    uncertainTitle: 'Check the video speed',
    uncertainBody:
      'We couldn’t confirm whether this video is in slow motion. Check that you picked the right option, or record again with the phone resting still and your whole body in frame.',
  },
  es: {
    correctedTitle: 'Velocidad del vídeo ajustada',
    correctedBody:
      'Por la física del salto, detectamos que la cámara lenta de este vídeo es distinta de la opción elegida. El cálculo ya se corrigió automáticamente.',
    uncertainTitle: 'Revisa la velocidad del vídeo',
    uncertainBody:
      'No pudimos confirmar si el vídeo está en cámara lenta. Comprueba que elegiste la opción correcta o graba de nuevo con el móvil apoyado, quieto, y el cuerpo entero en el encuadre.',
  },
  fr: {
    correctedTitle: 'Vitesse de la vidéo ajustée',
    correctedBody:
      'D’après la physique du saut, le ralenti de cette vidéo est différent de l’option choisie. Le calcul a déjà été corrigé automatiquement.',
    uncertainTitle: 'Vérifiez la vitesse de la vidéo',
    uncertainBody:
      'Nous n’avons pas pu confirmer si la vidéo est au ralenti. Vérifiez l’option choisie ou filmez à nouveau avec le téléphone posé, immobile, et le corps entier dans le cadre.',
  },
  de: {
    correctedTitle: 'Videogeschwindigkeit angepasst',
    correctedBody:
      'Anhand der Sprungphysik haben wir erkannt, dass die Zeitlupe dieses Videos nicht der gewählten Option entspricht. Die Berechnung wurde bereits automatisch korrigiert.',
    uncertainTitle: 'Videogeschwindigkeit prüfen',
    uncertainBody:
      'Wir konnten nicht bestätigen, ob das Video in Zeitlupe ist. Prüfen Sie die gewählte Option oder filmen Sie erneut mit abgestelltem, ruhigem Handy und dem ganzen Körper im Bild.',
  },
  pl: {
    correctedTitle: 'Prędkość wideo poprawiona',
    correctedBody:
      'Na podstawie fizyki skoku wykryliśmy, że zwolnione tempo tego nagrania różni się od wybranej opcji. Obliczenia zostały już automatycznie poprawione.',
    uncertainTitle: 'Sprawdź prędkość wideo',
    uncertainBody:
      'Nie udało się potwierdzić, czy nagranie jest w zwolnionym tempie. Sprawdź wybraną opcję lub nagraj ponownie z telefonem opartym, nieruchomym, z całą sylwetką w kadrze.',
  },
  tr: {
    correctedTitle: 'Video hızı düzeltildi',
    correctedBody:
      'Sıçramanın fiziğine göre bu videonun ağır çekimi seçtiğin seçenekten farklı. Hesaplama otomatik olarak düzeltildi.',
    uncertainTitle: 'Video hızını kontrol et',
    uncertainBody:
      'Videonun ağır çekim olup olmadığını doğrulayamadık. Doğru seçeneği seçtiğini kontrol et ya da telefonu sabit bir yere koyup tüm vücudun kadrajda olacak şekilde yeniden çek.',
  },
  ru: {
    correctedTitle: 'Скорость видео исправлена',
    correctedBody:
      'По физике прыжка мы определили, что замедление этого видео отличается от выбранного варианта. Расчёт уже исправлен автоматически.',
    uncertainTitle: 'Проверьте скорость видео',
    uncertainBody:
      'Не удалось подтвердить, снято ли видео в замедленной съёмке. Проверьте выбранный вариант или снимите заново: телефон неподвижно на опоре, всё тело в кадре.',
  },
  ja: {
    correctedTitle: '動画の速度を補正しました',
    correctedBody:
      'ジャンプの物理から、この動画のスローモーションが選択した設定と異なることを検出しました。計算は自動的に補正済みです。',
    uncertainTitle: '動画の速度を確認してください',
    uncertainBody:
      'この動画がスローモーションかどうかを確認できませんでした。選択した設定が正しいか確認するか、スマートフォンを固定し全身が映るようにして撮り直してください。',
  },
  ko: {
    correctedTitle: '영상 속도를 보정했습니다',
    correctedBody:
      '점프의 물리 법칙으로 이 영상의 슬로모션이 선택한 옵션과 다르다는 것을 확인했습니다. 계산은 이미 자동으로 보정되었습니다.',
    uncertainTitle: '영상 속도를 확인하세요',
    uncertainBody:
      '이 영상이 슬로모션인지 확인할 수 없었습니다. 올바른 옵션을 선택했는지 확인하거나, 휴대폰을 고정하고 전신이 화면에 들어오게 다시 촬영하세요.',
  },
};

export function getSlowMoNoticeCopy(language: SupportedLanguage): SlowMoNoticeCopy {
  return SLOWMO_NOTICE_TRANSLATIONS[language] || SLOWMO_NOTICE_TRANSLATIONS.en;
}
