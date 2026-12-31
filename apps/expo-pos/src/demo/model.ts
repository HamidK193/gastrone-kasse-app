import type { StripePending } from './stripe-sandbox';
import { FreeCompletionCommand, validateFreeCommand } from './free-completion';
import { AdminAction, ProductGroup, adminTypes, applyAdmin } from './catalog-admin';
import type { PinCredential } from './pin-verifier';
import { PrintAction, PrintJob, PrintSettings, HospitalitySupplement, applyPrint, printTypes, queuePrint } from './printing';
import { PaymentPart, Voucher, VoucherUse, paymentPlan } from './finance';
import {
  impactVersion, ingredientImpact, ingredientRevision, ingredientSelectionProblem, ingredientVersion, isIngredientBlocked,
  isMilkIngredient, milkIngredients, unavailableMilkChoice, type IngredientAvailability, type MilkIngredient,
} from './ingredients';
import { ModifierGroup, ModifierSelection, ModifierSnapshot, orderNote, selectionPrice } from './modifiers';
import { Task, Confirmation, WorkflowCommand, workflowTypes, addTask, seedTasks, reconcileTasks, finishTasks, finishTask, performOperationalTask, applyWorkflow, allowedAssignee, tableVacated, canCleanTable, taskVisible, moveOperationalTasks, taskBelongsToTableVisit, canDiscardOperationalTask } from './tasks-model';
import { AccessAction, accessTypes, actorFor, addAudit, advancePeriods, activePeriod, applyAccess, canManageDevices, canServe, currentWork, DeviceAccess, hasGrant, OperatorSession, operatorValid, ownReceipts, RegisterShift, ServicePeriod, WorkEvent, WorkSession } from './access';
import { Course, CourseState, courseLabels, courseRank, defaultCourse, fireThreshold, isCourse, nextHeldCourse, unitCourse } from './courses';
import { COUNTER_ID_BASE, isCounter, nextCounterNumber, placeName } from './place';
import { SOLD_OUT_GRANT, SoldOut, isSoldOut, soldOutEntry } from './availability';
import { businessDateFor } from './time';
import { products } from './catalog-seed';
import { maxRoomTableNumber, pilot } from './pilot';
import { changeLeadership, refreshLeadership, type LeadershipAction } from './leadership';
import type { Leadership } from './leadership-policy';
import { applyDeviceCommand, canUseStationPrinterCommand, createDeviceState, recordOrderPrints, type DeviceCommand, type DeviceState } from './devices/model';
export { demoAccount, canManageDevices, canManageLeadership, canOpenServicePeriod, canCloseServicePeriod, canServe, entryRoute, roleGrants, routeGate, currentWork, hasGrant, appProfiles, deviceAccessValid, operatorValid, ownReceipts, workReceipts, registerReceipts, activePeriod, periodReminder, businessDateFor, periodBounds, identityFixture } from './access';
export { maxRoomTableNumber, pilot } from './pilot';
export { visibleTasks } from './tasks-model';
export { courseLabels, courses, isHeld, nextHeldCourse, unitCourse, defaultCourse } from './courses';
export type { Course } from './courses';
export { isCounter, openCounters, placeName, roomTables, nextCounterNumber } from './place';
export { favoriteProducts, isSoldOut, soldOutEntry, SOLD_OUT_GRANT } from './availability';
// Partner demonstration only: pure RAM data, no adapters or external effects.
export type RevenueGroup = 'food' | 'drinks' | 'other';
export type Product = { id: string; name: string; group: string; revenueGroup: RevenueGroup; detail: string; cents: number; size?: boolean; version?: number; groupId?: string; modifierGroups?: ModifierGroup[]; notePresets?: string[] };
export { products };
export type Party = { id: string; name: string; guests: number; responsible?: Cashier };
export type Cashier = { id: string; name: string };
export type Unit = { id: string; partyId: string; revenueGroup: RevenueGroup; name: string; detail: string; cents: number; status: 'draft' | 'sent' | 'paid'; authorId?: string; author?: Cashier; submittedBy?: Cashier; productId?: string; productVersion?: number; modifiers?: ModifierSnapshot[]; note?: string; orderId?: string; receiptId?: string; course?: Course; courseState?: CourseState; firedAt?: string; firedBy?: Cashier; announcedOrderId?: string };
export type Table = { label?: string; receptionPrimary?: number; receptionReference?: string; seats?: number; visitId?: string; clearCycle: number; departure?: Confirmation; vacatedByMove?: Confirmation; clearedCycle?: number; cleared?: Confirmation; responsible?: Cashier; openedBy?: Cashier; servedBy?: Cashier; id: number; area: 'Restaurant' | 'Terrasse' | 'Theke' | 'Gastraum' | 'Wintergarten'; counter?: Counter; parties: Party[]; version: number; guests: number; status: 'free' | 'occupied' | 'ordered' | 'ready' | 'checkout' | 'clean'; minutes: number; units: Unit[] };
/** A counter order ("Theke 3" or a name) without a table; see place.ts. */
export type Counter = { number: number; name?: string; closedAt?: string; closedBy?: Cashier };
export type ProductionBon = { id: string; orderId: string; tableId: number; station: 'Küche' | 'Bar'; at: string; submittedBy: Cashier; units: Unit[]; kind?: 'announce' | 'fire'; course?: Course };
type ReceiptBase = { stripeTestReference?: string; id: string; key: string; tableId: number; partyId: string; partyName: string; cashier: Cashier; operatorSessionId: string; workSessionId: string; registerShiftId: string; venueId: string; deviceId: string; units: Unit[]; cents: number; received: number; change: number; tip: number; paymentParts: PaymentPart[]; at: string; businessDate: string; timeZone: 'Europe/Berlin' };
export type Receipt = ReceiptBase & ({ completionKind: 'payment'; method: 'cash' | 'card' | 'voucher' } | { completionKind: 'free'; method: null });
export type Audit = { id: string; type: string; at: string; businessDate: string; timeZone: 'Europe/Berlin'; actor: Cashier | { kind: 'system' }; recordedAt: string; policyVersion: number; operatorSessionId?: string; deviceAccessSessionId?: string; cashier?: Cashier; tipCents?: number; paymentParts?: PaymentPart[]; tableId?: number; detail: string; key?: string; sourceTableId?: number; targetTableId?: number; partyIds?: string[]; unitIds?: string[]; before?: Table[]; after?: Table[]; catalogChange?: { before?: Product | ProductGroup; after: Product | ProductGroup }; favoritesChange?: { before: string[]; after: string[] }; freeCompletion?: { schemaVersion: 1; receiptId: string; reason: 'zeroPricedItems'; tableVersionBefore: number; tableVersionAfter: number; paymentRequired: false; receipt: Receipt } };
export type ShiftEvent = Pick<WorkEvent, 'type' | 'at'>;
export type Session = { stripeSandbox?: { run: string; pending?: StripePending }; serviceOnly?: true; receptionOnly?: true; receptionVisits?: Record<string, { tableId: number; partyId: string }>; devices?: DeviceState; leadership?: Leadership; tablePlanVersion?: number; retiredTableVersions?: Record<number, number>; id: number; next: number; businessDate: string; principalId: string | null; deviceAccess: DeviceAccess | null; operator: OperatorSession | null; failedAttempts: Record<string, number>; lockedProfiles: string[]; revokedProfiles: string[]; accessError?: string; workSessions: WorkSession[]; registerShift: RegisterShift | null; servicePeriods: ServicePeriod[]; tasks: Task[]; printer: PrintSettings | null; printJobs: PrintJob[]; hospitality: HospitalitySupplement[]; vouchers: Voucher[]; voucherLedger: { voucherId: string; deltaCents: number; receiptId: string; at: string; key: string; by: Cashier }[]; catalog: Product[]; productGroups: ProductGroup[]; pinCredentials: Record<string, PinCredential>; productionBons: ProductionBon[]; soldOut?: Record<string, SoldOut>; ingredientAvailability?: IngredientAvailability; favorites?: string[]; favoritesVersion?: number; tables: Table[]; receipts: Receipt[]; audit: Audit[]; applied: Record<string, string>; completionResults: Record<string, string>; tasksDone: string[] };
export const openServiceTables = (session: Session) => session.tables.filter(t => unpaid(t).length || drafts(t).length || ['occupied', 'ordered', 'ready', 'checkout'].includes(t.status));
export function shiftDurations(events: ShiftEvent[], now: string): { workMs: number; pauseMs: number } {
  let workMs = 0, pauseMs = 0;
  events.forEach((event, i) => {
    const until = events[i + 1]?.at ?? now, duration = Math.max(0, Date.parse(until) - Date.parse(event.at));
    if (event.type === 'start' || event.type === 'resume') workMs += duration;
    if (event.type === 'pause') pauseMs += duration;
  });
  return { workMs, pauseMs };
}
export const euro = (cents: number) => `${Math.floor(cents / 100).toLocaleString('de-DE')},${String(cents % 100).padStart(2, '0')} €`;
export const cashierName = (cashier?: Cashier | null) => typeof cashier?.id === 'string' && cashier.id.trim() && typeof cashier.name === 'string' && cashier.name.trim() ? cashier.name : 'Nicht hinterlegt';
export const total = (units: Unit[]) => units.reduce((n, u) => n + u.cents, 0);
export function receiptSummary(receipts: Receipt[]) {
  const grossCents = receipts.reduce((n, r) => n + r.cents, 0), receiptCount = receipts.length;
  requireValue(Number.isSafeInteger(grossCents) && grossCents >= 0, 'Ungültiger Belegumsatz.');
  const averageCents = receiptCount ? Math.floor(grossCents / receiptCount) + (2 * (grossCents % receiptCount) >= receiptCount ? 1 : 0) : 0;
  return { grossCents, receiptCount, freeCount: receipts.filter(r => r.completionKind === 'free').length, averageCents };
}
export const partyUnits = (table: Table, partyId: string) => table.units.filter(u => u.partyId === partyId);
export const unpaid = (table: Table, partyId?: string) => table.units.filter(u => u.status === 'sent' && (partyId === undefined || u.partyId === partyId));
export const drafts = (table: Table, partyId?: string) => table.units.filter(u => u.status === 'draft' && (partyId === undefined || u.partyId === partyId));
export function revenueBreakdown(units: Unit[]): Record<RevenueGroup, number> {
  const result = { food: 0, drinks: 0, other: 0 };
  for (const unit of units) {
    requireValue(Number.isSafeInteger(unit.cents) && unit.cents >= 0 && ['food', 'drinks', 'other'].includes(unit.revenueGroup), 'Ungültiger historischer Umsatzbetrag oder Umsatzbereich.');
    result[unit.revenueGroup] += unit.cents;
    requireValue(Number.isSafeInteger(result[unit.revenueGroup]), 'Umsatzbetrag zu groß.');
  }
  requireValue(Number.isSafeInteger(result.food + result.drinks + result.other), 'Umsatzbetrag zu groß.');
  return result;
}
export function centsFromInput(input: string): number {
  if (!/^\d{1,6}([,.]\d{0,2})?$/.test(input.trim())) throw new Error('Bitte einen gültigen Betrag mit höchstens zwei Nachkommastellen eingeben.');
  const [whole, decimal = ''] = input.trim().replace('.', ',').split(',');
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}
export function configuredPrice(product: Product, large = false, ginger = false): number {
  return product.cents + (product.size && large ? 100 : 0) + (product.size && ginger ? 50 : 0);
}
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const fixtureUnit = (id: string, name: string, cents: number, partyId: string, revenueGroup: RevenueGroup, course: Course): Unit => ({ id, partyId, revenueGroup, name, cents, course, detail: 'Beispielbestellung', authorId: 'demo-service-alex', author: { id: 'demo-service-alex', name: 'Alex' }, submittedBy: { id: 'demo-service-alex', name: 'Alex' }, status: 'sent', orderId: `example-${id}` });
export function createSession(id: number, at = new Date().toISOString()): Session {
  return { id, next: 1, businessDate: '', principalId: null, deviceAccess: null, operator: null, failedAttempts: {}, lockedProfiles: [], revokedProfiles: [], workSessions: [], registerShift: null, servicePeriods: [], tasks: [], printer: null, printJobs: [], hospitality: [], vouchers: [], voucherLedger: [], catalog: [], productGroups: [], pinCredentials: {}, productionBons: [], soldOut: {}, favorites: [], favoritesVersion: 0, tables: [], receipts: [], audit: [], applied: {}, completionResults: {}, tasksDone: [] };
}
// Ausgangsbestand der Empfangsdemo (apps/reservation-web/src/seed.ts).
export type ReceptionTable = { id: number; seats: number; room: 'Gastraum' | 'Wintergarten' };
export const initialReceptionTables: readonly ReceptionTable[] = [2, 4, 4, 4, 2, 6, 4, 2].map((seats, i) => ({
  id: i + 1, seats, room: i < 4 ? 'Gastraum' : 'Wintergarten',
}));
export function receptionCapacity(tableIds: number[], seatsAt: (id: number) => number) {
  if (tableIds.length !== 1 && !['1,2', '3,4', '6,7'].includes(tableIds.join(','))) return 0;
  const capacities = tableIds.map(seatsAt);
  return capacities.every(seats => seats > 0) ? capacities.reduce((sum, seats) => sum + seats, 0) : 0;
}
function newReceptionTable({ id, room, seats }: ReceptionTable): Table {
  return { id, area: room, seats, parties: [], version: 0, guests: 0, status: 'free', minutes: 0, units: [], clearCycle: 0 };
}
export function syncReceptionTables(current: Session, layout: readonly ReceptionTable[]): Session {
  if (!current.receptionOnly) return current;
  const assigned = new Map(layout.map(t => [t.id, t]));
  const tables = current.tables.flatMap(table => {
    const target = assigned.get(table.id);
    assigned.delete(table.id);
    if (!isEmptyFree(table)) return [table];
    if (!target) return [];
    return table.area === target.room && table.seats === target.seats ? [table] :
      [{ ...table, area: target.room, seats: target.seats, version: table.version + 1 }];
  });
  const next = tables.concat([...assigned.values()].map(newReceptionTable)).sort((a, b) => a.id - b.id);
  return next.length === current.tables.length && next.every((table, i) => table === current.tables[i])
    ? current : { ...current, tables: next };
}
function seedTables(id: number, serviceOnly = false): Table[] {
  const partyId = (tableId: number, index = 1) => `party-${id}-${tableId}-${index}`;
  const party = (tableId: number, guests: number, index = 1): Party => ({ id: partyId(tableId, index), name: `Partei ${index}`, guests, responsible: { id: 'demo-service-alex', name: 'Alex' } });
  const unit = (tableId: number, suffix: string, name: string, cents: number, group: RevenueGroup, index = 1) => {
    const course = suffix === 'cake' ? 'dessert' : group === 'food' ? 'hauptgang' : 'sofort';
    const line = fixtureUnit(`${tableId}-${suffix}`, name, cents, partyId(tableId, index), group, course);
    if (!serviceOnly) return line;
    // Keep the sample orders re-bookable, including the original required size or milk selection.
    const ids: Record<string, string> = { cake: 'kuchen', water: 'wasser', coffee: 'cappuccino', limo: 'limonade' };
    const product = products.find(p => p.id === (ids[suffix] ?? suffix))!;
    const selection = suffix === 'limo' ? [{ groupId: 'size', optionId: 'normal' }]
      : suffix === 'coffee' ? [{ groupId: 'milk', optionId: 'whole' }] : [];
    const { snapshots } = selectionPrice(product, selection);
    return { ...line, productId: product.id, productVersion: 1, modifiers: snapshots };
  };
  return [
    { id: 1, area: 'Restaurant', parties: [party(1, 2)], version: 0, guests: 2, status: 'ordered', minutes: 12, units: [unit(1, 'pasta', 'Pasta al Limone', 1690, 'food'), unit(1, 'limo', 'Hauslimonade', 490, 'drinks')] },
    { id: 2, area: 'Restaurant', ...(serviceOnly ? { seats: 4 } : {}), parties: [], version: 0, guests: 0, status: 'free', minutes: 0, units: [] },
    { id: 4, area: 'Restaurant', parties: [party(4, 3)], version: 0, guests: 3, status: 'ready', minutes: 4, units: [unit(4, 'bowl', 'Garten-Bowl', 1490, 'food'), unit(4, 'water', 'Mineralwasser', 320, 'drinks')] },
    { id: 7, area: 'Restaurant', ...(serviceOnly ? { seats: 8 } : {}), parties: [], version: 0, guests: 0, status: 'free', minutes: 0, units: [] },
    { id: 8, area: 'Restaurant', parties: [party(8, 2), party(8, 2, 2)], version: 0, guests: 4, status: serviceOnly ? 'ordered' : 'checkout', minutes: 32, units: [unit(8, 'pasta', 'Pasta al Limone', 1690, 'food'), unit(8, 'bowl', 'Garten-Bowl', 1490, 'food', 2), unit(8, 'limo', 'Hauslimonade', 490, 'drinks'), unit(8, 'water', 'Mineralwasser', 320, 'drinks', 2)] },
    { id: 12, area: 'Restaurant', parties: [party(12, 2)], version: 0, guests: 2, status: 'occupied', minutes: 7, units: [] },
    { id: 15, area: 'Terrasse', parties: [party(15, 2)], version: 0, guests: 2, status: 'ordered', minutes: 18, units: [unit(15, 'coffee', 'Cappuccino', 390, 'drinks'), unit(15, 'cake', 'Zitronenkuchen', 450, 'food')] },
    { id: 16, area: 'Terrasse', ...(serviceOnly ? { seats: 4 } : {}), parties: [], version: 0, guests: 0, status: 'free', minutes: 0, units: [] },
  ].map(t => t.status === 'free' ? { ...t, clearCycle: 0 } : { ...t, visitId: `visit:${id}:${t.id}`, clearCycle: 0, responsible: { id: 'demo-service-alex', name: 'Alex' }, openedBy: { id: 'demo-service-alex', name: 'Alex' } }) as Table[];
}
type TablePlanAction = {
  key: string; expectedPlanVersion: number; expectedTableVersion?: number; tableId?: number;
} & (
  | { type: 'saveRoomTable'; values: { id: number; area: 'Restaurant' | 'Terrasse'; seats: number } }
  | { type: 'removeRoomTable'; tableId: number }
);
export type Action =
  | TablePlanAction
  | LeadershipAction
  | { type: 'deviceSettings'; command: DeviceCommand }
  | AccessAction
  | FreeCompletionCommand
  | WorkflowCommand
  | AdminAction
  | PrintAction
  | { type: 'takeResponsibility'; tableId: number; expectedVersion: number; key: string }
  | { type: 'open'; tableId: number; guests: number; expectedVersion?: number }
  | { type: 'acceptReception'; tableId: number; tableIds: number[]; guests: number; reference: string; key: string }
  | { type: 'add'; tableId: number; partyId?: string; productId: string; expectedProductVersion?: number; expectedIngredientVersion?: string; large: boolean; ginger: boolean; note: string; selection?: ModifierSelection[]; notePresets?: string[]; replaceUnitId?: string; quantity?: number; course?: Course; expectedVersion?: number; key?: string }
  | { type: 'fireCourse'; tableId: number; course: Course; expectedVersion: number; key: string }
  | { type: 'setIngredientAvailability'; ingredient: MilkIngredient; blocked: boolean; expectedVersion: string; expectedImpact: string; key: string }
  | { type: 'setSoldOut'; productId: string; soldOut: boolean; key: string }
  | { type: 'openCounter'; name?: string; key: string }
  | { type: 'closeCounter'; tableId: number; expectedVersion: number; key: string }
  | { type: 'remove'; tableId: number; unitId: string; expectedVersion?: number }
  | { type: 'send'; tableId: number; partyId?: string; takeover?: boolean; expectedVersion?: number; key?: string }
  | { type: 'beginStripeSandbox'; payment: StripePending }
  | { type: 'failStripeSandbox'; attempt: string }
  | { type: 'pay'; stripeTest?: { attempt: string; reference: string }; tableId: number; partyId?: string; unitIds: string[]; key: string; method: 'cash' | 'card'; received: number; tip?: number; voucher?: VoucherUse; simulateCardFailure?: boolean }
  | { type: 'createParty'; tableId: number; name: string; guests: number; key: string; expectedVersion: number }
  | { type: 'moveUnits'; tableId: number; fromPartyId: string; unitIds: string[]; toTableId: number; toPartyId: string; key: string; expectedSourceVersion: number; expectedTargetVersion: number }
  | { type: 'moveParty'; tableId: number; partyId: string; toTableId: number; name?: string; key: string; expectedSourceVersion: number; expectedTargetVersion: number }
  | { type: 'moveTable'; tableId: number; toTableId: number; key: string; expectedSourceVersion: number; expectedTargetVersion: number }
  | { type: 'serve' | 'clean'; tableId: number; expectedVisitId?: string; expectedVersion?: number; key?: string; taskId?: string }
  | { type: 'task'; taskId: string; expectedTaskVersion?: number; expectedVisitId?: string; key?: string; disposition?: 'obsolete'; reason?: string }
  | { type: 'createTask'; title: string; tableId?: number; expectedVisitId?: string; expectedTableVersion?: number; responsibleId?: string; key: string }
;
function requireValue(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
function confirmedCashier(cashier: Cashier | null | undefined): Cashier {
  requireValue(cashier && typeof cashier.id === 'string' && cashier.id.trim().length > 0 && typeof cashier.name === 'string' && cashier.name.trim().length > 0 && !/[\p{Cc}\p{Cf}]/u.test(cashier.id + cashier.name), 'Die abrechnende Identität ist nicht bestätigt. Bitte erneut anmelden und Betrieb sowie Identität bestätigen.');
  return { id: cashier.id, name: cashier.name };
}
function selectedParty(table: Table, partyId?: string): Party {
  requireValue(partyId !== undefined || table.parties.length === 1, 'Bitte eine eindeutige Partei wählen.');
  const party = table.parties.find(p => p.id === (partyId ?? table.parties[0]?.id));
  requireValue(party, 'Diese Partei ist nicht mehr an diesem Tisch. Bitte die aktuelle Partei wählen.');
  return party;
}
const counterExcluded = new Set(['open', 'createParty', 'moveUnits', 'moveParty', 'moveTable', 'requestClear', 'guestsDeparted', 'clearService', 'cleanTable', 'clean']);
/** Kitchen and bar tickets of one release; `announce` = later course, not to cook yet. */
function pushBons(state: Session, table: Table, orderId: string, units: Unit[], at: string, kind?: ProductionBon['kind'], course?: Course) {
  for (const station of ['Küche', 'Bar'] as const) {
    const stationUnits = units.filter(u => (u.revenueGroup === 'food' ? 'Küche' : 'Bar') === station);
    if (!stationUnits.length) continue;
    const bon: ProductionBon = { id: `bon:${orderId}:${station}${kind === 'announce' ? ':angekuendigt' : ''}`, orderId, station, tableId: table.id, at, submittedBy: actorFor(state)!, units: clone(stationUnits), ...(kind ? { kind } : {}), ...(course ? { course } : {}) };
    state.productionBons.push(bon);
    if (!state.serviceOnly) {
      queuePrint(state, { id: bon.id, sourceId: bon.id, kind: 'productionBon', copy: 1, reprint: false, createdBy: actorFor(state)!, at, payload: JSON.stringify(bon) }, at);
    } else if (kind !== 'announce') {
      const current = state.devices ?? createDeviceState();
      const names = table.parties.filter(p => stationUnits.some(u => u.partyId === p.id)).map(p => p.name);
      const lines = stationUnits.map(unit => ({
        id: unit.id, station: station === 'Bar' ? 'bar' as const : 'kitchen' as const, quantity: 1,
        label: [unit.name, ...(unit.modifiers ?? []).map(item => item.name), unit.note].filter(Boolean).join(' · '),
      }));
      state.devices = recordOrderPrints(current, { orderId, at, lines, orderLabel: [placeName(table), ...names].join(' · ') });
      const job = state.devices.jobs[0];
      if (state.devices !== current && job) {
        const attempt = job.attempts.at(-1)!;
        addAudit(state, attempt.status === 'ok' ? 'device.orderPrint.simulated' : 'device.orderPrint.failed', at,
          `${job.id} · ${attempt.detail}`, { tableId: table.id });
      }
    }
  }
}
function activeTable(table: Table) { return !['free', 'clean'].includes(table.status) && !tableVacated(table); }
function beginVisit(table: Table, id: string) { table.visitId = id; table.clearCycle = 0; delete table.departure; delete table.vacatedByMove; delete table.cleared; delete table.clearedCycle; }
function isEmptyFree(table: Table) { return table.status === 'free' && !table.parties.length && !table.units.length && table.guests === 0; }
export function canConfigureTable(session: Session, table: Table) {
  return !table.counter && isEmptyFree(table) && !session.tasks.some(task => task.tableId === table.id && task.status === 'open');
}
function requireCapacity(table: Table, guests: number) {
  requireValue(table.seats === undefined || guests <= table.seats, `${placeName(table)} hat ${table.seats} Plätze.`);
}
function changeTablePlan(current: Session, action: TablePlanAction, at: string): Session {
  requireValue(!current.receptionOnly, 'In dieser Vorschau pflegt der Empfang den Tischplan.');
  requireValue(current.operator?.role === 'owner' && hasGrant(current, 'catalog.manage'), 'Nur die Inhaberrolle kann den Tischplan ändern.');
  requireValue(typeof action.key === 'string' && action.key.length > 0 && action.key.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(action.key), 'Gültige Auftragskennung erforderlich.');
  const fingerprint = payload(action);
  if (Object.hasOwn(current.applied, action.key)) {
    requireValue(current.applied[action.key] === fingerprint, 'Dieser Schlüssel gehört zu einem anderen Auftrag.');
    return current;
  }
  requireValue(action.expectedPlanVersion === (current.tablePlanVersion ?? 0), 'Tischplan inzwischen geändert. Bitte erneut öffnen.');
  const before = current.tables.find(t => t.id === action.tableId);
  if (action.tableId !== undefined) {
    requireValue(before, 'Tisch nicht gefunden.');
    requireVersion(before, action.expectedTableVersion ?? -1);
    requireValue(canConfigureTable(current, before), 'Der Tisch ist belegt oder hat offene Aufgaben.');
  }
  const state = clone(current);
  delete state.accessError;
  const old = state.tables.find(t => t.id === action.tableId);
  let next: Table | undefined;
  if (action.type === 'saveRoomTable') {
    const { id, area, seats } = action.values;
    requireValue(Number.isInteger(id) && id >= 1 && id <= maxRoomTableNumber, `Die Tischnummer muss zwischen 1 und ${maxRoomTableNumber} liegen.`);
    requireValue(area === 'Restaurant' || area === 'Terrasse', 'Bitte einen gültigen Bereich wählen.');
    requireValue(Number.isInteger(seats) && seats >= 1 && seats <= 8, 'Bitte 1 bis 8 Plätze wählen.');
    requireValue(!state.tables.some(t => t.id === id && t !== old), 'Diese Tischnummer ist bereits vergeben.');
    next = old && old.id === id ? { ...old, area, seats, version: old.version + 1 } : {
      id, area, seats, parties: [], version: (state.retiredTableVersions?.[id] ?? -1) + 1,
      guests: 0, status: 'free', minutes: 0, units: [], clearCycle: 0,
    };
    if (pilot) next.label = pilot.tables.find(t => t.id === id && t.area === area)?.label;
  }
  if (old && old.id !== next?.id) {
    state.retiredTableVersions ??= {};
    state.retiredTableVersions[old.id] = old.version;
  }
  if (old) state.tables = state.tables.filter(t => t !== old);
  if (next) state.tables.push(next);
  state.tables.sort((a, b) => a.id - b.id);
  state.tablePlanVersion = action.expectedPlanVersion + 1;
  Object.defineProperty(state.applied, action.key, { value: fingerprint, enumerable: true, writable: true, configurable: true });
  const detail = next ? `${placeName(next)} · ${next.area} · ${next.seats} Plätze` : `${placeName(old!)} entfernt`;
  addAudit(state, action.type === 'saveRoomTable' ? 'table.plan.saved' : 'table.plan.removed', at, detail, {
    key: action.key, tableId: next?.id ?? old?.id, before: before ? [before] : [], after: next ? [next] : [],
  });
  return state;
}
function checkedName(name: string): string {
  const trimmed = name.trim();
  requireValue(!/[\p{Cc}\p{Cf}]/u.test(name) && trimmed.length >= 2 && trimmed.length <= 40, 'Parteiname: bitte 2 bis 40 Zeichen ohne Steuerzeichen eingeben.');
  return trimmed;
}
function requireUniqueName(table: Table, name: string) {
  requireValue(!table.parties.some(p => p.name.toLocaleLowerCase('de-DE') === name.toLocaleLowerCase('de-DE')), 'Dieser Parteiname ist am Zieltisch schon vergeben. Bitte bewusst einen anderen Namen wählen.');
}
function requireVersion(table: Table, expected: number) {
  requireValue(Number.isSafeInteger(expected) && table.version === expected, `${placeName(table)} wurde inzwischen geändert. Bitte Auswahl und Vorschau erneuern.`);
}
function refreshStatus(table: Table, preferred: Table['status'] = table.status) {
  table.guests = table.parties.reduce((sum, party) => sum + party.guests, 0);
  if (!table.parties.length) { table.status = canCleanTable(table) ? 'clean' : 'occupied'; table.minutes = 0; return; }
  const everyPartyOrdered = table.parties.every(p => partyUnits(table, p.id).length > 0);
  if (canCleanTable(table)) table.status = 'clean';
  else if (!everyPartyOrdered || drafts(table).length || !unpaid(table).length) table.status = 'occupied';
  else table.status = ['ordered', 'ready', 'checkout'].includes(preferred) ? preferred : 'occupied';
}
// A canonical payload avoids accidental differences caused by object property order.
function payload(action: Action, context?: Session): string {
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([name, item]) => [name, canonical(item)])) : value;
  const bound = action.type === 'completeFree' ? { ...action, staffProfileId: context!.operator!.staffProfileId, venueId: context!.deviceAccess!.venueId, deviceId: context!.deviceAccess!.deviceId, registerShiftId: context!.registerShift!.id } : action;
  return JSON.stringify(canonical('unitIds' in bound ? { ...bound, unitIds: [...bound.unitIds].sort() } : bound));
}
export function applyAction(current: Session, action: Action, at = new Date().toISOString()): Session {
  requireValue(at.endsWith('Z') && Number.isFinite(Date.parse(at)), 'Ein UTC-Zeitpunkt wird benötigt.');
  current = refreshLeadership(current, at);
  if (action.type === 'leadership') return changeLeadership(current, action, at);
  if (current.serviceOnly && (['completeFree', 'requestBill'].includes(action.type) || printTypes.has(action.type) ||
      (action.type === 'pay' && !(current.stripeSandbox && action.stripeTest)))) {
    throw new Error('Diese Aktion ist in der Serviceversion nicht verfügbar.');
  }
  if (action.type === 'deviceSettings') {
    requireValue(canManageDevices(current), 'Nur die Leitung darf Drucker und Druckaufträge verwalten.');
    const { command } = action;
    requireValue(hasGrant(current, 'register.open') || canUseStationPrinterCommand(current.devices ?? createDeviceState(), command),
      'Die Vertretung kann nur Stationsdrucker und ihre Ausgaben verwalten.');
    requireValue(typeof command.commandId === 'string' && command.commandId.trim().length > 0 &&
      command.commandId.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(command.commandId), 'Gültige Auftragskennung erforderlich.');
    const key = `device:${command.commandId}`;
    const fingerprint = payload(action);
    if (Object.hasOwn(current.applied, key)) {
      requireValue(current.applied[key] === fingerprint, 'Diese Kennung gehört zu einem anderen Geräteauftrag.');
      return current;
    }
    const state = clone(current);
    delete state.accessError;
    const result = applyDeviceCommand(state.devices ?? createDeviceState(), command, { canManage: true, at });
    requireValue(result.audit, result.message);
    state.devices = result.state;
    Object.defineProperty(state.applied, key, { value: fingerprint, enumerable: true, writable: true, configurable: true });
    addAudit(state, `device.${result.audit.action}`, at, result.audit.label, { key });
    return state;
  }
  if (action.type === 'saveRoomTable' || action.type === 'removeRoomTable') return changeTablePlan(current, action, at);
  if (adminTypes.has(action.type)) {
    requireValue(current.deviceAccess && operatorValid(current), 'Bitte Profil entsperren.');
    const a = action as AdminAction;
    requireValue(hasGrant(current, a.type === 'managePin' ? 'team.pin.reset' : 'catalog.manage'), 'Keine Verwaltungsberechtigung.');
    requireValue(a.key.trim().length > 0 && a.key.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(a.key), 'Ein gültiger Wiederholschutzschlüssel wird benötigt.');
    if (Object.hasOwn(current.applied, a.key)) { requireValue(current.applied[a.key] === payload(a), 'Dieser Schlüssel gehört zu einem anderen Auftrag.'); return current; }
    const state = clone(current); delete state.accessError;
    applyAdmin(state, clone(a), at);
    Object.defineProperty(state.applied, a.key, { value: payload(a), enumerable: true, writable: true, configurable: true });
    return refreshLeadership(state, at);
  }
  if (printTypes.has(action.type)) {
    requireValue(current.deviceAccess && operatorValid(current), 'Bitte Profil entsperren.');
    const state = clone(current); delete state.accessError; advancePeriods(state, at);
    if ('receiptId' in action) requireValue(ownReceipts(current).some(r => r.id === action.receiptId), 'Beleg nicht verfügbar.');
    if ('key' in action) requireValue(typeof action.key === 'string' && action.key.trim().length > 0 && action.key.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(action.key), 'Ein gültiger Wiederholschutzschlüssel wird benötigt.');
    if ('key' in action && action.key && Object.hasOwn(state.applied, action.key)) { requireValue(state.applied[action.key] === payload(action), 'Dieser Schlüssel gehört zu einem anderen Auftrag.'); return current; }
    applyPrint(state, clone(action) as PrintAction, at);
    if ('key' in action && action.key) Object.defineProperty(state.applied, action.key, { value: payload(action, state), enumerable: true, writable: true, configurable: true });
    return JSON.stringify(state) === JSON.stringify(current) ? current : state;
  }
  if (accessTypes.has(action.type)) {
    const state = clone(current); delete state.accessError;
    advancePeriods(state, at);
    applyAccess(state, action as AccessAction, at, () => state.receptionOnly ? initialReceptionTables.map(newReceptionTable) : seedTables(state.id, state.serviceOnly));
    if (action.type === 'login') seedTasks(state, at);
    reconcileTasks(state, at);
    return refreshLeadership(state, at);
  }
  requireValue(current.deviceAccess && operatorValid(current), 'Bitte zuerst anmelden und Betrieb sowie Profil bestätigen; Bedienersitzung entsperren.');
  requireValue(canServe(current), 'Service ist gesperrt. Bitte den Arbeitsabschnitt starten oder die Pause beenden.');
  if (action.type === 'acceptReception') requireValue(current.receptionOnly, 'Öffne die Kasse über den Empfang.');
  const pendingStripe = current.stripeSandbox?.pending;
  if (action.type === 'beginStripeSandbox' || action.type === 'failStripeSandbox') {
    requireValue(current.stripeSandbox && hasGrant(current, 'service.pay'), 'Stripe-Testzahlung ist hier nicht verfügbar.');
    const state = clone(current);
    if (action.type === 'failStripeSandbox') {
      requireValue(pendingStripe?.attempt === action.attempt, 'Dieser Testversuch ist nicht mehr offen.');
      delete state.stripeSandbox!.pending;
      addAudit(state, 'stripe.sandbox.failed', at, 'Stripe-Testzahlung nicht abgeschlossen', { tableId: pendingStripe.tableId, key: action.attempt });
    } else {
      requireValue(!pendingStripe, 'Bitte zuerst die offene Stripe-Testzahlung prüfen.');
      const payment = action.payment;
      const table = current.tables.find(t => t.id === payment.tableId);
      requireValue(table && table.parties.some(p => p.id === payment.partyId), 'Rechnung ist nicht mehr verfügbar.');
      const open = unpaid(table, payment.partyId);
      requireValue(/^[0-9a-f]{32}$/.test(payment.attempt) && payment.units.length > 0 &&
        new Set(payment.units.map(u => u.id)).size === payment.units.length &&
        payment.units.every(unit => open.some(line => line.id === unit.id && line.cents === unit.cents)),
        'Wähle die offenen Rechnungspositionen neu.');
      state.stripeSandbox!.pending = clone(payment);
      addAudit(state, 'stripe.sandbox.started', at, 'Stripe-Testzahlung angefragt', { tableId: table.id, key: payment.attempt });
    }
    return state;
  }
  if (pendingStripe && (action.type === 'moveUnits' || action.type === 'moveParty' || action.type === 'moveTable') &&
      (action.tableId === pendingStripe.tableId || action.toTableId === pendingStripe.tableId)) {
    throw new Error('Bitte zuerst die Stripe-Testzahlung an diesem Tisch prüfen.');
  }
  if (current.receptionOnly && ['open', 'openCounter', 'createParty', 'moveUnits', 'moveParty', 'moveTable'].includes(action.type)) {
    throw new Error('Tische werden in dieser Vorschau durch den Empfang geöffnet.');
  }
  const grant = ['pay', 'completeFree'].includes(action.type) ? 'service.pay' : ['moveUnits', 'moveParty', 'moveTable'].includes(action.type) ? 'service.table.move' : ['setSoldOut', 'setIngredientAvailability'].includes(action.type) ? SOLD_OUT_GRANT : 'service.order';
  requireValue(hasGrant(current, grant), 'Keine Berechtigung für diese Aktion.');
  const paymentCashier = ['pay', 'completeFree'].includes(action.type) ? confirmedCashier(actorFor(current)) : undefined;
  if (action.type === 'completeFree') validateFreeCommand(action);
  if (workflowTypes.has(action.type) || ['serve', 'clean', 'task', 'fireCourse', 'setSoldOut', 'setIngredientAvailability', 'openCounter', 'closeCounter'].includes(action.type)) {
    requireValue('key' in action && typeof action.key === 'string', 'Ein gültiger Wiederholschutzschlüssel wird benötigt.');
  }
  // Gates apply even to replays. A replay is checked before table versions: the
  // original mutation itself changed those versions and may have moved the party.
  if ('key' in action) {
    requireValue(typeof action.key === 'string' && action.key.trim().length > 0 && action.key.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(action.key), 'Ein gültiger Wiederholschutzschlüssel wird benötigt.');
    if (Object.hasOwn(current.applied, action.key)) {
      requireValue(current.applied[action.key] === payload(action, current), action.type === 'pay' ? 'Zahlungsschlüssel gehört zu einer anderen Auswahl.' : 'Dieser Schlüssel gehört zu einem anderen Auftrag. Bitte Vorschau erneuern.');
      if (action.type === 'completeFree') requireValue(current.receipts.some(r => r.id === current.completionResults[action.key] && r.completionKind === 'free'), 'Ursprünglicher kostenloser Abschluss nicht verfügbar.');
      return current;
    }
  }
  const state = clone(current);
  advancePeriods(state, at);
  const table = 'tableId' in action ? state.tables.find(t => t.id === action.tableId) : undefined;
  if ('tableId' in action) requireValue(table, 'Tisch nicht gefunden.');
  requireValue(!table?.receptionPrimary, 'Dieser Tisch gehört zu einer Gruppe am Haupttisch.');
  const serial = () => `demo-${state.id}-${state.next++}`;
  const changed = new Set<number>();
  let detail = '', receiptId: string | undefined, auditType: string | undefined, auditTableId: number | undefined;
  let context: Pick<Audit, 'sourceTableId' | 'targetTableId' | 'partyIds' | 'unitIds' | 'before' | 'after'> = {};
  const recordContext = (source: Table, target?: Table, partyIds: string[] = [], unitIds: string[] = []) => {
    const ids = [...new Set([source.id, ...(target ? [target.id] : [])])];
    context = { sourceTableId: source.id, ...(target ? { targetTableId: target.id } : {}), partyIds: [...new Set(partyIds)], unitIds: [...unitIds], before: clone(current.tables.filter(t => ids.includes(t.id))) };
    ids.forEach(id => changed.add(id));
  };
  const period = activePeriod(state);
  // Counter orders have no physical table: no opening as a table, no parties, moves, departures or cleaning.
  requireValue(!isCounter(table) || !counterExcluded.has(action.type), 'An der Theke nicht möglich. Thekenbestellungen werden geschlossen statt abgeräumt.');
  if ('toTableId' in action) requireValue(!isCounter(state.tables.find(t => t.id === action.toTableId)), 'Thekenbestellungen sind kein Ziel für Umzüge.');
  if (['open', 'acceptReception', 'add', 'remove', 'send', 'createParty', 'openCounter'].includes(action.type)) requireValue(period?.status === 'open', 'Betriebliche Schicht beendet: keine neuen Tische oder Bestellungen. Abschluss ausstehend.');
  if (period?.status !== 'open' && ['pay', 'completeFree'].includes(action.type)) requireValue(table?.responsible?.id === state.operator!.staffProfileId || hasGrant(state, 'receipts.view.register'), 'Nach Schichtende nur zuständige Person oder Schichtleitung.');
  if ((action.type === 'add' || action.type === 'remove' || action.type === 'send') && action.expectedVersion !== undefined) requireVersion(table!, action.expectedVersion);
  switch (action.type) {
    case 'takeResponsibility':
      requireVersion(table!, action.expectedVersion);
      requireValue(activeTable(table!), 'Nur aktive Tische können übernommen werden.');
      detail = `Zuständigkeit von ${table!.responsible?.name ?? 'Nicht hinterlegt'} an ${state.operator!.name}`;
      recordContext(table!, undefined, table!.parties.map(p => p.id)); table!.responsible = actorFor(state)!; table!.parties.forEach(p => { p.responsible = actorFor(state)!; }); state.tasks.filter(t => t.tableId === table!.id && t.status === 'open' && taskBelongsToTableVisit(t, table!)).forEach(t => { t.responsibleId = state.operator!.staffProfileId; t.version++; }); changed.add(table!.id); break;
    case 'acceptReception':
    case 'open': {
      requireValue(isEmptyFree(table!) && Number.isInteger(action.guests) && action.guests >= 1 && action.guests <= 12, 'Bitte einen freien Tisch und 1 bis 12 Gäste wählen.');
      const reception = action.type === 'acceptReception';
      if (action.type === 'open') {
        if (action.expectedVersion !== undefined) requireVersion(table!, action.expectedVersion);
        requireCapacity(table!, action.guests);
      }
      if (reception) {
        requireValue(/^[A-Z0-9-]{1,24}$/.test(action.reference), 'Ungültige Besuchsreferenz.');
        requireValue(!Object.hasOwn(state.receptionVisits ?? {}, action.reference), 'Diese Gruppe wurde bereits übernommen.');
        requireValue(action.tableIds[0] === table!.id && action.guests <= receptionCapacity(action.tableIds, id => state.tables.find(t => t.id === id)?.seats ?? 0), 'Die Gruppe passt nicht an diese Tische.');
        const companionId = action.tableIds[1];
        if (companionId !== undefined) {
          const companion = state.tables.find(t => t.id === companionId);
          requireValue(companion && isEmptyFree(companion), 'Ein Tisch der Kombination ist bereits belegt.');
          companion.receptionPrimary = table!.id;
          companion.status = 'occupied';
          changed.add(companion.id);
        }
      }
      beginVisit(table!, serial());
      table!.parties = [{ id: serial(), name: reception ? `Empfang · ${action.reference}` : 'Partei 1', guests: action.guests, responsible: actorFor(state)! }];
      table!.responsible = actorFor(state)!; table!.openedBy = actorFor(state)!; table!.servedBy = undefined; table!.guests = action.guests; table!.status = 'occupied';
      if (reception) {
        table!.receptionReference = action.reference;
        state.receptionVisits ??= {};
        state.receptionVisits[action.reference] = { tableId: table!.id, partyId: table!.parties[0].id };
      }
      detail = reception ? `Empfang ${action.reference} · ${action.guests} Gäste platziert` : `${action.guests} Gäste platziert`;
      changed.add(table!.id);
      break;
    }
    case 'add': {
      requireValue(activeTable(table!), 'Zuerst den Tisch öffnen.');
      const party = selectedParty(table!, action.partyId);
      const product = state.catalog.find(p => p.id === action.productId);
      requireValue(product, 'Artikel nicht gefunden.');
      requireValue(action.expectedProductVersion === undefined || action.expectedProductVersion === (product.version ?? 1), 'Produkt inzwischen geändert. Bitte Preis und Auswahl neu prüfen.');
      const legacySelection: ModifierSelection[] = product.size ? [{ groupId: 'size', optionId: action.large ? 'large' : 'normal' }, ...(action.ginger ? [{ groupId: 'extras', optionId: 'ginger' }] : [])] : [];
      const selection = action.selection ?? legacySelection;
      const currentIngredients = ingredientVersion(state, at);
      requireValue(action.expectedIngredientVersion === undefined || action.expectedIngredientVersion === currentIngredients,
        'Verfügbarkeit inzwischen geändert. Bitte Produktauswahl neu prüfen.');
      requireValue(!unavailableMilkChoice(state, product, at), `${product.name}: Keine verfügbare Pflicht-Milchauswahl.`);
      const blockedIngredient = ingredientSelectionProblem(state, product, selection, at);
      if (blockedIngredient) throw new Error(blockedIngredient);
      const { cents, snapshots } = selectionPrice(product, selection);
      requireValue(['food', 'drinks', 'other'].includes(product.revenueGroup), 'Ungültiger Umsatzbereich.');
      const note = orderNote(product, action.notePresets ?? [], action.note);
      const variants = [...snapshots.map(s => s.name), note].filter(Boolean).join(' · ');
      const quantity = action.quantity ?? 1;
      requireValue(Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 12, 'Bitte 1 bis 12 Portionen auswählen.');
      requireValue(action.course === undefined || isCourse(action.course), 'Unbekannter Gang.');
      const replacing = action.replaceUnitId === undefined ? undefined : table!.units.find(u => u.id === action.replaceUnitId);
      // Sold out blocks new portions; changing the options of one existing draft stays possible.
      requireValue(!isSoldOut(state, product.id, at) || (replacing && quantity === 1), `${product.name} ist ausverkauft.`);
      const course = action.course ?? replacing?.course ?? defaultCourse(product);
      if (action.replaceUnitId !== undefined) {
        requireValue(action.expectedVersion !== undefined && action.key && replacing?.status === 'draft' && replacing.partyId === party.id &&
          replacing.productId === product.id && replacing.authorId === state.operator!.staffProfileId, 'Nur eigene ungesendete Positionen dieser Partei bearbeiten.');
        requireValue(replacing.productVersion === product.version, 'Artikel wurde inzwischen geändert. Bitte neu auswählen.');
        if (ingredientSelectionProblem(state, replacing, replacing.modifiers ?? [], at)) {
          requireValue(selection.some(option => option.groupId === 'milk'), 'Bitte den Milchersatz bewusst auswählen.');
        }
      }
      const makeUnit = (id: string): Unit => ({
        id, partyId: party.id, revenueGroup: product.revenueGroup, name: product.name, productId: product.id,
        productVersion: product.version ?? 1, modifiers: snapshots, note, detail: variants || product.detail, cents, course,
        authorId: state.operator!.staffProfileId, author: actorFor(state)!, status: 'draft',
      });
      const additions = Array.from({ length: quantity }, (_, i) => makeUnit(i === 0 && replacing ? replacing.id : serial()));
      if (replacing) {
        recordContext(table!, undefined, [party.id], additions.map(unit => unit.id));
        table!.units.splice(table!.units.indexOf(replacing), 1, ...additions);
      } else table!.units.push(...additions);
      detail = `${party.name}: ${quantity} × ${product.name}${replacing ? ' · Entwurf bearbeitet' : ''}`; changed.add(table!.id); break;
    }
    case 'remove': {
      const unit = table!.units.find(u => u.id === action.unitId);
      requireValue(unit?.status === 'draft', 'Nur ungesendete Artikel können entfernt werden.');
      requireValue(!state.serviceOnly || unit.authorId === state.operator!.staffProfileId, 'Nur eigene Entwürfe entfernen.');
      table!.units = table!.units.filter(u => u.id !== action.unitId); detail = unit.name; changed.add(table!.id); break;
    }
    case 'send': {
      requireValue(activeTable(table!), 'Gäste sind gegangen. Keine neue Bestellung für diesen Besuch.');
      const party = selectedParty(table!, action.partyId), lines = drafts(table!, party.id);
      if (!lines.length) return current;
      const foreign = lines.filter(u => u.authorId && u.authorId !== state.operator!.staffProfileId);
      requireValue(!foreign.length || action.takeover, `Entwurf von ${foreign[0]?.author?.name ?? 'anderer Person'}: bitte bewusst übernehmen.`);
      if (foreign.length) { requireValue(hasGrant(state, 'service.draft.takeover'), 'Keine Übernahmeberechtigung.'); addAudit(state, 'draft.takenOver', at, `Von ${[...new Set(foreign.map(u => u.author?.name))].join(', ')} an ${state.operator!.name}`, { tableId: table!.id, unitIds: foreign.map(u => u.id) }); }
      for (const line of lines) {
        const problem = ingredientSelectionProblem(state, line, line.modifiers ?? [], at);
        if (problem) throw new Error(problem);
      }
      // Drinks ("Sofort") and the first food course go out at once; later courses are announced only.
      const threshold = fireThreshold(table!, lines), orderId = serial();
      lines.forEach(u => { u.status = 'sent'; u.orderId = orderId; u.submittedBy = actorFor(state)!; if (courseRank(unitCourse(u)) > threshold) u.courseState = 'held'; });
      const held = lines.filter(u => u.courseState === 'held');
      pushBons(state, table!, orderId, lines.filter(u => u.courseState !== 'held'), at);
      pushBons(state, table!, orderId, held, at, 'announce');
      table!.clearCycle++; table!.status = 'ordered'; detail = `${party.name} · ${orderId}: ${lines.length} Positionen simuliert gesendet${held.length ? `, davon ${held.length} angekündigt` : ''}`; changed.add(table!.id); break;
    }
    case 'fireCourse': {
      requireVersion(table!, action.expectedVersion);
      requireValue(activeTable(table!), 'Gäste sind gegangen. Kein Abruf mehr möglich.');
      requireValue(isCourse(action.course), 'Unbekannter Gang.');
      const next = nextHeldCourse(table!);
      requireValue(next, 'Hier wartet kein Gang auf Abruf.');
      requireValue(next.course === action.course, `Zuerst ${courseLabels[next.course]} abrufen.`);
      const fireId = serial();
      recordContext(table!, undefined, next.units.map(u => u.partyId), next.units.map(u => u.id));
      next.units.forEach(u => { u.courseState = 'fired'; u.firedAt = at; u.firedBy = actorFor(state)!; u.announcedOrderId = u.orderId; u.orderId = fireId; });
      pushBons(state, table!, fireId, next.units, at, 'fire', action.course);
      table!.clearCycle++; if (table!.status !== 'checkout') refreshStatus(table!, 'ordered');
      detail = `${courseLabels[action.course]} abgerufen: ${next.units.length} ${next.units.length === 1 ? 'Position' : 'Positionen'}`; break;
    }
    case 'setIngredientAvailability': {
      requireValue(isMilkIngredient(action.ingredient) && typeof action.blocked === 'boolean', 'Ungültige Zutatenauswahl.');
      requireValue(action.expectedVersion === ingredientVersion(state, at), 'Verfügbarkeit inzwischen geändert. Bitte Vorschau neu öffnen.');
      const impact = ingredientImpact(state.catalog, action.ingredient);
      requireValue(impact.length && action.expectedImpact === impactVersion(impact), 'Betroffene Getränke haben sich geändert. Bitte Vorschau neu öffnen.');
      const alreadyBlocked = isIngredientBlocked(state, { groupId: 'milk', optionId: action.ingredient }, at);
      requireValue(alreadyBlocked !== action.blocked, 'Die Zutat hat bereits diesen Status.');
      const blocked = { ...(state.ingredientAvailability?.blocked ?? {}) };
      if (action.blocked) blocked[action.ingredient] = businessDateFor(at);
      else delete blocked[action.ingredient];
      state.ingredientAvailability = { revision: ingredientRevision(state) + 1, blocked };
      detail = `${milkIngredients[action.ingredient]} ${action.blocked ? 'gesperrt' : 'freigegeben'} für ${impact.map(product => product.name).join(', ')}`;
      auditType = action.blocked ? 'ingredient.blocked' : 'ingredient.available';
      break;
    }
    case 'setSoldOut': {
      const product = state.catalog.find(p => p.id === action.productId);
      requireValue(product, 'Artikel nicht gefunden.');
      requireValue(typeof action.soldOut === 'boolean', 'Ungültige Angabe.');
      const marked = soldOutEntry(state, product.id, at), soldOut = { ...(state.soldOut ?? {}) };
      if (action.soldOut) {
        requireValue(!marked, `${product.name} ist bereits ausverkauft.`);
        soldOut[product.id] = { businessDate: businessDateFor(at), at, by: actorFor(state)! };
        detail = `${product.name} ausverkauft bis Ende des Geschäftstags ${businessDateFor(at)}`; auditType = 'product.soldOut';
      } else {
        requireValue(marked, `${product.name} ist nicht als ausverkauft gemeldet.`);
        delete soldOut[product.id];
        detail = `${product.name} wieder verfügbar`; auditType = 'product.available';
      }
      state.soldOut = soldOut; break;
    }
    case 'openCounter': {
      const rawName = action.name ?? '';
      requireValue(typeof rawName === 'string' && rawName.trim().length <= 24 && !/[\p{Cc}\p{Cf}]/u.test(rawName), 'Name: höchstens 24 Zeichen ohne Steuerzeichen.');
      const name = rawName.trim();
      const number = nextCounterNumber(state);
      const counter: Table = { id: COUNTER_ID_BASE + number, area: 'Theke', counter: { number, ...(name ? { name } : {}) }, parties: [], version: 0, guests: 1, status: 'occupied', minutes: 0, units: [], clearCycle: 0 };
      beginVisit(counter, serial());
      counter.parties = [{ id: serial(), name: 'Partei 1', guests: 1, responsible: actorFor(state)! }];
      counter.responsible = actorFor(state)!; counter.openedBy = actorFor(state)!;
      state.tables.push(counter); changed.add(counter.id); auditTableId = counter.id;
      detail = `${placeName(counter)} eröffnet`; break;
    }
    case 'closeCounter': {
      requireValue(isCounter(table) && table!.status !== 'free', 'Nur offene Thekenbestellungen lassen sich schließen.');
      requireVersion(table!, action.expectedVersion);
      requireValue(!unpaid(table!).length, 'Gesendete Positionen sind noch offen. Erst nach dem Kassieren schließen.');
      const lines = drafts(table!);
      requireValue(lines.every(u => u.authorId === state.operator!.staffProfileId), 'Entwurf einer anderen Person: bitte zuerst übernehmen.');
      requireValue(!state.tasks.some(t => t.status === 'open' && t.tableId === table!.id && taskBelongsToTableVisit(t, table!)), 'Zuerst die offenen Aufgaben dieser Thekenbestellung erledigen.');
      recordContext(table!, undefined, table!.parties.map(p => p.id), lines.map(u => u.id));
      table!.counter = { ...table!.counter!, closedAt: at, closedBy: actorFor(state)! };
      table!.parties = []; table!.units = []; table!.guests = 0; table!.status = 'free'; table!.minutes = 0;
      detail = `${placeName(table!)} geschlossen${lines.length ? `, ${lines.length} ${lines.length === 1 ? 'Entwurf' : 'Entwürfe'} verworfen` : ''}`; break;
    }
    case 'completeFree': {
      requireVersion(table!, action.expectedTableVersion);
      const party = selectedParty(table!, action.partyId), selected = action.unitIds.map(id => table!.units.find(u => u.id === id));
      requireValue(selected.every(u => u?.status === 'sent' && u.partyId === party.id), 'Nur offene gesendete Positionen derselben Partei kostenlos abschließen.');
      const units = selected as Unit[];
      requireValue(units.every(u => Number.isSafeInteger(u.cents) && u.cents === 0 && (u.modifiers ?? []).every(m => Number.isSafeInteger(m.priceCents) && m.priceCents === 0)), 'Kostenloser Abschluss erfordert historische Nullpreispositionen einschließlich Extras.');
      requireValue(total(units) === 0, 'Nur exakt 0 Cent kostenlos abschließen.');
      recordContext(table!, undefined, [party.id], [...action.unitIds].sort());
      const id = serial();
      state.receipts.push({ id, key: action.key, tableId: table!.id, partyId: party.id, partyName: party.name, cashier: clone(paymentCashier!), operatorSessionId: state.operator!.id, workSessionId: currentWork(state)!.id, registerShiftId: state.registerShift!.id, venueId: state.deviceAccess!.venueId, deviceId: state.deviceAccess!.deviceId, units: clone(units), completionKind: 'free', cents: 0, method: null, received: 0, change: 0, tip: 0, paymentParts: [], at, businessDate: state.registerShift!.businessDate, timeZone: 'Europe/Berlin' });
      units.forEach(u => { u.status = 'paid'; u.receiptId = id; });
      refreshStatus(table!, 'occupied'); if (!unpaid(table!).length && !drafts(table!).length) finishTasks(state, table!.id, ['collect'], at);
      Object.defineProperty(state.completionResults, action.key, { value: id, enumerable: true, writable: true, configurable: true });
      receiptId = id; detail = `${party.name} · ${id}: Kostenlos abgeschlossen · vorhandene Nullpreispositionen`; break;
    }
    case 'pay': {
      requireValue(action.unitIds.length > 0 && new Set(action.unitIds).size === action.unitIds.length, 'Bitte offene Positionen auswählen.');
      const selected = action.unitIds.map(id => table!.units.find(u => u.id === id));
      requireValue(selected.every(u => u?.status === 'sent'), 'Diese Positionen sind bereits bezahlt oder noch nicht gesendet.');
      const units = selected as Unit[], party = selectedParty(table!, action.partyId ?? units[0].partyId);
      requireValue(units.every(u => u.partyId === party.id), 'Nur Positionen derselben ausgewählten Partei können zusammen bezahlt werden.');
      const cents = total(units);
      if (state.stripeSandbox || action.stripeTest) {
        requireValue(state.stripeSandbox && pendingStripe && action.stripeTest?.attempt === pendingStripe.attempt &&
          /^pi_[a-zA-Z0-9]+$/.test(action.stripeTest.reference) && action.method === 'card' &&
          !action.tip && !action.voucher && pendingStripe.tableId === table!.id && pendingStripe.partyId === party.id &&
          pendingStripe.units.length === units.length && pendingStripe.units.every(u => units.some(line => line.id === u.id && line.cents === u.cents)),
          'Die Stripe-Bestätigung passt nicht zur vorgemerkten Testrechnung.');
        delete state.stripeSandbox.pending;
        auditType = 'stripe.sandbox.confirmed';
      }
      const plan = paymentPlan(cents, action.tip ?? 0, action.method, action.received, state.vouchers, action.voucher);
      requireValue(!action.simulateCardFailure || action.method !== 'card' || plan.external === 0, 'Simulierter Kartenfehler. Es wurde nichts bezahlt und kein Gutschein verbraucht.');
      const id = serial();
      state.receipts.push({ id, key: action.key, tableId: table!.id, partyId: party.id, partyName: party.name, cashier: clone(paymentCashier!), operatorSessionId: state.operator!.id, workSessionId: currentWork(state)!.id, registerShiftId: state.registerShift!.id, venueId: state.deviceAccess!.venueId, deviceId: state.deviceAccess!.deviceId, units: clone(units), completionKind: 'payment', ...(action.stripeTest ? { stripeTestReference: action.stripeTest.reference } : {}), cents, method: plan.external === 0 ? 'voucher' : action.method, received: plan.received, change: plan.change, tip: action.tip ?? 0, paymentParts: plan.parts, at, businessDate: state.businessDate, timeZone: 'Europe/Berlin' });
      if (action.voucher) {
        const voucher = state.vouchers.find(v => v.id === action.voucher!.id)!;
        voucher.balanceCents -= plan.voucherCents; voucher.version++;
        state.voucherLedger.push({ voucherId: voucher.id, deltaCents: -plan.voucherCents, receiptId: id, at, key: action.key, by: clone(paymentCashier!) });
        addAudit(state, 'voucher.redeemed', at, `${voucher.id} · …${voucher.code.slice(-2)} · ${plan.voucherCents} Cent · Beleg ${id}`);
      }
      units.forEach(u => { u.status = 'paid'; u.receiptId = id; });
      refreshStatus(table!, 'occupied'); if (!unpaid(table!).length && !drafts(table!).length) finishTasks(state, table!.id, ['collect'], at); receiptId = id;
      detail = action.stripeTest ? `${party.name} · ${id}: ${cents} Cent · Stripe-Test ${action.stripeTest.reference}` : `${party.name} · ${id}: ${cents} Cent · ${action.method} · simuliert`; changed.add(table!.id); break;
    }
    case 'createParty': {
      requireVersion(table!, action.expectedVersion);
      requireValue(activeTable(table!), 'Neue Parteien benötigen einen aktiven Tisch. Bitte zuerst öffnen.');
      requireValue(table!.parties.length < 12, 'In dieser Demo sind höchstens 12 Parteien je Tisch möglich.');
      requireValue(Number.isInteger(action.guests) && action.guests >= 1 && action.guests <= 12, 'Bitte 1 bis 12 Gäste je Partei wählen.');
      const name = checkedName(action.name); requireUniqueName(table!, name);
      requireCapacity(table!, table!.guests + action.guests);
      const party: Party = { id: serial(), name, guests: action.guests, responsible: clone(table!.responsible ?? actorFor(state)!) };
      recordContext(table!, undefined, [party.id]); table!.parties.push(party); refreshStatus(table!);
      detail = `${name} · ${action.guests} Gäste an Tisch ${table!.id} angelegt`; break;
    }
    case 'moveUnits': {
      const target = state.tables.find(t => t.id === action.toTableId); requireValue(target, 'Zieltisch nicht gefunden.');
      requireVersion(table!, action.expectedSourceVersion); requireVersion(target, action.expectedTargetVersion);
      requireValue(activeTable(table!) && activeTable(target), 'Positionen können nur zwischen aktiven Parteien verschoben werden.');
      const from = selectedParty(table!, action.fromPartyId), to = selectedParty(target, action.toPartyId);
      requireValue(table!.id !== target.id || from.id !== to.id, 'Bitte eine andere Zielpartei wählen.');
      requireValue(action.unitIds.length > 0 && new Set(action.unitIds).size === action.unitIds.length, 'Bitte offene Positionen ohne doppelte Auswahl wählen.');
      const selected = action.unitIds.map(id => table!.units.find(u => u.id === id));
      requireValue(selected.every(u => u && u.partyId === from.id && (u.status === 'draft' || u.status === 'sent')), 'Nur offene Positionen der Quellpartei können verschoben werden; bezahlte Positionen bleiben geschützt.');
      const lines = table!.units.filter(u => action.unitIds.includes(u.id));
      recordContext(table!, target, [from.id, to.id], lines.map(u => u.id));
      if (table!.id !== target.id) { table!.units = table!.units.filter(u => !action.unitIds.includes(u.id)); target.units.push(...lines); }
      lines.forEach(u => { u.partyId = to.id; });
      if (target.id !== table!.id) { target.clearCycle++; moveOperationalTasks(state, table!.id, target.id, at); }
      refreshStatus(table!); if (target.id !== table!.id) refreshStatus(target);
      detail = `${lines.length} offene Positionen: Tisch ${table!.id} · ${from.name} → Tisch ${target.id} · ${to.name}`; break;
    }
    case 'moveParty': {
      const target = state.tables.find(t => t.id === action.toTableId); requireValue(target, 'Zieltisch nicht gefunden.');
      requireVersion(table!, action.expectedSourceVersion); requireVersion(target, action.expectedTargetVersion);
      requireValue(activeTable(table!), 'Gäste sind gegangen oder der Quellbesuch ist nicht aktiv. Kein Umzug möglich.');
      requireValue(table!.id !== target.id, 'Bitte einen anderen Zieltisch wählen.');
      const party = selectedParty(table!, action.partyId), lines = partyUnits(table!, party.id);
      requireCapacity(target, target.guests + party.guests);
      requireValue(isEmptyFree(target) || activeTable(target), 'Der Zieltisch muss frei oder aktiv sein; einen Abräumtisch zuerst freigeben.');
      requireValue(target.parties.length < 12, 'In dieser Demo sind höchstens 12 Parteien je Tisch möglich.');
      const name = checkedName(action.name ?? party.name); requireUniqueName(target, name);
      const targetWasFree = isEmptyFree(target), sourceStatus = table!.status, sourceMinutes = table!.minutes, sourceName = party.name;
      recordContext(table!, target, [party.id], lines.map(u => u.id));
      table!.parties = table!.parties.filter(p => p.id !== party.id); table!.units = table!.units.filter(u => u.partyId !== party.id);
      party.name = name; target.parties.push(party); target.units.push(...lines);
      if (targetWasFree) { beginVisit(target, serial()); target.minutes = sourceMinutes; target.responsible = clone(party.responsible ?? table!.responsible); target.openedBy = clone(table!.openedBy); }
      target.clearCycle++; if (!table!.parties.length) table!.vacatedByMove = { at, by: actorFor(state)! };
      refreshStatus(table!); refreshStatus(target, targetWasFree ? sourceStatus : target.status);
      moveOperationalTasks(state, table!.id, target.id, at);
      detail = `${sourceName} · ${party.guests} Gäste: Tisch ${table!.id} → Tisch ${target.id} · ${name}`; break;
    }
    case 'moveTable': {
      const target = state.tables.find(t => t.id === action.toTableId); requireValue(target, 'Zieltisch nicht gefunden.');
      requireVersion(table!, action.expectedSourceVersion); requireVersion(target, action.expectedTargetVersion);
      requireValue(table!.id !== target.id, 'Bitte einen anderen Zieltisch wählen.');
      requireValue(table!.parties.length > 0 && table!.status !== 'free', 'Am Quelltisch gibt es keine Tischgesellschaft.');
      requireValue(activeTable(table!), 'Gäste sind gegangen oder der Quellbesuch ist nicht aktiv. Kein Umzug möglich.');
      requireValue(isEmptyFree(target), 'Die ganze Tischgesellschaft benötigt einen vollständig freien Zieltisch.');
      requireCapacity(target, table!.guests);
      recordContext(table!, target, table!.parties.map(p => p.id), table!.units.map(u => u.id));
      target.responsible = clone(table!.responsible); target.openedBy = clone(table!.openedBy); target.servedBy = table!.servedBy && clone(table!.servedBy); target.parties = table!.parties; target.units = table!.units; target.guests = table!.guests; target.status = table!.status; target.minutes = table!.minutes;
      beginVisit(target, serial()); target.clearCycle = 1;
      table!.parties = []; table!.units = []; table!.guests = 0; table!.vacatedByMove = { at, by: actorFor(state)! }; table!.status = 'occupied'; table!.minutes = 0;
      moveOperationalTasks(state, table!.id, target.id, at);
      detail = `${target.parties.length} Parteien · ${target.guests} Gäste: ganzer Tisch ${table!.id} → Tisch ${target.id}`; break;
    }
    case 'markReady': case 'requestClear': case 'guestsDeparted': case 'clearService': case 'cleanTable': case 'requestBill': case 'serve': case 'clean':
      recordContext(table!); applyWorkflow(state, action, at); detail = `${action.type} · Besuch ${table!.visitId} · Zyklus ${table!.clearCycle}`; changed.add(table!.id); break;
    case 'createTask': {
      requireValue(action.title.trim().length >= 2 && action.title.trim().length <= 80 && !/[\p{Cc}\p{Cf}]/u.test(action.title), 'Aufgabe: 2 bis 80 Zeichen ohne Steuerzeichen.');
      if (table) requireValue(action.expectedTableVersion === table.version && action.expectedVisitId === (table.status === 'free' ? undefined : table.visitId), 'Tischvorgang inzwischen geändert. Bitte Vorschau erneuern.');
      requireValue(!action.responsibleId || allowedAssignee(state, action.responsibleId), 'Zuständiges Profil nicht verfügbar.');
      const id = serial();
      addTask(state, { id, version: 1, type: 'custom', responsibleId: action.responsibleId ?? state.operator!.staffProfileId, ...(table ? { tableId: table.id, ...(table.status !== 'free' ? { visitId: table.visitId } : {}) } : {}), title: action.title.trim(), trigger: 'manual', triggerKey: `manual:${action.key}`, status: 'open', createdAt: at, createdBy: actorFor(state)! });
      detail = action.title.trim(); break;
    }
    case 'task': {
      const task = state.tasks.find(t => t.id === action.taskId);
      requireValue(task && taskVisible(state, task), 'Aufgabe nicht verfügbar.');
      requireValue(action.expectedTaskVersion === task.version && action.expectedVisitId === task.visitId, 'Aufgabe inzwischen geändert. Bitte Vorschau erneuern.');
      if (task.status === 'done') return current;
      const target = task.tableId === undefined ? undefined : state.tables.find(t => t.id === task.tableId);
      if (action.disposition === 'obsolete') {
        requireValue(canDiscardOperationalTask(state, task), 'Offene Arbeit darf nicht als entfallen bestätigt werden.');
        requireValue(typeof action.reason === 'string' && action.reason.trim().length >= 3 && action.reason.trim().length <= 120 && !/[\p{Cc}\p{Cf}]/u.test(action.reason), 'Bitte einen Entfallen-Grund mit 3 bis 120 Zeichen ohne Steuerzeichen angeben.');
        task.completionReason = action.reason.trim();
        task.completionDisposition = 'obsolete';
      } else if (['departure', 'clear', 'clean', 'serve', 'collect'].includes(task.type)) {
        performOperationalTask(state, task, at); if (target) changed.add(target.id);
      }
      else if (task.type === 'closing' && task.trigger === 'auto:closing' && task.triggerKey.endsWith(':collect')) requireValue(!state.tables.some(t => unpaid(t).length || drafts(t).length || (t.status === 'occupied' && !t.units.length)), 'Es sind noch Tische oder Entwürfe offen.');
      if (!task.completedAt) finishTask(state, task, at);
      detail = `${task.title} · ${task.completionDisposition === 'obsolete' ? `Entfallen bestätigt von ${state.operator!.name} · ${task.completionReason}` : `Erledigt von ${state.operator!.name}`}`; break;
    }
  }

  if (state.receptionOnly && changed.size) {
    for (const companion of state.tables) {
      const primary = companion.receptionPrimary;
      if (primary !== undefined && changed.has(primary) && state.tables.find(t => t.id === primary)?.status === 'free') {
        delete companion.receptionPrimary;
        companion.status = 'free';
        changed.add(companion.id);
      }
    }
  }
  changed.forEach(id => { state.tables.find(t => t.id === id)!.version++; });
  if ('key' in action && action.key) Object.defineProperty(state.applied, action.key, { value: payload(action, state), enumerable: true, writable: true, configurable: true });
  if (context.before) context.after = clone(state.tables.filter(t => changed.has(t.id)));
  reconcileTasks(state, at);
  const actor = actorFor(state)!;
  addAudit(state, auditType ?? (action.type === 'completeFree' ? 'FreeCompletionCommitted' : action.type), at, detail, { actor, ...(action.type === 'completeFree' ? { freeCompletion: { schemaVersion: 1 as const, receiptId: receiptId!, reason: action.reason, tableVersionBefore: action.expectedTableVersion, tableVersionAfter: table!.version, paymentRequired: false as const, receipt: clone(state.receipts.at(-1)!) } } : {}), ...(paymentCashier ? { cashier: clone(paymentCashier), tipCents: state.receipts.at(-1)!.tip, paymentParts: clone(state.receipts.at(-1)!.paymentParts) } : {}), ...('tableId' in action ? { tableId: action.tableId } : auditTableId !== undefined ? { tableId: auditTableId } : action.type === 'task' ? { tableId: state.tasks.find(t => t.id === action.taskId)?.tableId } : {}), ...('key' in action ? { key: action.key } : {}), ...context });
  if (receiptId) addAudit(state, 'receipt', at, `${receiptId} ? Demobeleg erstellt`, { actor: clone(actor), cashier: clone(paymentCashier!), tableId: table!.id });
  return state;
}
