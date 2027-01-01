// Kartenzahlung am Tisch und beim Mitnehmen über das Kartengerät (AUSBAU-22-12, Abschnitt 25). Der Ablauf eines Versuchs steht in
// cafe-card-run.ts. Wie beim Direktverkauf gehört er zu Gerät und Standort: Er überlebt einen Neustart, und die nächste Person findet ihn vor.
import type { CheckoutCardPayment, TestCheckout, TestReceipt } from '../../../../packages/shift/live';
import { freshAttempt, type CardAttempt, type CardLink, type PhoneMode, type Verdict } from './cafe-card';
import { CardRunner, noCard, type CardView } from './cafe-card-run';
import type { Phone } from './cafe-phone';
import type { SaleStore } from './cafe-sale';

/** Rechnung, wie der Gast sie gesehen hat. Der Befehl entsteht einmal vor dem ersten Senden und wird danach nie neu berechnet. */
export type CardBill = {
  command: TestCheckout;
  /** Ohne Trinkgeld. */
  totalCents: number;
  /** Die offenen Artikel dieser Rechnung. Nur wenn sie noch dieselben sind, gilt der Betrag für einen neuen Versuch. */
  seen: string;
  /** Das iPhone liest die Karte selbst. */
  phone?: PhoneMode;
};
export type TableCharge = CardBill & { card: CardAttempt };
/** `late`: Der Abbruch kam zu spät, die Zahlung gilt. */
export type TablePaid = { command: TestCheckout; receipt: TestReceipt; late?: true };
/** `done` bleibt, bis die Bedienung den Beleg gesehen hat. */
type Stored = { pending: TableCharge | null; done: TablePaid | null };
export type TableCardSnapshot = Stored & CardView & {
  /** Der Versuch wird gerade auf dem Gerät gesichert. */
  saving: boolean;
  /** Warum nichts abgebucht wurde, für das Blatt der Bedienung an dieser Rechnung. */
  failure: (Pick<TestCheckout, 'visitId' | 'partyId'> & { text: string }) | null;
  /** Rechnung zum Ergebnis „Abgelehnt“, solange der Gast es vor sich hat. */
  refused: CardBill | null;
};
export type TableCardLink = CardLink<TestCheckout, CheckoutCardPayment>;
export type TableCardIO = { store: SaleStore; id(): string; line?: TableCardLink; phone?: Phone };

function restore(raw: string | null): Stored {
  try {
    const { pending, done } = JSON.parse(raw ?? '') as Partial<Stored>;
    return { pending: pending?.command?.key && pending.card ? pending : null, done: done?.command?.key && done.receipt ? done : null };
  } catch {
    return { pending: null, done: null };
  }
}

const failed = ({ command: { visitId, partyId } }: Pick<CardBill, 'command'>, text: string) => ({ visitId, partyId, text });

export class TableCards extends CardRunner<TestCheckout, CheckoutCardPayment> {
  private io: TableCardIO;
  private listeners = new Set<() => void>();
  private value: TableCardSnapshot;

  constructor(io: TableCardIO) {
    super();
    this.io = io;
    this.value = { ...restore(io.store.read()), ...noCard, saving: false, failure: null, refused: null };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.value;
  private update(patch: Partial<TableCardSnapshot>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach(fn => fn());
  }
  private keep(patch: Partial<TableCardSnapshot>) {
    this.update(patch);
    const { pending, done } = this.value;
    this.io.store.write(JSON.stringify({ pending, done } satisfies Stored));
    const saved = this.io.store.flush();
    saved.catch(() => undefined);
    return saved;
  }
  flush() { return this.io.store.flush(); }
  /** Neue Anmeldung am selben Standort. Ein offener Versuch bleibt, wie er ist. */
  link(line: TableCardLink) {
    this.io = { ...this.io, line };
    this.rest();
    this.update({ other: null, verdict: null, refused: null, failure: null });
  }

  protected get line() { return this.io.line; }
  protected get phone() { return this.io.phone; }
  protected get charge() {
    const { pending } = this.value;
    return pending ? { command: pending.command, card: pending.card, amountCents: pending.totalCents + pending.command.tipCents } : undefined;
  }
  protected get saving() { return this.value.saving; }
  protected get busy() { return !!this.value.pending; }
  protected get view() { return this.value; }
  protected show(patch: Partial<CardView>) { this.update(patch); }
  protected note(card: CardAttempt) {
    const { pending } = this.value;
    if (pending) void this.keep({ pending: { ...pending, card } });
  }
  protected declined(text: string, verdict: Verdict | null) {
    const { pending } = this.value;
    void this.keep({ pending: null, reason: '', outcome: null, failure: pending && failed(pending, text), verdict, refused: verdict && pending && { ...pending, phone: pending.card.phone } });
  }
  protected paid({ result }: CheckoutCardPayment) {
    const { pending } = this.value;
    if (!pending || !result?.ok) return;
    const { command, card } = pending, { receipt } = result;
    void this.keep({
      pending: null, reason: '', outcome: null, failure: null, refused: null, done: { command, receipt, ...(card.cancel ? { late: true as const } : {}) },
      verdict: { paid: true, totalCents: receipt.totalCents, tipCents: receipt.tipCents },
    });
  }

  /** „Weiter“ beim Gast. Der Betrag samt Trinkgeld steht damit fest. */
  begin({ command, ...bill }: Omit<CardBill, 'command'> & { command: Omit<TestCheckout, 'key'> }) {
    void this.submit({ ...bill, command: { ...command, key: this.io.id() } });
  }
  /** Neuer Versuch mit demselben Betrag. Der Schlüssel des abgelehnten ist verbraucht. `version`: der Stand des Tisches von jetzt. */
  retryCard(version: number) {
    const { refused, verdict } = this.value;
    if (!refused || !verdict || verdict.paid || !verdict.again) return;
    void this.submit({ ...refused, command: { ...refused.command, expectedVersion: version, key: this.io.id() } });
  }
  private async submit({ command, totalCents, seen, phone }: CardBill) {
    if (this.value.pending || this.value.done || !this.io.line || (phone && !this.phone)) return;
    this.misses = 0;
    this.unsent = command.key;
    try {
      // Erst sichern, dann senden. Sonst ginge eine angenommene Zahlung mit einem Neustart verloren.
      await this.keep({ pending: { command, totalCents, seen, card: freshAttempt(phone) }, saving: true, reason: '', failure: null, verdict: null, refused: null, other: null });
    } catch {
      void this.keep({ pending: null, saving: false, failure: failed({ command }, 'Dieses Gerät konnte den Vorgang nicht sichern. Es wurde nichts abgebucht.') });
      return;
    }
    this.update({ saving: false });
    await this.follow();
  }

  /** Der Gast hat das Ergebnis gesehen, die Bedienung hat das Gerät zurück. */
  handBack = () => { this.update({ verdict: null, refused: null }); };
  /** Der Beleg ist gesehen. */
  next = () => { if (this.value.done) void this.keep({ done: null }); };
  dismiss = () => { if (this.value.failure) this.update({ failure: null }); };
}
