// Belege des laufenden Geschäftstags im Paket „Nur Kasse“, mit Storno des ganzen Belegs. Eine Tagessumme steht hier bewusst nicht.
import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View, type ViewStyle } from 'react-native';
import { rateName, taxesOf } from './cafe-cash';
import { sideWidth } from './cafe-density';
import { look } from './cafe-layout';
import { receiptNumber, validReason, type Receipt, type SaleClient, type SaleSnapshot } from './cafe-sale';
import { AmountRow, modeName } from './cafe-sale-pay';
import type { SaleProps } from './cafe-sale-view';
import {
  Banner, Button, Card, Chip, EmptyState, Field, ListGroup, ListRow, PressableScale, Sheet, Shimmer, Txt,
  color, formatCents, pressScale, radius, space, useLayoutMetrics,
} from './design/index';
import { useScanner } from './cafe-scan-device';
import { ScanStop } from './cafe-scan-view';
import { SharedFrame } from './shared-frame';
import { berlinClock } from './time';

const methods = ({ payments }: Receipt) => [...new Set(payments.map(payment => payment.methodName))].join(' und ');
export const findReceipt = ({ reversed, done, receipts }: SaleSnapshot, id: string | null) =>
  [reversed, done?.receipt, ...receipts ?? []].find(receipt => !!id && receipt?.id === id) ?? undefined;
/** „Storniert mit T-13“ am Beleg, „Storno zu T-12“ am Gegenbeleg. */
function reversal(receipt: Receipt, state: SaleSnapshot) {
  const other = findReceipt(state, receipt.reversedByReceiptId ?? receipt.reversesReceiptId);
  if (receipt.kind === 'storno') return other ? `Storno zu ${receiptNumber(other)}` : 'Storno';
  return receipt.reversedByReceiptId ? other ? `Storniert mit ${receiptNumber(other)}` : 'Storniert' : '';
}

const reasons = ['Falsch eingegeben', 'Doppelt gebucht', 'Reklamation'];
function ReverseSheet({ receipt, sales, state, online, close }: {
  receipt: Receipt; sales: SaleClient; state: SaleSnapshot; online: boolean; close: () => void;
}) {
  const [reason, setReason] = useState('');
  const { sending, unclear, failure } = state;
  if (unclear) return null;
  const back = formatCents(receipt.totalCents + receipt.tipCents);
  const cash = receipt.payments.every(payment => payment.methodKind === 'bar');
  return (
    <Sheet visible title={`Beleg ${receiptNumber(receipt)} stornieren?`} dismissible={!sending} onClose={close}
      description="Der ganze Beleg wird storniert. Es entsteht ein Gegenbeleg mit eigener Nummer."
      footer={<>
        {!online ? <Txt variant="caption" weight="semibold" color={color.attentionText}>Keine Verbindung. Stornieren geht wieder, sobald sie steht.</Txt> : null}
        <Button title="Stornieren" testID="receipt-reverse-confirm" size="md" variant="danger" loading={sending} disabled={!validReason(reason) || !online}
          onPress={() => sales.reverse(receipt, reason)} />
        <Button title="Abbrechen" size="sm" variant="quiet" disabled={sending} onPress={close} />
      </>}>
      {failure ? <Banner tone="attention">{failure}</Banner> : null}
      <Txt variant="callout">{cash ? `Gib danach ${back} bar zurück.` : `Erstatte danach ${back} am Kartengerät.`}</Txt>
      <Field label="Grund" value={reason} maxLength={100} disabled={sending} hint="Pflicht, mindestens 3 Zeichen. Er steht im Verlauf."
        onChangeText={value => setReason(value.replace(/\p{Cc}/gu, ' '))} />
      <View style={styles.reasons}>
        {reasons.map(text => <Chip key={text} label={text} size="sm" selected={reason === text} disabled={sending} onPress={() => setReason(text)} />)}
      </View>
    </Sheet>
  );
}

type DetailProps = Omit<SaleProps, 'view'> & { receipt: Receipt; online: boolean; show: (receipt: Receipt) => void };
/** Ein Beleg mit Positionen, Steuer je Satz und Zahlung. */
export function ReceiptDetail({ receipt, board, sales, state, online, show }: DetailProps) {
  const [asking, ask] = useState(false);
  const { lines, totalCents, tipCents, staffName, reversalReason } = receipt;
  const other = findReceipt(state, receipt.reversedByReceiptId ?? receipt.reversesReceiptId);
  const status = reversal(receipt, state);
  const open = !!board.control?.open;
  return (
    <>
      {status ? (
        <Banner tone={receipt.kind === 'storno' ? 'attention' : 'critical'} title={status}
          action={other ? { label: receipt.kind === 'storno' ? 'Beleg ansehen' : 'Gegenbeleg ansehen', onPress: () => show(other) } : undefined}>
          {receipt.kind === 'storno' ? reversalReason ? `Grund: ${reversalReason}` : 'Gegenbeleg über den ganzen Betrag.' : 'Dieser Beleg zählt nicht mehr zum Umsatz.'}
        </Banner>
      ) : null}
      <Card padding="md" style={styles.card}>
        {lines.map(line => (
          <View key={line.position} style={styles.line}>
            <Txt variant="callout" weight="semibold" tabular color={color.accentText} style={styles.count}>{line.quantity}×</Txt>
            <View style={look.flex}>
              <Txt variant="callout" weight="semibold">{line.name}</Txt>
              {line.labels.length ? <Txt variant="caption" tone="secondary">{line.labels.join(', ')}</Txt> : null}
            </View>
            <Txt variant="callout" tabular>{formatCents(line.grossCents)}</Txt>
          </View>
        ))}
        <View style={styles.sums}>
          <AmountRow label={tipCents ? 'Summe' : 'Gesamt'} cents={totalCents} strong={!tipCents} />
          {tipCents ? <AmountRow label="Trinkgeld" cents={tipCents} /> : null}
          {tipCents ? <AmountRow strong label="Gesamt" cents={totalCents + tipCents} /> : null}
          {taxesOf(lines).map(({ rateBp, taxCents }) => <AmountRow key={rateBp} label={`Enthaltene Steuer ${rateName(rateBp)}`} cents={taxCents} />)}
        </View>
      </Card>
      <ListGroup dense>
        <ListRow dense title="Uhrzeit" value={berlinClock(receipt.closedAt)} />
        <ListRow dense title="Verzehr" value={[...new Set(lines.map(line => modeName[line.serviceMode]))].join(' und ')} />
        <ListRow dense title="Zahlart" value={methods(receipt)} />
        <ListRow dense title={receipt.kind === 'storno' ? 'Storniert von' : 'Kassiert von'} value={staffName} />
      </ListGroup>
      <Txt variant="caption" tone="secondary">Testbeleg, kein Gästebeleg.</Txt>
      {receipt.kind === 'beleg' && !receipt.reversedByReceiptId ? (
        <View style={styles.reverse}>
          <Button title="Beleg stornieren" testID="receipt-reverse" size="md" variant="secondary" destructive disabled={!online || !open || !!state.pending}
            onPress={() => { sales.dismiss(); ask(true); }} />
          {!open ? <Txt variant="caption" tone="secondary" align="center">Stornieren geht nur bei offener Schicht.</Txt> : null}
        </View>
      ) : null}
      {asking ? <ReverseSheet {...{ receipt, sales, state, online }} close={() => { sales.dismiss(); ask(false); }} /> : null}
    </>
  );
}

function ReceiptRow({ receipt, state, selected, first, last, open }: {
  receipt: Receipt; state: SaleSnapshot; selected: boolean; first: boolean; last: boolean; open: () => void;
}) {
  const status = reversal(receipt, state);
  const number = receiptNumber(receipt);
  const facts = `${berlinClock(receipt.closedAt)}, ${methods(receipt)}`;
  const amount = formatCents(receipt.totalCents);
  return (
    <PressableScale testID="receipt-row" accessibilityLabel={[`Beleg ${number}`, facts, amount, status].filter(Boolean).join(', ')} accessibilityHint="Öffnet den Beleg"
      accessibilityState={{ selected }} scaleTo={pressScale.tile} onPress={open}
      style={({ pressed }) => [styles.row, first && styles.first, last ? styles.last : styles.divider, selected ? styles.selected : pressed && styles.pressed]}>
      <View style={look.flex}>
        <Txt variant="callout" weight="semibold" tabular>{number}</Txt>
        <Txt variant="caption" tone="secondary" tabular>{facts}</Txt>
      </View>
      <View style={styles.end}>
        <Txt variant="callout" weight="semibold" tone={status ? 'secondary' : 'primary'} tabular align="right"
          style={receipt.reversedByReceiptId ? styles.struck : undefined}>{amount}</Txt>
        {status ? <Txt variant="caption" weight="semibold" tone="critical" tabular align="right">{status}</Txt> : null}
      </View>
    </PressableScale>
  );
}

export function Receipts({ board, view, sales, state }: SaleProps) {
  const { width } = useLayoutMetrics();
  const split = sideWidth(width) > 0;
  const stop = useScanner() ? <ScanStop>Öffne dafür „Verkauf“.</ScanStop> : undefined;
  const [chosen, choose] = useState<string | null>(null);
  const online = view.state.status === 'online';
  // Eigene Vorgänge stehen sofort in der Liste. Belege anderer Geräte zählen nicht als neuer Schichtstand, deshalb lädt die offene
  // Liste mit dem Takt der Schicht nach, höchstens alle dreißig Sekunden.
  const period = Math.floor(Date.parse(view.state.lastSync ?? '') / 30000);
  useEffect(() => { if (online) void sales.load(); }, [sales, online, period, board.businessDate]);
  const { receipts, loading, listFailure, reversed } = state;
  // Nach einem Storno steht der Gegenbeleg offen, bis jemand etwas anderes wählt.
  const current = reversed ?? findReceipt(state, chosen);
  const show = (receipt?: Receipt) => { sales.forgetReversal(); choose(receipt?.id ?? null); };
  const detail = current ? <ReceiptDetail key={current.id} receipt={current} {...{ board, sales, state, online, show }} /> : null;
  if (current && !split) return (
    <SharedFrame key="receipt" {...view} title={`Beleg ${receiptNumber(current)}`} scrollKey={current.id} onBack={() => show()} tools={stop}>{detail}</SharedFrame>
  );
  const header = listFailure ? (
    <Banner tone="attention" title="Belege nicht aktuell" action={online ? { label: 'Erneut laden', onPress: () => void sales.load() } : undefined}
      style={styles.notice}>{listFailure}</Banner>
  ) : undefined;
  const empty = receipts ? <EmptyState icon="receipt" title="Noch keine Belege" message="Hier stehen die Verkäufe des laufenden Geschäftstags." />
    : loading ? (
      <View accessible accessibilityLabel="Belege werden geladen" style={styles.loading}>
        {[52, 64, 48].map(size => <Shimmer key={size} width={`${size}%`} height={18} />)}
      </View>
    ) : undefined;
  const list = (inset: ViewStyle) => (
    <FlatList data={receipts ?? []} keyExtractor={receipt => receipt.id} initialNumToRender={20} keyboardShouldPersistTaps="handled" style={styles.list} contentContainerStyle={[styles.body, inset]}
      ListHeaderComponent={header} ListEmptyComponent={empty}
      renderItem={({ item, index }) => (
        <ReceiptRow receipt={item} state={state} selected={split ? item.id === current?.id : false} first={!index} last={index === (receipts?.length ?? 0) - 1}
          open={() => show(item)} />
      )} />
  );
  const side = current ? (
    <>
      <Txt variant="title" accessibilityRole="header" tabular>{`Beleg ${receiptNumber(current)}`}</Txt>
      {detail}
    </>
  ) : <Txt variant="callout" tone="secondary">Wähle links einen Beleg.</Txt>;
  return <SharedFrame key="receipts" {...view} title="Belege" list={list} tools={stop} sideFit={!current} side={split ? side : undefined} />;
}

const styles = StyleSheet.create({
  reasons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm },
  card: { gap: space.xs },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  count: { minWidth: 32 },
  sums: { paddingTop: space.xs, borderTopWidth: 1, borderTopColor: color.hairline },
  reverse: { gap: space.xs },
  list: { flex: 1 },
  body: { paddingTop: space.sm },
  notice: { marginBottom: space.sm },
  loading: { gap: space.lg, paddingVertical: space.md },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.xxs, backgroundColor: color.surface },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  divider: { borderBottomWidth: 1, borderBottomColor: color.hairline },
  selected: { backgroundColor: color.accentSoft },
  pressed: { backgroundColor: color.surfacePressed },
  end: { alignItems: 'flex-end', flexShrink: 1 },
  struck: { textDecorationLine: 'line-through' },
});
