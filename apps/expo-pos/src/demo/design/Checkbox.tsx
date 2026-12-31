import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from './haptics';
import { Icon } from './Icon';
import { spring, timing, useMotion } from './motion';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { color, radius, space } from './tokens';

/**
 * Visual check mark box (no interaction). Used by Checkbox and ListRow. Checking: the fill springs
 * in and the check draws from left to right; unchecking fades. Reduced motion: fades only.
 */
export function CheckboxMark({ checked, disabled = false }: { checked: boolean; disabled?: boolean }) {
  const { reduced } = useMotion();
  const fill = useSharedValue(checked ? 1 : 0);
  const draw = useSharedValue(checked ? 1 : 0);
  useEffect(() => {
    if (checked) {
      fill.set(reduced ? withTiming(1, timing.fade) : withSpring(1, spring.pop));
      draw.set(reduced ? withTiming(1, timing.fade) : withDelay(40, withTiming(1, timing.select)));
    } else {
      fill.set(withTiming(0, timing.fade));
      draw.set(withTiming(0, timing.fade));
    }
  }, [checked, reduced, fill, draw]);
  const fillStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, fill.value * 2),
    transform: reduced ? [] : [{ scale: 0.7 + 0.3 * fill.value }],
  }));
  const coverStyle = useAnimatedStyle(() =>
    reduced ? { opacity: 1 - draw.value } : { transform: [{ translateX: draw.value * 20 }] },
  );
  return (
    <View style={[styles.box, disabled ? styles.disabled : null]}>
      <Animated.View style={[styles.boxFill, fillStyle]}>
        <View style={styles.glyph}>
          <Icon name="check" size={18} color={color.onAccent} strokeWidth={3} />
          <Animated.View style={[StyleSheet.absoluteFill, styles.cover, coverStyle]} />
        </View>
      </Animated.View>
    </View>
  );
}

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label; without it pass `accessibilityLabel`. */
  label?: string;
  description?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** Checkbox with optional label; the whole row is the hit area. */
export function Checkbox({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  accessibilityLabel,
}: CheckboxProps) {
  return (
    <PressableScale
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onChange(!checked);
      }}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={description}
      accessibilityState={{ checked, disabled }}
      style={[styles.row, disabled ? styles.disabled : null]}
    >
      <CheckboxMark checked={checked} />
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
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.xs + 1,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: 'rgba(63,41,34,0.34)',
    backgroundColor: color.surface,
  },
  boxFill: {
    position: 'absolute',
    top: -1.5,
    left: -1.5,
    right: -1.5,
    bottom: -1.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.xs + 1,
    borderCurve: 'continuous',
    backgroundColor: color.accent,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 2px rgba(117,45,23,0.25)',
  },
  glyph: { width: 18, height: 18, overflow: 'hidden' },
  cover: { backgroundColor: color.accent },
  disabled: { opacity: 0.4 },
});
