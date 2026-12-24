import React, { useEffect, useState } from 'react';
import { Image, ImageSourcePropType, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { COLORS, FONTS, RADII } from '../theme/tokens';
import {
  formatTimingShort,
  getVisualGroupMeta,
  IngredientVisualGroup,
  resolveVisualGroupFallback,
} from '../utils/ingredientIntelligence';

const GROUP_ASSETS: Record<IngredientVisualGroup, ImageSourcePropType> = {
  hydrators: require('../../assets/images/ingredients/hydrators.jpg'),
  'barrier-soothing': require('../../assets/images/ingredients/barrier-soothing.jpg'),
  'brightening-antioxidant': require('../../assets/images/ingredients/brightening-antioxidant.jpg'),
  'exfoliating-acids': require('../../assets/images/ingredients/exfoliating-acids.jpg'),
  'sebum-pore': require('../../assets/images/ingredients/sebum-pore.jpg'),
  'repair-actives': require('../../assets/images/ingredients/repair-actives.jpg'),
};

function FallbackGlyph({
  group,
  accent,
  size,
}: {
  group: IngredientVisualGroup;
  accent: string;
  size: number;
}) {
  const iconSize = Math.max(24, Math.min(48, Math.round(size * 0.42)));
  const meta = getVisualGroupMeta(group);
  return (
    <Svg width={iconSize} height={iconSize} viewBox="0 0 36 36" fill="none">
      <Circle cx="18" cy="18" r="16" fill={accent} fillOpacity={0.14} />
      {meta.glyph === 'droplet' ? (
        <Path
          d="M18 7.5C18 7.5 10.5 16 10.5 21.5a7.5 7.5 0 0 0 15 0C25.5 16 18 7.5 18 7.5Z"
          stroke={accent}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ) : meta.glyph === 'sparkles' ? (
        <Path
          d="M18 7l2.2 6.8L27 16l-6.8 2.2L18 25l-2.2-6.8L9 16l6.8-2.2L18 7Z"
          stroke={accent}
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
      ) : meta.glyph === 'moon' ? (
        <Path
          d="M22.5 23.2A8 8 0 1 1 14.8 10a6.5 6.5 0 0 0 7.7 13.2Z"
          stroke={accent}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <Path
          d="M11 24.5C11 16 16.5 10.5 25 10.5c0 8.5-5.5 14-14 14Zm0 0 8.5-8.5"
          stroke={accent}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}

/**
 * Displays a crisp ingredient studio visual with automatic remote -> bundled local -> SVG fallback.
 */
export function IngredientVisual({
  visualGroup,
  category,
  imageUrl,
  imageAlt,
  timing,
  spfRequired,
  size = 76,
  height,
  borderRadius = RADII.md,
  showTimingBadge = false,
  style,
}: {
  visualGroup?: IngredientVisualGroup;
  category?: string;
  imageUrl?: string;
  imageAlt?: string;
  timing?: 'AM' | 'PM' | 'both';
  spfRequired?: boolean;
  size?: number;
  height?: number;
  borderRadius?: number;
  showTimingBadge?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const resolvedGroup = resolveVisualGroupFallback(visualGroup, category);
  const meta = getVisualGroupMeta(resolvedGroup);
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
      accessibilityLabel={imageAlt || `${meta.label} skincare texture preview`}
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
          <FallbackGlyph group={resolvedGroup} accent={meta.accent} size={Math.min(size, finalHeight)} />
          {finalHeight >= 110 ? (
            <Text style={[styles.fallbackText, { color: meta.accent }]}>{meta.label}</Text>
          ) : null}
        </View>
      )}

      {showTimingBadge && timing ? (
        <View style={[styles.badgeRow, { pointerEvents: 'none' }]}>
          <View style={styles.timingPill}>
            <Text style={styles.timingText}>{formatTimingShort(timing)}</Text>
          </View>
          {spfRequired ? (
            <View style={[styles.timingPill, styles.spfPill]}>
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
  img: {
    width: '100%',
    height: '100%',
  },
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
  timingPill: {
    backgroundColor: 'rgba(255, 253, 251, 0.92)',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(73, 59, 61, 0.1)',
  },
  timingText: {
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

