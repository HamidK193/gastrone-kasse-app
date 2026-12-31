// Direktverkauf ohne Tisch (AUSBAU-22-12, Abschnitt 6): laufender Verkauf, geparkte Verkäufe, Zahlung und Storno.
// Der Zustand gehört zu Gerät und Standort, nicht zur Person, und liegt hier statt in den Ansichten.
//
// Ablauf eines Vorgangs: `open` → `sending` → gebucht (`done`) oder abgelehnt (`open`). Ohne klare Antwort `unclear`: Dann geht nur
// noch derselbe Befehl mit demselben Schlüssel hinaus, auch nach einem Neustart oder mit einer anderen Person.
// Über ein angebundenes Kartengerät heißt derselbe Zustand `card`: Die Kasse fragt nach, bis der Versuch entschieden ist (cafe-card.ts).
import type { Board, CardOutcome, CardPayment, Line, Product, ReversalCommand, SaleCommand, SaleReceipts, SaleResult, UnresolvedCard } from '../../../../packages/shift/live';
import { optionQuote } from '../../../../packages/shift/order-options';
import { cancellable, cardPace, isSettled, outcomesFor, refusalOf, type CardAttempt, type CardLink } from './cafe-card';
import { Declined } from './cafe-protocol';
import { changeQuantity, configureLine } from './shared-order';

export const maxSaleQuantity = 99;
/** Mehr verschiedene Zeilen nimmt der Kassendienst nicht an. */
export const maxSaleLines = 128;
export type ServiceMode = SaleCommand['serviceMode'];
export type Method = SaleCommand['method'];
export type Receipt = SaleReceipts['receipts'][number];

/** `seen`: Name und Preis, die zuletzt jemand an der Kasse gesehen und angenommen hat. */
export type SaleLine = Line & { seen?: { name: string; cents: number } };
/** `name` trägt ein Verkauf, der schon einmal geparkt war. */
export type OpenSale = { lines: SaleLine[]; serviceMode: ServiceMode; name?: string };
export type ParkedSale = OpenSale & { id: string; name: string; at: string };
/** Der Befehl entsteht einmal vor dem ersten Senden und wird danach nie neu berechnet. */
export type Pending =
  /** `card` nur, wenn der Betrag über das Kartengerät läuft. Ohne Angabe ist die Zahlung schon eingenommen, auch bei Karte von Hand. */
  | { kind: 'verkauf'; command: SaleCommand; givenCents: number | null; card?: CardAttempt }
  | { kind: 'storno'; command: ReversalCommand; number: string };
export type CardSale = Extract<Pending, { kind: 'verkauf' }> & { card: CardAttempt };
/** `late`: Der Abbruch kam zu spät, die Zahlung gilt. */
export type Completed = { receipt: Receipt; givenCents: number | null; late?: true };
/** Versuch eines anderen Geräts, den hier gerade jemand ansieht. `result` erst, wenn er entschieden ist. */
export type OtherCard = Pick<UnresolvedCard, 'key' | 'amountCents' | 'at'> & { card: CardAttempt; reason: string; outcome: CardOutcome | null; result: CardPayment | null };
type Stored = { sale: OpenSale; parked: ParkedSale[]; pending: Pending | null; done: Completed | null };

export type SaleSnapshot = Stored & {
  sending: boolean;
  /** Gesendet, aber ohne klare Antwort. `reason` nennt die Ursache. */
  unclear: boolean;
  reason: string;
  /** Antwort des simulierten Kartengeräts, die gerade unterwegs ist. */
  outcome: CardOutcome | null;
  /** Berührt den laufenden Verkauf nicht und wird nicht abgelegt. */
  other: OtherCard | null;
  /** Grund, warum nichts gebucht wurde. */
  failure: string;
  /** Falsch, solange das Gerät den Stand nicht ablegen kann. */
  stored: boolean;
  /** Gegenbeleg des letzten Stornos auf diesem Gerät. */
  reversed: Receipt | null;
  receipts: Receipt[] | null;
  loading: boolean;
  listFailure: string;
};
export type SaleStore = { read(): string | null; write(value: string): void; flush(): Promise<void> };
/** Wege zum Kassendienst. Sie gehören zur Anmeldung, der Stand gehört zum Gerät. */
export type SaleLink = {
  sell(command: SaleCommand): Promise<SaleResult>;
  reverse(command: ReversalCommand): Promise<SaleResult>;
  receipts(): Promise<SaleReceipts>;
  /** Fehlt in der Demo, dort gibt es kein angebundenes Gerät. */
  card?: CardLink;
};
export type SaleIO = SaleLink & { store: SaleStore; id(): string };

const empty = (): OpenSale => ({ lines: [], serviceMode: 'takeaway' });
/** Offener Versuch am Kartengerät. */
export const cardSale = (pending: Pending | null | undefined) => pending?.kind === 'verkauf' && pending.card ? pending as CardSale : undefined;
export const phaseOf = ({ pending, unclear, done }: SaleSnapshot) => pending ? cardSale(pending) ? 'card' : unclear ? 'unclear' : 'sending' : done ? 'done' : 'open';
export const receiptNumber = ({ series, number }: Pick<Receipt, 'series' | 'number'>) => `${series}-${number}`;
const message = (error: unknown) => error instanceof Error && error.message ? error.message : 'Keine Antwort vom Kassendienst.';

const quoteOf = (line: Line, products: Product[]) => {
  const product = products.find(p => p.id === line.productId);
  return { product, quote: product ? optionQuote(product, line.options) : null };
};
function seen(line: SaleLine, products: Product[]): SaleLine {
  const { product, quote } = quoteOf(line, products);
  return product && quote ? { ...line, seen: { name: product.name, cents: quote.cents } } : line;
}

/** Zeilen mit dem Preis von jetzt. `ready` erst, wenn alles angeboten wird und jeder neue Preis angenommen ist. */
export function saleState({ lines }: OpenSale, products: Product[]) {
  const entries = lines.map(line => {
    const { product, quote } = quoteOf(line, products);
    return {
      line, product, name: product?.name ?? line.seen?.name ?? line.productId,
      quote: quote && line.note ? { ...quote, labels: [...quote.labels, line.note] } : quote,
      before: quote && line.seen && line.seen.cents !== quote.cents ? line.seen.cents : undefined,
    };
  });
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = entries.reduce<number | null>((sum, { line, quote }) => sum === null || !quote ? null : sum + line.quantity * quote.cents, 0);
  const missing = entries.some(entry => !entry.quote);
  const changed = entries.some(entry => entry.before !== undefined);
  return { entries, quantity, total, missing, changed, ready: !!total && !missing && !changed };
}
export type SaleState = ReturnType<typeof saleState>;
export type SaleEntry = SaleState['entries'][number];

/** „1 Artikel“ oder „3 Artikel“, gezählt nach Stück. */
export const pieces = (lines: Line[]) => lines.reduce((sum, line) => sum + line.quantity, 0) + ' Artikel';

/** Vorschlag beim Parken: der frühere Name oder der erste Artikel. Gibt es ihn schon, steht die Uhrzeit dahinter. */
export function parkName(sale: OpenSale, parked: ParkedSale[], time: string) {
  const name = sale.name ?? sale.lines[0]?.seen?.name ?? 'Verkauf';
  return parked.some(other => other.name === name) ? `${name} ${time}` : name;
}

function restore(raw: string): Stored | undefined {
  try {
    const value = JSON.parse(raw) as Partial<Stored> | null;
    if (!Array.isArray(value?.sale?.lines) || !Array.isArray(value.parked)) return undefined;
    return { sale: value.sale, parked: value.parked, pending: value.pending ?? null, done: value.done ?? null };
  } catch {
    return undefined;
  }
}

const refusal = (pending: Pending, message: string) => `${pending.kind === 'verkauf' ? 'Nicht gebucht' : pending.number + ' nicht storniert'}. ${message}`;

export class SaleClient {
  private io: SaleIO;
  private listeners = new Set<() => void>();
  private value: SaleSnapshot;
  private loads = 0;
  /** Neuer Kartenauftrag, der dieses Gerät noch nie verlassen hat. Nur er geht ohne vorherige Nachfrage hinaus. */
  private unsent = '';
  /** Anfragen zu Kartenzahlungen, die gerade unterwegs sind. */
  private asking = new Map<string, Promise<void>>();
  /** Hier schon entschiedene Versuche. Die Liste des Kassendienstes kann noch einen Moment älter sein. */
  private settled = new Set<string>();
  private misses = 0;

  constructor(io: SaleIO) {
    this.io = io;
    const raw = io.store.read();
    const known = raw === null ? undefined : restore(raw);
    this.value = {
      ...(known ?? { sale: empty(), parked: [], pending: null, done: null }),
      sending: false, unclear: !!known?.pending && !cardSale(known.pending), reason: '', outcome: null, other: null, stored: true, reversed: null, receipts: null, loading: false, listFailure: '',
      failure: raw !== null && !known ? 'Der gespeicherte Verkauf war nicht lesbar. Bitte unter „Belege“ prüfen, ob er schon gebucht ist.' : '',
    };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.value;
  private update(patch: Partial<SaleSnapshot>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach(fn => fn());
  }
  /** Alles in einem Schreibvorgang: Nie fehlt ein Verkauf zwischen „laufend“, „geparkt“ und „bezahlt“. */
  private keep(patch: Partial<SaleSnapshot>) {
    this.update(patch);
    const { sale, parked, pending, done } = this.value;
    this.io.store.write(JSON.stringify({ sale, parked, pending, done } satisfies Stored));
    const saved = this.io.store.flush();
    const note = (stored: boolean) => { if (stored !== this.value.stored) this.update({ stored }); };
    saved.then(() => note(true), () => note(false));
    return saved;
  }
  flush() { return this.io.store.flush(); }
  /** Neue Anmeldung am selben Standort. Verkauf, geparkte Verkäufe und ein offener Vorgang bleiben, wie sie sind. */
  link(link: SaleLink) {
    this.io = { ...this.io, ...link };
    this.loads++;
    this.update({ reversed: null, receipts: null, loading: false, listFailure: '', other: null });
  }

  private get open() { return phaseOf(this.value) === 'open'; }

  private edit(board: Board, lines: SaleLine[]) {
    const { sale } = this.value;
    if (lines.length > maxSaleLines) {
      this.update({ failure: `Ein Verkauf hat höchstens ${maxSaleLines} verschiedene Zeilen.` });
      return false;
    }
    if (!lines.length) this.keep({ sale: empty(), failure: '' });
    else this.keep({ sale: { ...sale, lines: lines.map(line => line.seen ? line : seen(line, board.products)) }, failure: '' });
    return true;
  }
  /** Eine Stelle mehr oder weniger. Ohne vorhandene Zeile entsteht eine neue. Falsch, wenn sich nichts geändert hat, der Grund steht dann in `failure`. */
  step(board: Board, line: Line, delta: -1 | 1) {
    if (!this.open) return false;
    const { lines } = this.value.sale;
    const next = changeQuantity(lines, line, delta, maxSaleQuantity);
    if (next !== lines) return this.edit(board, next);
    if (delta > 0) {
      const name = quoteOf(line, board.products).product?.name;
      this.update({ failure: `${name ? `„${name}“: ` : ''}Höchstens ${maxSaleQuantity} Stück in einer Zeile.` });
    }
    return false;
  }
  /** Auswahl hinzufügen oder ändern. Falsch, wenn die Zeile inzwischen anders ist oder zu viele Stück hätte. */
  configure(board: Board, next: Line, original?: Line) {
    const lines = this.open && configureLine(this.value.sale.lines, next, original, maxSaleQuantity);
    if (lines) this.edit(board, lines);
    return !!lines;
  }
  /** Neue Preise nach einer Änderung im Sortiment annehmen. */
  accept(board: Board) {
    const { sale } = this.value;
    if (this.open) this.keep({ sale: { ...sale, lines: sale.lines.map(line => seen(line, board.products)) }, failure: '' });
  }
  serve(serviceMode: ServiceMode) {
    if (this.open && serviceMode !== this.value.sale.serviceMode) this.keep({ sale: { ...this.value.sale, serviceMode } });
  }
  discard() {
    if (this.open) this.keep({ sale: empty(), failure: '' });
  }
  dismiss() { this.update({ failure: '' }); }

  /** Laufenden Verkauf beiseitelegen. `fallback` gilt ohne eigenen Namen. */
  park(name: string, fallback: string, at: string) {
    const { sale, parked } = this.value;
    if (!this.open || !sale.lines.length) return undefined;
    const entry: ParkedSale = { ...sale, id: this.io.id(), name: name.trim() || fallback, at };
    this.keep({ sale: empty(), parked: [...parked, entry], failure: '' });
    return entry.name;
  }
  /** Geparkten Verkauf fortsetzen. Ein laufender Verkauf wird dabei geparkt und zurückgemeldet. */
  resume(id: string, at: string, time: string) {
    const { sale, parked } = this.value;
    const target = parked.find(entry => entry.id === id);
    if (!this.open || !target) return undefined;
    const rest = parked.filter(entry => entry !== target);
    const { lines, serviceMode, name } = target;
    const set: ParkedSale | undefined = sale.lines.length ? { ...sale, id: this.io.id(), name: parkName(sale, rest, time), at } : undefined;
    this.keep({ sale: { lines, serviceMode, name }, parked: set ? [...rest, set] : rest, failure: '' });
    return { name, parked: set?.name };
  }
  drop(id: string) {
    if (this.open) this.keep({ parked: this.value.parked.filter(entry => entry.id !== id) });
  }

  /** `device`: Das Kartengerät nimmt den Betrag ein. Ohne Angabe ist er schon eingenommen. */
  pay(board: Board, payment: { method: Method; tipCents: number; givenCents: number | null; device?: boolean }) {
    const { sale } = this.value;
    const { ready, total } = saleState(sale, board.products);
    const { method, tipCents, givenCents } = payment;
    if (!this.open || !ready || total === null || !Number.isSafeInteger(tipCents) || tipCents < 0 || tipCents > 999999) return;
    const device = payment.device && method === 'karte';
    // Ohne Weg zum Gerät darf daraus nie still eine Buchung von Hand werden.
    if (device && !this.io.card) return;
    void this.submit({
      kind: 'verkauf', givenCents: method === 'bar' ? givenCents : null, ...(device ? { card: { state: null } } : {}),
      command: {
        key: this.io.id(), catalogRevision: board.catalogRevision ?? 0, totalCents: total, serviceMode: sale.serviceMode, method, tipCents,
        lines: sale.lines.map(({ productId, quantity, options, note }) =>
          ({ productId, quantity, ...(options?.length ? { options } : {}), ...(note ? { note } : {}) })),
      },
    });
  }
  /** Ein Storno darf auch aus der Abschlussansicht kommen, solange kein anderer Vorgang offen ist. */
  reverse(receipt: Receipt, reason: string) {
    if (this.value.pending || receipt.kind !== 'beleg' || receipt.reversedByReceiptId || !validReason(reason)) return;
    void this.submit({ kind: 'storno', command: { key: this.io.id(), receiptId: receipt.id, reason: cleanReason(reason) }, number: receiptNumber(receipt) });
  }
  /** Den ungeklärten Vorgang unverändert erneut senden. */
  retry = () => {
    const { pending, sending } = this.value;
    if (cardSale(pending)) void this.follow();
    else if (pending && !sending) void this.submit(pending);
  };
  next() {
    if (this.value.done && !this.value.pending) this.keep({ done: null });
  }

  private async submit(pending: Pending) {
    if (this.value.sending) return;
    if (this.value.pending) this.update({ sending: true });
    else {
      this.misses = 0;
      if (cardSale(pending)) this.unsent = pending.command.key;
      try {
        // Erst sichern, dann senden. Sonst ginge ein gebuchter Verkauf mit einem Neustart verloren.
        await this.keep({ pending, sending: true, unclear: false, reason: '', failure: '', reversed: null });
      } catch {
        this.keep({ pending: null, sending: false, failure: 'Dieses Gerät konnte den Vorgang nicht sichern. Es wurde nichts gebucht.' });
        return;
      }
    }
    if (cardSale(pending)) {
      this.update({ sending: false });
      await this.follow();
      return;
    }
    try {
      const result = pending.kind === 'verkauf' ? await this.io.sell(pending.command) : await this.io.reverse(pending.command);
      if (result.ok) this.booked(pending, result.receipt);
      else this.refused(refusal(pending, result.message));
    } catch (error) {
      if (error instanceof Declined) this.refused(refusal(pending, error.message));
      else this.update({ sending: false, unclear: true, reason: message(error) });
    }
  }

  /** Je Versuch ist nie mehr als eine Anfrage unterwegs. Wer dazukommt, wartet mit. */
  private once(key: string, ask: () => Promise<void>) {
    const running = this.asking.get(key) ?? ask().finally(() => { this.asking.delete(key); });
    this.asking.set(key, running);
    return running;
  }
  /** Den Stand am Kartengerät nachfragen. */
  follow = async () => {
    const pending = cardSale(this.value.pending);
    // Solange der Vorgang noch gesichert wird, geht nichts hinaus.
    const io = this.io.card;
    if (pending && io && !this.value.sending) await this.once(pending.command.key, () => this.ask(pending, io));
  };
  /** Pause bis zur nächsten Nachfrage. Kommt nichts durch, werden die Abstände größer. */
  get pace() {
    if (this.misses) return Math.min(this.misses * 2000, 10000);
    return cardSale(this.value.pending)?.card.state === 'unklar' ? cardPace.unclear : cardPace.open;
  }
  /** Ein Wunsch, keine Entscheidung: Bis der Kassendienst antwortet, bleibt der Versuch offen. */
  cancelCard = () => {
    const pending = cardSale(this.value.pending);
    if (!pending || this.value.sending || !cancellable(pending.card)) return;
    this.mark(pending.command.key, { cancel: 'offen' });
    void this.soon(pending.command.key, this.follow);
  };
  simulate = (outcome: CardOutcome) => {
    const pending = cardSale(this.value.pending);
    if (!pending || this.value.outcome || !outcomesFor(pending.card).includes(outcome)) return;
    this.update({ outcome });
    // Das Gerät antwortet dem Kassendienst erst danach. Die zweite Nachfrage holt das Ergebnis, ohne auf den nächsten Takt zu warten.
    void this.soon(pending.command.key, this.follow).then(this.follow);
  };
  /** Gleich nach der laufenden Anfrage noch einmal, damit ein Tipp nicht auf den nächsten Takt wartet. */
  private async soon(key: string, ask: () => Promise<void>) {
    await this.asking.get(key);
    await ask();
  }

  /** Ungeklärte Kartenzahlungen anderer Geräte. Der eigene offene Vorgang hat sein eigenes Blatt. */
  unresolved({ card }: Board) {
    const own = cardSale(this.value.pending)?.command.key;
    return (card?.unresolved ?? []).filter(({ key }) => key !== own && !this.settled.has(key));
  }
  inspect(entry: UnresolvedCard | null) {
    if (entry && this.value.pending) return;
    this.update({ other: entry && { key: entry.key, amountCents: entry.amountCents, at: entry.at, card: { state: entry.state }, reason: '', outcome: null, result: null } });
  }
  /** Den Stand des angesehenen Versuchs nachfragen. Hier entsteht nie ein Auftrag. */
  check = async () => {
    const { other } = this.value;
    const io = this.io.card;
    if (other && !other.result && io) await this.once(other.key, () => this.look(other, io));
  };
  answer = (outcome: CardOutcome) => {
    const { other } = this.value;
    if (!other || other.outcome || !outcomesFor(other.card).includes(outcome)) return;
    this.update({ other: { ...other, outcome } });
    void this.soon(other.key, this.check).then(this.check);
  };
  private async look({ key, outcome }: OtherCard, io: CardLink) {
    const show = (change: Partial<OtherCard>) => {
      const { other } = this.value;
      if (other?.key === key) this.update({ other: { ...other, ...change, ...(outcome ? { outcome: null } : {}) } });
    };
    try {
      const payment = (outcome && await io.simulate(key, outcome).catch(() => null)) || await io.state(key);
      if (!payment) throw new Error('Der Kassendienst findet diese Zahlung nicht mehr.');
      const result = isSettled(payment) ? payment : null;
      if (result) this.settled.add(key);
      show({ card: { state: payment.state }, reason: '', result });
    } catch (error) {
      show({ reason: message(error) });
    }
  }

  private async ask({ command, card: { state, cancel } }: CardSale, io: CardLink) {
    const { key } = command;
    const { outcome } = this.value;
    let starting = false;
    try {
      let payment: CardPayment | null | undefined;
      // Abbruch und Simulation liefern denselben Stand wie eine Nachfrage. Kommen sie nicht durch, klärt ihn die Nachfrage.
      if (state && outcome) payment = await io.simulate(key, outcome).catch(() => undefined);
      else if (state && cancel === 'offen') {
        payment = await io.cancel(key).catch(() => undefined);
        if (payment) this.mark(key, { cancel: 'gesendet' });
      }
      if (!payment && this.unsent !== key) payment = await io.state(key);
      if (!payment) {
        // Unbekannt, obwohl er schon bestätigt war: Dann kann die Karte belastet sein, ein neuer Auftrag wäre eine zweite Zahlung.
        if (state) throw new Error('Der Kassendienst findet diese Zahlung nicht mehr. Sieh am Kartengerät nach, ob sie angekommen ist.');
        this.unsent = '';
        starting = true;
        payment = await io.start(command);
      }
      this.misses = 0;
      if (outcome) this.update({ outcome: null });
      this.decide(key, payment);
    } catch (error) {
      // Nur der Auftrag selbst kann abgelehnt werden. Eine misslungene Nachfrage sagt nichts über die Zahlung.
      if (starting && error instanceof Declined) return this.refused(`Es wurde nichts abgebucht. ${error.message}`);
      this.misses++;
      this.update({ reason: message(error), ...(outcome ? { outcome: null } : {}) });
    }
  }
  private decide(key: string, payment: CardPayment) {
    const pending = cardSale(this.value.pending);
    if (pending?.command.key !== key) return;
    const { state, result } = payment;
    if (isSettled(payment)) this.settled.add(key);
    if (state === 'abgelehnt') return this.refused(refusalOf(payment));
    // Bezahlt ohne Beleg ist kein Fehler: Der Kassendienst holt die Buchung nach, die Kasse fragt weiter.
    if (state === 'genehmigt' && result?.ok) return this.booked(pending, result.receipt);
    if (this.value.reason) this.update({ reason: '' });
    this.mark(key, { state });
  }
  /** Schreibt nur bei einem neuen Stand auf das Gerät, nicht bei jeder Nachfrage. */
  private mark(key: string, change: Partial<CardAttempt>) {
    const pending = cardSale(this.value.pending);
    if (pending?.command.key !== key) return;
    const card = { ...pending.card, ...change };
    if (card.state !== pending.card.state || card.cancel !== pending.card.cancel) this.keep({ pending: { ...pending, card } });
  }

  private refused(failure: string) {
    this.keep({ pending: null, sending: false, unclear: false, reason: '', outcome: null, failure });
  }
  private booked(pending: Pending, receipt: Receipt) {
    const { receipts, done, loading } = this.value;
    // Eine Liste, die noch unterwegs ist, kennt diesen Beleg vielleicht nicht. Sie wird danach neu geladen.
    this.loads++;
    const settled = { pending: null, sending: false, unclear: false, reason: '', outcome: null, failure: '', loading: false };
    const mark = (other: Receipt) => other.id === receipt.reversesReceiptId ? { ...other, reversedByReceiptId: receipt.id } : other;
    const list = receipts && [receipt, ...receipts.filter(other => other.id !== receipt.id).map(mark)];
    if (pending.kind === 'verkauf') this.keep({ ...settled, receipts: list, sale: empty(), done: { receipt, givenCents: pending.givenCents, ...(cardSale(pending)?.card.cancel ? { late: true as const } : {}) } });
    else this.keep({ ...settled, receipts: list, reversed: receipt, done: done && { ...done, receipt: mark(done.receipt) } });
    if (loading) void this.load();
  }
  forgetReversal() { this.update({ reversed: null }); }

  load = async () => {
    const load = ++this.loads;
    this.update({ loading: true, listFailure: '' });
    try {
      const { receipts } = await this.io.receipts();
      if (load === this.loads) this.update({ receipts, loading: false });
    } catch (error) {
      if (load === this.loads) this.update({ loading: false, listFailure: message(error) });
    }
  };
}

export const cleanReason = (reason: string) => reason.trim().normalize('NFC');
/** Dieselbe Regel wie für Korrekturen am Tisch und im Kassendienst. */
export const validReason = (reason: string) => /^[^\p{Cc}]{3,100}$/u.test(cleanReason(reason));
