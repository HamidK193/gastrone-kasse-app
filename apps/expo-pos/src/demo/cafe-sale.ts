// Direktverkauf ohne Tisch (AUSBAU-22-12, Abschnitt 6): laufender Verkauf, geparkte Verkäufe, Zahlung und Storno.
// Der Zustand gehört zu Gerät und Standort, nicht zur Person, und liegt hier statt in den Ansichten.
//
// Ablauf eines Vorgangs: `open` → `sending` → gebucht (`done`) oder abgelehnt (`open`). Ohne klare Antwort `unclear`: Dann geht nur
// noch derselbe Befehl mit demselben Schlüssel hinaus, auch nach einem Neustart oder mit einer anderen Person.
// Über ein angebundenes Kartengerät heißt derselbe Zustand `card`: Die Kasse fragt nach, bis der Versuch entschieden ist (cafe-card.ts).
import type { Board, CardPayment, Line, Product, ReversalCommand, SaleCommand, SaleReceipts, SaleResult } from '../../../../packages/shift/live';
import { optionQuote } from '../../../../packages/shift/order-options';
import { freshAttempt, phoneMode, type CardAttempt, type CardLink, type Verdict } from './cafe-card';
import { CardRunner, message, noCard, type CardView } from './cafe-card-run';
import type { Phone } from './cafe-phone';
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
type Stored = { sale: OpenSale; parked: ParkedSale[]; pending: Pending | null; done: Completed | null };

export type SaleSnapshot = Stored & CardView & {
  sending: boolean;
  /** Gesendet, aber ohne klare Antwort. `reason` nennt die Ursache. */
  unclear: boolean;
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
  /** Fehlt ohne angebundenes Gerät. */
  card?: CardLink;
};
export type SaleIO = SaleLink & { store: SaleStore; id(): string; phone?: Phone };

const empty = (): OpenSale => ({ lines: [], serviceMode: 'takeaway' });
/** Offener Versuch am Kartengerät. */
export const cardSale = (pending: Pending | null | undefined) => pending?.kind === 'verkauf' && pending.card ? pending as CardSale : undefined;
export const phaseOf = ({ pending, unclear, done }: SaleSnapshot) => pending ? cardSale(pending) ? 'card' : unclear ? 'unclear' : 'sending' : done ? 'done' : 'open';
export const receiptNumber = ({ series, number }: Pick<Receipt, 'series' | 'number'>) => `${series}-${number}`;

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

export class SaleClient extends CardRunner<SaleCommand, CardPayment> {
  private io: SaleIO;
  private listeners = new Set<() => void>();
  private value: SaleSnapshot;
  private loads = 0;
  /** Der abgelehnte Versuch, solange der Gast das Ergebnis vor sich hat. */
  private again?: CardSale | null;

  constructor(io: SaleIO) {
    super();
    this.io = io;
    const raw = io.store.read();
    const known = raw === null ? undefined : restore(raw);
    this.value = {
      ...(known ?? { sale: empty(), parked: [], pending: null, done: null }),
      ...noCard, sending: false, unclear: !!known?.pending && !cardSale(known.pending), stored: true, reversed: null, receipts: null, loading: false, listFailure: '',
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
    this.rest();
    this.update({ reversed: null, receipts: null, loading: false, listFailure: '', other: null, verdict: null });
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
    const device = payment.device && method === 'karte', phone = phoneMode(board.card);
    // Ohne Weg zum Gerät darf daraus nie still eine Buchung von Hand werden.
    if (device && (!this.io.card || (phone && !this.phone))) return;
    void this.submit({
      kind: 'verkauf', givenCents: method === 'bar' ? givenCents : null, ...(device ? { card: freshAttempt(phone) } : {}),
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
        await this.keep({ pending, sending: true, unclear: false, reason: '', failure: '', reversed: null, verdict: null });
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

  protected get line() { return this.io.card; }
  protected get phone() { return this.io.phone; }
  protected get charge() {
    const pending = cardSale(this.value.pending);
    return pending && { command: pending.command, card: pending.card, amountCents: pending.command.totalCents + pending.command.tipCents };
  }
  protected get saving() { return this.value.sending; }
  protected get busy() { return !!this.value.pending; }
  protected get view() { return this.value; }
  protected show(patch: Partial<CardView>) { this.update(patch); }
  protected note(card: CardAttempt) {
    const pending = cardSale(this.value.pending);
    if (pending) this.keep({ pending: { ...pending, card } });
  }
  protected declined(failure: string, verdict: Verdict | null) {
    this.again = verdict && cardSale(this.value.pending);
    this.refused(failure, verdict);
  }
  protected paid({ result }: CardPayment) {
    const pending = cardSale(this.value.pending);
    if (!pending || !result?.ok) return;
    const { totalCents, tipCents } = result.receipt;
    this.booked(pending, result.receipt, { paid: true, totalCents, tipCents });
  }
  /** Der Gast hat das Ergebnis gesehen, die Bedienung hat das Gerät zurück. */
  handBack = () => { this.update({ verdict: null }); };
  /** Neuer Versuch mit demselben Verkauf und demselben Trinkgeld. Der Schlüssel des abgelehnten ist verbraucht. */
  retryCard = () => {
    const { verdict, pending } = this.value, { again } = this;
    if (!again || pending || !verdict || verdict.paid || !verdict.again) return;
    void this.submit({ ...again, card: freshAttempt(again.card.phone), command: { ...again.command, key: this.io.id() } });
  };

  private refused(failure: string, verdict: Verdict | null = null) {
    this.keep({ pending: null, sending: false, unclear: false, reason: '', outcome: null, failure, verdict });
  }
  private booked(pending: Pending, receipt: Receipt, verdict: Verdict | null = null) {
    const { receipts, done, loading } = this.value;
    // Eine Liste, die noch unterwegs ist, kennt diesen Beleg vielleicht nicht. Sie wird danach neu geladen.
    this.loads++;
    const settled = { pending: null, sending: false, unclear: false, reason: '', outcome: null, failure: '', loading: false, verdict };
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
