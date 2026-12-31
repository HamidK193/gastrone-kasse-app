import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { HapticKind } from './haptics';
import { PressableScale } from './PressableScale';
import { useOnSurface } from './surface';
import { color, elevation, pressScale, radius, space } from './tokens';

export interface CardProps {
  children: React.ReactNode;
  /** Inner padding. Default `md` (16). */
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Makes the card a tile: press scale 0.98 and a sunken pressed state. */
  onPress?: () => void;
  onLongPress?: () => void;
  /** Required with `onPress`: what the tile opens, e.g. "Tisch 8, belegt, 23,70 Euro offen". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Selected tile (accent frame), announced as selected. */
  selected?: boolean;
  disabled?: boolean;
  haptic?: HapticKind | 'none';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Grouping surface on the canvas: white, resting elevation (ring + soft shadow), radius 20. Use only
 * where it groups something; never nest cards.
 * On a white surface (`OnSurface`) it lies flat on the canvas tone, with `as="plain"` the surface itself is the card. Children inside padding p use innerRadius(20, p).
 */
export function Card({
  children,
  padding = 'md',
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  selected,
  disabled = false,
  haptic,
  testID,
  style,
}: CardProps) {
  const surface = useOnSurface();
  const flat = !!surface;
  const base = [styles.card, flat ? styles.flat : null, paddings[padding]];
  if (!onPress && !onLongPress) {
    return (
      <View testID={testID} style={[surface === 'plain' ? null : base, selected ? styles.selected : null, style]}>
        {children}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      haptic={haptic}
      scaleTo={pressScale.tile}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      style={({ pressed }) => [
        base,
        pressed ? (flat ? styles.flatPressed : styles.pressed) : null,
        selected ? styles.selected : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {children}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
    ...elevation.resting,
  },
  flat: { borderRadius: radius.md, backgroundColor: color.canvas, boxShadow: 'none' },
  flatPressed: { backgroundColor: color.neutralSoft },
  // Selected: a 2 pt accent ring outside the edge plus lift, so the inner layout never shifts.
  selected: {
    boxShadow: `0 0 0 2px ${color.accent}, 0 8px 20px -8px rgba(146,57,30,0.35)`,
  },
  pressed: { backgroundColor: color.surfacePressed, ...elevation.pressed },
  disabled: { opacity: 0.4 },
});

// Registered, not inline: on web an inline `padding` would beat `paddingLeft` and friends from `style`.
const paddings = StyleSheet.create({
  none: { padding: 0 },
  sm: { padding: space.sm },
  md: { padding: space.md },
  lg: { padding: space.xl },
});
