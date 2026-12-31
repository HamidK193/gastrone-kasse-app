import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Button } from './Button';
import { Icon, IconName } from './Icon';
import { Txt } from './Text';
import { color, space } from './tokens';

export interface EmptyStateProps {
  /** One sentence: what appears here. */
  title: string;
  /** Optional second sentence (how it gets filled). */
  message?: string;
  icon?: IconName;
  /** The obvious next action, shown as a secondary button. */
  action?: { label: string; onPress: () => void; icon?: IconName };
  style?: StyleProp<ViewStyle>;
}

/** Calm empty state: plain icon, one sentence, one action. No illustration, no colored tile. */
export function EmptyState({ title, message, icon, action, style }: EmptyStateProps) {
  return (
    <View style={[styles.wrap, style]}>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={28} color={color.inkSecondary} strokeWidth={1.6} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Txt variant="headline" align="center">
          {title}
        </Txt>
        {message ? (
          <Txt variant="callout" tone="secondary" align="center">
            {message}
          </Txt>
        ) : null}
      </View>
      {action ? (
        <Button
          title={action.label}
          icon={action.icon}
          onPress={action.onPress}
          variant="secondary"
          size="md"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.xxl,
    paddingHorizontal: space.xl,
  },
  text: { gap: space.xxs, maxWidth: 360, alignItems: 'center' },
  // A quiet recess for the icon (sunken, not a coloured tile).
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surfaceSunken,
    boxShadow: 'inset 0 1px 2px rgba(63,41,34,0.06)',
    marginBottom: space.xxs,
  },
});
