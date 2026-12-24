import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS, crossShadow, FONTS, RADII, SPACING, USE_NATIVE_DRIVER } from '../theme/tokens';

function useSpringScale(scaleTo = 0.965) {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn = () => {
    Animated.spring(scale, {
      toValue: scaleTo,
      friction: 7,
      tension: 210,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };
  const onPressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 6,
      tension: 180,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };
  return { scale, onPressIn, onPressOut };
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { scale, onPressIn, onPressOut } = useSpringScale(0.968);
  const isDisabled = Boolean(disabled || loading);
  const flat = StyleSheet.flatten(style) || {};
  const wrapperStyle: ViewStyle = {
    flex: flat.flex,
    flexGrow: flat.flexGrow,
    flexShrink: flat.flexShrink,
    alignSelf: flat.alignSelf,
    marginTop: flat.marginTop,
    marginBottom: flat.marginBottom,
    width: flat.width,
  };
  const {
    flex: _f,
    flexGrow: _fg,
    flexShrink: _fs,
    alignSelf: _as,
    marginTop: _mt,
    marginBottom: _mb,
    width: _w,
    ...innerStyle
  } = flat;

  return (
    <Animated.View style={[wrapperStyle, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
        onPress={onPress}
        onPressIn={isDisabled ? undefined : onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        android_ripple={{ color: 'rgba(255,255,255,0.22)' }}
        style={({ pressed }) => [
          styles.primaryBtn,
          isDisabled && styles.btnDisabled,
          pressed && Platform.OS === 'ios' && styles.btnPressed,
          Platform.OS === 'web' && !isDisabled
            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
            : undefined,
          innerStyle,
        ]}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryBtnText}>{title}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function SecondaryButton({
  title,
  onPress,
  disabled,
  style,
  textStyle,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { scale, onPressIn, onPressOut } = useSpringScale(0.97);
  const flat = StyleSheet.flatten(style) || {};
  const wrapperStyle: ViewStyle = {
    flex: flat.flex,
    flexGrow: flat.flexGrow,
    flexShrink: flat.flexShrink,
    alignSelf: flat.alignSelf,
    marginTop: flat.marginTop,
    marginBottom: flat.marginBottom,
    width: flat.width,
  };
  const {
    flex: _f,
    flexGrow: _fg,
    flexShrink: _fs,
    alignSelf: _as,
    marginTop: _mt,
    marginBottom: _mb,
    width: _w,
    ...innerStyle
  } = flat;

  return (
    <Animated.View style={[wrapperStyle, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: Boolean(disabled) }}
        onPress={onPress}
        onPressIn={disabled ? undefined : onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        android_ripple={{ color: 'rgba(168,93,121,0.14)' }}
        style={({ pressed }) => [
          styles.secondaryBtn,
          disabled && styles.btnDisabled,
          pressed && Platform.OS === 'ios' && styles.btnPressed,
          Platform.OS === 'web' && !disabled
            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
            : undefined,
          innerStyle,
        ]}
      >
        <Text style={[styles.secondaryBtnText, textStyle]}>{title}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const { scale, onPressIn, onPressOut } = useSpringScale(0.95);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={onPress}
        onPressIn={onPress ? onPressIn : undefined}
        onPressOut={onPressOut}
        android_ripple={{ color: 'rgba(196,119,145,0.18)' }}
        style={[
          styles.chip,
          selected && styles.chipSelected,
          Platform.OS === 'web' && onPress
            ? ({ cursor: 'pointer' } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <View style={styles.centerState}>
      <ActivityIndicator size="large" color={COLORS.deepAccent} />
      <Text style={styles.stateText}>{message}</Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card style={styles.errorCard}>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry && <SecondaryButton title="Try Again" onPress={onRetry} style={{ marginTop: 10 }} />}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDesc}>{description}</Text>
      {actionLabel && onAction && (
        <PrimaryButton title={actionLabel} onPress={onAction} style={{ marginTop: 14 }} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    padding: SPACING.md + 2,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...crossShadow({ color: '#C47791', opacity: 0.06, radius: 10, offsetY: 3, elevation: 1 }),
  },
  primaryBtn: {
    backgroundColor: COLORS.deepAccent,
    borderRadius: RADII.pill,
    paddingVertical: 14,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    overflow: 'hidden',
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.22, radius: 8, offsetY: 4, elevation: 3 }),
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
  },
  secondaryBtn: {
    backgroundColor: COLORS.blush,
    borderRadius: RADII.pill,
    paddingVertical: 13,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    overflow: 'hidden',
  },
  secondaryBtnText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bodySemi,
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnPressed: {
    opacity: 0.85,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.beige,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 36,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  chipSelected: {
    backgroundColor: COLORS.blush,
    borderColor: COLORS.deepAccent,
  },
  chipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  chipTextSelected: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bodySemi,
  },
  centerState: {
    padding: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  stateText: {
    fontFamily: FONTS.body,
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  errorCard: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.danger,
  },
  errorTitle: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.danger,
    fontSize: 15,
    marginBottom: 4,
  },
  errorText: {
    fontFamily: FONTS.body,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
  },
  emptyTitle: {
    fontFamily: FONTS.headingSemi,
    fontSize: 18,
    color: COLORS.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyDesc: {
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
