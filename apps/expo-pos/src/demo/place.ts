// Where an order belongs: a table of the room plan or a counter order ("Theke") without a table.
// Counter orders reuse the table model (visit, party, units, bons) so ordering, sending and
// courses work unchanged; they never take part in table moves, departures or cleaning.
import type { Takeaway } from '../../../../packages/shift/types';
import type { Session, Table } from './model';

/** Ids of counter orders start here, so they never collide with table numbers. Takeaways of the shared shift do the same. */
export const COUNTER_ID_BASE = 1000;

export const isCounter = (table: Pick<Table, 'counter'> | undefined) => !!table?.counter;

/** "Tisch 7", "Mitnehmen 3", "Theke 3" or the name given at the counter ("Herr Maier"). A takeaway that already ended has no number left. */
export function placeName(table: Pick<Table, 'id' | 'label' | 'counter'>) {
  if (!table.counter) return table.label ?? (table.id >= COUNTER_ID_BASE ? 'Mitnehmen' : `Tisch ${table.id}`);
  return table.counter.name || `Theke ${table.counter.number}`;
}

/** „Mitnehmen 3 · Anna“, nur auf dem Bildschirm. Belege und Verlauf nennen den Namen der abholenden Person nie. */
export const calledName = (table: Pick<Table, 'id' | 'label' | 'counter'> & { takeaway?: Takeaway }) =>
  [placeName(table), table.takeaway?.name].filter(Boolean).join(' · ');

/** Counter orders that are still open (closed ones stay in RAM for the audit, status free). */
export const openCounters = (session: Session) =>
  session.tables.filter(t => t.counter && t.status !== 'free');

/** Tables of the room plan only (targets for opening, moving and manual tasks). */
export const roomTables = (session: Session) => session.tables.filter(t => !t.counter);

/** Number the next counter order gets ("Theke 3"). */
export const nextCounterNumber = (session: Session) =>
  session.tables.filter(t => t.counter).length + 1;
