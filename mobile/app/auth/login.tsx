import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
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
import { Card, PrimaryButton, SecondaryButton } from '../../src/components/UI';
import { SkinProfileInfo, useAuth, UserInfo } from '../../src/context/AuthContext';
import { COLORS, FONTS, RADII, SPACING } from '../../src/theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { signInWithToken, googleEnabled } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Password reset state
  const [resetMode, setResetMode] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');

  async function handleLogin() {
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserInfo;
        skinProfile: SkinProfileInfo | null;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });

      await signInWithToken(res.token, res.user, res.skinProfile);
      if (redirect && redirect.startsWith('/')) {
        router.replace(redirect as '/(tabs)/scan');
      } else if (!res.skinProfile || !res.skinProfile.onboardingCompleted) {
        router.replace('/onboarding');
      } else {
        router.replace('/(tabs)/home');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendReset() {
    setError('');
    setInfoMsg('');
    if (!email.trim()) {
      setError('Enter your account email first.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; devResetCode?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        }
      );
      setResetSent(true);
      setInfoMsg(
        res.devResetCode
          ? `${res.message} (Dev code: ${res.devResetCode})`
          : res.message
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset() {
    setError('');
    if (!resetToken.trim() || newPassword.length < 8) {
      setError('Enter the reset code and a new password (8+ characters).');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          token: resetToken.trim(),
          newPassword,
        }),
      });
      Alert.alert('Password Reset', res.message);
      setResetMode(false);
      setResetSent(false);
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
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
        <Text style={styles.title}>{resetMode ? 'Reset Password' : 'Welcome Back'}</Text>
        <Text style={styles.subtitle}>
          {resetMode
            ? 'Request a single-use reset code to regain access.'
            : 'Sign in to view your skin insights and daily routine.'}
        </Text>

        {error ? (
          <Card style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </Card>
        ) : null}

        {infoMsg ? (
          <Card style={styles.infoBox}>
            <Text style={styles.infoText}>{infoMsg}</Text>
          </Card>
        ) : null}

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

        {!resetMode ? (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                placeholderTextColor={COLORS.textSecondary}
                secureTextEntry
              />
            </View>

            <PrimaryButton title="Log In" onPress={handleLogin} loading={loading} />

            {googleEnabled && (
              <SecondaryButton
                title="Continue with Google"
                onPress={() =>
                  Alert.alert(
                    'Google Sign-In',
                    'Use your configured Google OAuth client in your Expo dev build.'
                  )
                }
              />
            )}

            <Pressable onPress={() => setResetMode(true)} style={styles.linkBtn}>
              <Text style={styles.linkText}>Forgot password?</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                router.replace(
                  redirect
                    ? `/auth/register?redirect=${encodeURIComponent(redirect)}`
                    : '/auth/register'
                )
              }
              style={styles.linkBtn}
            >
              <Text style={styles.linkText}>New to GwangLab? Create an account</Text>
            </Pressable>
          </>
        ) : (
          <>
            {!resetSent ? (
              <PrimaryButton title="Send Reset Code" onPress={handleSendReset} loading={loading} />
            ) : (
              <>
                <View style={styles.field}>
                  <Text style={styles.label}>Reset Code</Text>
                  <TextInput
                    style={styles.input}
                    value={resetToken}
                    onChangeText={setResetToken}
                    placeholder="8-character code"
                    placeholderTextColor={COLORS.textSecondary}
                    autoCapitalize="characters"
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.label}>New Password</Text>
                  <TextInput
                    style={styles.input}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="Minimum 8 characters"
                    placeholderTextColor={COLORS.textSecondary}
                    secureTextEntry
                  />
                </View>
                <PrimaryButton
                  title="Update Password"
                  onPress={handleConfirmReset}
                  loading={loading}
                />
              </>
            )}
            <Pressable
              onPress={() => {
                setResetMode(false);
                setError('');
                setInfoMsg('');
              }}
              style={styles.linkBtn}
            >
              <Text style={styles.linkText}>Back to Log In</Text>
            </Pressable>
          </>
        )}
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
  errorBox: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
  errorText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.danger },
  infoBox: { backgroundColor: COLORS.blush, borderColor: COLORS.deepAccent },
  infoText: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.textPrimary },
  linkBtn: { paddingVertical: 8, alignItems: 'center' },
  linkText: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.deepAccent },
});
