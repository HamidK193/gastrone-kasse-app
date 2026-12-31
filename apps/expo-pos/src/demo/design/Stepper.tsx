import React from 'react';
import { AccessibilityActionEvent, Platform, StyleSheet, View } from 'react-native';
import { AnimatedNumber } from './AnimatedNumber';
import { haptic } from './haptics';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { color, elevation, radius, tintColors } from './tokens';

const web = Platform.OS === 'web';

export interface StepperProps {
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  /** Lower bound; the minus key is disabled at `min` unless `removeAtMin` is set. Default 0. */
  min?: number;
  max?: number;
  /** At `min` the minus key becomes a trash key that still calls `onDecrement` (remove line). */
  removeAtMin?: boolean;
  /** Names the quantity for screen readers, e.g. "Menge Hauslimonade". */
  accessibilityLabel: string;
  /** md: 44pt keys (default), sm: 36pt keys with 44pt hit area, xs: 44pt keys on a flat 32pt pill for list rows. */
  size?: 'md' | 'sm' | 'xs';
  /** Custom display, e.g. v => `${v}×`. */
  format?: (value: number) => string;
  disabled?: boolean;
}

/** Quantity control [− n +] as a white pill. The number rolls on change; selection haptic per step. */
export function Stepper({
  value,
  onIncrement,
  onDecrement,
  min = 0,
  max,
  removeAtMin = false,
  accessibilityLabel,
  size = 'md',
  format,
  disabled = false,
}: StepperProps) {
  const atMin = value <= min;
  const canDecrement = !disabled && (!atMin || removeAtMin);
  const canIncrement = !disabled && (max === undefined || value < max);
  const flat = size === 'xs';
  const glyph = flat ? 16 : 20;
  const key = size === 'sm' ? 36 : 44;
  const slop = size === 'sm' ? { top: 4, bottom: 4, left: 2, right: 2 } : undefined;

  const decrement = () => {
    if (!canDecrement) return;
    haptic.select();
    onDecrement();
  };
  const increment = () => {
    if (!canIncrement) return;
    haptic.select();
    onIncrement();
  };
  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment') increment();
    if (event.nativeEvent.actionName === 'decrement') decrement();
  };

  const shown = format ? format(value) : String(value);
  // Native: one adjustable element (VoiceOver swipes up/down). Web: two labelled buttons for keyboards.
  const container = web
    ? { accessibilityLabel: `${accessibilityLabel}: ${shown}` }
    : {
        accessible: true,
        accessibilityRole: 'adjustable' as const,
        accessibilityLabel,
        accessibilityValue: { now: value, min, max, text: shown },
        accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
        onAccessibilityAction,
      };

  return (
    <View {...container} style={[styles.track, flat ? styles.flatTrack : null, disabled ? styles.disabled : null]}>
      {flat ? <View pointerEvents="none" style={styles.pill} /> : null}
      <PressableScale
        accessible={web}
        disabled={!canDecrement}
        onPress={decrement}
        hitSlop={slop}
        accessibilityLabel={`${atMin && removeAtMin ? 'Entfernen' : 'Weniger'}: ${accessibilityLabel}`}
        style={({ pressed }) => [
          styles.key,
          { width: key, height: key },
          pressed && !flat ? styles.keyPressed : null,
          !canDecrement ? styles.keyDisabled : null,
        ]}
      >
        {({ pressed }) => (
          <>
            {flat && pressed ? <View pointerEvents="none" style={styles.flatPressed} /> : null}
            <Icon
              name={atMin && removeAtMin ? 'trash' : 'minus'}
              size={glyph}
              color={atMin && removeAtMin ? color.critical : color.ink}
            />
          </>
        )}
      </PressableScale>
      <View style={[styles.value, flat ? styles.flatValue : null]}>
        <AnimatedNumber
          value={value}
          format={format}
          variant={flat ? 'callout' : 'headline'}
          rounded
          align="center"
          accessibilityLabel={shown}
        />
      </View>
      <PressableScale
        accessible={web}
        disabled={!canIncrement}
        onPress={increment}
        hitSlop={slop}
        accessibilityLabel={`Mehr: ${accessibilityLabel}`}
        style={({ pressed }) => [
          styles.key,
          { width: key, height: key },
          pressed && !flat ? styles.keyPressed : null,
          !canIncrement ? styles.keyDisabled : null,
        ]}
      >
        {({ pressed }) => (
          <>
            {flat && pressed ? <View pointerEvents="none" style={styles.flatPressed} /> : null}
            <Icon name="plus" size={glyph} color={color.ink} />
          </>
        )}
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    padding: 2,
    borderRadius: radius.full,
    backgroundColor: color.surface,
    ...elevation.resting,
  },
  flatTrack: { padding: 0, backgroundColor: 'transparent', boxShadow: 'none' },
  pill: { position: 'absolute', top: 6, bottom: 6, left: 4, right: 4, borderRadius: radius.full, backgroundColor: color.neutralSoft },
  // The key is 44 to hit but only as high as the pill to see.
  flatPressed: { position: 'absolute', top: 6, bottom: 6, left: 6, right: 6, borderRadius: radius.full, backgroundColor: tintColors('neutral').fillPressed },
  flatValue: { minWidth: 20, paddingHorizontal: 0 },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  keyPressed: { backgroundColor: color.surfaceSunken },
  keyDisabled: { opacity: 0.35 },
  value: { minWidth: 30, paddingHorizontal: 2, alignItems: 'center' },
  disabled: { opacity: 0.4 },
});
