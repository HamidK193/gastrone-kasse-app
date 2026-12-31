// Header for detail views inside the legacy Shell (Shell renders with `hideTitle`): back button,
// title with status badge, one small line of facts below, trailing actions. Built from kit pieces.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, space, Txt } from './design/index';

export function ScreenHeader({
  title,
  lines = [],
  badge,
  onBack,
  backLabel = 'Zurück',
  trailing,
}: {
  title: string;
  /** Short facts under the title, side by side while they fit (no dot chains). */
  lines?: string[];
  badge?: React.ReactNode;
  onBack?: () => void;
  backLabel?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <IconButton icon="chevron-left" accessibilityLabel={backLabel} onPress={onBack} style={styles.back} />
      ) : null}
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <Txt variant="title" accessibilityRole="header" style={styles.title}>
            {title}
          </Txt>
          {badge}
        </View>
        {lines.length ? (
          <View style={styles.lines}>
            {lines.map(line => (
              <Txt key={line} variant="caption" tone="secondary">
                {line}
              </Txt>
            ))}
          </View>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  back: { marginLeft: -space.sm },
  text: { flex: 1, minWidth: 0 },
  lines: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs },
  title: { flexShrink: 1 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
});
