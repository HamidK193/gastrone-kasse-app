export const stations = ['bar', 'kitchen', 'receipt'] as const;
export type Station = (typeof stations)[number];
export type PaperWidth = 58 | 80;

export const stationNames: Record<Station, string> = { bar: 'Bar', kitchen: 'Küche', receipt: 'Rechnung' };

export type DemoPrinter = {
  id: string;
  name: string;
  address: string;
  paper: PaperWidth;
  available: boolean;
};

export type PrintRoute = { primary?: string; fallback?: string };
export type ReceiptTemplate = {
  name: string; address: string; logo: boolean; footer: string; hospitality: string;
  logoId?: string; logoUri?: string;
};

// Object.entries and JSON omit the image while retaining the opaque selection ID for replay.
export const selectedLogo = Symbol('selected receipt logo');
type TemplateDraft = Omit<ReceiptTemplate, 'logoUri'> & { [selectedLogo]?: string };
export const maxLogoBytes = 256 * 1024;
export const invalidLogoMessage = 'PNG, JPEG oder WebP mit höchstens 256 KB wählen.';

export function receiptLogoUri(base64: string): string | undefined {
  if (base64.length > Math.ceil(maxLogoBytes / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) return;
  const bytes = base64.length * 3 / 4 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (bytes > maxLogoBytes) return;
  const format = base64.startsWith('iVBORw0KGgo') ? 'png'
    : base64.startsWith('/9j/') ? 'jpeg'
    : /^UklGR.{5}[BFJNRVZdhlptx159]XRUJQ/.test(base64) ? 'webp' : undefined;
  return format ? `data:image/${format};base64,${base64}` : undefined;
}
export type PrintLine = { id: string; label: string; quantity: number; station: 'bar' | 'kitchen' };

type Target = { printerId: string } | { station: Station };
type PrintCheck = {
  at: string;
  status: 'ok' | 'failed';
  detail: string;
};
type PrintAttempt = PrintCheck & { paper?: PaperWidth };

export type PrintJob = {
  id: string;
  label: string;
  target: Target;
  kind: 'test' | 'order' | 'template';
  lines?: PrintLine[];
  template?: ReceiptTemplate;
  attempts: PrintAttempt[];
};

export type DeviceState = {
  version: number;
  printers: DemoPrinter[];
  routes: Record<Station, PrintRoute>;
  template: ReceiptTemplate;
  checks: Record<string, PrintCheck>;
  jobs: PrintJob[];
  handled: Record<string, string>;
};

type Change =
  | { type: 'savePrinter'; printerId?: string; printer: Omit<DemoPrinter, 'id'> }
  | { type: 'removePrinter'; printerId: string }
  | { type: 'saveRoute'; station: Station; route: PrintRoute }
  | { type: 'saveTemplate'; template: TemplateDraft }
  | { type: 'checkPrinter'; printerId: string }
  | { type: 'testPrint'; target: Target }
  | { type: 'retryPrint'; jobId: string; expectedAttempts: number };

export type DeviceCommand = Change & { commandId: string; expectedVersion: number };
export type DeviceChange = Change;

type DeviceResult = { state: DeviceState; message: string; audit?: { action: string; label: string } };

export function createDeviceState(): DeviceState {
  return {
    version: 0,
    printers: [
      { id: 'demo-bar', name: 'Bar', address: 'bar.demo', paper: 58, available: true },
      { id: 'demo-kitchen', name: 'Küche', address: 'kueche.demo', paper: 80, available: true },
      { id: 'demo-receipt', name: 'Kasse', address: 'kasse.demo', paper: 80, available: true },
    ],
    routes: { bar: { primary: 'demo-bar' }, kitchen: { primary: 'demo-kitchen' }, receipt: { primary: 'demo-receipt' } },
    template: {
      name: 'Ufer & Tisch',
      address: 'Beispielufer 8\n10115 Berlin',
      logo: true,
      footer: 'Vielen Dank für euren Besuch!',
      hospitality: 'Anlass und Teilnehmende bitte ergänzen.',
    },
    checks: {},
    jobs: [],
    handled: {},
  };
}

function attempt(state: DeviceState, target: Target, at: string): PrintAttempt {
  if ('printerId' in target) {
    const printer = state.printers.find(entry => entry.id === target.printerId);
    if (!printer) return { at, status: 'failed', detail: 'Drucker wurde entfernt.' };
    if (!printer.available) return { at, status: 'failed', detail: `${printer.name} ist nicht erreichbar.` };
    return { at, status: 'ok', detail: `Ausgabe auf ${printer.name} simuliert.`, paper: printer.paper };
  }

  const route = state.routes[target.station];
  const primary = state.printers.find(printer => printer.id === route.primary);
  const fallback = state.printers.find(printer => printer.id === route.fallback);
  if (!primary) return { at, status: 'failed', detail: 'Hauptdrucker für diese Station zuordnen.' };
  if (primary.available) return attempt(state, { printerId: primary.id }, at);
  if (fallback?.available) {
    return { at, status: 'ok', detail: `${primary.name} nicht erreichbar. Ausgabe auf ${fallback.name} simuliert.`, paper: fallback.paper };
  }
  return {
    at,
    status: 'failed',
    detail: fallback
      ? `${primary.name} und ${fallback.name} sind nicht erreichbar.`
      : `${primary.name} ist nicht erreichbar. Kein Ausweichdrucker zugeordnet.`,
  };
}

export function recordOrderPrints(state: DeviceState, input: {
  orderId: string;
  orderLabel?: string;
  at: string;
  lines: PrintLine[];
}): DeviceState {
  const jobs: PrintJob[] = [];
  for (const station of ['bar', 'kitchen'] as const) {
    const id = `order:${station}:${input.orderId}`;
    const lines = input.lines.filter(line => line.station === station);
    if (!lines.length || state.jobs.some(job => job.id === id)) continue;
    const target = { station };
    jobs.push({
      id, label: input.orderLabel ?? 'Bestellung', target, kind: 'order',
      lines: lines.map(line => ({ ...line })), attempts: [attempt(state, target, input.at)],
    });
  }
  return jobs.length ? { ...state, jobs: [...jobs, ...state.jobs] } : state;
}

export function applyDeviceCommand(state: DeviceState, command: DeviceCommand, context: {
  canManage: boolean;
  at: string;
}): DeviceResult {
  const reject = (message: string): DeviceResult => ({ state, message });
  if (!context.canManage) return reject('Nur die Leitung darf Drucker und Druckaufträge verwalten.');
  const key = command.commandId;
  if (!key.trim()) return reject('Der Auftrag braucht eine Kennung.');
  if (Object.hasOwn(state.handled, key)) return reject(state.handled[key]);
  if (command.expectedVersion !== state.version) return reject('Die Einstellungen wurden geändert. Eingaben mit dem aktuellen Stand abgleichen.');
  const accept = (patch: Partial<DeviceState>, message: string, label: string, configuration = false): DeviceResult => ({
    state: {
      ...state, ...patch, version: state.version + Number(configuration),
      handled: { ...state.handled, [key]: message },
    },
    message,
    audit: { action: command.type, label },
  });

  switch (command.type) {
    case 'savePrinter': {
      const current = state.printers.find(printer => printer.id === command.printerId);
      if (command.printerId && !current) return reject('Diesen Drucker gibt es nicht mehr.');
      const name = command.printer.name.trim();
      const address = command.printer.address.trim().toLowerCase();
      if (!name || name.length > 50) return reject('Einen Druckernamen mit bis zu 50 Zeichen eingeben.');
      if (!/^[a-z0-9][a-z0-9-]{0,62}\.demo$/.test(address)) return reject('Eine Adresse wie bar.demo verwenden.');
      if (command.printer.paper !== 58 && command.printer.paper !== 80) return reject('58 mm oder 80 mm Papier wählen.');
      if (state.printers.some(printer => printer.id !== current?.id &&
        (printer.name.toLowerCase() === name.toLowerCase() || printer.address === address))) {
        return reject('Name und Demo-Adresse müssen eindeutig sein.');
      }
      const printer = { ...command.printer, id: current?.id ?? `printer:${key}`, name, address };
      const printers = current ? state.printers.map(entry => entry.id === current.id ? printer : entry) : [...state.printers, printer];
      const checks = { ...state.checks };
      if (current && (current.address !== address || current.available !== printer.available)) delete checks[current.id];
      return accept({ printers, checks }, 'Drucker gespeichert.', name, true);
    }
    case 'removePrinter': {
      const printer = state.printers.find(entry => entry.id === command.printerId);
      if (!printer) return reject('Diesen Drucker gibt es nicht mehr.');
      const assigned = stations.filter(station => Object.values(state.routes[station]).includes(printer.id));
      if (assigned.length) return reject(`Zuerst die Zuordnung für ${assigned.map(station => stationNames[station]).join(', ')} ändern.`);
      const checks = { ...state.checks };
      delete checks[printer.id];
      return accept({ printers: state.printers.filter(entry => entry.id !== printer.id), checks }, 'Drucker entfernt.', printer.name, true);
    }
    case 'saveRoute': {
      const { primary, fallback } = command.route;
      if (fallback && (!primary || primary === fallback)) return reject('Für die Ausweichroute zwei verschiedene Drucker wählen.');
      if ([primary, fallback].some(id => id && !state.printers.some(printer => printer.id === id))) {
        return reject('Die Route enthält einen entfernten Drucker.');
      }
      const label = stationNames[command.station];
      return accept({ routes: { ...state.routes, [command.station]: { primary, fallback } } }, `Route für ${label} gespeichert.`, label, true);
    }
    case 'saveTemplate': {
      const { logo, logoId, [selectedLogo]: chosen } = command.template;
      const name = command.template.name.trim();
      const address = command.template.address.trim();
      const footer = command.template.footer.trim();
      const hospitality = command.template.hospitality.trim();
      if (!name || !address || name.length > 70 || address.length > 150 || footer.length > 180 || hospitality.length > 220) {
        return reject('Name und Anschrift ergänzen und die Feldlängen einhalten.');
      }
      const logoUri = logoId === state.template.logoId ? state.template.logoUri : chosen;
      if (logoId) {
        const base64 = logoUri?.slice(logoUri.indexOf(',') + 1);
        if (!/^[a-z0-9-]{1,100}$/.test(logoId) || !base64 || receiptLogoUri(base64) !== logoUri) {
          return reject(invalidLogoMessage);
        }
      }
      return accept({
        template: { name, address, footer, hospitality, logo, ...(logoId ? { logoId, logoUri } : {}) },
      }, 'Belegvorlage gespeichert.', name, true);
    }
    case 'checkPrinter': {
      const printer = state.printers.find(entry => entry.id === command.printerId);
      if (!printer) return reject('Diesen Drucker gibt es nicht mehr.');
      const check: PrintCheck = printer.available
        ? { at: context.at, status: 'ok', detail: 'In der Simulation erreichbar.' }
        : { at: context.at, status: 'failed', detail: 'Simulierter Verbindungsfehler.' };
      return accept({ checks: { ...state.checks, [printer.id]: check } }, check.detail, `${printer.name} – ${check.detail}`);
    }
    case 'testPrint': {
      const target = { ...command.target };
      const deviceName = 'printerId' in target
        ? state.printers.find(printer => printer.id === target.printerId)?.name
        : stationNames[target.station];
      if (!deviceName) return reject('Diesen Drucker gibt es nicht mehr.');
      const isTemplate = 'station' in target && target.station === 'receipt';
      const label = isTemplate ? 'Musterbeleg' : `Testdruck ${deviceName}`;
      const result = attempt(state, target, context.at);
      const job: PrintJob = {
        id: `test:${key}`, label, target, kind: isTemplate ? 'template' : 'test',
        ...(isTemplate ? { template: { ...state.template } } : {}), attempts: [result],
      };
      return accept({ jobs: [job, ...state.jobs] }, result.detail, `${label} – ${result.detail}`);
    }
    case 'retryPrint': {
      const job = state.jobs.find(entry => entry.id === command.jobId);
      if (!job || job.attempts.at(-1)?.status !== 'failed') return reject('Nur fehlgeschlagene Aufträge lassen sich erneut prüfen.');
      if (job.attempts.length !== command.expectedAttempts) return reject('Der Auftrag wurde bereits geprüft. Aktuellen Status ansehen.');
      const target = job.target;
      if ('printerId' in target && !state.printers.some(printer => printer.id === target.printerId)) {
        return reject('Der Drucker wurde entfernt. Für ein anderes Gerät einen neuen Test starten.');
      }
      const result = attempt(state, job.target, context.at);
      const jobs = state.jobs.map(entry => entry.id === job.id ? { ...job, attempts: [...job.attempts, result] } : entry);
      return accept({ jobs }, result.detail, `${job.label} – ${result.detail}`);
    }
  }
}

function isReceiptPrinter(state: DeviceState, id: string) {
  return Object.values(state.routes.receipt).includes(id);
}

export function canUseStationPrintJob(state: DeviceState, job: PrintJob) {
  return job.kind !== 'template' && ('station' in job.target
    ? job.target.station !== 'receipt' : !isReceiptPrinter(state, job.target.printerId));
}

export function canUseStationPrinterCommand(state: DeviceState, command: DeviceCommand) {
  switch (command.type) {
    case 'saveTemplate': return false;
    case 'saveRoute': return command.station !== 'receipt';
    case 'savePrinter': return !command.printerId || !isReceiptPrinter(state, command.printerId);
    case 'removePrinter':
    case 'checkPrinter': return !isReceiptPrinter(state, command.printerId);
    case 'testPrint': return 'station' in command.target
      ? command.target.station !== 'receipt' : !isReceiptPrinter(state, command.target.printerId);
    case 'retryPrint': {
      const job = state.jobs.find(item => item.id === command.jobId);
      return !!job && canUseStationPrintJob(state, job);
    }
  }
}
