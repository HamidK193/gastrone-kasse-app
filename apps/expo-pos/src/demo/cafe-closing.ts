// Kassenabschluss und Kassenbuch (AUSBAU-22-12, Abschnitt 21): Regeln, Prüfungen und der Ablauf am Abend, ohne React und ohne Netz.
// Worte, Reihenfolge und Grenzen wie im Kassen-Web (apps/owner-web/src/closing.ts). Geld nur in ganzen Cent.
// Den erwarteten Bestand nennt erst die Prüfung einer Zählung. Vorher kennt ihn hier niemand.
import { takeawayDesk } from '../../../../packages/shift/takeaway';
import type { CashCommand, ClosingCheck, ClosingCommand, ClosingResult, ClosingState } from '../../../../packages/shift/types';

export type CashEntry = ClosingState['entries'][number];
export type CashKind = CashEntry['kind'];
export type Closing = Extract<ClosingResult, { ok: true }>['closing'];
/** Zeile der Liste. Mit Beträgen nur für Schichtleitung und Inhaber:in. */
export type ClosingEntry = ClosingState['closings'][number];
export type ClosingFigures = Closing['figures'];
export type MethodKind = ClosingFigures['payments'][number]['methodKind'];
export type CashDirection = Extract<CashCommand, { direction: string }>['direction'];

export const directionNames: Record<CashDirection, string> = { einlage: 'Einlage', entnahme: 'Entnahme' };
export const cashNames: Record<CashKind, string> = {
  wechselgeld: 'Wechselgeld', 'von-bank': 'Von der Bank', privateinlage: 'Privateinlage', 'an-bank': 'Zur Bank', privatentnahme: 'Privatentnahme',
  trinkgeld: 'Trinkgeld ausgezahlt', einkauf: 'Einkauf bar', sonstiges: 'Sonstiges',
};
/** Nach Namen, „Sonstiges“ zuletzt. */
export const cashKinds: Record<CashDirection, readonly CashKind[]> = {
  einlage: ['privateinlage', 'von-bank', 'wechselgeld', 'sonstiges'],
  entnahme: ['einkauf', 'privatentnahme', 'trinkgeld', 'an-bank', 'sonstiges'],
};
export const payNames: Record<MethodKind, string> = { bar: 'Bar', karte: 'Karte', gutschein: 'Gutschein', sonstige: 'Sonstige' };

export const noteValues = [50000, 20000, 10000, 5000, 2000, 1000, 500] as const;
export const coinValues = [200, 100, 50, 20, 10, 5, 2, 1] as const;
export const coinName = (value: number) => value < 100 ? `${value} Cent` : `${(value - value % 100) / 100} €`;

/** Mehr nimmt der Kassendienst je Betrag nicht an: 99.999,99 €. */
const most = 9_999_999;
/** „1.234,50“, „1234,5“ oder „12 €“ in Cent. `null`: kein Betrag. */
export function centsOf(text: string): number | null {
  const clean = text.replace(/[\s€]/g, '');
  const match = /^(\d{1,5})(?:[.,](\d{0,2}))?$/.exec(/^\d{1,3}(?:\.\d{3})+(?:,\d{0,2})?$/.test(clean) ? clean.replaceAll('.', '') : clean);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}
/** Betrag als Eingabe, „312,40“. */
export const amountText = (cents: number) => `${(cents - cents % 100) / 100},${String(cents % 100).padStart(2, '0')}`;
export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'back';
/** Eine Taste der Zahlentasten. Was keinen Betrag mehr ergäbe, ändert nichts. */
export function typeAmount(text: string, key: AmountKey): string {
  if (key === 'back') return text.slice(0, -1);
  const [whole, rest] = text.split(',');
  if (key === ',') return rest === undefined ? (whole || '0') + ',' : text;
  if (rest !== undefined) return rest.length < 2 ? text + key : text;
  return whole === '0' ? key : whole.length < 5 ? whole + key : text;
}
/** Die Eingabe zum Ablesen, mit Punkt bei Tausendern. */
export const amountShown = (text: string) => text.replace(/^\d+/, whole => whole.replace(/\B(?=(\d{3})+$)/g, '.')) || '0,00';
/** Der Unterschied in Worten, damit das Vorzeichen nicht allein steht. */
export const differenceName = (cents: number) => cents ? cents > 0 ? 'zu viel' : 'zu wenig' : 'stimmt';

/** Grund und Text nimmt der Kassendienst mit 3 bis 100 Zeichen in einer Zeile. */
export const longestText = 100;
export const cleanText = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();
export const textFits = (text: string) => /^[^\p{Cc}]{3,100}$/u.test(cleanText(text));

export type CountDraft = {
  way: 'betrag' | 'stueck'; amount: string; coins: Readonly<Record<number, string>>;
  reason: string; remaining: string;
};
export const emptyCount: CountDraft = { way: 'betrag', amount: '', coins: {}, reason: '', remaining: '' };

/** Anzahl eines Scheins oder einer Münze. Leer ist null Stück, `null` ist keine Anzahl. */
const pieces = (text = '') => /^\d{0,5}$/.test(text.trim()) ? Number(text.trim()) : null;
/** Summe der gezählten Scheine und Münzen. `null`, solange eine Anzahl nicht lesbar ist. */
export function coinSum(coins: CountDraft['coins']): number | null {
  let sum = 0;
  for (const value of [...noteValues, ...coinValues]) {
    const count = pieces(coins[value]);
    if (count === null) return null;
    sum += value * count;
  }
  return sum;
}
/** Der gezählte Betrag, so wie er gerade dasteht. `null`: noch nichts oder nichts Lesbares eingegeben. */
export function countedCents({ way, amount, coins }: CountDraft): number | null {
  if (way === 'betrag') return centsOf(amount);
  return Object.values(coins).some(text => text.trim()) ? coinSum(coins) : null;
}
function countOf(businessDate: string, draft: CountDraft): ClosingCheck | string {
  const counted = countedCents(draft);
  if (counted === null) return draft.way === 'betrag' ? 'Bitte das gezählte Bargeld als Betrag eingeben, etwa 312,40.' : 'Bitte die Anzahl der Scheine und Münzen eingeben.';
  if (counted > most) return 'So viel Bargeld lässt sich nicht buchen. Bitte noch einmal zählen.';
  if (draft.way === 'betrag') return { businessDate, countedCents: counted };
  const coins = [...noteValues, ...coinValues].map(valueCents => ({ valueCents, count: pieces(draft.coins[valueCents])! })).filter(row => row.count);
  return { businessDate, countedCents: counted, ...(coins.length ? { coins } : null) };
}
/** Die Eingaben zu einem gesendeten Abschluss, etwa nach einem Neustart. */
const draftOf = ({ countedCents: counted, coins, reason = '', remainingCents }: ClosingCommand): CountDraft => ({
  way: coins ? 'stueck' : 'betrag', amount: amountText(counted), reason, remaining: amountText(remainingCents),
  coins: Object.fromEntries((coins ?? []).map(({ valueCents, count }) => [valueCents, String(count)])),
});

/** Eine geprüfte Zählung. Nur sie nennt den erwarteten Bestand. */
export type Checked = { count: ClosingCheck; check: string; figures: ClosingFigures };
type Open = { businessDate: string; draft: CountDraft; /** Was gerade nicht geht, leer ohne Meldung. */ problem: string };
export type ClosingFlow =
  | { step: 'zu' }
  | Open & { step: 'zaehlen'; checking: boolean }
  /** `changed`: Seit der ersten Prüfung kam ein Beleg oder eine Buchung dazu. */
  | Open & { step: 'vergleichen'; checked: Checked; changed: boolean }
  | Open & { step: 'wechselgeld'; checked: Checked }
  /** `unklar`: Die Antwort fehlt. Es geht nur mit demselben Vorgang weiter. */
  | Open & { step: 'bestaetigen'; checked: Checked; sending: 'nein' | 'laeuft' | 'unklar' }
  /** Abschluss ohne Antwort aus der Zeit vor einem Neustart oder einer Abmeldung. Bekannt ist nur noch, was gesendet wurde. */
  | { step: 'offen'; command: ClosingCommand; sending: 'laeuft' | 'unklar' }
  | { step: 'fertig'; closing: Closing };
export type ClosingEvent =
  | { kind: 'begin'; businessDate: string }
  | { kind: 'edit'; change: Partial<CountDraft> }
  | { kind: 'check' }
  /** `refusal`: Der Kassendienst hat den Abschluss abgelehnt, deshalb wurde neu geprüft. */
  | { kind: 'checked'; checked: Checked; refusal?: string }
  | { kind: 'failed'; message: string }
  /** Der Tag lässt sich gerade nicht abschließen, etwa weil wieder ein Tisch offen ist. */
  | { kind: 'recount'; message: string }
  | { kind: 'next' } | { kind: 'back' } | { kind: 'send' } | { kind: 'lost' }
  | { kind: 'closed'; closing: Closing } | { kind: 'leave' };

const editable: Partial<Record<ClosingFlow['step'], readonly (keyof CountDraft)[]>> = {
  zaehlen: ['way', 'amount', 'coins'], vergleichen: ['reason'], wechselgeld: ['remaining'],
};
/** Wechselgeld, das in der Kasse bleibt, oder was daran nicht stimmt. */
export function remainingOf(text: string, counted: number): number | string {
  const remaining = centsOf(text);
  return remaining === null ? 'Bitte eingeben, wie viel in der Kasse bleibt. Auch 0 ist möglich.'
    : remaining > counted ? `Mehr als die gezählten ${amountText(counted)} € kann nicht bleiben.` : remaining;
}
/** Wartet dieser Ablauf auf eine Antwort, ohne die nichts Neues beginnen darf? */
export const unanswered = (flow: ClosingFlow) => flow.step === 'offen' || (flow.step === 'bestaetigen' && flow.sending !== 'nein');

/** Der Ablauf als Zustandsmaschine. Was im Zustand nicht vorgesehen ist, ändert nichts. */
export function closingStep(flow: ClosingFlow, event: ClosingEvent): ClosingFlow {
  if (event.kind === 'begin') {
    if (unanswered(flow)) return flow;
    // Eine angefangene Zählung desselben Tags bleibt stehen, verglichen wird aber neu.
    const draft = 'draft' in flow && flow.businessDate === event.businessDate ? flow.draft : emptyCount;
    return { step: 'zaehlen', businessDate: event.businessDate, draft, problem: '', checking: false };
  }
  if (flow.step === 'zu') return flow;
  if (flow.step === 'fertig') return event.kind === 'leave' ? { step: 'zu' } : flow;
  if (flow.step === 'offen') {
    const { command } = flow, base = { businessDate: command.businessDate, draft: draftOf(command), problem: '' };
    if (event.kind === 'send') return flow.sending === 'laeuft' ? flow : { ...flow, sending: 'laeuft' };
    if (flow.sending !== 'laeuft') return flow;
    if (event.kind === 'lost') return { ...flow, sending: 'unklar' };
    if (event.kind === 'closed') return { step: 'fertig', closing: event.closing };
    if (event.kind === 'failed' || event.kind === 'recount') return { ...base, step: 'zaehlen', checking: false, problem: event.message };
    if (event.kind !== 'checked') return flow;
    // Was damals verglichen wurde, steht nicht mehr da. Deshalb geht es immer über den Vergleich weiter.
    const changed = event.checked.check !== command.check;
    return { ...base, step: 'vergleichen', checked: event.checked, changed, problem: changed ? '' : event.refusal ?? '' };
  }
  const { businessDate, draft } = flow, base = { businessDate, draft, problem: '' };
  if (event.kind === 'edit') {
    if (flow.step === 'zaehlen' && flow.checking) return flow;
    const change = Object.fromEntries(Object.entries(event.change).filter(([field]) => editable[flow.step]?.includes(field as keyof CountDraft)));
    return Object.keys(change).length ? { ...flow, draft: { ...draft, ...change }, problem: '' } : flow;
  }
  switch (flow.step) {
    case 'zaehlen':
      if (event.kind === 'check' && !flow.checking) {
        const count = countOf(businessDate, draft);
        return typeof count === 'string' ? { ...flow, problem: count } : { ...flow, problem: '', checking: true };
      }
      if (!flow.checking) return flow;
      if (event.kind === 'failed') return { ...flow, checking: false, problem: event.message };
      if (event.kind === 'checked') return { ...base, step: 'vergleichen', checked: event.checked, changed: false };
      return flow;
    case 'vergleichen':
      if (event.kind === 'back') return { ...base, step: 'zaehlen', checking: false };
      if (event.kind !== 'next') return flow;
      return flow.checked.figures.differenceCents && !textFits(draft.reason)
        ? { ...flow, problem: 'Bitte kurz angeben, woher der Unterschied kommt, mit 3 bis 100 Zeichen.' }
        : { ...base, step: 'wechselgeld', checked: flow.checked };
    case 'wechselgeld': {
      if (event.kind === 'back') return { ...base, step: 'vergleichen', checked: flow.checked, changed: false };
      if (event.kind !== 'next') return flow;
      const remaining = remainingOf(draft.remaining, flow.checked.count.countedCents);
      return typeof remaining === 'string' ? { ...flow, problem: remaining } : { ...base, step: 'bestaetigen', checked: flow.checked, sending: 'nein' };
    }
    case 'bestaetigen':
      if (event.kind === 'send') return flow.sending === 'laeuft' ? flow : { ...flow, sending: 'laeuft', problem: '' };
      if (event.kind === 'back') return flow.sending === 'nein' ? { ...base, step: 'wechselgeld', checked: flow.checked } : flow;
      if (flow.sending !== 'laeuft') return flow;
      if (event.kind === 'lost') return { ...flow, sending: 'unklar' };
      if (event.kind === 'closed') return { step: 'fertig', closing: event.closing };
      if (event.kind === 'failed') return { ...flow, sending: 'nein', problem: event.message };
      if (event.kind === 'recount') return { ...base, step: 'zaehlen', checking: false, problem: event.message };
      if (event.kind !== 'checked') return flow;
      // Nichts Neues im Belegbuch: Die Ablehnung hatte einen anderen Grund und steht dann da.
      return event.checked.check === flow.checked.check ? { ...flow, sending: 'nein', problem: event.refusal ?? '' }
        : { ...base, step: 'vergleichen', checked: event.checked, changed: true };
  }
}

/** Die Zählung, die gerade geprüft werden darf. */
export function countFor(flow: ClosingFlow): ClosingCheck | undefined {
  if (flow.step === 'bestaetigen') return flow.checked.count;
  if (flow.step === 'offen') {
    const { businessDate, countedCents: counted, coins } = flow.command;
    return { businessDate, countedCents: counted, ...(coins ? { coins } : null) };
  }
  const count = flow.step === 'zaehlen' ? countOf(flow.businessDate, flow.draft) : '';
  return typeof count === 'string' ? undefined : count;
}
/** Der Befehl aus genau der Prüfung, die auf dem Bildschirm steht. */
export function closingCommand({ checked: { count, check, figures }, draft }: Extract<ClosingFlow, { step: 'bestaetigen' }>, key: string): ClosingCommand {
  const remainingCents = remainingOf(draft.remaining, count.countedCents);
  if (typeof remainingCents === 'string') throw new Error(remainingCents);
  return { ...count, key, check, remainingCents, ...(figures.differenceCents ? { reason: cleanText(draft.reason) } : null) };
}

/** Rechnung vom Anfangsbestand zum erwarteten Bestand. Was an dem Tag nicht vorkam, fehlt. */
export function cashSteps({ openingCents, cashCents, cashTipCents, depositCents, withdrawalCents }: ClosingFigures): { name: string; cents: number }[] {
  return [
    { name: 'Anfangsbestand', cents: openingCents }, { name: 'Bar bezahlt', cents: cashCents }, { name: 'Trinkgeld bar', cents: cashTipCents },
    { name: 'Einlagen', cents: depositCents }, { name: 'Entnahmen', cents: 0 - withdrawalCents },
  ].filter((row, index) => index < 2 || row.cents);
}

const tableStates: Record<ClosingState['openTables'][number]['status'], string> = {
  free: 'frei', seated: 'besetzt', open: 'noch nicht bezahlt', cleaning: 'noch nicht abgeräumt',
};
/** Was den ersten offenen Tag noch hindert, und wohin ein Tipp führt. */
export type Hindrance = { key: string; name: string; detail: string; table?: number; takeaway?: true; card?: true };
/** `unconfirmed`: Auf diesem Gerät wartet noch eine Zahlung auf ihre Antwort. Sie könnte gleich noch in den Tag fallen. */
export const hindrances = ({ openTables, openCard }: Pick<ClosingState, 'openTables' | 'openCard'>, unconfirmed = false): Hindrance[] => [
  ...openTables.map(({ id, name, status }) => ({ key: 'tisch-' + id, name, table: id,
    ...(id >= takeawayDesk ? { detail: 'noch offen', takeaway: true as const } : { detail: tableStates[status] }) })),
  ...(openCard ? [{ key: 'karte', name: 'Kartenzahlung', detail: 'noch nicht geklärt', card: true } as const] : []),
  ...(unconfirmed ? [{ key: 'zahlung', name: 'Zahlung auf diesem Gerät', detail: 'noch nicht bestätigt' }] : []),
];

/** Kassenbuchung in Arbeit. Beim Ausgleichen steht nur der Grund frei. */
export type Booking =
  | { kind: CashDirection; amount: string; type: CashKind | ''; text: string }
  | { kind: 'ausgleich'; entry: CashEntry; text: string };
export const newBooking = (kind: CashDirection): Booking => ({ kind, amount: '', type: '', text: '' });
/** Was an der Buchung noch fehlt. */
export function bookingProblem(booking: Booking): string | undefined {
  if (booking.kind !== 'ausgleich') {
    const cents = centsOf(booking.amount);
    if (!cents) return booking.amount.trim() && cents === null ? 'Betrag prüfen, etwa 12,50' : 'Betrag fehlt';
    if (cents > most) return 'Höchstens 99.999,99 €';
    if (!booking.type) return 'Art auswählen';
  }
  const missing = booking.kind === 'ausgleich' ? 'Grund fehlt' : 'Wofür fehlt';
  return textFits(booking.text) ? undefined : cleanText(booking.text) ? '3 bis 100 Zeichen eingeben' : missing;
}
export function cashCommand(booking: Booking, key: string): CashCommand {
  const text = cleanText(booking.text);
  return booking.kind === 'ausgleich' ? { key, reversesId: booking.entry.id, reason: text }
    : { key, direction: booking.kind, kind: booking.type as CashKind, amountCents: centsOf(booking.amount)!, text };
}
export const reversible = ({ reversesId, reversedById }: CashEntry) => !reversesId && !reversedById;

/** Einlagen und Entnahmen. Eine Gegenbuchung mindert die Seite ihrer ursprünglichen Buchung, wie am Kassendienst. */
export function cashTotals(entries: readonly CashEntry[]) {
  let depositCents = 0, withdrawalCents = 0;
  for (const { amountCents, reversesId } of entries) {
    if (amountCents > 0 === !reversesId) depositCents += amountCents;
    else withdrawalCents -= amountCents;
  }
  return { depositCents, withdrawalCents };
}
/** „Gegenbuchung zu Nr. 3“, „ausgeglichen mit Nr. 5“ oder leer. Ohne bekannte Nummer nur das Wort. */
export function entryLink({ reversesId, reversedById }: CashEntry, known: readonly CashEntry[]): string {
  const id = reversesId ?? reversedById, number = id && known.find(entry => entry.id === id)?.number;
  return !id ? '' : (reversesId ? 'Gegenbuchung' : 'ausgeglichen') + (number ? `${reversesId ? ' zu' : ' mit'} Nr. ${number}` : '');
}
export const isClosing = (row: ClosingEntry): row is Closing => 'figures' in row;
/** Summen des Monats. Ohne gezählte Abschlüsse gibt es keinen Unterschied. */
export function closingTotals(rows: readonly ClosingEntry[]) {
  const full = rows.filter(isClosing), differences = full.flatMap(row => row.figures.differenceCents ?? []);
  return { grossCents: full.reduce((sum, row) => sum + row.figures.grossCents, 0), differenceCents: differences.length ? differences.reduce((sum, value) => sum + value, 0) : null };
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
export const dayContent = ({ receipts, entries }: ClosingState['days'][number]) => [receipts > 0 && plural(receipts, 'Beleg', 'Belege'),
  entries > 0 && plural(entries, 'Kassenbuchung', 'Kassenbuchungen')].filter(Boolean).join(' · ') || 'Noch keine Belege';

export const monthOf = (date: string) => date.slice(0, 7);
/** Früher gab es keine Kasse, die Abschlüsse schreibt. */
export const firstMonth = '2025-01';
/** Der Monat davor oder danach, als „2026-12“. */
export function shiftMonth(month: string, by: -1 | 1): string {
  const [year, number] = month.split('-').map(Number), next = number + by;
  return next < 1 ? `${year - 1}-12` : next > 12 ? `${year + 1}-01` : `${year}-${String(next).padStart(2, '0')}`;
}
// Geschäftsdaten sind Kalendertage ohne Uhrzeit, deshalb UTC.
const dates = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...options });
  return (date: string) => format.format(new Date(date + 'T00:00:00Z'));
};
/** „Dienstag, 29. Dezember 2026“ */
export const longDay = dates({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** „Di., 29.12.“ */
export const shortDay = dates({ weekday: 'short', day: '2-digit', month: '2-digit' });
const plainDay = dates({ day: '2-digit', month: '2-digit' });
const monthDate = dates({ month: 'long', year: 'numeric' });
export const monthName = (month: string) => monthDate(month + '-01');
const berlin = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** „29.12.2026, 21:14“. Ein Abschluss kann nach Mitternacht liegen, deshalb steht das Datum immer dabei. */
export const momentText = (at: string) => berlin.format(new Date(at));
/** Testtage vor Beginn der Kassenführung, die der erste Abschluss ungezählt mitnimmt. */
export const earlierText = ({ days, from, to }: NonNullable<ClosingState['earlier']>) =>
  `Dazu ${plural(days, 'früherer Testtag', 'frühere Testtage')} (${days === 1 ? plainDay(from) : `${plainDay(from)} bis ${plainDay(to)}`}), nicht gezählt.`;
