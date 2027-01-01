import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import type { Board, SharedTable, ShiftClient, TestCheckout, TestCheckoutResult, TestReceipt, UnresolvedCard } from '../../../../packages/shift/live';
import { allPartiesFinished, openItems, partPaid, partyLabel, partyTickets, tableParties } from '../../../../packages/shift/parties';
import type { CafeConnection } from './cafe-protocol';
import { chargeName, phoneMode } from './cafe-card';
import { useCardFollow } from './cafe-card-follow';
import { UnresolvedSheet } from './cafe-card-view';
import { tipOf, type Tip } from './cafe-cash';
import { sheetSettled, useFreshView, useSettled } from './cafe-fresh';
import { GuestCharge, GuestTip, PhoneWaits, useGuestOpen } from './cafe-guest-pay';
import type { CardBill, TableCards, TableCardSnapshot } from './cafe-table-card';
import { inWork } from './cafe-takeaway';
import { PaidHandover, PickupSheet } from './cafe-takeaway-view';
import { TipChoice } from './cafe-tip';
import { Banner, Button, haptic, ListGroup, ListRow, PressableScale, Segmented, Sheet, Txt, formatCents, space, useLayoutMetrics } from './design/index';
import { look } from './cafe-layout';
import type { TaskSize } from './cafe-density';
import { ActionButton, microOf, payKeyStyle, PlaceLine, rowBody, rows } from './cafe-rows';
import { itemStamp, openFor, settlement } from './shared-order';
import { calledName, placeName } from './place';

type Request = Omit<TestCheckout, 'key'>;
type Choice = Pick<TestCheckout, 'method' | 'serviceMode'>;
/** Kartengerät an Tisch und Mitnahme (AUSBAU-22-12, Abschnitt 25). */
export type CardDevice = {
  /** Der Gast hat das Gerät: Versuch offen oder Ergebnis noch zu sehen. Das Blatt dahinter wartet unsichtbar und behält seine Wahl. */
  busy: boolean;
  /** Falsch, wenn nur ein iPhone mit Zahlungsbaustein die Karte lesen kann. Dann bestätigt die Bedienung hier jede Karte von Hand. */
  usable: boolean;
  /** Macht dieses iPhone bereit, bevor der Gast es bekommt. Liefert den Satz, warum es nicht geht. */
  prepare?: () => Promise<string>;
  /** Warum an dieser Rechnung eben nichts abgebucht wurde. */
  failure(visitId: string | null, partyId?: string): string | undefined;
  dismiss(): void;
  /** Startet den Versuch. `away` wie bei `submit`, `paid` schließt das Blatt, sobald die Bedienung das Gerät nach „Bezahlt“ zurück hat. */
  charge(bill: Omit<CardBill, 'command'> & { command: Request }, ways: { away?: () => void; paid: () => void }): void;
  /** Ein eigener Versuch, der hier schon entschieden ist. */
  decided(key: string): boolean;
  /** Ungeklärte Zahlungen anderer Geräte. */
  unresolved: UnresolvedCard[];
  inspect(entry: UnresolvedCard): void;
};
export type Checkout = {
  blocked: boolean;
  /** `leave`: Weg aus der Bestellung zum Mitnehmen, wenn das Belegblatt sie abschließt. */
  submit(request: Request, leave?: () => void): void;
  /** Beleg über alles, bis ihn der Tischstand selbst nennt. Eine Teilzahlung zählt nicht, danach ist noch etwas offen. */
  receipt(visit: string | null, partyId?: string): TestReceipt | undefined;
  /** Besuch einer Mitnahme, deren Abholung gerade das Belegblatt anbietet. Die Ansicht dahinter zeigt sie so lange nicht. */
  handover?: string | null;
  /** Fehlt ohne `board.cardCheckout`, dann bestätigt die Bedienung jede Karte von Hand. */
  device?: CardDevice;
};
const never = () => () => {};
const nothing = () => undefined;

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
  client?: Pick<ShiftClient, 'send'>,
  /** Nur für Personen, die an Tisch und Mitnahme kassieren. */
  cards?: TableCards) {
  const [pending, setPending] = useState(connection.checkoutPending);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<TestCheckoutResult & { label?: string; command: TestCheckout }>();
  const [asking, ask] = useState(false);
  const [collecting, setCollecting] = useState<string | null>();
  const leave = useRef<() => void>(undefined);
  /** `part`: Tisch und Stand vor einer Teilzahlung. */
  const [confirmed, setConfirmed] = useState<{ key: string; visit: string; partyId?: string; receipt: TestReceipt; part?: { id: number; version: number } }>();
  function groupOf(command: TestCheckout) {
    const table = board?.tables.find(t => t.id === command.tableId && t.visitId === command.visitId);
    return table && !table.takeaway && command.partyId ? partyLabel(table, command.partyId) : undefined;
  }
  const card = useSyncExternalStore<TableCardSnapshot | undefined>(cards?.subscribe ?? never, cards?.getSnapshot ?? nothing, cards?.getSnapshot ?? nothing);
  useCardFollow(cards, online, card?.pending?.command.key, card?.other);
  const { pending: charge, done, verdict, refused, other } = card ?? {};
  // Bezahlt über das Gerät: Ab hier gilt dasselbe wie nach „Testzahlung bestätigen“, auch wenn die App dazwischen neu gestartet ist.
  if (done && result?.command !== done.command) {
    const { command, receipt } = done;
    setConfirmed({ key: command.key, visit: command.visitId, receipt, partyId: command.partyId, ...(command.items ? { part: { id: command.tableId, version: command.expectedVersion } } : {}) });
    setResult({ key: command.key, ok: true, receipt, label: groupOf(command), command });
  }
  const paidBack = useRef<() => void>(undefined);
  const key = charge?.command.key;
  const previous = useRef(key);
  useEffect(() => {
    if (previous.current && previous.current !== key) {
      const ended = cards?.getSnapshot().verdict;
      if (ended?.paid) haptic.success();
      else if (ended) haptic.error();
      // Der Tisch ist bezahlt oder wieder frei, auch nach einem Abbruch.
      refresh();
    }
    previous.current = key;
  }, [cards, key, refresh]);
  const lock = useRef(false);
  async function send(command: TestCheckout) {
    if (lock.current || !online) return;
    lock.current = true;
    setSending(true);
    setPending(command);
    try {
      const response = await connection.checkout(command);
      if (response.ok) setConfirmed({ key: command.key, visit: command.visitId, receipt: response.receipt, partyId: command.partyId,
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
  const behind = !!part && !!board?.tables.some(t => t.id === part.id && t.visitId === confirmed?.visit && (t.version <= part.version || t.card?.key === confirmed.key));
  // Den Platz einer Mitnahme kann danach schon die nächste haben.
  const paying = ({ tableId, visitId }: Request) => board?.tables.find(t => t.id === tableId && (!t.takeaway || t.visitId === visitId));
  /** Mitnahme, die jetzt ganz bezahlt ist. Vor dem neuen Stand zählt, ob alle offenen Artikel in der Zahlung waren. */
  function settled(command: TestCheckout) {
    const table = paying(command), { items } = command;
    if (!table?.takeaway) return undefined;
    const all = table.version > command.expectedVersion && table.card?.key !== command.key ? allPartiesFinished(table)
      : !items || openItems(table, command.partyId ?? command.visitId).every(open => items.some(row =>
        row.ticketId === open.ticketId && row.lineIndex === open.lineIndex && row.quantity >= open.quantity));
    return all ? table : undefined;
  }
  const order = client && result?.ok ? settled(result.command) : undefined;
  const checkout: Checkout = {
    blocked: !!pending || !!result || !online || behind || !!charge || !!verdict,
    handover: order?.visitId ?? collecting,
    submit(request, away) {
      if (pending || result || lock.current) return;
      leave.current = away;
      void send({ ...request, key: connection.transport.id() });
    },
    receipt: (visit, partyId) => !part && confirmed?.visit === visit && confirmed?.partyId === partyId ? confirmed?.receipt : undefined,
  };
  const close = () => {
    setResult(undefined);
    cards?.next();
  };
  /** Nach „Bezahlt“ folgt das gewohnte Belegblatt, nach einer Ablehnung wieder das Blatt der Bedienung. */
  const handBack = () => {
    if (verdict?.paid) paidBack.current?.();
    cards?.handBack();
  };
  if (cards && board && (board.cardCheckout || charge || verdict)) checkout.device = {
    busy: !!charge || !!verdict, usable: !!cards.device(board), prepare: cards.preparing(board),
    failure: (visitId, partyId) => card?.failure?.visitId === visitId && card.failure.partyId === partyId ? card.failure.text : undefined,
    dismiss: cards.dismiss,
    charge(bill, { away, paid }) {
      if (checkout.blocked || lock.current) return;
      leave.current = away;
      paidBack.current = paid;
      cards.begin({ ...bill, phone: phoneMode(board.card) });
    },
    decided: cards.decided, unresolved: cards.unresolved(board), inspect: entry => cards.inspect(entry),
  };
  /** Nur solange genau dieselben Artikel offen sind, gilt der Betrag noch, den der Gast gesehen hat. */
  const same = refused && board ? paying(refused.command) : undefined;
  const repeatable = cards && board && refused && same && verdict && !verdict.paid && verdict.again
    && billStamp(same, refused.command.partyId, board, refused.command.items) === refused.seen ? () => cards.retryCard(same.version) : undefined;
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
  const notice = cards && card && (charge || verdict) ? (
    <GuestCharge venue={board?.venue ?? ''} online={online} card={board?.card} verdict={verdict ?? null} reason={card.reason} outcome={card.outcome} phone={card.phone}
      charge={charge ? { card: charge.card, amountCents: charge.totalCents + charge.command.tipCents } : undefined}
      answer={cards.simulate} cancel={cards.cancelCard} check={() => void cards.follow()} done={handBack} again={repeatable} />
  ) : cards && other ? (
    <UnresolvedSheet key={other.key} cards={cards} other={other} online={online} card={board?.card} close={() => cards.inspect(null)} />
  ) : asking && order ? (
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
      ) : done ? <FinishButton close={close} /> : <Button title="Fertig" onPress={close} />}>
      {done?.late ? <Banner tone="attention">Der Abbruch kam zu spät. Die Karte war schneller, es ist bezahlt.</Banner> : null}
      {result.ok ? <ReceiptSummary receipt={result.receipt} /> : <Banner tone="attention">{result.message}</Banner>}
    </Sheet>
  ) : null;
  return { checkout, notice, pending: pending ?? charge?.command ?? null };
}

/** Nach der Ansicht für den Gast liegt er dort, wo eben „Zurück an die Bedienung“ stand. Der zweite Tipp eines Doppeltipps schließt es nicht. */
function FinishButton({ close }: { close: () => void }) {
  const fresh = useFreshView();
  return <Button title="Fertig" onPress={() => { if (!fresh()) close(); }} />;
}

/** Was an dieser Rechnung offen ist, mit Mengen und Preisen. Mit `items` nur, was gerade gezahlt wird. */
export function billStamp(table: SharedTable, partyId: string | undefined, board: Board, items?: TestCheckout['items']) {
  const open = openItems(table, partyId ?? table.visitId ?? '');
  return JSON.stringify((items ? open.filter(row => items.some(item => item.ticketId === row.ticketId && item.lineIndex === row.lineIndex)) : open)
    .map(item => itemStamp(item, board)));
}

/** Karte über das Gerät, in „Testzahlung“ und „Getrennt zahlen“ gleich. `stale`: Die Rechnung ist nicht mehr die gezeigte. */
export function useGuestPay({ checkout, method, stale }: { checkout?: Checkout; method?: Choice['method']; stale: boolean }) {
  const device = checkout?.device?.usable || checkout?.device?.busy ? checkout.device : undefined;
  /** Von Hand, wenn das Gerät ausfällt. */
  const [manual, setManual] = useState(false);
  const [shown, show] = useState(false);
  const swap = useSettled();
  const active = !!device && method === 'karte' && !manual;
  const { waiting, trouble, open } = useGuestOpen(device?.prepare, active && !stale, () => show(true));
  if (shown && (!active || stale)) show(false);
  const change = (act: () => void) => () => {
    if (!swap.settled()) return;
    swap.change();
    act();
  };
  return {
    device, active, shown, waiting, trouble, settled: swap.settled,
    open: change(() => { device?.dismiss(); open(); }),
    back: () => { swap.change(); show(false); },
    /** Kleine Taste unter dem Hauptknopf. */
    byHand: !device || method !== 'karte' ? null : active
      ? <Button testID="card-manual" title="Von Hand bestätigen" variant="quiet" size="sm" onPress={change(() => { device.dismiss(); setManual(true); })} />
      : <Button testID="card-device" title="Zurück zum Kartengerät" variant="quiet" size="sm" onPress={change(() => setManual(false))} />,
  };
}

/** Stille Tasten unter dem Hauptknopf eines Blatts, zu zweit nebeneinander. */
export function QuietKeys({ children }: { children: React.ReactNode }) {
  return React.Children.toArray(children).length > 1 ? <View style={quietRow}>{children}</View> : <>{children}</>;
}
const quietRow = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.xs } as const;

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

/** Kartenzahlung, die an diesem Tisch gerade läuft. Bis sie entschieden ist, ändert sich an der Rechnung nichts. */
export const chargeAt = ({ card }: SharedTable, checkout?: Checkout) => card && !checkout?.device?.decided(card.key) ? card : undefined;

type Payment = { checkout?: Checkout; table: SharedTable; board: Board; disabled: boolean; hasDraft: boolean; partyId?: string };

/** Was Zeile und Blatt gemeinsam wissen müssen. */
function paymentOf({ checkout, table, board, disabled, hasDraft, partyId }: Payment) {
  const tickets = partyId ? partyTickets(table, partyId) : table.tickets;
  const total = openFor(tickets.flatMap(t => t.lines), board.products);
  const available = !!board.testCheckout && !!checkout;
  const { due } = settlement(table, board, checkout?.receipt(table.visitId, partyId), partyId);
  /** Läuft hier schon eine Kartenzahlung, steht sie statt der Knöpfe da. */
  const charge = chargeAt(table, checkout);
  return {
    total, available, due, charge, groupName: partyId && tableParties(table).length > 1 ? partyLabel(table, partyId) : undefined,
    locked: !due || !available || disabled || checkout?.blocked || !!charge || hasDraft || total === null || !table.visitId,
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
  const { total, groupName, charge, locked } = paymentOf(payment);
  const payer = partyId ?? table.visitId ?? '';
  /** Nach einer Teilzahlung nimmt der Server den Rest nur noch als Positionen an. */
  const rest = partPaid(table, payer);
  const tipCents = tipOf(total ?? 0, tip);
  const items = JSON.stringify(openItems(table, payer).map(item => itemStamp(item, board)));
  const [seen] = useState(items);
  /** Seit der Gast den Betrag gesehen hat, zählen auch am Tisch nur noch die Artikel. Der Versuch selbst ändert den Stand. */
  const [presented, present] = useState(false);
  const stale = takeaway || presented ? items !== seen : version !== table.version;
  const guest = useGuestPay({ checkout, method, stale });
  // Zum Mitnehmen kommt das Blatt nach dem Senden von selbst. Der zweite Tipp eines Doppeltipps galt noch „Bestellung senden“.
  const fresh = useFreshView();
  const leave = (act: () => void) => () => { if (!takeaway || !fresh()) act(); };
  function confirm() {
    if (!checkout || locked || stale || !method || tipCents === undefined || !table.visitId) return;
    const command = { tableId: table.id, expectedVersion: table.version, visitId: table.visitId, method, tipCents, serviceMode,
      ...(partyId ? { partyId } : {}),
      ...(rest && total !== null ? { totalCents: total,
        items: openItems(table, payer).map(({ ticketId, lineIndex, quantity }) => ({ ticketId, lineIndex, quantity })) } : {}) };
    if (guest.device && guest.active) {
      if (total === null) return;
      guest.back();
      guest.device.charge({ command, totalCents: total, seen: billStamp(table, partyId, board, command.items) }, { away: done, paid: close });
      return;
    }
    checkout.submit(command, done);
    shut();
  }
  /** Der Grund einer Ablehnung gilt nur, solange dieses Blatt offen ist. */
  function shut() {
    guest.device?.dismiss();
    close();
  }
  if (guest.device?.busy) return null;
  if (guest.shown && total !== null) return (
    <GuestTip venue={board.venue} total={total} tip={tip} change={setTip} online={!payment.disabled} simulated={board.card?.simulated} next={confirm} back={guest.back} />
  );
  const failure = guest.trouble || guest.device?.failure(table.visitId, partyId);
  return (
    <Sheet visible title="Testzahlung" onClose={leave(() => { if (guest.settled()) shut(); })}
      description={[calledName(table), groupName, 'Es wird kein Geld bewegt.'].filter(Boolean).join(' · ')}
      footer={<>
        <PhoneWaits waiting={guest.waiting} />
        {guest.active ? <Button testID="guest-pay-open" title="Dem Gast zeigen" size="md" loading={guest.waiting} disabled={locked || stale || total === null || tipCents === undefined} onPress={leave(() => { present(true); guest.open(); })} />
          : <Button title="Testzahlung bestätigen" size="md" disabled={locked || stale || !method || tipCents === undefined} onPress={confirm} />}
        {takeaway ? <Button testID="takeaway-later" title="Später kassieren" size="md" variant="secondary" onPress={leave(later)} /> : null}
        <QuietKeys>
          {takeaway ? null : <Button title="Abbrechen" size="sm" variant="quiet" onPress={shut} />}
          {guest.byHand}
        </QuietKeys>
      </>}>
      {charge ? <Banner tone="info">{chargeName(charge)}</Banner> : failure && !stale ? <Banner tone="attention">{failure}</Banner> : null}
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
  const { total, available, due, charge, groupName, locked } = paymentOf(payment);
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
      {charge ? <Txt variant="caption" weight="semibold" style={small}>{chargeName(charge)}</Txt>
        : payment.hasDraft ? <Txt variant="caption" tone="secondary" style={small}>Bitte zuerst den Entwurf senden oder entfernen.</Txt> : null}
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
          accessibilityLabel={[`${place} öffnen`, groupName, charge ? chargeName(charge) : 'Kassieren', price].filter(Boolean).join(', ')}>{summary}</PressableScale>
      ) : <View style={beside ? rows.sum : rowBody(size)}>{summary}</View>)}
      {charge ? null : beside ? (
        <View style={[rows.keys, children ? rows.keysBeside : null]}>
          {beside}
          <Button title={title} size="sm" disabled={locked} style={payKeyStyle(fontScale, !!groupName)} onPress={start} />
        </View>
      ) : <ActionButton title={title} action={compact ? size?.button ?? { size: 'xs' } : { size: 'sm' }} disabled={locked} onPress={start} />}
      {version !== undefined ? <PaymentSheet {...payment} version={version} close={() => setVersion(undefined)} /> : null}
    </>
  );
}
