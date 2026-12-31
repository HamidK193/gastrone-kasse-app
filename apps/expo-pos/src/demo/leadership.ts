import { actorFor, addAudit, appProfiles, canManageLeadership, hasGrant, operatorValid, requireAccess, roleGrants, serial } from './access';
import {
  assignmentIsOpen, emptyLeadership, leadershipAtVenue, leadershipDurations, leadershipEnd,
  type LeadershipAssignment, type LeadershipDuration,
} from './leadership-policy';
import type { Session } from './model';
import { pinCredential } from './pin-verifier';

type Command =
  | { kind: 'request'; duration: LeadershipDuration }
  | { kind: 'withdraw' | 'decline'; requestId: string }
  | { kind: 'grant'; staffId: string; credentialVersion: number; duration: LeadershipDuration | 'permanent'; startsAt?: string; requestId?: string }
  | { kind: 'revoke'; assignmentId: string };
export type LeadershipAction = { type: 'leadership'; expectedRevision: number; key: string; command: Command };

export const eligibleLeadershipProfiles = (s: Session) => appProfiles(s).filter(profile =>
  profile.role !== 'owner' && profile.role !== 'shiftLead' && roleGrants(profile.role).includes('service.order') &&
  !s.revokedProfiles.includes(profile.id));

function nextStatus(s: Session, assignment: LeadershipAssignment, at: string): LeadershipAssignment['status'] {
  if (!assignmentIsOpen(assignment)) return assignment.status;
  const now = Date.parse(at);
  if (assignment.endsAt && now >= Date.parse(assignment.endsAt)) return 'expired';
  const pin = pinCredential(s, assignment.staffId);
  if (pin.state !== 'set' || pin.version !== assignment.credentialVersion || s.revokedProfiles.includes(assignment.staffId)) return 'invalidated';
  return assignment.status === 'active' || now >= Date.parse(assignment.startsAt) ? 'active' : 'scheduled';
}

export function refreshLeadership(s: Session, at: string) {
  if (!s.leadership) return s;
  const transitions = leadershipAtVenue(s).assignments.flatMap(assignment => {
    const status = nextStatus(s, assignment, at);
    return status === assignment.status ? [] : [{ assignment, status }];
  });
  if (!transitions.length) return s;
  const state = structuredLeadershipCopy(s);
  for (const { assignment, status } of transitions) {
    const live = state.leadership!.assignments.find(item => item.id === assignment.id)!;
    live.status = status;
    if (!assignmentIsOpen(live)) live.endedAt = status === 'expired' ? live.endsAt! : at;
    state.leadership!.revision++;
    record(state, `leadership.${status}`, at, live.displayName, live.id, live.endedAt ?? live.startsAt, undefined, true);
  }
  return state;
}

function structuredLeadershipCopy(s: Session): Session {
  return JSON.parse(JSON.stringify(s)) as Session;
}

function record(s: Session, type: string, at: string, name: string, id: string, instant?: string, key?: string, system = false) {
  addAudit(s, type, at, [name, id, instant].filter(Boolean).join(' · '),
    { ...(key ? { key } : {}), ...(system ? { actor: { kind: 'system' } } : {}) });
}

export function changeLeadership(current: Session, action: LeadershipAction, at: string): Session {
  const { command, key, expectedRevision } = action;
  requireAccess(operatorValid(current), 'Bitte Profil für diesen Standort entsperren.');
  const personal = command.kind === 'request' || command.kind === 'withdraw';
  const actor = actorFor(current)!;
  const device = current.deviceAccess!;
  const operator = current.operator!;
  requireAccess(personal
    ? hasGrant(current, 'service.order') && eligibleLeadershipProfiles(current).some(profile => profile.id === actor.id)
    : canManageLeadership(current), personal ? 'Dieses Profil kann keine Vertretung beantragen.' : 'Nur die Inhaberrolle entscheidet über Vertretungen.');
  requireAccess(typeof key === 'string' && key.trim().length > 0 && key.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(key), 'Gültige Auftragskennung erforderlich.');
  const namespacedKey = `leadership:${key}`;
  const fingerprint = JSON.stringify([actor.id, operator.credentialVersion, device.id, device.deviceId, device.venueId, expectedRevision,
    Object.entries(command).sort(([a], [b]) => a.localeCompare(b))]);
  if (Object.hasOwn(current.applied, namespacedKey)) {
    requireAccess(current.applied[namespacedKey] === fingerprint, 'Diese Kennung gehört zu einem anderen Vertretungsauftrag.');
    return current;
  }
  const visible = leadershipAtVenue(current);
  requireAccess(expectedRevision === visible.revision, 'Der Stand wurde geändert. Bitte die Auswahl erneut öffnen.');
  const state = structuredLeadershipCopy(current);
  delete state.accessError;
  state.leadership ??= { ...emptyLeadership, requests: [], assignments: [] };
  const leader = state.leadership;
  const scope = { venueId: device.venueId, deviceId: device.deviceId, deviceAccessId: device.id };
  const pendingRequest = (id: string) => {
    const request = leader.requests.find(item => item.id === id && item.status === 'pending' &&
      item.venueId === scope.venueId && item.deviceId === scope.deviceId && item.deviceAccessId === scope.deviceAccessId);
    requireAccess(request, 'Der Antrag ist nicht mehr offen.');
    return request;
  };
  if (command.kind === 'request') {
    requireAccess(Object.hasOwn(leadershipDurations, command.duration), 'Bitte eine Dauer auswählen.');
    requireAccess(!visible.requests.some(item => item.staffId === actor.id && item.status === 'pending'), 'Ein Antrag wartet bereits auf Entscheidung.');
    requireAccess(!visible.assignments.some(item => item.staffId === actor.id && assignmentIsOpen(item)), 'Für dein Profil besteht bereits eine Freigabe.');
    const id = serial(state);
    leader.requests.push({ ...scope, id, staffId: actor.id, displayName: actor.name, duration: command.duration, requestedAt: at, status: 'pending' });
    record(state, 'leadership.requested', at, actor.name, id, command.duration, namespacedKey);
  } else if (command.kind === 'withdraw' || command.kind === 'decline') {
    const request = pendingRequest(command.requestId);
    requireAccess(command.kind !== 'withdraw' || request.staffId === actor.id, 'Nur eigene Anträge können zurückgenommen werden.');
    request.status = command.kind === 'withdraw' ? 'withdrawn' : 'declined';
    request.decidedAt = at;
    request.decidedBy = actor.name;
    record(state, `leadership.${request.status}`, at, request.displayName, request.id, at, namespacedKey);
  } else if (command.kind === 'grant') {
    const target = eligibleLeadershipProfiles(state).find(profile => profile.id === command.staffId);
    requireAccess(target && !state.lockedProfiles.includes(target.id), 'Das Profil ist gesperrt oder an diesem Standort nicht verfügbar.');
    const pin = pinCredential(state, target.id);
    requireAccess(pin.state === 'set' && pin.version === command.credentialVersion, 'Zuerst muss die Person eine gültige eigene PIN einrichten. Danach erneut auswählen.');
    requireAccess(!visible.assignments.some(item => item.staffId === target.id && assignmentIsOpen(item)), 'Für dieses Profil ist bereits eine Freigabe geplant oder aktiv.');
    const request = command.requestId ? pendingRequest(command.requestId) : undefined;
    requireAccess(!request || (request.staffId === target.id && request.duration === command.duration), 'Dauer und Person müssen zum Antrag passen.');
    requireAccess(request || !visible.requests.some(item => item.staffId === target.id && item.status === 'pending'), 'Bitte den offenen Antrag zuerst entscheiden.');
    requireAccess(command.duration === 'permanent' || Object.hasOwn(leadershipDurations, command.duration), 'Bitte eine gültige Dauer auswählen.');
    const startsAt = command.startsAt ?? at;
    requireAccess(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(startsAt) && Number.isFinite(Date.parse(startsAt)) && Date.parse(startsAt) >= Date.parse(at), 'Der geplante Beginn muss in der Zukunft liegen.');
    const endsAt = leadershipEnd(startsAt, command.duration);
    if (request) {
      request.status = 'approved';
      request.decidedAt = at;
      request.decidedBy = actor.name;
    }
    const id = serial(state);
    leader.assignments.push({ ...scope, id, staffId: target.id, displayName: target.displayName, startsAt, endsAt,
      status: Date.parse(startsAt) > Date.parse(at) ? 'scheduled' : 'active',
      credentialVersion: pin.version, grantedBy: actor.name, grantedAt: at, ...(request ? { requestId: request.id } : {}) });
    record(state, 'leadership.granted', at, target.displayName, id,
      [startsAt, endsAt ?? 'unbefristet'].join(' → '), namespacedKey);
  } else if (command.kind === 'revoke') {
    const assignment = leader.assignments.find(item => item.id === command.assignmentId && assignmentIsOpen(item) &&
      item.venueId === scope.venueId && item.deviceId === scope.deviceId && item.deviceAccessId === scope.deviceAccessId);
    requireAccess(assignment, 'Diese Freigabe ist nicht mehr aktiv oder geplant.');
    assignment.status = 'revoked';
    assignment.endedAt = at;
    assignment.endedBy = actor.name;
    record(state, 'leadership.revoked', at, assignment.displayName, assignment.id, at, namespacedKey);
  } else {
    throw new Error('Unbekannter Vertretungsauftrag.');
  }
  leader.revision++;
  Object.defineProperty(state.applied, namespacedKey, { value: fingerprint, enumerable: true, writable: true, configurable: true });
  return state;
}
