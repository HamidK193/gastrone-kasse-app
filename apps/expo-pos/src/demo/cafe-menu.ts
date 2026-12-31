// Sortiment in den Einstellungen: Zeilen, Eingabe, Prüfung und Befehl. Ohne React und ohne Netz.
// Maßgeblich prüft der Server (scripts/pilot/management-store.ts). Hier steht, was die Maske vorher sagen kann.
import { gtinKey, gtinLimit } from '../../../../packages/shift/gtin';
import type { PilotItem } from '../../../../packages/shift/pilot';
import { byName } from '../../../../packages/shift/sort';
import type { TaxKind } from '../../../../packages/shift/tax';
import type { MenuCommand, MenuState } from './cafe-protocol';
import { markOf, marksIn, suggestedMarks, taxName, unmarked, withMarks } from './cafe-tax';
import { matchesSearch } from './shared-order';

export type ArticleStatus = 'offered' | 'paused' | 'unpriced';
export const statusName: Record<ArticleStatus, string> = {
  offered: 'Wird angeboten', paused: 'Pausiert', unpriced: 'Ohne Preis',
};
export type MenuArticle = PilotItem & { status: ArticleStatus; groupName: string; station: 'bar' | 'kueche'; hasPhoto: boolean;
  /** Kennung des Fotos. Fehlt ohne Foto und bei einem älteren Kassendienst. */
  photoId?: string };

/** Alle Artikel von A bis Z nach ihrem Namen, gleich in welcher Warengruppe. Pausieren verschiebt keine Zeile. */
export function menuArticles({ profile, paused, withPhoto, photoIds = {} }: MenuState): MenuArticle[] {
  const groups = new Map(profile.groups.map(group => [group.id, group]));
  const photos = new Set(withPhoto);
  const rows = (items: PilotItem[], status: ArticleStatus) => items.map((item): MenuArticle => ({
    ...item, status, hasPhoto: photos.has(item.id), ...(photoIds[item.id] ? { photoId: photoIds[item.id] } : null),
    groupName: groups.get(item.groupId)?.name ?? 'Ohne Warengruppe', station: groups.get(item.groupId)?.station === 'Küche' ? 'kueche' : 'bar',
  }));
  return [...rows(profile.items, 'offered'), ...rows(profile.unpriced ?? [], 'unpriced'), ...rows(paused, 'paused')]
    .sort((a, b) => byName(a, b) || a.id.localeCompare(b.id));
}

/** Eine Auswahl zur Zeit: alle, ein Zustand oder eine Warengruppe. Die Suche gilt innerhalb der Auswahl. */
export type MenuFilter = { query: string; status?: 'paused' | 'unpriced'; group?: string };
export function filterArticles(articles: MenuArticle[], { query, status, group }: MenuFilter) {
  const code = gtinKey(query.trim());
  return articles.filter(article => (!status || article.status === status) && (!group || article.groupId === group)
    && (!query.trim() || matchesSearch(`${article.name} ${article.groupName}`, query) || (!!code && !!article.gtins?.some(other => gtinKey(other) === code))));
}

/** Eingabe wie 4,50 in ganzen Cent. Leer ergibt 0, eine ungültige Eingabe `undefined`. */
export function priceCents(input: string): number | undefined {
  const text = input.replace('€', '').trim();
  if (!text) return 0;
  const match = /^(\d{0,4})(?:[.,](\d{0,2}))?$/.exec(text);
  if (!match || !/\d/.test(text)) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
export function priceInput(cents: number) {
  const rest = cents % 100;
  return cents ? `${(cents - rest) / 100},${String(rest).padStart(2, '0')}` : '';
}

export type ArticleDraft = {
  name: string; price: string; detail: string; groupId: string;
  /** Wunsch „Anbieten“. Ohne Preis bleibt der Artikel trotzdem unsichtbar für die Kasse. */
  available: boolean;
  /** Neues Bild als Daten-URL, `null` entfernt es, ohne Angabe bleibt es unverändert. */
  photo?: string | null;
  /** Eigene Liste der Barcodes, ohne Angabe bleiben die gespeicherten. */
  gtins?: string[];
  /** Was gerade im Feld „Barcode“ steht. Es zählt beim Speichern mit. */
  code?: string;
  /** Eigene Steuerart, `null` heißt „Wie Kategorie“, ohne Angabe bleibt die gespeicherte. */
  tax?: TaxKind | null;
  /** Auswahl, bei der ein Milchgetränk keines mehr ist (`markOf`), ohne Angabe bleibt die gespeicherte. */
  noMilk?: string[];
};
export type DraftField = 'name' | 'price' | 'detail' | 'groupId' | 'tax' | 'photo' | 'gtins' | 'reason';
export type Editing = {
  /** Stand des Sortiments, auf dem diese Eingabe beruht. */
  revision: number;
  /** Ohne Artikel ist es ein neuer. */
  item: MenuArticle | null;
  /** Ausgangswerte. Fehlen sie nach einem Neustart, gilt jede Angabe als eigene Eingabe. */
  start: ArticleDraft | null;
  draft: ArticleDraft;
  reason: string;
  /** Was inzwischen auf einem anderen Gerät geändert wurde. Leer heißt: an diesem Artikel nichts. */
  conflict?: string[];
  /** Der aktuelle Stand fehlt noch. Vorher lässt sich nichts speichern. */
  stale?: true;
  error?: { field?: DraftField; message: string };
};

export function draftOf(item: MenuArticle): ArticleDraft {
  return { name: item.name, price: priceInput(item.cents), detail: item.detail, groupId: item.groupId, available: item.status !== 'paused' };
}
export function edit(menu: MenuState, item: MenuArticle | null, groupId = ''): Editing {
  const start = item ? draftOf(item) : { name: '', price: '', detail: '', groupId, available: true };
  return { revision: menu.profile.revision, item, start, draft: start, reason: '' };
}

/** Angeboten wird nur, was einen Preis hat. */
export const offers = (draft: ArticleDraft) => draft.available && !!priceCents(draft.price);
const text = (value: string) => value.normalize('NFC').trim();

const sameCode = (a: string) => (b: string) => a === b || (!!gtinKey(a) && gtinKey(a) === gtinKey(b));
const codeKeys = (codes: string[] = []) => codes.map(code => gtinKey(code) ?? code).join();
/** Barcodes in der Liste, noch ohne das Feld. */
export const listedCodes = ({ item, draft }: Pick<Editing, 'item' | 'draft'>) => draft.gtins ?? item?.gtins ?? [];
/** Alle Barcodes, wie sie gespeichert würden, samt dem im Feld. */
function codesOf(editing: Pick<Editing, 'item' | 'draft'>) {
  const listed = listedCodes(editing);
  const typed = editing.draft.code?.trim();
  return typed && !listed.some(sameCode(typed)) ? [...listed, typed] : listed;
}
const codesChanged = (editing: Editing) => codeKeys(codesOf(editing)) !== codeKeys(editing.item?.gtins);
/** Barcode vom Scanner oder aus dem Feld übernehmen. Ein ungültiger oder einer zu viel bleibt im Feld stehen. */
export function addCode(editing: Editing, code: string): Pick<ArticleDraft, 'gtins' | 'code'> {
  const { gtins } = editing.draft;
  const listed = listedCodes(editing);
  const next = code.trim();
  if (listed.some(sameCode(next)) || !next) return { gtins, code: '' };
  return !gtinKey(next) || listed.length >= gtinLimit ? { gtins, code: next } : { gtins: [...listed, next], code: '' };
}
export const removeCode = (editing: Editing, code: string): Pick<ArticleDraft, 'gtins'> => ({ gtins: listedCodes(editing).filter(other => other !== code) });

type Edited = Pick<Editing, 'item' | 'draft'>;
/** Steuerart, wie sie gespeichert würde. `null`: Es gilt die der Warengruppe. */
export const taxOf = ({ item, draft }: Edited): TaxKind | null => draft.tax === undefined ? item?.tax ?? null : draft.tax;
/** Markierte Auswahl, wie sie gespeichert würde. */
export const marksOf = ({ item, draft }: Edited) => draft.noMilk ?? (item ? marksIn(item) : []);
/** Ein neues Milchgetränk ohne Markierung bekommt den Vorschlag nach den Namen. Jede andere Steuerart lässt die Auswahl, wie sie war. */
export function chooseTax(editing: Edited, tax: TaxKind | null): Pick<ArticleDraft, 'tax' | 'noMilk'> {
  const { item, draft } = editing;
  if (tax !== 'milchgetraenk') return { tax, noMilk: undefined };
  return { tax, noMilk: taxOf(editing) === tax || marksOf(editing).length || !item ? draft.noMilk : suggestedMarks(item) };
}
export function toggleMark(editing: Edited, mark: string): Pick<ArticleDraft, 'noMilk'> {
  const marks = marksOf(editing);
  return { noMilk: marks.includes(mark) ? marks.filter(other => other !== mark) : [...marks, mark] };
}
const taxChanged = (editing: Edited) => taxOf(editing) !== (editing.item?.tax ?? null);
const marksChanged = ({ item, draft: { noMilk } }: Edited) => !!item && !!noMilk
  && item.modifierGroups.some(group => group.options.some(option => noMilk.includes(markOf(group, option)) !== !!option.noMilk));

/** Kurze Beschreibung der eigenen Änderung, zugleich Vorschlag für den Grund. */
export function changesOf(editing: Editing): string[] {
  const { item, start, draft } = editing;
  if (!item) {
    const touched = !start || text(draft.name) || draft.price.trim() || text(draft.detail) || draft.photo || draft.groupId !== start.groupId || codesChanged(editing) || taxChanged(editing);
    return touched ? ['Neu angelegt'] : [];
  }
  const cents = priceCents(draft.price);
  const offered = item.status === 'offered';
  return [
    cents !== undefined && offers(draft) !== offered && (offered ? 'Pausiert' : item.status === 'paused' ? 'Wieder angeboten' : 'Wird angeboten'),
    text(draft.name) !== item.name && 'Name geändert',
    cents !== item.cents && (item.cents ? 'Preis geändert' : 'Preis eingetragen'),
    draft.groupId !== item.groupId && 'Warengruppe geändert',
    taxChanged(editing) ? 'Steuer geändert' : marksChanged(editing) && 'Steuer der Auswahl geändert',
    text(draft.detail) !== item.detail && 'Beschreibung geändert',
    codesChanged(editing) && 'Barcode geändert',
    draft.photo ? 'Bild geändert' : draft.photo === null && item.hasPhoto && 'Bild entfernt',
  ].filter((label): label is string => !!label);
}

/** Nur eigene Änderungen werden geprüft, genauso streng wie im Server. Ein Barcode gehört zu genau einem Artikel, auch einem pausierten. */
function codeProblem(editing: Editing, menu: MenuState): { gtins: string } | null {
  if (!codesChanged(editing)) return null;
  const codes = codesOf(editing);
  if (codes.some(code => !gtinKey(code))) return { gtins: 'Barcode ist unvollständig oder falsch' };
  if (codes.length > gtinLimit) return { gtins: `Höchstens ${gtinLimit} Barcodes je Artikel` };
  for (const other of [...menu.profile.items, ...menu.profile.unpriced ?? [], ...menu.paused]) {
    const taken = other.id !== editing.item?.id && codes.find(code => other.gtins?.some(sameCode(code)));
    if (taken) return { gtins: `Barcode ${taken} hat schon „${other.name}“` };
  }
  return null;
}

/** Was vor dem Speichern noch fehlt, je Feld in Worten. */
export function problemsOf(editing: Editing, menu: MenuState): Partial<Record<DraftField, string>> {
  const { item, draft } = editing;
  const cents = priceCents(draft.price);
  return {
    ...(text(draft.name) ? null : { name: 'Name fehlt' }),
    ...(cents === undefined ? { price: 'Preis bitte wie 4,50 eingeben' } : !cents && item?.cents ? { price: 'Preis fehlt' } : null),
    ...(menu.profile.groups.some(group => group.id === draft.groupId) ? null : { groupId: 'Warengruppe fehlt' }),
    ...codeProblem(editing, menu),
  };
}

/** Genau die Felder des Servers. Auswahl und Vornotizen gehen unverändert mit. Barcodes und Steuerart nur, wenn sie jemand geändert hat: Fehlen sie, behält der Server seine. */
export function commandOf(key: string, editing: Editing): MenuCommand {
  const { item, draft, revision } = editing;
  const article = {
    name: text(draft.name), detail: text(draft.detail), groupId: draft.groupId, cents: priceCents(draft.price) ?? 0, available: offers(draft),
    modifierGroups: withMarks(item?.modifierGroups ?? [], draft.noMilk), notePresets: item?.notePresets ?? [],
    ...(draft.photo === undefined ? null : { photo: draft.photo }),
    ...(codesChanged(editing) ? { gtins: codesOf(editing) } : null),
    ...(taxChanged(editing) ? { tax: taxOf(editing) } : null),
  };
  const command = { key, revision, reason: editing.reason.trim() || changesOf(editing).join(', ') || 'Artikel bearbeitet' };
  return item ? { ...command, article: { id: item.id, ...article } } : { ...command, article };
}
export const articleId = ({ article }: MenuCommand) => 'id' in article ? article.id : null;

const fields = ['name', 'price', 'detail', 'groupId', 'available'] as const;
function same(field: typeof fields[number], a: ArticleDraft, b: ArticleDraft) {
  if (field === 'available') return a.available === b.available;
  const cents = field === 'price' ? priceCents(a.price) : undefined;
  return cents !== undefined ? cents === priceCents(b.price) : text(a[field]) === text(b[field]);
}

function nowSaved(field: typeof fields[number], now: MenuArticle) {
  switch (field) {
    case 'name': return `Name jetzt „${now.name}“`;
    case 'price': return now.cents ? `Preis jetzt ${priceInput(now.cents)} €` : 'Preis jetzt leer';
    case 'detail': return now.detail ? `Beschreibung jetzt „${now.detail}“` : 'Beschreibung jetzt leer';
    case 'groupId': return `Warengruppe jetzt ${now.groupName}`;
    case 'available': return now.status === 'paused' ? 'Jetzt pausiert' : 'Wird jetzt angeboten';
  }
}

/** Setzt die Eingabe auf den aktuellen Stand: Eigene Änderungen bleiben, alles andere folgt dem Server. */
export function rebase(editing: Editing, menu: MenuState): Editing {
  const { item, draft, start } = editing;
  const { stale, error, ...rest } = editing;
  if (!item) return { ...rest, revision: menu.profile.revision, conflict: [] };
  const now = menuArticles(menu).find(article => article.id === item.id);
  if (!now) return { ...rest, stale: true, error: { message: 'Diesen Artikel gibt es im Sortiment nicht mehr.' } };
  const current = draftOf(now);
  const mine = { ...draft };
  if (start) for (const field of fields) if (same(field, start, draft)) Object.assign(mine, { [field]: current[field] });
  if (draft.gtins && start) {
    // Beide Seiten behalten: der neue Stand, ohne was hier entfernt, und mit dem, was hier dazugekommen ist.
    const [before, after] = [item.gtins ?? [], now.gtins ?? []];
    mine.gtins = [...after.filter(code => !before.some(sameCode(code)) || draft.gtins!.some(sameCode(code))),
      ...draft.gtins.filter(code => !before.some(sameCode(code)) && !after.some(sameCode(code)))];
  }
  const [marked, markedNow] = [marksIn(item), marksIn(now)];
  if (draft.noMilk && taxOf({ item: now, draft }) !== 'milchgetraenk') delete mine.noMilk;
  else if (draft.noMilk && start) {
    // Wie bei den Barcodes: der neue Stand, ohne was hier abgewählt, und mit dem, was hier dazugekommen ist.
    mine.noMilk = [...markedNow.filter(mark => !marked.includes(mark) || draft.noMilk!.includes(mark)),
      ...draft.noMilk.filter(mark => !marked.includes(mark) && !markedNow.includes(mark))];
  }
  const conflict = fields.filter(field => !same(field, start ?? draft, current)).map(field => nowSaved(field, now));
  if (start && JSON.stringify([unmarked(item.modifierGroups), item.notePresets]) !== JSON.stringify([unmarked(now.modifierGroups), now.notePresets])) {
    conflict.push('Auswahl geändert');
  }
  const taxNow = now.tax ?? null;
  if ((start ? item.tax ?? null : draft.tax === undefined ? taxNow : draft.tax) !== taxNow) conflict.push(`Steuer jetzt ${taxNow ? taxName[taxNow] : 'wie Kategorie'}`);
  if ([...start ? marked : draft.noMilk ?? markedNow].sort().join() !== [...markedNow].sort().join()) conflict.push('Steuer der Auswahl geändert');
  if (codeKeys(start ? item.gtins : draft.gtins ?? now.gtins) !== codeKeys(now.gtins)) conflict.push(now.gtins?.length ? `Barcode jetzt ${now.gtins.join(', ')}` : 'Barcode jetzt leer');
  return { ...rest, revision: menu.profile.revision, item: now, start: current, draft: mine, conflict };
}

/** Eingabe aus einem gesendeten, aber nicht übernommenen Befehl, etwa nach einem Neustart der App. */
export function resume(command: MenuCommand): Editing {
  const { article } = command;
  const { name, detail, groupId, cents, photo, gtins, tax, modifierGroups } = article;
  const noMilk = marksIn(article);
  return {
    revision: command.revision, start: null, stale: true, reason: '',
    item: 'id' in article ? { ...article, tax: tax ?? undefined, modifierGroups: unmarked(modifierGroups), status: !cents ? 'unpriced' : article.available ? 'offered' : 'paused', groupName: '', station: 'bar', hasPhoto: false } : null,
    draft: { name, detail, groupId, price: priceInput(cents), available: article.available || !cents,
      ...(photo === undefined ? null : { photo }), ...(gtins === undefined ? null : { gtins }), ...(tax === undefined ? null : { tax }),
      ...(modifierGroups.some(group => group.options.some(option => option.noMilk !== undefined)) ? { noMilk } : null) },
  };
}

/** Feld, zu dem ein Fehlertext des Servers gehört. Ohne Treffer steht er über der Maske. */
export function fieldFor(message: string): DraftField | undefined {
  const places: [RegExp, DraftField][] = [
    // Zuerst: Die Ablehnung nennt oft den Namen eines anderen Artikels, in dem jedes Wort stehen kann.
    [/Barcode/, 'gtins'], [/Steuer|Milchgetränk/, 'tax'], [/Beschreibung/, 'detail'], [/Warengruppe/, 'groupId'], [/bild/i, 'photo'], [/preis/i, 'price'], [/Änderungsgrund/, 'reason'],
    [/Namen|Artikelname/, 'name'],
  ];
  return places.find(([pattern]) => pattern.test(message))?.[1];
}
