import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Icon, IconName } from './Icon';
import { Txt } from './Text';
import { radius, Tone, tone as tones } from './tokens';

export interface StatusBadgeProps {
  /** The word that carries the state ("Gesendet", "Pause"). Color alone never does. */
  label: string;
  /** Default `neutral`. */
  tone?: Tone;
  /** Icon instead of the dot. */
  icon?: IconName;
  /** `md` (default) or `sm` for dense tiles. */
  size?: 'sm' | 'md';
  /** On a tinted tile or coloured surface: frosted white pill so the badge never melts into it. */
  onTint?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Pill with dot or icon plus a word: tone colour for the mark, its dark text shade for the word. */
export function StatusBadge({
  label,
  tone = 'neutral',
  icon,
  size = 'md',
  onTint = false,
  style,
}: StatusBadgeProps) {
  const colors = tones[tone];
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.badge,
        size === 'sm' ? styles.small : null,
        onTint ? styles.onTint : { backgroundColor: colors.bg },
        style,
      ]}
    >
      {icon ? (
        <Icon name={icon} size={size === 'sm' ? 13 : 15} color={colors.fg} strokeWidth={2.25} />
      ) : (
        <View style={[styles.dot, { backgroundColor: colors.fg }]} />
      )}
      <Txt variant="caption" weight="semibold" color={colors.text} numberOfLines={1} style={styles.label}>
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 1,
    gap: 6,
    minHeight: 24,
    paddingLeft: 8,
    paddingRight: 10,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  small: { minHeight: 20, paddingLeft: 6, paddingRight: 8, paddingVertical: 1, gap: 5 },
  onTint: { backgroundColor: 'rgba(255,255,255,0.78)', boxShadow: '0 1px 1px rgba(63,41,34,0.06)' },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  label: { flexShrink: 1 },
});
