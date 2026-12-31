// Kassenabschluss und Kassenbuch am Kassendienst: laden, zählen, abschließen, buchen. Der Zustand liegt hier und nicht in den Ansichten,
// damit eine angefangene Zählung das Drehen und jeden Seitenwechsel übersteht. Sie endet mit der Abmeldung.
// Abschluss und Buchung liegen vor dem Senden auf dem Gerät. Ohne Antwort geht nur derselbe Befehl mit demselben Schlüssel hinaus,
// auch nach einem Neustart und mit einer anderen Person: Der Vorgang gehört zum Gerät, wie beim Verkauf.
import type { CashCommand, ClosingCheck, ClosingCommand, ClosingState } from '../../../../packages/shift/types';
import {
  bookingProblem, cashCommand, closingCommand, closingStep, countFor, directionNames, monthOf, unanswered,
  type Booking, type CashEntry, type Checked, type Closing, type ClosingEntry, type ClosingEvent, type ClosingFlow, type CountDraft,
} from './cafe-closing';
import { Declined } from './cafe-protocol';

/** Ohne Antwort geblieben. Liegt auf dem Gerät, bis der Kassendienst antwortet. */
export type TillPending = { closing: ClosingCommand | null; cash: CashCommand | null };
/** Wege zum Kassendienst. Eine Ablehnung kommt als `Declined` mit dem Text des Servers, alles andere heißt: keine Antwort. */
export type TillLink = {
  readonly pending: Readonly<TillPending>;
  /** Mit `month` kommen zusätzlich alle Abschlüsse und Buchungen dieses Monats. */
  read(month?: string): Promise<ClosingState>;
  /** Jede Zählung steht im Verlauf, deshalb nur auf Knopfdruck. */
  check(count: ClosingCheck): Promise<Omit<Checked, 'count'>>;
  close(command: ClosingCommand): Promise<Closing>;
  book(command: CashCommand): Promise<CashEntry>;
};
/** `limited`: Ein älterer Kassendienst kennt nur die letzten zehn Abschlüsse, nicht den ganzen Monat. */
export type MonthRows = { month: string; closings: ClosingEntry[]; entries: CashEntry[]; limited: boolean };
export type TillSnapshot = {
  state: ClosingState | null;
  month: string;
  rows: MonthRows | null;
  loading: boolean;
  /** Grund, warum der Stand nicht geladen ist. */
  failure: string;
  flow: ClosingFlow;
  /** Kassenbuchung in Arbeit. */
  booking: Booking | null;
  /** Gesendete Kassenbuchung ohne Antwort. */
  cash: CashCommand | null;
  /** Eine Kassenbuchung ist unterwegs. */
  sending: boolean;
  /** Warum nichts gebucht wurde. */
  error: string;
};
const message = (error: unknown) => error instanceof Error && error.message ? error.message : 'Keine Antwort von der Kasse. Bitte noch einmal versuchen.';

export class TillClient {
  private link: TillLink;
  private id: () => string;
  private changed: () => void;
  private value: TillSnapshot;
  private listeners = new Set<() => void>();
  private turn = 0;

  /** `changed`: Etwas ist gebucht, der Schichtstand ist zu erneuern. */
  constructor(link: TillLink, id: () => string, changed: () => void = () => {}) {
    this.link = link;
    this.id = id;
    this.changed = changed;
    const { closing, cash } = link.pending;
    this.value = {
      state: null, month: '', rows: null, loading: false, failure: '', booking: null, cash, sending: false, error: '',
      flow: closing ? { step: 'offen', command: closing, sending: 'unklar' } : { step: 'zu' },
    };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.value;
  private update(patch: Partial<TillSnapshot>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach(fn => fn());
  }
  private advance(event: ClosingEvent) {
    const flow = closingStep(this.value.flow, event);
    if (flow !== this.value.flow) this.update({ flow });
  }

  /** Lädt den Stand und einen Monat. Nur die jüngste Anfrage zählt, eine späte Antwort verdrängt keinen neueren Stand. */
  load = async (month = this.value.month): Promise<ClosingState | null> => {
    const turn = ++this.turn;
    this.update({ month, loading: true, failure: '' });
    try {
      let limited = false;
      const state = await this.link.read(month).catch(error => {
        if (!(error instanceof Declined)) throw error;
        limited = true;
        return this.link.read();
      });
      if (turn !== this.turn) return null;
      const { closings, entries } = state.month ?? state, inMonth = (row: { businessDate: string }) => monthOf(row.businessDate) === month;
      this.update({ state, loading: false, rows: { month, closings: closings.filter(inMonth), entries: entries.filter(inMonth), limited } });
      return state;
    } catch (error) {
      if (turn === this.turn) this.update({ loading: false, failure: message(error) });
      return null;
    }
  };

  /** Unterwegs. Bis zur Antwort meldet sich niemand ab. */
  get sending() {
    const { flow, sending } = this.value;
    return sending || ('sending' in flow && flow.sending === 'laeuft');
  }
  /** Abschluss oder Buchung ohne Antwort. Dann beginnt nichts Neues. */
  get waiting() { return !!this.value.cash || unanswered(this.value.flow); }

  begin(businessDate: string) { if (!this.value.cash) this.advance({ kind: 'begin', businessDate }); }
  edit(change: Partial<CountDraft>) { this.advance({ kind: 'edit', change }); }
  next() { this.advance({ kind: 'next' }); }
  back() { this.advance({ kind: 'back' }); }
  leave() { this.advance({ kind: 'leave' }); }
  async count() {
    if (this.value.flow.step !== 'zaehlen' || this.value.flow.checking) return;
    this.advance({ kind: 'check' });
    if (this.value.flow.step === 'zaehlen' && this.value.flow.checking) await this.examine();
  }
  /** Schließt mit der gesehenen Prüfung ab. Ohne Antwort geht beim nächsten Mal derselbe Befehl hinaus. */
  async confirm() {
    const { flow, cash } = this.value;
    if ((flow.step !== 'bestaetigen' && flow.step !== 'offen') || flow.sending === 'laeuft' || cash) return;
    const command = flow.step === 'offen' ? flow.command : this.link.pending.closing ?? closingCommand(flow, this.id());
    this.advance({ kind: 'send' });
    try {
      const closing = await this.link.close(command);
      this.advance({ kind: 'closed', closing });
      this.changed();
      void this.load(monthOf(closing.businessDate));
    } catch (error) {
      // Abgelehnt heißt: nichts abgeschlossen. Eine neue Prüfung derselben Zählung zeigt, ob etwas dazugekommen ist.
      if (error instanceof Declined) await this.examine(error.message);
      else this.advance(this.link.pending.closing ? { kind: 'lost' } : { kind: 'failed', message: message(error) });
    }
  }
  private async examine(refusal?: string) {
    const count = countFor(this.value.flow);
    if (!count) return;
    try {
      this.advance({ kind: 'checked', checked: { count, ...await this.link.check(count) }, refusal });
    } catch (error) {
      const refused = error instanceof Declined;
      this.advance(refused && refusal !== undefined ? { kind: 'recount', message: error.message } : { kind: 'failed', message: message(error) });
      if (refused) void this.load();
    }
  }

  private get free() { return !this.value.cash && !this.value.sending; }
  write(booking: Booking | null) { if (this.free) this.update({ booking, error: '' }); }
  dismiss() { this.update({ error: '' }); }
  /** Bucht oder schickt die offene Buchung noch einmal. Liefert, was gebucht ist. */
  async book(): Promise<string | undefined> {
    const { booking, cash, sending } = this.value;
    if (sending || (!cash && (!booking || bookingProblem(booking)))) return undefined;
    const command = cash ?? cashCommand(booking!, this.id());
    this.update({ sending: true, error: '', cash: command });
    try {
      const entry = await this.link.book(command);
      this.update({ sending: false, cash: null, booking: null });
      this.changed();
      void this.load(monthOf(entry.businessDate));
      return 'reversesId' in command ? 'Buchung ausgeglichen' : directionNames[command.direction] + ' gebucht';
    } catch (error) {
      const open = this.link.pending.cash;
      this.update({ sending: false, cash: open, error: open ? '' : message(error) });
      // Abgelehnt, etwa weil jemand anderes die Buchung schon ausgeglichen hat.
      if (error instanceof Declined) void this.load();
      return undefined;
    }
  }
}
