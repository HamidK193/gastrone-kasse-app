// Feste Schichten wie „Frühschicht“ in „Schicht und Zeiten“. Sie buchen keine Arbeitszeit und ändern keine Kassenzeiten.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { daysLabel, shiftDraft, weekDays } from './cafe-venue';
import type { VenueWay } from './cafe-venue-view';
import { useWay } from './cafe-way';
import { TimeInput, WayButtons, WayNotes, type PageProps } from './cafe-way-view';
import { Button, Chip, Field, ListGroup, ListRow, Sheet, Txt, space, useLayoutMetrics } from './design/index';

const mostShifts = 20;
type Props = Pick<PageProps, 'online' | 'finish'> & { venue: VenueWay };
/** Nach Beginn, bei gleichem Beginn nach Ende. */
export function ShiftTimes({ venue, online, finish }: Props) {
  const { state, draft } = useWay(venue);
  if (!state) return null;
  const shifts = [...state.shifts].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const disabled = !venue.free;
  return (
    <>
      {draft ? null : <WayNotes client={venue} online={online} finish={finish} />}
      <ListGroup dense title="Feste Schichten">
        {shifts.map(shift => (
          <ListRow key={shift.id} dense title={shift.name} subtitle={daysLabel(shift.days)} value={`${shift.start}–${shift.end}`} disabled={disabled}
            onPress={() => venue.edit(shiftDraft(shift))} />
        ))}
        {shifts.length < mostShifts ? <ListRow dense icon="plus" title="Schicht hinzufügen" chevron={false} disabled={disabled} onPress={() => venue.edit(shiftDraft())} /> : null}
      </ListGroup>
    </>
  );
}

/** Blatt für eine Schicht. Es liegt neben der Seite, damit es beim Drehen offen bleibt. */
export function ShiftTimeSheet({ venue, online, finish, close }: Props & { close: () => void }) {
  const { draft, saving } = useWay(venue);
  // Alle sieben Tage in einer Zeile. Erst sehr große Schrift braucht eine zweite.
  const line = useLayoutMetrics().fontScale <= 1.5;
  if (draft?.kind !== 'shift') return null;
  const disabled = !venue.free;
  const { id, name, start, end, days, remove } = draft;
  // Ohne Antwort bleibt die Eingabe stehen. Dann schließt das Blatt, und die Seite zeigt, was offen ist.
  const back = () => { if (venue.free) venue.change({ remove: undefined }); else close(); };
  if (remove) return (
    <Sheet visible title={`„${name}“ löschen?`} dismissible={!saving} onClose={back}
      footer={<WayButtons key="remove" client={venue} online={online} finish={finish} title="Löschen" destructive cancel={back} />}>
      <WayNotes client={venue} online={online} finish={finish} />
    </Sheet>
  );
  return (
    <Sheet visible title={id ? 'Feste Schicht' : 'Neue feste Schicht'} dismissible={!saving} onClose={close}
      footer={<WayButtons key="edit" client={venue} online={online} finish={finish} title="Speichern" cancel={close} />}>
      <WayNotes client={venue} online={online} finish={finish} />
      <Field label="Name" value={name} maxLength={40} autoFocus={!id} autoCorrect={false} placeholder="Frühschicht" disabled={disabled} onChangeText={text => venue.change({ name: text })} />
      <View style={styles.row}>
        <Txt variant="callout" weight="semibold" style={styles.fill}>Von – bis</Txt>
        <TimeInput label="Beginn" value={start} disabled={disabled} change={text => venue.change({ start: text })} />
        <Txt tone="secondary">–</Txt>
        <TimeInput label="Ende" value={end} disabled={disabled} change={text => venue.change({ end: text })} />
      </View>
      <View testID="shift-days" style={[styles.days, line ? styles.line : styles.wrap]}>
        {weekDays.map(({ day, name: full, short }) => (
          <Chip key={day} label={short} accessibilityLabel={full} role="checkbox" selected={days.includes(day)} disabled={disabled} style={line ? styles.day : undefined}
            onPress={() => venue.change({ days: days.includes(day) ? days.filter(other => other !== day) : [...days, day].sort() })} />
        ))}
      </View>
      {id ? <Button title="Schicht löschen" size="sm" variant="secondary" destructive disabled={disabled} style={styles.start} onPress={() => venue.change({ remove: true })} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  fill: { flex: 1, minWidth: 0 },
  days: { flexDirection: 'row' },
  line: { gap: space.xxs },
  wrap: { flexWrap: 'wrap', gap: space.xs },
  day: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 0 },
  start: { alignSelf: 'flex-start' },
});
