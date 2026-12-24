import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Safe tactile haptic wrappers:
 * - No-op on Web
 * - Swallows errors cleanly on simulators or older dev-client builds missing the native module
 */
export async function triggerSelectionHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.selectionAsync();
  } catch {
    // Ignore when native module is unavailable
  }
}

export async function triggerLightImpact(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore when native module is unavailable
  }
}

export async function triggerSuccessHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore when native module is unavailable
  }
}

export async function triggerWarningHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Ignore when native module is unavailable
  }
}

