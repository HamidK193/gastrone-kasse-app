import { Platform, useWindowDimensions } from 'react-native';
import { breakpoint, edge } from './tokens';

/**
 * `behavior` of every KeyboardAvoidingView. Android apps are edge-to-edge: the window no longer shrinks for the keyboard,
 * without padding it covers the fields. Browsers scroll by themselves.
 */
export const avoidKeyboard = Platform.OS === 'web' ? undefined : 'padding';

/** Window-based layout facts. `wide` (>= 700pt) switches to side-by-side layouts and dialogs. */
export function useLayoutMetrics() {
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width >= breakpoint.wide;
  return {
    width,
    height,
    fontScale,
    wide,
    edge: wide ? edge.tablet : edge.phone,
  };
}
