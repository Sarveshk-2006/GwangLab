import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GwangLabLogo } from '../src/components/homepage/GwangLabLogo';
import { useAuth } from '../src/context/AuthContext';
import { COLORS } from '../src/theme/tokens';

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
          gap: 14,
        }}
      >
        <GwangLabLogo width={48} height={48} />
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
