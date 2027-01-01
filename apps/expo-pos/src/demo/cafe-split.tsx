// Getrennt zahlen: einzelne Stücke einer Gruppe kassieren, der Rest bleibt offen (AUSBAU-22-12, Abschnitt 19).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, CheckoutItem, SharedTable, TestCheckout, TestReceipt } from '../../../../packages/shift/live';
import { lineName, lineOptions, linePrice } from '../../../../packages/shift/order-options';
import { openItems, partyLabel, tableParties, type OpenItem } from '../../../../packages/shift/parties';
import { tipOf, type Tip } from './cafe-cash';
import { billStamp, PaymentChoice, QuietKeys, useGuestPay, type Checkout } from './cafe-checkout';
import { GuestTip, PhoneWaits } from './cafe-guest-pay';
import { touchTarget } from './cafe-density';
import { DraftPhoto } from './cafe-photo';
import { sheetSettled, useFreshView } from './cafe-fresh';
import { look } from './cafe-layout';
import { TipChoice } from './cafe-tip';
import {
  Banner, Button, Card, Icon, IconButton, ListGroup, ListRow, PressableScale, Sheet, Txt, color, formatCents, radius, space, useLayoutMetrics,
} from './design/index';
import { calledName } from './place';
import { itemStamp, openFor, paidFor } from './shared-order';

const keyOf = ({ ticketId, lineIndex }: CheckoutItem) => `${ticketId}:${lineIndex}`;

/** `seen` ist, was beim Öffnen offen war. Nur daraus lässt sich wählen, die Liste bewegt sich unter dem Finger nicht. */
export function SplitSheet({ checkout, table, board, partyId, seen, locked, photos = false, close, done }: {
  checkout: Checkout; table: SharedTable; board: Board; partyId?: string; seen: OpenItem[]; locked: boolean; close: () => void;
  /** „Bilder“ ist an. */
  photos?: boolean;
  /** Wie im Blatt „Testzahlung“. */
  done?: () => void;
}) {
  const { wide } = useLayoutMetrics();
  /** Am Handy steht die Menge über dem Minus. Der Platz geht an das Foto, für den Text bleibt so viel wie ohne. */
  const stacked = photos && !wide;
  const [chosen, choose] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<TestCheckout['method']>();
  const [serviceMode, setMode] = useState<TestCheckout['serviceMode']>(table.takeaway ? 'takeaway' : 'inhouse');
  const [tip, setTip] = useState<Tip>(0);
  const fresh = useFreshView();
  const { products } = board;
  const now = new Set(openItems(table, partyId ?? table.visitId ?? '').map(item => itemStamp(item, board)));
  // Meldet die Küche währenddessen einen anderen Bon fertig, bleibt die Auswahl gültig. Jede Änderung an ihr selbst sperrt.
  const stale = !seen.every(item => now.has(itemStamp(item, board)));
  const picked = seen.flatMap(item => chosen[keyOf(item)] ? [{ ...item, quantity: chosen[keyOf(item)] }] : []);
  const pieces = picked.reduce((sum, item) => sum + item.quantity, 0);
  const total = openFor(picked.map(({ line, quantity }) => ({ ...line, quantity, paid: 0 })), products);
  const tipCents = tipOf(total ?? 0, tip);
  const ready = !locked && !stale && pieces > 0 && total !== null && !!method && tipCents !== undefined;
  const priced = seen.filter(({ line }) => linePrice(line, products) !== null);
  const all = priced.every(item => chosen[keyOf(item)] === item.quantity);
  const group = partyId && tableParties(table).length > 1 ? partyLabel(table, partyId) : undefined;
  const step = (item: OpenItem, delta: 1 | -1) => choose(before => ({ ...before,
    [keyOf(item)]: Math.min(item.quantity, Math.max(0, (before[keyOf(item)] ?? 0) + delta)) }));
  /** Der zweite Tipp eines Doppeltipps galt noch dem Knopf, der das Blatt geöffnet hat. */
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  const guest = useGuestPay({ checkout, method, stale });
  /** Der Grund einer Ablehnung gilt nur, solange dieses Blatt offen ist. */
  const shut = () => {
    guest.device?.dismiss();
    close();
  };
  const confirm = () => {
    if (!ready || !method || total === null || tipCents === undefined || !table.visitId) return;
    const command = { tableId: table.id, expectedVersion: table.version, visitId: table.visitId, method, tipCents, serviceMode,
      ...(partyId ? { partyId } : {}), totalCents: total,
      items: picked.map(({ ticketId, lineIndex, quantity }) => ({ ticketId, lineIndex, quantity })) };
    if (guest.device && guest.active) {
      guest.back();
      guest.device.charge({ command, totalCents: total, seen: billStamp(table, partyId, board, command.items) }, { away: done, paid: close });
      return;
    }
    checkout.submit(command, done);
    shut();
  };
  if (guest.device?.busy) return null;
  if (guest.shown && total !== null && pieces) return (
    <GuestTip venue={board.venue} total={total} tip={tip} change={setTip} online={!locked} simulated={board.card?.simulated} next={confirm} back={guest.back} />
  );
  const failure = guest.trouble || guest.device?.failure(table.visitId, partyId);
  return (
    <Sheet visible testID="split-sheet" title="Getrennt zahlen" onClose={guarded(() => { if (guest.settled()) shut(); })}
      description={[calledName(table), group, 'Es wird kein Geld bewegt.'].filter(Boolean).join(' · ')}
      footer={<>
        {stale ? null : (
          <View testID="split-sum" style={look.between}>
            <View style={styles.label}>
              <Txt variant="headline" tabular>{pieces ? `${pieces} Artikel` : 'Nichts gewählt'}</Txt>
              {tipCents && total ? <Txt variant="caption" tone="secondary" tabular>{`${formatCents(total)} + ${formatCents(tipCents)} Trinkgeld`}</Txt> : null}
            </View>
            <Txt variant="title" tabular>{formatCents((total ?? 0) + (pieces ? tipCents ?? 0 : 0))}</Txt>
          </View>
        )}
        <PhoneWaits waiting={guest.waiting} />
        {guest.active ? <Button testID="guest-pay-open" title="Dem Gast zeigen" size="md" loading={guest.waiting} disabled={!ready} onPress={guarded(guest.open)} />
          : <Button title="Testzahlung bestätigen" size="md" disabled={!ready} onPress={guarded(confirm)} />}
        <QuietKeys>
          <Button title="Abbrechen" size="sm" variant="quiet" onPress={guarded(shut)} />
          {guest.byHand}
        </QuietKeys>
      </>}>
      {failure && !stale ? <Banner tone="attention">{failure}</Banner> : null}
      {stale ? <Banner tone="attention">{table.takeaway ? 'Bestellung' : 'Tisch'} wurde geändert. Bitte schließen und neu prüfen.</Banner> : (
        <>
          <View style={styles.group}>
            <View style={styles.head}>
              <Txt variant="headline" accessibilityRole="header" style={styles.label}>Offene Artikel</Txt>
              <Button testID="split-all" title={all ? 'Auswahl leeren' : 'Alle wählen'} size="xs" variant="quiet" disabled={!priced.length} style={styles.all}
                onPress={guarded(() => choose(all ? {} : Object.fromEntries(priced.map(item => [keyOf(item), item.quantity]))))} />
            </View>
            <ListGroup dense>
              {seen.map(item => {
                const { line, quantity: open } = item;
                const name = lineName(line, products), price = linePrice(line, products);
                const count = chosen[keyOf(item)] ?? 0;
                const each = price === null ? 'Preis prüfen' : (open > 1 ? 'je ' : '') + formatCents(price);
                const detail = [...lineOptions(line, products), each].join(' · ');
                const product = photos ? products.find(({ id }) => id === line.productId) : undefined;
                const amount = <Txt variant={stacked ? 'caption' : 'callout'} weight="semibold" tabular color={count ? color.accentText : color.inkSecondary}
                  style={stacked ? styles.amount : undefined}>{count} von {open}</Txt>;
                return (
                  <View key={keyOf(item)} testID="split-line" style={[styles.line, count ? styles.picked : null]}>
                    <ListRow dense title={name} subtitle={detail} disabled={price === null} haptic="select"
                      style={[styles.pick, stacked ? styles.pictured : null, count ? styles.clear : null]}
                      leading={photos ? <DraftPhoto place="split" photo={product?.photo} station={product?.station} /> : undefined}
                      accessibilityLabel={`${name}, ${detail}, ${count} von ${open} gewählt`} accessibilityHint={count < open ? 'Wählt ein Stück mehr' : undefined}
                      trailing={amount}
                      onPress={guarded(() => step(item, 1))} />
                    {/* Der Platz bleibt frei, sonst rückt die Zeile beim ersten Tipp zur Seite. Unter der Menge gehört er bis dahin der Zeile. */}
                    {stacked && !count ? null : (
                      <View style={stacked ? styles.under : styles.less}>
                        {count ? <IconButton testID="split-less" icon="minus" accessibilityLabel={`Ein Stück weniger: ${name}`} onPress={() => step(item, -1)} /> : null}
                      </View>
                    )}
                  </View>
                );
              })}
            </ListGroup>
          </View>
          <TipChoice total={total ?? 0} tip={tip} choose={setTip} enter={setTip} />
          <PaymentChoice method={method} serviceMode={serviceMode} setMethod={setMethod} setMode={setMode} />
        </>
      )}
    </Sheet>
  );
}

/** Schon bezahlt: Betrag und Zahl der Belege, aufgeklappt jeder Teilbeleg. `complete`: Alles ist bezahlt, die Teilbelege stehen gleich da. */
export function PaidParts({ receipts, complete = false }: { receipts: TestReceipt[]; complete?: boolean }) {
  const [opened, expand] = useState(false);
  const expanded = complete || opened;
  const paid = formatCents(paidFor(receipts));
  const count = receipts.length === 1 ? '1 Beleg' : `${receipts.length} Belege`;
  const tips = receipts.reduce((sum, { tipCents }) => sum + tipCents, 0);
  const head = complete ? (
    <View testID="paid-parts" style={styles.total}>
      <View style={look.flex}>
        <Txt variant="headline">Bezahlt</Txt>
        <Txt variant="caption" tone="secondary" tabular>{count}</Txt>
      </View>
      <View style={styles.sum}>
        <Txt variant="title" tabular>{paid}</Txt>
        {tips ? <Txt variant="caption" tone="secondary" tabular>+ {formatCents(tips)} Trinkgeld</Txt> : null}
      </View>
    </View>
  ) : (
    <PressableScale testID="paid-parts" accessibilityRole="button" aria-expanded={expanded} accessibilityState={{ expanded }}
      accessibilityLabel={`Bezahlt, ${paid}, ${count}`} onPress={() => { if (sheetSettled()) expand(!expanded); }}
      style={({ pressed }) => [styles.parts, pressed ? styles.partsPressed : null]}>
      <Txt variant="callout" weight="semibold">Bezahlt</Txt>
      <Txt variant="caption" tone="secondary" tabular style={look.flex}>{count}</Txt>
      <Txt variant="callout" weight="semibold" tabular>{paid}</Txt>
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={color.inkSecondary} />
    </PressableScale>
  );
  return (
    <Card padding="none">
      {head}
      {expanded ? (
        <View testID="paid-receipts" style={styles.receipts}>
          {receipts.map(receipt => (
            <View key={receipt.number} style={styles.receipt}>
              <View style={look.flex}>
                <Txt variant="callout">Testbeleg {receipt.number}</Txt>
                {receipt.tipCents ? <Txt variant="caption" tone="secondary" tabular>+ {formatCents(receipt.tipCents)} Trinkgeld</Txt> : null}
              </View>
              <Txt variant="callout" tabular>{formatCents(receipt.totalCents)}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** Fasst „1 von 3“ und schmaler als Menge und Minus nebeneinander, mit Foto bleibt dem Namen so mehr Platz als ohne. */
const amountWidth = 56;
const styles = StyleSheet.create({
  label: { flexShrink: 1 },
  group: { gap: space.xs },
  // Auf einer Schriftlinie. Der Rand des Knopfs ragt über die Karte hinaus, sein Text endet an ihrer rechten Kante.
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm, paddingLeft: space.xxs },
  all: { marginRight: -(space.xs + 2) },
  line: { flexDirection: 'row', alignItems: 'center' },
  picked: { backgroundColor: color.accentSoft },
  pick: { flex: 1, minWidth: 0, minHeight: 56 },
  clear: { backgroundColor: 'transparent' },
  less: { width: touchTarget, minHeight: touchTarget, marginRight: space.xxs },
  // Die Menge steht auf Höhe des Namens, das Minus mittig darunter.
  pictured: { paddingRight: space.xs },
  amount: { alignSelf: 'flex-start', minWidth: amountWidth, marginTop: 4, textAlign: 'center' },
  under: { position: 'absolute', right: space.xs + (amountWidth - touchTarget) / 2, bottom: 0 },
  parts: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', columnGap: space.xs, paddingVertical: space.xxs, paddingHorizontal: space.sm,
    borderRadius: radius.md },
  partsPressed: { backgroundColor: color.neutralSoft },
  total: { flexDirection: 'row', alignItems: 'center', columnGap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.sm },
  sum: { alignItems: 'flex-end' },
  receipts: { paddingHorizontal: space.sm, paddingBottom: space.xs },
  receipt: { minHeight: 32, flexDirection: 'row', alignItems: 'center', columnGap: space.xs },
});
