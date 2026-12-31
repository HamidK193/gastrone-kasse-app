import React, { useRef, useState } from 'react';
import {
  GestureResponderEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { HapticKind, triggerHaptic } from './haptics';
import { spring, timing, useMotion } from './motion';
import { focusRing, pressScale } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressState {
  pressed: boolean;
  focused: boolean;
}

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
  children?: React.ReactNode | ((state: PressState) => React.ReactNode);
  /** Scale while pressed. 0.97 for controls (default), 0.98 for tiles and rows (`pressScale.tile`). */
  scaleTo?: number;
  /** Haptic fired together with `onPress`. Default none. */
  haptic?: HapticKind | 'none';
  /** Draw the keyboard focus ring (web). Default true. */
  focusable?: boolean;
  /** Extra style applied while keyboard-focused. */
  focusStyle?: StyleProp<ViewStyle>;
}

/**
 * A barcode scanner types like a keyboard and ends with Enter. On Android that Enter clicks whatever has key focus. While
 * `blocks()` is true, only a touch presses. It stays off unless this device uses a scanner (cafe-scan-view.tsx).
 */
export const keyGuard = { blocks: () => false };

/**
 * True when a focus should show the ring. In the browser `focus` fires before press-in, so only `:focus-visible` on the
 * target can tell a key from a tap. Where the browser does not know it, no ring is safer than one after every tap.
 */
function byKeyboard(event: NativeSyntheticEvent<unknown>) {
  if (Platform.OS !== 'web') return true;
  const target = event?.target as unknown as { matches?: (selector: string) => boolean } | null | undefined;
  if (typeof target?.matches !== 'function') return false;
  try {
    return target.matches(':focus-visible');
  } catch {
    return false;
  }
}

/**
 * Base of every tappable element. The scale starts on press-in (110 ms), springs back on release
 * and the action runs on release. Shows a focus ring for keyboard focus on web, never for taps.
 * With "Reduce Motion" the press is shown by opacity instead of scale.
 */
export function PressableScale({
  style,
  children,
  scaleTo = pressScale.control,
  haptic,
  focusable = true,
  focusStyle,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  onFocus,
  onBlur,
  accessibilityState,
  ...rest
}: PressableScaleProps) {
  const { reduced } = useMotion();
  const progress = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);
  const pointerActive = useRef(false);
  const touches = useRef(0);
  const isDisabled = !!disabled;

  const state: PressState = { pressed, focused };
  const resolvedStyle = typeof style === 'function' ? style(state) : style;
  // Reduced motion multiplies the style's own opacity, so a disabled control stays dimmed.
  const own = StyleSheet.flatten(resolvedStyle)?.opacity;
  const restOpacity = typeof own === 'number' ? own : 1;
  const animatedStyle = useAnimatedStyle(() =>
    reduced ? { opacity: restOpacity * (1 - (1 - progress.value) * 10) } : { transform: [{ scale: progress.value }] },
  );

  const handlePressIn = (event: GestureResponderEvent) => {
    pointerActive.current = true;
    touches.current++;
    setPressed(true);
    // Reduced motion: 1 -> 0.97 maps to opacity 1 -> 0.7.
    progress.set(withTiming(scaleTo, timing.pressIn));
    onPressIn?.(event);
  };
  const handlePressOut = (event: GestureResponderEvent) => {
    setPressed(false);
    progress.set(withSpring(1, spring.pressOut));
    onPressOut?.(event);
    // The next touch may already have begun.
    const touch = touches.current;
    setTimeout(() => {
      if (touch === touches.current) pointerActive.current = false;
    }, 0);
  };
  const handlePress = (event: GestureResponderEvent) => {
    if (!pointerActive.current && keyGuard.blocks()) return;
    triggerHaptic(haptic);
    onPress?.(event);
  };
  const handleFocus = (event: NativeSyntheticEvent<unknown>) => {
    if (!pointerActive.current && byKeyboard(event)) setFocused(true);
    (onFocus as ((e: NativeSyntheticEvent<unknown>) => void) | undefined)?.(event);
  };
  const handleBlur = (event: NativeSyntheticEvent<unknown>) => {
    setFocused(false);
    (onBlur as ((e: NativeSyntheticEvent<unknown>) => void) | undefined)?.(event);
  };

  const content = typeof children === 'function' ? children(state) : children;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={isDisabled}
      accessibilityState={{ disabled: isDisabled, ...accessibilityState }}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onFocus={handleFocus}
      onBlur={handleBlur}
      style={[resolvedStyle, focusable && focused ? [focusRing, focusStyle] : null, animatedStyle]}
    >
      {content}
    </AnimatedPressable>
  );
}
