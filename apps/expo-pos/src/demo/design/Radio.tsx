import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from './haptics';
import { spring, timing, useMotion } from './motion';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { color, radius, space } from './tokens';

/** Visual radio circle (no interaction). Used by Radio and ListRow. */
export function RadioMark({ selected, disabled = false }: { selected: boolean; disabled?: boolean }) {
  const { reduced } = useMotion();
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    if (selected && !reduced) progress.set(withSpring(1, spring.pop));
    else progress.set(withTiming(selected ? 1 : 0, timing.fade));
  }, [selected, reduced, progress]);
  const dotStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 2),
    transform: reduced ? [] : [{ scale: 0.4 + 0.6 * progress.value }],
  }));
  return (
    <View style={[styles.ring, selected ? styles.ringSelected : null, disabled ? styles.disabled : null]}>
      <Animated.View style={[styles.dot, dotStyle]} />
    </View>
  );
}

export interface RadioProps {
  selected: boolean;
  onSelect: () => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** Single radio option; group several and keep the selected value in the parent. */
export function Radio({
  selected,
  onSelect,
  label,
  description,
  disabled = false,
  accessibilityLabel,
}: RadioProps) {
  return (
    <PressableScale
      disabled={disabled}
      onPress={() => {
        if (selected) return;
        haptic.select();
        onSelect();
      }}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={description}
      accessibilityState={{ checked: selected, disabled }}
      style={[styles.row, disabled ? styles.disabled : null]}
    >
      <RadioMark selected={selected} />
      {label ? (
        <View style={styles.text}>
          <Txt variant="body">{label}</Txt>
          {description ? (
            <Txt variant="callout" tone="secondary">
              {description}
            </Txt>
          ) : null}
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, minWidth: 44 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  ring: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: 'rgba(63,41,34,0.34)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  ringSelected: { borderColor: color.accent, borderWidth: 2 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.accent },
  disabled: { opacity: 0.4 },
});
