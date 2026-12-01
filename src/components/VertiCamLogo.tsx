import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';
import { VERTICAM_LOGO_BASE64, VERTICAM_LOGO_ASPECT_RATIO } from './verticam-logo-base64';

interface VertiCamLogoProps {
  size?: 'xs' | 'small' | 'medium' | 'large' | 'hero';
  showSubtitle?: boolean;
  style?: ViewStyle;
  variant?: 'image' | 'text' | 'badge';
}

export const VertiCamLogo: React.FC<VertiCamLogoProps> = ({
  size = 'large',
  style,
}) => {
  // Proporção oficial do logotipo transparente VertiCam (aspect ratio ~4.15)
  const heightBySize = {
    xs: 22,
    small: 30,
    medium: 42,
    large: 54,
    hero: 68,
  }[size];
  const dimensions = {
    height: heightBySize,
    width: Math.round(heightBySize * VERTICAM_LOGO_ASPECT_RATIO),
  };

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
