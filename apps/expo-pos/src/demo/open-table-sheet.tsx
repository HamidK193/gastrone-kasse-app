import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { placeName, type Table } from './model';
import { Banner, Button, color, PressableScale, radius, Sheet, space, Txt } from './design/index';
import { guestCount, guestsWith } from './table-format';

type Props = {
  table: Table | undefined;
  visible: boolean;
  onClose: () => void;
  onOpened: (tableId: number, partyId: string) => void;
};

export function OpenTableSheet({ table, visible, onClose, onOpened }: Props) {
  return visible && table ? (
    <TableOpening key={table.id} table={table} onClose={onClose} onOpened={onOpened} />
  ) : null;
}

function TableOpening({ table, onClose, onOpened }: Omit<Props, 'visible' | 'table'> & { table: Table }) {
  const { act } = useDemo();
  const [snapshot] = useState(table);
  const maxGuests = snapshot.seats ?? 12;
  const [guests, setGuests] = useState(Math.min(2, maxGuests));
  const [error, setError] = useState('');
  const confirmed = useRef(false);
  const columns = Math.min(maxGuests, 4);
  const rows = Array.from({ length: Math.ceil(maxGuests / columns) }, (_, row) =>
    Array.from({ length: columns }, (_, column) => row * columns + column + 1),
  );
  const open = () => {
    if (confirmed.current) return;
    confirmed.current = true;
    try {
      const result = act({ type: 'open', tableId: snapshot.id, guests, expectedVersion: snapshot.version });
      const opened = result.tables.find(t => t.id === snapshot.id)?.parties[0];
      if (opened) onOpened(snapshot.id, opened.id);
    } catch (issue) {
      confirmed.current = false;
      setError((issue as Error).message);
    }
  };

  return (
    <Sheet visible onClose={onClose} title={`${placeName(snapshot)} öffnen`}
      description={`${snapshot.area} · ${snapshot.seats === undefined ? 'Platzanzahl nicht festgelegt' : `${snapshot.seats} ${snapshot.seats === 1 ? 'Platz' : 'Plätze'}`}`}
      footer={<Button title={`Mit ${guestsWith(guests)} öffnen`} accessibilityLabel="Tisch öffnen"
        accessibilityHint={`Öffnet ${placeName(snapshot)} mit ${guestsWith(guests)} und zeigt den Katalog`}
        icon="users" onPress={open} />}
    >
      <View style={styles.choices}>
        <Txt variant="headline">Gäste</Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel="Gäste" style={styles.choices}>
          {rows.map(row => (
            <View key={row[0]} style={styles.row}>
              {row.map(value => value > maxGuests ? <View key={value} style={styles.cell} /> : (
                <PressableScale key={value} haptic="select" accessibilityRole="radio"
                  accessibilityState={{ selected: guests === value, checked: guests === value }}
                  accessibilityLabel={guestCount(value)}
                  onPress={() => { setGuests(value); setError(''); }}
                  style={({ pressed }) => [styles.cell, styles.choice, guests === value ? styles.selected : pressed ? styles.pressed : null]}>
                  <Txt variant="headline" tabular color={guests === value ? color.onAccent : color.ink}>{value}</Txt>
                </PressableScale>
              ))}
            </View>
          ))}
        </View>
      </View>
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  choices: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1, minWidth: 48 },
  choice: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.hairlineStrong,
    backgroundColor: color.surface,
  },
  pressed: { backgroundColor: color.surfacePressed },
  selected: { backgroundColor: color.brand, borderColor: color.brand },
});
