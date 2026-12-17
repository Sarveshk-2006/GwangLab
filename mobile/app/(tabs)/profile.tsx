import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, SecondaryButton } from '../../src/components/UI';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS, FONTS, SPACING } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, skinProfile, signOut } = useAuth();

  async function handleLogout() {
    await signOut();
    router.replace('/welcome');
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <Card style={styles.profileCard}>
        <Text style={styles.name}>{user?.name || 'GwangLab User'}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <Text style={styles.meta}>
          Skin Type: {skinProfile?.skinType || 'Not set'} • Sensitivities:{' '}
          {skinProfile?.sensitivities?.length
            ? skinProfile.sensitivities.join(', ')
            : 'None listed'}
        </Text>
        <SecondaryButton
          title="Edit Skin Profile"
          onPress={() => router.push('/onboarding')}
          style={{ marginTop: 8 }}
        />
      </Card>

      <Card style={styles.menuCard}>
        <MenuRow
          icon="leaf-outline"
          label="K-Beauty Ingredient Library"
          onPress={() => router.push('/ingredients')}
        />
        <MenuRow
          icon="bag-outline"
          label="Curated Products & Wishlist"
          onPress={() => router.push('/products')}
        />
        <MenuRow
          icon="time-outline"
          label="Scan History & Reports"
          onPress={() => router.push('/scan-history')}
        />
        <MenuRow
          icon="sparkles-outline"
          label="AI Skincare Companion"
          onPress={() => router.push('/chat')}
        />
        <MenuRow
          icon="settings-outline"
          label="Settings, Notifications & Privacy"
          onPress={() => router.push('/settings')}
        />
        <MenuRow
          icon="document-text-outline"
          label="About, Terms & Privacy Policy"
          onPress={() => router.push('/legal')}
          isLast
        />
      </Card>

      <SecondaryButton
        title="Log Out"
        onPress={handleLogout}
        style={{ backgroundColor: COLORS.beige }}
      />
    </ScrollView>
  );
}

function MenuRow({
  icon,
  label,
  onPress,
  isLast,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.menuRow, isLast && { borderBottomWidth: 0 }]}>
      <Ionicons name={icon} size={20} color={COLORS.deepAccent} />
      <Text style={styles.menuLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, paddingBottom: 96, gap: 14 },
  profileCard: { backgroundColor: COLORS.blush, borderColor: '#E8C5CF', gap: 6 },
  name: { fontFamily: FONTS.heading, fontSize: 26, color: COLORS.textPrimary },
  email: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.textSecondary },
  meta: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  menuCard: { paddingVertical: 4, paddingHorizontal: 14 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuLabel: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 15, color: COLORS.textPrimary },
});
