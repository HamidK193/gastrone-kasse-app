import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { CountBadge } from './CountBadge';
import { haptic } from './haptics';
import { Icon, IconName } from './Icon';
import { timing } from './motion';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { CategoryHue, category, color, elevation, radius, space } from './tokens';

export interface ChipProps {
  label: string;
  /** Second line in small type, e.g. the amount behind a percentage. */
  detail?: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** Small counter after the label (e.g. items in a category). */
  count?: number;
  /** Category hue: a small colour dot before the label, matching the tinted tiles below. */
  hue?: CategoryHue;
  disabled?: boolean;
  /** `radio` when exactly one chip of a row is selected (default), `checkbox` for multi-select. */
  role?: 'radio' | 'checkbox' | 'button';
  /** md 40pt (default), sm 32pt with 13pt label; both have a 44pt hit area. */
  size?: 'md' | 'sm';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * The active filter has a terracotta fill and a white label. Cross-fade and haptic on change.
 */
export function Chip({
  label,
  detail,
  selected = false,
  onPress,
  icon,
  count,
  hue,
  disabled = false,
  role = 'radio',
  size = 'md',
  accessibilityLabel,
  style,
  testID,
}: ChipProps) {
  const fill = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    fill.set(withTiming(selected ? 1 : 0, timing.select));
  }, [selected, fill]);
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const fg = selected ? color.onAccent : color.ink;
  const state = role === 'button' ? { selected, disabled } : { checked: selected, disabled };

  return (
    <PressableScale
      testID={testID}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress?.();
      }}
      hitSlop={size === 'sm' ? { top: 6, bottom: 6 } : { top: 2, bottom: 2 }}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? [label, detail, count].filter(part => part !== undefined).join(', ')}
      accessibilityState={state}
      aria-checked={role === 'button' ? undefined : selected}
      style={({ pressed }) => [
        styles.chip,
        size === 'sm' ? styles.small : null,
        pressed && !selected ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fill, fillStyle]} />
      {hue ? (
        <View
          style={[
            styles.dot,
            { backgroundColor: category[hue].strong },
            selected ? styles.dotOnFill : null,
          ]}
        />
      ) : null}
      {icon ? <Icon name={icon} size={size === 'sm' ? 15 : 18} color={fg} /> : null}
      <View style={styles.text}>
        <Txt variant={size === 'sm' ? 'caption' : 'callout'} weight="semibold" color={fg} numberOfLines={1}>
          {label}
        </Txt>
        {detail ? (
          <Txt variant="caption" tabular color={selected ? color.onAccent : color.inkSecondary} numberOfLines={1} style={styles.detail}>
            {detail}
          </Txt>
        ) : null}
      </View>
      {count !== undefined ? (
        <CountBadge value={count} appearance={selected ? 'inverse' : 'neutral'} />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: space.md - 2,
    borderRadius: radius.full,
    backgroundColor: color.surface,
    ...elevation.resting,
  },
  text: { flexShrink: 1, alignItems: 'center' },
  detail: { fontSize: 11, lineHeight: 14, letterSpacing: 0 },
  small: { minHeight: 32, paddingHorizontal: 10, gap: 5 },
  pressed: { backgroundColor: color.surfacePressed, ...elevation.pressed },
  fill: { backgroundColor: color.accent, borderRadius: radius.full },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnFill: { boxShadow: '0 0 0 1.5px rgba(255,255,255,0.85)' },
  disabled: { opacity: 0.4 },
});
