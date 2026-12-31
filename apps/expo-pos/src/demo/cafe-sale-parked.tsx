// Geparkte Verkäufe: beiseitelegen, fortsetzen und verwerfen. Sie liegen auf dem Gerät und gelten für alle, die hier kassieren.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Product } from '../../../../packages/shift/live';
import { rows } from './cafe-rows';
import { pieces, saleState, type ParkedSale } from './cafe-sale';
import { Button, Field, IconButton, PressableScale, Sheet, Txt, color, formatCents, space } from './design/index';
import { useScanner } from './cafe-scan-device';
import { berlinClock } from './time';

export function ParkSheet({ suggestion, park, close }: { suggestion: string; park: (name: string) => void; close: () => void }) {
  const [name, setName] = useState('');
  // Das Enter kann vom Scanner kommen, der gerade in das Feld schreibt. Dann parkt nur der Knopf.
  const scanner = useScanner();
  return (
    <Sheet visible title="Verkauf parken" description="Er bleibt auf diesem Gerät, bis du ihn fortsetzt." onClose={close}
      footer={<>
        <Button title="Parken" testID="sale-park-confirm" onPress={() => park(name)} />
        <Button title="Abbrechen" variant="quiet" size="sm" onPress={close} />
      </>}>
      <Field label="Name" value={name} maxLength={30} placeholder={suggestion} hint={`Ohne Eingabe heißt er „${suggestion}“.`}
        returnKeyType="done" onSubmitEditing={scanner ? undefined : () => park(name)} onChangeText={value => setName(value.replace(/\p{Cc}/gu, ' '))} />
    </Sheet>
  );
}

type ListProps = {
  parked: ParkedSale[]; products: Product[];
  /** Ein laufender Verkauf wird beim Fortsetzen geparkt. */
  running: boolean;
  resume: (id: string) => void; drop: (id: string) => void; close: () => void;
};
export function ParkedSheet({ parked, products, running, resume, drop, close }: ListProps) {
  const [asking, ask] = useState<string>();
  const doomed = parked.find(sale => sale.id === asking);
  if (doomed) return (
    <Sheet visible title={`„${doomed.name}“ verwerfen?`} onClose={() => ask(undefined)}
      description={`${pieces(doomed.lines)}, noch nicht kassiert. Das lässt sich nicht rückgängig machen.`}
      footer={<>
        <Button title="Verwerfen" size="md" variant="danger" onPress={() => { ask(undefined); drop(doomed.id); }} />
        <Button title="Abbrechen" size="sm" variant="quiet" onPress={() => ask(undefined)} />
      </>} />
  );
  return (
    <Sheet visible title="Geparkte Verkäufe" onClose={close}
      description={running ? 'Beim Fortsetzen wird der laufende Verkauf geparkt.' : 'Antippen setzt den Verkauf fort.'}>
      <View style={styles.list}>
        {[...parked].reverse().map(sale => {
          const { total } = saleState(sale, products);
          const price = total === null ? 'Preis prüfen' : formatCents(total);
          const time = berlinClock(sale.at);
          return (
            <View key={sale.id} testID="sale-parked-row" style={[rows.box, styles.row]}>
              <PressableScale accessibilityRole="button" accessibilityLabel={[sale.name, 'fortsetzen', time, pieces(sale.lines), price].join(', ')}
                style={styles.open} onPress={() => resume(sale.id)}>
                <View style={styles.text}>
                  <Txt variant="callout" weight="semibold">{sale.name}</Txt>
                  <Txt variant="caption" tone="secondary" tabular>{`${time}, ${pieces(sale.lines)}`}</Txt>
                </View>
                <Txt variant="callout" weight="semibold" tabular>{price}</Txt>
              </PressableScale>
              <IconButton icon="trash" size="sm" iconColor={color.inkSecondary} accessibilityLabel={`${sale.name} verwerfen`} onPress={() => ask(sale.id)} />
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.xxs },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingRight: space.xxs },
  open: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.sm, paddingVertical: space.xxs },
  text: { flex: 1, minWidth: 0 },
});
