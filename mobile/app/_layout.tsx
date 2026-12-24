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
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { COLORS } from '../src/theme/tokens';
import { configureNotificationHandler } from '../src/utils/notifications';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen was already prevented or unavailable (e.g. web)
});

const LOGO_SOURCE = require('../assets/images/gwanglab-logo.png');

function SplashHandoff({ fontsReady }: { fontsReady: boolean }) {
  const { loading: authLoading } = useAuth();
  const hiddenRef = useRef(false);

  useEffect(() => {
    configureNotificationHandler();
  }, []);

  useEffect(() => {
    if (hiddenRef.current) return;
    if (!fontsReady || authLoading) return;

    hiddenRef.current = true;
    (async () => {
      try {
        await SplashScreen.hideAsync();
      } catch {
        // Ignore if native splash is already hidden
      }
    })();
  }, [fontsReady, authLoading]);

  // Safety guard so splash screen can never remain stuck indefinitely
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!hiddenRef.current) {
        hiddenRef.current = true;
        SplashScreen.hideAsync().catch(() => {});
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, []);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontsError] = useFonts({
    ...Ionicons.font,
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

  const fontsReady = Boolean(fontsLoaded || fontsError);

  if (!fontsReady) {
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
        <SplashHandoff fontsReady={fontsReady} />
        <StatusBar style="dark" backgroundColor={COLORS.background} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.background },
            headerTintColor: COLORS.textPrimary,
            headerShadowVisible: false,
            headerTitleStyle: {
              fontFamily: 'Poppins_600SemiBold',
              fontSize: 16,
              color: COLORS.textPrimary,
            },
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
          <Stack.Screen name="check-in" options={{ title: 'Check-In & Plan Review' }} />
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
