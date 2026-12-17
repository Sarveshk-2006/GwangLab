import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '../../src/api/client';
import { Card, PrimaryButton } from '../../src/components/UI';
import { SkinProfileInfo, useAuth, UserInfo } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { signInWithToken } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleRegister() {
    setError('');
    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!termsAccepted) {
      setError('Please accept the Terms and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserInfo;
        skinProfile: SkinProfileInfo | null;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          termsAccepted: true,
        }),
      });

      await signInWithToken(res.token, res.user, res.skinProfile);
      if (redirect && redirect.startsWith('/')) {
        router.replace(redirect as '/(tabs)/scan');
      } else {
        router.replace('/onboarding');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Create Your Account</Text>
        <Text style={styles.subtitle}>
          Start your personalized Korean skincare journey with GwangLab.
        </Text>

        {error ? (
          <Card style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </Card>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={COLORS.textSecondary}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={COLORS.textSecondary}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 8 characters"
            placeholderTextColor={COLORS.textSecondary}
            secureTextEntry
          />
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: termsAccepted }}
          onPress={() => setTermsAccepted((v) => !v)}
          style={styles.termsRow}
        >
          <Ionicons
            name={termsAccepted ? 'checkbox' : 'square-outline'}
            size={22}
            color={COLORS.deepAccent}
          />
          <Text style={styles.termsText}>
            I accept the GwangLab Terms of Use and Privacy Policy (cosmetic skincare insights only,
            not medical advice).
          </Text>
        </Pressable>

        <PrimaryButton title="Create Account" onPress={handleRegister} loading={loading} />

        <Pressable
          onPress={() =>
            router.replace(
              redirect
                ? `/auth/login?redirect=${encodeURIComponent(redirect)}`
                : '/auth/login'
            )
          }
          style={styles.linkBtn}
        >
          <Text style={styles.linkText}>Already have an account? Log In</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.lg, gap: 14 },
  title: { fontFamily: FONTS.heading, fontSize: 28, color: COLORS.textPrimary },
  subtitle: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.textSecondary },
  field: { gap: 6 },
  label: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.textPrimary },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.body,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  termsRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 },
  termsText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  errorBox: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
  errorText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.danger },
  linkBtn: { paddingVertical: 8, alignItems: 'center' },
  linkText: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.deepAccent },
});
