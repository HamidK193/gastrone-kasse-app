import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { CheckboxMark } from './Checkbox';
import { HapticKind } from './haptics';
import { Icon, IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { RadioMark } from './Radio';
import { useOnSurface } from './surface';
import { Txt } from './Text';
import { color, pressScale, space } from './tokens';

export interface ListRowProps {
  title: string;
  /** Second line, secondary color. Use separate rows or label/value instead of dot-joined chains. */
  subtitle?: string;
  /** Leading icon (ink-secondary, no colored square). */
  icon?: IconName;
  /** Custom leading element (e.g. Avatar). Wins over `icon`. */
  leading?: React.ReactNode;
  /** Trailing text value, e.g. an amount string or time. Tabular numerals. */
  value?: string;
  /** Custom trailing element (StatusBadge, Amount, Switch-like control). */
  trailing?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Show the disclosure chevron. Default: true when `onPress` is set and there is no control. */
  chevron?: boolean;
  /** Selection control drawn at the leading edge; the whole row toggles it. */
  control?: 'checkbox' | 'radio';
  /** State for `control`. */
  checked?: boolean;
  /** Critical title color for destructive rows ("Tisch freigeben"). */
  destructive?: boolean;
  disabled?: boolean;
  /** Maximum lines for title and subtitle. Default unlimited (Dynamic Type safe). */
  numberOfLines?: number;
  /** 44pt row with 15/13pt text for long working lists. Default false (54pt). */
  dense?: boolean;
  haptic?: HapticKind | 'none';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** One row of a ListGroup. Tappable when `onPress` is set (press scale 0.98, sunken highlight). */
export function ListRow({
  title,
  subtitle,
  icon,
  leading,
  value,
  trailing,
  onPress,
  onLongPress,
  chevron,
  control,
  checked = false,
  destructive = false,
  disabled = false,
  numberOfLines,
  dense = false,
  haptic,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ListRowProps) {
  const flat = useOnSurface();
  const lead =
    control === 'checkbox' ? (
      <CheckboxMark checked={checked} />
    ) : control === 'radio' ? (
      <RadioMark selected={checked} />
    ) : leading !== undefined ? (
      leading
    ) : icon ? (
      <Icon name={icon} size={22} color={destructive ? color.critical : color.inkSecondary} />
    ) : null;
  const showChevron = chevron ?? (!!onPress && !control && trailing === undefined);
  const label = accessibilityLabel ?? [title, value, subtitle].filter(Boolean).join(', ');

  const content = (
    <>
      {lead}
      <View style={styles.text}>
        <Txt variant={dense ? 'callout' : 'headline'} weight={dense ? 'semibold' : undefined} tone={destructive ? 'critical' : 'primary'} numberOfLines={numberOfLines}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant={dense ? 'caption' : 'callout'} tone="secondary" numberOfLines={numberOfLines}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt variant={dense ? 'caption' : 'body'} tone="secondary" tabular style={styles.value}>
          {value}
        </Txt>
      ) : null}
      {trailing}
      {showChevron ? (
        <Icon name="chevron-right" size={18} color={color.inkTertiary} strokeWidth={2} />
      ) : null}
    </>
  );

  if (!onPress && !onLongPress) {
    return (
      <View testID={testID} style={[styles.row, flat ? styles.flat : null, dense ? styles.dense : null, disabled ? styles.disabled : null, style]}>
        {content}
      </View>
    );
  }

  const role = control ?? 'button';
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      haptic={haptic ?? (control ? 'select' : 'none')}
      scaleTo={pressScale.tile}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={control ? { checked, disabled } : { disabled }}
      aria-checked={control ? checked : undefined}
      style={({ pressed }) => [
        styles.row,
        flat ? styles.flat : null,
        dense ? styles.dense : null,
        pressed ? (flat ? styles.flatPressed : styles.pressed) : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 54,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    backgroundColor: color.surface,
  },
  flat: { backgroundColor: 'transparent' },
  flatPressed: { backgroundColor: color.neutralSoft },
  dense: { minHeight: 44, paddingVertical: 5, paddingHorizontal: space.sm, gap: space.xs },
  pressed: { backgroundColor: color.surfacePressed },
  disabled: { opacity: 0.4 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  value: { flexShrink: 0, maxWidth: '45%', textAlign: 'right' },
});
