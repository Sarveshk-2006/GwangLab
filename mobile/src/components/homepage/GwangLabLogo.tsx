import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../../theme/tokens';

export function GwangLabLogo({
  showTagline = false,
  compact = false,
}: {
  showTagline?: boolean;
  compact?: boolean;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={[styles.brand, compact && styles.brandCompact]}>GwangLab</Text>
      {showTagline && (
        <Text style={styles.tagline} numberOfLines={1}>
          Korean Skin Analysis &amp; Personalized Routine
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    justifyContent: 'center',
  },
  brand: {
    fontFamily: FONTS.headingSemi,
    fontSize: 22,
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  brandCompact: {
    fontSize: 19,
  },
  tagline: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: -2,
  },
});
