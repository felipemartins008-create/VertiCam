import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';
import { VERTICAM_LOGO_BASE64 } from './verticam-logo-base64';

interface VertiCamLogoProps {
  size?: 'small' | 'medium' | 'large' | 'hero';
  showSubtitle?: boolean;
  style?: ViewStyle;
  variant?: 'image' | 'text' | 'badge';
}

export const VertiCamLogo: React.FC<VertiCamLogoProps> = ({
  size = 'large',
  style,
}) => {
  // Proporção do logotipo oficial transparente com chão: 631x215 (aspect ratio 2.9349)
  const dimensions = {
    small: { height: 34, width: 100 },
    medium: { height: 48, width: 141 },
    large: { height: 68, width: 200 },
    hero: { height: 88, width: 258 },
  }[size];

  return (
    <View style={[styles.container, style]}>
      <Image
        source={{ uri: VERTICAM_LOGO_BASE64 }}
        style={[
          styles.logoImage,
          { width: dimensions.width, height: dimensions.height },
        ]}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  logoImage: {
    backgroundColor: 'transparent',
  },
});
