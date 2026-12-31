import { allPartiesFinished } from '../../../../packages/shift/parties';
import type { Board, SharedTable, Ticket } from '../../../../packages/shift/types';

const minute = 60_000;

const earliest = (tickets: Ticket[]) => tickets.reduce((first, ticket) => {
  const sentAt = Date.parse(ticket.at);
  return Number.isFinite(sentAt) ? Math.min(first, sentAt) : first;
}, Infinity);

function waitingSince(table: SharedTable): number {
  // Zum Mitnehmen wird oft vorher bezahlt. Gewartet wird, bis Küche und Bar fertig sind.
  if (table.takeaway) return earliest(table.tickets.filter(ticket => ticket.status === 'queued'));
  if ((table.status !== 'open' && table.status !== 'seated') || table.testReceipt || allPartiesFinished(table)) return NaN;
  if (table.tickets.length === 0) return table.guests > 0 && table.since ? Date.parse(table.since) : NaN;

  return earliest(table.tickets.filter(ticket => ticket.status !== 'served'));
}

/** Bestätigte Serverzeit, damit alle Geräte dieselbe Wartezeit zeigen. */
export const boardTime = (board: Board, lastSync: string | null | undefined) => Date.parse(board.confirmedAt ?? lastSync ?? '');

/** Ganze Minuten seit dem Senden eines Bons. */
export function ticketMinutes(ticket: Pick<Ticket, 'at'>, now: number): number | undefined {
  const elapsed = now - Date.parse(ticket.at);
  return Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed / minute)) : undefined;
}

/** Ganze Minuten, die ein Tisch auf seine Bestellung oder seinen ältesten offenen Bon wartet. */
export function waitingMinutes(table: SharedTable, now: number): number | undefined {
  const elapsed = now - waitingSince(table);
  return Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed / minute)) : undefined;
}

export function waitingTables(board: Board, lastSync: string | null): { table: SharedTable; minutes: number }[] {
  const now = boardTime(board, lastSync);
  if (!Number.isFinite(now)) return [];

  return board.tables.map(table => ({ table, elapsed: now - waitingSince(table) }))
    .filter(({ elapsed }) => elapsed >= 10 * minute)
    .sort((a, b) => b.elapsed - a.elapsed)
    .map(({ table, elapsed }) => ({ table, minutes: Math.floor(elapsed / minute) }));
}
