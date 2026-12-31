// Kassenbuch: Buchungen eines Monats, Einlage und Entnahme. Eine Buchung bleibt immer stehen, einen Fehler gleicht eine zweite aus.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  bookingProblem, cashKinds, cashNames, cashTotals, directionNames, entryLink, longDay, longestText, momentText, reversible, shortDay,
  type Booking, type CashEntry,
} from './cafe-closing';
import { Sums } from './cafe-closing-parts';
import type { TillClient, TillSnapshot } from './cafe-till';
import { Bar } from './cafe-way-view';
import { EmptyState, Field, ListGroup, ListRow, PressableScale, Txt, color, formatCents, pressScale, space } from './design/index';

const signed = (cents: number) => formatCents(cents, { signed: true });

export function CashRows({ entries, known, selected, open }: { entries: readonly CashEntry[]; known: readonly CashEntry[]; selected?: string; open: (entry: CashEntry) => void }) {
  if (!entries.length) return <EmptyState icon="note" title="Keine Buchungen in diesem Monat" />;
  const { depositCents, withdrawalCents } = cashTotals(entries);
  return (
    <>
      <ListGroup dense>
        {entries.map(entry => {
          const { id, number, kind, text, businessDate, staffName, amountCents } = entry;
          const detail = [shortDay(businessDate), 'Nr. ' + number, staffName, entryLink(entry, known)].filter(Boolean).join(' · ');
          return (
            <PressableScale key={id} testID="cash-row" accessibilityRole="button" accessibilityLabel={`${cashNames[kind]}, ${signed(amountCents)}, ${text}, ${detail}`}
              accessibilityState={{ selected: id === selected }} scaleTo={pressScale.tile} onPress={() => open(entry)}
              style={({ pressed }) => [styles.row, pressed ? styles.pressed : id === selected ? styles.selected : null]}>
              <View style={styles.line}>
                <Txt variant="callout" weight="semibold" style={styles.fill}>{cashNames[kind]}</Txt>
                <Txt variant="callout" weight="semibold" tabular>{signed(amountCents)}</Txt>
              </View>
              <Txt variant="callout">{text}</Txt>
              <Txt variant="caption" tone="secondary" tabular>{detail}</Txt>
            </PressableScale>
          );
        })}
      </ListGroup>
      <Sums rows={[{ name: 'Einlagen', value: formatCents(depositCents) }, { name: 'Entnahmen', value: formatCents(withdrawalCents) }]} />
    </>
  );
}

type FormProps = { till: TillClient; snapshot: TillSnapshot };
/** Einlage oder Entnahme eingeben. */
export function BookingForm({ till, snapshot: { cash, sending }, booking }: FormProps & { booking: Exclude<Booking, { kind: 'ausgleich' }> }) {
  const disabled = !!cash || sending;
  return (
    <>
      <Field label="Betrag" value={booking.amount} maxLength={12} tabular keyboardType="decimal-pad" autoComplete="off" placeholder="0,00" disabled={disabled}
        trailing={<Txt tone="secondary">€</Txt>} onChangeText={amount => till.write({ ...booking, amount })} />
      <ListGroup dense title="Art">
        {cashKinds[booking.kind].map(kind => (
          <ListRow key={kind} dense control="radio" title={cashNames[kind]} checked={booking.type === kind} disabled={disabled} onPress={() => till.write({ ...booking, type: kind })} />
        ))}
      </ListGroup>
      <Field label="Wofür?" value={booking.text} maxLength={longestText} autoComplete="off" disabled={disabled} onChangeText={text => till.write({ ...booking, text })} />
    </>
  );
}
/** Eine Buchung mit allem, was dazu feststeht. Lässt sie sich noch ausgleichen, steht der Grund gleich darunter. */
export function EntryDetail({ till, snapshot: { booking, cash, sending }, entry, known }: FormProps & { entry: CashEntry; known: readonly CashEntry[] }) {
  const { number, kind, text, businessDate, bookedAt, staffName, amountCents, closing } = entry, link = entryLink(entry, known);
  return (
    <>
      <View style={styles.head}>
        <Txt variant="callout" weight="semibold">{longDay(businessDate)}</Txt>
        <Txt variant="caption" tone="secondary">Gebucht am {momentText(bookedAt)} Uhr{staffName ? ` von ${staffName}` : ''}</Txt>
      </View>
      <Sums rows={[
        { name: cashNames[kind], value: signed(amountCents), note: text, strong: true }, { name: 'Buchung', value: 'Nr. ' + number, note: link || undefined },
        ...(closing ? [{ name: 'Abschluss', value: 'Nr. ' + closing }] : []),
      ]} />
      {reversible(entry) ? (
        <Field label="Grund" value={booking?.kind === 'ausgleich' && booking.entry.id === entry.id ? booking.text : ''} maxLength={longestText} autoComplete="off" placeholder="Warum die Buchung nicht stimmt"
          disabled={!!cash || sending} onChangeText={reason => till.write({ kind: 'ausgleich', entry, text: reason })} />
      ) : null}
    </>
  );
}

/** `booking`: Was „Buchen“ oder „Ausgleichen“ bucht. */
export function BookingBar({ snapshot: { cash, sending }, booking, online, book }: { snapshot: TillSnapshot; booking: Booking | null; online: boolean; book: () => void }) {
  const problem = booking ? bookingProblem(booking) : 'Grund fehlt';
  const hint = sending ? 'Wird gebucht …' : cash ? 'Erst die offene Buchung bestätigen' : !online ? 'Keine Verbindung zur Kasse' : problem ?? '';
  return <Bar hint={hint} title={booking && booking.kind !== 'ausgleich' ? 'Buchen' : 'Ausgleichen'} disabled={!!problem || !!cash || !online} saving={sending} save={book} />;
}
export const bookingTitle = (booking: Booking) => booking.kind === 'ausgleich' ? `Buchung Nr. ${booking.entry.number}` : directionNames[booking.kind];

const styles = StyleSheet.create({
  row: { gap: 1, minHeight: 60, justifyContent: 'center', paddingVertical: 6, paddingHorizontal: space.sm },
  pressed: { backgroundColor: color.surfacePressed },
  selected: { backgroundColor: color.accentSoft },
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm },
  fill: { flexGrow: 1, flexShrink: 1 },
  head: { gap: 2 },
});
