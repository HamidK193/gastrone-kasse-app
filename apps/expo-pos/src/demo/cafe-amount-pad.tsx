// Betrag mit großen Zahlentasten, für gezähltes Bargeld und Wechselgeld. Keine Tastatur schiebt sich über die Ansicht, und die Finger treffen auch am Handy.
import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { amountShown, typeAmount, type AmountKey } from './cafe-closing';
import { touchTarget } from './cafe-density';
import { Icon, PressableScale, Txt, color, elevation, haptic, radius, space, useLayoutMetrics } from './design/index';
import { amountKey, type PinKeyEvent } from './design/pin-key';

const rows: readonly (readonly AmountKey[])[] = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], [',', '0', 'back']];
const names: Partial<Record<AmountKey, string>> = { ',': 'Komma', back: 'Letzte Ziffer löschen' };
/** Höhe einer Taste. Niedrige Handys behalten die ganze Tastatur auf dem Bildschirm. */
export const padKey = (height: number) => height < 700 ? touchTarget : 54;

type KeyEvent = PinKeyEvent & { preventDefault: () => void };
type KeyTarget = Partial<Record<'addEventListener' | 'removeEventListener', (type: 'keydown', listener: (event: KeyEvent) => void) => void>>;

type Props = {
  label: string; value: string; change: (value: string) => void; disabled?: boolean; invalid?: boolean;
  /** Zwischen Betrag und Tasten, etwa fertige Beträge zum Antippen. */
  children?: React.ReactNode;
};
export function AmountPad({ label, value, change, disabled = false, invalid = false, children }: Props) {
  const { height } = useLayoutMetrics();
  function press(key: AmountKey) {
    const next = typeAmount(value, key);
    if (disabled || next === value) return;
    haptic.select();
    change(next);
  }
  // Tippt am Computer jemand auf der Tastatur, zählt das wie die Tasten hier.
  const latest = useRef(press);
  useEffect(() => { latest.current = press; });
  useEffect(() => {
    const target = globalThis as unknown as KeyTarget;
    if (Platform.OS !== 'web' || disabled || typeof target.addEventListener !== 'function') return undefined;
    const typed = (event: KeyEvent) => {
      const key = amountKey(event);
      if (!key) return;
      event.preventDefault();
      latest.current(key as AmountKey);
    };
    target.addEventListener('keydown', typed);
    return () => target.removeEventListener?.('keydown', typed);
  }, [disabled]);
  const shown = amountShown(value);
  return (
    <View style={styles.wrap}>
      <View testID="amount" accessible accessibilityLiveRegion="polite" accessibilityLabel={`${label}, ${value ? shown + ' Euro' : 'noch nichts eingegeben'}`}
        style={[styles.amount, invalid ? styles.invalid : null]}>
        <Txt variant="callout" weight="semibold" tone="secondary" style={styles.label}>{label}</Txt>
        <Txt variant="largeTitle" tabular numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} color={value ? color.ink : color.inkTertiary}>{shown + '\u00a0€'}</Txt>
      </View>
      {children}
      <View testID="amount-pad" style={styles.pad}>
        {rows.map(keys => (
          <View key={keys[0]} style={styles.row}>
            {keys.map(key => (
              <PressableScale key={key} disabled={disabled} accessibilityRole="button" accessibilityLabel={names[key] ?? key} scaleTo={0.95}
                accessibilityHint={key === 'back' ? 'Lange drücken löscht den Betrag' : undefined} onLongPress={key === 'back' ? () => { if (!disabled && value) change(''); } : undefined}
                onPress={() => press(key)}
                style={({ pressed }) => [styles.key, { minHeight: padKey(height) }, key === 'back' ? null : styles.digit, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}>
                {key === 'back' ? <Icon name="backspace" size={24} color={color.ink} /> : <Txt variant="title" weight="medium" tabular rounded maxFontSizeMultiplier={1.3}>{key}</Txt>}
              </PressableScale>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, width: '100%', maxWidth: 380, alignSelf: 'center' },
  amount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', columnGap: space.sm, minHeight: 56, paddingVertical: space.xxs,
    paddingHorizontal: space.md, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1, borderColor: color.hairline, backgroundColor: color.surface },
  invalid: { borderColor: color.critical },
  label: { flexShrink: 1 },
  pad: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  key: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderCurve: 'continuous' },
  digit: { backgroundColor: color.surface, ...elevation.resting },
  pressed: { backgroundColor: color.surfaceSunken },
  disabled: { opacity: 0.4 },
});
