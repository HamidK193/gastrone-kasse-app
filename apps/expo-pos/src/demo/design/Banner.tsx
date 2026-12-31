import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Button } from './Button';
import { Icon, IconName } from './Icon';
import { IconButton } from './IconButton';
import { Txt } from './Text';
import { radius, space, tone as tones } from './tokens';

export type BannerTone = 'info' | 'positive' | 'attention' | 'critical';

export interface BannerProps {
  tone?: BannerTone;
  /** Optional bold first line. */
  title?: string;
  /** Cause and next step. Strings and inline Text are wrapped in body text. */
  children?: React.ReactNode;
  /** One follow-up action ("Schicht prüfen"). */
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}

const look: Record<BannerTone, { bg: string; fg: string; text: string; border: string; icon: IconName }> = {
  info: { ...tones.accent, icon: 'info' },
  positive: { ...tones.positive, icon: 'check-circle' },
  attention: { ...tones.attention, icon: 'alert' },
  critical: { ...tones.critical, icon: 'alert-circle' },
};

/** Inline notice bar. Text color is derived from the tone, never plain grey. */
export function Banner({ tone = 'info', title, children, action, onDismiss, style }: BannerProps) {
  const colors = look[tone];
  const urgent = tone === 'critical' || tone === 'attention';
  const edge = `inset 0 0 0 1px ${colors.border}`;
  return (
    <View
      accessibilityRole={tone === 'critical' ? 'alert' : undefined}
      accessibilityLiveRegion={urgent ? 'polite' : 'none'}
      style={[styles.banner, { backgroundColor: colors.bg, boxShadow: edge }, style]}
    >
      <Icon name={colors.icon} size={20} color={colors.fg} />
      <View style={styles.body}>
        {title ? (
          <Txt variant="callout" weight="semibold" color={colors.text}>
            {title}
          </Txt>
        ) : null}
        {children !== undefined && children !== null ? (
          <Txt variant="callout" color={colors.text}>
            {children}
          </Txt>
        ) : null}
        {action ? (
          <View style={styles.action}>
            <Button
              title={action.label}
              onPress={action.onPress}
              variant="quiet"
              size="sm"
              style={styles.actionButton}
            />
          </View>
        ) : null}
      </View>
      {onDismiss ? (
        <IconButton
          icon="x"
          size="sm"
          accessibilityLabel="Hinweis schließen"
          iconColor={colors.fg}
          onPress={onDismiss}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md - 2,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    minHeight: 48,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  action: { flexDirection: 'row', marginTop: space.xxs },
  actionButton: { marginLeft: -space.sm },
});
