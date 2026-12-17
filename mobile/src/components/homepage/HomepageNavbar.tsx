import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../theme/tokens';
import { GwangLabLogo } from './GwangLabLogo';
import { HoverScaleButton } from './Interactive';

interface NavItem {
  label: string;
  key: 'home' | 'scan' | 'routine' | 'products' | 'about';
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', key: 'home' },
  { label: 'Skin Analysis', key: 'scan' },
  { label: 'My Routine', key: 'routine' },
  { label: 'Products', key: 'products' },
  { label: 'About Us', key: 'about' },
];

export function HomepageNavbar({
  onScrollToSection,
}: {
  onScrollToSection?: (section: 'top' | 'why' | 'products' | 'footer') => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const isCompact = width < 440;
  const [menuOpen, setMenuOpen] = useState(false);

  function handleNavPress(key: NavItem['key']) {
    setMenuOpen(false);
    switch (key) {
      case 'home':
        if (onScrollToSection) {
          onScrollToSection('top');
        } else {
          router.push(user ? '/(tabs)/home' : '/welcome');
        }
        break;
      case 'scan':
        router.push('/(tabs)/scan');
        break;
      case 'routine':
        router.push('/(tabs)/routine');
        break;
      case 'products':
        if (user) {
          router.push('/products');
        } else if (onScrollToSection) {
          onScrollToSection('products');
        } else {
          router.push('/products');
        }
        break;
      case 'about':
        if (onScrollToSection) {
          onScrollToSection('why');
        } else {
          router.push('/legal');
        }
        break;
    }
  }

  return (
    <View style={styles.stickyShell}>
      <View style={styles.inner}>
        <Pressable
          onPress={() => handleNavPress('home')}
          accessibilityRole="button"
          accessibilityLabel="GwangLab Home"
        >
          <GwangLabLogo showTagline={!isCompact} compact={isCompact} />
        </Pressable>

        {isDesktop && (
          <View style={styles.navLinks}>
            {NAV_ITEMS.map((item) => (
              <NavLinkItem
                key={item.key}
                label={item.label}
                onPress={() => handleNavPress(item.key)}
              />
            ))}
          </View>
        )}

        <View style={styles.rightActions}>
          <IconNavButton
            icon="notifications-outline"
            label="Notifications & Reminders"
            onPress={() => router.push(user ? '/settings' : '/auth/login')}
          />
          <IconNavButton
            icon="person-outline"
            label="User Profile"
            onPress={() => router.push(user ? '/(tabs)/profile' : '/auth/login')}
          />

          {!isCompact && (
            <HoverScaleButton
              onPress={() => router.push(user ? '/(tabs)/home' : '/auth/register')}
              accessibilityLabel={user ? 'Open Dashboard' : 'Get Started'}
              style={styles.ctaBtn}
            >
              <Text style={styles.ctaText}>{user ? 'Dashboard' : 'Get Started'}</Text>
            </HoverScaleButton>
          )}

          {!isDesktop && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle navigation menu"
              onPress={() => setMenuOpen((o) => !o)}
              style={styles.menuBtn}
            >
              <Ionicons
                name={menuOpen ? 'close' : 'menu-outline'}
                size={22}
                color={COLORS.textPrimary}
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Mobile / Tablet Collapsible Menu */}
      {!isDesktop && menuOpen && (
        <View style={styles.mobileDrawer}>
          {NAV_ITEMS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => handleNavPress(item.key)}
              style={styles.mobileNavRow}
            >
              <Text style={styles.mobileNavText}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.deepAccent} />
            </Pressable>
          ))}
          {isCompact && (
            <HoverScaleButton
              onPress={() => {
                setMenuOpen(false);
                router.push(user ? '/(tabs)/home' : '/auth/register');
              }}
              style={[styles.ctaBtn, { alignSelf: 'stretch', alignItems: 'center', marginTop: 6 }]}
            >
              <Text style={styles.ctaText}>{user ? 'Open Dashboard' : 'Get Started'}</Text>
            </HoverScaleButton>
          )}
        </View>
      )}
    </View>
  );
}

function NavLinkItem({ label, onPress }: { label: string; onPress: () => void }) {
  const [hovered, setHovered] = useState(false);

  const webStyle =
    Platform.OS === 'web'
      ? ({ transition: 'color 180ms ease, transform 180ms ease', cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[webStyle, styles.navLinkWrap, hovered && { transform: [{ translateY: -1 }] }]}
    >
      <Text style={[styles.navLinkText, hovered && { color: COLORS.deepAccent }]}>{label}</Text>
      <View style={[styles.underline, hovered && styles.underlineActive]} />
    </Pressable>
  );
}

function IconNavButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.iconBtn,
        hovered && { backgroundColor: COLORS.blush, borderColor: COLORS.accent },
      ]}
    >
      <Ionicons name={icon} size={18} color={COLORS.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stickyShell: {
    backgroundColor: 'rgba(255, 249, 245, 0.94)',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    zIndex: 50,
    ...(Platform.OS === 'web'
      ? ({
          position: 'sticky',
          top: 0,
          backdropFilter: 'blur(12px)',
        } as unknown as ViewStyle)
      : {}),
  },
  inner: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  navLinkWrap: {
    paddingVertical: 4,
    alignItems: 'center',
  },
  navLinkText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  underline: {
    height: 2,
    width: 0,
    borderRadius: 1,
    backgroundColor: COLORS.deepAccent,
    marginTop: 2,
  },
  underlineActive: {
    width: '100%',
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtn: {
    backgroundColor: COLORS.deepAccent,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  ctaText: {
    fontFamily: FONTS.headingSemi,
    fontSize: 13,
    color: '#FFFFFF',
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.blushSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileDrawer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 4,
  },
  mobileNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  mobileNavText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
});
