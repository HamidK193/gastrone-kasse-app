import React from 'react';
import { AccessibilityActionEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { HapticKind } from './haptics';
import { PressableScale } from './PressableScale';
import { color, elevation, HueSet, pressScale, radius, space, Tint, tintColors } from './tokens';

export interface TileRenderState {
  pressed: boolean;
  /** Colours of the tint (or the white surface): use `text` for labels and `strong` for marks. */
  colors: HueSet;
}

export interface TileProps {
  /** Content, or a function that receives the pressed state and the tint colours. */
  children: React.ReactNode | ((state: TileRenderState) => React.ReactNode);
  onPress?: () => void;
  onLongPress?: () => void;
  /** Name of the long press for screen readers, which offer it as an action of its own. */
  longPressLabel?: string;
  /**
   * Category hue (`'sky'`, `'clay'` …, see `categoryHue(name)`) or a semantic tone for state
   * (`'accent'` occupied, `'solid'` ready …). Without a tint the tile uses the card surface.
   */
  tint?: Tint;
  /** Selected: 2 pt accent ring outside the edge plus lift; announced as selected. */
  selected?: boolean;
  disabled?: boolean;
  /** Muted (e.g. a free table): flat, sunken surface, no shadow. Still pressable. */
  muted?: boolean;
  /** Inner padding: `sm` 12, `md` 14 (default), `lg` 16. Children use innerRadius(20, padding). */
  padding?: 'sm' | 'md' | 'lg';
  /** Outer radius. Default `radius.lg` (20). */
  cornerRadius?: number;
  minHeight?: number;
  /** Required when pressable: the whole tile is one element ("Tisch 8, belegt, 23,70 Euro"). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  haptic?: HapticKind | 'none';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const white: HueSet = {
  fill: color.surface,
  fillPressed: color.surfacePressed,
  border: color.hairline,
  text: color.ink,
  strong: color.accent,
};

/**
 * Pressable surface for grids: product tiles, table tiles, profile tiles. Resting elevation on the
 * canvas, sinks when pressed (scale 0.98, shadow collapses, fill darkens one step), optional tint by
 * category or state, concentric radius 20. Static (no onPress) it renders as a plain View.
 */
export function Tile({
  children,
  onPress,
  onLongPress,
  longPressLabel,
  tint,
  selected,
  disabled = false,
  muted = false,
  padding = 'md',
  cornerRadius = radius.lg,
  minHeight,
  accessibilityLabel,
  accessibilityHint,
  haptic,
  testID,
  style,
}: TileProps) {
  const colors = tint ? tintColors(tint) : white;
  const soft = !!tint;

  const look = (pressed: boolean): StyleProp<ViewStyle> => [
    styles.tile,
    onLongPress ? styles.held : null,
    paddings[padding],
    {
      borderRadius: cornerRadius,
      minHeight,
      backgroundColor: muted
        ? color.surfaceSunken
        : pressed
          ? soft
            ? colors.fillPressed
            : color.surfacePressed
          : soft
            ? colors.fill
            : color.surface,
    },
    muted
      ? styles.muted
      : pressed
        ? elevation.pressed
        : soft
          ? { boxShadow: tintedShadow(colors.border) }
          : elevation.resting,
    selected ? (tint === 'solid' ? styles.selectedSolid : styles.selected) : null,
    disabled ? styles.disabled : null,
    style,
  ];
  // No colour bars on an edge (guideline): the tint is the fill itself.
  const content = (pressed: boolean) =>
    typeof children === 'function' ? children({ pressed, colors }) : children;

  if (!onPress && !onLongPress) {
    return (
      <View testID={testID} style={look(false)}>
        {content(false)}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      {...(onLongPress && longPressLabel ? {
        accessibilityActions: [{ name: 'longpress', label: longPressLabel }],
        onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) => { if (nativeEvent.actionName === 'longpress' && !disabled) onLongPress(); },
      } : {})}
      disabled={disabled}
      haptic={haptic}
      scaleTo={pressScale.tile}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      style={({ pressed }) => look(pressed)}
    >
      {({ pressed }) => content(pressed)}
    </PressableScale>
  );
}

/** Resting elevation whose ring takes the tint's border colour, so tinted tiles keep a clean edge. */
function tintedShadow(border: string) {
  return `0 0 0 1px ${border}, 0 1px 2px rgba(63,41,34,0.05), 0 3px 10px -3px rgba(63,41,34,0.07)`;
}

const styles = StyleSheet.create({
  tile: { borderCurve: 'continuous', overflow: 'visible' },
  // In the browser a long press would otherwise mark the text.
  held: { userSelect: 'none' } as ViewStyle,
  muted: { boxShadow: 'inset 0 0 0 1px rgba(63,41,34,0.06)' },
  selected: {
    boxShadow: `0 0 0 2px ${color.accent}, 0 10px 24px -10px rgba(146,57,30,0.45)`,
  },
  selectedSolid: {
    boxShadow: `0 0 0 2px ${color.surface}, 0 0 0 4px ${color.accent}`,
  },
  disabled: { opacity: 0.4 },
});

// Registered, not inline: on web an inline `padding` would beat `paddingLeft` and friends from `style`.
const paddings = StyleSheet.create({
  sm: { padding: space.sm },
  md: { padding: space.md - 2 },
  lg: { padding: space.md },
});
