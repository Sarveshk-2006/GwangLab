import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { COLORS, RADII, SPACING } from '../theme/tokens';

export const MOTION_MS = {
  fast: 150,
  base: 240,
  reveal: 320,
} as const;

/**
 * Subtle, reduced-motion-aware fade + lift entrance powered by Reanimated 3.
 * Emits zero `useNativeDriver` warnings on Web.
 */
export function MotionCardReveal({
  children,
  delay = 0,
  distance = 10,
  duration = MOTION_MS.base,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : distance);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration, easing: Easing.out(Easing.cubic) })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration, easing: Easing.out(Easing.cubic) })
    );
  }, [delay, duration, opacity, reduced, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[animStyle, style]}>{children}</Animated.View>;
}

/**
 * Subtle spring bounce when a routine step check-off or toggle changes state.
 */
export function MotionCheckBounce({
  active,
  children,
  style,
}: {
  active: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }
    scale.value = withSequence(
      withTiming(active ? 1.18 : 0.9, { duration: 100 }),
      withSpring(1, { damping: 12, stiffness: 260 })
    );
  }, [active, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[animStyle, style]}>{children}</Animated.View>;
}

/**
 * Calm warm-ivory/blush skeleton placeholder card while data loads.
 */
export function MotionSkeletonCard({
  lines = 3,
  height = 14,
}: {
  lines?: number;
  height?: number;
}) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0.65);

  useEffect(() => {
    if (reduced) {
      pulse.value = 0.7;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 680, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.45, { duration: 680, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  return (
    <View style={styles.skeletonCard}>
      <Animated.View style={[styles.skeletonTitle, animStyle]} />
      {Array.from({ length: lines }).map((_, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.skeletonLine,
            { height, width: idx === lines - 1 ? '62%' : '100%' },
            animStyle,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    padding: SPACING.md + 2,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  skeletonTitle: {
    height: 18,
    width: '46%',
    borderRadius: 9,
    backgroundColor: COLORS.blush,
  },
  skeletonLine: {
    borderRadius: 7,
    backgroundColor: COLORS.beige,
  },
});

