import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, PrimaryButton, SecondaryButton } from '../src/components/UI';
import { COLORS, FONTS, RADII, SPACING } from '../src/theme/tokens';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>K-BEAUTY COMPANION</Text>
        </View>

        <Text style={styles.title}>GwangLab</Text>
        <Text style={styles.subtitle}>
          Understand your facial zones, track your Glass Skin score, and build a gentle,
          consistent Korean skincare routine.
        </Text>

        <Card style={styles.featureCard}>
          <FeatureRow
            icon="scan-outline"
            title="Zone-by-Zone Skin Analysis"
            desc="Evaluates T-zone, U-zone, and under-eye with five cosmetic Glass Skin metrics."
          />
          <FeatureRow
            icon="color-palette-outline"
            title="Interactive Heatmaps"
            desc="Visualize oiliness, redness, texture, and hydration patterns on your scan."
          />
          <FeatureRow
            icon="sparkles-outline"
            title="AI Routine & Companion"
            desc="Personalized AM & PM K-beauty steps that respect your sensitivities."
          />
        </Card>

        <View style={styles.actions}>
          <PrimaryButton title="Get Started" onPress={() => router.push('/auth/register')} />
          <SecondaryButton
            title="I Already Have an Account"
            onPress={() => router.push('/auth/login')}
          />
        </View>

        <Text style={styles.disclaimer}>
          GwangLab offers cosmetic skincare wellness insights only and does not provide medical
          diagnosis or treatment.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function FeatureRow({
  icon,
  title,
  desc,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc: string;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={20} color={COLORS.deepAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDesc}>{desc}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.lg, paddingTop: SPACING.xl + 10, gap: 18 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.blush,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  badgeText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    letterSpacing: 1,
    color: COLORS.deepAccent,
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: 40,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.textSecondary,
  },
  featureCard: { gap: 16, marginTop: 4 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  rowDesc: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  actions: { gap: 10, marginTop: 6 },
  disclaimer: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
  },
});
