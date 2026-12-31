import { initialPrinter } from './print-settings';
import { demoVouchers } from './finance';
import { identityFixture as f, pilot, trainingData } from './pilot';
import { berlinParts, businessDateFor, periodBounds, periodPolicy, ServicePeriodPolicy } from './time';
import { products, initialGroups, seedCatalog } from './catalog-seed';
import { demoPinHash, pinCredential, pinMatches, pinRequired } from './pin-verifier';
import { authorizedVenueIds } from './venue-scope';
import { initialFavorites, SOLD_OUT_GRANT } from './availability';
import { leadershipGrants, leadershipRights, operationalDelegation } from './leadership-policy';
import type { Audit, Cashier, Session, Table } from './model';

export { identityFixture } from './pilot';
export { businessDateFor, periodBounds } from './time';
export const demoAccount = { email: f.principals[0].login, password: f.principals[0].demoPassword, name: 'Alex' } as const;
export type WorkEvent = { type: 'start' | 'pause' | 'resume' | 'end'; at: string; recordedAt: string; operatorSessionId: string };
export type WorkSession = { id: string; staffProfileId: string; organizationId: string; venueId: string; businessDate: string; policyVersion: number; status: 'working' | 'paused' | 'ended'; events: WorkEvent[]; version: number };
export type OperatorSession = { id: string; staffProfileId: string; name: string; role: keyof typeof f.roles; roleRevision: number; credentialVersion: number; grants: string[]; deviceAccessSessionId: string; issuedAt: string; lockedAt?: string; revokedAt?: string };
export type DeviceAccess = { id: string; principalId: string; organizationId: string; venueId: string; deviceId: string; grants: string[]; issuedAt: string };
export type RegisterShift = { id: string; registerId: string; venueId: string; organizationId: string; openedAt: string; openedBy: Cashier; businessDate: string; policyVersion: number; openingFloatCents: null; status: 'open' | 'closing' | 'closed'; pendingClose: boolean; version: number };
export type ServicePeriod = ReturnType<typeof periodBounds> & { id: string; venueId: string; serviceDate: string; businessDate: string; mode: 'automatic' | 'manualDemo'; policy: ServicePeriodPolicy; status: 'scheduled' | 'open' | 'ended'; startedAt?: string; startedBy?: Cashier | { kind: 'system' }; endedAt?: string; endedBy?: Cashier | { kind: 'system'; reason: 'hardEnd' }; nextReminderAt?: string; pendingClose?: { tableIds: number[]; draftIds: string[]; taskIds: string[]; unknownPaymentIds: string[]; workSessionIds: string[] }; version: number };
export type AccessAction =
  | { type: 'login'; email: string; password: string }
  | { type: 'selectVenue'; venueId: string }
  | { type: 'unlock'; staffProfileId: string; pin?: string }
  | { type: 'setNewPin'; staffProfileId: string; pin: string; expectedVersion: number }
  | { type: 'approveRecovery'; lockedProfileId: string; approverId: string; approverPin: string; reason: string }
  | { type: 'lockDevice' | 'switchOperator' | 'tick' | 'startPeriod' | 'closePeriod' | 'snoozePeriod' }
  | { type: 'demoRevoke' | 'demoRestore'; staffProfileId: string }
  | { type: 'work'; event: WorkEvent['type']; occurredAt?: string };
export const accessTypes = new Set(['login', 'selectVenue', 'unlock', 'setNewPin', 'approveRecovery', 'lockDevice', 'switchOperator', 'tick', 'startPeriod', 'closePeriod', 'snoozePeriod', 'demoRevoke', 'demoRestore', 'work']);
export function requireAccess(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
export const serial = (s: Session) => `demo-${s.id}-${s.next++}`;
export const profileFor = (id: string) => f.staffProfiles.find(p => p.id === id);
export const actorFor = (s: Session): Cashier | null => s.operator ? { id: s.operator.staffProfileId, name: s.operator.name } : null;
export const currentWork = (s: Session) => s.workSessions.findLast(w => w.staffProfileId === s.operator?.staffProfileId && w.venueId === s.deviceAccess?.venueId && w.organizationId === s.deviceAccess?.organizationId);
function accountVenueIds(principalId: string, deviceId: string) {
  return authorizedVenueIds({ principal: f.principals.find(p => p.id === principalId), organizationId: f.organization.id, memberships: f.memberships, device: f.devices.find(d => d.id === deviceId), knownVenueIds: f.venues.filter(v => v.organizationId === f.organization.id).map(v => v.id) });
}
export function deviceAccessValid(s: Session) {
  const d = s.deviceAccess;
  return !!(s.principalId && d && d.principalId === s.principalId && d.organizationId === f.organization.id && accountVenueIds(s.principalId, d.deviceId).includes(d.venueId));
}
export function appProfiles(s: Session) {
  if (!deviceAccessValid(s)) return [];
  return f.appOperatorOrder.flatMap(id => {
    const p = profileFor(id);
    return p?.appOperator && p.status === 'active' && (p.venueIds as readonly string[]).includes(s.deviceAccess!.venueId) ? [p] : [];
  });
}
export function operatorValid(s: Session) {
  const o = s.operator, p = o && profileFor(o.staffProfileId);
  return !!(deviceAccessValid(s) && s.deviceAccess && o && p && appProfiles(s).some(profile => profile.id === p.id) && o.role === p.role && o.roleRevision === p.version && o.credentialVersion === pinCredential(s, p.id).version && !o.lockedAt && !o.revokedAt && !s.revokedProfiles.includes(p.id) && !s.lockedProfiles.includes(p.id) && o.deviceAccessSessionId === s.deviceAccess.id);
}
const expandedGrants = (grants: readonly string[]) => [...new Set(grants.flatMap(g => [g, ...((f.grantImplies as Record<string, readonly string[]>)[g] ?? [])]))];
type RoleId = keyof typeof f.roles;
// Owner decision of 15.12.2026: the owner serves like everyone else and keeps the management rights.
// App-local addition to the mirrored Root fixture: the owner role gets exactly the operational grants
// (payment like the shift lead). Device access still intersects, so serviceOnly keeps payment off.
// Service features of 15.12.2026: shift lead and owner mark articles sold out (app-local grant).
const appRoleAdditions: Partial<Record<RoleId, readonly string[]>> = { owner: [...f.operationalGrants, SOLD_OUT_GRANT], shiftLead: [SOLD_OUT_GRANT] };
/** App-local device grants on top of the mirrored fixture (the Root fixture stays unchanged). */
const appDeviceGrants: readonly string[] = [SOLD_OUT_GRANT];
/** Role grants as the app applies them: the Root fixture role plus the documented app addition. */
export const roleGrants = (role: RoleId): readonly string[] => [...f.roles[role].grants, ...(appRoleAdditions[role] ?? [])];
export function hasGrant(s: Session, grant: string) {
  const o = s.operator;
  if (!o || !operatorValid(s)) return false;
  const deviceGrant = grant === leadershipRights.open || grant === leadershipRights.print ? 'register.open'
    : grant === leadershipRights.close ? 'register.close' : grant === leadershipRights.clean ? 'service.order' : grant;
  if (!expandedGrants(s.deviceAccess!.grants).includes(deviceGrant)) return false;
  return (o.grants.includes(grant) && expandedGrants(roleGrants(o.role)).includes(grant)) ||
    (leadershipGrants.includes(grant) && !!operationalDelegation(s));
}
export const canManageLeadership = (s: Session) => s.operator?.role === 'owner' &&
  pinCredential(s, s.operator.staffProfileId).state === 'set' && hasGrant(s, 'team.pin.reset');
export const canOpenServicePeriod = (s: Session) => hasGrant(s, 'register.open') || hasGrant(s, leadershipRights.open);
export const canCloseServicePeriod = (s: Session) => hasGrant(s, 'register.close') || hasGrant(s, leadershipRights.close);
export const canManageDevices = (s: Session) => hasGrant(s, 'register.open') || hasGrant(s, leadershipRights.print);
export const canServe = (s: Session | null) => !!s && operatorValid(s) && currentWork(s)?.status === 'working' && hasGrant(s, 'service.order');
/** Everyone, the owner included, enters through the Dienst screen; administration is opened on purpose. */
export const entryRoute = (s: Session | null): '/' | '/operators' | '/shift' | '/tables' | '/administration' => !s?.principalId || !deviceAccessValid(s) ? '/' : !operatorValid(s) ? '/operators' : canServe(s) ? '/tables' : '/shift';
export function routeGate(s: Session | null, access: 'service' | 'account' | 'identity' | 'operators' | 'administration' | 'devices' = 'service'): ReturnType<typeof entryRoute> | null {
  if (!s?.principalId || !deviceAccessValid(s)) return '/';
  if (!operatorValid(s)) return access === 'operators' ? null : '/operators';
  if (access === 'identity' || access === 'operators') return entryRoute(s);
  if (access === 'devices') return canManageDevices(s) ? null : entryRoute(s);
  if (access === 'administration') return hasGrant(s, 'catalog.manage') ? null : entryRoute(s);
  if (access === 'service' && !hasGrant(s, 'service.order')) return entryRoute(s);
  return access === 'service' && !canServe(s) ? '/shift' : null;
}
export function addAudit(s: Session, type: string, at: string, detail: string, extra: Partial<Audit> = {}) {
  s.audit.push({ id: serial(s), type, at, recordedAt: at, businessDate: s.registerShift?.businessDate ?? businessDateFor(at), policyVersion: 1, timeZone: 'Europe/Berlin', actor: actorFor(s) ?? { kind: 'system' }, operatorSessionId: s.operator?.id, deviceAccessSessionId: s.deviceAccess?.id, detail, ...extra });
}
const snapshotPending = (s: Session) => ({
  tableIds: s.tables.filter(t => t.status !== 'free').map(t => t.id),
  draftIds: s.tables.flatMap(t => t.units.filter(u => u.status === 'draft').map(u => u.id)),
  taskIds: s.tasks.filter(t => t.status === 'open').map(t => t.id),
  unknownPaymentIds: s.stripeSandbox?.pending ? [s.stripeSandbox.pending.attempt] : [],
  workSessionIds: s.workSessions.filter(w => w.status !== 'ended').map(w => w.id),
});
export function advancePeriods(s: Session, at: string) {
  if (!s.deviceAccess) return;
  requireAccess(deviceAccessValid(s), 'Standortzugang nicht verfügbar. Bitte erneut anmelden.');
  for (const period of s.servicePeriods) {
    if (period.status === 'scheduled' && Date.parse(at) >= Date.parse(period.scheduledStartAt)) {
      period.status = 'open'; period.startedAt = at; period.businessDate = businessDateFor(at); period.startedBy = { kind: 'system' }; period.version++;
      addAudit(s, 'servicePeriod.started', at, `Automatisch · Grenze ${period.scheduledStartAt}`, { actor: { kind: 'system' } });
    }
    if (period.status === 'open' && Date.parse(at) >= Date.parse(period.plannedEndAt)) {
      for (const [kind, title] of [['collect', 'Alle Tische abkassieren'], ['clean', 'Station aufräumen']]) {
        if (s.serviceOnly && kind === 'collect') continue;
        const id = `closing:${period.id}:${kind}`;
        if (!s.tasks.some(t => t.id === id)) {
          s.tasks.push({ id, version: 1, title, type: 'closing', trigger: 'auto:closing', triggerKey: id, status: 'open', createdAt: at, createdBy: { kind: 'system' } });
          addAudit(s, 'closingTask.created', at, title, { actor: { kind: 'system' } });
        }
      }
    }
    if (period.status === 'open' && Date.parse(at) >= Date.parse(period.hardEndAt)) {
      period.status = 'ended'; period.endedAt = at; period.endedBy = { kind: 'system', reason: 'hardEnd' }; period.pendingClose = snapshotPending(s); period.version++;
      s.registerShift!.pendingClose = true;
      addAudit(s, 'servicePeriod.ended', at, `Abschluss ausstehend · vorgesehene Grenze ${period.hardEndAt}`, { actor: { kind: 'system' } });
    }
  }
  const date = berlinParts(at).date;
  if (!s.servicePeriods.some(p => p.venueId === s.deviceAccess!.venueId && p.serviceDate === date)) {
    s.servicePeriods.push({ id: `period:${s.deviceAccess.venueId}:${date}`, venueId: s.deviceAccess.venueId, serviceDate: date, businessDate: businessDateFor(at), mode: 'automatic', policy: periodPolicy, ...periodBounds(date), status: 'scheduled', version: 0 });
    advancePeriods(s, at);
  }
}
export const activePeriod = (s: Session) => s.servicePeriods.at(-1);
export function periodReminder(s: Session, at: string) {
  const p = activePeriod(s);
  return p?.status === 'open' && Date.parse(at) >= Date.parse(p.nextReminderAt ?? p.plannedEndAt);
}
export function ownReceipts(s: Session) {
  requireAccess(operatorValid(s), 'Bitte Profil entsperren.');
  const receipts = s.receipts.filter(r => r.venueId === s.deviceAccess!.venueId);
  return hasGrant(s, 'receipts.view.register') ? receipts : receipts.filter(r => r.cashier?.id === s.operator!.staffProfileId);
}
export function workReceipts(s: Session, workId = currentWork(s)?.id) {
  requireAccess(operatorValid(s), 'Bitte Profil entsperren.');
  requireAccess(s.workSessions.some(w => w.id === workId && w.staffProfileId === s.operator!.staffProfileId && w.venueId === s.deviceAccess!.venueId), 'Nur eigener Arbeitsabschnitt verfügbar.');
  return s.receipts.filter(r => r.workSessionId === workId && r.venueId === s.deviceAccess!.venueId);
}
export function registerReceipts(s: Session) { requireAccess(hasGrant(s, 'receipts.view.register'), 'Keine Berechtigung für Kassenlaufumsatz.'); return s.receipts.filter(r => r.registerShiftId === s.registerShift!.id && r.venueId === s.deviceAccess!.venueId); }

function bindVenue(s: Session, venueId: string, at: string, seed: () => Table[]) {
  requireAccess(s.principalId && accountVenueIds(s.principalId, f.devices[0].id).includes(venueId), 'Standort nicht verfügbar.');
  const register = f.registers.find(r => r.venueId === venueId);
  requireAccess(register, 'Kasse für diesen Standort nicht verfügbar.');
  s.deviceAccess = { id: serial(s), principalId: s.principalId, organizationId: f.organization.id, venueId, deviceId: f.devices[0].id, grants: [...f.deviceAccessGrants, ...appDeviceGrants].filter(grant => !s.serviceOnly || !!s.stripeSandbox || grant !== 'service.pay'), issuedAt: at };
  if (pilot) {
    requireAccess(s.serviceOnly && !s.receptionOnly, 'Die Testkasse ist nur für den lokalen Service verfügbar.');
    Object.assign(s, trainingData(pilot));
  } else {
    s.catalog = JSON.parse(JSON.stringify(seedCatalog(products)));
    s.productGroups = initialGroups();
    s.favorites = initialFavorites();
    s.tables = seed();
    s.tasks.push({ id: 'mise-en-place', version: 1, type: 'closing', title: 'Servicestation vorbereiten', trigger: 'auto:preparation', triggerKey: 'mise-en-place', status: 'open', createdAt: at, createdBy: { kind: 'system' } });
  }
  s.printer = initialPrinter();
  s.vouchers = s.serviceOnly ? [] : demoVouchers();
  s.favoritesVersion = 0;
  s.soldOut = {};
  s.businessDate = businessDateFor(at);
  s.registerShift = { id: serial(s), registerId: register.id, venueId, organizationId: f.organization.id, openedAt: at, openedBy: { id: 'demo-lead-mira', name: 'Mira' }, businessDate: s.businessDate, policyVersion: 1, openingFloatCents: null, status: 'open', pendingClose: false, version: 1 };
  advancePeriods(s, at); addAudit(s, 'venue.bound', at, 'Standortzugang gebunden · Kassenlauf simuliert vorab geöffnet · Startbestand nicht erfasst');
}

export function applyAccess(s: Session, a: AccessAction, at: string, seed: () => Table[]) {
  const check: typeof requireAccess = requireAccess;
  if (a.type === 'login') {
    check(!s.principalId, 'Bitte zuerst die aktuelle Demo abmelden.');
    check(a.email.trim().toLowerCase() === demoAccount.email && a.password === demoAccount.password, 'E-Mail oder Passwort stimmen nicht.');
    const principal = f.principals[0];
    check(principal.accessMode === 'singleVenue' && accountVenueIds(principal.id, f.devices[0].id).includes(principal.venueId), 'Standortzugang nicht verfügbar.');
    s.principalId = principal.id; addAudit(s, 'login', at, 'Simulierter Standortzugang angemeldet');
    bindVenue(s, principal.venueId, at, seed); return;
  }
  check(s.principalId, 'Bitte zuerst anmelden und Betrieb sowie Profil bestätigen.');
  if (a.type === 'selectVenue') {
    // Legacy same-venue confirmation is harmless; it cannot reseed or switch.
    check(deviceAccessValid(s) && a.venueId === s.deviceAccess!.venueId, 'Standort nicht verfügbar.'); return;
  }
  check(s.deviceAccess && deviceAccessValid(s), 'Standortzugang nicht verfügbar. Bitte zuerst erneut anmelden.');
  const eligible = (id: string, settingNewPin = false) => {
    const p = profileFor(id);
    check(p && appProfiles(s).some(profile => profile.id === id) && !s.revokedProfiles.includes(id), 'Profil nicht verfügbar oder gesperrt (durch Betrieb).');
    check(!s.lockedProfiles.includes(id), 'Profil vorübergehend gesperrt.');
    check(settingNewPin || ['set', 'off'].includes(pinCredential(s, id).state), 'Neue PIN erforderlich.'); return p;
  };
  const verify = (id: string, pin: string | undefined) => {
    const p = eligible(id), credential = pinCredential(s, id);
    check(credential.state !== 'off' || !pinRequired(id), 'Dieses Profil benötigt eine PIN.');
    if (credential.state === 'off' || pinMatches(s, id, pin)) { s.failedAttempts[id] = 0; return p; }
    const attempts = (s.failedAttempts[id] ?? 0) + 1; s.failedAttempts[id] = attempts;
    if (attempts >= f.pinPolicyDemo.maxFailedAttempts) s.lockedProfiles.push(id);
    s.accessError = attempts >= 3 ? 'Profil vorübergehend gesperrt.' : `PIN stimmt nicht. Noch ${3 - attempts} Versuche.`;
    addAudit(s, 'operator.unlockFailed', at, `${id} · Fehlversuch ${attempts}`); return null;
  };
  if (a.type === 'setNewPin') {
    check(!operatorValid(s), 'Bitte zuerst zum eigenen Profil wechseln.');
    const p = eligible(a.staffProfileId, true), credential = pinCredential(s, p.id);
    check(credential.state === 'resetRequired' && credential.version === a.expectedVersion, 'PIN-Einstellung inzwischen geändert oder kein Reset erforderlich.');
    check(/^\d{4}$/.test(a.pin), 'Bitte genau vier Ziffern eingeben.');
    const version = credential.version + 1, salt = `${serial(s)}:${p.id}:${version}`;
    s.pinCredentials[p.id] = { state: 'set', version, salt, demoHash: demoPinHash(a.pin, salt) };
    s.failedAttempts[p.id] = 0;
    addAudit(s, 'profile.pinSet', at, `${p.displayName} · eigene neue PIN festgelegt · v${version}`, { actor: { id: p.id, name: p.displayName } });
    return;
  }
  if (a.type === 'unlock') {
    const p = verify(a.staffProfileId, a.pin); if (!p) return;
    const grants = expandedGrants(s.deviceAccess.grants).filter(g => expandedGrants(roleGrants(p.role)).includes(g));
    s.operator = { id: serial(s), staffProfileId: p.id, name: p.displayName, role: p.role, roleRevision: p.version, credentialVersion: pinCredential(s, p.id).version, grants, deviceAccessSessionId: s.deviceAccess.id, issuedAt: at };
    addAudit(s, a.type, at, 'Bedienersitzung entsperrt · keine Arbeitszeit gestartet'); return;
  }
  if (a.type === 'approveRecovery') {
    check(appProfiles(s).some(p => p.id === a.lockedProfileId), 'Profil nicht verfügbar.');
    check(s.lockedProfiles.includes(a.lockedProfileId) && a.approverId !== a.lockedProfileId, 'Keine Selbstfreigabe oder kein gesperrtes Profil.');
    const p = eligible(a.approverId);
    check(pinCredential(s, p.id).state === 'set' && (f.roles[p.role].grants as readonly string[]).includes('operator.unlock.approve') && s.deviceAccess.grants.includes('operator.unlock.approve'), 'Keine Freigabeberechtigung.');
    check(a.reason.trim().length >= 3 && a.reason.length <= 120 && !/[\p{Cc}\p{Cf}]/u.test(a.reason), 'Bitte einen gültigen Freigabegrund nennen.');
    if (!verify(p.id, a.approverPin)) return;
    s.lockedProfiles = s.lockedProfiles.filter(id => id !== a.lockedProfileId); s.failedAttempts[a.lockedProfileId] = 0;
    addAudit(s, a.type, at, `${a.lockedProfileId} · ${a.reason.trim()}`, { actor: { id: p.id, name: p.displayName } }); return;
  }
  if (a.type === 'tick') return;
  if (a.type === 'switchOperator') { addAudit(s, a.type, at, 'Bedienersitzung beendet · Arbeitszeit unverändert'); s.operator = null; return; }
  if (a.type === 'demoRevoke' || a.type === 'demoRestore') {
    check(appProfiles(s).some(p => p.id === a.staffProfileId), 'Profil nicht verfügbar.');
    s.revokedProfiles = s.revokedProfiles.filter(id => id !== a.staffProfileId);
    if (a.type === 'demoRevoke') { s.revokedProfiles.push(a.staffProfileId); if (s.operator?.staffProfileId === a.staffProfileId) s.operator.revokedAt = at; }
    addAudit(s, a.type, at, `Nur Demo-Steuerung · ${a.staffProfileId}`); return;
  }
  check(operatorValid(s), 'Bitte zuerst anmelden und Betrieb sowie Profil bestätigen; Bedienersitzung entsperren.');
  if (a.type === 'lockDevice') { addAudit(s, a.type, at, 'Gerät gesperrt · Arbeitszeit unverändert'); s.operator!.lockedAt = at; return; }
  const p = activePeriod(s)!;
  if (a.type === 'startPeriod') {
    check(canOpenServicePeriod(s), 'Keine Berechtigung.');
    if (s.servicePeriods.some(p => p.status === 'open')) return; // repeat tap never creates a second window
    const serviceDate = berlinParts(at).date, bounds = periodBounds(serviceDate);
    check(Date.parse(at) < Date.parse(bounds.hardEndAt), '23:59-Grenze erreicht. Neues Fenster erst am nächsten Ortsdatum.');
    const afterHardEnd = s.servicePeriods.some(p => p.endedBy && 'kind' in p.endedBy && p.endedBy.reason === 'hardEnd');
    // An unstarted scheduled projection has no history; the manual instance fulfils its autostart.
    s.servicePeriods = s.servicePeriods.filter(p => !(p.status === 'scheduled' && p.serviceDate === serviceDate));
    s.servicePeriods.push({ id: `period:manual:${serial(s)}`, venueId: s.deviceAccess.venueId, serviceDate, businessDate: businessDateFor(at), mode: 'manualDemo', policy: periodPolicy, ...bounds, status: 'open', startedAt: at, startedBy: actorFor(s)!, version: 1 });
    addAudit(s, a.type, at, afterHardEnd ? 'Manueller Demo-Start nach automatischem Ende' : 'Neue betriebliche Schicht starten · manueller Demo-Start'); return;
  }
  if (a.type === 'snoozePeriod') { check(p.status === 'open', 'Schicht bereits beendet.'); p.nextReminderAt = new Date(Date.parse(at) + 15 * 60000).toISOString(); p.version++; addAudit(s, a.type, at, 'In 15 Minuten erinnern'); return; }
  if (a.type === 'closePeriod') {
    check(canCloseServicePeriod(s) && p.status === 'open', 'Keine Berechtigung oder Schicht bereits beendet.');
    const pending = snapshotPending(s);
    check(!pending.tableIds.length && !pending.taskIds.length, 'Bitte offene Tische und Aufgaben prüfen.');
    p.status = 'ended'; p.endedAt = at; p.endedBy = actorFor(s)!; p.pendingClose = pending; p.version++; s.registerShift!.pendingClose = true;
    addAudit(s, a.type, at, 'Betriebliches Fenster bewusst beendet · kein Kassenabschluss'); return;
  }
  if (a.type === 'work') {
    check(hasGrant(s, 'service.order') && hasGrant(s, 'worktime.view.own'), 'Dieses Profil hat keinen Service-Arbeitsabschnitt.');
    const existing = currentWork(s), open = existing && existing.status !== 'ended';
    if (a.event === 'start') {
      check(!open, 'Der Arbeitsabschnitt hat inzwischen einen anderen Status.'); check(p.status === 'open', 'Betriebliche Schicht ist nicht offen.');
      check(!existing || Date.parse(at) >= Date.parse(existing.events.at(-1)!.at), 'Der Zeitpunkt liegt vor der letzten bestätigten Zeit.');
      s.workSessions.push({ id: serial(s), staffProfileId: s.operator!.staffProfileId, organizationId: f.organization.id, venueId: s.deviceAccess.venueId, status: 'working', businessDate: businessDateFor(at), policyVersion: 1, version: 1, events: [{ type: 'start', at, recordedAt: at, operatorSessionId: s.operator!.id }] });
    } else {
      check(open && (a.event === 'pause' ? existing.status === 'working' : a.event === 'resume' ? existing.status === 'paused' : true), 'Der Arbeitsabschnitt hat inzwischen einen anderen Status.');
      const endNeedsConfirmation = s.servicePeriods.some(p => p.status === 'ended' && p.pendingClose?.workSessionIds.includes(existing.id));
      check(!endNeedsConfirmation || a.event !== 'end' || a.occurredAt, 'Arbeitsende nicht bestätigt: tatsächlichen Zeitpunkt angeben.');
      const occurredAt = a.occurredAt ?? at;
      check(occurredAt.endsWith('Z') && Number.isFinite(Date.parse(occurredAt)) && Date.parse(occurredAt) >= Date.parse(existing.events.at(-1)!.at) && Date.parse(occurredAt) <= Date.parse(at), 'Der Zeitpunkt liegt vor der letzten bestätigten Zeit oder in der Zukunft.');
      existing.events.push({ type: a.event, at: occurredAt, recordedAt: at, operatorSessionId: s.operator!.id }); existing.version++;
      existing.status = a.event === 'end' ? 'ended' : a.event === 'pause' ? 'paused' : 'working';
    }
    addAudit(s, 'work', at, `Istzeit bewusst bestätigt: ${a.event} · offene Tische: ${s.tables.filter(t => !['free', 'clean'].includes(t.status)).map(t => t.id).join(', ') || 'keine'} · kein Kassenabschluss`, { at: a.occurredAt ?? at });
  }
}
