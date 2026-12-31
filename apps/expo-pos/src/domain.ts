export const catalog = [
  { id: 'bowl', name: 'Avocado Bowl', cents: 1490, station: 'Küche', category: 'Speisen', available: true },
  { id: 'latte', name: 'Latte', cents: 400, station: 'Theke', category: 'Getränke', available: true },
] as const;
export type ProductId = string;
export type Product = { id: string; name: string; cents: number; station: string; category: string; available: boolean };
export type Unit = { id: string; product: ProductId; name: string; station: string; cents: number; seat: number; note: string };
export type DraftLine = { product: ProductId; name: string; cents: number; station: string; quantity: number; seat: number; note: string };
export type Order = { id: string; lines: DraftLine[]; status: 'unknown' | 'confirmed' };
export type Payment = { id: string; units: string[]; cents: number; tip: number; received: number; method: 'cash' | 'card' | 'no-charge'; status: 'unknown' | 'confirmed' | 'declined' };
export type Ticket = { id: string; product: ProductId; name: string; station: string; quantity: number; note: string; status: 'working' | 'ready' | 'collected' | 'served' };
export type Table = { id: number; guests: number; presence: 'present' | 'dirty' | 'free'; arrival: string | null; units: Unit[]; draft: DraftLine[]; orders: Order[]; payments: Payment[]; tickets: Ticket[]; contactAt: string | null };
export type Audit = { id: string; type: string; actor: string; role: 'Service' | 'Leitung'; deviceId: string; at: string; timeZone: 'Europe/Berlin'; businessDate: string; tableId?: number; detail: string };
export type State = { schema: 2; catalog: Product[]; catalogRevision: number | null; deviceId: string; businessDate: string; tables: Table[]; audit: Audit[]; shift: { status: 'idle' | 'working' | 'paused' | 'ended'; startedAt: string | null; endedAt: string | null; pauses: { start: string; end: string | null }[] }; cashClosed: boolean };
export type Context = { id: string; at: string; actor: string; role: 'Service' | 'Leitung'; online: boolean };
export type Command =
  | { type: 'draft'; tableId: number; product: ProductId; delta: number; seat: number; note: string }
  | { type: 'orderStart'; tableId: number }
  | { type: 'orderResolve'; tableId: number; orderId: string }
  | { type: 'paymentStart'; tableId: number; unitIds: string[]; method: 'cash' | 'card'; tip: number; received: number }
  | { type: 'checkoutNoCharge'; tableId: number; unitIds: string[] }
  | { type: 'paymentResolve'; tableId: number; paymentId: string; result: 'confirmed' | 'declined' | 'unknown' }
  | { type: 'production'; tableId: number; ticketId: string; next: Ticket['status'] }
  | { type: 'contact' | 'depart' | 'clean'; tableId: number }
  | { type: 'seat'; tableId: number; guests: number }
  | { type: 'workStart' | 'pauseStart' | 'pauseEnd' | 'workEnd' | 'cashClose' }
  | { type: 'receipt'; tableId: number; detail: string };
export type CatalogCommand = { type: 'catalogImport'; products: Product[]; sourceRevision: number };

export function money(cents: number) { return `${cents < 0 ? '−' : ''}${Math.floor(Math.abs(cents) / 100)},${String(Math.abs(cents) % 100).padStart(2, '0')} €`; }
export function parseMoney(text: string): number {
  const value = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{0,2})?$/.test(value)) throw new Error('Betrag bitte als Euro mit höchstens zwei Nachkommastellen eingeben.');
  const [euros, cents = ''] = value.split('.');
  return Number(euros) * 100 + Number(cents.padEnd(2, '0'));
}
export function splitCents(cents: number, people: number) {
  if (!Number.isSafeInteger(cents) || cents < 0 || !Number.isInteger(people) || people < 1) throw new Error('Ungültige Aufteilung.');
  return Array.from({ length: people }, (_, i) => Math.floor(cents / people) + (i < cents % people ? 1 : 0));
}
export const sum = (units: Unit[]) => units.reduce((n, u) => n + u.cents, 0);
export const total = (t: Table) => sum(t.units);
export const paid = (t: Table) => t.payments.filter(p => p.status === 'confirmed').reduce((n, p) => n + p.cents, 0);
export const pending = (t: Table) => t.payments.filter(p => p.status === 'unknown').reduce((n, p) => n + p.cents, 0);
export const open = (t: Table) => total(t) - paid(t);
export const availableUnits = (t: Table) => t.units.filter(u => !t.payments.some(p => p.status !== 'declined' && p.units.includes(u.id)));
export const hasUnknownPayment = (t: Table) => t.payments.some(p => p.status === 'unknown');
export const isSettled = (t: Table) => !hasUnknownPayment(t) && availableUnits(t).length === 0 && open(t) === 0;
export const hasReceipt = (t: Table) => t.payments.some(p => p.status === 'confirmed');
export const draftTotal = (t: Table, _products: readonly Product[] = catalog) => t.draft.reduce((n, l) => n + l.cents * l.quantity, 0);
function require(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
function addOrder(t: Table, order: Order, products: Product[]) {
  order.lines.forEach((l, i) => {
    const product = l;
    for (let j = 0; j < l.quantity; j++) t.units.push({ id: `${order.id}/${i}/${j}`, product: l.product, name: product.name, station: product.station, cents: product.cents, seat: l.seat, note: l.note });
    t.tickets.push({ id: `${order.id}/${i}`, product: l.product, name: product.name, station: product.station, quantity: l.quantity, note: l.note, status: 'working' });
  });
  order.status = 'confirmed'; t.draft = [];
}
export function createState(deviceId: string, businessDate: string): State {
  const base = (id: number, guests: number, presence: Table['presence']): Table => ({ id, guests, presence, arrival: id === 12 ? `${businessDate}T16:10:00.000Z` : null, units: [], draft: [], orders: [], payments: [], tickets: [], contactAt: null });
  const t12 = base(12, 2, 'present');
  for (let seat = 1; seat <= 2; seat++) for (const p of catalog) t12.units.push({ id: `base-${seat}-${p.id}`, product: p.id, name: p.name, station: p.station, cents: p.cents, seat, note: '' });
  return { schema: 2, catalog: JSON.parse(JSON.stringify(catalog)), catalogRevision: null, deviceId, businessDate, tables: [t12, base(4, 3, 'present'), base(7, 0, 'free'), base(15, 2, 'present')], audit: [], shift: { status: 'idle', startedAt: null, endedAt: null, pauses: [] }, cashClosed: false };
}

// Pure state machine. Repeated command IDs return the existing state unchanged.
export function transition(state: State, command: Command | CatalogCommand, ctx: Context): State {
  const previous = state.audit.find(a => a.id === ctx.id);
  if (previous) { require(previous.type === command.type && previous.detail === JSON.stringify(command), 'Vorgangs-ID gehört zu einer anderen Aktion.'); return state; }
  require(!Number.isNaN(Date.parse(ctx.at)) && ctx.at.endsWith('Z'), 'UTC-Zeitpunkt fehlt.');
  const s: State = JSON.parse(JSON.stringify(state));
  const t = 'tableId' in command ? s.tables.find(t => t.id === command.tableId) : undefined;
  if ('tableId' in command) require(t, 'Tisch nicht gefunden.');
  const sale = ['draft', 'orderStart', 'orderResolve', 'paymentStart', 'paymentResolve', 'checkoutNoCharge', 'seat'].includes(command.type);
  if (['workStart', 'pauseStart', 'pauseEnd', 'workEnd'].includes(command.type)) require(ctx.actor === 'Alex', 'Nur Alex bestätigt die eigene Demo-Arbeitszeit.');
  if (sale) require(!s.cashClosed, 'Kasse ist abgeschlossen.');
  if (['draft', 'orderStart', 'paymentStart', 'checkoutNoCharge', 'seat'].includes(command.type)) require(s.shift.status === 'working', 'Bitte zuerst die Arbeit beginnen oder die Pause beenden.');
  switch (command.type) {
    case 'catalogImport': {
      require(ctx.role === 'Leitung', 'Sortiment übernehmen braucht die Demo-Leitung.');
      require(!s.tables.some(t => t.draft.length || t.orders.some(o => o.status === 'unknown') || hasUnknownPayment(t)), 'Entwürfe und ungeklärte Vorgänge zuerst abschließen.');
      validateProducts(command.products);
      require(Number.isSafeInteger(command.sourceRevision) && command.sourceRevision >= 0, 'Ungültige Katalogrevision.');
      require(s.catalogRevision === null || command.sourceRevision >= s.catalogRevision, 'Älteren Katalog nicht über einen neueren Stand übernehmen.');
      require(s.catalogRevision !== command.sourceRevision || JSON.stringify(s.catalog) === JSON.stringify(command.products), 'Gleiche Katalogrevision hat abweichende Inhalte. Export zuerst klären.');
      s.catalog = JSON.parse(JSON.stringify(command.products)); s.catalogRevision = command.sourceRevision; break;
    }
    case 'draft': {
      require(t!.presence === 'present', 'Zuerst Gäste platzieren.');
      require(!t!.orders.some(o => o.status === 'unknown'), 'Sendestatus zuerst klären.');
      require(!hasUnknownPayment(t!), 'Zahlung zuerst klären.');
      require(Number.isInteger(command.delta) && Math.abs(command.delta) === 1 && command.seat >= 1 && command.seat <= t!.guests && Number.isInteger(command.seat), 'Ungültige Menge oder Person.');
      require(s.catalog.some(p => p.id === command.product && p.available), 'Artikel ist nicht verfügbar.');
      const line = t!.draft.find(l => l.product === command.product && l.seat === command.seat && l.note === command.note);
      if (line) line.quantity = Math.max(0, line.quantity + command.delta);
      else if (command.delta > 0) { const p = s.catalog.find(p => p.id === command.product)!; t!.draft.push({ product: command.product, name: p.name, cents: p.cents, station: p.station, quantity: 1, seat: command.seat, note: command.note }); }
      t!.draft = t!.draft.filter(l => l.quantity > 0); break;
    }
    case 'orderStart': {
      require(ctx.online, 'Keine Verbindung. Entwurf bleibt gespeichert.');
      require(t!.presence === 'present' && t!.draft.length > 0, 'Keine Artikel im Entwurf.');
      require(!hasUnknownPayment(t!) && !t!.orders.some(o => o.status === 'unknown'), 'Offenen Vorgang zuerst klären.');
      // Persist the intent before invoking the provider. Acceptance is a separate command.
      t!.orders.push({ id: ctx.id, lines: JSON.parse(JSON.stringify(t!.draft)), status: 'unknown' }); break;
    }
    case 'orderResolve': {
      require(ctx.online, 'Statusprüfung braucht eine Verbindung.');
      const order = t!.orders.find(o => o.id === command.orderId); require(order, 'Bestellung nicht gefunden.');
      if (order.status === 'unknown') addOrder(t!, order, s.catalog); break;
    }
    case 'paymentStart':
    case 'checkoutNoCharge': {
      require(ctx.online, 'Keine Verbindung. Zahlung kann nicht gestartet werden.');
      require(t!.presence === 'present', 'Keine Gäste am Tisch.');
      require(!hasUnknownPayment(t!) && !t!.orders.some(o => o.status === 'unknown') && !t!.draft.length, 'Entwurf senden oder offenen Vorgang zuerst klären.');
      const units = availableUnits(t!).filter(u => command.unitIds.includes(u.id));
      require(units.length > 0 && units.length === command.unitIds.length && new Set(command.unitIds).size === units.length, 'Auswahl ist nicht mehr verfügbar.');
      const cents = sum(units);
      require(Number.isSafeInteger(cents) && cents >= 0, 'Rechnungssumme ist kein sicherer Cent-Betrag.');
      if (command.type === 'checkoutNoCharge') {
        require(cents === 0, 'Ohne Zahlung nur kostenlose Positionen abschließen.');
        t!.payments.push({ id: ctx.id, units: [...command.unitIds], cents: 0, tip: 0, received: 0, method: 'no-charge', status: 'confirmed' });
        break;
      }
      require(cents > 0, 'Kostenlose Positionen bitte bewusst ohne Zahlung abschließen.');
      require(Number.isSafeInteger(command.tip) && command.tip >= 0 && Number.isSafeInteger(command.received) && command.received >= 0, 'Ungültiger Betrag.');
      require(command.method === 'cash' || command.method === 'card', 'Ungültige Zahlart.');
      require(Number.isSafeInteger(cents + command.tip), 'Gesamtbetrag ist kein sicherer Cent-Betrag.');
      require(command.method !== 'cash' || command.received >= cents + command.tip, 'Erhalten reicht für Rechnung und Trinkgeld nicht aus.');
      t!.payments.push({ id: ctx.id, units: [...command.unitIds], cents, tip: command.tip, received: command.received, method: command.method, status: 'unknown' }); break;
    }
    case 'paymentResolve': {
      require(ctx.online, 'Statusprüfung braucht eine Verbindung.');
      const p = t!.payments.find(p => p.id === command.paymentId); require(p, 'Zahlung nicht gefunden.');
      require(['unknown', 'confirmed', 'declined'].includes(command.result), 'Ungültiger Anbieterstatus.');
      if (p.status === 'unknown') p.status = command.result;
      else require(p.status === command.result, 'Bestätigten Anbieterstatus nicht überschreiben.');
      break;
    }
    case 'production': {
      require(ctx.online, 'Stationsstatus braucht eine Verbindung.');
      const ticket = t!.tickets.find(x => x.id === command.ticketId); require(ticket, 'Auftrag nicht gefunden.');
      const next = { working: 'ready', ready: 'collected', collected: 'served', served: null };
      require(next[ticket.status] === command.next, 'Produktionsschritt nicht zulässig.'); ticket.status = command.next; break;
    }
    case 'contact': require(t!.presence === 'present', 'Keine Gäste am Tisch.'); t!.contactAt = ctx.at; break;
    case 'depart': require(t!.presence === 'present' && isSettled(t!) && !t!.draft.length && !t!.orders.some(o => o.status === 'unknown'), 'Zuerst offene Bestellung und Rechnung klären.'); t!.presence = 'dirty'; t!.guests = 0; break;
    case 'clean': require(t!.presence === 'dirty', 'Zuerst Gästeabreise bestätigen.'); t!.presence = 'free'; break;
    case 'seat': {
      require(t!.presence === 'free' && Number.isInteger(command.guests) && command.guests >= 1 && command.guests <= 12, 'Tisch ist nicht frei oder Gästezahl ungültig.');
      // Archive the prior visit rather than erasing its financial history.
      require(!t!.units.length, 'Für diesen bezahlten Beispieltisch startet noch kein zweiter Besuch.');
      t!.presence = 'present'; t!.guests = command.guests; t!.arrival = ctx.at; break;
    }
    case 'workStart': require(s.shift.status === 'idle', 'Arbeitsbeginn wurde bereits erfasst.'); s.shift.status = 'working'; s.shift.startedAt = ctx.at; break;
    case 'pauseStart': require(s.shift.status === 'working', 'Keine laufende Arbeitszeit.'); s.shift.status = 'paused'; s.shift.pauses.push({ start: ctx.at, end: null }); break;
    case 'pauseEnd': require(s.shift.status === 'paused', 'Keine laufende Pause.'); s.shift.pauses.at(-1)!.end = ctx.at; s.shift.status = 'working'; break;
    case 'workEnd': require(['working', 'paused'].includes(s.shift.status), 'Keine laufende Arbeitszeit.'); if (s.shift.status === 'paused') s.shift.pauses.at(-1)!.end = ctx.at; s.shift.endedAt = ctx.at; s.shift.status = 'ended'; break;
    case 'cashClose': require(ctx.role === 'Leitung', 'Kassenabschluss braucht die Leitung.'); require(ctx.online && !s.cashClosed && !s.tables.some(t => !isSettled(t) || t.draft.length || t.orders.some(o => o.status === 'unknown')), 'Offene Vorgänge oder fehlende Verbindung verhindern den Abschluss.'); s.cashClosed = true; break;
    case 'receipt': require(hasReceipt(t!), 'Noch kein bestätigter Abschluss.'); break;
  }
  s.audit.push({ id: ctx.id, type: command.type, actor: ctx.actor, role: ctx.role, deviceId: s.deviceId, at: ctx.at, timeZone: 'Europe/Berlin', businessDate: s.businessDate, ...('tableId' in command ? { tableId: command.tableId } : {}), detail: JSON.stringify(command) });
  return s;
}

export function decodeState(raw: string): State {
  const s = JSON.parse(raw) as State;
  const sourceSchema = (s as unknown as { schema: number })?.schema;
  if (sourceSchema === 1) {
    require(Array.isArray(s.tables), 'Alte Tischdaten beschädigt.');
    for (const t of s.tables) {
      require(Array.isArray(t.units) && Array.isArray(t.tickets) && Array.isArray(t.draft) && Array.isArray(t.orders), 'Alte Artikeldaten beschädigt.');
      for (const u of t.units) { const p = catalog.find(p => p.id === u.product); require(p && u.cents === p.cents, 'Alte Artikelpreise beschädigt.'); u.name = p.name; u.station = p.station; }
      for (const k of t.tickets) { const p = catalog.find(p => p.id === k.product); require(p, 'Alte Stationsdaten beschädigt.'); k.name = p.name; k.station = p.station; }
      const oldLines = [...t.draft];
      for (const o of t.orders) { require(Array.isArray(o.lines), 'Alte Bestelldaten beschädigt.'); oldLines.push(...o.lines); }
      for (const l of oldLines) { const p = catalog.find(p => p.id === l.product); require(p, 'Alter Entwurf beschädigt.'); l.name = p.name; l.station = p.station; l.cents = p.cents; }
    }
    s.schema = 2; s.catalog = JSON.parse(JSON.stringify(catalog)); s.catalogRevision = null;
  }
  require(s?.schema === 2, 'Unbekannte Speicherversion. Daten wurden nicht überschrieben.');
  validateProducts(s.catalog);
  require(s.catalogRevision === null || Number.isSafeInteger(s.catalogRevision) && s.catalogRevision >= 0, 'Katalogrevision beschädigt.');
  require(typeof s.deviceId === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.businessDate) && Array.isArray(s.tables) && s.tables.length === 4 && Array.isArray(s.audit) && typeof s.cashClosed === 'boolean', 'Gespeicherte Daten sind unvollständig.');
  const cents = (x: number) => Number.isSafeInteger(x) && x >= 0;
  require(new Set(s.tables.map(t => t.id)).size === s.tables.length, 'Tische sind doppelt gespeichert.');
  for (const t of s.tables) {
    require([4, 7, 12, 15].includes(t.id) && Number.isInteger(t.guests) && t.guests >= 0 && ['present', 'dirty', 'free'].includes(t.presence) && Array.isArray(t.units) && Array.isArray(t.draft) && Array.isArray(t.orders) && Array.isArray(t.payments) && Array.isArray(t.tickets), 'Tischdaten beschädigt.');
    require(new Set(t.units.map(u => u.id)).size === t.units.length && t.units.every(u => typeof u.id === 'string' && typeof u.product === 'string' && typeof u.name === 'string' && u.name.length > 0 && typeof u.station === 'string' && cents(u.cents) && Number.isInteger(u.seat) && u.seat > 0 && typeof u.note === 'string'), 'Artikelstand beschädigt.');
    const validLine = (l: DraftLine) => typeof l.product === 'string' && typeof l.name === 'string' && l.name.length > 0 && cents(l.cents) && typeof l.station === 'string' && Number.isInteger(l.quantity) && l.quantity > 0 && Number.isInteger(l.seat) && l.seat > 0 && typeof l.note === 'string';
    require(t.draft.every(l => validLine(l) && s.catalog.some(p => p.id === l.product)) && t.orders.every(o => typeof o.id === 'string' && ['unknown', 'confirmed'].includes(o.status) && Array.isArray(o.lines) && o.lines.every(l => validLine(l) && (o.status === 'confirmed' || s.catalog.some(p => p.id === l.product)))), 'Bestellentwurf beschädigt.');
    const claimed: string[] = [];
    for (const p of t.payments) {
      require(typeof p.id === 'string' && ['cash', 'card', 'no-charge'].includes(p.method) && ['unknown', 'confirmed', 'declined'].includes(p.status) && cents(p.cents) && cents(p.tip) && cents(p.received) && Array.isArray(p.units) && p.units.length > 0 && new Set(p.units).size === p.units.length, 'Zahlungsdaten beschädigt.');
      require(p.method !== 'no-charge' || (p.status === 'confirmed' && p.cents === 0 && p.tip === 0 && p.received === 0), 'Kostenloser Abschluss beschädigt.');
      const units = t.units.filter(u => p.units.includes(u.id));
      require(units.length === p.units.length && sum(units) === p.cents && (p.method !== 'cash' || p.received >= p.cents + p.tip), 'Zahlungsbetrag stimmt nicht mit den Positionen überein.');
      if (p.status !== 'declined') { require(!p.units.some(id => claimed.includes(id)), 'Position mehrfach kassiert.'); claimed.push(...p.units); }
    }
    require(t.tickets.every(k => typeof k.id === 'string' && typeof k.product === 'string' && typeof k.name === 'string' && k.name.length > 0 && typeof k.station === 'string' && Number.isInteger(k.quantity) && k.quantity > 0 && typeof k.note === 'string' && ['working', 'ready', 'collected', 'served'].includes(k.status)), 'Stationsdaten beschädigt.');
  }
  require(s.shift && ['idle', 'working', 'paused', 'ended'].includes(s.shift.status) && Array.isArray(s.shift.pauses), 'Arbeitszeit beschädigt.');
  const time = (v: string | null) => v === null || (typeof v === 'string' && v.endsWith('Z') && !Number.isNaN(Date.parse(v)));
  require(time(s.shift.startedAt) && time(s.shift.endedAt) && s.shift.pauses.every(p => time(p.start) && p.start !== null && time(p.end)), 'Zeitpunkt beschädigt.');
  require(new Set(s.audit.map(a => a.id)).size === s.audit.length && s.audit.every(a => typeof a.id === 'string' && typeof a.type === 'string' && typeof a.actor === 'string' && ['Service', 'Leitung'].includes(a.role) && a.deviceId === s.deviceId && time(a.at) && a.at !== null && a.timeZone === 'Europe/Berlin' && a.businessDate === s.businessDate && typeof a.detail === 'string'), 'Auditdaten beschädigt.');
  return s;
}

function validateProducts(products: Product[]) {
  require(Array.isArray(products) && products.length <= 2000, 'Ungültige oder zu große Artikelliste.');
  require(new Set(products.map(p => p.id)).size === products.length && products.every(p => typeof p.id === 'string' && p.id.length > 0 && typeof p.name === 'string' && p.name.trim().length > 0 && Number.isSafeInteger(p.cents) && p.cents >= 0 && typeof p.station === 'string' && typeof p.category === 'string' && typeof p.available === 'boolean'), 'Artikel benötigen eindeutige IDs, Namen und einen nichtnegativen Cent-Preis.');
}
export function parseCatalogExport(raw: string): CatalogCommand {
  require(raw.length <= 2000000, 'Katalog ist zu groß.');
  const data = JSON.parse(raw);
  require(data?.format === 'gastrone-demo-catalog' && data.version === 1 && data.demoOnly === true && Number.isSafeInteger(data.revision) && data.revision >= 0 && Array.isArray(data.categories) && Array.isArray(data.stations) && Array.isArray(data.products), 'Bitte einen GastrOne-Demo-Katalog aus der Besitzer-Webanwendung verwenden.');
  const categories = new Map<string, string>(), stations = new Map<string, string>();
  for (const x of data.categories) { require(typeof x.id === 'string' && typeof x.name === 'string' && !categories.has(x.id), 'Kategorie ungültig.'); categories.set(x.id, x.name); }
  for (const x of data.stations) { require(typeof x.id === 'string' && typeof x.name === 'string' && !stations.has(x.id), 'Station ungültig.'); stations.set(x.id, x.name); }
  require(new Set(data.products.map((p: { id: string }) => p.id)).size === data.products.length, 'Doppelte Artikel-ID.');
  const products: Product[] = [];
  for (const p of data.products) {
    require(p && typeof p.id === 'string' && p.id.length > 0 && typeof p.name === 'string' && p.name.trim().length > 0 && Number.isSafeInteger(p.priceCents) && p.priceCents >= 0 && Number.isSafeInteger(p.version) && p.version >= 1 && categories.has(p.categoryId) && (p.stationId === null || stations.has(p.stationId)) && ['demo-food', 'demo-drink', 'unclassified'].includes(p.taxClass) && typeof p.available === 'boolean' && typeof p.archived === 'boolean', 'Demo-Produktdaten ungültig.');
    if (!p.archived) products.push({ id: p.id, name: p.name, cents: p.priceCents, station: p.stationId === null ? 'Keine Station' : stations.get(p.stationId)!, category: categories.get(p.categoryId)!, available: p.available });
  }
  validateProducts(products); return { type: 'catalogImport', products, sourceRevision: data.revision };
}
