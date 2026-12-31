// Ablauf eines Einstellungsbereichs unter `/v1/verwaltung/`: laden, bearbeiten, speichern, bestätigen. Wie im Sortiment liegt der Zustand
// hier und nicht in den Ansichten, damit eine begonnene Eingabe das Drehen und eine offene Bestätigung jeden Seitenwechsel übersteht.
import { useSyncExternalStore } from 'react';
import type { Saved } from './cafe-menu-client';
import { Declined, Missing, secret, type Settings, type SettingsLink, type Way } from './cafe-protocol';

type State<W extends Way> = Settings[W]['state'];
type Command<W extends Way> = Settings[W]['command'];

/** Regeln eines Bereichs, ohne React und ohne Netz. `D` ist die begonnene Eingabe. */
export type Area<W extends Way, D> = {
  way: W;
  /** Fassung des Stands und die, auf der ein Befehl beruht. */
  version(state: State<W>): number;
  seen(command: Command<W>): number;
  /** Die eigene Änderung in Worten, leer ohne Änderung. */
  changes(state: State<W>, draft: D): string[];
  /** Was vor dem Speichern noch fehlt. */
  problem(state: State<W>, draft: D): string | undefined;
  command(key: string, state: State<W>, draft: D): Command<W>;
  /** Wovon ein gesendeter Befehl handelt, etwa „Öffnungszeiten“. */
  subject(command: Command<W>, state: State<W> | null): string;
  /** Eingabe aus einem gesendeten Befehl, etwa nach einem Neustart. `null`, wenn sie sich nicht einzeln zeigen lässt. */
  resume(command: Command<W>, state: State<W> | null): D | null;
  /** Eigene Änderungen bleiben, alles andere folgt dem neuen Stand. `notes`: was jemand anderes geändert hat. */
  rebase(before: State<W>, after: State<W>, draft: D): { draft: D; notes: string[] };
  /** Was nach dem Speichern von der Eingabe bleibt, etwa die übrigen gezählten Mengen. `next`: Der nächste Befehl geht sofort hinaus. */
  rest?(draft: D, command: Command<W>, state: State<W>): { draft: D; next?: boolean } | null;
  /** Mehrere Befehle auf einmal in Worten, etwa „3 Zutaten gezählt“. */
  sum?(commands: Command<W>[]): string | undefined;
  /** PIN und Passwort aus der Eingabe nehmen. */
  forget?(draft: D): D;
  /** Was der neue Stand über einen Befehl ohne Antwort verrät. */
  evidence?(state: State<W>, command: Command<W>): string;
};

export type WaySnapshot<W extends Way, D> = {
  state: State<W> | null;
  /** Der Kassendienst kennt den Bereich nicht. */
  missing: boolean;
  /** Grund, warum der Stand nicht geladen ist. */
  failure: string;
  loading: boolean;
  saving: boolean;
  /** Gesendet, aber ohne Antwort. Bis dahin geht keine weitere Änderung hinaus. */
  pending: Command<W> | null;
  draft: D | null;
  /** Nach einer Ablehnung, weil jemand anderes gespeichert hat: was sich geändert hat. */
  notes?: string[];
  /** Der aktuelle Stand fehlt noch. Vorher lässt sich nichts speichern. */
  stale: boolean;
  error: string;
  /** Befehl mit PIN oder Passwort ohne Antwort. Er wird nie wiederholt, stattdessen fragt die Ansicht. `known`: Der Stand danach ist geladen. */
  doubt?: { text: string; known: boolean };
};
const message = (error: unknown) => error instanceof Error && error.message ? error.message : 'Das hat nicht geklappt. Bitte erneut versuchen.';

export class WayClient<W extends Way, D> {
  readonly area: Area<W, D>;
  private link: SettingsLink;
  private id: () => string;
  private listeners = new Set<() => void>();
  private value: WaySnapshot<W, D>;
  private doubted?: Command<W>;

  constructor(area: Area<W, D>, link: SettingsLink, id: () => string) {
    this.area = area;
    this.link = link;
    this.id = id;
    this.value = { state: null, missing: false, failure: '', loading: false, saving: false, pending: link.pending(area.way), draft: null, stale: false, error: '' };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.value;
  private update(patch: Partial<WaySnapshot<W, D>>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach(fn => fn());
  }
  /** Eine verspätete Antwort ersetzt nie einen neueren Stand. Eine begonnene Eingabe zieht mit. */
  private accept(state: State<W>, refused = false) {
    const { state: before, draft } = this.value;
    if (before && this.area.version(state) < this.area.version(before)) return before;
    const moved = !!before && this.area.version(state) !== this.area.version(before);
    const next = draft && before && (moved || refused) ? this.area.rebase(before, state, draft) : undefined;
    this.update({ state, missing: false, stale: false, ...(next ? { draft: next.draft, ...(refused || next.notes.length ? { notes: next.notes } : null) } : null) });
    return state;
  }

  load = async (refused = false): Promise<State<W> | null> => {
    this.update({ loading: true, failure: '' });
    try {
      return this.accept(await this.link.read(this.area.way), refused);
    } catch (error) {
      this.update(error instanceof Missing ? { missing: true } : { failure: message(error) });
      return null;
    } finally {
      this.update({ loading: false });
    }
  };
  /** Erscheint der Bereich? Ein Fehler beim Laden steht darin, nur ein unbekannter Weg lässt ihn weg. */
  get offered() {
    const { state, missing, failure, pending } = this.value;
    return !missing && (!!state || !!failure || !!pending);
  }

  get free() { return !this.value.saving && !this.value.pending; }
  /** Beginnt oder ersetzt eine Eingabe. */
  edit(draft: D | null) {
    if (this.free) this.update({ draft, notes: undefined, error: '', stale: false, doubt: undefined });
  }
  change(patch: Partial<D>) {
    const { draft } = this.value;
    if (draft && this.free) this.update({ draft: { ...draft, ...patch }, error: '' });
  }
  close() {
    if (!this.value.saving) this.update({ draft: null, notes: undefined, error: '', stale: false, doubt: undefined });
  }
  get changes() {
    const { state, draft } = this.value;
    return state && draft ? this.area.changes(state, draft) : [];
  }
  get problem() {
    const { state, draft } = this.value;
    return state && draft ? this.area.problem(state, draft) : undefined;
  }
  /** Es gibt eine eigene Eingabe, die beim Verlassen verloren ginge. Ein gesendeter Befehl bleibt auf dem Gerät, was danach noch käme nicht. */
  get unsaved() {
    const { state, draft, pending } = this.value;
    if (!state || !draft) return false;
    const kept = pending ? this.area.rest?.(draft, pending, state)?.draft : draft;
    return !!kept && this.area.changes(state, kept).length > 0;
  }
  get ready() {
    const { state, stale, doubt } = this.value;
    return !!state && this.free && !stale && !doubt && this.changes.length > 0 && !this.problem;
  }

  async save(): Promise<Saved | undefined> {
    const command = this.ready ? this.upcoming() : undefined;
    return command && this.run(command);
  }
  /** Derselbe Vorgang mit derselben Kennung. Der Server zählt ihn nur einmal. */
  async retry(): Promise<Saved | undefined> {
    const { pending, saving } = this.value;
    return pending && !saving ? this.run(pending) : undefined;
  }
  /** Den Stand laden, nach einer Ablehnung oder nach einem Befehl mit PIN oder Passwort ohne Antwort. */
  async check() {
    if (this.doubted) await this.examine(this.doubted);
    else await this.load(true);
  }
  /** „Noch einmal eingeben“: Die Eingabe steht noch da, PIN und Passwort nicht. */
  again() { this.update({ doubt: undefined }); }

  private upcoming() {
    const { state, draft } = this.value;
    return state && draft && this.changes.length && !this.problem ? this.area.command(this.id(), state, draft) : undefined;
  }
  /** Eine Eingabe kann mehrere Befehle brauchen. Jeder hat seine Kennung und beruht auf dem Stand, den der vorige zurückgab. */
  private async run(first: Command<W>): Promise<Saved | undefined> {
    const sent: Command<W>[] = [], subjects = new Set<string>();
    let next: Command<W> | undefined = first;
    this.update({ saving: true, error: '', notes: undefined });
    try {
      while (next) {
        const before: State<W> | null = this.value.state;
        const more = await this.send(next);
        if (more === undefined) return undefined;
        sent.push(next);
        subjects.add(this.area.subject(next, before ?? this.value.state));
        next = more ? this.upcoming() : undefined;
      }
      return { title: 'Gespeichert', detail: (sent.length > 1 && this.area.sum?.(sent)) || [...subjects].join(', ') };
    } finally {
      this.update({ saving: false, pending: this.link.pending(this.area.way) });
    }
  }
  /** `undefined`: nicht bestätigt oder abgelehnt. `true`: Es folgt noch ein Befehl derselben Eingabe. */
  private async send(command: Command<W>): Promise<boolean | undefined> {
    const { way, resume } = this.area;
    try {
      const state = await this.link.write(way, command);
      const { draft } = this.value;
      const rest = draft && this.area.rest?.(draft, command, state);
      this.update({ draft: null, pending: null });
      this.accept(state);
      if (rest) this.update({ draft: rest.draft });
      return !!rest?.next;
    } catch (error) {
      if (error instanceof Declined || error instanceof Missing) {
        if (!this.value.draft) this.update({ draft: resume(command, this.value.state) });
        // Eine abgelehnte PIN wird neu eingegeben.
        const { draft } = this.value;
        if (draft && this.area.forget && error instanceof Declined && !error.outdated && 'confirm' in command) this.update({ draft: { ...draft, confirm: '' } });
        this.update({ error: message(error) });
        if (error instanceof Declined && error.outdated) {
          this.update({ stale: true });
          if (await this.load(true) && this.value.draft) this.update({ error: '' });
        }
      } else if (secret(command)) await this.examine(command);
      else if (!this.link.pending(way)) this.update({ error: message(error) });
      return undefined;
    }
  }
  private async examine(command: Command<W>) {
    const { version, seen, forget, evidence } = this.area;
    this.doubted = command;
    const { draft } = this.value;
    if (draft && forget) this.update({ draft: forget(draft) });
    const state = await this.load();
    if (!state) return this.update({ doubt: { text: 'Lade den Stand, sobald die Kasse wieder erreichbar ist.', known: false } });
    this.doubted = undefined;
    // Unveränderter Stand heißt: nicht angekommen. Käme der Befehl doch noch an, wiese der Server die nächste Eingabe als veraltet ab.
    if (version(state) === seen(command)) return this.update({ doubt: undefined, notes: undefined, error: 'Keine Antwort von der Kasse, es ist nichts gespeichert. Bitte noch einmal eingeben.' });
    return this.update({ notes: undefined, doubt: { text: evidence?.(state, command) ?? '', known: true } });
  }
}
export function useWay<W extends Way, D>(client: WayClient<W, D>) {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
}

/** Eigene Eingabe behalten, wenn sie vom alten Stand abweicht, sonst dem neuen folgen. */
export function follow<T>(mine: T, before: T, after: T) {
  return JSON.stringify(mine) === JSON.stringify(before) ? after : mine;
}
export const clean = (value: string) => value.normalize('NFC').trim();
/** Vergleich von Namen wie am Server (scripts/pilot/profile.ts). Leer, wenn weder Buchstabe noch Ziffer übrig bleibt. */
export const nameKey = (value: string) => value.toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
