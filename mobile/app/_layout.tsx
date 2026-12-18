import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from '@expo-google-fonts/playfair-display';
import {
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '../src/context/AuthContext';
import { COLORS } from '../src/theme/tokens';

const LOGO_SOURCE = require('../assets/images/gwanglab-logo.png');

export default function RootLayout() {
  const [fontsLoaded, fontsError] = useFonts({
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded && !fontsError) {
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
        <Image
          source={LOGO_SOURCE}
          resizeMode="contain"
          style={{ width: 64, height: 64, borderRadius: 32 }}
        />
        <ActivityIndicator size="large" color={COLORS.deepAccent} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.background },
            headerTintColor: COLORS.textPrimary,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: COLORS.background },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="auth/login" options={{ title: 'Log In' }} />
          <Stack.Screen name="auth/register" options={{ title: 'Create Account' }} />
          <Stack.Screen name="onboarding" options={{ title: 'Skin Profile', headerBackVisible: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="chat" options={{ title: 'GwangLab AI Companion' }} />
          <Stack.Screen name="scan-results/[id]" options={{ title: 'Scan Results' }} />
          <Stack.Screen name="scan-compare" options={{ title: 'Compare Scans' }} />
          <Stack.Screen name="scan-history" options={{ title: 'Scan History' }} />
          <Stack.Screen name="ingredients" options={{ title: 'Ingredient Library' }} />
          <Stack.Screen name="products" options={{ title: 'Curated Products' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings & Privacy' }} />
          <Stack.Screen name="legal" options={{ title: 'About & Legal' }} />
        </Stack>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
