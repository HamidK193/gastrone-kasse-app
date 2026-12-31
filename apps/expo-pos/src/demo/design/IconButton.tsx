import React from 'react';
import { Insets, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { CountBadge } from './CountBadge';
import { HapticKind } from './haptics';
import { Icon, IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { actionShadow, color, elevation, radius, tintColors } from './tokens';

export type IconButtonVariant = 'primary' | 'secondary' | 'tonal' | 'quiet' | 'danger' | 'brand';
export type IconButtonSize = 'lg' | 'md' | 'sm';

export interface IconButtonProps {
  icon: IconName;
  /** Required: says what the button does ("Zurück", "Notiz bearbeiten"). */
  accessibilityLabel: string;
  onPress?: () => void;
  /** Default `quiet` (no fill). `tonal`: calm fill without shadow, for side actions on a white surface. */
  variant?: IconButtonVariant;
  /** lg 56pt, md 44pt (default), sm 36pt visual with 44pt hit area. */
  size?: IconButtonSize;
  disabled?: boolean;
  /** Toggle state for icon toggles; announced as selected. */
  selected?: boolean;
  /** Counter in the top-right corner. */
  badge?: number | string;
  /** Icon color override, e.g. `color.inkSecondary` for a calm header action. */
  iconColor?: string;
  haptic?: HapticKind | 'none';
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const dimension: Record<IconButtonSize, number> = { lg: 56, md: 44, sm: 36 };
const glyph: Record<IconButtonSize, number> = { lg: 24, md: 22, sm: 20 };
const slop: Record<IconButtonSize, Insets | undefined> = {
  lg: undefined,
  md: undefined,
  sm: { top: 4, bottom: 4, left: 4, right: 4 },
};

function palette(variant: IconButtonVariant, pressed: boolean, selected: boolean) {
  switch (variant) {
    case 'brand':
      return {
        bg: pressed ? color.accentPressed : color.brandRaised,
        fg: color.onAccent,
        depth: null,
      };
    case 'primary':
      return {
        bg: pressed ? color.accentPressed : color.accent,
        fg: color.onAccent,
        depth: pressed ? actionShadow.pressed : actionShadow.accent,
      };
    case 'danger':
      return {
        bg: pressed ? color.criticalPressed : color.critical,
        fg: color.onAccent,
        depth: pressed ? actionShadow.pressed : actionShadow.critical,
      };
    case 'secondary':
      return {
        bg: pressed ? color.surfacePressed : selected ? color.accentSoft : color.surface,
        fg: selected ? color.accentText : color.ink,
        depth: pressed ? elevation.pressed : elevation.resting,
      };
    case 'tonal':
      return {
        bg: pressed ? tintColors('neutral').fillPressed : selected ? color.accentSoft : color.neutralSoft,
        fg: selected ? color.accentText : color.ink,
        depth: null,
      };
    case 'quiet':
      return {
        bg: pressed ? color.surfaceSunken : selected ? color.accentSoft : 'transparent',
        fg: selected ? color.accentText : color.ink,
        depth: null,
      };
  }
}

/** Round icon-only button with a required accessibility label. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'quiet',
  size = 'md',
  disabled = false,
  selected,
  badge,
  iconColor,
  haptic,
  accessibilityHint,
  testID,
  style,
}: IconButtonProps) {
  const side = dimension[size];
  return (
    <PressableScale
      testID={testID}
      focusStyle={variant === 'brand' ? styles.lightFocus : undefined}
      onPress={onPress}
      disabled={disabled}
      haptic={haptic ?? (variant === 'primary' ? 'tap' : 'none')}
      hitSlop={slop[size]}
      accessibilityRole="button"
      accessibilityLabel={badge !== undefined ? `${accessibilityLabel}, ${badge}` : accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      style={({ pressed }) => {
        const look = palette(variant, pressed, !!selected);
        return [
          styles.base,
          { width: side, height: side, borderRadius: radius.full, backgroundColor: look.bg },
          disabled ? null : look.depth,
          disabled ? styles.disabled : null,
          style,
        ];
      }}
    >
      {({ pressed }) => (
        <>
          <Icon
            name={icon}
            size={glyph[size]}
            color={iconColor ?? palette(variant, pressed, !!selected).fg}
          />
          {badge !== undefined ? (
            <View style={styles.badge} pointerEvents="none">
              <CountBadge value={badge} />
            </View>
          ) : null}
        </>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  lightFocus: { outlineColor: color.highlight },
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  disabled: { opacity: 0.38 },
  badge: { position: 'absolute', top: -4, right: -4 },
});
