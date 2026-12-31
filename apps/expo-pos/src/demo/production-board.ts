import type { ProductionBon, Session, Table } from './model';

export function pendingReadyUnits(session: Session, table: Table, orderId: string, bon?: ProductionBon) {
  const reported = new Set(session.tasks.filter(task => task.type === 'serve').flatMap(task => task.unitIds ?? []));
  return table.units.filter(unit =>
    unit.orderId === orderId && unit.status === 'sent' && unit.courseState !== 'held' &&
    !reported.has(unit.id) && (!bon || bon.units.some(item => item.id === unit.id)));
}

export function productionBoard(session: Session, station: ProductionBon['station']) {
  return session.productionBons
    .filter(bon => bon.station === station && bon.kind !== 'announce')
    .flatMap(bon => session.tables.flatMap(table => {
      if (!table.visitId || ['free', 'clean'].includes(table.status) || table.departure || table.vacatedByMove) return [];
      const units = pendingReadyUnits(session, table, bon.orderId, bon);
      return units.length ? [{ bon, table, units }] : [];
    }))
    .sort((a, b) => a.bon.at.localeCompare(b.bon.at) || a.table.id - b.table.id || a.bon.id.localeCompare(b.bon.id));
}
