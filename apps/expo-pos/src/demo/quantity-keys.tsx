// Quantity prefix of the order screen. The "Menge" key sits next to the search field; tapping it
// swaps the category row for the digits 2 to 9. A digit sets the quantity for the next article tap
// ("8", then "Pils" adds 8 Pils) and the categories come back. While a quantity is set the key shows
// "8×" in terracotta. Tapping it again resets to one portion. Built from kit tokens only.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { color, elevation, haptic, PressableScale, radius, size, space, Txt } from './design/index';

export const QUANTITY_DIGITS = [2, 3, 4, 5, 6, 7, 8, 9] as const;

const portions = (n: number) => (n === 1 ? '1 Portion' : `${n} Portionen`);

export function QuantityKey({ value, open, onPress }: { value: number; open: boolean; onPress: () => void }) {
  const set = value > 1;
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityLabel={set ? `Menge ${portions(value)}` : 'Menge'}
      accessibilityHint={set ? 'Setzt die Menge auf 1 zurück.' : 'Zeigt die Ziffern für die Menge.'}
      accessibilityState={{ expanded: open, selected: set }}
      style={({ pressed }) => [
        styles.key,
        set ? styles.keySet : open ? styles.keyOpen : styles.keyIdle,
        pressed && !set ? styles.keyPressed : null,
      ]}
    >
      <Txt
        variant={set ? 'headline' : 'callout'}
        weight="semibold"
        tabular={set}
        rounded={set}
        color={set ? color.onAccent : open ? color.accentText : color.ink}
        numberOfLines={1}
      >
        {set ? `${value}×` : 'Menge'}
      </Txt>
    </PressableScale>
  );
}

/** The digits 2 to 9 in the place of the category row. */
export function QuantityStrip({ onPick }: { onPick: (value: number) => void }) {
  return (
    <View
      style={styles.strip}
      accessibilityRole="radiogroup"
      accessibilityLabel="Menge für den nächsten Artikel"
    >
      {QUANTITY_DIGITS.map(value => (
        <PressableScale
          key={value}
          onPress={() => {
            haptic.select();
            onPick(value);
          }}
          accessibilityRole="button"
          accessibilityLabel={portions(value)}
          style={({ pressed }) => [styles.digit, pressed ? styles.digitPressed : null]}
        >
          <Txt variant="headline" weight="semibold" tabular rounded>
            {String(value)}
          </Txt>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  key: {
    minWidth: 76,
    height: size.control,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  keyIdle: { backgroundColor: color.surface, ...elevation.resting },
  keyOpen: { backgroundColor: color.accentSoft },
  keySet: { backgroundColor: color.accent, ...elevation.resting },
  keyPressed: { backgroundColor: color.surfacePressed, ...elevation.pressed },
  strip: { flexDirection: 'row', gap: space.xxs + 2, paddingVertical: space.xxs },
  digit: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    ...elevation.resting,
  },
  digitPressed: { backgroundColor: color.surfaceSunken, ...elevation.pressed },
});
