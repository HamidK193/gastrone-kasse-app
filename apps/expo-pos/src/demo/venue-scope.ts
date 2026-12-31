// Pure authorization policy. Roles never widen the account's venue scope.
export type VenuePrincipal = {
  id: string;
  accessMode: 'singleVenue' | 'multiVenue';
  venueId?: string;
  venueIds?: readonly string[];
  accessGrants: readonly string[];
};
export type VenueMembership = { principalId: string; organizationId: string; venueIds: readonly string[]; status: string };
type VenueScope = {
  principal?: VenuePrincipal;
  organizationId: string;
  memberships: readonly VenueMembership[];
  device?: { venueId: string };
  knownVenueIds: readonly string[];
  // Only explicit, separately approved multi-device capability may supply this.
  // The live demo adapter never supplies it; tests exercise that future policy.
  deviceAllowedVenueIds?: readonly string[];
};
export function authorizedVenueIds(scope: VenueScope): string[] {
  const { principal, device } = scope;
  if (!principal || !device) return [];
  const accountIds = principal.accessMode === 'singleVenue'
    ? principal.venueId ? [principal.venueId] : []
    : principal.accessMode === 'multiVenue' && principal.accessGrants.includes('venues.select') ? principal.venueIds ?? [] : [];
  const memberships = scope.memberships.filter(m => m.principalId === principal.id && m.organizationId === scope.organizationId && m.status === 'active');
  const deviceIds = scope.deviceAllowedVenueIds ?? [device.venueId];
  return [...new Set(accountIds)].filter(id => scope.knownVenueIds.includes(id) && deviceIds.includes(id) && memberships.some(m => m.venueIds.includes(id)));
}
