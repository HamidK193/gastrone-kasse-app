import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import type { Board, SharedTable, ShiftClient, TestCheckout, TestCheckoutResult, TestReceipt } from '../../../../packages/shift/live';
import { allPartiesFinished, openItems, partPaid, partyLabel, partyTickets, tableParties } from '../../../../packages/shift/parties';
import type { CafeConnection } from './cafe-protocol';
import { tipOf, type Tip } from './cafe-cash';
import { sheetSettled, useFreshView } from './cafe-fresh';
import { inWork } from './cafe-takeaway';
import { PaidHandover, PickupSheet } from './cafe-takeaway-view';
import { TipChoice } from './cafe-tip';
import { Banner, Button, ListGroup, ListRow, PressableScale, Segmented, Sheet, Txt, formatCents, useLayoutMetrics } from './design/index';
import { look } from './cafe-layout';
import type { TaskSize } from './cafe-density';
import { ActionButton, microOf, payKeyStyle, PlaceLine, rowBody, rows } from './cafe-rows';
import { itemStamp, openFor, settlement } from './shared-order';
import { calledName, placeName } from './place';

type Request = Omit<TestCheckout, 'key'>;
type Choice = Pick<TestCheckout, 'method' | 'serviceMode'>;
export type Checkout = {
  blocked: boolean;
  /** `leave`: Weg aus der Bestellung zum Mitnehmen, wenn das Belegblatt sie abschließt. */
  submit(request: Request, leave?: () => void): void;
  /** Beleg über alles, bis ihn der Tischstand selbst nennt. Eine Teilzahlung zählt nicht, danach ist noch etwas offen. */
  receipt(visit: string | null, partyId?: string): TestReceipt | undefined;
  /** Besuch einer Mitnahme, deren Abholung gerade das Belegblatt anbietet. Die Ansicht dahinter zeigt sie so lange nicht. */
  handover?: string | null;
};

export function ReceiptSummary({ receipt }: { receipt: TestReceipt }) {
  return (
    <ListGroup dense title="Testbeleg">
      <ListRow dense title="Belegnummer" value={receipt.number} subtitle="Kein Gästebeleg" />
      <ListRow dense title="Bestellwert" value={formatCents(receipt.totalCents)} />
      <ListRow dense title="Trinkgeld" value={formatCents(receipt.tipCents)} />
      <ListRow dense title="Gesamt" value={formatCents(receipt.totalCents + receipt.tipCents)} />
    </ListGroup>
  );
}

// This hook stays mounted during table, shift and profile navigation.
type CheckoutConnection = Pick<CafeConnection, 'checkout' | 'checkoutPending'> & {
  transport: Pick<CafeConnection['transport'], 'id'>;
};
export function useCheckout(connection: CheckoutConnection, online: boolean, refresh: () => void, board: Board | null,
  /** Für „Schon abgeholt“ im Belegblatt. */
  client?: Pick<ShiftClient, 'send'>) {
  const [pending, setPending] = useState(connection.checkoutPending);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<TestCheckoutResult & { label?: string; command: TestCheckout }>();
  const [asking, ask] = useState(false);
  const [collecting, setCollecting] = useState<string | null>();
  const leave = useRef<() => void>(undefined);
  /** `part`: Tisch und Stand vor einer Teilzahlung. */
  const [confirmed, setConfirmed] = useState<{ visit: string; partyId?: string; receipt: TestReceipt; part?: { id: number; version: number } }>();
  function groupOf(command: TestCheckout) {
    const table = board?.tables.find(t => t.id === command.tableId && t.visitId === command.visitId);
    return table && !table.takeaway && command.partyId ? partyLabel(table, command.partyId) : undefined;
  }
  const lock = useRef(false);
  async function send(command: TestCheckout) {
    if (lock.current || !online) return;
    lock.current = true;
    setSending(true);
    setPending(command);
    try {
      const response = await connection.checkout(command);
      if (response.ok) setConfirmed({ visit: command.visitId, receipt: response.receipt, partyId: command.partyId,
        ...(command.items ? { part: { id: command.tableId, version: command.expectedVersion } } : {}) });
      ask(false);
      setResult({ ...response, label: groupOf(command), command });
      setPending(null);
      refresh();
    } catch {
      // Preserve the exact request, including the version seen when the operator confirmed.
      setPending(command);
    } finally {
      lock.current = false;
      setSending(false);
    }
  }
  const part = confirmed?.part;
  /** Bis der neue Stand da ist, stünde Bezahltes noch als offen da. Verglichen wird am selben Tisch, nach einem Umzug zählt eine andere Version. */
  const behind = !!part && !!board?.tables.some(t => t.id === part.id && t.visitId === confirmed?.visit && t.version <= part.version);
  // Den Platz einer Mitnahme kann danach schon die nächste haben.
  const paying = ({ tableId, visitId }: Request) => board?.tables.find(t => t.id === tableId && (!t.takeaway || t.visitId === visitId));
  /** Mitnahme, die jetzt ganz bezahlt ist. Vor dem neuen Stand zählt, ob alle offenen Artikel in der Zahlung waren. */
  function settled(command: TestCheckout) {
    const table = paying(command), { items } = command;
    if (!table?.takeaway) return undefined;
    const all = table.version > command.expectedVersion ? allPartiesFinished(table)
      : !items || openItems(table, command.partyId ?? command.visitId).every(open => items.some(row =>
        row.ticketId === open.ticketId && row.lineIndex === open.lineIndex && row.quantity >= open.quantity));
    return all ? table : undefined;
  }
  const order = client && result?.ok ? settled(result.command) : undefined;
  const checkout: Checkout = {
    blocked: !!pending || !!result || !online || behind,
    handover: order?.visitId ?? collecting,
    submit(request, away) {
      if (pending || result || lock.current) return;
      leave.current = away;
      void send({ ...request, key: connection.transport.id() });
    },
    receipt: (visit, partyId) => !part && confirmed?.visit === visit && confirmed?.partyId === partyId ? confirmed?.receipt : undefined,
  };
  const close = () => setResult(undefined);
  /** Kennt der Stand die Zahlung noch nicht, lehnt der Server das Abholen ab. */
  const waits = !online || !order || !allPartiesFinished(order);
  async function collect() {
    if (!client || !order || waits) return;
    ask(false);
    close();
    setCollecting(order.visitId);
    const done = await client.send(order, { kind: 'pickup' });
    setCollecting(undefined);
    if (done) leave.current?.();
  }
  const notice = asking && order ? (
    <PickupSheet table={order} disabled={waits} confirm={() => void collect()} close={() => ask(false)} />
  ) : pending ? (
    <Sheet visible dismissible={false} onClose={() => {}} title="Testzahlung"
      footer={<Button title="Testzahlung prüfen" disabled={!online} loading={sending} onPress={() => void send(pending)} />}>
      <Banner tone={sending ? 'info' : 'attention'}>
        {sending ? 'Bestätigung wird abgewartet …' : 'Bestätigung fehlt. Bitte denselben Vorgang erneut prüfen.'}
      </Banner>
      <Txt variant="headline">{[placeName(paying(pending) ?? { id: pending.tableId }), groupOf(pending)].filter(Boolean).join(' · ')}</Txt>
      <Txt>{[pending.method === 'bar' ? 'Bar' : 'Karte', pending.totalCents !== undefined && formatCents(pending.totalCents),
        'Trinkgeld ' + formatCents(pending.tipCents)].filter(Boolean).join(' · ')}</Txt>
      {!online ? <Txt tone="secondary">Die Kasse wartet auf die Verbindung.</Txt> : null}
    </Sheet>
  ) : result ? (
    <Sheet visible title={result.ok ? 'Testzahlung bestätigt' : 'Testzahlung abgelehnt'} onClose={close} description={result.ok ? result.label : undefined}
      footer={order ? (
        <PaidHandover disabled={waits} wait={() => { close(); leave.current?.(); }} collect={() => { if (inWork(order)) ask(true); else void collect(); }} />
      ) : <Button title="Fertig" onPress={close} />}>
      {result.ok ? <ReceiptSummary receipt={result.receipt} /> : <Banner tone="attention">{result.message}</Banner>}
    </Sheet>
  ) : null;
  return { checkout, notice, pending };
}

/** Zahlart und Verzehrart. Beide Blätter am Tisch fragen dasselbe. */
export function PaymentChoice({ method, serviceMode, setMethod, setMode }: {
  method?: Choice['method']; serviceMode: Choice['serviceMode'];
  setMethod: (method: Choice['method']) => void; setMode: (mode: Choice['serviceMode']) => void;
}) {
  return (
    <>
      <ListGroup dense title="Zahlart">
        <ListRow dense title="Bar" control="radio" checked={method === 'bar'} onPress={() => setMethod('bar')} />
        <ListRow dense title="Karte" control="radio" checked={method === 'karte'} onPress={() => setMethod('karte')} />
      </ListGroup>
      <Segmented value={serviceMode} onChange={setMode} accessibilityLabel="Verzehrart"
        options={[{ value: 'inhouse', label: 'Im Haus' }, { value: 'takeaway', label: 'Außer Haus' }]} />
    </>
  );
}

type Payment = { checkout?: Checkout; table: SharedTable; board: Board; disabled: boolean; hasDraft: boolean; partyId?: string };

/** Was Zeile und Blatt gemeinsam wissen müssen. */
function paymentOf({ checkout, table, board, disabled, hasDraft, partyId }: Payment) {
  const tickets = partyId ? partyTickets(table, partyId) : table.tickets;
  const total = openFor(tickets.flatMap(t => t.lines), board.products);
  const available = !!board.testCheckout && !!checkout;
  const { due } = settlement(table, board, checkout?.receipt(table.visitId, partyId), partyId);
  return {
    total, available, due, groupName: partyId && tableParties(table).length > 1 ? partyLabel(table, partyId) : undefined,
    locked: !due || !available || disabled || checkout?.blocked || hasDraft || total === null || !table.visitId,
  };
}

/**
 * Das Blatt „Testzahlung“. `version` ist der Tischstand beim Öffnen. Zum Mitnehmen melden Küche und Bar oft währenddessen fertig, dort
 * zählt nur, ob sich an den offenen Artikeln etwas geändert hat. `later`: Weg hinter „Später kassieren“, sonst schließt es das Blatt.
 */
export function PaymentSheet({ version, close, later = close, done, ...payment }: Payment & { version: number; close: () => void; later?: () => void;
  /** Weg nach „Wartet auf Abholung“ und „Schon abgeholt“ im Belegblatt. */
  done?: () => void;
}) {
  const { checkout, table, board, partyId } = payment;
  const takeaway = !!table.takeaway;
  const [method, setMethod] = useState<TestCheckout['method']>();
  const [serviceMode, setMode] = useState<TestCheckout['serviceMode']>(takeaway ? 'takeaway' : 'inhouse');
  const [tip, setTip] = useState<Tip>(0);
  const { total, groupName, locked } = paymentOf(payment);
  const payer = partyId ?? table.visitId ?? '';
  /** Nach einer Teilzahlung nimmt der Server den Rest nur noch als Positionen an. */
  const rest = partPaid(table, payer);
  const tipCents = tipOf(total ?? 0, tip);
  const items = JSON.stringify(openItems(table, payer).map(item => itemStamp(item, board)));
  const [seen] = useState(items);
  const stale = takeaway ? items !== seen : version !== table.version;
  // Zum Mitnehmen kommt das Blatt nach dem Senden von selbst. Der zweite Tipp eines Doppeltipps galt noch „Bestellung senden“.
  const fresh = useFreshView();
  const leave = (act: () => void) => () => { if (!takeaway || !fresh()) act(); };
  function confirm() {
    if (!checkout || locked || stale || !method || tipCents === undefined || !table.visitId) return;
    checkout.submit({ tableId: table.id, expectedVersion: table.version, visitId: table.visitId, method, tipCents, serviceMode,
      ...(partyId ? { partyId } : {}),
      ...(rest && total !== null ? { totalCents: total,
        items: openItems(table, payer).map(({ ticketId, lineIndex, quantity }) => ({ ticketId, lineIndex, quantity })) } : {}) }, done);
    close();
  }
  return (
    <Sheet visible title="Testzahlung" onClose={leave(close)}
      description={[calledName(table), groupName, 'Es wird kein Geld bewegt.'].filter(Boolean).join(' · ')}
      footer={<>
        <Button title="Testzahlung bestätigen" size="md" disabled={locked || stale || !method || tipCents === undefined} onPress={confirm} />
        {takeaway ? <Button testID="takeaway-later" title="Später kassieren" size="md" variant="secondary" onPress={leave(later)} />
          : <Button title="Abbrechen" size="sm" variant="quiet" onPress={close} />}
      </>}>
      {stale ? <Banner tone="attention">{takeaway ? 'Bestellung' : 'Tisch'} wurde geändert. Bitte schließen und neu prüfen.</Banner> : null}
      {total !== null ? (
        <View style={look.between}>
          <Txt variant="headline">{rest ? 'Noch offen' : 'Bestellwert'}</Txt>
          <Txt variant="title" tabular>{formatCents(total)}</Txt>
        </View>
      ) : null}
      <PaymentChoice method={method} serviceMode={serviceMode} setMethod={setMethod} setMode={setMode} />
      <TipChoice total={total ?? 0} tip={tip} choose={setTip} enter={setTip} />
      {total !== null && tipCents ? <Txt variant="headline" tabular>Gesamt mit Trinkgeld {formatCents(total + tipCents)}</Txt> : null}
    </Sheet>
  );
}

type Props = Payment & {
  /** Eigener Text links vom Knopf statt Betrag und Hinweis. */
  children?: React.ReactNode;
  /** „Getrennt zahlen“, steht links neben „Kassieren“. */
  beside?: React.ReactNode;
  /** Öffnet das Blatt außerhalb dieser Zeile. Am Tisch wechselt sie beim Drehen ihre Stelle, das Blatt bliebe sonst nicht stehen. */
  pay?: () => void;
  /** Zeile in den Aufgaben, mit `place` und `open` zum Öffnen des Tischs. */
  /** Maße der Aufgabenzeile, nur mit `compact`. */
  compact?: boolean; place?: string; open?: () => void; size?: TaskSize };

export function TestPayment({ children, beside, pay, compact = false, place, open, size, ...payment }: Props) {
  const [version, setVersion] = useState<number>();
  const { fontScale } = useLayoutMetrics();
  const { total, available, due, groupName, locked } = paymentOf(payment);
  if (!due) return null;
  const price = total === null ? 'Preis prüfen' : formatCents(total);
  const small = compact ? microOf(size) : undefined;
  const summary = (
    <>
      {place ? <PlaceLine name={place} detail={groupName} size={size} /> : null}
      <View style={rows.inline}>
        <Txt variant="caption" weight={compact ? 'regular' : 'semibold'} style={small}>
          {groupName && !place ? groupName + ' · Offen' : 'Offener Gesamtbetrag'}
        </Txt>
        <Txt variant={compact ? 'caption' : 'headline'} weight="semibold" tabular style={compact ? size?.detail : undefined}>{price}</Txt>
      </View>
      {!available ? <Txt variant="caption" tone="secondary" style={small}>Kassieren ist noch nicht verfügbar. {payment.table.takeaway ? 'Die Bestellung' : 'Der Tisch'} bleibt offen.</Txt> : null}
      {payment.hasDraft ? <Txt variant="caption" tone="secondary" style={small}>Bitte zuerst den Entwurf senden oder entfernen.</Txt> : null}
    </>
  );
  const title = groupName ? groupName + ' kassieren' : 'Kassieren';
  const start = () => {
    // Nach einer Teilzahlung steht dieser Knopf wieder da, wo eben noch „Fertig“ lag.
    if (locked || !sheetSettled()) return;
    if (pay) pay();
    else setVersion(payment.table.version);
  };
  return (
    <>
      {children ?? (open && place ? (
        <PressableScale accessibilityRole="button" style={rowBody(size)} onPress={open}
          accessibilityLabel={[`${place} öffnen`, groupName, 'Kassieren', price].filter(Boolean).join(', ')}>{summary}</PressableScale>
      ) : <View style={beside ? rows.sum : rowBody(size)}>{summary}</View>)}
      {beside ? (
        <View style={[rows.keys, children ? rows.keysBeside : null]}>
          {beside}
          <Button title={title} size="sm" disabled={locked} style={payKeyStyle(fontScale, !!groupName)} onPress={start} />
        </View>
      ) : <ActionButton title={title} action={compact ? size?.button ?? { size: 'xs' } : { size: 'sm' }} disabled={locked} onPress={start} />}
      {version !== undefined ? <PaymentSheet {...payment} version={version} close={() => setVersion(undefined)} /> : null}
    </>
  );
}
