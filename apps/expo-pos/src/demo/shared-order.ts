import type { Board, Line, Product, SharedTable, Station, TestReceipt, Ticket, TicketLine } from '../../../../packages/shift/live';
import { lineKey, lineName, lineOptions, linePrice } from '../../../../packages/shift/order-options';
import {
  allPartiesFinished, billable, canCheckoutParty, openItems, partPaid, partyFinished, partyTickets, tableParties, unpaid, type OpenItem,
} from '../../../../packages/shift/parties';
import { chargeName } from './cafe-card';
import { placeName } from './place';

export type Workstation = 'service' | Station;
export const stationName = { service: 'Service', kueche: 'Küche', bar: 'Bar' } as const;

export function stationFrom(value: unknown): Workstation | null {
  return value === 'service' || value === 'bar' || value === 'kueche' ? value : null;
}

/** Höchste Menge einer Zeile am Tisch. Der Direktverkauf gibt seine eigene Grenze mit. */
export const maxQuantity = 20;
export function changeQuantity(lines: Line[], selection: string | Line, delta: -1 | 1, limit = maxQuantity): Line[] {
  const target = typeof selection === 'string' ? { productId: selection, quantity: 1 } : selection;
  const key = lineKey(target);
  const current = lines.find(line => lineKey(line) === key);
  if (!current) return delta === 1 ? [...lines, { ...target, quantity: 1 }] : lines;
  const quantity = current.quantity + delta;
  if (quantity > limit) return lines;
  if (quantity <= 0) return lines.filter(line => line !== current);
  return lines.map(line => line === current ? { ...line, quantity } : line);
}

// An edit moves the whole quantity. Never truncate a merged line to the limit.
export function configureLine(lines: Line[], next: Line, original?: Line, limit = maxQuantity): Line[] | null {
  const source = original && lines.find(line => lineKey(line) === lineKey(original));
  if (original && (!source || source.quantity !== original.quantity)) return null;
  const target = lines.find(line => line !== source && lineKey(line) === lineKey(next));
  const quantity = (source?.quantity ?? 1) + (target?.quantity ?? 0);
  if (quantity > limit) return null;
  const result = { ...next, quantity };
  if (!source && !target) return [...lines, result];
  if (!target) return lines.map(line => line === source ? result : line);
  return lines.filter(line => line !== source).map(line => line === target ? result : line);
}

/** „1× Käsekuchen, 2× Cappuccino (Hafer), +3“. Der erste Artikel steht immer ganz da, `limit` zählt Zeichen. */
export function articleSummary(lines: TicketLine[], products: Product[], limit = Infinity) {
  const extras = lines.map(line => lineOptions(line, products));
  const article = (index: number, labels = extras[index]) =>
    `${lines[index].quantity}×\u00a0${lineName(lines[index], products)}${labels.length ? ` (${labels.join(', ')})` : ''}`;
  const articles = lines.map((_, index) => article(index));
  let text = articles[0] ?? '';
  // Eine lange Auswahl endet mit „…“, damit die Zahl der übrigen Artikel sichtbar bleibt.
  const room = limit - (lines.length > 1 ? 4 : 0);
  for (let kept = (extras[0]?.length ?? 0) - 1; text.length > room && kept >= 0; kept--) text = article(0, [...extras[0].slice(0, kept), '…']);
  for (let index = 1; index < articles.length; index++) {
    const next = `${text}, ${articles[index]}`;
    const rest = articles.length - index;
    if (next.length + (rest > 1 ? 4 : 0) > limit) return `${text}, +${rest}`;
    text = next;
  }
  return text;
}

export function totalFor(lines: TicketLine[], products: Product[]) {
  let total = 0;
  for (const line of lines) {
    const price = linePrice(line, products);
    if (price === null) return null;
    total += price * line.quantity;
  }
  return total;
}

/** Zeilen mit der noch nicht bezahlten Menge. Ohne Teilzahlungen sind es die bestellten. */
export const openLines = (lines: TicketLine[]) => lines.flatMap(line =>
  !line.paid ? [line] : unpaid(line) > 0 ? [{ ...line, quantity: unpaid(line) }] : []);

/** Offener Betrag. Was Teilzahlungen schon beglichen haben, zählt nicht mehr mit. */
export const openFor = (lines: TicketLine[], products: Product[]) => totalFor(openLines(lines), products);

/** Schon bezahlter Betrag aus Teilzahlungen, ohne Trinkgeld. */
export const paidFor = (receipts: TestReceipt[] = []) => receipts.reduce((sum, receipt) => sum + receipt.totalCents, 0);

/** Die Gruppe lässt sich abschließend kassieren: Alle Bons sind serviert, zum Mitnehmen auch vorher. Nach Teilzahlungen geht es um den Rest. */
export function payable(table: SharedTable, partyId: string) {
  return canCheckoutParty(table, partyId) || (partPaid(table, partyId) && openItems(table, partyId).length > 0
    && partyTickets(table, partyId).every(ticket => billable(table, ticket)));
}

/**
 * Einzelne Stücke lassen sich kassieren und danach bliebe etwas offen. Nach der ersten Teilzahlung gilt das bis zum letzten Stück.
 * Bons in Arbeit zählen als offen, wählbar sind sie am Tisch erst nach dem Servieren.
 */
export function splittable(table: SharedTable, board: Board, partyId = table.visitId) {
  if (!board.splitPayment || !partyId || !openItems(table, partyId).length) return false;
  const open = partyTickets(table, partyId).flatMap(ticket => ticket.lines).reduce((sum, line) => sum + unpaid(line), 0);
  return open > 1 || partPaid(table, partyId);
}

/** Dieselbe Position mit derselben offenen Menge zum selben Preis. */
export const itemStamp = ({ ticketId, lineIndex, quantity, line }: OpenItem, board: Board) =>
  JSON.stringify([ticketId, lineIndex, quantity, line.productId, linePrice(line, board.products)]);

export function checkoutRequired(board?: Board) {
  return !!(board?.requiresCheckout || board?.testCheckout);
}

// A station filter never limits a bill. Physical cleanup always concerns the entire visit. A takeaway has none, it ends with „Abgeholt“.
export function settlement(table: SharedTable, board?: Board, confirmed?: TestReceipt, partyId?: string) {
  if (board?.tableParties && table.status === 'open') {
    const parties = tableParties(table);
    const current = parties.find(p => p.id === partyId);
    const receipt = current?.testReceipt ?? confirmed;
    const due = !!current && !receipt && payable(table, current.id);
    return { receipt, due, canClear: !table.takeaway && allPartiesFinished(table) && table.tickets.every(t => t.status === 'served') };
  }
  const receipt = table.testReceipt ?? confirmed;
  const ready = table.status === 'open' && table.tickets.every(ticket => billable(table, ticket));
  const required = checkoutRequired(board) && table.tickets.length > 0;
  return { receipt, due: ready && required && !receipt, canClear: !table.takeaway && ready && (!required || !!receipt) };
}

export function canClear(table: SharedTable, draft: Line[], board?: Board, confirmed?: TestReceipt) {
  return !draft.length && settlement(table, board, confirmed).canClear;
}

export function sameVisit(selected: SharedTable, current: SharedTable) {
  return selected.id === current.id && selected.visitId === current.visitId &&
    (selected.visitId !== null || selected.version === current.version);
}

/** Der Tisch zu einem Besuch, auch wenn er inzwischen umgezogen ist. */
export function currentTable(selected: SharedTable, tables: SharedTable[]) {
  return tables.find(table => sameVisit(selected, table))
    ?? (selected.visitId ? tables.find(table => table.visitId === selected.visitId) : undefined);
}

export function tableState(table: SharedTable, board?: Board, confirmed?: TestReceipt) {
  if (table.status === 'cleaning') return { label: 'Reinigen', tone: 'attention', rank: 2 } as const;
  if (table.status === 'seated') return { label: 'Übernehmen', tone: 'attention', rank: 1 } as const;
  if (table.status === 'free') return { label: 'Frei', tone: 'neutral', rank: 4 } as const;
  if (table.tickets.some(t => t.status === 'ready')) return { label: 'Servieren', tone: 'positive', rank: 0 } as const;
  if (table.card) return { label: chargeName(table.card), tone: 'accent', rank: 3, amount: table.card.amountCents } as const;
  if (board?.tableParties) {
    if (allPartiesFinished(table)) return { label: 'Abräumen', tone: 'positive', rank: 2 } as const;
    const due = tableParties(table).filter(p => !partyFinished(p) && payable(table, p.id));
    if (due.length) return {
      label: 'Kassieren', tone: 'attention', rank: 1,
      amount: openFor(due.flatMap(p => partyTickets(table, p.id).flatMap(t => t.lines)), board.products),
    } as const;
    return { label: 'Offen', tone: 'accent', rank: 3 } as const;
  }
  const state = settlement(table, board, confirmed);
  if (state.due && board) return {
    label: 'Kassieren', tone: 'attention', rank: 1, amount: openFor(table.tickets.flatMap(t => t.lines), board.products),
  } as const;
  if (state.receipt && state.canClear) return { label: 'Abräumen', tone: 'positive', rank: 2 } as const;
  return { label: 'Offen', tone: 'accent', rank: 3 } as const;
}

export type SortMode = 'Nummer' | 'Aufgabe' | 'Frei zuerst';
const byNumber = new Intl.Collator('de-DE', { numeric: true });

function normalized(text: string) {
  return text.toLocaleLowerCase('de-DE').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').trim();
}

export function matchesSearch(text: string, query: string) {
  const words = normalized(text);
  return normalized(query).split(/\s+/).every(term => words.includes(term));
}

export function sortedTables(tables: SharedTable[], sort: SortMode, query = '', board?: Board) {
  const rank = (t: SharedTable) => sort === 'Nummer' ? 0
    : sort === 'Aufgabe' ? tableState(t, board).rank : Number(t.status !== 'free');
  const term = query.trim();
  const visible = term
    ? tables.filter(t => String(t.id) === term || matchesSearch(`${placeName(t)} ${t.room}`, term))
    : [...tables];
  return visible.sort((a, b) => rank(a) - rank(b)
    || Number(a.room === 'Terrasse') - Number(b.room === 'Terrasse')
    || byNumber.compare(placeName(a), placeName(b))
    || a.id - b.id);
}

export function stationTickets(tables: SharedTable[], station: Station, status: 'queued' | 'ready') {
  return tables.flatMap(table => table.tickets
    .filter(ticket => ticket.station === station && ticket.status === status)
    .map(ticket => ({ table, ticket })))
    .sort((a, b) => a.ticket.at.localeCompare(b.ticket.at));
}

/** Servierbereite Bons aller Stationen, der am längsten fertige zuerst. */
export function readyTickets(tables: SharedTable[]) {
  return tables.flatMap(table => table.status === 'open'
    ? table.tickets.filter(ticket => ticket.status === 'ready').map(ticket => ({ table, ticket })) : [])
    .sort((a, b) => (a.ticket.readyBy?.at ?? a.ticket.at).localeCompare(b.ticket.readyBy?.at ?? b.ticket.at));
}

export function timeOf(ticket: Pick<Ticket, 'at'>) {
  return new Date(ticket.at).toLocaleTimeString('de-DE', {
    timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit',
  });
}
