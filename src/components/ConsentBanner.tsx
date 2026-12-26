import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { getConsentCopy } from '../locales/consentTranslations';
import { getMarketingConsent, setMarketingConsent, subscribeConsent } from '../services/consent';
import { initMetaPixel } from '../services/metaPixel';
import { LegalDocumentModal } from './LegalDocumentModal';

/**
 * Compacto de propósito: no celular não pode cobrir o botão principal da tela inicial.
 * Aviso de cookies (GDPR/ePrivacy). Aparece até o usuário escolher.
 * "Aceitar" e "Recusar" têm o mesmo destaque, como exige o Garante italiano.
 * O Meta Pixel só é carregado depois de "Aceitar".
 */
export const ConsentBanner: React.FC = () => {
  const { language } = useApp();
  const copy = getConsentCopy(language);
  const [choice, setChoice] = useState(getMarketingConsent());
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  useEffect(() => subscribeConsent(() => setChoice(getMarketingConsent())), []);

  if (Platform.OS !== 'web' || choice !== null) return null;

  const decide = (granted: boolean) => {
    setMarketingConsent(granted);
    if (granted) initMetaPixel();
  };

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={styles.card}>
        <Text style={styles.text}>
          {copy.bannerText}{' '}
          <Text style={styles.link} onPress={() => setIsPrivacyOpen(true)}>
            {copy.privacyLink}
          </Text>
        </Text>
        <View style={styles.buttons}>
          <TouchableOpacity style={styles.btn} onPress={() => decide(false)} activeOpacity={0.85}>
            <Text style={styles.btnText}>{copy.reject}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={() => decide(true)} activeOpacity={0.85}>
            <Text style={styles.btnText}>{copy.accept}</Text>
          </TouchableOpacity>
        </View>
      </View>
      <LegalDocumentModal
        visible={isPrivacyOpen}
        initialTab="privacy"
        onClose={() => setIsPrivacyOpen(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 6,
    alignItems: 'center',
    zIndex: 9999,
  },
  // Faixa fina numa linha só (texto + botões ao lado), para não disputar o primeiro toque
  // com o vídeo da VSL. Aceitar e Recusar continuam com o mesmo destaque.
  card: {
    width: '100%',
    maxWidth: 560,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(24, 24, 27, 0.96)',
    borderColor: '#3F3F46',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 8,
  },
  text: {
    flex: 1,
    minWidth: 0,
    color: '#D4D4D8',
    fontSize: 11,
    lineHeight: 14,
  },
  link: {
    color: '#FFFFFF',
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  buttons: {
    flexDirection: 'row',
    gap: 6,
    flexShrink: 0,
  },
  btn: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: '#27272A',
    borderColor: '#52525B',
    borderWidth: 1,
    alignItems: 'center',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
