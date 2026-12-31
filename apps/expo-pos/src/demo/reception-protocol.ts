import { previewOrigin } from '../../../../packages/shift/preview';
import { activePeriod, canServe, initialReceptionTables, receptionCapacity } from './model';
import type { ReceptionTable, Session } from './model';
import type { DemoSessionStore } from './session-store';
import { berlinParts } from './time';

export const posOrigin = previewOrigin(8083);
export const receptionOrigin = previewOrigin(5176);
const channel = 'gastrone.pos.v1';
const venueId = 'demo-venue-mitte';
const envelope = { channel, venueId } as const;

export type Offer = {
  type: 'offer'; session: string; key: string; visitId: string; tableIds: number[]; guests: number; date: string;
};
type Result = { status: 'pending' | 'rejected' | 'closed'; reason?: string } | { status: 'accepted' | 'cleaning'; partyId: string };
type Transaction = { offer: Offer; result: Result };
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function readReceptionMessage(data: unknown): { type: 'ping'; tables?: ReceptionTable[] } | Offer | null {
  if (typeof data !== 'object' || data === null) return null;
  const item = data as Record<string, unknown>;
  if (item.channel !== channel || item.venueId !== venueId) return null;
  if (item.type === 'ping') {
    if (item.tables === undefined) return { type: 'ping' };
    if (!Array.isArray(item.tables) || item.tables.length > 99) return null;
    const tables: ReceptionTable[] = [];
    const ids = new Set<number>();
    for (const table of item.tables) {
      if (!table || typeof table !== 'object') return null;
      const { id, seats, room } = table;
      if (!Number.isInteger(id) || id < 1 || id > 99 || ids.has(id) ||
          !Number.isInteger(seats) || seats < 1 || seats > 8 ||
          (room !== 'Gastraum' && room !== 'Wintergarten')) return null;
      ids.add(id);
      tables.push({ id, seats, room });
    }
    return { type: 'ping', tables };
  }
  const { session, key, visitId, tableIds, guests, date } = item;
  if (item.type !== 'offer' || typeof session !== 'string' || !uuid.test(session) ||
      typeof key !== 'string' || !uuid.test(key) ||
      typeof visitId !== 'string' || !/^[A-Z0-9-]{1,24}$/.test(visitId) ||
      !Array.isArray(tableIds) || tableIds.length < 1 || tableIds.length > 2 ||
      !tableIds.every(id => Number.isInteger(id) && id >= 1 && id <= 99) ||
      typeof guests !== 'number' || !Number.isInteger(guests) || guests < 1 || guests > 12 ||
      typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return { type: 'offer', session, key, visitId, tableIds: [...tableIds].sort((a, b) => a - b), guests, date };
}

export function canReviewReception(pathname: string, session: Session | null) {
  return pathname === '/tables' && !!session?.receptionOnly && session.deviceAccess?.venueId === venueId &&
    canServe(session) && activePeriod(session)?.status === 'open';
}

export class ReceptionTransfer {
  private readonly transactions = new Map<string, Transaction>();
  pending: Offer | undefined;
  private layout = initialReceptionTables;

  constructor(
    readonly id: string,
    private readonly store: DemoSessionStore,
    private readonly now: () => string,
  ) {}

  get onDuty() {
    const session = this.store.session;
    return session?.deviceAccess?.venueId === venueId &&
      canServe(session) && activePeriod(session)?.status === 'open';
  }

  get shouldWarnBeforeUnload() {
    return !!this.pending || [...this.transactions.values()].some(t => t.result.status === 'accepted' && !this.isClosed(t.offer));
  }

  private isClosed(offer: Offer) {
    const session = this.store.session;
    const visit = session?.receptionVisits?.[offer.visitId];
    return !!visit && !session?.tables.some(t => t.id === visit.tableId && t.parties.some(p => p.id === visit.partyId));
  }

  private response(key: string, result: Result) {
    return { ...envelope, type: 'result' as const, session: this.id, key, ...result };
  }

  private complete(offer: Offer, result: Result) {
    if (this.pending?.key === offer.key) this.pending = undefined;
    this.transactions.set(offer.key, { offer, result });
    return this.response(offer.key, result);
  }

  receive(message: ReturnType<typeof readReceptionMessage>) {
    if (!message) return undefined;
    if (message.type === 'ping') {
      if (message.tables) this.layout = message.tables;
      this.store.syncReceptionLayout(this.layout);
      return { ...envelope, type: 'ready' as const, session: this.id, onDuty: this.onDuty };
    }
    if (message.session !== this.id) return undefined;
    const existing = this.transactions.get(message.key);
    if (existing) {
      if (JSON.stringify(existing.offer) !== JSON.stringify(message)) {
        return this.response(message.key, { status: 'rejected', reason: 'Diese Übergabekennung gehört zu einem anderen Auftrag.' });
      }
      const result = existing.result;
      if (result.status !== 'accepted') return this.response(message.key, result);
      if (this.isClosed(message)) return this.response(message.key, { status: 'closed' });
      const session = this.store.session;
      const visit = session?.receptionVisits?.[message.visitId];
      const table = session?.tables.find(t => t.id === message.tableIds[0]);
      if (session?.receptionOnly && visit?.tableId === table?.id && visit?.partyId === result.partyId &&
          table?.status === 'clean' && table.receptionReference === message.visitId &&
          table.parties.some(p => p.id === result.partyId)) {
        return this.response(message.key, { status: 'cleaning', partyId: result.partyId });
      }
      return this.response(message.key, result);
    }
    const reason = this.ineligible(message) ?? (this.pending && 'Eine andere Übergabe wartet auf Bestätigung.');
    if (reason) return this.complete(message, { status: 'rejected', reason });
    this.pending = message;
    const result = { status: 'pending' as const };
    this.transactions.set(message.key, { offer: message, result });
    return this.response(message.key, result);
  }

  private ineligible(offer: Offer) {
    if (offer.date !== berlinParts(this.now()).date) return 'Nur Besuche des heutigen Berliner Tages können übernommen werden.';
    if (offer.guests > receptionCapacity(offer.tableIds, id => this.layout.find(t => t.id === id)?.seats ?? 0)) return 'Die Gruppe passt nicht an diese Tischkombination.';
    if (Object.hasOwn(this.store.session?.receptionVisits ?? {}, offer.visitId)) return 'Diese Gruppe wurde bereits übernommen.';
    if (this.store.session?.tables.some(t => offer.tableIds.includes(t.id) && t.status !== 'free')) return 'Ein ausgewählter Tisch ist in der Kasse belegt.';
  }

  decide(offer: Offer, accept: boolean) {
    if (this.pending !== offer) return undefined;
    if (!accept) return this.complete(offer, { status: 'rejected', reason: 'In der Kasse abgelehnt.' });
    if (!this.onDuty) throw new Error('Beginne deinen Dienst, um die Gruppe zu übernehmen.');
    const reason = this.ineligible(offer);
    if (reason) return this.complete(offer, { status: 'rejected', reason });
    const { tableIds, visitId, guests, key } = offer;
    this.store.act({
      type: 'acceptReception', tableId: tableIds[0], tableIds, reference: visitId, guests, key: `reception:${key}`,
    }, this.store.session?.id);
    const partyId = this.store.session!.receptionVisits![visitId].partyId;
    return this.complete(offer, { status: 'accepted', partyId });
  }
}
