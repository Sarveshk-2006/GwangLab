import React, { useEffect, useState } from 'react';
import { Image, ImageSourcePropType, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { COLORS, FONTS, RADII } from '../theme/tokens';
import { formatTimingShort } from '../utils/ingredientIntelligence';
import {
  getProductVisualMeta,
  ProductRoutineSlot,
  ProductVisualGroup,
  resolveProductVisualFallback,
} from '../utils/productIntelligence';

const GROUP_ASSETS: Record<ProductVisualGroup, ImageSourcePropType> = {
  cleansers: require('../../assets/images/products/cleansers.jpg'),
  'toners-essences': require('../../assets/images/products/toners-essences.jpg'),
  'serums-treatments': require('../../assets/images/products/serums-treatments.jpg'),
  moisturizers: require('../../assets/images/products/moisturizers.jpg'),
  sunscreens: require('../../assets/images/products/sunscreens.jpg'),
};

function ProductFallbackGlyph({ accent, size }: { accent: string; size: number }) {
  const iconSize = Math.max(24, Math.min(48, Math.round(size * 0.44)));
  return (
    <Svg width={iconSize} height={iconSize} viewBox="0 0 36 36" fill="none">
      <Circle cx="18" cy="18" r="16" fill={accent} fillOpacity={0.14} />
      <Rect x="14" y="8" width="8" height="4" rx="1.5" stroke={accent} strokeWidth={1.6} />
      <Rect x="11" y="13" width="14" height="16" rx="4" stroke={accent} strokeWidth={1.7} />
    </Svg>
  );
}

/**
 * Crisp product/texture preview with automatic remote -> bundled local -> SVG fallback.
 */
export function ProductVisual({
  visualGroup,
  category,
  imageUrl,
  imageAlt,
  routineSlot,
  spfRequired,
  size = 72,
  height,
  borderRadius = RADII.md,
  showSlotBadge = false,
  style,
}: {
  visualGroup?: ProductVisualGroup;
  category?: string;
  imageUrl?: string;
  imageAlt?: string;
  routineSlot?: ProductRoutineSlot;
  spfRequired?: boolean;
  size?: number;
  height?: number;
  borderRadius?: number;
  showSlotBadge?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const resolvedGroup = resolveProductVisualFallback(visualGroup, category);
  const meta = getProductVisualMeta(resolvedGroup);
  const [remoteFailed, setRemoteFailed] = useState(false);
  const [localFailed, setLocalFailed] = useState(false);

  useEffect(() => {
    setRemoteFailed(false);
    setLocalFailed(false);
  }, [imageUrl, resolvedGroup]);

  const useRemote = Boolean(imageUrl && imageUrl.trim().length > 0 && !remoteFailed);
  const finalHeight = height ?? size;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={imageAlt || `${meta.label} texture preview`}
      style={[
        styles.frame,
        {
          width: height ? '100%' : size,
          height: finalHeight,
          borderRadius,
          backgroundColor: meta.bg,
        },
        style,
      ]}
    >
      {useRemote ? (
        <Image
          source={{ uri: imageUrl }}
          style={styles.img}
          resizeMode="cover"
          onError={() => setRemoteFailed(true)}
        />
      ) : !localFailed ? (
        <Image
          source={GROUP_ASSETS[resolvedGroup]}
          style={styles.img}
          resizeMode="cover"
          onError={() => setLocalFailed(true)}
        />
      ) : (
        <View style={styles.fallbackWrap}>
          <ProductFallbackGlyph accent={meta.accent} size={Math.min(size, finalHeight)} />
          {finalHeight >= 110 ? (
            <Text style={[styles.fallbackText, { color: meta.accent }]}>{meta.label}</Text>
          ) : null}
        </View>
      )}

      {showSlotBadge && routineSlot ? (
        <View style={[styles.badgeRow, { pointerEvents: 'none' }]}>
          <View style={styles.slotPill}>
            <Text style={styles.slotText}>{formatTimingShort(routineSlot)}</Text>
          </View>
          {spfRequired ? (
            <View style={[styles.slotPill, styles.spfPill]}>
              <Text style={styles.spfText}>SPF</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
  },
  img: { width: '100%', height: '100%' },
  fallbackWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fallbackText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  badgeRow: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    gap: 5,
  },
  slotPill: {
    backgroundColor: 'rgba(255, 253, 251, 0.92)',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(73, 59, 61, 0.1)',
  },
  slotText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: COLORS.textPrimary,
    letterSpacing: 0.3,
  },
  spfPill: {
    backgroundColor: 'rgba(251, 232, 223, 0.94)',
    borderColor: 'rgba(198, 139, 89, 0.35)',
  },
  spfText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    color: '#8C5B32',
  },
});

