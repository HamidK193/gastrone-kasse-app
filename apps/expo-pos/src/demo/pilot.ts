import { readPilot, type PilotProfile } from '../../../../packages/shift/pilot';
import { previewMode } from '../../../../packages/shift/preview';
import type { ProductGroup } from './catalog-admin';
import { createDeviceState } from './devices/model';
import { identityFixture as demo } from './identity-fixture';
import type { Product, Table } from './model';
import { COUNTER_ID_BASE } from './place';

// One document, one venue. A reset makes a fresh session from the same revision.
export const pilot = readPilot();
export const maxRoomTableNumber = pilot ? COUNTER_ID_BASE - 1 : 99;

function trainingIdentity({ id, name, city }: PilotProfile) {
  const organizationId = id + ':training';
  const principalId = id + ':terminal';
  return {
    ...demo,
    organization: { id: organizationId, name },
    venues: [{ ...demo.venues[0], organizationId, id, name, city }],
    foreignVenueIdsForNegativeTests: [],
    devices: [{ id: id + ':device', venueId: id, label: 'Testkasse' }],
    registers: [{ id: id + ':register', venueId: id, label: 'Testkasse' }],
    principals: [{
      ...demo.principals[0], id: principalId, venueId: id, label: name, login: 'training@example.invalid',
    }],
    memberships: [{
      ...demo.memberships[0], id: id + ':membership', principalId, organizationId, venueIds: [id],
    }],
    staffProfiles: demo.staffProfiles.map(person => ({ ...person, venueIds: [id] })),
    externalAccess: [],
    // Partner sessions follow the real Berlin clock and can be rehearsed before opening.
    servicePeriodPolicy: {
      ...demo.servicePeriodPolicy, venueId: id,
      autoStartLocal: previewMode() ? '00:00' : demo.servicePeriodPolicy.autoStartLocal,
    },
  };
}

export const identityFixture = pilot ? trainingIdentity(pilot) : demo;

export function trainingData(profile: PilotProfile) {
  const productGroups: ProductGroup[] = profile.groups.map(({ id, name, station }) => ({
    id, name, superGroup: station, revenueGroup: station === 'Bar' ? 'drinks' : 'food', version: 1,
  }));
  const catalog: Product[] = profile.items.map(item => {
    const group = productGroups.find(g => g.id === item.groupId);
    if (!group) throw new Error('Warengruppe fehlt für ' + item.name);
    return {
      ...item, group: group.name, revenueGroup: group.revenueGroup, version: 1,
      modifierGroups: item.modifierGroups.map(g => ({ ...g, options: g.options.map(o => ({ ...o })) })),
      notePresets: [...item.notePresets],
    };
  });
  const ids = new Set<number>();
  const tables: Table[] = profile.tables.map(({ id, label, area, seats }) => {
    if (!Number.isInteger(id) || id < 1 || id >= COUNTER_ID_BASE || ids.has(id)) {
      throw new Error('Tischnummer im Pilotprofil prüfen.');
    }
    ids.add(id);
    return { id, label, area, seats, parties: [], version: 0, guests: 0, status: 'free', minutes: 0, units: [], clearCycle: 0 };
  });
  const devices = createDeviceState();
  devices.template = { ...devices.template, name: profile.name, address: profile.address, logo: false };
  return { catalog, productGroups, favorites: [...profile.favorites], tables, devices };
}
