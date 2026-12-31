import React, { useState } from 'react';
import { View } from 'react-native';
import { useDemo } from './context';
import { Banner, Button, Field, ListGroup, ListRow, Segmented, Sheet, space, Txt, useToast } from './design/index';
import { canConfigureTable, maxRoomTableNumber, placeName, roomTables, type Table } from './model';
import { tableBadge } from './table-format';

type Edit = { table?: Table; version: number };
type Room = 'Restaurant' | 'Terrasse';

// Seating suggestions for the seeded room plan, applied only when the owner saves a table.
const suggestedSeats: Readonly<Record<number, number>> = { 1: 4, 2: 4, 4: 4, 7: 8, 8: 8, 12: 4, 15: 4, 16: 4 };
function seatLabel(table: Table) {
  if (table.seats !== undefined) return `${table.seats} Plätze`;
  const suggestion = suggestedSeats[table.id];
  return suggestion ? `Vorschlag: ${suggestion} Plätze` : 'Plätze nicht festgelegt';
}

export function TablePlanAdministration() {
  const { session } = useDemo();
  const [edit, setEdit] = useState<Edit | null>(null);
  const state = session!;
  if (state.receptionOnly) {
    return <Banner title="Tischplan vom Empfang">Tische, Bereiche und Plätze werden im Raumplan des Empfangs gepflegt.</Banner>;
  }
  const tables = roomTables(state);
  const open = (table?: Table) => setEdit({ table, version: state.tablePlanVersion ?? 0 });
  return (
    <>
      <ListGroup title="Tische" aside={<Button title="Tisch anlegen" icon="plus" variant="quiet" size="sm" onPress={() => open()} />}>
        {tables.map(table => {
          const editable = canConfigureTable(state, table);
          return (
            <ListRow key={table.id} title={placeName(table)}
              subtitle={`${table.area} · ${seatLabel(table)}`}
              value={editable ? 'Frei' : table.status === 'free' ? 'Offene Aufgaben' : tableBadge(table).label}
              disabled={!editable} onPress={() => open(table)} />
          );
        })}
        {tables.length === 0 ? <Txt tone="secondary">Hier sind noch keine Tische angelegt.</Txt> : null}
      </ListGroup>
      {edit ? <TableEditor edit={edit} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function TableEditor({ edit, onClose }: { edit: Edit; onClose: () => void }) {
  const { session, act } = useDemo();
  const toast = useToast();
  const table = edit.table;
  const [number, setNumber] = useState(table ? String(table.id) : '');
  const [area, setArea] = useState<Room>(table?.area === 'Terrasse' ? 'Terrasse' : 'Restaurant');
  const suggestion = table?.seats === undefined && table ? suggestedSeats[table.id] : undefined;
  const [seats, setSeats] = useState(() => String(table?.seats ?? suggestion ?? ''));
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [error, setError] = useState('');
  const run = (remove: boolean) => {
    try {
      const expected = { expectedPlanVersion: edit.version, expectedTableVersion: table?.version };
      if (remove && table) {
        act({ ...expected, type: 'removeRoomTable', tableId: table.id, key: `remove-room-table:${session!.id}:${edit.version}:${table.id}` });
      } else {
        const id = /^\d+$/.test(number.trim()) && number.trim().length <= String(maxRoomTableNumber).length ? Number(number.trim()) : 0;
        const capacity = /^\d$/.test(seats.trim()) ? Number(seats.trim()) : 0;
        act({ ...expected, type: 'saveRoomTable', tableId: table?.id, values: { id, area, seats: capacity },
          key: `save-room-table:${session!.id}:${edit.version}:${table?.id ?? 'neu'}:${id}:${area}:${capacity}` });
      }
      onClose();
      toast.show({ tone: 'positive', title: remove ? 'Tisch entfernt' : 'Tisch gespeichert' });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Sheet visible onClose={onClose}
      title={confirmRemoval ? `${placeName(table!)} entfernen?` : table ? `${placeName(table)} bearbeiten` : 'Tisch anlegen'}
      footer={
        confirmRemoval ? (
          <>
            <Button title="Tisch entfernen" variant="danger" onPress={() => run(true)} />
            <Button title="Zurück" variant="secondary" onPress={() => { setConfirmRemoval(false); setError(''); }} />
          </>
        ) : (
          <>
            <Button title="Tisch speichern" onPress={() => run(false)} />
            {table ? <Button title="Tisch entfernen" variant="quiet" onPress={() => { setConfirmRemoval(true); setError(''); }} /> : null}
          </>
        )
      }
    >
      {confirmRemoval ? <Txt>Die Tischnummer verschwindet aus der aktuellen Tischübersicht.</Txt> : (
        <View style={{ gap: space.md }}>
          <Field label={table?.label ? `Interne Nummer für ${table.label}` : 'Tischnummer'} placeholder={`1 bis ${maxRoomTableNumber}`} keyboardType="number-pad" value={number} onChangeText={setNumber} />
          <Segmented options={['Restaurant', 'Terrasse']} value={area} onChange={setArea} accessibilityLabel="Tischbereich" />
          <Field label="Plätze" placeholder="1 bis 8" keyboardType="number-pad" value={seats} onChangeText={setSeats}
            hint={suggestion ? 'Der Vorschlag begrenzt die Belegung erst, wenn du den Tisch speicherst.' : undefined} />
        </View>
      )}
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}
