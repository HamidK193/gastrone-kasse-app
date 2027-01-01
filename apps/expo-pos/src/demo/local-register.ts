import type {
  Action, Board, CheckoutCardPayment, Reply, Request, SharedTable, TestCheckout, TestCheckoutResult, TestReceipt, Ticket, TicketLine,
} from '../../../../packages/shift/live';
import { optionQuote } from '../../../../packages/shift/order-options';
import { allPartiesFinished, applyPartyAction, canCheckoutParty, PartyError, partyFinished, partyLabel, partyTickets, selectedParty } from '../../../../packages/shift/parties';
import { firstTakeaway, takeawayDesk, takeawayLabel } from '../../../../packages/shift/takeaway';
import type { Transport } from '../../../../packages/shift/transport';
import type { ManageCommand, ManageResult, Plan } from './cafe-protocol';
import { TableCards } from './cafe-table-card';
import { initialGroups, products, seedCatalog } from './catalog-seed';
import { demoCard, localCard } from './local-card';
import { maxQuantity, stationName, totalFor } from './shared-order';
import { businessDateFor } from './time';

/** An der Theke gibt es keine Küche, und „Getränke“ heißt dort schon der Bereich. */
const counterGroups: Record<string, string> = { drinks: 'Kaltgetränke', food: 'Gerichte' };

function emptyBoard(at: string, plan?: Plan): Board {
  const groups = initialGroups();
  const date = businessDateFor(at);
  return {
    revision: 0, businessDate: date, venue: 'Café Ufer', events: [],
    control: { date, version: 0, open: true, start: '08:55', end: '18:15', devices: ['Dieses Gerät'] },
    businessTotals: { date, orderCount: 0, orderCents: 0, receiptCount: 0, testRevenueCents: 0 },
    card: demoCard,
    ...(plan ? { plan, catalogRevision: 1 } : { cardCheckout: true, testCheckout: true, tableParties: true, guestCount: true, takeaway: true }), orderOptions: true,
    tables: plan ? [] : [4, 2, 6, 4, 2, 4].map((seats, i) => ({
      id: i + 1, room: i < 4 ? 'Restaurant' : 'Terrasse', seats, version: 0,
      guests: 0, status: 'free', since: null, visitId: null, tickets: [],
    })),
    catalogGroups: groups.map(group => ({
      id: group.id, name: (plan ? counterGroups[group.id] : undefined) ?? group.name, station: group.superGroup === 'Bar' ? 'Bar' : 'Küche',
    })),
    products: seedCatalog(products).map(({ id, name, groupId, cents, detail, modifierGroups, notePresets, revenueGroup }) => ({
      id, name, groupId, cents, detail, modifierGroups, notePresets, station: revenueGroup === 'food' ? 'kueche' : 'bar',
    })),
  };
}

// A single device acts as every station. Only this exercise owns the board and its working copy.
function transition(board: Board, table: SharedTable, action: Action, at: string): SharedTable | undefined {
  switch (action.kind) {
    case 'open':
      if (table.status !== 'free' || !Number.isInteger(action.guests) || action.guests < 1 || action.guests > table.seats) return;
      return { ...table, status: 'open', guests: action.guests, since: at, visitId: 'visit-' + board.revision };
    case 'send': {
      const party = selectedParty(table, action.partyId);
      if (table.status !== 'open' || !party || partyFinished(party) || !action.lines.length) return;
      const queues: Record<Ticket['station'], TicketLine[]> = { bar: [], kueche: [] };
      for (const line of action.lines) {
        const product = board.products.find(p => p.id === line.productId);
        if (!product || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > maxQuantity) return;
        const quote = optionQuote(product, line.options);
        if (!quote) return;
        const labels = line.note ? [...quote.labels, line.note] : quote.labels;
        queues[product.station].push({ ...line, snapshot: { name: product.name, cents: quote.cents, labels } });
      }
      const tickets = [...table.tickets];
      for (const station of ['bar', 'kueche'] as const) {
        const lines = queues[station];
        if (lines.length) tickets.push({ id: station + board.revision, partyId: party.id, status: 'queued', station, lines, at });
      }
      return { ...table, tickets };
    }
    case 'ready':
    case 'recall':
    case 'serve': {
      const ticket = table.tickets.find(t => t.id === action.ticketId);
      if (table.status !== 'open' || ticket?.status !== (action.kind === 'ready' ? 'queued' : 'ready')) return;
      const status = ({ ready: 'ready', recall: 'queued', serve: 'served' } as const)[action.kind];
      return { ...table, tickets: table.tickets.map(t => t === ticket ? { ...t, status } : t) };
    }
    case 'clear':
      if (table.status !== 'open' || !allPartiesFinished(table)) return;
      return { ...table, status: 'cleaning', tickets: [], guests: 0, testReceipt: undefined, parties: undefined };
    case 'clean':
      if (table.status !== 'cleaning') return;
      return { ...table, status: 'free', visitId: null, since: null };
  }
}

export type ExampleSale = Pick<TestCheckout, 'method' | 'serviceMode' | 'tableId'> & {
  receipt: TestReceipt; tickets: Ticket[]; groupName: string;
  /** Nur bei einer Mitnahme: „Mitnehmen 3“. */
  takeaway?: string;
};

export function localRegister(now = () => new Date().toISOString(), plan?: Plan) {
  let board = emptyBoard(now(), plan);
  const actor = 'Demo';
  let sequence = 0;
  const memory = new Map<string, string>();
  const sales: ExampleSale[] = [];
  /** Bisherige Mitnahmen dieser Übung. */
  let orders = 0;
  const replies = new Map<string, NonNullable<Reply['result']>>();
  const payments = new Map<string, TestCheckoutResult>();
  const changes = new Map<string, ManageResult>();
  function commit(table: SharedTable, kind: Action['kind'] | 'checkout', at: string, label: string) {
    const revision = board.revision + 1;
    const event = { id: 'demo-' + revision, tableId: table.id, actor, kind, at, label, revision };
    // Eine Mitnahme steht nur im Stand, solange sie offen ist.
    const kept = kind === 'takeaway' ? [...board.tables, table] : kind === 'pickup' ? board.tables.filter(t => t.id !== table.id) : board.tables;
    const tables = kept.map(t => t.id === table.id ? { ...table, version: t.version + 1 } : t);
    // Count each sent ticket once, even while a paid group is still at the table.
    const tickets = [...sales.flatMap(sale => sale.tickets),
      ...tables.flatMap(t => t.tickets.filter(ticket => !selectedParty(t, ticket.partyId)?.testReceipt))];
    const businessTotals = {
      date: board.businessDate, orderCount: tickets.length, receiptCount: sales.length,
      orderCents: totalFor(tickets.flatMap(ticket => ticket.lines), board.products),
      testRevenueCents: sales.reduce((sum, sale) => sum + sale.receipt.totalCents, 0),
    };
    board = { ...board, revision, tables, businessTotals, events: [...board.events, event] };
  }
  function takeaway({ visitId, lines, name }: Extract<Action, { kind: 'takeaway' }>, at: string) {
    if (!board.takeaway || board.tables.some(t => t.visitId === visitId)) return undefined;
    let id = firstTakeaway;
    while (board.tables.some(t => t.id === id)) id++;
    const number = orders + 1;
    const next = transition(board, { id, label: takeawayLabel(number), room: 'Mitnehmen', seats: 0, version: 0, guests: 0, status: 'open',
      since: at, visitId, tickets: [], takeaway: { number, ...(name ? { name } : {}) } }, { kind: 'send', lines }, at);
    if (next) orders = number;
    return next;
  }
  function apply({ key, tableId, expectedVersion, action }: Request) {
    const table = board.tables.find(t => t.id === tableId && t.version === expectedVersion);
    const at = now();
    if (table?.card && action.kind !== 'ready' && action.kind !== 'serve' && action.kind !== 'recall') return { key, ok: false, message: 'Hier läuft gerade eine Kartenzahlung.' };
    if (board.control?.open && table && (action.kind === 'splitParty' || action.kind === 'addParty' || action.kind === 'closeParty' || action.kind === 'guests')) {
      try {
        const change = applyPartyAction(table, action, () => 'group-' + board.revision);
        // Dieselbe Gästezahl ist kein neuer Stand, die Version bleibt.
        if (change.table !== table) commit(change.table, action.kind, at, change.label);
        return { key, ok: true, message: change.label };
      } catch (error) {
        if (error instanceof PartyError) return { key, ok: false, message: error.message };
        throw error;
      }
    }
    if (action.kind === 'pickup') {
      if (!board.control?.open || !table?.takeaway || !allPartiesFinished(table)) return { key, ok: false, message: 'Bitte zuerst kassieren.' };
      const message = table.label + ' · Abgeholt';
      commit(table, 'pickup', at, message);
      return { key, ok: true, message };
    }
    const next = board.control?.open && (action.kind === 'takeaway' ? tableId === takeawayDesk ? takeaway(action, at) : undefined
      : table && transition(board, table, action, at));
    if (!next) return { key, ok: false, message: action.kind === 'takeaway' ? 'Bitte die Bestellung erneut prüfen.' : 'Bitte den Tisch erneut prüfen.' };
    let message = '';
    if (action.kind === 'send' || action.kind === 'takeaway') {
      const stations = [...new Set(next.tickets.filter(t => t.status === 'queued').map(t => stationName[t.station]))];
      message = 'Bestellung gesendet. Unter „' + stations.join('“ und „') + '“ fertig melden.';
    }
    if (action.kind === 'ready') message = 'Unter „Service“ als serviert markieren.';
    if (action.kind === 'recall') message = 'Der Bon ist wieder offen.';
    if (action.kind === 'serve') {
      const id = next.tickets.find(t => t.id === action.ticketId)?.partyId;
      if (id && canCheckoutParty(next, id)) message = partyLabel(next, id) + ' wurde bedient. Jetzt kassieren.';
    }
    commit(next, action.kind, at, message || action.kind);
    return { key, ok: true, message };
  }
  const transport: Transport = {
    read: key => memory.get(key) ?? null,
    write: (key, value) => { memory.set(key, value); },
    id: () => (++sequence).toString(16).padStart(32, '0'),
    async sync(_role, _token, request) {
      if (!request) return { board, actor };
      const result = replies.get(request.key) ?? apply(request);
      replies.set(request.key, result);
      return { board, actor, result };
    },
  };
  /** Rechnung zu einer Zahlung, mit denselben Prüfungen für Bar und Karte. */
  function bill({ tableId, expectedVersion, visitId, partyId, method, tipCents }: TestCheckout) {
    const table = board.tables.find(t => t.id === tableId && t.version === expectedVersion && t.visitId === visitId);
    const party = table && selectedParty(table, partyId);
    const tickets = table && party ? partyTickets(table, party.id) : [];
    const totalCents = totalFor(tickets.flatMap(t => t.lines), board.products);
    if (!board.control?.open || !table || table.card || !party || !canCheckoutParty(table, party.id) || totalCents == null || !Number.isSafeInteger(tipCents)
      || tipCents < 0 || tipCents > 999999 || (method !== 'bar' && method !== 'karte')) return undefined;
    return { table, party, tickets, totalCents };
  }
  const refusedBill = 'Bitte die Bestellung und die Testzahlung prüfen.';
  async function checkout(command: TestCheckout): Promise<TestCheckoutResult> {
    const { key, tableId, method, tipCents, serviceMode } = command;
    const prior = payments.get(key);
    if (prior) return prior;
    const due = bill(command);
    let result: TestCheckoutResult;
    if (!due) result = { key, ok: false, message: refusedBill };
    else {
      const { table, party, tickets, totalCents } = due;
      const receipt = { number: 'DEMO-' + (sales.length + 1), totalCents, tipCents };
      const groupName = partyLabel(table, party.id);
      sales.unshift({ tableId, method, serviceMode, receipt, tickets, groupName, ...(table.takeaway ? { takeaway: table.label } : {}) });
      const next = table.parties
        ? { ...table, parties: table.parties.map(p => p.id === party.id ? { ...p, testReceipt: receipt } : p) }
        : { ...table, testReceipt: receipt };
      commit(next, 'checkout', now(), (table.takeaway ? table.label : groupName) + ' · ' + receipt.number + ' · ' + method);
      result = { key, ok: true, receipt };
    }
    payments.set(key, result);
    return result;
  }
  let stored: string | null = null;
  /** Kartenzahlung an Tisch und Mitnahme über das simulierte Gerät. Der Versuch hängt am Tisch, bis er entschieden ist. */
  const cards = new TableCards({
    store: { read: () => stored, write: value => { stored = value; }, flush: async () => {} }, id: transport.id,
    line: localCard<TestCheckout, CheckoutCardPayment>({
      check: command => {
        const due = bill(command);
        return due ? due.totalCents + command.tipCents : refusedBill;
      },
      book: checkout,
      changed: ({ key, tableId, partyId }, { state, amountCents }) => {
        const card = state === 'am-geraet' || state === 'unklar' ? { key, state, amountCents, ...(partyId ? { partyId } : {}) } : undefined;
        board = { ...board, revision: board.revision + 1, tables: board.tables.map(t => t.id === tableId ? { ...t, card } : t) };
      },
    }),
  });
  async function manage(command: ManageCommand): Promise<ManageResult> {
    const prior = changes.get(command.key);
    if (prior) return prior;
    const control = board.control;
    const clock = /^(0[5-9]|1\d|2[0-3]):[0-5]\d$/;
    let result: ManageResult;
    if (!control || command.version !== control.version) {
      result = { ok: false, message: 'Bitte die Schicht erneut prüfen.' };
    } else if (command.kind === 'close' && board.tables.some(t => t.status !== 'free')) {
      result = { ok: false, message: 'Bitte zuerst alle Tische freigeben.' };
    } else if (command.kind === 'schedule' && (!clock.test(command.start) || !clock.test(command.end) || command.start >= command.end)) {
      result = { ok: false, message: 'Bitte die Zeiten prüfen.' };
    } else {
      const patch = command.kind === 'schedule' ? { start: command.start, end: command.end } : { open: command.kind === 'open' };
      board = { ...board, revision: board.revision + 1, control: { ...control, ...patch, version: control.version + 1 } };
      result = { ok: true, message: { schedule: 'Beispielzeiten gespeichert.', close: 'Schicht beendet.', open: 'Schicht geöffnet.' }[command.kind] };
    }
    changes.set(command.key, result);
    return result;
  }
  return {
    transport, checkout, checkoutPending: null, cards, sales, manage, now,
    /** Aktueller Schichtstand, mit `patch` als neuer Stand. */
    board: (patch?: Partial<Board>) => {
      if (patch) board = { ...board, ...patch, revision: board.revision + 1 };
      return board;
    },
  };
}
