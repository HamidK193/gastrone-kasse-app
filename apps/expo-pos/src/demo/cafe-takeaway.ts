// Bestellung zum Mitnehmen (AUSBAU-22-12, Abschnitt 24): was Tischplan, Streifen und Aufgaben über eine offene Mitnahme zeigen. Ohne React.
import type { Board, SharedTable, TestReceipt } from '../../../../packages/shift/live';
import { allPartiesFinished } from '../../../../packages/shift/parties';
import { openTakeaways } from '../../../../packages/shift/takeaway';
import type { Tone } from './design/index';
import { chargeName } from './cafe-card';
import { calledName } from './place';
import { matchesSearch, openFor } from './shared-order';

export type TakeawayState = {
  label: 'In Arbeit' | 'Kassieren' | 'Bezahlt · in Arbeit' | 'Abholbereit' | 'Ohne Artikel' | ReturnType<typeof chargeName>; tone: Tone;
  paid: boolean;
  /** Küche und Bar sind fertig. Es fehlt nur noch, was der Knopf sagt: „Kassieren“ oder „Abgeholt“. */
  done: boolean;
  /** Noch zu zahlen. `null`: Ein Preis fehlt. */
  amount?: number | null;
};

export const inWork = (table: SharedTable) => table.tickets.some(ticket => ticket.status === 'queued');

/** `confirmed`: der Beleg, bis ihn der Stand selbst nennt. */
export function takeawayState(table: SharedTable, board: Board, confirmed?: TestReceipt): TakeawayState {
  const busy = inWork(table);
  if (confirmed || allPartiesFinished(table)) {
    return { paid: true, done: !busy, ...(busy ? { label: 'Bezahlt · in Arbeit', tone: 'accent' } : { label: 'Abholbereit', tone: 'positive' }) };
  }
  if (table.card) return { paid: false, done: !busy, label: chargeName(table.card), tone: 'accent', amount: table.card.amountCents };
  // Alles storniert. Zu kassieren gibt es nichts, geschlossen wird sie in der Bestellung.
  if (!table.tickets.length) return { paid: false, done: false, label: 'Ohne Artikel', tone: 'neutral' };
  return { paid: false, done: !busy, ...(busy ? { label: 'In Arbeit', tone: 'accent' } : { label: 'Kassieren', tone: 'attention' }),
    amount: openFor(table.tickets.flatMap(ticket => ticket.lines), board.products) };
}

/** Offene Mitnahmen nach Nummer. Die Suche findet Nummer und Name. */
export const foundTakeaways = (tables: SharedTable[], query = '') => {
  const term = query.trim();
  return openTakeaways(tables).filter(table => !term || String(table.takeaway?.number) === term || matchesSearch(calledName(table), term));
};

/** Fertige Mitnahmen, jede einmal, egal wie viele Bons sie hat. Die am längsten wartende zuerst. */
export const readyTakeaways = (board: Board) => openTakeaways(board.tables)
  .map(table => ({ table, state: takeawayState(table, board) }))
  .filter(({ state }) => state.done)
  .map(row => ({ ...row, since: row.table.tickets.reduce((last, { at, readyBy }) => (readyBy?.at ?? at) > last ? readyBy?.at ?? at : last, '') }))
  .sort((a, b) => a.since.localeCompare(b.since));
