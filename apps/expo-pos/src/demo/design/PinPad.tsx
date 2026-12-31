import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from './haptics';
import { Icon } from './Icon';
import { pinKey, PinKeyEvent } from './pin-key';
import { easeOut, spring, timing, useMotion } from './motion';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { color, duration, elevation, radius, space } from './tokens';

export interface PinPadProps {
  /** Number of digits. Default 4. */
  length?: number;
  /** Controlled value. Omit to let the PinPad keep the digits itself. */
  value?: string;
  onChange?: (value: string) => void;
  /** Called once when `length` digits are entered. Uncontrolled pads clear after an error. */
  onComplete?: (pin: string) => void;
  /**
   * Truthy = wrong PIN: dots turn critical, shake (3 swings, 320 ms) and error haptic.
   * A string is shown under the dots ("PIN falsch. Noch 3 Versuche.").
   */
  error?: boolean | string | null;
  /** Change this (e.g. attempt counter) to shake again for a repeated identical error. */
  errorKey?: string | number;
  disabled?: boolean;
  /** Line under the dots when there is no error ("PIN für Kim"). */
  hint?: string;
  /** Accessibility name of the dot row. Default "PIN". */
  accessibilityLabel?: string;
}

/** One PIN dot: the fill pops in with a small spring when a digit lands, fades when removed. */
function PinDot({ filled, error }: { filled: boolean; error: boolean }) {
  const { reduced } = useMotion();
  const fill = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    if (filled && !reduced) fill.set(withSpring(1, spring.pop));
    else fill.set(withTiming(filled ? 1 : 0, timing.fade));
  }, [filled, reduced, fill]);
  const fillStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, fill.value * 2),
    transform: reduced ? [] : [{ scale: 0.4 + 0.6 * fill.value }],
  }));
  return (
    <View style={[styles.dot, error ? styles.dotError : null]}>
      <Animated.View
        style={[styles.dotFill, { backgroundColor: error ? color.critical : color.ink }, fillStyle]}
      />
    </View>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;
type PadKey = (typeof KEYS)[number];

type KeyEventLike = PinKeyEvent & { preventDefault: () => void };
type KeyTarget = {
  addEventListener?: (type: 'keydown', listener: (event: KeyEventLike) => void) => void;
  removeEventListener?: (type: 'keydown', listener: (event: KeyEventLike) => void) => void;
};

/**
 * Hardware and browser keyboards (web, also an iPad keyboard in the browser): digits type, Backspace
 * deletes. Ignored while a text field has focus, with a modifier key held, or while disabled.
 */
function useKeyboardDigits(press: (key: PadKey) => void, disabled: boolean) {
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  });
  useEffect(() => {
    const target = globalThis as unknown as KeyTarget;
    if (Platform.OS !== 'web' || disabled || typeof target.addEventListener !== 'function') return undefined;
    const onKey = (event: KeyEventLike) => {
      const key = pinKey(event);
      if (!key) return;
      event.preventDefault();
      latest.current(key as PadKey);
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener?.('keydown', onKey);
  }, [disabled]);
}

/** PIN dots and a 3×4 digit grid with backspace. Large keys, selection haptic per digit. */
export function PinPad({
  length = 4,
  value,
  onChange,
  onComplete,
  error,
  errorKey,
  disabled = false,
  hint,
  accessibilityLabel = 'PIN',
}: PinPadProps) {
  const controlled = value !== undefined;
  const [internal, setInternal] = useState('');
  const pin = controlled ? value : internal;
  const { reduced } = useMotion();
  const shake = useSharedValue(0);
  const hasError = !!error;
  const signature = hasError ? `${String(error)}|${String(errorKey ?? '')}` : '';
  const [seenError, setSeenError] = useState(signature);
  const lastShake = useRef(signature);
  // A new error clears the digits of an uncontrolled pad (render-phase state adjustment).
  if (signature !== seenError) {
    setSeenError(signature);
    if (signature && !controlled) setInternal('');
  }

  useEffect(() => {
    if (signature === lastShake.current) return;
    lastShake.current = signature;
    if (!signature) return;
    haptic.error();
    if (reduced) return;
    // 0, −10, 10, −6, 6, −3, 0 over 360 ms: three swings that die out.
    const swing = { duration: duration.shake / 6, easing: easeOut };
    shake.set(
      withSequence(
        withTiming(-10, swing),
        withTiming(10, swing),
        withTiming(-6, swing),
        withTiming(6, swing),
        withTiming(-3, swing),
        withTiming(0, swing),
      ),
    );
  }, [signature, reduced, shake]);

  const dotsStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const update = (next: string) => {
    if (!controlled) setInternal(next);
    onChange?.(next);
    if (next.length === length) onComplete?.(next);
  };
  const press = (key: PadKey) => {
    if (disabled) return;
    if (key === 'back') {
      if (pin.length === 0) return;
      haptic.select();
      update(pin.slice(0, -1));
      return;
    }
    if (pin.length >= length) return;
    haptic.select();
    update(pin + key);
  };

  useKeyboardDigits(press, disabled);

  const message = typeof error === 'string' && error ? error : hint;
  return (
    <View style={styles.wrap}>
      <Animated.View
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${accessibilityLabel}, ${pin.length} von ${length} Ziffern`}
        style={[styles.dots, dotsStyle]}
      >
        {Array.from({ length }, (_, index) => (
          <PinDot key={index} filled={index < pin.length} error={hasError} />
        ))}
      </Animated.View>
      <View style={styles.message} accessibilityLiveRegion="polite">
        {message ? (
          <Txt
            variant="callout"
            tone={hasError ? 'critical' : 'secondary'}
            align="center"
            accessibilityRole={hasError ? 'alert' : undefined}
          >
            {message}
          </Txt>
        ) : null}
      </View>
      <View style={styles.grid}>
        {KEYS.map((key, index) =>
          key === '' ? (
            <View key={`empty-${index}`} style={styles.key} />
          ) : (
            <PressableScale
              key={key}
              disabled={disabled}
              onPress={() => press(key)}
              onLongPress={key === 'back' && !disabled ? () => update('') : undefined}
              accessibilityRole="button"
              accessibilityLabel={key === 'back' ? 'Letzte Ziffer löschen' : key}
              accessibilityHint={key === 'back' ? 'Lange drücken löscht alle Ziffern' : undefined}
              scaleTo={0.95}
              style={({ pressed }) => [
                styles.key,
                key === 'back' ? null : styles.digitKey,
                pressed ? (key === 'back' ? styles.backPressed : styles.keyPressed) : null,
                disabled ? styles.disabled : null,
              ]}
            >
              {key === 'back' ? (
                <Icon name="backspace" size={26} color={color.ink} />
              ) : (
                <Txt variant="title" weight="medium" tabular rounded style={styles.digit}>
                  {key}
                </Txt>
              )}
            </PressableScale>
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, width: '100%', maxWidth: 340, alignSelf: 'center' },
  dots: { flexDirection: 'row', gap: space.md + 2, paddingVertical: space.xs },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: 'rgba(63,41,34,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotError: { borderColor: color.critical },
  dotFill: { position: 'absolute', top: -1.5, left: -1.5, right: -1.5, bottom: -1.5, borderRadius: 7 },
  message: { minHeight: 20, alignSelf: 'stretch' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: space.sm,
    width: '100%',
  },
  key: {
    width: '31%',
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  digitKey: { backgroundColor: color.surface, ...elevation.resting },
  keyPressed: { backgroundColor: color.surfaceSunken, ...elevation.pressed },
  backPressed: { backgroundColor: color.surfaceSunken },
  digit: { fontSize: 28, lineHeight: 34 },
  disabled: { opacity: 0.4 },
});
