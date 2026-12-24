import React from 'react';
import { Image, ImageStyle, Platform, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../../theme/tokens';

const LOGO_SOURCE = require('../../../assets/images/gwanglab-logo.png');

export interface GwangLabLogoProps {
  showTagline?: boolean;
  compact?: boolean;
  showText?: boolean;
  width?: number;
  height?: number;
}

export function GwangLabLogo({
  showTagline = false,
  compact = false,
  showText = true,
  width,
  height,
}: GwangLabLogoProps) {
  const defaultSize = compact ? 30 : 38;
  const imgWidth = width ?? defaultSize;
  const imgHeight = height ?? defaultSize;

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.symbolRing,
          {
            width: imgWidth + 4,
            height: imgHeight + 4,
            borderRadius: (Math.min(imgWidth, imgHeight) + 4) / 2,
          },
        ]}
      >
        <Image
          source={LOGO_SOURCE}
          resizeMode="contain"
          accessibilityLabel="GwangLab Logo"
          style={[
            styles.symbol,
            { width: imgWidth, height: imgHeight, borderRadius: Math.min(imgWidth, imgHeight) / 2 },
            Platform.OS === 'web'
              ? ({ mixBlendMode: 'multiply' } as unknown as ImageStyle)
              : undefined,
          ]}
        />
      </View>
      {showText && (
        <View style={styles.textWrap}>
          <Text style={[styles.brand, compact && styles.brandCompact]} numberOfLines={1}>
            GwangLab
          </Text>
          {showTagline && (
            <Text style={styles.tagline} numberOfLines={1}>
              Korean Skin Analysis &amp; Personalized Routine
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  symbolRing: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.blushSoft,
    borderWidth: 1,
    borderColor: '#E5B8C6',
  },
  symbol: {
    flexShrink: 0,
  },
  textWrap: {
    justifyContent: 'center',
    flexShrink: 1,
  },
  brand: {
    fontFamily: FONTS.headingSemi,
    fontSize: 21,
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  brandCompact: {
    fontSize: 17,
  },
  tagline: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: -2,
  },
});
