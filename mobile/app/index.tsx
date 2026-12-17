import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuth } from '../src/context/AuthContext';
import { COLORS, FONTS } from '../src/theme/tokens';

export default function IndexScreen() {
  const { user, skinProfile, loading } = useAuth();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: COLORS.background,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <Text
          style={{
            fontFamily: FONTS.heading,
            fontSize: 32,
            color: COLORS.deepAccent,
          }}
        >
          GwangLab
        </Text>
        <ActivityIndicator size="small" color={COLORS.deepAccent} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/welcome" />;
  }

  if (!skinProfile || !skinProfile.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/(tabs)/home" />;
}
