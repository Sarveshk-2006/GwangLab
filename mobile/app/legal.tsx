import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Card } from '../src/components/UI';
import { COLORS, FONTS, SPACING } from '../src/theme/tokens';

export default function LegalScreen() {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      contentContainerStyle={styles.container}
    >
      <Card style={styles.card}>
        <Text style={styles.heading}>About GwangLab</Text>
        <Text style={styles.body}>
          GwangLab — &quot;Your Personal Korean Skincare Companion&quot; — helps you explore visible
          facial skin characteristics across your T-zone, U-zone, and under-eye area, and build
          gentle, consistent AM and PM routines.
        </Text>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Cosmetic Disclaimer</Text>
        <Text style={styles.body}>
          GwangLab is a cosmetic wellness and educational tool. Image-based scores are cosmetic
          estimates from RGB photographs and do not measure biological hydration, sebum, pore
          depth, or barrier integrity. GwangLab does not diagnose, treat, or prevent any medical
          condition. Always consult a qualified dermatologist for persistent or concerning symptoms.
        </Text>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Privacy Policy & AI Disclosure</Text>
        <Text style={styles.body}>
          • Facial analysis runs securely on GwangLab&apos;s server via our isolated MediaPipe CV
          service.{'\n'}
          • Photos are NOT retained on our servers unless you explicitly opt in per scan.{'\n'}
          • Your photos are never used to train AI models.{'\n'}
          • When using the AI Companion or AI Routine Generator, only your skin profile, metric
          scores, routines, and questions are sent to Google Gemini.{'\n'}
          • You can export or permanently delete all of your data at any time from Settings.
        </Text>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Terms of Use</Text>
        <Text style={styles.body}>
          By using GwangLab, you agree to use its cosmetic insights for personal skincare education
          only and to patch-test new skincare products before full application.
        </Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 14 },
  card: { gap: 8 },
  heading: { fontFamily: FONTS.headingSemi, fontSize: 19, color: COLORS.textPrimary },
  body: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 21, color: COLORS.textSecondary },
});
