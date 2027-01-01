import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, Line, SharedTable, Ticket } from '../../../../packages/shift/live';
import {
  Banner, Button, Card, EmptyState, Field, Icon, ListGroup, ListRow, PressableScale, Sheet, StatusBadge, Txt,
  color, formatCents, radius, space, tone as tones, useLayoutMetrics, type Tone,
} from './design/index';
import { lineKey, optionQuote, orderCatalog, type OrderItem } from '../../../../packages/shift/order-options';
import { allPartiesFinished, openItems, partyFinished, partyLabel, partyTickets, tableParties, type OpenItem } from '../../../../packages/shift/parties';
import { byName } from '../../../../packages/shift/sort';
import { takeawayDesk } from '../../../../packages/shift/takeaway';
import { CloseParty, GuestCount, guests as guestCount, GuestSheet, MoveDraft, NewParty, PartyAdd, PartyBar } from './cafe-parties';
import { asksFirst, OptionsSheet, quickLine, startSelection, type Selection } from './cafe-options';
import { CatalogTools, Folders, useCatalogPath } from './cafe-catalog';
import { chargeName } from './cafe-card';
import { UnresolvedRow } from './cafe-card-view';
import { chargeAt, PaymentSheet, ReceiptSummary, TestPayment } from './cafe-checkout';
import { BonLines } from './cafe-bon-lines';
import { ClearActivity, EndingSheet, VisitEnd, type Ending } from './cafe-visit';
import { deskOf, firstOpenParty } from './cafe-desk';
import { lineChars, orderRow, sidePanel, sideText, sideWidth, touchTarget } from './cafe-density';
import { sheetSettled, useFreshView, useSettled } from './cafe-fresh';
import { look } from './cafe-layout';
import { MoveButton, MoveSheet, relocatable } from './cafe-move';
import { underway, type OpeningPhase } from './cafe-opening';
import { CatalogTiles, ProductGrid, type ProductProps } from './cafe-products';
import type { Scroller } from './cafe-reveal';
import { DiscardDraft, DraftLines, OrderBar, type DraftFocus } from './cafe-review';
import { useSizeControl } from './cafe-size-control';
import { PaidParts, SplitSheet } from './cafe-split';
import { TableSummary } from './cafe-table-summary';
import { inWork, takeawayState } from './cafe-takeaway';
import { PickupSheet, TakeawayHandover, TakeawayName } from './cafe-takeaway-view';
import { Articles, CompactRow, payKeyStyle, rowBody, rows, stackedRow } from './cafe-rows';
import { pilot } from './pilot';
import { calledName, placeName } from './place';
import { SharedFrame, TicketLines, type ShiftView } from './shared-frame';
import {
  canClear, changeQuantity, configureLine, matchesSearch, openFor, paidFor, settlement, splittable, stationName, timeOf,
} from './shared-order';

interface Props {
  view: ShiftView;
  board: Board;
  table: SharedTable;
  leave: () => void;
  onUpdate: (next: SharedTable | null) => void;
  clearVersion?: number;
  /** „Kassieren“ steht gleich offen. */
  payVersion?: number;
  initialPartyId?: string;
}

/** Weg des Entwurfs zum Bon. Eine eigene Seite dafür gibt es nicht mehr (AUSBAU-22-12, Abschnitt 17). */
type Stage = {
  /** Am Handy liegt der Entwurf über den Artikeln. */
  open?: boolean;
  /** „Bestellung senden“ ist angetippt. Ist der Entwurf danach leer, kam die Bestellung an, auch wenn die Antwort spät war. */
  sent?: boolean;
  /** Die Zeile, wegen der nicht gesendet wurde. */
  focus?: DraftFocus;
  /** Neue Preise, die der Entwurf schon gezeigt hat. */
  prices?: string;
};
const idle: Stage = {};
/** Offenes Blatt zu Gästen und Gruppen. Es gilt nur für den Besuch und die Gruppe, an denen es aufging. */
type Dialog = { visit: string | null; group?: string } & (
  | { kind: 'guests'; count: number } | { kind: 'party' | 'close'; version: number } | { kind: 'end'; ending: Ending });
type Question = Dialog extends infer D ? D extends Dialog ? Omit<D, 'visit' | 'group'> : never : never;
const openingText: Record<OpeningPhase, string> = {
  frei: 'Noch frei', oeffnet: 'Wird geöffnet …', unklar: 'Antwort fehlt', abgelehnt: 'Nicht geöffnet', offen: '',
};

export function ServiceTable({ view, board, table, leave, onUpdate, clearVersion, payVersion, initialPartyId }: Props) {
  const { client, state } = view;
  /** Bestellung zum Mitnehmen: ein Besuch ohne Tisch, Gäste und Gruppen. Er endet mit „Abgeholt“. */
  const takeaway = !!table.takeaway;
  /** Sie ist noch nicht gesendet. Bis dahin kennt sie nur dieses Gerät. */
  const starting = table.id === takeawayDesk;
  const [placing, place] = useState(starting);
  const [settledBefore] = useState(() => allPartiesFinished(table));
  const [collecting, setCollecting] = useState(false);
  const entered = useFreshView();
  const { width, height, fontScale } = useLayoutMetrics();
  const split = !!view.cafe && sideWidth(width) > 0;
  /** In der schmalen Spalte am iPad hoch passt ein langer Knopf nicht mehr neben seinen Text. */
  const narrow = split && sideText(width) < 340;
  /** Mit der Zahl allein passt der Kopf dort in eine Zeile. In der schmalsten Spalte bricht er ohnehin um und nennt sie ganz. */
  const short = narrow && sideText(width) >= 290;
  const prompt = [styles.prompt, height >= 700 && { marginTop: height * 0.1 }];
  /** Vorbelegung am freien Tisch. Danach gilt die Zahl am Server. */
  const [guests, setGuests] = useState(Math.min(2, table.seats));
  const [stage, setStage] = useState(idle);
  const [clearing, setClearing] = useState<number | null>(clearVersion ?? null);
  const [selection, select] = useState<Selection>();
  const desk = deskOf(client);
  useSyncExternalStore(desk.subscribe, desk.getSnapshot, desk.getSnapshot);
  const disabled = state.status !== 'online';
  const parties = board.tableParties && table.status === 'open' ? tableParties(table) : [];
  const [chosen, choose] = useState(() => initialPartyId ?? parties.find(p => !partyFinished(p))?.id);
  const [moving, move] = useState<{ index: number; line: Line; version: number; revision?: number }>();
  const path = useCatalogPath();
  const sizing = useSizeControl('catalog', { enabled: !!view.cafe, header: true, pictured: board.products.some(product => product.photo) });
  /** Am Handy: Die Bons sind aufgeklappt. */
  const [expanded, expand] = useState(false);
  /** Kurz nach dem Erscheinen der Leiste unten sendet kein Tipp: Er galt dem Artikel, der eben noch an dieser Stelle lag. */
  const bar = useSettled();
  /** Rollbereich mit dem Entwurf, rechts am iPad oder die eigene Ebene am Handy. */
  const scroller = useRef<Scroller>(null);
  /** „Getrennt zahlen“ ist offen, mit den Artikeln, die beim Öffnen offen waren. */
  const [dividing, divide] = useState<OpenItem[]>();
  /** „Kassieren“ ist offen, mit dem Tischstand beim Öffnen. */
  const [paying, pay] = useState(payVersion);
  const [relocating, relocate] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const free = table.status === 'free';
  /** Bis zum ersten Artikel weiß nur dieses Gerät von der Auswahl, der Tisch bleibt für alle frei. */
  const opening = desk.at(table);
  const current = chosen ? parties.find(p => p.id === chosen) : parties.length ? firstOpenParty(table) ?? parties[0] : undefined;
  const groupId = current?.id;
  const groupName = groupId && parties.length > 1 ? partyLabel(table, groupId) : undefined;
  const lines = free ? opening.lines : client.getDraft(table, groupId);
  const reset = () => { setStage(idle); expand(false); path.showFolders(); };
  // A replay can confirm the order after the original send() has already returned.
  if ((stage.open || stage.sent) && lines.length === 0) reset();
  const options = !!view.cafe && !!board.orderOptions;
  const quoted = lines.map(line => {
    const product = board.products.find(p => p.id === line.productId);
    const quote = product && (options ? optionQuote(product, line.options) : { cents: product.cents, labels: [] });
    return { line, product, quote, before: quote ? desk.before(table, groupId, line, quote.cents) : undefined };
  });
  useEffect(() => desk.note(board, table, groupId, quoted.map(({ line, quote }) => ({ line, cents: quote?.cents }))));
  const title = placeName(table);
  const frame = { ...view, title: starting ? title : calledName(table), onBack: leave };
  const party = guestCount(table.guests);
  const shown = dialog && dialog.visit === table.visitId && dialog.group === groupId ? dialog : undefined;
  if (dialog && !shown) setDialog(undefined);
  const ask = (question?: Question) => setDialog(question && { ...question, visit: table.visitId, group: groupId });
  const endingSheet = (visit: Omit<React.ComponentProps<typeof EndingSheet>, 'ending' | 'change' | 'close' | 'onClose'>) => shown?.kind === 'end' && board.teamOperations ? (
    <EndingSheet {...visit} ending={shown.ending} change={ending => ask({ kind: 'end', ending })} close={() => ask()} onClose={() => onUpdate(null)} />
  ) : null;
  const hintText = desk.hint(table);
  const checkout = view.cafe?.checkout;
  /** Kartenzahlung an diesem Besuch, meist von einem anderen Gerät. Küche und Bar arbeiten weiter, an der Rechnung ändert sich nichts. */
  const charge = chargeAt(table, checkout);
  const unresolved = checkout?.device?.unresolved.find(({ key }) => key === table.card?.key);
  const hint = hintText || unresolved ? (
    <View style={styles.hint}>
      {hintText ? <Banner tone="attention" onDismiss={() => desk.dismiss(table)}>{hintText}</Banner> : null}
      {unresolved ? <UnresolvedRow entry={unresolved} open={() => { if (sheetSettled()) checkout?.device?.inspect(unresolved); }} /> : null}
    </View>
  ) : null;

  if (table.status === 'seated') {
    const visit = { view, board, table, orders: [], paid: false, hasDraft: () => !!client.getDraft(table).length };
    return (
      <>
        <SharedFrame {...frame} tools={hint}>
          <Card style={prompt} padding="lg">
            <Txt variant="title">{table.room} · {party}</Txt>
            <Txt>Der Empfang hat diese Gruppe bereits platziert.</Txt>
            <Button
              title="Tisch übernehmen"
              size="md"
              disabled={disabled}
              onPress={() => void client.send(table, { kind: 'take' })}
            />
            <VisitEnd {...visit} begin={ending => ask({ kind: 'end', ending })} />
          </Card>
        </SharedFrame>
        {endingSheet(visit)}
      </>
    );
  }
  if (table.status === 'cleaning') {
    const completion = board.completedVisits?.find(visit => visit.visitId === table.visitId && visit.tableId === table.id);
    return (
      <SharedFrame {...frame}>
        <Card style={prompt} padding="lg">
          <Txt variant="title">Tisch reinigen</Txt>
          <Txt>Der Tisch ist abgeräumt. Erst nach der Reinigung kann der Empfang ihn neu besetzen.</Txt>
          {completion ? <ClearActivity confirmation={completion} /> : null}
          <Button
            title="Gereinigt und freigeben"
            size="md"
            icon="check"
            disabled={disabled}
            onPress={async () => {
              if (await client.send(table, { kind: 'clean' })) onUpdate(null);
            }}
          />
        </Card>
      </SharedFrame>
    );
  }

  if (board.tableParties && !free && !current) return (
    <SharedFrame {...frame}>
      <EmptyState title="Gruppe nicht mehr verfügbar" action={{ label: 'Tisch neu wählen', onPress: leave }} />
    </SharedFrame>
  );
  const { receipt: paid, due } = free ? { receipt: undefined, due: false } : settlement(table, board, checkout?.receipt(table.visitId, groupId), groupId);
  const finished = !!paid || !!current?.closed;
  // Kam inzwischen etwas dazu, das noch nicht serviert ist, gibt es nichts zu kassieren. Das Blatt kommt danach nicht von selbst wieder.
  if (paying !== undefined && !due) pay(undefined);
  // Die gesendete Mitnahme ist im Stand angekommen, auch erst nach einer Störung. Zum Mitnehmen wird meist gleich bezahlt.
  if (placing && !starting) {
    place(false);
    if (due && checkout && board.testCheckout) pay(table.version);
  }
  // Der Entwurf einer Mitnahme braucht keine Verbindung. Gesperrt ist er nur, solange die Antwort auf das Senden fehlt.
  const locked = starting ? state.status === 'pending' || state.status === 'uncertain' : disabled || !!charge;
  const editable = free || (!finished && !locked && table.status === 'open');
  const groupProps = current && { party: current, table, client, board, disabled: disabled || !!checkout?.blocked || !!charge };
  const groups = groupProps && parties.length > 1 ? <PartyBar {...groupProps} choose={id => {
    choose(id); setStage(idle); select(undefined); move(undefined); divide(undefined); pay(undefined); relocate(false); setClearing(null); expand(false);
  }} /> : null;
  /** Mit `adds` kommt etwas dazu, am freien Tisch öffnet ihn der erste Artikel. Falsch: Es blieb alles, wie es war. */
  const change = (update: (lines: Line[]) => Line[] | null, adds: boolean) => {
    if (!lines.length) bar.change();
    if (free) return desk.edit(table, guests, update, adds);
    const next = update(client.getDraft(table, groupId));
    if (next) client.setDraft(table, next, groupId);
    return !!next;
  };
  const adjust = (id: string | Line, delta: -1 | 1) => {
    if (editable || (!groupId && paid && !disabled && delta < 0)) change(kept => changeQuantity(kept, id, delta), delta > 0);
  };
  const hasDraft = () => parties.length ? parties.some(p => client.getDraft(table, p.id).length) : !!client.getDraft(table).length;
  const clearable = canClear(table, lines, board, paid) && !checkout?.blocked && !charge && !hasDraft();
  if (clearable && clearing === table.version) {
    return (
      <SharedFrame {...frame} onBack={() => setClearing(null)}>
        <Card style={prompt} padding="lg">
          <Txt variant="title">Sind die Gäste gegangen?</Txt>
          <Txt>Bestätige erst, wenn der Tisch abgeräumt ist. Danach steht die Reinigung an.</Txt>
          {!board.testCheckout && !board.requiresCheckout ? <Txt tone="secondary" variant="callout">Die gemeinsame Schicht erfasst keine Zahlungen.</Txt> : null}
          <Button
            title="Abgeräumt"
            size="md"
            disabled={disabled}
            onPress={async () => {
              if (disabled || !clearable || hasDraft()) return;
              if (await client.send(table, { kind: 'clear' })) {
                const current = client.getSnapshot().board?.tables.find(t => t.id === table.id);
                onUpdate(current?.status === 'cleaning' && current.version === table.version + 1 ? current : null);
              }
              setClearing(null);
            }}
          />
          <Button title="Abbrechen" size="sm" variant="quiet" onPress={() => setClearing(null)} />
        </Card>
      </SharedFrame>
    );
  }

  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const items = options ? orderCatalog(board.products, view.cafe?.profile)
    : board.products.map(p => ({ id: p.id, name: p.name, products: [p] }));
  const catalog = !finished && view.cafe && path.look(board, view.cafe.profile, items, lines);
  const revision = view.cafe && board.catalogRevision !== undefined ? { catalogRevision: board.catalogRevision } : {};
  const selected = !finished && options && selection && items.find(item => item.id === selection.itemId);
  const sheet = selected && selection ? (
    <OptionsSheet item={selected} groupName={groupName} selection={selection} lines={lines} disabled={free ? !desk.admits(table) : !editable} photos={sizing.photos}
      onChange={select} onCancel={() => select(undefined)}
      onApply={line => {
        if (editable && change(kept => configureLine(kept, line, selection.original), !selection.original)) select(undefined);
      }} />
  ) : null;
  const draft = quoted.map(({ line, product, quote, before }) => {
    const item = options && items.find(i => i.products.some(p => p.id === line.productId));
    return { line, item, product, before, photo: sizing.photos ? product?.photo : undefined, quote: quote && line.note ? { ...quote, labels: [...quote.labels, line.note] } : quote,
      name: product?.name ?? line.productId };
  });
  const total = draft.reduce<number | null>((sum, { line, quote }) =>
    sum === null || !quote ? null : sum + line.quantity * quote.cents, 0);
  const lacking = draft.filter(entry => !entry.quote);
  const repriced = draft.filter(entry => entry.before !== undefined);
  const prices = JSON.stringify(repriced.map(({ line, quote }) => [lineKey(line), quote?.cents]));
  /** Erste Zeile, wegen der „Bestellung senden“ nur den Entwurf zeigt. Einen neuen Preis zeigt er einmal, danach gilt er. */
  const affected = finished ? draft[0] : lacking[0] ?? (stage.prices === prices ? undefined : repriced[0]);
  // „Mitnehmen“ liegt am Handy dort, wo gleich Ordner stehen.
  const settled = () => path.settled() && sheetSettled() && !(starting && entered());
  const showDraft = (open: boolean) => {
    if (!bar.settled() || !sheetSettled()) return;
    bar.change();
    path.hold();
    setStage({ open, prices });
  };
  const send = async () => {
    if (!bar.settled() || !sheetSettled()) return;
    bar.change();
    // Abgelehnt und noch frei: Der Knopf heißt „Tisch öffnen“ und sendet nichts.
    if (free) return void change(kept => kept, true);
    if (affected) {
      path.hold();
      return setStage({ open: !split || finished, focus: { key: lineKey(affected.line) }, prices });
    }
    if (!editable || !quantity || total === null || selection || moving) return;
    setStage({ ...stage, sent: true });
    const name = table.takeaway?.name?.replace(/\s+/g, ' ').trim();
    if (await client.send(table, starting ? { kind: 'takeaway', visitId: table.visitId!, lines, ...revision, ...(name ? { name } : {}) }
      : { kind: 'send', lines, ...revision, ...(groupId ? { partyId: groupId } : {}) })) {
      path.hold();
      reset();
      desk.dismiss(table);
    }
  };
  const movable = !!current && parties.some(p => p.id !== current.id && !partyFinished(p));
  const asked = stage.open || stage.focus;
  /** Warum nicht gesendet wurde. Der Hinweis nennt den Artikel, auch wenn seine Zeile weiter unten steht. */
  const reason = finished ? (
    <Banner tone="attention">
      {groupId ? `${groupName ?? title} ist schon ${paid ? 'bezahlt' : 'abgeschlossen'}. Diese Artikel wurden nicht gesendet. Der Papierkorb oben verwirft sie.`
        : 'Testzahlung abgeschlossen. Bitte ungesendete Positionen prüfen und entfernen.'}
    </Banner>
  ) : asked && lacking.length ? (
    <Banner tone="attention">
      {lacking.length > 1 ? 'Bitte rot markierte Artikel antippen und ergänzen. Nicht mehr verfügbare Artikel entfernen.'
        : lacking[0].product ? `${lacking[0].name}: Bitte antippen und die Auswahl ergänzen.` : `${lacking[0].name} ist nicht mehr verfügbar. Bitte entfernen.`}
    </Banner>
  ) : asked && repriced.length ? (
    <Banner tone="attention" title={repriced.length === 1 ? 'Neuer Preis' : 'Neue Preise'}>
      {repriced.length > 1 ? `${repriced.length} Artikel haben einen neuen Preis.`
        : `${repriced[0].name} kostet jetzt ${formatCents(repriced[0].quote?.cents ?? 0)} statt ${formatCents(repriced[0].before ?? 0)}.`} Noch ein Tipp auf „Bestellung senden“ schickt die Bestellung ab.
    </Banner>
  ) : null;
  /** Ist der Tisch schon bezahlt, zeigt der Knopf den Entwurf. Dort gibt es dann nichts mehr zu senden. */
  const beside = split && !finished;
  /** Dieselbe Liste in der Seitenspalte und am Handy auf eigener Ebene. */
  const draftLines = quantity ? (
    <>
      {reason}
      <DraftLines key={chosen ?? table.id} disabled={!editable} locked={!groupId && !!paid && !disabled} focus={stage.focus} scroller={scroller} photos={sizing.photos} beside={beside}
        entries={draft.map(({ item, product, ...entry }, index) => ({
          ...entry, station: product?.station, onEdit: item ? () => select(startSelection(item, entry.line)) : undefined,
          onMove: movable && !finished ? () => move({ index, line: entry.line, version: table.version, revision: board.catalogRevision }) : undefined,
        }))}
        onStep={(line, delta) => {
          // Mit dem letzten Artikel verschwindet die Leiste, am Handy die ganze Ebene. Der Ordner bleibt.
          if (delta < 0 && quantity === 1) {
            path.hold();
            setStage(idle);
          }
          adjust(line, delta);
        }} />
    </>
  ) : null;
  const mover = groupProps && moving ? <MoveDraft {...groupProps} source={moving} close={() => move(undefined)} /> : null;
  const discard = quantity ? (
    <DiscardDraft quantity={quantity} disabled={free ? underway(opening) : locked} large={beside} onDiscard={() => {
      if (!free && locked) return;
      path.hold();
      setStage(idle);
      // Den Entwurf einer bezahlten Gruppe gibt der ShiftClient nur noch zum Verwerfen her.
      if (groupId && finished) client.discardOrphan(table.visitId!, groupId);
      else change(() => [], false);
    }} />
  ) : null;
  const orderBar = quantity ? (
    <OrderBar quantity={quantity} total={total} open={stage.open} toggle={beside ? undefined : () => showDraft(!stage.open)} discard={beside ? discard : undefined}
      title={opening.phase === 'abgelehnt' && free ? 'Tisch öffnen' : undefined} onSend={send}
      disabled={disabled || !!charge || (free && underway(opening)) || !!selection || !!moving || (finished && !!stage.open)} />
  ) : null;
  /** Nur ein Entwurf vor dem Abschluss sperrt, wie beim Kassieren. Solange noch Bons in Arbeit sind, schließt keine Teilzahlung die Gruppe ab. */
  const divideLocked = disabled || !checkout || checkout.blocked || !!charge || (due && quantity > 0);
  const payment = { checkout, table, board, disabled, hasDraft: quantity > 0, partyId: groupId };
  const relocation = { table, board, client, disabled: disabled || !!checkout?.blocked || !!charge };
  const orders = groupId ? partyTickets(table, groupId) : table.tickets;
  const visit = { view, board, table, orders, paid: !!paid, hasDraft };
  const closable = groupProps && !takeaway && !orders.length && !quantity && !finished && (!board.teamOperations || parties.length > 1);
  const seated = current?.guests ?? table.guests;
  const seats = { count: !free ? seated : underway(opening) ? opening.guests ?? guests : guests, disabled: free ? underway(opening) : disabled || !!checkout?.blocked || !!charge };
  const setSeats = free ? setGuests : board.guestCount
    ? (count: number) => void client.send(table, { kind: 'guests', partyId: groupId ?? table.visitId!, guests: count }) : undefined;
  const collect = async () => {
    setCollecting(false);
    if (await client.send(table, { kind: 'pickup' })) onUpdate(null);
  };
  const done = takeaway ? () => onUpdate(null) : undefined;
  /** Kennt der Stand die Zahlung noch nicht, lehnt der Server das Abholen ab. Solange das Belegblatt die Abholung anbietet, steht sie nur dort. */
  const waits = disabled || !!checkout?.blocked || !!charge || !allPartiesFinished(table);
  const handover = takeaway && paid && checkout?.handover !== table.visitId ? (
    <TakeawayHandover asked={!settledBefore} stacked={width < 480} disabled={waits} wait={() => { if (settled()) leave(); }}
      collect={() => {
        if (waits || !settled()) return;
        if (inWork(table)) setCollecting(true);
        else void collect();
      }} />
  ) : null;
  /**
   * Blätter liegen neben der Ansicht, nicht darin. Beim Drehen und bei wenig Höhe baut sie sich um, was im Blatt gewählt ist, bliebe
   * sonst nicht stehen. Der feste Schlüssel hält sie auch, wenn der Entwurf dabei neben die Artikel rückt.
   */
  const sheets = (
    <React.Fragment key="sheets">
      {sheet}
      {mover}
      {dividing && checkout && !finished
        ? <SplitSheet {...{ checkout, table, board }} partyId={groupId} seen={dividing} locked={divideLocked} photos={sizing.photos} close={() => divide(undefined)} done={done} /> : null}
      {paying !== undefined && due ? <PaymentSheet {...payment} version={paying} close={() => pay(undefined)} later={takeaway ? leave : undefined} done={done} /> : null}
      {collecting && handover ? <PickupSheet table={table} disabled={waits} confirm={() => void collect()} close={() => setCollecting(false)} /> : null}
      {relocating && relocatable(table, board) ? <MoveSheet {...relocation} close={() => relocate(false)} /> : null}
      {shown?.kind === 'guests' && setSeats && !finished
        ? <GuestSheet {...seats} asked={shown.count} max={free ? table.seats : table.seats - table.guests + seated} change={setSeats} close={() => ask()} /> : null}
      {shown?.kind === 'party' && groupProps && !finished ? <NewParty {...groupProps} version={shown.version} close={() => ask()} /> : null}
      {shown?.kind === 'close' && closable ? <CloseParty {...groupProps} version={shown.version} close={() => ask()} /> : null}
      {endingSheet(visit)}
    </React.Fragment>
  );
  if (stage.open && quantity && !beside) return (
    <>
      <SharedFrame key="draft" {...frame} title={[title, groupName].filter(Boolean).join(' · ')} onBack={() => showDraft(false)}
        headerAction={discard} tools={hint} footer={orderBar} scroller={scroller} dense>
        <View style={[styles.between, styles.draftHead]}>
          <Txt variant="title" accessibilityRole="header">Entwurf</Txt>
          <Txt variant="caption" tone="secondary">{options ? 'Zum Ändern antippen' : 'Grundpreise ohne Extras'}</Txt>
        </View>
        {draftLines}
      </SharedFrame>
      {sheets}
    </>
  );

  const serving = orders.filter(t => t.status === 'ready');
  const sent = orders.filter(t => t.status !== 'ready');
  const ticketDetails = (
    <>
      {serving.map(ticket => (
        <BonCard key={ticket.id} beside={beside} photos={sizing.photos} board={board} ticket={ticket} status="Fertig" tone="positive" action={takeaway ? null : (
          <Button title="Serviert" size="xs" disabled={disabled}
            onPress={() => { if (settled()) void client.send(table, { kind: 'serve', ticketId: ticket.id }); }} />
        )} />
      ))}
      {sent.length ? <Txt variant="caption" weight="semibold" tone="secondary">Gesendete Bons</Txt> : null}
      {sent.map(ticket => (
        <BonCard key={ticket.id} beside={beside} photos={sizing.photos} board={board} ticket={ticket} tone={ticket.status === 'served' ? 'neutral' : 'attention'}
          status={ticket.status === 'served' ? 'Serviert' : board.teamOperations ? 'Gesendet' : 'In Arbeit'}
          action={board.teamOperations && (!paid || takeaway) && ticket.status === 'queued' ? (
            <Button title="Fertig melden" size="xs" variant="secondary" disabled={disabled || checkout?.blocked}
              onPress={() => { if (settled()) void client.send(table, { kind: 'ready', ticketId: ticket.id }); }} />
          ) : null} />
      ))}
    </>
  );
  const parts = (current ?? table).partReceipts ?? [];
  const divisible = !free && !finished && !!checkout && !!board.testCheckout && splittable(table, board, groupId);
  /** Am Handy und neben „Kassieren“ in der schmalen Spalte steht nur „Getrennt“, vorgelesen wird immer der ganze Name. */
  const divideButton = divisible && !charge ? (
    <Button testID="split-open" title={!split || (narrow && due) ? 'Getrennt' : 'Getrennt zahlen'} accessibilityLabel="Getrennt zahlen" size="sm" variant={split ? 'secondary' : 'tonal'}
      disabled={divideLocked} style={!split || due ? payKeyStyle(fontScale) : undefined}
      onPress={() => { if (!divideLocked && settled()) divide(openItems(table, groupId ?? table.visitId ?? '')); }} />
  ) : null;
  const payButton = { ...payment, beside: divideButton, pay: () => pay(table.version) };
  const stacked = narrow && parties.length > 1 ? stackedRow : undefined;
  const openAmount = openFor(orders.flatMap(ticket => ticket.lines), board.products);
  const tickets = (
    <>
      {paid ? (
        <>
          {/* Nach mehreren Teilzahlungen nennt der letzte Beleg nur den Rest. Dann zählt die Summe unten. */}
          {parts.length > 1 ? null : <ReceiptSummary receipt={paid} />}
          {takeaway ? null : <Txt variant="caption" tone="secondary">{clearable ? 'Testzahlung abgeschlossen. Bitte nach dem Abschied der Gäste den Tisch abräumen.'
            : 'Testzahlung abgeschlossen. Die anderen Gruppen bleiben getrennt.'}</Txt>}
        </>
      ) : due ? (
        <CompactRow key={groupId} flat={beside} size={stacked} keys={divisible}>
          <TestPayment size={stacked} {...payButton} />
        </CompactRow>
      ) : divisible || parts.length ? (
        <CompactRow key={'open-' + groupId} flat={beside} size={stacked}>
          <View style={rowBody(stacked)}>
            <View style={rows.inline}>
              <Txt variant="caption" weight="semibold">{groupName ? groupName + ' · Offen' : 'Offen'}</Txt>
              <Txt variant="headline" weight="semibold" tabular>{openAmount === null ? 'Preis prüfen' : formatCents(openAmount)}</Txt>
            </View>
            {charge ? <Txt variant="caption" weight="semibold">{chargeName(charge)}</Txt> : null}
          </View>
          {divideButton}
        </CompactRow>
      ) : null}
      {parts.length ? <PaidParts key={'parts-' + groupId} receipts={parts} complete={!!paid && parts.length > 1} /> : null}
      {view.cafe && orders.length
        ? <OrderedTickets key={groupId ?? table.visitId} board={board} tickets={orders} ready={serving.length} settled={settled}>{ticketDetails}</OrderedTickets>
        : ticketDetails}
    </>
  );
  const closeGroup = closable
    ? <Button title="Gruppe abschließen" size="sm" variant="quiet" disabled={groupProps.disabled} onPress={() => ask({ kind: 'close', version: table.version })} /> : null;
  const clear = free || starting ? null : board.teamOperations ? (
    <VisitEnd key={groupId} {...visit} beside={beside} settled={settled} begin={ending => ask({ kind: 'end', ending })} closeGroup={closeGroup}
      clear={clearable ? () => setClearing(table.version) : undefined} />
  ) : closeGroup ?? (clearable ? (
    <Button title="Tisch abräumen" size="md" variant={paid ? 'primary' : sent.length ? 'secondary' : 'quiet'}
      disabled={disabled} onPress={() => setClearing(table.version)} />
  ) : null);
  if (finished) return (
    <>
      <SharedFrame key="order" {...frame} tools={groups} footer={orderBar ?? handover}>
        <View style={[look.stack, { width: '100%', maxWidth: 620, alignSelf: 'center' }]}>
          {takeaway ? <Txt variant="headline">{takeawayState(table, board, paid).label}</Txt>
            : groupId ? <Txt variant="headline">{[groupName, paid ? 'Bezahlt' : 'Ohne Bestellung abgeschlossen'].filter(Boolean).join(' · ')}</Txt> : null}
          {groupId && hasDraft() ? <Banner tone="attention">{takeaway ? 'Hier ist schon bezahlt. Der Entwurf wurde nicht gesendet, dafür beginnt eine neue Bestellung.' : 'Bitte vor dem Abräumen die offenen Entwürfe prüfen.'}</Banner> : null}
          {tickets}
          {clear}
        </View>
      </SharedFrame>
      {sheets}
    </>
  );
  const nameField = starting ? <TakeawayName client={client} table={table} disabled={locked} bare={!split} /> : null;
  const seatCount = takeaway ? nameField ?? <Txt variant="callout" weight="semibold" style={styles.lone}>Ohne Artikel</Txt> : <GuestCount {...seats} short={short} capsule={split} ask={setSeats ? () => ask({ kind: 'guests', count: seats.count }) : undefined} />;
  const addParty = groupProps && !takeaway ? <PartyAdd {...groupProps} capsule={split} open={() => ask({ kind: 'party', version: table.version })} /> : null;
  const moveButton = (look?: 'icon' | 'capsule') => relocatable(table, board)
    ? <MoveButton look={look} disabled={relocation.disabled} start={() => relocate(true)} /> : null;
  const side = split ? (
    <>
      <View style={[styles.between, styles.sideHead]}>
        <Txt variant="title" accessibilityRole="header">{groupName ? 'Bestellung · ' + groupName : 'Bestellung'}</Txt>
        {takeaway ? null : (
          <View style={styles.row}>
            {seatCount}
            {addParty}
            {moveButton('capsule')}
          </View>
        )}
      </View>
      {nameField}
      {draftLines ?? (due ? null : <Txt variant="callout" tone="secondary">{free ? 'Noch frei. Der erste Artikel öffnet den Tisch.' : catalog && catalog.overview ? 'Öffne einen Ordner, um Artikel zur Bestellung hinzuzufügen.'
        : 'Tippe einen Artikel an, um ihn zur Bestellung hinzuzufügen.'}</Txt>)}
      {tickets}
      {clear}
    </>
  ) : undefined;
  /** Ohne Verbindung öffnet kein Tisch. Das sagt schon der Tipp auf den Artikel, nicht erst das Senden. */
  const ready = () => {
    if (!settled()) return false;
    if (free && !desk.admits(table)) return desk.refuse(table);
    return true;
  };
  const actions = {
    options, lines, disabled: locked && !free,
    choose(item: OrderItem) {
      if (ready()) select(startSelection(item));
    },
    /** Wie im Direktverkauf: Die Auswahl öffnet nur, wenn eine Pflichtangabe fehlt. */
    add(item: OrderItem) {
      if (options && asksFirst(item)) actions.choose(item);
      else if (ready()) adjust(options ? quickLine(item.products[0]) : item.id, 1);
    },
  };
  /** Am Handy eine Zeile unter dem Kopf. Die Bons klappen zwischen ihr und der Suche auf, ein Ordner schließt sie wieder. */
  const single = !!catalog && !split;
  const bons = single && expanded && orders.length ? (
    <>
      {ticketDetails}
      {parts.length ? <PaidParts key={'parts-' + groupId} receipts={parts} /> : null}
      {takeaway ? null : <View style={[styles.row, styles.wrap]}>{seatCount}{addParty}{moveButton()}</View>}
    </>
  ) : null;
  const summary = single ? (
    <TableSummary guests={seatCount} orders={orders} board={board} paid={paidFor(parts)} expanded={!!bons} toggle={() => expand(!expanded)}
      divides={divisible} wraps={!!board.moveTable && !free && !takeaway && !orders.length}
      hint={charge ? chargeName(charge) : !due ? undefined : !board.testCheckout || !checkout ? 'Kassieren noch nicht verfügbar' : quantity ? 'Erst Entwurf senden' : undefined}
      end={body => (
        <>
          {due ? <TestPayment key={groupId} {...payButton}>{body}</TestPayment> : body}
          {orders.length ? divideButton && !due ? <View style={[rows.keys, rows.keysBeside]}>{divideButton}</View> : null
            : free ? <Txt variant="caption" tone="secondary" style={styles.phase}>{openingText[opening.phase]}</Txt>
            : takeaway ? null : <View style={styles.second}>{addParty}{moveButton('icon')}</View>}
        </>
      )} />
  ) : null;
  const openFolder: typeof path.open = (group, station) => {
    if (!settled()) return;
    expand(false);
    path.open(group, station);
  };
  const search = catalog ? <CatalogTools catalog={catalog} filter={path.filter} change={path.change} open={openFolder} /> : null;
  const tools = catalog ? <View>{hint}{groups}{summary}{bons ? null : search}</View> : hint;
  const scrollTools = !!catalog && (free || !!groupId) && height < 630;
  return (
    <>
      <SharedFrame key="order" {...frame} onBack={catalog ? path.up(catalog, leave) : leave} scroller={split ? scroller : undefined} side={side} sideFooter={split ? orderBar : undefined} headerAction={catalog ? sizing.button : undefined}
        footer={catalog && sizing.bar ? <View style={look.stack}>{sizing.bar}{split ? null : orderBar}</View> : split ? null : orderBar}
        tools={scrollTools ? undefined : tools}
        scrollKey={!catalog ? undefined : scrollTools ? catalog.selected : bons ? 'bons' : JSON.stringify([chosen, path.filter.station, catalog.selected, path.filter.query])}>
        {scrollTools ? tools : null}
        {bons}
        {bons ? search : null}
        {groupId || single ? null : (
          <View style={styles.between}>
            <View style={styles.row}>
              <Txt variant="callout" weight="semibold">{table.room}</Txt>
              {/* Am iPad steht die Gästezahl schon im Kopf der Seitenspalte. */}
              {split ? null : seatCount}
              {split ? null : moveButton()}
            </View>
            <StatusBadge label={free ? 'Frei' : 'Offen'} size="sm" tone={free ? 'positive' : 'accent'} style={styles.badge} />
          </View>
        )}
        {split || single ? null : tickets}
        {!catalog ? <Catalog items={items} {...actions} />
          : catalog.overview ? <Folders folders={catalog.folders} open={openFolder} level={sizing.level} photos={sizing.photos} />
          : catalog.visible.length ? <CatalogTiles items={catalog.visible} searching={catalog.searching} level={sizing.level} photos={sizing.photos} {...actions} />
          : <EmptyState title="Kein Artikel gefunden" icon="search" message={catalog.searching ? 'Prüfe den Suchbegriff.' : 'Hier ist gerade nichts im Angebot.'} />}
        {split || (catalog && (catalog.selected || catalog.searching)) ? null : clear}
      </SharedFrame>
      {sheets}
    </>
  );
}

function OrderedTickets({ board, tickets, ready, settled, children }: {
  board: Board; tickets: Ticket[]; ready: number; settled: () => boolean; children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const lines = tickets.flatMap(ticket => ticket.lines);
  const quantity = lines.reduce((total, line) => total + line.quantity, 0);
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  return (
    <>
      <Card padding="none">
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Bestellte Artikel"
          aria-expanded={expanded}
          accessibilityHint={`${quantity} Stück${ready ? `, ${ready} Bons servierbereit` : ''}`}
          accessibilityState={{ expanded }}
          onPress={() => { if (settled()) setExpanded(!expanded); }}
          style={({ pressed }) => [styles.disclosure, pressed ? styles.disclosurePressed : null]}
        >
          <View style={styles.row}>
            <Txt variant="callout" weight="semibold" tabular numberOfLines={1} style={look.flex}>Bestellte Artikel · {quantity}</Txt>
            {ready ? <StatusBadge size="sm" label={`${ready} bereit`} tone="positive" style={styles.badge} /> : null}
            <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={color.inkSecondary} />
          </View>
          {!expanded ? <Articles lines={lines} products={board.products} tone="secondary" numberOfLines={1}
            limit={lineChars(sideText(width) - 2 * space.sm, fontScale)} /> : null}
        </PressableScale>
      </Card>
      {expanded ? children : null}
    </>
  );
}

/** Ein Bon am Tisch: „Küche · 11:00 · Fertig von Sam 11:00“ mit der Aktion rechts, darunter eine Zeile je Position. */
function BonCard({ board, ticket, status, tone, action, beside, photos }: {
  /** In der Seitenspalte liegt er flach auf getöntem Grund. */
  beside: boolean;
  /** „Bilder“ ist an: Vor jedem Artikel steht sein Foto. */
  photos: boolean;
  board: Board; ticket: Ticket; status: string; tone: Tone; action: React.ReactNode;
}) {
  const { width = 390 } = useLayoutMetrics();
  const { readyBy, servedBy } = ticket;
  const facts = [
    readyBy && `Fertig von ${readyBy.name} ${timeOf(readyBy)}`,
    servedBy ? `Serviert von ${servedBy.name} ${timeOf(servedBy)}` : !readyBy || ticket.status === 'served' ? status : undefined,
  ].filter(fact => typeof fact === 'string');
  return (
    <Card padding="none" style={[styles.bon, beside ? styles.bonBeside : ticket.lines.length > 1 ? styles.bonSum : null]}>
      <View style={[styles.bonHead, action ? styles.bonAction : null]}>
        <Txt variant="caption" weight="semibold" tabular style={[look.flex, styles.bonTitle]}>
          {stationName[ticket.station]} · {timeOf(ticket)}
          {facts.map(fact => (
            <React.Fragment key={fact}>
              {' · '}
              <Txt variant="caption" weight="medium" color={tones[tone].text} tabular style={rows.micro}>{fact}</Txt>
            </React.Fragment>
          ))}
        </Txt>
        {action}
      </View>
      {photos ? <BonLines board={board} ticket={ticket} width={sideText(width) - 2 * space.sm} /> : <TicketLines board={board} ticket={ticket} />}
    </Card>
  );
}

// Only navigation comes from the profile. The shared board owns prices, routes and orderable IDs.
function Catalog({ items, options, lines, add, disabled, profile = pilot }: ProductProps & { profile?: typeof pilot }) {
  const itemGroup = new Map(profile?.items.map(item => [item.id, item.groupId]));
  const groupName = new Map(profile?.groups.map(group => [group.id, group.name]));
  const products = items.flatMap(item => item.products);
  const favorites = profile?.favorites.filter(id => products.some(p => p.id === id)) ?? [];
  const [selection, setSelection] = useState(favorites.length ? 'favorites' : 'all');
  const [query, setQuery] = useState('');
  const [showGroups, setShowGroups] = useState(false);
  const groups = [
    ...(favorites.length ? [{ id: 'favorites', name: 'Favoriten' }] : []),
    { id: 'all', name: 'Alle Artikel' },
    ...(profile?.groups.filter(g => products.some(p => itemGroup.get(p.id) === g.id)).sort(byName) ?? []),
  ];
  const searching = query.trim().length > 0;
  const favoriteRank = (item: OrderItem) => favorites.findIndex(id => item.products.some(p => p.id === id));
  const visible = items.filter(item => item.products.some(product => {
    const group = itemGroup.get(product.id);
    if (searching) return matchesSearch(`${product.name} ${groupName.get(group ?? '') ?? ''}`, query);
    if (selection === 'favorites') return favorites.includes(product.id);
    return selection === 'all' || group === selection;
  })).sort(byName);
  if (!searching && selection === 'favorites') visible.sort((a, b) => favoriteRank(a) - favoriteRank(b));
  return (
    <>
      {profile ? (
        <View style={styles.stack}>
          <Txt variant="caption" tone="secondary">{options ? 'Keine Zahlung' : 'Grundpreise ohne Extras · Keine Zahlung'}</Txt>
          <View style={styles.filters}>
            <Field style={{ flexBasis: 262, flexGrow: 2, flexShrink: 1 }} label="Artikel oder Warengruppe suchen" value={query} onChangeText={setQuery} variant="search" autoCorrect={false} />
            <View style={{ flexBasis: 190, flexGrow: 1, flexShrink: 1 }}>
              <Button
                title={searching ? 'Suchergebnisse' : groups.find(g => g.id === selection)?.name ?? 'Warengruppe'}
                accessibilityLabel="Warengruppe wählen"
                badge={visible.length}
                variant="secondary"
                size="md"
                icon="chevron-down"
                iconPosition="trailing"
                onPress={() => setShowGroups(true)}
              />
            </View>
          </View>
          <Sheet visible={showGroups} onClose={() => setShowGroups(false)} title="Warengruppe wählen">
            <ListGroup>
              {groups.map(group => (
                <ListRow key={group.id} title={group.name} control="radio" checked={!searching && selection === group.id}
                  onPress={() => {
                    setSelection(group.id);
                    setQuery('');
                    setShowGroups(false);
                  }}
                />
              ))}
            </ListGroup>
          </Sheet>
          {!visible.length ? <EmptyState title="Kein Artikel gefunden" icon="search" /> : null}
        </View>
      ) : null}
      {(['bar', 'kueche'] as const).filter(station => visible.some(p => p.products[0].station === station)).map(station => (
        <View key={station} style={styles.stack}>
          <View style={styles.row}>
            <Icon name={station === 'bar' ? 'coffee' : 'utensils'} color={color.accent} size={20} />
            <Txt variant="headline">{stationName[station]}</Txt>
          </View>
          <ProductGrid items={visible.filter(item => item.products[0].station === station)}
            options={options} lines={lines} add={add} disabled={disabled} />
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xs },
  prompt: { alignSelf: 'center', width: '100%', maxWidth: 476, gap: space.md },
  // Mit den 4 der dichten Ansicht 14 unter dem Kopf.
  draftHead: { paddingTop: 10, paddingBottom: 10 },
  sideHead: { minHeight: sidePanel.head, rowGap: space.xs },
  hint: { marginBottom: space.xxs },
  phase: { paddingRight: space.xs },
  lone: { paddingLeft: 10 },
  disclosure: { minHeight: touchTarget, justifyContent: 'center', paddingVertical: space.xxs, paddingHorizontal: space.sm, borderRadius: radius.md },
  disclosurePressed: { backgroundColor: color.neutralSoft },
  bon: { paddingHorizontal: space.sm, borderRadius: radius.sm + 2 },
  bonBeside: { borderRadius: radius.md, paddingBottom: 10 },
  // „Gesamt“ steht als letzte Zeile und braucht Abstand zum Rand.
  bonSum: { paddingBottom: 10 },
  bonHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: orderRow.height },
  // Der Knopf ist 30 hoch, seine Tippfläche füllt die Kopfzeile. Mit einem Artikel ist der Bon 72 hoch.
  bonAction: { minHeight: touchTarget },
  bonTitle: { lineHeight: 16 },
  badge: { alignSelf: 'center' },
  /** Zweiter Knopf in der Zeile unter dem Kopf. Er bleibt rechts, auch wenn er in die nächste Zeile rutscht. */
  second: { marginLeft: 'auto', minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  wrap: { flexWrap: 'wrap' },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm },
});
