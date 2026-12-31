// Trinkgeld beim Kassieren, im Direktverkauf und am Tisch dieselbe Auswahl (AUSBAU-22-12, Abschnitt 15).
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { tipOf, tipSteps, type Tip } from './cafe-cash';
import { tipChip, touchTarget } from './cafe-density';
import { Chip, Field, Txt, formatCents, space, useLayoutMetrics } from './design/index';

type Props = {
  /** Betrag ohne Trinkgeld. */
  total: number;
  tip: Tip; disabled?: boolean;
  /** Eine Stufe oder „Anderer Betrag“ angetippt. */
  choose: (tip: Tip) => void;
  /** Betrag eingetippt. */
  enter: (tip: string) => void;
};
export function TipChoice({ total, tip, disabled = false, choose, enter }: Props) {
  const { fontScale = 1 } = useLayoutMetrics();
  const typed = typeof tip === 'string';
  const wrong = tipOf(total, tip) === undefined;
  const cell = [styles.cell, { flexBasis: tipChip.min * Math.max(1, fontScale) }];
  return (
    <View style={styles.group}>
      <Txt variant="caption" weight="semibold" tone="secondary">Trinkgeld</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Trinkgeld wählen" style={styles.cells}>
        {tipSteps.map(step => {
          const cents = tipOf(total, step);
          return (
            <Chip key={step} testID={`tip-${step}`} size="sm" label={step ? `${step} %` : 'Ohne'} detail={step ? cents === undefined ? 'zu hoch' : formatCents(cents) : undefined}
              selected={tip === step} disabled={disabled || cents === undefined} style={cell} onPress={() => choose(step)} />
          );
        })}
        <Chip testID="tip-custom" size="sm" label="Anderer" detail="Betrag" accessibilityLabel="Anderer Betrag" selected={typed} disabled={disabled} style={cell}
          onPress={() => { if (!typed) choose(''); }} />
      </View>
      {typed ? (
        <Field label="Trinkgeld in Euro" value={tip} placeholder="0,00" keyboardType="decimal-pad" tabular disabled={disabled} trailing={<Txt tone="secondary">€</Txt>}
          error={wrong ? 'Bitte einen Betrag wie 1,50 eingeben.' : undefined} onChangeText={enter} />
      ) : wrong ? <Txt variant="caption" tone="secondary">Dieses Trinkgeld ist zu hoch. Bitte wähle weniger.</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: tipChip.gap },
  // Zwei Zeilen in einem Feld: „Anderer“ passt mit 2 Rand noch in 56.
  cell: { flexGrow: 1, minHeight: touchTarget + 4, paddingHorizontal: space.xxs / 2 },
});
