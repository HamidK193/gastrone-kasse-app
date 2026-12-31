import { SOLD_OUT_GRANT } from './availability';
import type { Session } from './model';
import { pinCredential } from './pin-verifier';

export const leadershipDurations = { '12h': 12, '24h': 24, '7d': 168 } as const;
export type LeadershipDuration = keyof typeof leadershipDurations;
export const leadershipRights = { open: 'service.period.open', close: 'service.period.close', print: 'service.stationPrint.manage', clean: 'service.clean.confirm' } as const;
export function leadershipEnd(startsAt: string, duration: LeadershipDuration | 'permanent') {
  return duration === 'permanent' ? null :
    new Date(Date.parse(startsAt) + leadershipDurations[duration] * 3600000).toISOString();
}
export const leadershipGrants: readonly string[] = [...Object.values(leadershipRights), SOLD_OUT_GRANT];

type AssignmentStatus = 'scheduled' | 'active' | 'expired' | 'revoked' | 'invalidated';
export type LeadershipAssignment = {
  id: string; staffId: string; displayName: string; venueId: string; deviceId: string; deviceAccessId: string;
  credentialVersion: number; startsAt: string; endsAt: string | null;
  grantedAt: string; grantedBy: string; requestId?: string; status: AssignmentStatus; endedAt?: string; endedBy?: string;
};
export type LeadershipRequest = {
  id: string; staffId: string; displayName: string; venueId: string; deviceId: string; deviceAccessId: string;
  duration: LeadershipDuration; requestedAt: string;
  status: 'pending' | 'approved' | 'declined' | 'withdrawn'; decidedAt?: string; decidedBy?: string;
};
export type Leadership = { revision: number; requests: LeadershipRequest[]; assignments: LeadershipAssignment[] };
export const emptyLeadership: Readonly<Leadership> = { revision: 0, requests: [], assignments: [] };

export const assignmentIsOpen = (assignment: LeadershipAssignment) => assignment.status === 'active' || assignment.status === 'scheduled';

export function leadershipAtVenue(s: Session) {
  const valid = (item: { venueId: string; deviceId: string; deviceAccessId: string }) =>
    item.venueId === s.deviceAccess?.venueId && item.deviceId === s.deviceAccess?.deviceId &&
    item.deviceAccessId === s.deviceAccess?.id;
  return { revision: s.leadership?.revision ?? 0,
    requests: s.leadership?.requests.filter(valid) ?? [],
    assignments: s.leadership?.assignments.filter(valid) ?? [] };
}

export function nextLeadershipBoundary(s: Session | null) {
  if (!s?.leadership) return undefined;
  return leadershipAtVenue(s).assignments.flatMap(assignment => {
    if (assignment.status === 'scheduled') return [Date.parse(assignment.startsAt)];
    if (assignment.status === 'active' && assignment.endsAt) return [Date.parse(assignment.endsAt)];
    return [];
  }).sort((a, b) => a - b)[0];
}

export function operationalDelegation(s: Session) {
  const operator = s.operator;
  if (!operator) return undefined;
  const pin = pinCredential(s, operator.staffProfileId);
  return leadershipAtVenue(s).assignments.find(grant => grant.staffId === operator.staffProfileId &&
    grant.status === 'active' && pin.state === 'set' && grant.credentialVersion === pin.version &&
    grant.credentialVersion === operator.credentialVersion);
}
