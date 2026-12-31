import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import type { Board, SharedTable, TestCheckout, TestCheckoutResult, TestReceipt } from '../../../../packages/shift/live';
import { openItems, partPaid, partyLabel, partyTickets, tableParties } from '../../../../packages/shift/parties';
import type { CafeConnection } from './cafe-protocol';
import { tipOf, type Tip } from './cafe-cash';
import { sheetSettled } from './cafe-fresh';
import { TipChoice } from './cafe-tip';
import { Banner, Button, ListGroup, ListRow, PressableScale, Segmented, Sheet, Txt, formatCents, useLayoutMetrics } from './design/index';
import { look } from './cafe-layout';
import type { TaskSize } from './cafe-density';
import { ActionButton, microOf, payKeyStyle, PlaceLine, rowBody, rows } from './cafe-rows';
import { openFor, settlement } from './shared-order';
import { placeName } from './place';

type Request = Omit<TestCheckout, 'key'>;
type Choice = Pick<TestCheckout, 'method' | 'serviceMode'>;
export type Checkout = {
  blocked: boolean;
  submit(request: Request): void;
  /** Beleg über alles, bis ihn der Tischstand selbst nennt. Eine Teilzahlung zählt nicht, danach ist noch etwas offen. */
  receipt(visit: string | null, partyId?: string): TestReceipt | undefined;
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
export function useCheckout(connection: CheckoutConnection, online: boolean, refresh: () => void, board: Board | null) {
  const [pending, setPending] = useState(connection.checkoutPending);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<TestCheckoutResult & { label?: string }>();
  /** `part`: Tisch und Stand vor einer Teilzahlung. */
  const [confirmed, setConfirmed] = useState<{ visit: string; partyId?: string; receipt: TestReceipt; part?: { id: number; version: number } }>();
  function groupOf(command: TestCheckout) {
    const table = board?.tables.find(t => t.id === command.tableId && t.visitId === command.visitId);
    return table && command.partyId ? partyLabel(table, command.partyId) : undefined;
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
      setResult({ ...response, label: groupOf(command) });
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
  const checkout: Checkout = {
    blocked: !!pending || !!result || !online || behind,
    submit(request) {
      if (!pending && !result && !lock.current) void send({ ...request, key: connection.transport.id() });
    },
    receipt: (visit, partyId) => !part && confirmed?.visit === visit && confirmed?.partyId === partyId ? confirmed?.receipt : undefined,
  };
  const close = () => setResult(undefined);
  const notice = pending ? (
    <Sheet visible dismissible={false} onClose={() => {}} title="Testzahlung"
      footer={<Button title="Testzahlung prüfen" disabled={!online} loading={sending} onPress={() => void send(pending)} />}>
      <Banner tone={sending ? 'info' : 'attention'}>
        {sending ? 'Bestätigung wird abgewartet …' : 'Bestätigung fehlt. Bitte denselben Vorgang erneut prüfen.'}
      </Banner>
      <Txt variant="headline">{[placeName(board?.tables.find(t => t.id === pending.tableId) ?? { id: pending.tableId }), groupOf(pending)].filter(Boolean).join(' · ')}</Txt>
      <Txt>{[pending.method === 'bar' ? 'Bar' : 'Karte', pending.totalCents !== undefined && formatCents(pending.totalCents),
        'Trinkgeld ' + formatCents(pending.tipCents)].filter(Boolean).join(' · ')}</Txt>
      {!online ? <Txt tone="secondary">Die Kasse wartet auf die Verbindung.</Txt> : null}
    </Sheet>
  ) : result ? (
    <Sheet visible title={result.ok ? 'Testzahlung bestätigt' : 'Testzahlung abgelehnt'} onClose={close} description={result.ok ? result.label : undefined}
      footer={<Button title="Fertig" onPress={close} />}>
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

/** Das Blatt „Testzahlung“. `version` ist der Tischstand beim Öffnen. */
export function PaymentSheet({ version, close, ...payment }: Payment & { version: number; close: () => void }) {
  const { checkout, table, partyId } = payment;
  const [method, setMethod] = useState<TestCheckout['method']>();
  const [serviceMode, setMode] = useState<TestCheckout['serviceMode']>('inhouse');
  const [tip, setTip] = useState<Tip>(0);
  const { total, groupName, locked } = paymentOf(payment);
  const payer = partyId ?? table.visitId ?? '';
  /** Nach einer Teilzahlung nimmt der Server den Rest nur noch als Positionen an. */
  const rest = partPaid(table, payer);
  const tipCents = tipOf(total ?? 0, tip);
  const stale = version !== table.version;
  function confirm() {
    if (!checkout || locked || stale || !method || tipCents === undefined || !table.visitId) return;
    checkout.submit({ tableId: table.id, expectedVersion: table.version, visitId: table.visitId, method, tipCents, serviceMode,
      ...(partyId ? { partyId } : {}),
      ...(rest && total !== null ? { totalCents: total,
        items: openItems(table, payer).map(({ ticketId, lineIndex, quantity }) => ({ ticketId, lineIndex, quantity })) } : {}) });
    close();
  }
  return (
    <Sheet visible title="Testzahlung" onClose={close}
      description={[placeName(table), groupName, 'Es wird kein Geld bewegt.'].filter(Boolean).join(' · ')}
      footer={<>
        <Button title="Testzahlung bestätigen" size="md" disabled={locked || stale || !method || tipCents === undefined} onPress={confirm} />
        <Button title="Abbrechen" size="sm" variant="quiet" onPress={close} />
      </>}>
      {stale ? <Banner tone="attention">Tisch wurde geändert. Bitte schließen und neu prüfen.</Banner> : null}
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
      {!available ? <Txt variant="caption" tone="secondary" style={small}>Kassieren ist noch nicht verfügbar. Der Tisch bleibt offen.</Txt> : null}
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
