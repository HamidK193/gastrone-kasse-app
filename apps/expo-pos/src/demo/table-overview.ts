import { canServe, drafts, hasGrant, isHeld } from './model';
import type { Session, Table } from './model';
import { canConfirmServeTask, canDiscardOperationalTask, tableVacated, Task } from './tasks-model';
import { hasPendingHandover } from './table-search-model';

export const tableSortOptions = ['Nummer', 'Zu tun', 'Frei zuerst'] as const;
export type TableSort = typeof tableSortOptions[number];

type TableWork = { priority: number; label?: string; actionable?: boolean };
const taskLabels = {
  departure: 'Gästeabgang prüfen',
  clear: 'Abservieren',
  clean: 'Tisch reinigen',
  collect: 'Zahlung ansehen',
  custom: 'Aufgabe offen',
  closing: 'Aufgabe offen',
};

export function tableWork(session: Session, table: Table, visible: readonly Task[]): TableWork {
  if (table.receptionPrimary) return { priority: 5 };
  if (table.status === 'free') return { priority: hasPendingHandover(table, !!session.receptionOnly) ? 7 : 6 };
  if (!canServe(session)) return { priority: 5 };
  const relevant = visible.filter(task => task.tableId === table.id && (!task.visitId || task.visitId === table.visitId));
  if (relevant.some(task => canConfirmServeTask(session, task))) {
    return { priority: 0, label: 'Servieren', actionable: true };
  }
  const ready = table.status === 'ready' && !tableVacated(table);
  const task = relevant.find(task => task.type !== 'serve'
    && (task.type !== 'collect' || (!session.serviceOnly && hasGrant(session, 'service.pay')))
    && !canDiscardOperationalTask(session, task));
  if (task && task.type !== 'serve') return { priority: ready ? 0 : 1, label: taskLabels[task.type], actionable: true };
  if (ready) return { priority: 0 };
  if (!tableVacated(table)) {
    const openDrafts = drafts(table);
    const ownDraft = openDrafts.some(unit => unit.authorId === session.operator?.staffProfileId);
    if (ownDraft || (openDrafts.length && hasGrant(session, 'service.draft.takeover'))) {
      return { priority: 2, label: ownDraft ? 'Entwurf prüfen' : 'Übernahme prüfen', actionable: true };
    }
    if (!table.units.length && table.parties.length) return { priority: 3, label: 'Bestellung aufnehmen', actionable: true };
    if (table.units.some(isHeld)) return { priority: 4 };
  }
  return { priority: 5 };
}

function byNumber(a: Table, b: Table) {
  const area = (table: Table) => table.counter ? 2 : table.area === 'Terrasse' ? 1 : 0;
  const number = (table: Table) => table.label?.replace(/^(Tisch|Terrasse) /, '') ?? String(table.id);
  return area(a) - area(b) || number(a).localeCompare(number(b), 'de-DE', { numeric: true }) || a.id - b.id;
}

export function sortOverviewTables(tables: readonly Table[], sort: TableSort, work: ReadonlyMap<number, TableWork>, receptionOnly: boolean) {
  const availability = (table: Table) => hasPendingHandover(table, receptionOnly) ? 2 : table.status === 'free' && !table.receptionPrimary ? 0 : 1;
  const compare = tables.some(table => table.label) ? byNumber : (a: Table, b: Table) => a.id - b.id;
  return [...tables].sort((a, b) => {
    if (sort === 'Zu tun') return (work.get(a.id)?.priority ?? 5) - (work.get(b.id)?.priority ?? 5) || compare(a, b);
    if (sort === 'Frei zuerst') return availability(a) - availability(b) || compare(a, b);
    return compare(a, b);
  });
}

// The provider's clock is stable across routes. Keep only the current session on that provider.
const preferences = new WeakMap<() => string, { sessionKey: string; sort: TableSort }>();
export function readTableSort(clock: (() => string) | undefined, sessionKey: string): TableSort {
  const preference = clock && preferences.get(clock);
  return preference?.sessionKey === sessionKey ? preference.sort : 'Nummer';
}
export function rememberTableSort(clock: (() => string) | undefined, sessionKey: string, sort: TableSort) {
  if (clock) preferences.set(clock, { sessionKey, sort });
}
