import type { CheckoutItem, PartyAction, SharedTable, TableParty, Ticket, TicketLine } from './types';

export function tableParties(table: SharedTable): TableParty[] {
  if (table.parties) return table.parties;
  if (!table.visitId) return [];
  return [{ id: table.visitId, guests: table.guests, ...(table.testReceipt ? { testReceipt: table.testReceipt } : {}),
    ...(table.partReceipts ? { partReceipts: table.partReceipts } : {}) }];
}

export function partyTickets(table: SharedTable, partyId: string) {
  return table.tickets.filter(ticket => (ticket.partyId ?? table.visitId) === partyId);
}

export function partyLabel(table: SharedTable, partyId: string) {
  const index = tableParties(table).findIndex(party => party.id === partyId);
  return index < 0 ? 'Gruppe' : 'Gruppe ' + (index + 1);
}

export function partyFinished(party: TableParty) {
  return Boolean(party.closed || party.testReceipt);
}

export function allPartiesFinished(table: SharedTable) {
  const parties = tableParties(table);
  return parties.length > 0 && parties.every(partyFinished);
}

export function selectedParty(table: SharedTable, partyId?: string) {
  const parties = tableParties(table);
  return partyId === undefined && parties.length === 1 ? parties[0] : parties.find(party => party.id === partyId);
}

/** Am Tisch erst nach dem Servieren. Zum Mitnehmen wird oft schon beim Bestellen bezahlt. */
export const billable = (table: SharedTable, ticket: Ticket) => !!table.takeaway || ticket.status === 'served';

export function canCheckoutParty(table: SharedTable, partyId: string) {
  const party = selectedParty(table, partyId);
  if (table.status !== 'open' || !party || partyFinished(party)) return false;
  const tickets = partyTickets(table, party.id);
  return !party.partReceipts?.length && tickets.length > 0 && tickets.every(ticket => billable(table, ticket));
}

/** Noch nicht kassierte Menge einer Bonzeile. */
export const unpaid = (line: TicketLine) => line.quantity - (line.paid ?? 0);

/** Von diesem Bon ist mindestens ein Stück bezahlt. */
export const partlyPaid = (ticket: Ticket) => ticket.lines.some(line => line.paid);

export type OpenItem = CheckoutItem & { line: TicketLine };
/** Offene Positionen, die sich jetzt kassieren lassen, in der Reihenfolge der Bons. */
export function openItems(table: SharedTable, partyId: string): OpenItem[] {
  const party = selectedParty(table, partyId);
  if (table.status !== 'open' || !party || partyFinished(party)) return [];
  return partyTickets(table, party.id).filter(ticket => billable(table, ticket)).flatMap(ticket =>
    ticket.lines.flatMap((line, lineIndex) => unpaid(line) > 0
      ? [{ ticketId: ticket.id, lineIndex, quantity: unpaid(line), line }] : []));
}

/** Nach einer Teilzahlung lässt sich nur noch mit Positionen kassieren. */
export function partPaid(table: SharedTable, partyId: string) {
  return Boolean(selectedParty(table, partyId)?.partReceipts?.length);
}

export class PartyError extends Error {}

export function applyPartyAction(table: SharedTable, action: PartyAction, newId: () => string) {
  if (table.status !== 'open' || !table.visitId || allPartiesFinished(table)) {
    throw new PartyError('Bitte zuerst einen offenen Tisch wählen.');
  }
  if (table.takeaway) throw new PartyError('Eine Bestellung zum Mitnehmen hat keine Gruppen und keine Gästezahl.');
  const parties = tableParties(table).map(party => ({ ...party }));
  const next = { ...table, parties, version: table.version + 1 };
  // Belege von vor der Aufteilung gehören ab jetzt der ursprünglichen Gruppe, nicht mehr dem Tisch.
  delete next.partReceipts;
  const checkedGuests = (guests: number, max: number) => {
    if (!Number.isSafeInteger(guests) || guests < 1 || guests > max) {
      throw new PartyError('Die Gästezahl passt nicht zur Gruppe oder zu den freien Plätzen.');
    }
    return guests;
  };
  if (action.kind === 'addParty') {
    const guests = checkedGuests(action.guests, table.seats - table.guests);
    const id = newId();
    parties.push({ id, guests });
    next.guests += guests;
    return { table: next, label: partyLabel(next, id) + ' hinzugefügt' };
  }
  const party = parties.find(row => row.id === action.partyId);
  if (!party || partyFinished(party)) throw new PartyError('Diese Gruppe ist nicht mehr offen.');
  if (action.kind === 'closeParty') {
    if (partyTickets(table, party.id).length) throw new PartyError('Bitte zuerst die Gruppe kassieren.');
    party.closed = true;
    return { table: next, label: partyLabel(next, party.id) + ' ohne Bestellung abgeschlossen' };
  }
  if (action.kind === 'guests') {
    const before = party.guests;
    const guests = checkedGuests(action.guests, table.seats - table.guests + before);
    const label = (parties.length > 1 ? partyLabel(table, party.id) + ' · ' : '') + 'Gästezahl ' + before;
    // Die gleiche Zahl ist kein neuer Stand: Die Version bleibt, damit kein anderes Gerät grundlos neu prüfen muss.
    if (guests === before) return { table, label: label + ' unverändert' };
    party.guests = guests;
    // Ohne aufgeteilte Gruppen entsteht auch hier keine, sonst hießen spätere Bons und Belege „Gruppe 1“.
    return { table: { ...table, guests: table.guests - before + guests, ...(table.parties ? { parties } : {}),
      version: table.version + 1 }, label: label + ' auf ' + guests };
  }
  const guests = checkedGuests(action.guests, party.guests - 1);
  const id = newId();
  party.guests -= guests;
  parties.push({ id, guests });
  return { table: next, label: partyLabel(next, party.id) + ' aufgeteilt · ' + partyLabel(next, id) + ' angelegt' };
}
