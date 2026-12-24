import { Platform, ViewStyle } from 'react-native';

export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Cross-platform elevation helper: emits `boxShadow` on Web (zero deprecated shadow* warnings)
 * and native shadow* + elevation props on iOS/Android.
 */
export function crossShadow({
  color = '#C47791',
  opacity = 0.16,
  radius = 12,
  offsetY = 4,
  elevation = 3,
}: {
  color?: string;
  opacity?: number;
  radius?: number;
  offsetY?: number;
  elevation?: number;
} = {}): ViewStyle {
  if (Platform.OS === 'web') {
    const clean = color.replace('#', '');
    const r = clean.length === 6 ? parseInt(clean.slice(0, 2), 16) : 196;
    const g = clean.length === 6 ? parseInt(clean.slice(2, 4), 16) : 119;
    const b = clean.length === 6 ? parseInt(clean.slice(4, 6), 16) : 145;
    return {
      boxShadow: `0px ${offsetY}px ${radius}px rgba(${r}, ${g}, ${b}, ${opacity})`,
    } as unknown as ViewStyle;
  }
  return {
    shadowColor: color,
    shadowOpacity: opacity,
    shadowRadius: radius,
    shadowOffset: { width: 0, height: offsetY },
    elevation,
  };
}

export const COLORS = {
  background: '#FFF9F5',
  ivory: '#FFFDFB',
  surface: '#FFFFFF',
  blush: '#F5DCE3',
  blushSoft: '#FCEEF2',
  peach: '#FBE8DF',
  accent: '#C47791',
  deepAccent: '#A85D79',
  beige: '#EDE1D5',
  textPrimary: '#493B3D',
  textSecondary: '#75676A',
  success: '#A9B9A1',
  successText: '#3E5238',
  aiAccent: '#DDD4E8',
  aiText: '#4B3E5E',
  border: '#E9DDD3',
  danger: '#B8545A',
  dangerBg: '#FBECEE',
  warning: '#C68B59',
  warningBg: '#FDF4EC',
} as const;

export const FONTS = {
  heading: 'Poppins_700Bold',
  headingSemi: 'Poppins_600SemiBold',
  headingMedium: 'Poppins_500Medium',
  editorial: 'PlayfairDisplay_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
} as const;

export const RADII = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
} as const;
