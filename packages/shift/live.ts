import type { Action, Board, Line, Reply, Request, Role, SharedTable, Snapshot } from './types';
import { shiftTransport, type Transport } from './transport';
import { lineKey } from './order-options';
import { partyFinished, selectedParty } from './parties';
export type * from './types';

/** Ein Entwurf gehört zu Besuch und Gruppe. `table` nennt nur den Ort und folgt dem Besuch, wenn er umzieht. */
type Draft = { visit: string; table: number; partyId?: string; lines: Line[] };
type Local = { token: string; drafts: Draft[]; pending?: Request; pendingVisit?: string | null };
const initial = (): Snapshot => ({
  board: null, status: 'connecting', actor: '', lastSync: null, message: '', error: false,
});
const missingStorage = 'Der Tab kann die Arbeitskopie nicht sichern. Bitte den Browserspeicher prüfen.';
const reconnect = 'Verbindung unterbrochen. Der letzte bestätigte Stand bleibt sichtbar.';
const unknown = 'Bestätigung ausstehend. Die Kasse prüft denselben Vorgang erneut.';
const draftParty = (draft: Draft) => draft.partyId ?? draft.visit;

export class ShiftClient {
  private role: Role;
  private io: Transport;
  private local: Local | undefined;
  private value = initial();
  private listeners = new Set<() => void>();
  private running = false;
  private sending = false;
  private generation = 0;
  private notified = new Set<string>();
  private timer?: ReturnType<typeof setInterval>;
  private storageKey: string;

  constructor(role: Role, io: Transport = shiftTransport) {
    this.io = io;
    this.role = role;
    this.storageKey = 'gastrone.shift.v1.' + role;
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.value;

  private update(patch: Partial<Snapshot>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach(fn => fn());
  }
  private persist(next: Local) {
    this.io.write(this.storageKey, JSON.stringify(next));
    this.local = next;
  }
  private load() {
    if (this.local) return this.local;
    const raw = this.io.read(this.storageKey);
    const record: Local = raw ? JSON.parse(raw) : { token: this.io.id(), drafts: [] };
    if (!/^[a-f0-9]{32}$/.test(record.token) || !Array.isArray(record.drafts)) throw new Error(missingStorage);
    this.persist(record);
    return record;
  }
  start() {
    this.running = true;
    const resume = () => this.refresh();
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', resume);
      window.addEventListener('pageshow', resume);
      window.addEventListener('focus', resume);
    }
    this.refresh();
    this.timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') this.refresh();
    }, 2000);
    return () => {
      this.running = false;
      this.sending = false;
      this.generation++;
      clearInterval(this.timer);
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.removeEventListener('online', resume);
        window.removeEventListener('pageshow', resume);
        window.removeEventListener('focus', resume);
      }
    };
  }
  refresh = () => {
    if (!this.running || this.sending) return;
    try {
      const local = this.load();
      if (local.pending) this.update({ status: 'uncertain', message: unknown, error: true });
      void this.sync(local.pending);
    } catch {
      this.update({ status: 'offline', message: missingStorage, error: true });
    }
  };
  dismiss = () => {
    if (this.value.status === 'online') this.update({ error: false, message: '' });
  };

  getOrphans() {
    const board = this.value.board;
    return board ? this.orphans(board) : [];
  }
  discardOrphan(visit: string, partyId?: string) {
    const matches = (draft: Draft) => draft.visit === visit && draftParty(draft) === (partyId ?? visit);
    if (!this.local || this.local.pending || !this.getOrphans().some(matches)) return;
    try {
      this.persist({ ...this.local, drafts: this.local.drafts.filter(draft => !matches(draft)) });
      this.update({ message: 'Alter Entwurf verworfen.', error: false });
    } catch {
      this.update({ status: 'offline', message: missingStorage, error: true });
    }
  }
  getDraft(table: SharedTable, partyId?: string) {
    const party = selectedParty(table, partyId);
    if (!party) return [];
    return this.local?.drafts.find(d => d.visit === table.visitId && draftParty(d) === party.id)?.lines ?? [];
  }
  private withDraft(drafts: Draft[], table: SharedTable, lines: Line[], partyId: string): Draft[] {
    const visit = table.visitId!;
    const next = drafts.filter(d => d.visit !== visit || draftParty(d) !== partyId);
    if (lines.length) next.push({ table: table.id, visit,
      ...(partyId !== visit ? { partyId } : {}), lines: lines.map(line => ({ ...line })) });
    return next;
  }
  setDraft(table: SharedTable, lines: Line[], partyId?: string) {
    const party = selectedParty(table, partyId);
    if (!this.local || this.local.pending || table.status !== 'open' || !table.visitId ||
        !party || partyFinished(party) || (this.role !== 'service' && !this.value.board?.teamOperations)) return;
    try {
      this.persist({ ...this.local, drafts: this.withDraft(this.local.drafts, table, lines, party.id) });
      this.update({});
    } catch {
      this.update({ status: 'offline', message: missingStorage, error: true });
    }
  }
  moveDraft(table: SharedTable, fromPartyId: string, toPartyId: string, lineIndex: number, quantity: number) {
    const local = this.local;
    const latest = this.value.board?.tables.find(row => row.id === table.id);
    if (!local || local.pending || (this.role !== 'service' && !this.value.board?.teamOperations) || fromPartyId === toPartyId ||
        !latest || latest.visitId !== table.visitId || latest.version !== table.version ||
        latest.status !== 'open' || !latest.visitId) return false;
    const from = selectedParty(latest, fromPartyId), to = selectedParty(latest, toPartyId);
    if (!from || !to || partyFinished(from) || partyFinished(to)) return false;
    const source = this.getDraft(latest, from.id), target = this.getDraft(latest, to.id);
    const line = source[lineIndex];
    if (!line || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > line.quantity) return false;
    const targetLine = target.findIndex(entry => lineKey(entry) === lineKey(line));
    if (targetLine >= 0 ? target[targetLine].quantity + quantity > 20 : target.length >= 128) return false;
    const remaining = source.map((entry, index) => index === lineIndex ? { ...entry, quantity: entry.quantity - quantity } : entry)
      .filter(entry => entry.quantity > 0);
    const received = targetLine < 0 ? [...target, { ...line, quantity }] :
      target.map((entry, index) => index === targetLine ? { ...entry, quantity: entry.quantity + quantity } : entry);
    try {
      const afterSource = this.withDraft(local.drafts, latest, remaining, from.id);
      this.persist({ ...local, drafts: this.withDraft(afterSource, latest, received, to.id) });
      this.update({});
      return true;
    } catch {
      this.update({ status: 'offline', message: missingStorage, error: true });
      return false;
    }
  }
  send = async (table: SharedTable, action: Action): Promise<boolean> => {
    const local = this.local;
    if (!this.running || !local || local.pending || this.value.status !== 'online') return false;
    const latest = this.value.board?.tables.find(row => row.id === table.id);
    if (!latest || latest.visitId !== table.visitId || latest.version !== table.version) {
      this.update({ error: true, message: (table.label ?? 'Tisch ' + table.id) + ' hat sich geändert. Bitte den aktuellen Stand prüfen.' });
      return false;
    }
    const pending: Request = {
      key: this.io.id(), tableId: table.id, expectedVersion: table.version,
      action: JSON.parse(JSON.stringify(action)),
    };
    try {
      this.persist({ ...local, pending, pendingVisit: table.visitId });
    } catch {
      this.update({ status: 'offline', message: missingStorage, error: true });
      return false;
    }
    // A read already in flight cannot overwrite the answer to this command.
    this.update({ status: 'pending', message: 'Bestätigung wird abgewartet …', error: false });
    return this.sync(pending);
  };

  /** Entwürfe an den neuen Tisch ihres Besuchs schreiben. Misslingt das Sichern, bleiben sie trotzdem beim Besuch. */
  private follow(board: Board) {
    const local = this.local!;
    const drafts = local.drafts.map(draft => {
      const table = board.tables.find(row => row.visitId === draft.visit);
      return table && table.id !== draft.table ? { ...draft, table: table.id } : draft;
    });
    if (drafts.every((draft, index) => draft === local.drafts[index])) return;
    try {
      this.persist({ ...local, drafts });
    } catch {
      this.local = { ...local, drafts };
    }
  }

  private async sync(request?: Request): Promise<boolean> {
    const id = ++this.generation;
    this.sending = true;
    try {
      if (this.io.flush) {
        await this.io.flush();
        if (this.generation !== id || !this.running) return false;
      }
      const reply: Reply = await this.io.sync(this.role, this.local!.token, request);
      if (this.generation !== id || !this.running) return false;
      if (request && (reply.result?.key !== request.key || typeof reply.result.ok !== 'boolean')) {
        throw new Error('Bestätigung fehlt.');
      }
      const { board, actor, result } = reply;
      if (!Number.isSafeInteger(board.revision) || !Array.isArray(board.tables) ||
          board.revision < (this.value.board?.revision ?? 0)) throw new Error('Stand ist älter.');
      const current = this.local!;
      if (request) {
        const sent = result?.ok && request.action.kind === 'send' ? request.action : undefined;
        const drafts = sent
          ? current.drafts.filter(d => d.visit !== current.pendingVisit ||
            draftParty(d) !== (sent.partyId ?? current.pendingVisit) || JSON.stringify(d.lines) !== JSON.stringify(sent.lines))
          : current.drafts;
        this.persist({ token: current.token, drafts });
        if (this.io.flush) {
          try { await this.io.flush(); }
          catch (error) { this.persist(current); throw error; }
          if (this.generation !== id || !this.running) return false;
        }
      }
      this.follow(board);
      const stale = !result && this.orphans(board).find(d => !this.notified.has(draftParty(d)));
      if (stale) this.notified.add(draftParty(stale));
      const feedback = result ? { error: !result.ok, message: result.message }
        : this.value.status !== 'online' ? { error: false, message: '' } : {};
      this.update({ status: 'online', board, actor, lastSync: new Date().toISOString(), ...feedback,
        ...(stale ? { message: (board.tables.find(t => t.id === stale.table)?.label ?? 'Tisch ' + stale.table) + ' · Besuch oder Gruppe beendet. Bitte Entwurf prüfen.', error: true } : {}) });
      return result?.ok === true;
    } catch {
      if (this.generation === id && this.running) this.update({
        status: request ? 'uncertain' : 'offline', message: request ? unknown : reconnect, error: true,
      });
      return false;
    } finally {
      if (this.generation === id) this.sending = false;
    }
  }

  private orphans(board: Board) {
    return this.local?.drafts.filter(d => !board.tables.some(table => {
      if (table.visitId !== d.visit || table.status !== 'open') return false;
      const party = selectedParty(table, draftParty(d));
      return party && !partyFinished(party);
    })) ?? [];
  }
}
