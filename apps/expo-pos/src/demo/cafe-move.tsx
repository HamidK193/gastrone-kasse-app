// Tisch umziehen: Der offene Besuch wechselt an einen freien Tisch (AUSBAU-22-12, Abschnitt 20).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, SharedTable, ShiftClient } from '../../../../packages/shift/live';
import { allPartiesFinished } from '../../../../packages/shift/parties';
import { deskOf } from './cafe-desk';
import { sheetSettled, useFreshView } from './cafe-fresh';
import { guests } from './cafe-parties';
import { Banner, Button, Chip, IconButton, Sheet, Txt, color, space } from './design/index';
import { roomTables } from '../../../../packages/shift/takeaway';
import { placeName } from './place';
import { sortedTables } from './shared-order';

type Props = { table: SharedTable; board: Board; client: ShiftClient; disabled: boolean };

/** Freie Tische mit genug Plätzen. Liegt dort schon eine Auswahl von diesem Gerät, bleibt der Tisch außen vor, sonst käme sie zu diesen Gästen. */
function targets({ table, board, client }: Omit<Props, 'disabled'>) {
  const desk = deskOf(client);
  return sortedTables(roomTables(board.tables), 'Nummer')
    .filter(t => t.status === 'free' && t.id !== table.id && t.seats >= table.guests && !desk.at(t).lines.length);
}

/** Der Tisch ist offen, nicht ganz bezahlt, und der Server kennt den Umzug. */
export const relocatable = (table: SharedTable, board: Board) =>
  !!board.moveTable && !table.takeaway && table.status === 'open' && !table.testReceipt && !allPartiesFinished(table);

/** Der Knopf dazu. Das Blatt gehört neben die Ansicht, weil der Knopf beim Drehen seine Stelle wechselt. */
export function MoveButton({ look = 'text', disabled, start }: { disabled: boolean; start: () => void;
  /** `text`: ausgeschrieben. `icon`: nur das Symbol, wo Gäste und Gruppe die Zeile füllen. `capsule`: dasselbe im Kopf der Seitenspalte. */
  look?: 'text' | 'icon' | 'capsule';
}) {
  const press = () => { if (!disabled && sheetSettled()) start(); };
  return look === 'text' ? <Button testID="table-move" title="Tisch umziehen" icon="swap" size="xs" variant="quiet" disabled={disabled} onPress={press} />
    : <IconButton testID="table-move" icon="swap" accessibilityLabel="Tisch umziehen" size="sm" variant={look === 'capsule' ? 'tonal' : 'quiet'}
      iconColor={look === 'icon' ? color.accent : undefined} disabled={disabled} style={look === 'capsule' ? styles.capsule : undefined} onPress={press} />;
}

export function MoveSheet({ close, ...props }: Props & { close: () => void }) {
  const { table, client, disabled } = props;
  const [chosen, choose] = useState<SharedTable>();
  const fresh = useFreshView();
  const free = targets(props);
  /** Hat sich am gewählten Tisch etwas getan, zählt die Wahl nicht mehr. */
  const target = chosen && free.find(t => t.id === chosen.id && t.version === chosen.version);
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  const confirm = () => {
    if (disabled || !target) return;
    // Das Blatt geht gleich zu: Eine Ablehnung steht im Kopf des Tisches, an dem man dann noch ist.
    close();
    void client.send(table, { kind: 'moveTable', toTableId: target.id, toVersion: target.version });
  };
  return (
    <Sheet visible testID="move-sheet" title="Tisch umziehen" description={`${placeName(table)} · ${guests(table.guests)}`} onClose={guarded(close)}
      footer={<>
        <Button testID="move-confirm" title={target ? `Nach ${placeName(target)} umziehen` : 'Tisch wählen'} size="md" disabled={disabled || !target}
          onPress={guarded(confirm)} />
        <Button title="Abbrechen" size="sm" variant="quiet" onPress={guarded(close)} />
      </>}>
      {chosen && !target ? <Banner tone="attention">{placeName(chosen)} ist nicht mehr frei. Bitte einen anderen Tisch wählen.</Banner> : null}
      {[...new Set(free.map(t => t.room))].map(room => (
        <View key={room} style={styles.room}>
          <Txt variant="caption" weight="semibold" tone="secondary" accessibilityRole="header">{room}</Txt>
          <View accessibilityRole="radiogroup" accessibilityLabel={`Freie Tische, ${room}`} style={styles.tables}>
            {free.filter(t => t.room === room).map(t => (
              <Chip key={t.id} testID="move-target" label={placeName(t)} detail={t.seats === 1 ? '1 Platz' : `${t.seats} Plätze`} selected={t === target}
                disabled={disabled} style={styles.table} onPress={() => choose(t)} />
            ))}
          </View>
        </View>
      ))}
      {free.length ? null : <Txt>Gerade ist kein Tisch mit genug Plätzen frei.</Txt>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // 36 hoch neben Kapseln von 34: Die Zeile wird dadurch nicht höher.
  capsule: { marginVertical: -1 },
  room: { gap: space.xs },
  tables: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  table: { minWidth: 96, minHeight: 52 },
});
