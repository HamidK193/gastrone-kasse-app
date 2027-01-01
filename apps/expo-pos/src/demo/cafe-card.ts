// Kartenzahlung am angebundenen Gerät (AUSBAU-22-12, Abschnitt 14): Zustände und Sätze, ohne React.
// Ablauf eines Versuchs: gesendet → `angefordert` → `am-geraet` → `genehmigt` (Beleg) oder `abgelehnt` (neuer Versuch mit neuem Schlüssel).
// Aus `unklar` führt nur eine Antwort des Kassendienstes heraus. Die App entscheidet nie selbst, ob bezahlt wurde.
import type { Board, CardOutcome, CardPayment, CardState, CheckoutCardPayment, SaleCommand, TableCard, UnresolvedCard } from '../../../../packages/shift/live';

/** Dieses iPhone liest die Karte selbst (cafe-phone.ts), mit simuliertem oder echtem Leser. */
export type PhoneMode = 'simuliert' | 'echt';
/** `null`: Der Kassendienst hat diesen Auftrag noch nicht bestätigt. `cancel`: Abbruch gewünscht oder schon gesendet. Der Versuch liegt auf dem Gerät. */
export type CardAttempt = { state: CardState | null; cancel?: 'offen' | 'gesendet'; phone?: PhoneMode };
/** `fremd`: Lesen darf nur die Anmeldung, die den Versuch begonnen hat. `note`: Warum die Karte nicht gelesen wurde. */
export type PhoneView = { step: 'bereit' | 'liest' | 'fremd'; note: string };

/** Ohne Angabe liegt das Kartengerät neben der Kasse. */
export const phoneMode = (card: Board['card']): PhoneMode | undefined => card?.phone ? card.simulated ? 'simuliert' : 'echt' : undefined;
/** Ein neuer Versuch auf demselben Weg. */
export const freshAttempt = (phone?: PhoneMode): CardAttempt => ({ state: null, ...(phone ? { phone } : {}) });

/** Antwort des Kassendienstes, im Direktverkauf oder am Tisch. Beide unterscheiden sich nur im Beleg. */
export type AnyPayment = CardPayment | CheckoutCardPayment;
/** Wege zum Kartengerät über den Kassendienst. `null` heißt: Er kennt den Schlüssel nicht. Ohne Angabe die des Direktverkaufs. */
export type CardLink<Command = SaleCommand, Payment = CardPayment> = {
  start(command: Command): Promise<Payment>;
  state(key: string): Promise<Payment | null>;
  cancel(key: string): Promise<Payment | null>;
  /** Nur am simulierten Gerät. */
  simulate(key: string, outcome: CardOutcome): Promise<Payment | null>;
};

/** Abstand der Nachfragen in Millisekunden. Ein unklarer Versuch kann lange dauern. */
export const cardPace = { open: 1000, unclear: 3000 };

/** Ein Abbruch ist nur ein Wunsch und nur möglich, solange das Gerät noch nicht geantwortet hat. */
export const cancellable = ({ state, cancel }: CardAttempt) => !cancel && (state === null || state === 'angefordert' || state === 'am-geraet');
/** Antworten des simulierten Geräts. Einen unklaren Versuch klärt nur Annehmen oder Ablehnen. Am iPhone sind es Testkarten, dort klärt ihn der Kassendienst. */
export const outcomesFor = ({ state, phone }: CardAttempt): CardOutcome[] =>
  phone ? state === null || state === 'angefordert' || state === 'am-geraet' ? ['annehmen', 'ablehnen'] : [] : state === 'unklar' ? ['annehmen', 'ablehnen'] : state === 'genehmigt' || state === 'abgelehnt' ? [] : ['annehmen', 'ablehnen', 'schweigen'];
/** Entschieden ist ein Versuch erst mit Beleg oder Ablehnung. Bezahlt ohne Beleg ist es noch nicht. */
export const isSettled = ({ state, result }: AnyPayment) => state === 'abgelehnt' || (state === 'genehmigt' && result?.ok === true);

const once = 'Nicht noch einmal kassieren.';
/** Was gerade passiert, in einem Satz groß und einem klein. `reason`: Die letzte Nachfrage kam nicht durch. */
export function cardStatus({ state, cancel, phone }: CardAttempt, { online, reason }: { online: boolean; reason: string }): { title: string; text: string; calm: boolean } {
  const lost = !online ? 'Die Kasse wartet auf die Verbindung und fragt dann von selbst nach.' : reason;
  if (state === 'genehmigt') return { title: 'Bezahlt. Der Beleg wird noch gebucht.', text: lost ? `${once} ${lost}` : once, calm: true };
  if (state === 'unklar') return { title: 'Zahlung unklar', text: `${once} ${lost || `${phone ? 'Die Bestätigung fehlt noch' : 'Das Kartengerät hat nicht geantwortet'}, die Kasse fragt weiter nach.`}`, calm: false };
  if (lost) return { title: state ? 'Stand gerade nicht bekannt' : 'Noch nicht bestätigt', text: `${once} ${lost}`, calm: false };
  if (cancel) return { title: 'Wird abgebrochen …', text: 'War die Karte schneller, gilt die Zahlung.', calm: true };
  if (state === 'am-geraet') return { title: 'Karte ans Gerät halten', text: 'Der Betrag steht am Kartengerät.', calm: true };
  return { title: 'Wird an das Kartengerät gesendet …', text: 'Einen Moment noch.', calm: true };
}

/** Derselbe Stand in der Ansicht für den Gast. Sobald etwas unklar ist, gilt der Satz für die Bedienung. Ein echtes Gerät liegt daneben. */
export function guestStatus(attempt: CardAttempt, { simulated = false, phone, ...trouble }: { online: boolean; reason: string; simulated?: boolean; phone?: PhoneView | null }) {
  const status = cardStatus(attempt, trouble);
  if (!status.calm || attempt.cancel || attempt.state === 'genehmigt') return status;
  if (attempt.phone && attempt.state === 'am-geraet') {
    if (phone?.note) return { title: 'Karte nicht gelesen', text: phone.note, calm: false };
    if (phone?.step === 'fremd') return { title: 'Hier geht es nicht weiter', text: 'Brich ab und beginne die Zahlung neu.', calm: false };
    return { title: phone?.step === 'bereit' ? 'Karte hinhalten' : 'Einen Moment noch …', text: '', calm: true };
  }
  return attempt.state === 'am-geraet' ? { ...status, title: 'Karte hinhalten', text: simulated ? '' : status.text } : { ...status, title: 'Einen Moment noch …', text: '' };
}

/** Was der Gast am Ende sieht. `again`: Ein neuer Versuch mit demselben Betrag hat Sinn. */
export type Verdict = { paid: true; totalCents: number; tipCents: number }
  | { paid: false; amountCents: number; title: string; text: string; again: boolean };
/** Ablehnung ohne die Ratschläge für die Bedienung. Ohne Antwort hat der Kassendienst den Auftrag selbst nicht angenommen. */
export function guestRefusal(amountCents: number, payment?: AnyPayment): Verdict {
  const { reason } = payment ?? { reason: 'verkauf' as const };
  return {
    paid: false, amountCents, title: reason === 'karte' ? 'Abgelehnt' : 'Nicht bezahlt', again: reason !== 'verkauf',
    text: `${payment && reason !== 'verkauf' ? refused(payment) : 'Die Zahlung wurde nicht angenommen.'} Es wurde nichts abgebucht.`,
  };
}

/** Kartenzahlung an einem Tisch oder für eine Mitnahme, wie sie andere Geräte zeigen. */
export function chargeName({ state }: Pick<TableCard | UnresolvedCard, 'state'>) {
  if (state === 'genehmigt') return 'Kartenzahlung noch ohne Beleg';
  return state === 'unklar' ? 'Kartenzahlung ungeklärt' : 'Kartenzahlung läuft';
}
/** Dasselbe auf der Tischkachel, dort ist nur Platz für zwei kurze Wörter. */
export const chargeWord = ({ state }: Pick<TableCard, 'state'>) => state === 'unklar' ? 'Karte unklar' : state === 'genehmigt' ? 'Karte bezahlt' : 'Karte läuft';

const refusals: Record<NonNullable<CardPayment['reason']>, string> = {
  verkauf: 'Der Verkauf wurde nicht angenommen.',
  karte: 'Die Karte wurde abgelehnt.',
  abbruch: 'Die Zahlung wurde abgebrochen.',
  zeit: 'Es hat niemand eine Karte vorgehalten.',
  geraet: 'Das Kartengerät konnte die Zahlung nicht ausführen.',
  besetzt: 'Das Kartengerät ist gerade mit einem anderen Verkauf beschäftigt.',
};
const ways: Partial<Record<NonNullable<CardPayment['reason']>, string>> = {
  karte: 'Versuche es mit einer anderen Karte oder kassiere bar.', zeit: 'Sende den Betrag einfach noch einmal, sobald die Karte bereit ist.',
  geraet: 'Versuche es erneut oder kassiere bar.', besetzt: 'Warte kurz oder kassiere bar.',
};
const refused = ({ reason }: AnyPayment) => (reason && refusals[reason]) || 'Die Zahlung wurde abgelehnt.';
/** Satz nach einer Ablehnung: der Grund, dass nichts abgebucht wurde, und wie es weitergeht. */
export function refusalOf(payment: AnyPayment) {
  const { reason, result } = payment;
  // Nur beim Verkauf selbst weiß der Kassendienst mehr, etwa „Schicht geschlossen“.
  const detail = reason === 'verkauf' && result?.ok === false ? result.message : reason && ways[reason];
  return [refused(payment), 'Es wurde nichts abgebucht.', detail].filter(Boolean).join(' ');
}
/** Ergebnis eines Versuchs, den ein anderes Gerät gesendet hat. Der Verkauf dazu liegt nicht hier. */
export function settledStatus(payment: AnyPayment): { title: string; text: string; calm: boolean } {
  const { result } = payment;
  if (result?.ok) {
    const { receipt } = result;
    return { title: 'Bezahlt und gebucht', text: `Beleg ${'series' in receipt ? `${receipt.series}-${receipt.number}` : receipt.number}. ${once}`, calm: true };
  }
  return { title: 'Nicht bezahlt', text: `${refused(payment)} Es wurde nichts abgebucht.`, calm: false };
}
