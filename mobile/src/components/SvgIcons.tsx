import React, { useEffect, useRef } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLORS, crossShadow, FONTS, RADII, USE_NATIVE_DRIVER } from '../theme/tokens';

export type SvgIconName =
  | 'scan'
  | 'flower'
  | 'shield'
  | 'person'
  | 'mail'
  | 'lock'
  | 'eye'
  | 'eyeOff'
  | 'check'
  | 'alert'
  | 'info'
  | 'key'
  | 'sparkles';

/**
 * Font-free vector icons rendered via react-native-svg.
 * Guarantees crisp rendering on Android even before/if icon fonts finish loading.
 */
export function SvgIcon({
  name,
  size = 18,
  color = COLORS.deepAccent,
  strokeWidth = 1.9,
}: {
  name: SvgIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  switch (name) {
    case 'scan':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M5 12h14"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'flower':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="2.6" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M12 4.5c1.8 0 3 1.5 2.4 3.4M19.5 12c0 1.8-1.5 3-3.4 2.4M12 19.5c-1.8 0-3-1.5-2.4-3.4M4.5 12c0-1.8 1.5-3 3.4-2.4M17.3 6.7c1.2 1.2.9 3.2-.8 3.9M17.3 17.3c-1.2 1.2-3.2.9-3.9-.8M6.7 17.3c-1.2-1.2-.9-3.2.8-3.9M6.7 6.7c1.2-1.2 3.2-.9 3.9.8"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'shield':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3 5 6v5.2c0 4.6 3 8.6 7 9.8 4-1.2 7-5.2 7-9.8V6l-7-3Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <Path
            d="m9 12 2.1 2.1L15.3 10"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'person':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="8.2" r="3.8" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M4.8 19.4c1.2-3.2 4-4.9 7.2-4.9s6 1.7 7.2 4.9"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'mail':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x="3.5"
            y="5.5"
            width="17"
            height="13"
            rx="2.5"
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="m4.5 7 7.5 5.6L19.5 7"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'lock':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x="5"
            y="11"
            width="14"
            height="9.5"
            rx="2.5"
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M8.2 11V8.3a3.8 3.8 0 0 1 7.6 0V11"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Circle cx="12" cy="15.7" r="1.2" fill={color} />
        </Svg>
      );
    case 'eye':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M2.5 12s3.5-6.2 9.5-6.2S21.5 12 21.5 12s-3.5 6.2-9.5 6.2S2.5 12 2.5 12Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <Circle cx="12" cy="12" r="2.8" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case 'eyeOff':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3.5 3.5 20.5 20.5M9.9 9.9a3 3 0 0 0 4.2 4.2"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Path
            d="M6.4 6.6C4.1 8.2 2.5 12 2.5 12s3.5 6.2 9.5 6.2c1.8 0 3.4-.5 4.7-1.2M10.4 5.9A9 9 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a16.8 16.8 0 0 1-2.5 3.4"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'check':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="m5 12.6 4.4 4.4L19 7.5"
            stroke={color}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'alert':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={strokeWidth} />
          <Path d="M12 7.5v5.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Circle cx="12" cy="16.4" r="1.1" fill={color} />
        </Svg>
      );
    case 'info':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={strokeWidth} />
          <Path d="M12 11v5.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Circle cx="12" cy="7.9" r="1.1" fill={color} />
        </Svg>
      );
    case 'key':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="8.5" cy="12" r="4" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M12.5 12H21M18 12v3M20.5 12v2.2"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'sparkles':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3.5 13.7 8.8 19 10.5l-5.3 1.7L12 17.5l-1.7-5.3L5 10.5l5.3-1.7L12 3.5Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <Path
            d="M18.5 16.5v3M17 18h3"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}

/**
 * Crisp, font-free rounded checkbox with animated rose fill and white SVG checkmark.
 */
export function RoseCheckbox({
  checked,
  onToggle,
  hasError = false,
  accessibilityLabel,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  hasError?: boolean;
  accessibilityLabel: string;
  children?: React.ReactNode;
}) {
  const scale = useRef(new Animated.Value(checked ? 1 : 0.65)).current;
  const checkOpacity = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: checked ? 1 : 0.65,
        friction: 6,
        tension: 180,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(checkOpacity, {
        toValue: checked ? 1 : 0,
        duration: 140,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [checkOpacity, checked, scale]);

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.checkboxRow,
        pressed && { opacity: 0.85 },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined,
      ]}
    >
      <View
        style={[
          styles.checkboxBox,
          checked && styles.checkboxBoxChecked,
          hasError && !checked && styles.checkboxBoxError,
        ]}
      >
        <Animated.View
          style={{
            opacity: checkOpacity,
            transform: [{ scale }],
          }}
        >
          <SvgIcon name="check" size={14} color="#FFFFFF" />
        </Animated.View>
      </View>
      {children ? <View style={{ flex: 1 }}>{children}</View> : null}
    </Pressable>
  );
}

/**
 * Segmented toggle with a smooth sliding pill indicator using native-driver Animated.spring.
 */
export function SlidingModeToggle({
  activeIndex,
  labels,
  onSelect,
}: {
  activeIndex: 0 | 1;
  labels: [string, string];
  onSelect: (index: 0 | 1) => void;
}) {
  const slideX = useRef(new Animated.Value(activeIndex)).current;
  const [innerWidth, setInnerWidth] = React.useState(0);

  useEffect(() => {
    Animated.spring(slideX, {
      toValue: activeIndex,
      friction: 8,
      tension: 140,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeIndex, slideX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width - 8;
    if (w > 0 && Math.abs(w - innerWidth) > 1) {
      setInnerWidth(w);
    }
  };

  const pillWidth = innerWidth / 2;
  const translateX = slideX.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(0, pillWidth)],
  });

  return (
    <View style={styles.toggleTrack} onLayout={handleLayout}>
      {pillWidth > 0 ? (
        <Animated.View
          style={[
            styles.toggleIndicator,
            {
              width: pillWidth,
              transform: [{ translateX }],
              pointerEvents: 'none',
            },
          ]}
        />
      ) : null}
      {labels.map((label, idx) => {
        const isActive = activeIndex === idx;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelect(idx as 0 | 1)}
            style={[
              styles.toggleTab,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as unknown as ViewStyle) : undefined,
            ]}
          >
            <Text style={[styles.toggleLabel, isActive && styles.toggleLabelActive]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Reusable spring press-scale wrapper (uses built-in Animated, zero extra native deps).
 */
export function SpringPressable({
  children,
  onPress,
  disabled,
  accessibilityLabel,
  accessibilityRole = 'button',
  scaleTo = 0.965,
  style,
  hitSlop,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link';
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      friction: 7,
      tension: 200,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        disabled={disabled}
        hitSlop={hitSlop}
        onPressIn={() => !disabled && animateTo(scaleTo)}
        onPressOut={() => animateTo(1)}
        style={[
          style,
          Platform.OS === 'web' && !disabled
            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    minHeight: 44,
    paddingVertical: 4,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.8,
    borderColor: '#B89FA6',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxBoxChecked: {
    backgroundColor: COLORS.deepAccent,
    borderColor: COLORS.deepAccent,
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.28, radius: 5, offsetY: 2, elevation: 2 }),
  },
  checkboxBoxError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
  },
  toggleTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.blushSoft,
    borderRadius: RADII.pill,
    padding: 4,
    position: 'relative',
    borderWidth: 1,
    borderColor: '#F0D9E1',
  },
  toggleIndicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    ...crossShadow({ color: '#C47791', opacity: 0.16, radius: 6, offsetY: 2, elevation: 2 }),
  },
  toggleTab: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    zIndex: 1,
  },
  toggleLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  toggleLabelActive: {
    fontFamily: FONTS.headingSemi,
    color: COLORS.textPrimary,
  },
});

