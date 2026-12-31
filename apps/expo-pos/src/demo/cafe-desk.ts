// Merkzettel eines Geräts für seine Tische: gewählte Artikel, solange ein Tisch öffnet, und die gesehenen Preise im Entwurf.
// Der Entwurf selbst liegt im ShiftClient und hängt am Besuch, den es vor dem Öffnen noch nicht gibt.
import type { Board, Line, SharedTable, ShiftClient } from '../../../../packages/shift/live';
import { lineKey } from '../../../../packages/shift/order-options';
import { partyFinished, tableParties } from '../../../../packages/shift/parties';
import { advance, mergeLines, underway, untouched, type Opening, type OpeningStep } from './cafe-opening';
import { placeName } from './place';

/** Ablage auf dem Gerät. Ohne sie, etwa in der Übung, gilt der Zettel, solange die App läuft. */
export type DeskStore = { read(): string | null; write(value: string): void };
/** `offline` und `wartet`: Der Artikel kam nicht dazu. `belegt` und `abgelehnt`: Die Auswahl blieb, der Tisch ist nicht unser. */
type HintKind = 'offline' | 'wartet' | 'belegt' | 'abgelehnt';
type Hint = { kind: HintKind; visitId: string | null; lastSync: string | null; text: string };
type Prices = Record<string, number>;
type Saved = { openings: Record<string, Opening>; seen: Record<string, Prices> };

/** Die Gruppe, in deren Entwurf die Auswahl vom freien Tisch kommt. */
export const firstOpenParty = (table: SharedTable) => tableParties(table).find(party => !partyFinished(party));
const holds = (draft: Line[], lines: Line[]) => lines.every(line =>
  (draft.find(entry => lineKey(entry) === lineKey(line))?.quantity ?? 0) >= line.quantity);
const scopeOf = (table: SharedTable, partyId?: string) =>
  table.visitId ? `${table.visitId}/${partyId ?? table.visitId}` : `tisch-${table.id}`;

export class TableDesk {
  private client: ShiftClient;
  private store?: DeskStore;
  private openings = new Map<number, Opening>();
  private hints = new Map<number, Hint>();
  private seen: Record<string, Prices> = {};
  private listeners = new Set<() => void>();
  private revision = 0;
  private watching = false;

  constructor(client: ShiftClient, store?: DeskStore) {
    this.client = client;
    this.store = store;
    const saved = this.saved();
    if (!saved) return;
    this.seen = saved.seen;
    for (const [id, opening] of Object.entries(saved.openings)) {
      // Nach einem Neustart weiß nur der ShiftClient, ob der Auftrag noch läuft. Er meldet das Ergebnis.
      this.openings.set(Number(id), underway(opening) ? { ...opening, phase: 'unklar' } : opening);
    }
    if (this.openings.size) this.watch();
  }
  private saved(): Saved | undefined {
    try {
      const saved: Saved | null = JSON.parse(this.store?.read() ?? 'null');
      return saved?.openings && saved.seen ? saved : undefined;
    } catch { return undefined; }
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.revision;

  private save() {
    const openings = Object.fromEntries([...this.openings].filter(([, opening]) => opening.lines.length || underway(opening)));
    this.store?.write(JSON.stringify({ openings, seen: this.seen } satisfies Saved));
  }
  private update() {
    this.revision++;
    this.listeners.forEach(fn => fn());
  }
  private step(id: number, step: OpeningStep) {
    const before = this.openings.get(id) ?? untouched;
    const next = advance(before, step);
    if (next === before) return;
    if (next === untouched) this.openings.delete(id);
    else this.openings.set(id, next);
    this.save();
    this.update();
  }
  private watch() {
    if (this.watching) return;
    this.watching = true;
    this.client.subscribe(this.observe);
  }

  /** Stand am Tisch. Ein erledigter Vorgang zählt nur, solange sein Besuch dauert. */
  at(table: SharedTable): Opening {
    const opening = this.openings.get(table.id);
    return opening && (opening.lines.length || underway(opening) || opening.visitId === table.visitId) ? opening : untouched;
  }
  /** Wer am freien Tisch etwas gewählt hat, bleibt an ihm, auch wenn inzwischen ein Besuch begonnen hat. */
  follow(selected: SharedTable): SharedTable | undefined {
    const table = selected.visitId === null ? this.client.getSnapshot().board?.tables.find(row => row.id === selected.id) : undefined;
    return table && (table.status === 'free' || this.at(table) !== untouched) ? table : undefined;
  }

  hint(table: SharedTable) {
    const hint = this.hints.get(table.id);
    if (!hint || hint.visitId !== table.visitId) return undefined;
    // Ein Hinweis zur Verbindung ist mit dem nächsten bestätigten Stand erledigt.
    const { status, lastSync } = this.client.getSnapshot();
    const passed = (hint.kind === 'offline' || hint.kind === 'wartet') && (status === 'online' || lastSync !== hint.lastSync);
    return passed ? undefined : hint.text;
  }
  dismiss(table: SharedTable) {
    if (this.hints.delete(table.id)) this.update();
  }
  private tell(table: SharedTable, kind: HintKind, text: string) {
    this.hints.set(table.id, { kind, visitId: table.visitId, lastSync: this.client.getSnapshot().lastSync, text });
    this.update();
  }

  /** Ein freier Tisch nimmt Artikel nur, wenn er sich jetzt öffnen lässt oder schon öffnet. */
  admits(table: SharedTable) {
    return underway(this.at(table)) || this.client.getSnapshot().status === 'online';
  }
  /** Sagt beim Antippen eines Artikels, warum er nicht dazukommt. */
  refuse(table: SharedTable): false {
    const busy = this.client.getSnapshot().status === 'pending';
    this.tell(table, busy ? 'wartet' : 'offline', busy ? 'Der letzte Vorgang läuft noch. Bitte den Artikel gleich noch einmal antippen.'
      : 'Ohne Verbindung öffnet kein Tisch. Der Artikel wurde nicht hinzugefügt.');
    return false;
  }

  /**
   * Ändert die Auswahl am freien Tisch. Mit `adds` kommt ein Artikel dazu, der erste öffnet den Tisch. Falsch heißt: Es blieb
   * alles, wie es war. Ist der Tisch seit der letzten Anzeige offen, gilt die Änderung gleich seinem Entwurf.
   */
  edit(shown: SharedTable, guests: number, change: (lines: Line[]) => Line[] | null, adds: boolean): boolean {
    const table = this.client.getSnapshot().board?.tables.find(row => row.id === shown.id) ?? shown;
    const opening = this.at(table);
    if (table.status === 'open') {
      const party = firstOpenParty(table);
      const lines = party && opening !== untouched && change(this.client.getDraft(table, party.id));
      if (!lines) return false;
      this.client.setDraft(table, lines, party.id);
      return true;
    }
    if (underway(opening) || !adds) {
      const lines = change(opening.lines);
      if (lines) this.step(table.id, { kind: 'auswahl', lines });
      return !!lines;
    }
    if (table.status !== 'free') return false;
    if (!this.admits(table)) return this.refuse(table);
    const lines = change(opening.lines);
    if (!lines?.length) return false;
    this.hints.delete(table.id);
    this.watch();
    this.step(table.id, { kind: 'oeffnen', guests, lines });
    void this.client.send(table, { kind: 'open', guests }).then(() => {
      this.observe();
      // Der Auftrag ging gar nicht hinaus, zum Beispiel weil das Gerät ihn nicht sichern konnte.
      const { status: now } = this.client.getSnapshot();
      if (now !== 'pending' && now !== 'uncertain') this.step(table.id, { kind: 'abgelehnt' });
    });
    return true;
  }

  /** Liest das Ergebnis aus dem Stand der Kasse. So zählt auch eine Antwort, die erst nach einer Störung oder einem Neustart kommt. */
  private observe = () => {
    const { board, status, error } = this.client.getSnapshot();
    let answered = false;
    for (const id of [...this.openings.keys()]) {
      if (status === 'uncertain') this.step(id, { kind: 'ohneAntwort' });
      const table = status === 'online' ? board?.tables.find(row => row.id === id) : undefined;
      const opening = this.openings.get(id);
      if (!table || !opening) continue;
      if (underway(opening)) {
        if (!error && table.status === 'open' && table.visitId) this.step(id, { kind: 'bestaetigt', visitId: table.visitId });
        else {
          this.step(id, { kind: 'abgelehnt' });
          answered = this.refused(table, opening) || answered;
        }
      }
      if (table.status === 'open' && table.visitId) this.handOver(table);
    }
    // Die Meldung des Servers sagt dasselbe noch einmal, nur ungenauer.
    if (answered) this.client.dismiss();
  };
  /** Sagt, warum der Tisch nicht unserer ist. Wahr, wenn das die Meldung des Servers ersetzt. */
  private refused(table: SharedTable, { lines }: Opening) {
    const taken = table.status !== 'free';
    const who = table.status === 'seated' ? `${placeName(table)} hat gerade der Empfang besetzt.` : `${placeName(table)} hat gerade jemand anderes geöffnet.`;
    const kept = table.status === 'open' ? 'Deine Auswahl steht im Entwurf, gesendet ist nichts.' : 'Deine Auswahl bleibt stehen, gesendet ist nichts.';
    this.tell(table, taken ? 'belegt' : 'abgelehnt', [taken ? who : 'Der Tisch ist noch nicht offen.', lines.length ? kept : ''].filter(Boolean).join(' '));
    return taken;
  }
  /**
   * Jeder gewählte Artikel kommt genau einmal in den Entwurf. Der Besuch steht vorher auf dem Zettel: Endet die App dazwischen,
   * zeigt der Entwurf nach dem Neustart, ob die Übergabe schon stattfand.
   */
  private handOver(table: SharedTable) {
    const opening = this.openings.get(table.id);
    const party = firstOpenParty(table);
    if (!opening?.lines.length || !party) return;
    const draft = this.client.getDraft(table, party.id);
    if (opening.visitId !== table.visitId || !holds(draft, opening.lines)) {
      this.step(table.id, { kind: 'besuch', visitId: table.visitId! });
      const merged = mergeLines(draft, opening.lines);
      this.client.setDraft(table, merged, party.id);
      // Gerade läuft ein anderer Vorgang. Die Auswahl wartet auf den nächsten Stand.
      if (!holds(this.client.getDraft(table, party.id), merged)) return;
    }
    const waiting = `tisch-${table.id}`, scope = scopeOf(table, party.id);
    if (this.seen[waiting]) {
      this.seen = { ...this.seen, [scope]: { ...this.seen[waiting], ...this.seen[scope] } };
      delete this.seen[waiting];
    }
    this.step(table.id, { kind: 'uebergeben' });
  }

  /** Der Preis, zu dem jemand die Zeile gewählt hat, wenn er heute anders ist. */
  before(table: SharedTable, partyId: string | undefined, line: Line, cents: number) {
    const seen = this.seen[scopeOf(table, partyId)]?.[lineKey(line)];
    return seen === undefined || seen === cents ? undefined : seen;
  }
  /** Merkt sich für neue Zeilen den gezeigten Preis und vergisst Zeilen und Besuche, die es nicht mehr gibt. */
  note(board: Board, table: SharedTable, partyId: string | undefined, entries: { line: Line; cents?: number }[]) {
    const scope = scopeOf(table, partyId);
    const known = this.seen[scope] ?? {};
    const prices: Prices = {};
    for (const { line, cents } of entries) {
      const price = known[lineKey(line)] ?? cents;
      if (price !== undefined) prices[lineKey(line)] = price;
    }
    const visits = new Set([...board.tables.flatMap(row => [`tisch-${row.id}`, row.visitId ?? '']), this.client.getTakeaway()?.visitId ?? '']);
    const seen = Object.fromEntries(Object.entries({ ...this.seen, [scope]: prices })
      .filter(([key, value]) => visits.has(key.split('/')[0]) && Object.keys(value).length));
    if (JSON.stringify(seen) === JSON.stringify(this.seen)) return;
    this.seen = seen;
    this.save();
  }
}

const desks = new WeakMap<ShiftClient, TableDesk>();
/** Ein Zettel je ShiftClient. Die Kasse legt ihn beim Anmelden mit ihrer Ablage an. */
export function deskOf(client: ShiftClient, store?: DeskStore) {
  const desk = desks.get(client) ?? new TableDesk(client, store);
  desks.set(client, desk);
  return desk;
}
