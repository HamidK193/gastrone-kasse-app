// Ablauf eines Versuchs am Kartengerät, derselbe im Direktverkauf (cafe-sale.ts) und am Tisch (cafe-table-card.ts): senden, nachfragen,
// abbrechen, entscheiden. Was gebucht wird und wo der Versuch auf dem Gerät liegt, weiß nur, wer davon erbt.
import type { Board, CardOutcome, UnresolvedCard } from '../../../../packages/shift/live';
import {
  cancellable, cardPace, guestRefusal, isSettled, outcomesFor, phoneMode, refusalOf, type AnyPayment, type CardAttempt, type CardLink, type PhoneMode, type PhoneView, type Verdict,
} from './cafe-card';
import { instead, type Phone, type Reading } from './cafe-phone';
import { Declined } from './cafe-protocol';

/** Versuch eines anderen Geräts, den hier gerade jemand ansieht. `result` erst, wenn er entschieden ist. */
export type OtherCard = Pick<UnresolvedCard, 'key' | 'amountCents' | 'at' | 'label'> & { card: CardAttempt; reason: string; outcome: CardOutcome | null; result: AnyPayment | null };
/** `amountCents`: Betrag samt Trinkgeld, wie ihn der Gast gesehen hat. */
export type Charge<Command> = { command: Command; card: CardAttempt; amountCents: number };
export type CardView = {
  /** Warum die letzte Nachfrage nicht durchkam. */
  reason: string;
  /** Antwort des simulierten Kartengeräts, die gerade unterwegs ist. */
  outcome: CardOutcome | null;
  /** Berührt den eigenen Vorgang nicht und wird nicht abgelegt. */
  other: OtherCard | null;
  /** Ergebnis, das der Gast noch vor sich hat. Es wird nicht abgelegt: Nach einem Neustart hat die Bedienung das Gerät. */
  verdict: Verdict | null;
  /** Nur am iPhone, das die Karte selbst liest. Fehlt, bis der Kassendienst auf die Karte wartet. */
  phone: PhoneView | null;
};
export const noCard: CardView = { reason: '', outcome: null, other: null, verdict: null, phone: null };
/** So viele Antworten ohne Kennung zum Bezahlen gelten noch als Moment. */
const patience = 5;
export const message = (error: unknown) => error instanceof Error && error.message ? error.message : 'Keine Antwort vom Kassendienst.';

export abstract class CardRunner<Command extends { key: string }, Payment extends AnyPayment> {
  /** Neuer Kartenauftrag, der dieses Gerät noch nie verlassen hat. Nur er geht ohne vorherige Nachfrage hinaus. */
  protected unsent = '';
  protected misses = 0;
  /** Anfragen zu Kartenzahlungen, die gerade unterwegs sind. */
  private asking = new Map<string, Promise<void>>();
  /** Hier schon entschiedene Versuche. Die Liste des Kassendienstes kann noch einen Moment älter sein. */
  private settled = new Set<string>();
  /** Auftrag für das iPhone. Die Kennung zum Bezahlen steht nur hier, nie im Stand der Ansicht und nie in der Ablage. */
  private order?: { key: string; secret: string; asked: boolean; reading?: Reading };
  /** Wie oft der Kassendienst auf die Karte wartete, ohne die Kennung zu nennen. */
  private unnamed = 0;
  /** Beendet das Warten auf das iPhone, wenn jemand abbricht. */
  private halt?: () => void;

  protected abstract get line(): CardLink<Command, Payment> | undefined;
  /** Nur in einer App mit dem Zahlungsbaustein. */
  protected abstract get phone(): Phone | undefined;
  protected abstract get charge(): Charge<Command> | undefined;
  /** Solange der Vorgang noch gesichert wird, geht nichts hinaus. */
  protected abstract get saving(): boolean;
  /** Irgendein eigener Vorgang ist offen, auch einer ohne Karte. */
  protected abstract get busy(): boolean;
  protected abstract get view(): CardView;
  protected abstract show(patch: Partial<CardView>): void;
  /** Neuer Stand des eigenen Versuchs. Er wird auf dem Gerät abgelegt. */
  protected abstract note(card: CardAttempt): void;
  /** `failure` ist der Satz für die Bedienung. Wer selbst abgebrochen hat, braucht kein Ergebnis für den Gast. */
  protected abstract declined(failure: string, verdict: Verdict | null): void;
  /** `result` ist hier immer ein Beleg. */
  protected abstract paid(payment: Payment): void;

  /** Kartengerät, über das hier kassiert werden kann. Soll das iPhone selbst lesen und kann es nicht, gilt derselbe Weg wie ohne Gerät. */
  device({ card }: Pick<Board, 'card'>) { return card && (!card.phone || this.phone) ? card : undefined; }
  /** Macht das iPhone bereit, bevor der Gast es bekommt. Leer, wenn es losgehen kann, sonst der Satz für die Bedienung. Fehlt ohne solches iPhone. */
  preparing({ card }: Pick<Board, 'card'>) {
    const { phone } = this, mode = phoneMode(card);
    return phone && mode ? async () => {
      const trouble = await phone.prepare(mode);
      return trouble && `${trouble} ${instead}`;
    } : undefined;
  }

  /** Je Versuch ist nie mehr als eine Anfrage unterwegs. Wer dazukommt, wartet mit. */
  private once(key: string, ask: () => Promise<void>) {
    const running = this.asking.get(key) ?? ask().finally(() => { this.asking.delete(key); });
    this.asking.set(key, running);
    return running;
  }
  /** Den Stand am Kartengerät nachfragen. */
  follow = async () => {
    const { charge, line } = this;
    if (charge && line && !this.saving) await this.once(charge.command.key, () => this.ask(charge, line));
  };
  /** Pause bis zur nächsten Nachfrage. Kommt nichts durch, werden die Abstände größer. */
  get pace() {
    if (this.misses) return Math.min(this.misses * 2000, 10000);
    return this.charge?.card.state === 'unklar' ? cardPace.unclear : cardPace.open;
  }
  /** Ein Wunsch, keine Entscheidung: Bis der Kassendienst antwortet, bleibt der Versuch offen. */
  cancelCard = () => {
    const { charge } = this;
    if (!charge || this.saving || !cancellable(charge.card)) return;
    this.halt?.();
    this.order?.reading?.stop();
    this.mark(charge.command.key, { cancel: 'offen' });
    void this.soon(charge.command.key, this.follow);
  };
  simulate = (outcome: CardOutcome) => {
    const { charge } = this;
    if (!charge || this.view.outcome || !outcomesFor(charge.card).includes(outcome)) return;
    if (charge.card.phone) return void this.read(outcome);
    this.show({ outcome });
    // Das Gerät antwortet dem Kassendienst erst danach. Die zweite Nachfrage holt das Ergebnis, ohne auf den nächsten Takt zu warten.
    void this.soon(charge.command.key, this.follow).then(this.follow);
  };
  /**
   * Das iPhone liest die Karte und bezahlt den Auftrag. Was dabei herauskam, sagt danach der Kassendienst. Je Versuch liest es nie zweimal
   * zugleich, und ist die Bezahlung einmal hinaus, nie wieder. `outcome`: Testkarte.
   */
  private async read(outcome?: CardOutcome) {
    const { charge, order, phone } = this;
    if (!phone || !charge?.card.phone || charge.card.cancel || order?.key !== charge.command.key || order.asked || order.reading) return;
    order.reading = phone.read({ secret: order.secret, amountCents: charge.amountCents, mode: charge.card.phone, card: outcome });
    this.show({ phone: { step: 'liest', note: '' }, outcome: outcome ?? null });
    const { asked, left, note } = await order.reading.done;
    order.reading = undefined;
    order.asked = asked;
    if (this.order !== order) return;
    if (left) this.cancelCard();
    await this.soon(order.key, this.follow);
    if (this.order === order && !asked) this.show({ phone: { step: 'bereit', note }, outcome: null });
  }
  /**
   * Der Kassendienst wartet auf die Karte. Die Kennung gibt er nur der Anmeldung, die den Versuch begonnen hat. Ist er selbst eben neu
   * gestartet, kommt sie erst mit einer der nächsten Antworten.
   */
  private offer(key: string, mode: PhoneMode, secret: string | undefined) {
    if (this.order?.key === key) return;
    if (!secret || !this.phone) {
      if (++this.unnamed === patience) this.show({ phone: { step: 'fremd', note: '' } });
      return;
    }
    this.order = { key, secret, asked: false };
    this.show({ phone: { step: 'bereit', note: '' } });
    // Der simulierte Leser wartet auf „Karte annehmen“ oder „Karte ablehnen“.
    if (mode === 'echt') void this.read();
  }
  /** Beendet das Lesen und vergisst die Kennung. Der Versuch bleibt, wie er ist: War die Karte schneller, erfährt es die Kasse beim Kassendienst. */
  rest = () => {
    this.order?.reading?.stop();
    this.order = undefined;
    this.unnamed = 0;
    if (this.view.phone) this.show({ phone: null, outcome: null });
  };
  /** Wartet auf das iPhone. Ein Abbruch wartet nicht mit. */
  private async ready(phone: Phone, mode: PhoneMode) {
    const halted = new Promise<string>(resolve => { this.halt = () => resolve(''); });
    try {
      return await Promise.race([phone.prepare(mode), halted]);
    } finally { this.halt = undefined; }
  }
  /** Gleich nach der laufenden Anfrage noch einmal, damit ein Tipp nicht auf den nächsten Takt wartet. */
  private async soon(key: string, ask: () => Promise<void>) {
    await this.asking.get(key);
    await ask();
  }

  /** Hier schon entschieden, auch wenn der Schichtstand den Versuch noch einen Moment als offen nennt. */
  decided = (key: string) => this.settled.has(key);
  /** Ungeklärte Kartenzahlungen anderer Geräte. Der eigene offene Vorgang hat seine eigene Ansicht. */
  unresolved({ card }: Board) {
    const own = this.charge?.command.key;
    return (card?.unresolved ?? []).filter(({ key }) => key !== own && !this.settled.has(key));
  }
  inspect(entry: UnresolvedCard | null) {
    if (entry && this.busy) return;
    this.show({ other: entry && { key: entry.key, amountCents: entry.amountCents, at: entry.at, ...(entry.label ? { label: entry.label } : {}),
      card: { state: entry.state }, reason: '', outcome: null, result: null } });
  }
  /** Den Stand des angesehenen Versuchs nachfragen. Hier entsteht nie ein Auftrag. */
  check = async () => {
    const { other } = this.view, { line } = this;
    if (other && !other.result && line) await this.once(other.key, () => this.look(other, line));
  };
  answer = (outcome: CardOutcome) => {
    const { other } = this.view;
    if (!other || other.outcome || !outcomesFor(other.card).includes(outcome)) return;
    this.show({ other: { ...other, outcome } });
    void this.soon(other.key, this.check).then(this.check);
  };
  private async look({ key, outcome }: OtherCard, line: CardLink<Command, Payment>) {
    const show = (change: Partial<OtherCard>) => {
      const { other } = this.view;
      if (other?.key === key) this.show({ other: { ...other, ...change, ...(outcome ? { outcome: null } : {}) } });
    };
    try {
      const payment = (outcome && await line.simulate(key, outcome).catch(() => null)) || await line.state(key);
      if (!payment) throw new Error('Der Kassendienst findet diese Zahlung nicht mehr.');
      const result = isSettled(payment) ? payment : null;
      if (result) this.settled.add(key);
      show({ card: { state: payment.state }, reason: '', result });
    } catch (error) {
      show({ reason: message(error) });
    }
  }

  private async ask({ command, amountCents, card: { state, cancel, phone: mode } }: Charge<Command>, line: CardLink<Command, Payment>) {
    const { key } = command;
    // Eine Testkarte liest das iPhone selbst, davon erfährt der Kassendienst nichts.
    const outcome = mode ? null : this.view.outcome;
    let starting = false;
    try {
      let payment: Payment | null | undefined;
      // Abbruch und Simulation liefern denselben Stand wie eine Nachfrage. Kommen sie nicht durch, klärt ihn die Nachfrage.
      if (state && outcome) payment = await line.simulate(key, outcome).catch(() => undefined);
      else if (state && cancel === 'offen') {
        payment = await line.cancel(key).catch(() => undefined);
        if (payment) this.mark(key, { cancel: 'gesendet' });
      }
      if (!payment && this.unsent !== key) payment = await line.state(key);
      if (!payment) {
        // Unbekannt, obwohl er schon bestätigt war: Dann kann die Karte belastet sein, ein neuer Auftrag wäre eine zweite Zahlung.
        if (state) throw new Error(`Der Kassendienst findet diese Zahlung nicht mehr.${mode ? '' : ' Sieh am Kartengerät nach, ob sie angekommen ist.'}`);
        if (mode && this.phone) {
          // Bis hierher weiß der Kassendienst nichts von diesem Versuch. Er beginnt erst, wenn das iPhone eine Karte lesen kann.
          const trouble = await this.ready(this.phone, mode);
          if (this.charge?.card.cancel) return this.declined('Die Zahlung wurde abgebrochen. Es wurde nichts abgebucht.', null);
          if (trouble) return this.declined(`Es wurde nichts abgebucht. ${trouble} ${instead}`, null);
        }
        this.unsent = '';
        starting = true;
        payment = await line.start(command);
      }
      this.misses = 0;
      if (outcome) this.show({ outcome: null });
      this.decide(key, payment);
    } catch (error) {
      // Nur der Auftrag selbst kann abgelehnt werden. Eine misslungene Nachfrage sagt nichts über die Zahlung.
      if (starting && error instanceof Declined) {
        return this.declined(`Es wurde nichts abgebucht. ${error.message}`, guestRefusal(amountCents));
      }
      this.misses++;
      this.show({ reason: message(error), ...(outcome ? { outcome: null } : {}) });
    }
  }
  private decide(key: string, payment: Payment) {
    const { charge } = this;
    if (charge?.command.key !== key) return;
    const { state, result, reason } = payment;
    if (isSettled(payment)) {
      this.settled.add(key);
      this.rest();
    }
    if (state === 'abgelehnt') {
      return this.declined(refusalOf(payment), charge.card.cancel && reason === 'abbruch' ? null : guestRefusal(charge.amountCents, payment));
    }
    // Bezahlt ohne Beleg ist kein Fehler: Der Kassendienst holt die Buchung nach, die Kasse fragt weiter.
    if (state === 'genehmigt' && result?.ok) return this.paid(payment);
    if (this.view.reason) this.show({ reason: '' });
    this.mark(key, { state });
    if (charge.card.phone && state === 'am-geraet') this.offer(key, charge.card.phone, payment.phone?.secret);
  }
  /** Schreibt nur bei einem neuen Stand auf das Gerät, nicht bei jeder Nachfrage. */
  private mark(key: string, change: Partial<CardAttempt>) {
    const { charge } = this;
    if (charge?.command.key !== key) return;
    const card = { ...charge.card, ...change };
    if (card.state !== charge.card.state || card.cancel !== charge.card.cancel) this.note(card);
  }
}
