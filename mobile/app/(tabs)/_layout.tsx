import { Ionicons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Tabs, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Image,
  ImageStyle,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GwangLabLogo } from '../../src/components/homepage/GwangLabLogo';
import { COLORS, crossShadow, FONTS, RADII } from '../../src/theme/tokens';
import { triggerSelectionHaptic } from '../../src/utils/haptics';

const LOGO_SOURCE = require('../../assets/images/gwanglab-logo.png');

const TAB_META: Record<
  string,
  { label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }
> = {
  home: { label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  routine: { label: 'Routine', icon: 'sunny-outline', activeIcon: 'sunny' },
  scan: { label: 'Scan', icon: 'scan', activeIcon: 'scan' },
  progress: { label: 'Progress', icon: 'trending-up-outline', activeIcon: 'trending-up' },
  profile: { label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
};

function BrandHeaderTitle({ pageLabel }: { pageLabel?: string }) {
  return (
    <View style={styles.brandHeader}>
      <GwangLabLogo compact showText />
      {pageLabel ? (
        <View style={styles.pagePill}>
          <Text style={styles.pagePillText}>{pageLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Custom sleek bottom navigation bar:
 * - Mathematically impossible for center Scan circle to overlap "Scan" label (vertical flex stack + explicit gap)
 * - Clean rounded floating pill on wide/web viewports (>= 720px), full-width warm ivory bar on narrow mobile
 */
function GwangLabTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  return (
    <View
      style={[
        styles.barOuter,
        isWide && styles.barOuterWide,
        { paddingBottom: Math.max(8, insets.bottom) },
      ]}
    >
      <View style={[styles.barInner, isWide && styles.barInnerWide]}>
        {state.routes.map((route, idx) => {
          const isFocused = state.index === idx;
          const meta = TAB_META[route.name] || {
            label: route.name,
            icon: 'ellipse-outline' as const,
            activeIcon: 'ellipse' as const,
          };
          const isScan = route.name === 'scan';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              triggerSelectionHaptic();
              navigation.navigate(route.name);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={meta.label}
              onPress={onPress}
              style={({ pressed }) => [
                styles.tabItem,
                pressed && { opacity: 0.78 },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as Record<string, unknown>) : undefined,
              ]}
            >
              {isScan ? (
                <View style={[styles.scanCircle, isFocused && styles.scanCircleActive]}>
                  <Ionicons name="scan" size={20} color="#FFFFFF" />
                </View>
              ) : (
                <View style={[styles.iconSlot, isFocused && styles.iconSlotActive]}>
                  <Ionicons
                    name={isFocused ? meta.activeIcon : meta.icon}
                    size={21}
                    color={isFocused ? COLORS.deepAccent : COLORS.textSecondary}
                  />
                </View>
              )}
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  isFocused && styles.tabLabelActive,
                  isScan && styles.tabLabelScan,
                ]}
              >
                {meta.label}
              </Text>
              {!isScan && isFocused ? <View style={styles.activeDot} /> : <View style={styles.dotSpacer} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function FloatingAiLogoButton() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const [hovered, setHovered] = useState(false);

  const bottomOffset = isWide
    ? Math.max(96, insets.bottom + 92)
    : Math.max(88, insets.bottom + 82);
  const rightOffset = isWide ? 24 : 20;

  return (
    <View
      style={[
        styles.fabAnchor,
        { bottom: bottomOffset, right: rightOffset, pointerEvents: 'box-none' },
      ]}
    >
      {Platform.OS === 'web' && hovered ? (
        <View style={[styles.fabTooltip, { pointerEvents: 'none' }]}>
          <Text style={styles.fabTooltipText}>Ask GwangLab AI</Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => {
          triggerSelectionHaptic();
          router.push('/chat');
        }}
        onHoverIn={Platform.OS === 'web' ? () => setHovered(true) : undefined}
        onHoverOut={Platform.OS === 'web' ? () => setHovered(false) : undefined}
        onFocus={Platform.OS === 'web' ? () => setHovered(true) : undefined}
        onBlur={Platform.OS === 'web' ? () => setHovered(false) : undefined}
        accessibilityRole="button"
        accessibilityLabel="Ask GwangLab AI"
        accessibilityHint="Opens the GwangLab AI skincare guide"
        style={({ pressed }) => [
          styles.fabCircle,
          Platform.OS === 'web'
            ? ({
                transition: 'transform 180ms ease, box-shadow 180ms ease',
                cursor: 'pointer',
              } as unknown as ViewStyle)
            : undefined,
          hovered && Platform.OS === 'web' ? styles.fabCircleHover : undefined,
          pressed ? styles.fabCirclePressed : undefined,
        ]}
      >
        <Image
          source={LOGO_SOURCE}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
          style={[
            styles.fabLogoImg,
            Platform.OS === 'web'
              ? ({ mixBlendMode: 'multiply' } as unknown as ImageStyle)
              : undefined,
          ]}
        />
        <View style={[styles.fabSparkBadge, { pointerEvents: 'none' }]}>
          <Ionicons name="sparkles" size={10} color={COLORS.aiText} />
        </View>
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <View style={styles.rootShell}>
      <Tabs
        tabBar={(props) => <GwangLabTabBar {...props} />}
        screenOptions={{
          headerStyle: {
            backgroundColor: COLORS.background,
            borderBottomWidth: 1,
            borderBottomColor: '#EFE3DA',
          },
          headerTintColor: COLORS.textPrimary,
          headerShadowVisible: false,
          headerTitleAlign: 'left',
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: 'Home',
            headerTitle: () => <BrandHeaderTitle />,
          }}
        />
        <Tabs.Screen
          name="routine"
          options={{
            title: 'Routine',
            headerTitle: () => <BrandHeaderTitle pageLabel="Routine" />,
          }}
        />
        <Tabs.Screen
          name="scan"
          options={{
            title: 'Scan',
            headerTitle: () => <BrandHeaderTitle pageLabel="Scan" />,
          }}
        />
        <Tabs.Screen
          name="progress"
          options={{
            title: 'Progress',
            headerTitle: () => <BrandHeaderTitle pageLabel="Progress" />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            headerTitle: () => <BrandHeaderTitle pageLabel="Profile" />,
          }}
        />
      </Tabs>

      <FloatingAiLogoButton />
    </View>
  );
}

const styles = StyleSheet.create({
  rootShell: {
    flex: 1,
    backgroundColor: COLORS.background,
    position: 'relative',
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 260,
  },
  pagePill: {
    backgroundColor: COLORS.blushSoft,
    borderWidth: 1,
    borderColor: '#EBD1DA',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pagePillText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.deepAccent,
  },
  barOuter: {
    backgroundColor: COLORS.ivory,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  barOuterWide: {
    backgroundColor: COLORS.background,
    borderTopWidth: 0,
    alignItems: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  barInner: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    width: '100%',
  },
  barInnerWide: {
    maxWidth: 620,
    backgroundColor: COLORS.ivory,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: '#EED6DF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    ...crossShadow({ color: '#C47791', opacity: 0.14, radius: 14, offsetY: 4, elevation: 4 }),
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 4,
    paddingBottom: 3,
    minHeight: 58,
  },
  iconSlot: {
    width: 40,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSlotActive: {
    backgroundColor: COLORS.blushSoft,
  },
  scanCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginBottom: 2,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.28, radius: 8, offsetY: 3, elevation: 4 }),
  },
  scanCircleActive: {
    backgroundColor: COLORS.deepAccent,
  },
  tabLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 10.5,
    color: COLORS.textSecondary,
    lineHeight: 14,
  },
  tabLabelActive: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.deepAccent,
  },
  tabLabelScan: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.textPrimary,
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.deepAccent,
  },
  dotSpacer: {
    width: 4,
    height: 4,
  },
  fabAnchor: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 40,
  },
  fabTooltip: {
    backgroundColor: COLORS.textPrimary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    ...crossShadow({ color: '#493B3D', opacity: 0.16, radius: 10, offsetY: 3, elevation: 4 }),
  },
  fabTooltipText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11.5,
    color: COLORS.ivory,
  },
  fabCircle: {
    width: 54,
    height: 54,
    borderRadius: 999,
    backgroundColor: COLORS.ivory,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.24, radius: 14, offsetY: 5, elevation: 6 }),
  },
  fabCircleHover: {
    transform: [{ scale: 1.06 }],
    borderColor: COLORS.deepAccent,
    ...crossShadow({ color: COLORS.deepAccent, opacity: 0.34, radius: 18, offsetY: 7, elevation: 8 }),
  },
  fabCirclePressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.92,
  },
  fabLogoImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  fabSparkBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: COLORS.aiAccent,
    borderWidth: 1.5,
    borderColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
