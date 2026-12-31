// Haptic signals. One signal per event, together with the visible feedback, never alone.
// Silent no-op on web and wherever the native module is missing. Never throws.
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

function run(signal: () => Promise<void>) {
  if (!supported) return;
  try {
    signal().catch(() => undefined);
  } catch {
    // Haptics are a courtesy. A missing engine must never break an action.
  }
}

export const haptic = {
  /** Item added, quantity changed, segment or chip switched, PIN digit. */
  select: () => run(() => Haptics.selectionAsync()),
  /** Main action triggered. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Delete, discard or void confirmed. */
  heavy: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Order sent, clocked in or out, plan published. */
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Wrong PIN, rejected action. */
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
} as const;

export type HapticKind = keyof typeof haptic;

/** Fire a signal by name; `'none'` and `undefined` do nothing. */
export function triggerHaptic(kind: HapticKind | 'none' | undefined) {
  if (kind && kind !== 'none') haptic[kind]();
}
