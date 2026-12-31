// Bestellung zum Mitnehmen (AUSBAU-22-12, Abschnitt 24): Knopf, Reihe über den Tischen, Name und Abholung.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Board, SharedTable, ShiftClient } from '../../../../packages/shift/live';
import { maxTakeawayName } from '../../../../packages/shift/takeaway';
import { touchTarget } from './cafe-density';
import { sheetSettled, useFreshView, useSettled } from './cafe-fresh';
import { SmallInput } from './cafe-input';
import { ticketMinutes } from './cafe-wait';
import { inWork, takeawayState } from './cafe-takeaway';
import { Button, Icon, Sheet, Tile, Txt, color, formatCents, space, tone as tones } from './design/index';
import { calledName, placeName } from './place';
import type { ShiftView } from './shared-frame';
import { stationName } from './shared-order';
import { tableTint } from './table-tint';
import { waitText } from './wait-text';

/** Am Handy breit über der Navigation, sonst im Kopf. Liegt noch ein Entwurf da, nennt der Knopf die Zahl der Artikel. */
export function TakeawayStart({ client, wide = false, open }: { client: ShiftClient; wide?: boolean; open: () => void }) {
  const draft = client.getTakeaway();
  const quantity = draft ? client.getDraft(draft).reduce((sum, line) => sum + line.quantity, 0) : 0;
  return (
    <Button testID="takeaway-start" title={quantity ? `Mitnehmen · ${quantity} Artikel` : 'Mitnehmen'} icon="bag" size={wide ? 'md' : 'sm'} variant={quantity ? 'primary' : 'secondary'} fullWidth={wide}
      accessibilityHint={quantity ? 'Führt zurück zum Entwurf' : 'Bestellung ohne Tisch beginnen'} onPress={open} />
  );
}

/** Offene Mitnahmen in einer Zeile zum Wischen. Ohne eine nimmt sie keinen Platz ein. */
export function TakeawayRow({ tables, board, view, now, open }: {
  tables: SharedTable[]; board: Board; view: ShiftView; now: number; open: (table: SharedTable) => void;
}) {
  if (!tables.length) return null;
  return (
    <ScrollView testID="takeaway-row" horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityLabel="Offene Mitnahmen"
      style={styles.scroller} contentContainerStyle={styles.line}>
      {tables.map(table => {
        const { label, tone, amount, done } = takeawayState(table, board, view.cafe?.checkout?.receipt(table.visitId, board.tableParties && table.visitId ? table.visitId : undefined));
        const at = table.since ?? table.tickets[0]?.at;
        const minutes = at ? ticketMinutes({ at }, now) : undefined;
        const late = !done && minutes !== undefined && minutes >= 10;
        const draft = view.client.getDraft(table).length > 0;
        const price = amount === undefined ? '' : amount === null ? 'Preis prüfen' : formatCents(amount);
        const tint = tableTint(false, tone), solid = tint === 'solid';
        const ink = solid ? color.onAccent : color.ink, quiet = solid ? color.onAccent : color.inkSecondary;
        return (
          <Tile key={table.visitId} testID="takeaway-open" haptic="select" padding="sm" cornerRadius={10} minHeight={52} tint={tint} style={styles.tile} onPress={() => open(table)}
            accessibilityLabel={[placeName(table), table.takeaway?.name, label, price, minutes !== undefined && `seit ${minutes} Min.`, draft && 'Entwurf'].filter(Boolean).join(', ')}>
            <View style={styles.name}>
              <Icon name="bag" size={16} color={ink} strokeWidth={2} />
              <Txt variant="callout" weight="semibold" color={ink} tabular numberOfLines={1} style={styles.shrink}>{calledName(table)}</Txt>
              {draft ? <Icon name="pencil" size={13} color={ink} strokeWidth={2.25} /> : null}
            </View>
            <View style={styles.facts}>
              <Txt variant="caption" weight="semibold" color={solid ? color.onAccent : tones[tone].text}>{label}</Txt>
              {price ? <Txt variant="caption" weight="semibold" color={ink} tabular>{price}</Txt> : null}
              {minutes !== undefined ? <Txt variant="caption" weight={late ? 'bold' : 'regular'} color={late ? ink : quiet} tabular>{waitText(minutes)}</Txt> : null}
            </View>
          </Tile>
        );
      })}
    </ScrollView>
  );
}

/** Freiwilliger Name für die Abholung. Er geht mit der Bestellung hinaus und lässt sich danach nicht mehr ändern. */
export function TakeawayName({ client, table, disabled, bare = false }: { client: ShiftClient; table: SharedTable; disabled: boolean;
  /** In der Zeile unter dem Kopf: ohne eigenen Rahmen. */
  bare?: boolean;
}) {
  return (
    <View style={[styles.field, bare ? styles.bareField : null]}>
      <Txt variant="callout" weight="semibold">Name</Txt>
      <SmallInput testID="takeaway-name" label="Name" placeholder="freiwillig" maxLength={maxTakeawayName} selectTextOnFocus={false} autoCapitalize="words" returnKeyType="done"
        value={table.takeaway?.name ?? ''} change={name => client.nameTakeaway(table, name.replace(/\p{Cc}/gu, ' '))} disabled={disabled} style={bare ? styles.bare : styles.input} />
    </View>
  );
}

/** Nach der Zahlung. `asked`: Bezahlt wurde eben erst in dieser Ansicht, dann steht beides zur Wahl. */
export function TakeawayHandover({ asked, stacked, disabled, wait, collect }: { asked: boolean; stacked: boolean; disabled: boolean; wait: () => void; collect: () => void }) {
  if (!asked) return <Button testID="takeaway-pickup" title="Abgeholt" icon="check" size="md" fullWidth disabled={disabled} onPress={collect} />;
  const share = stacked ? undefined : styles.share;
  return (
    <View style={stacked ? styles.stack : styles.pair}>
      <Button testID="takeaway-wait" title="Wartet auf Abholung" size="md" style={share} onPress={wait} />
      <Button testID="takeaway-pickup" title="Schon abgeholt" size="md" variant="secondary" style={share} disabled={disabled} onPress={collect} />
    </View>
  );
}

/** Dieselbe Wahl unter dem Beleg. Der zweite Tipp eines Doppeltipps galt noch „Testzahlung bestätigen“. */
export function PaidHandover({ disabled, wait, collect }: { disabled: boolean; wait: () => void; collect: () => void }) {
  const fresh = useFreshView();
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  return <TakeawayHandover asked stacked disabled={disabled} wait={guarded(wait)} collect={guarded(collect)} />;
}

/** Fragt nach, solange Küche oder Bar noch einen Bon in Arbeit haben. */
export function PickupSheet({ table, disabled, confirm, close }: { table: SharedTable; disabled: boolean; confirm: () => void; close: () => void }) {
  const fresh = useFreshView();
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  const stations = (['kueche', 'bar'] as const).filter(station => table.tickets.some(ticket => ticket.status === 'queued' && ticket.station === station)).map(station => stationName[station]);
  return (
    <Sheet visible testID="takeaway-pickup-sheet" title="Schon abgeholt?" description={placeName(table)} onClose={guarded(close)}
      footer={<>
        <Button testID="takeaway-pickup-confirm" title="Abgeholt" size="md" disabled={disabled} onPress={guarded(confirm)} />
        <Button title="Abbrechen" size="sm" variant="quiet" onPress={guarded(close)} />
      </>}>
      <Txt>{inWork(table) ? `${stations.join(' und ')} ${stations.length > 1 ? 'arbeiten' : 'arbeitet'} noch daran. Mit „Abgeholt“ ist die Bestellung dort erledigt.` : 'Die Bestellung ist fertig.'}</Txt>
    </Sheet>
  );
}

/** „Abgeholt“ direkt im Streifen und in den Aufgaben, dort liegt es nach der Zahlung unter „Fertig“. Danach rückt die nächste Mitnahme nach, ihr gilt der zweite Tipp nicht. */
export function usePickup({ client, state, cafe }: ShiftView) {
  const tap = useSettled();
  const disabled = state.status !== 'online' || !!cafe?.checkout?.blocked;
  return { disabled, collect(table: SharedTable) {
    if (disabled || !tap.settled() || !sheetSettled()) return;
    tap.change();
    void client.send(table, { kind: 'pickup' });
  } };
}

/** Tüte vor dem Namen, damit niemand die Mitnahme für einen Tisch hält. `height`: Zeilenhöhe der Schrift daneben. */
export function TakeawayMark({ height }: { height: number }) {
  return (
    <View testID="takeaway-mark" style={[styles.mark, { width: height, height }]}>
      <Icon name="bag" size={Math.round(height * 0.62)} color={color.onAccent} strokeWidth={2.25} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  // Unten Platz für den Schatten, sonst schneidet der Rollbereich ihn ab.
  line: { gap: space.xs, paddingHorizontal: 1, paddingTop: 1, paddingBottom: space.xs },
  tile: { minWidth: 148, maxWidth: 280, justifyContent: 'center', paddingVertical: 6, gap: 1 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
  facts: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bareField: { flex: 1, minWidth: 0, paddingLeft: 10 },
  input: { flex: 1, minWidth: 0 },
  bare: { flex: 1, minWidth: 0, minHeight: touchTarget, borderWidth: 0, backgroundColor: 'transparent' },
  stack: { gap: space.xs },
  pair: { flexDirection: 'row', gap: space.xs },
  share: { flex: 1, minWidth: 0 },
  mark: { flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: space.xs, borderCurve: 'continuous', backgroundColor: color.accent },
});
