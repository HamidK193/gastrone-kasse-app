// Bausteine für Kassenabschluss und Kassenbuch: Rechnung untereinander und der fertige Abschluss. Hier lässt sich nichts ändern.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { rateName } from './cafe-cash';
import { cashSteps, coinName, differenceName, longDay, momentText, payNames, plural, type Closing } from './cafe-closing';
import { ListGroup, Txt, formatCents, space } from './design/index';

export type SumRow = { name: string; value: string; /** Klein darunter, etwa der Grund. */ note?: string; strong?: boolean };
/** Rechnung untereinander, Beträge rechts. */
export function Sums({ title, rows }: { title?: string; rows: readonly SumRow[] }) {
  return (
    <ListGroup dense title={title}>
      {rows.map(({ name, value, note, strong }) => (
        <View key={name} accessible accessibilityLabel={[name, value, note].filter(Boolean).join(', ')} style={styles.row}>
          <View style={styles.name}>
            <Txt variant="callout" weight={strong ? 'semibold' : 'regular'}>{name}</Txt>
            {note ? <Txt variant="caption" tone="secondary" tabular>{note}</Txt> : null}
          </View>
          <Txt variant="callout" weight={strong ? 'bold' : 'medium'} tabular align="right" style={styles.value}>{value}</Txt>
        </View>
      ))}
    </ListGroup>
  );
}
/** „Unterschied“ mit Vorzeichen und in Worten. */
export const differenceRow = (cents: number, reason?: string): SumRow => ({
  name: 'Unterschied', value: formatCents(cents, { signed: true }), strong: true, note: [differenceName(cents), reason].filter(Boolean).join(' · '),
});

/** Der ganze Abschluss: Umsatz, Bargeldrechnung, Steuer, Zahlarten und Belegnummern. */
export function ClosingDetail({ closing }: { closing: Closing }) {
  const { figures, businessDate, closedAt, staffName, reason, withdrawnCents, remainingCents } = closing;
  const { receipts, stornos, firstReceipt, lastReceipt, taxes, payments, coins, countedCents, differenceCents } = figures;
  return (
    <>
      <View style={styles.head}>
        <Txt variant="callout" weight="semibold">{longDay(businessDate)}</Txt>
        <Txt variant="caption" tone="secondary">Abgeschlossen am {momentText(closedAt)} Uhr{staffName ? ` von ${staffName}` : ''}</Txt>
      </View>
      <Sums rows={[
        { name: 'Umsatz', value: formatCents(figures.grossCents), note: 'ohne Trinkgeld', strong: true },
        { name: 'Belege', value: String(receipts), note: stornos ? `dazu ${plural(stornos, 'Storno', 'Stornos')}` : undefined },
        { name: 'Trinkgeld', value: formatCents(figures.cashTipCents + figures.otherTipCents) },
      ]} />
      <Sums title="Bargeld" rows={[
        ...cashSteps(figures).map(({ name, cents }) => ({ name, value: formatCents(cents) })),
        { name: 'Erwartet', value: formatCents(figures.expectedCents), strong: true },
        { name: 'Gezählt', value: countedCents === null ? 'nicht gezählt' : formatCents(countedCents) },
        ...(differenceCents === null ? [] : [differenceRow(differenceCents, reason)]),
        ...(withdrawnCents === null ? [] : [{ name: 'Entnommen', value: formatCents(withdrawnCents) }]),
        { name: 'Bleibt in der Kasse', value: formatCents(remainingCents) },
      ]} />
      {taxes.length ? (
        <Sums title="Steuer" rows={taxes.map(({ taxRateBp, grossCents, netCents, taxCents }) => (
          { name: rateName(taxRateBp), value: formatCents(grossCents), note: `Netto ${formatCents(netCents)} · Steuer ${formatCents(taxCents)}` }
        ))} />
      ) : null}
      {payments.length ? (
        <Sums title="Zahlarten" rows={payments.map(({ methodKind, amountCents, tipCents }) => (
          { name: payNames[methodKind], value: formatCents(amountCents), note: tipCents ? `Trinkgeld ${formatCents(tipCents)}` : undefined }
        ))} />
      ) : null}
      {coins?.length ? (
        <Sums title="Scheine und Münzen" rows={coins.map(({ valueCents, count }) => ({ name: `${count} × ${coinName(valueCents)}`, value: formatCents(valueCents * count) }))} />
      ) : null}
      <Txt variant="caption" tone="secondary">
        {!firstReceipt || !lastReceipt ? 'Keine Belege, nur Kassenbuchungen' : firstReceipt === lastReceipt ? `Beleg ${firstReceipt}` : `Belege ${firstReceipt} bis ${lastReceipt}`}
        {' · Testbelege, noch ohne TSE'}
      </Txt>
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: 2 },
  // Mit Umbruch richtet erst `alignContent` die Zeile in der Mindesthöhe mittig aus.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: space.sm, minHeight: 40, paddingVertical: 6, paddingHorizontal: space.sm },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 96, gap: 1 },
  value: { flexShrink: 0, marginLeft: 'auto' },
});
