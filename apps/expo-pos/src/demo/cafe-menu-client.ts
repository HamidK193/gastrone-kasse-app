// Ablauf im Sortiment: laden, bearbeiten, speichern, bestätigen. Der Zustand liegt hier und nicht in den Ansichten,
// damit eine offene Bestätigung und eine begonnene Eingabe jeden Seitenwechsel überstehen.
import {
  articleId, changesOf, commandOf, draftOf, edit, fieldFor, menuArticles, problemsOf, rebase, resume,
  type ArticleDraft, type Editing, type MenuArticle,
} from './cafe-menu';
import { Declined, type CafeConnection, type MenuCommand, type MenuState } from './cafe-protocol';

export type MenuConnection = Pick<CafeConnection, 'menu' | 'photo' | 'saveArticle' | 'menuPending'> & {
  transport: Pick<CafeConnection['transport'], 'id'>;
};
export type MenuSnapshot = {
  menu: MenuState | null;
  /** Grund, warum das Sortiment nicht geladen ist. */
  failure: string;
  loading: boolean;
  saving: boolean;
  /** Gesendet, aber ohne Antwort. Bis dahin geht keine weitere Änderung hinaus. */
  pending: MenuCommand | null;
  editing: Editing | null;
  photo: { id: string; status: 'loading' | 'ready' | 'failed'; uri: string | null } | null;
  /** Ergebnis eines Schnellgriffs aus der Liste, der nicht geklappt hat. */
  notice: string;
};
export type Saved = { title: string; detail: string };

const concerns = (editing: Editing | null, command: MenuCommand) => !!editing && (editing.item?.id ?? null) === articleId(command);
const message = (error: unknown) => error instanceof Error && error.message ? error.message : 'Das hat nicht geklappt. Bitte erneut versuchen.';

export class MenuClient {
  private connection: MenuConnection;
  private listeners = new Set<() => void>();
  private value: MenuSnapshot;
  /** Kennung des letzten Schnellgriffs aus der Liste, auch wenn seine Bestätigung noch fehlt. */
  private quick = '';

  constructor(connection: MenuConnection) {
    this.connection = connection;
    this.value = {
      menu: null, failure: '', loading: false, saving: false, pending: connection.menuPending ?? null, editing: null, photo: null, notice: '',
    };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.value;
  private update(patch: Partial<MenuSnapshot>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach(fn => fn());
  }
  /** Eine verspätete Antwort ersetzt nie einen neueren Stand. */
  private accept(menu: MenuState) {
    if (menu.profile.revision >= (this.value.menu?.profile.revision ?? 0)) this.update({ menu });
    return this.value.menu!;
  }

  /** Sortiment aus einer Antwort zu den Kategorien. Eine begonnene Eingabe prüft der Server beim Speichern gegen diesen Stand. */
  adopt(menu: MenuState) { this.accept(menu); }

  load = async (): Promise<MenuState | null> => {
    this.update({ loading: true, failure: '' });
    try {
      return this.accept(await this.connection.menu());
    } catch (error) {
      this.update({ failure: message(error) });
      return null;
    } finally {
      this.update({ loading: false });
    }
  };

  private get free() { return !this.value.saving && !this.value.pending; }

  open(item: MenuArticle | null, groupId?: string) {
    const { menu } = this.value;
    if (!menu || !this.free) return;
    this.update({ editing: edit(menu, item, groupId), photo: null, notice: '' });
    // Mit einer Kennung kommt das Foto über seine Adresse und bleibt im Zwischenspeicher.
    if (item?.hasPhoto && !item.photoId) void this.loadPhoto(item.id);
  }
  async loadPhoto(id: string) {
    this.update({ photo: { id, status: 'loading', uri: null } });
    let photo: MenuSnapshot['photo'];
    try {
      photo = { id, status: 'ready', uri: await this.connection.photo(id) };
    } catch {
      photo = { id, status: 'failed', uri: null };
    }
    if (this.value.photo?.id === id) this.update({ photo });
  }
  change(patch: Partial<ArticleDraft>) {
    const { editing } = this.value;
    if (!editing || !this.free) return;
    const { error, ...rest } = editing;
    const answered = !error?.field || error.field in patch;
    this.update({ editing: { ...rest, draft: { ...editing.draft, ...patch }, ...(answered ? null : { error }) } });
  }
  explain(reason: string) {
    const { editing } = this.value;
    if (editing && this.free) this.update({ editing: { ...editing, reason } });
  }
  close() {
    if (!this.value.saving) this.update({ editing: null, photo: null });
  }
  dismiss() { this.update({ notice: '' }); }

  /** Es gibt eine eigene Eingabe, die beim Verlassen verloren ginge. Eine gesendete bleibt auf dem Gerät. */
  get unsaved() {
    const { editing, pending } = this.value;
    return !!editing && !pending && (editing.start === null || changesOf(editing).length > 0);
  }
  get ready() {
    const { editing, menu } = this.value;
    return !!editing && !!menu && this.free && !editing.stale && changesOf(editing).length > 0 && !Object.keys(problemsOf(editing, menu)).length;
  }

  async save(): Promise<Saved | undefined> {
    const { editing } = this.value;
    if (!editing || !this.ready) return undefined;
    return this.send(commandOf(this.connection.transport.id(), editing));
  }
  /** Pausieren oder wieder anbieten, direkt aus der Zeile. */
  async toggle(article: MenuArticle): Promise<Saved | undefined> {
    const { menu } = this.value;
    if (!menu || !this.free || article.status === 'unpriced') return undefined;
    const start = edit(menu, article);
    const command = commandOf(this.connection.transport.id(), { ...start, draft: { ...draftOf(article), available: article.status === 'paused' } });
    this.quick = command.key;
    return this.send(command);
  }
  /** Derselbe Vorgang mit derselben Kennung. Der Server zählt ihn nur einmal. */
  async retry(): Promise<Saved | undefined> {
    const { pending, saving } = this.value;
    return pending && !saving ? this.send(pending) : undefined;
  }
  /** Nach einer Ablehnung, wenn der aktuelle Stand noch nicht geladen werden konnte. */
  async reload() {
    const menu = await this.load();
    const { editing } = this.value;
    if (menu && editing) this.update({ editing: rebase(editing, menu) });
  }

  private async send(command: MenuCommand): Promise<Saved | undefined> {
    const fromRow = command.key === this.quick;
    this.update({ saving: true, notice: '' });
    try {
      const menu = this.accept(await this.connection.saveArticle(command));
      const { editing } = this.value;
      if (editing && !fromRow && concerns(editing, command)) this.update({ editing: null, photo: null });
      // Ein eigener Schnellgriff daneben ist kein fremder Eingriff: Die offene Maske folgt still dem neuen Stand.
      else if (editing) this.update({ editing: { ...rebase(editing, menu), conflict: editing.conflict } });
      return { title: fromRow ? command.reason : 'Gespeichert', detail: command.article.name };
    } catch (error) {
      if (error instanceof Declined) await this.declined(command, error, fromRow);
      else if (!this.connection.menuPending) this.refuse(command, message(error), fromRow);
      return undefined;
    } finally {
      this.update({ saving: false, pending: this.connection.menuPending });
    }
  }
  private refuse(command: MenuCommand, text: string, fromRow: boolean) {
    if (fromRow) return this.update({ notice: `„${command.article.name}“: ${text}` });
    const { editing } = this.value;
    if (editing && concerns(editing, command)) this.update({ editing: { ...editing, error: { field: fieldFor(text), message: text } } });
  }
  private async declined(command: MenuCommand, { message: text, outdated }: Declined, fromRow: boolean) {
    if (!outdated && (fromRow || concerns(this.value.editing, command))) return this.refuse(command, text, fromRow);
    const before = this.value.menu;
    const menu = await this.load();
    if (fromRow) {
      const { editing } = this.value;
      if (menu && editing) {
        const next = rebase(editing, menu);
        this.update({ editing: { ...next, conflict: next.conflict?.length ? next.conflict : editing.conflict } });
      }
      const known = before && menuArticles(before).find(article => article.id === articleId(command));
      const changed = known && menu ? rebase(edit(before, known), menu).conflict ?? [] : [];
      return this.update({ notice: `„${command.article.name}“ wurde nicht geändert, weil inzwischen jemand gespeichert hat. ${
        changed.length ? changed.join('. ') + '.' : menu ? 'Tippe einfach noch einmal.' : 'Lade zuerst den aktuellen Stand.'}` });
    }
    const editing = concerns(this.value.editing, command) ? this.value.editing! : resume(command);
    const next = menu ? rebase(editing, menu) : { ...editing, stale: true as const };
    this.update({ editing: outdated ? next : { ...next, conflict: undefined, error: next.error ?? { field: fieldFor(text), message: text } } });
    const { item } = next;
    if (item?.hasPhoto && !item.photoId && next.draft.photo === undefined && this.value.photo?.id !== item.id) void this.loadPhoto(item.id);
  }
}
