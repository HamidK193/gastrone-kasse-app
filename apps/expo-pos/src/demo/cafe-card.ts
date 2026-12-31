// Kartenzahlung am angebundenen Gerät (AUSBAU-22-12, Abschnitt 14): Zustände und Sätze, ohne React.
// Ablauf eines Versuchs: gesendet → `angefordert` → `am-geraet` → `genehmigt` (Beleg) oder `abgelehnt` (neuer Versuch mit neuem Schlüssel).
// Aus `unklar` führt nur eine Antwort des Kassendienstes heraus. Die App entscheidet nie selbst, ob bezahlt wurde.
import type { CardOutcome, CardPayment, CardState, SaleCommand } from '../../../../packages/shift/live';

/** `null`: Der Kassendienst hat diesen Auftrag noch nicht bestätigt. `cancel`: Abbruch gewünscht oder schon gesendet. */
export type CardAttempt = { state: CardState | null; cancel?: 'offen' | 'gesendet' };

/** Wege zum Kartengerät über den Kassendienst. `null` heißt: Er kennt den Schlüssel nicht. */
export type CardLink = {
  start(command: SaleCommand): Promise<CardPayment>;
  state(key: string): Promise<CardPayment | null>;
  cancel(key: string): Promise<CardPayment | null>;
  /** Nur am simulierten Gerät. */
  simulate(key: string, outcome: CardOutcome): Promise<CardPayment | null>;
};

/** Abstand der Nachfragen in Millisekunden. Ein unklarer Versuch kann lange dauern. */
export const cardPace = { open: 1000, unclear: 3000 };

/** Ein Abbruch ist nur ein Wunsch und nur möglich, solange das Gerät noch nicht geantwortet hat. */
export const cancellable = ({ state, cancel }: CardAttempt) => !cancel && (state === null || state === 'angefordert' || state === 'am-geraet');
/** Antworten des simulierten Geräts. Einen unklaren Versuch klärt nur Annehmen oder Ablehnen. */
export const outcomesFor = ({ state }: CardAttempt): CardOutcome[] =>
  state === 'unklar' ? ['annehmen', 'ablehnen'] : state === 'genehmigt' || state === 'abgelehnt' ? [] : ['annehmen', 'ablehnen', 'schweigen'];
/** Entschieden ist ein Versuch erst mit Beleg oder Ablehnung. Bezahlt ohne Beleg ist es noch nicht. */
export const isSettled = ({ state, result }: CardPayment) => state === 'abgelehnt' || (state === 'genehmigt' && result?.ok === true);

const once = 'Nicht noch einmal kassieren.';
/** Was gerade passiert, in einem Satz groß und einem klein. `reason`: Die letzte Nachfrage kam nicht durch. */
export function cardStatus({ state, cancel }: CardAttempt, { online, reason }: { online: boolean; reason: string }): { title: string; text: string; calm: boolean } {
  const lost = !online ? 'Die Kasse wartet auf die Verbindung und fragt dann von selbst nach.' : reason;
  if (state === 'genehmigt') return { title: 'Bezahlt. Der Beleg wird noch gebucht.', text: lost ? `${once} ${lost}` : once, calm: true };
  if (state === 'unklar') return { title: 'Zahlung unklar', text: `${once} ${lost || 'Das Kartengerät hat nicht geantwortet, die Kasse fragt weiter nach.'}`, calm: false };
  if (lost) return { title: state ? 'Stand gerade nicht bekannt' : 'Noch nicht bestätigt', text: `${once} ${lost}`, calm: false };
  if (cancel) return { title: 'Wird abgebrochen …', text: 'War die Karte schneller, gilt die Zahlung.', calm: true };
  if (state === 'am-geraet') return { title: 'Karte ans Gerät halten', text: 'Der Betrag steht am Kartengerät.', calm: true };
  return { title: 'Wird an das Kartengerät gesendet …', text: 'Einen Moment noch.', calm: true };
}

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
const refused = ({ reason }: CardPayment) => (reason && refusals[reason]) || 'Die Zahlung wurde abgelehnt.';
/** Satz nach einer Ablehnung: der Grund, dass nichts abgebucht wurde, und wie es weitergeht. */
export function refusalOf(payment: CardPayment) {
  const { reason, result } = payment;
  // Nur beim Verkauf selbst weiß der Kassendienst mehr, etwa „Schicht geschlossen“.
  const detail = reason === 'verkauf' && result?.ok === false ? result.message : reason && ways[reason];
  return [refused(payment), 'Es wurde nichts abgebucht.', detail].filter(Boolean).join(' ');
}
/** Ergebnis eines Versuchs, den ein anderes Gerät gesendet hat. Der Verkauf dazu liegt nicht hier. */
export function settledStatus(payment: CardPayment): { title: string; text: string; calm: boolean } {
  const { result } = payment;
  if (result?.ok) return { title: 'Bezahlt und gebucht', text: `Beleg ${result.receipt.series}-${result.receipt.number}. ${once}`, calm: true };
  return { title: 'Nicht bezahlt', text: `${refused(payment)} Es wurde nichts abgebucht.`, calm: false };
}
