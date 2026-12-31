import React from 'react';
import { ActivityIndicator, Insets, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { CountBadge } from './CountBadge';
import { HapticKind } from './haptics';
import { Icon, IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { actionShadow, color, elevation, radius, space, tintColors } from './tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'quiet' | 'danger';
export type ButtonSize = 'lg' | 'md' | 'sm' | 'xs';

export interface ButtonProps {
  /** Names the action: "Bestellung senden", never "OK". */
  title: string;
  onPress?: () => void;
  /** One `primary` per view. `tonal`: calm fill without shadow, for side actions on a white surface. Default `primary`. */
  variant?: ButtonVariant;
  /** lg 56pt (main action), md 48pt, sm 36pt and xs 30pt visual with 44pt hit area. Default `lg`. */
  size?: ButtonSize;
  icon?: IconName;
  iconPosition?: 'leading' | 'trailing';
  /** Shows a spinner, blocks presses and announces busy. */
  loading?: boolean;
  disabled?: boolean;
  /** Counter pill after the title, e.g. number of new items. */
  badge?: number | string;
  /** Critical colors for `secondary` and `quiet` ("Entwurf verwerfen"). */
  destructive?: boolean;
  /** Stretch to the container width (alignSelf stretch). */
  fullWidth?: boolean;
  /** Override the default haptic (primary: tap, danger: heavy, others: none). */
  haptic?: HapticKind | 'none';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const heights: Record<ButtonSize, number> = { lg: 56, md: 48, sm: 36, xs: 30 };
const slop: Record<ButtonSize, Insets | undefined> = {
  lg: undefined,
  md: undefined,
  sm: { top: 4, bottom: 4 },
  xs: { top: 7, bottom: 7 },
};

function palette(variant: ButtonVariant, destructive: boolean, pressed: boolean, blocked: boolean) {
  // Disabled is its own look, not a faded colour: flat, sunken, no accent and no shadow.
  if (blocked) {
    return variant === 'quiet'
      ? { bg: 'transparent', fg: color.inkTertiary, depth: null }
      : { bg: color.surfaceSunken, fg: color.inkTertiary, depth: styles.blocked };
  }
  switch (variant) {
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
      // A white key on the warm canvas: ring and soft lift, ink label. No mint fill.
      return {
        bg: pressed ? color.surfacePressed : color.surface,
        fg: destructive ? color.critical : color.ink,
        depth: pressed ? elevation.pressed : elevation.resting,
      };
    case 'tonal':
      return {
        bg: pressed ? tintColors('neutral').fillPressed : color.neutralSoft,
        fg: destructive ? color.critical : color.ink,
        depth: null,
      };
    case 'quiet':
      return {
        bg: pressed ? color.surfaceSunken : 'transparent',
        fg: destructive ? color.critical : color.accent,
        depth: null,
      };
  }
}

const defaultHaptic: Record<ButtonVariant, HapticKind | 'none'> = {
  primary: 'tap',
  danger: 'heavy',
  secondary: 'none',
  tonal: 'none',
  quiet: 'none',
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  iconPosition = 'leading',
  loading = false,
  disabled = false,
  badge,
  destructive = false,
  fullWidth = false,
  haptic,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const inactive = disabled || loading;
  const blocked = disabled && !loading;
  const small = size === 'sm' || size === 'xs';
  const iconSize = size === 'xs' ? 15 : small ? 18 : 20;
  const textVariant = size === 'xs' ? 'caption' : small ? 'callout' : 'headline';
  const pad = size === 'xs' ? space.xs + 2 : small ? space.sm + 2 : space.lg + 2;
  const iconSide = iconPosition === 'leading' ? 'paddingLeft' : 'paddingRight';

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      haptic={haptic ?? defaultHaptic[variant]}
      hitSlop={slop[size]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (badge !== undefined ? `${title}, ${badge}` : title)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => {
        const colors = palette(variant, destructive, pressed, blocked);
        return [
          styles.base,
          {
            minHeight: heights[size],
            paddingHorizontal: pad,
            // Optical balance: the icon side gets 2 pt less than the text side.
            ...(icon || loading ? { [iconSide]: pad - 2 } : {}),
            borderRadius: small ? radius.sm + 2 : radius.md,
            ...(size === 'xs' ? styles.tight : null),
            backgroundColor: colors.bg,
          },
          colors.depth,
          fullWidth ? styles.fullWidth : null,
          style,
        ];
      }}
    >
      {({ pressed }) => {
        const colors = palette(variant, destructive, pressed, blocked);
        const glyph = loading ? (
          <ActivityIndicator size="small" color={colors.fg} />
        ) : icon ? (
          <Icon name={icon} size={iconSize} color={colors.fg} />
        ) : null;
        return (
          <>
            {iconPosition === 'leading' ? glyph : null}
            <Txt
              variant={textVariant}
              weight="semibold"
              color={colors.fg}
              align="center"
              style={styles.label}
            >
              {title}
            </Txt>
            {badge !== undefined ? (
              <CountBadge
                value={badge}
                appearance={blocked ? 'neutral' : variant === 'primary' || variant === 'danger' ? 'inverse' : 'accent'}
              />
            ) : null}
            {iconPosition === 'trailing' ? glyph : null}
          </>
        );
      }}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minWidth: 44,
    paddingVertical: space.xs,
    borderCurve: 'continuous',
  },
  tight: { paddingVertical: 4, gap: 5 },
  fullWidth: { alignSelf: 'stretch' },
  blocked: { boxShadow: `inset 0 0 0 1px ${color.hairline}` },
  label: { flexShrink: 1 },
});
