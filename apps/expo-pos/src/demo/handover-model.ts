import {
  activePeriod, canManageDevices, canOpenServicePeriod, canServe, currentWork, drafts, hasGrant,
  identityFixture, placeName, nextHeldCourse, operatorValid, routeGate, SOLD_OUT_GRANT, soldOutEntry,
} from './model';
import type { Session, Table, Unit } from './model';
import { ingredientImpact, isIngredientBlocked, isMilkIngredient, milkIngredients } from './ingredients';
import { operationalDelegation } from './leadership-policy';
import { canDiscardOperationalTask, openTasks, tableVacated, taskTypeLabels } from './tasks-model';
import type { Station } from './devices/model';

const stationNames: Record<Station, string> = { kitchen: 'Küche', bar: 'Bar', receipt: 'Rechnung' };

function latestPrints(state: Session, from: string, at: string) {
  if (routeGate(state, 'devices')) return [];
  const devices = state.devices;
  const full = hasGrant(state, 'register.open');
  const stations: Station[] = full ? ['kitchen', 'bar', 'receipt'] : ['kitchen', 'bar'];
  const inPeriod = (entry: { at: string }) => Date.parse(entry.at) >= Date.parse(from) && Date.parse(entry.at) <= Date.parse(at);
  return stations.map(station => {
    const route = devices?.routes[station];
    const printerIds = [route?.primary, route?.fallback].filter((id): id is string => !!id);
    const checkIds = full ? printerIds : printerIds.filter(id => !Object.values(devices?.routes.receipt ?? {}).includes(id));
    const checks = checkIds.flatMap(id => id && devices?.checks[id] ? [{ ...devices.checks[id], kind: 'Verbindungsprüfung' }] : []);
    const attempts = devices?.jobs.flatMap(job => {
      if (!full && job.kind === 'template') return [];
      const target = job.target;
      const matches = 'station' in target ? target.station === station : checkIds.includes(target.printerId);
      return matches ? [...job.attempts].reverse().map(attempt => ({ ...attempt, kind: 'Druckversuch' })) : [];
    }) ?? [];
    const result = [...attempts, ...checks].filter(inPeriod).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    return { station, label: stationNames[station], result };
  });
}

const tableName = (table: Table) => table.counter ? `Theke ${table.counter.number}` : placeName(table);

export function serviceHandover(session: Session, at: string) {
  if (!operatorValid(session)) return null;
  const assignment = operationalDelegation(session);
  const remaining = assignment?.endsAt ? Date.parse(assignment.endsAt) - Date.parse(at) : undefined;
  // The profile can tick before the context reconciles the exact expiry boundary.
  const state = remaining !== undefined && remaining <= 0 ? { ...session, leadership: undefined } : session;
  const work = currentWork(state);
  if (!work || work.status === 'ended' || !hasGrant(state, 'service.order')) return null;
  const me = state.operator!.staffProfileId;
  const period = activePeriod(state);
  const ownUnit = (unit: Unit) => (unit.authorId ?? unit.author?.id) === me;
  const canAct = canServe(state);
  const lead = canOpenServicePeriod(state);
  const ownParties = (table: Table) => table.parties.filter(party => party.responsible?.id === me);
  const ownTable = (table: Table) => table.responsible?.id === me || ownParties(table).length > 0;
  const open = state.tables.filter(table => table.status !== 'free' && !table.receptionPrimary);
  const visible = open.filter(table => lead || ownTable(table) || table.units.some(ownUnit));
  const tableRows = visible.map(table => ({
    id: table.id, title: tableName(table), area: table.area,
    guests: table.counter || tableVacated(table) ? 0
      : lead || table.responsible?.id === me ? table.guests : ownParties(table).reduce((sum, party) => sum + party.guests, 0),
    followUp: tableVacated(table),
  })).sort((a, b) => a.id - b.id);

  const tasks = openTasks(state).filter(task => {
    if (task.type === 'collect' || canDiscardOperationalTask(state, task)) return false;
    if (task.responsibleId) return task.responsibleId === me;
    if ('id' in task.createdBy && task.createdBy.id === me) return true;
    const table = open.find(table => table.id === task.tableId);
    return !!table && ownTable(table);
  }).map(task => ({
    id: task.id, title: task.title,
    label: task.type === 'custom' ? undefined : taskTypeLabels[task.type],
    priority: task.type === 'serve' ? 0 : 1,
  })).sort((a, b) => a.priority - b.priority);

  const orders = visible.flatMap(table => {
    if (tableVacated(table)) return [];
    const draftCount = drafts(table).filter(ownUnit).length;
    const next = nextHeldCourse(table);
    const course = next && (ownTable(table) || next.units.some(ownUnit)) ? next.course : undefined;
    const needsOrder = ownTable(table) && !table.units.length;
    return draftCount || course || needsOrder ? [{ id: table.id, title: tableName(table), draftCount, course, needsOrder }] : [];
  }).sort((a, b) => Number(!!b.draftCount) - Number(!!a.draftCount) || a.id - b.id);

  const soldOut = state.catalog.flatMap(product => {
    const entry = soldOutEntry(state, product.id, at);
    return entry ? [{ id: product.id, name: product.name, at: entry.at }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, 'de-DE'));
  const blockedMilk = Object.entries(milkIngredients).flatMap(([id, name]) => {
    if (!isMilkIngredient(id) || !isIngredientBlocked(state, { groupId: 'milk', optionId: id }, at)) return [];
    const count = ingredientImpact(state.catalog, id).length;
    return count ? [{ id, name, count }] : [];
  });
  const catalogTable = canAct && hasGrant(state, SOLD_OUT_GRANT)
    ? visible.find(table => !table.counter && !tableVacated(table) && table.parties.length)
    : undefined;

  const catalogParty = catalogTable && (ownParties(catalogTable)[0] ?? catalogTable.parties[0]);
  const catalogTarget = catalogTable && catalogParty ? { table: catalogTable.id, party: catalogParty.id } : undefined;
  const endsAt = assignment?.endsAt;
  const delegation = endsAt && remaining !== undefined && remaining > 0
    ? { endsAt, endingSoon: remaining <= 3_600_000 } : undefined;
  const device = identityFixture.devices.find(item => item.id === state.deviceAccess?.deviceId && item.venueId === state.deviceAccess?.venueId);
  const from = period?.startedAt ?? work.events.find(event => event.type === 'start')?.at ?? state.deviceAccess!.issuedAt;
  const print = latestPrints(state, from, at);

  return {
    periodStartedAt: period?.startedAt, deviceName: device?.label, delegation, canAct, tableRows, tasks, orders, soldOut, blockedMilk,
    catalogTarget, managePrint: canManageDevices(state) && !routeGate(state, 'devices'), print,
  };
}
