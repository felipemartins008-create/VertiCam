import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';
import {
  VERTICAM_LOGO_BASE64,
  VERTICAM_LOGO_ASPECT_RATIO,
  VERTICAM_WORDMARK_BASE64,
  VERTICAM_WORDMARK_ASPECT_RATIO,
} from './verticam-logo-base64';

interface VertiCamLogoProps {
  size?: 'xs' | 'small' | 'medium' | 'large' | 'hero';
  showSubtitle?: boolean;
  style?: ViewStyle;
  variant?: 'full' | 'wordmark' | 'image' | 'text' | 'badge';
}

export const VertiCamLogo: React.FC<VertiCamLogoProps> = ({
  size = 'large',
  style,
  variant = 'full',
}) => {
  const isWordmark = variant === 'wordmark';
  const ratio = isWordmark ? VERTICAM_WORDMARK_ASPECT_RATIO : VERTICAM_LOGO_ASPECT_RATIO;
  const sourceUri = isWordmark ? VERTICAM_WORDMARK_BASE64 : VERTICAM_LOGO_BASE64;

  // Proporção oficial do logotipo transparente VertiCam
  const heightBySize = {
    xs: 22,
    small: 30,
    medium: 42,
    large: 54,
    hero: 68,
  }[size];
  const dimensions = {
    height: heightBySize,
    width: Math.round(heightBySize * ratio),
  };

  return (
    <View style={[styles.container, style]}>
      <Image
        source={{ uri: sourceUri }}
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
