import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADII } from '../../src/theme/tokens';

export default function TabsLayout() {
  const router = useRouter();

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.background },
          headerTintColor: COLORS.textPrimary,
          headerShadowVisible: false,
          tabBarActiveTintColor: COLORS.deepAccent,
          tabBarInactiveTintColor: COLORS.textSecondary,
          tabBarStyle: {
            backgroundColor: COLORS.surface,
            borderTopColor: COLORS.border,
            height: 64,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontFamily: FONTS.bodyMedium,
            fontSize: 11,
          },
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="home-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="routine"
          options={{
            title: 'Routine',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="sunny-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="scan"
          options={{
            title: 'Scan',
            tabBarLabel: ({ focused }) => (
              <Text
                style={{
                  fontFamily: FONTS.bodySemi,
                  fontSize: 11,
                  color: focused ? COLORS.deepAccent : COLORS.textPrimary,
                }}
              >
                Scan
              </Text>
            ),
            tabBarIcon: () => (
              <View style={styles.scanBtn}>
                <Ionicons name="scan" size={22} color="#FFFFFF" />
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="progress"
          options={{
            title: 'Progress',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="trending-up-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="person-outline" size={size} color={color} />
            ),
          }}
        />
      </Tabs>

      {/* Persistent AI Assistant Shortcut */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open AI Skincare Companion"
        onPress={() => router.push('/chat')}
        style={({ pressed }) => [styles.aiFab, pressed && { opacity: 0.85 }]}
      >
        <Ionicons name="sparkles" size={18} color={COLORS.aiText} />
        <Text style={styles.aiFabText}>AI Guide</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  scanBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.deepAccent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    shadowColor: COLORS.deepAccent,
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  aiFab: {
    position: 'absolute',
    right: 16,
    bottom: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.aiAccent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: '#C8BCD8',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  aiFabText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.aiText,
  },
});
