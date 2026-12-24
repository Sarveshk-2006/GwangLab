import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';
import { crossShadow, USE_NATIVE_DRIVER } from '../../theme/tokens';

/**
 * Smoothly fades and slides content in when mounted.
 */
export function FadeInSection({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 520,
        delay,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 520,
        delay,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}

/**
 * Interactive card that lifts slightly with a soft glow on hover (web) or press (native).
 */
export function HoverCard({
  children,
  onPress,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [hovered, setHovered] = useState(false);

  const hoverStyle: ViewStyle =
    hovered && Platform.OS === 'web'
      ? {
          transform: [{ translateY: -4 }],
          ...crossShadow({ color: '#C47791', opacity: 0.22, radius: 18, offsetY: 10, elevation: 5 }),
        }
      : {};

  const webTransition =
    Platform.OS === 'web'
      ? ({ transition: 'transform 220ms ease, box-shadow 220ms ease' } as unknown as ViewStyle)
      : undefined;

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={[webTransition, style, hoverStyle]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <Pressable
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[webTransition, style, hoverStyle]}
    >
      {children}
    </Pressable>
  );
}

/**
 * Interactive button wrapper with gentle scale-up on hover and press feedback.
 */
export function HoverScaleButton({
  children,
  onPress,
  accessibilityLabel,
  style,
}: {
  children: React.ReactNode;
  onPress: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [hovered, setHovered] = useState(false);

  const hoverStyle: ViewStyle =
    hovered && Platform.OS === 'web'
      ? {
          transform: [{ scale: 1.03 }],
          ...crossShadow({ color: '#A85D79', opacity: 0.28, radius: 14, offsetY: 6, elevation: 4 }),
        }
      : {};

  const webTransition =
    Platform.OS === 'web'
      ? ({
          transition: 'transform 180ms ease, box-shadow 180ms ease, opacity 180ms ease',
          cursor: 'pointer',
        } as unknown as ViewStyle)
      : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        webTransition,
        style,
        hoverStyle,
        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
      ]}
    >
      {children}
    </Pressable>
  );
}

/**
 * Gently floating container for decorative skincare badges/icons.
 */
export function FloatingElement({
  children,
  distance = 5,
  duration = 2800,
  style,
}: {
  children: React.ReactNode;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const ty = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(ty, {
          toValue: -distance,
          duration: duration / 2,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ty, {
          toValue: 0,
          duration: duration / 2,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [distance, duration, ty]);

  return <Animated.View style={[{ transform: [{ translateY: ty }] }, style]}>{children}</Animated.View>;
}
