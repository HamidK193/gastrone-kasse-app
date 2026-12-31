import type { Cashier, ProductionBon, Session, Table } from './model';
import { actorFor, addAudit, appProfiles, canServe, hasGrant, operatorValid, requireAccess, roleGrants } from './access';
import { placeName } from './place';
import { leadershipRights } from './leadership-policy';
import { pendingReadyUnits } from './production-board';

export type Confirmation = { at: string; by: Cashier };
export type Task = { id: string; version: number; type: 'serve' | 'departure' | 'clear' | 'clean' | 'collect' | 'closing' | 'custom'; tableId?: number; visitId?: string; cycle?: number; orderId?: string; station?: ProductionBon['station']; unitIds?: string[]; partyIds?: string[]; origin?: { tableId: number; visitId: string; triggerKey: string }; synthetic?: boolean; title: string; trigger: string; triggerKey: string; status: 'open' | 'done'; createdAt: string; createdBy: Cashier | { kind: 'system' }; responsibleId?: string; completedAt?: string; completedBy?: Cashier; completionDisposition?: 'performed' | 'obsolete'; completionReason?: string };
export type WorkflowCommand = { type: 'markReady' | 'requestClear' | 'guestsDeparted' | 'clearService' | 'cleanTable' | 'requestBill'; tableId: number; expectedVisitId: string; expectedVersion: number; key: string; orderId?: string; bonId?: string; taskId?: string };
export const workflowTypes = new Set(['markReady', 'requestClear', 'guestsDeparted', 'clearService', 'cleanTable', 'requestBill']);
export const taskBelongsToTableVisit = (task: Task, table: Table | undefined) => !!table && !!task.visitId && task.visitId === table.visitId && table.status !== 'free';
export const financiallyComplete = (table: Table) => !table.units.some(u => u.status !== 'paid') && (table.parties.length ? table.parties.every(p => table.units.some(u => u.partyId === p.id)) : !!table.vacatedByMove);
export const canConfirmDepartureTask = (table: Table) => !table.counter && !!table.parties.length && financiallyComplete(table) && !tableVacated(table);
export const tableVacated = (table: Table) => !!(table.departure || table.vacatedByMove);
export function tableStatusLabel(table: Table) {
  if (table.status === 'free') return 'Frei';
  if (table.status === 'clean') return 'Tisch reinigen';
  if (table.vacatedByMove) return 'Umgesetzt · Folgearbeit';
  if (table.departure) return 'Gäste gegangen · Folgearbeit';
  return ({ occupied: 'Belegt', ordered: 'Bestellt', ready: 'Servierbereit', checkout: 'Zahlen' } as const)[table.status];
}
export const canCleanTable = (table: Table) => !!table.visitId && table.status !== 'free' &&
  (financiallyComplete(table) || !!table.receptionReference && table.units.length === 0) &&
  tableVacated(table) && table.clearedCycle === table.clearCycle;
export function canDiscardOperationalTask(s: Session, task: Task) {
  const table = s.tables.find(t => t.id === task.tableId);
  if (task.status !== 'open' || !['serve', 'departure', 'clear', 'clean', 'collect'].includes(task.type)) return false;
  if (!taskBelongsToTableVisit(task, table)) return true;
  return task.type === 'serve' ? tableVacated(table!) || !(task.unitIds ?? []).some(id => table!.units.some(u => u.id === id))
    : task.type === 'departure' ? !canConfirmDepartureTask(table!) || task.cycle !== table!.clearCycle
      : task.type === 'clear' ? task.cycle !== table!.clearCycle
      : task.type === 'clean' ? !canCleanTable(table!) || task.cycle !== table!.clearCycle : financiallyComplete(table!);
}
export function canConfirmServeTask(s: Session, task: Task) {
  const table = s.tables.find(t => t.id === task.tableId);
  return task.type === 'serve' && task.status === 'open' && taskBelongsToTableVisit(task, table) && !tableVacated(table!) && !!task.unitIds?.length && task.unitIds.every(id => table!.units.some(u => u.id === id && u.status !== 'draft'));
}
export function addTask(s: Session, task: Task) {
  if (!s.tasks.some(t => t.triggerKey === task.triggerKey)) s.tasks.push(task);
}
function automaticTask(s: Session, table: Table, type: Task['type'], triggerKey: string, at: string, extra: Partial<Task> = {}) {
  if (s.tasks.some(t => t.triggerKey === triggerKey)) return;
  const names = { serve: 'servieren', departure: '· Gäste gegangen prüfen', clear: 'abservieren', clean: 'reinigen', collect: 'abkassieren', closing: 'Schichtaufgabe', custom: 'Aufgabe' };
  addTask(s, { id: triggerKey, version: 1, type, tableId: table.id, visitId: table.visitId, cycle: table.clearCycle, partyIds: table.parties.map(p => p.id), title: `${placeName(table)} ${names[type]}`, trigger: `auto:${type}`, triggerKey, status: 'open', createdAt: at, createdBy: { kind: 'system' }, responsibleId: table.responsible?.id, ...extra });
  addAudit(s, 'task.created', at, triggerKey, { actor: { kind: 'system' }, tableId: table.id });
}
export function seedTasks(s: Session, at: string) {
  for (const table of s.tables) {
    if (table.status === 'ready') automaticTask(s, table, 'serve', `ready:seed:${table.visitId}`, at, { unitIds: table.units.map(u => u.id), synthetic: true });
    if (table.status === 'checkout') automaticTask(s, table, 'collect', `bill:seed:${table.visitId}`, at, { unitIds: table.units.map(u => u.id), synthetic: true });
  }
}
export function reconcileTasks(s: Session, at: string) {
  if (!s.deviceAccess) return;
  for (const table of s.tables) {
    if (!table.visitId || table.status === 'free') continue;
    if (!s.serviceOnly && canConfirmDepartureTask(table)) {
      automaticTask(s, table, 'departure', `departure:${table.visitId}:${table.clearCycle}`, at);
    }
    if (tableVacated(table) && table.clearedCycle !== table.clearCycle) automaticTask(s, table, 'clear', `clear:${table.visitId}:${table.clearCycle}`, at);
    if (canCleanTable(table)) { automaticTask(s, table, 'clean', `clean:${table.visitId}:${table.clearCycle}`, at); table.status = 'clean'; }
    else if (table.status === 'clean') table.status = 'occupied';
  }
}
export function taskVisible(s: Session, task: Task) {
  const id = s.operator?.staffProfileId;
  if (!operatorValid(s)) return false;
  if (hasGrant(s, 'receipts.view.register') || !task.responsibleId || task.responsibleId === id ||
      ('id' in task.createdBy && task.createdBy.id === id)) return true;
  if (task.type !== 'clean' || task.status !== 'open' || !canServe(s) || !hasGrant(s, leadershipRights.clean)) return false;
  const table = s.tables.find(t => t.id === task.tableId);
  return !!table && taskBelongsToTableVisit(task, table) && task.cycle === table.clearCycle && canCleanTable(table);
}
export function visibleTasks(s: Session) {
  requireAccess(operatorValid(s), 'Bitte Profil entsperren.'); return s.tasks.filter(t => taskVisible(s, t));
}
export function openTasks(s: Session) {
  return visibleTasks(s).filter(t => t.status === 'open').sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.tableId ?? 0) - (b.tableId ?? 0) || a.id.localeCompare(b.id));
}
export const taskTypeLabels = { serve: 'Servieren', departure: 'Gästeabgang prüfen', clear: 'Abservieren', clean: 'Tisch reinigen', collect: 'Abkassieren', custom: 'Manuell', closing: 'Schichtaufgaben' } as const;
export const taskTypeOrder = ['serve', 'departure', 'clear', 'clean', 'collect', 'custom', 'closing'] as const;
export function taskScope(table: Table, key: string) {
  return { tableId: table.id, expectedVisitId: table.visitId ?? '', expectedVersion: table.version, key };
}
export function completeTaskCommand(task: Task, key: string, disposition?: 'obsolete', reason?: string) {
  return { type: 'task' as const, taskId: task.id, expectedTaskVersion: task.version, expectedVisitId: task.visitId, key, ...(disposition ? { disposition, reason } : {}) };
}
export function finishTask(s: Session, task: Task, at: string) {
  task.status = 'done'; task.version++; task.completedAt = at; task.completedBy = actorFor(s)!; task.completionDisposition ??= 'performed';
  if (!s.tasksDone.includes(task.id)) s.tasksDone.push(task.id);
}
export function finishTasks(s: Session, tableId: number, types: Task['type'][], at: string) {
  const table = s.tables.find(t => t.id === tableId)!;
  for (const task of s.tasks.filter(t => t.tableId === tableId && t.status === 'open' && types.includes(t.type) && taskBelongsToTableVisit(t, table))) finishTask(s, task, at);
}
export function performOperationalTask(s: Session, task: Task, at: string) {
  const table = s.tables.find(t => t.id === task.tableId);
  requireAccess(table && taskBelongsToTableVisit(task, table), 'Vorheriger Tischvorgang: bitte Aufgabe ausdrücklich mit Grund als entfallen bestätigen.');
  if (task.type === 'serve') {
    requireAccess(canConfirmServeTask(s, task), 'Keine offene Serviceaufgabe. Bei abgeschlossenem Vorgang bewusst als entfallen bestätigen.');
    table.servedBy = actorFor(s)!;
    table.status = s.tasks.some(other => other.id !== task.id && canConfirmServeTask(s, other) && other.tableId === table.id)
      ? 'ready' : 'occupied';
  } else if (task.type === 'departure') {
    requireAccess(task.cycle === table.clearCycle && canConfirmDepartureTask(table), 'Gästeabgang für diesen Tisch erneut prüfen.');
    table.departure = { at, by: actorFor(s)! };
    finishTasks(s, table.id, ['departure'], at);
    return table;
  } else if (task.type === 'clear') {
    requireAccess(task.cycle === table.clearCycle, 'Abservierzyklus inzwischen geändert.');
    table.clearedCycle = table.clearCycle; table.cleared = { at, by: actorFor(s)! };
  } else if (task.type === 'clean') {
    requireAccess(task.cycle === table.clearCycle && canCleanTable(table), 'Tisch ist noch nicht abgeschlossen: Zahlung, Gäste gegangen und Abservieren prüfen.');
    delete table.receptionReference;
    table.status = 'free'; table.guests = 0; table.parties = []; table.units = []; table.minutes = 0;
  } else requireAccess(task.type === 'collect' && financiallyComplete(table), 'Es sind noch Zahlungen oder Entwürfe offen.');
  finishTask(s, task, at);
  return table;
}
export function applyWorkflow(s: Session, a: WorkflowCommand | { type: 'serve' | 'clean'; tableId: number; expectedVisitId?: string; expectedVersion?: number; taskId?: string }, at: string) {
  const table = s.tables.find(t => t.id === a.tableId)!;
  requireAccess(table.visitId && a.expectedVisitId === table.visitId && table.status !== 'free', 'Besuch inzwischen geändert. Bitte aktuellen Tischvorgang öffnen.');
  requireAccess(Number.isSafeInteger(a.expectedVersion) && a.expectedVersion === table.version, 'Tisch wurde inzwischen geändert. Bitte Vorschau erneuern.');
  if (a.type === 'markReady') {
    const bon = a.bonId ? s.productionBons.find(item => item.id === a.bonId && item.orderId === a.orderId && item.kind !== 'announce') : undefined;
    requireAccess(!a.bonId || bon, 'Stationsbon nicht mehr verfügbar.');
    const units = a.orderId ? pendingReadyUnits(s, table, a.orderId, bon) : [];
    requireAccess(!tableVacated(table) && units.length, 'Bestellung nicht für neue Servierbereitschaft verfügbar.');
    const station = bon ? `:${bon.station}` : '';
    automaticTask(s, table, 'serve', `ready:${table.visitId}:${a.orderId}${station}:${units[0].id}`, at, {
      orderId: a.orderId, ...(bon ? { station: bon.station } : {}), unitIds: units.map(u => u.id), partyIds: [...new Set(units.map(u => u.partyId))],
    });
    table.status = 'ready';
  } else if (a.type === 'requestClear') {
    if (table.clearedCycle === table.clearCycle) table.clearCycle++;
    automaticTask(s, table, 'clear', `clear:${table.visitId}:${table.clearCycle}`, at);
  } else if (a.type === 'guestsDeparted') {
    requireAccess(table.parties.length && !tableVacated(table), 'Gäste bereits gegangen oder kein aktueller Besuch.');
    table.departure = { at, by: actorFor(s)! };
    finishTasks(s, table.id, ['departure'], at);
  } else if (a.type === 'requestBill') {
    requireAccess(table.units.some(u => u.status === 'sent'), 'Keine offenen gesendeten Positionen.');
    automaticTask(s, table, 'collect', `bill:${table.visitId}:${table.clearCycle}`, at, { unitIds: table.units.filter(u => u.status === 'sent').map(u => u.id) }); table.status = 'checkout';
  } else {
    const type = a.type === 'serve' ? 'serve' : a.type === 'clearService' ? 'clear' : 'clean';
    const tasks = openTasks(s).filter(t => t.type === type && t.tableId === table.id && taskBelongsToTableVisit(t, table) && (type === 'serve' || t.cycle === table.clearCycle) && (!a.taskId || t.id === a.taskId));
    requireAccess(tasks.length === 1, 'Keine eindeutige offene Serviceaufgabe; Tisch noch nicht abgeschlossen oder Vorschau veraltet.');
    performOperationalTask(s, tasks[0], at);
  }
  return table;
}
export function moveOperationalTasks(s: Session, sourceId: number, targetId: number, at: string) {
  const source = s.tables.find(t => t.id === sourceId)!, target = s.tables.find(t => t.id === targetId)!;
  for (const task of s.tasks.filter(t => t.tableId === sourceId && t.status === 'open' && ['serve', 'collect'].includes(t.type) && t.visitId === source.visitId)) {
    const movedIds = (task.unitIds ?? []).filter(id => target.units.some(u => u.id === id));
    if (!movedIds.length) continue;
    const remaining = (task.unitIds ?? []).filter(id => !movedIds.includes(id));
    const origin = task.origin ?? { tableId: sourceId, visitId: source.visitId!, triggerKey: task.triggerKey };
    const moved = remaining.length ? { ...JSON.parse(JSON.stringify(task)) as Task, id: `${task.id}:move:${target.visitId}:${movedIds.join(',')}`, triggerKey: `${task.triggerKey}:move:${target.visitId}:${movedIds.join(',')}`, unitIds: movedIds } : task;
    if (remaining.length) { task.unitIds = remaining; task.version++; addTask(s, moved); }
    moved.origin = origin; moved.tableId = targetId; moved.visitId = target.visitId; moved.partyIds = target.parties.filter(p => target.units.some(u => movedIds.includes(u.id) && u.partyId === p.id)).map(p => p.id); moved.title = moved.title.replace(placeName(source), placeName(target)); moved.version++;
    addAudit(s, 'task.moved', at, `${task.id} · Tisch ${sourceId} → ${targetId} · ${movedIds.join(',')}`, { tableId: targetId });
  }
}
export function allowedAssignee(s: Session, id: string) { return appProfiles(s).some(p => p.id === id && roleGrants(p.role).includes('service.order')) && !s.revokedProfiles.includes(id); }
