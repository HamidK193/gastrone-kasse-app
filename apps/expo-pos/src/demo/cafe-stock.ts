// Lager in den Einstellungen: Zutaten, Ordner, Zählung und Rezepturen. Ohne React und ohne Netz.
// Maßgeblich prüft der Server (scripts/pilot/management-store.ts und stock-folders.ts). Mengen sind ganze Gramm, Milliliter oder Stück.
import type { StockAction, StockOverview, StockUnit } from '../../../../packages/owner/management';
import { byName } from '../../../../packages/shift/sort';
import { starterFolders } from '../../../../packages/owner/stock-starter';
import { clean, follow, nameKey, type Area } from './cafe-way';

export type Supply = StockOverview['supplies'][string];
export type RecipeRow = { id: string; amount: string };
/** `folderId: null` heißt „Ohne Ordner“. */
type Fresh = { name: string; unit: StockUnit; folderId: string | null };
export type RecipeEdit = {
  kind: 'recipe'; productId: string; rows: RecipeRow[];
  /** Suchtext im Blatt „Zutat hinzufügen“, solange es offen ist. */
  adding?: string;
  /** Neue Zutat aus diesem Blatt. Sie wird für sich gespeichert und steht danach in der Rezeptur. */
  fresh?: Fresh;
};
export type StockDraft =
  /** Eingetippte Mengen je Zutat. Jede wird ein eigener Befehl. */
  | { kind: 'count'; values: Record<string, string> }
  | { kind: 'new' } & Fresh
  | { kind: 'supply'; id: string } & Fresh
  | { kind: 'remove'; id: string }
  | { kind: 'folder'; id?: string; name: string }
  | { kind: 'removeFolder'; id: string }
  /** Ohne `folderId` läuft noch die Auswahl. */
  | { kind: 'move'; ids: string[]; folderId?: string | null }
  | { kind: 'sort'; folders: { name: string; ids: string[] }[] }
  | RecipeEdit;

export const noFolder = 'Ohne Ordner';
export const stockLimits = { name: 60, folder: 40, folders: 60, amount: 9, recipe: 6 } as const;
export const unitNames: Record<StockUnit, string> = { g: 'Gramm', ml: 'Milliliter', Stück: 'Stück' };
export const recipeCount = (count: number) => count === 1 ? '1 Rezeptur' : `${count} Rezepturen`;
export const supplyCount = (count: number) => count === 1 ? '1 Zutat' : `${count} Zutaten`;
/** 3200 ml sind „3,2 l“, 250 ml bleiben „250 ml“. */
export function formatAmount(value: number, unit: StockUnit) {
  const large = unit !== 'Stück' && value >= 1000 && value % 10 === 0;
  return large ? `${(value / 1000).toLocaleString('de-DE')} ${unit === 'ml' ? 'l' : 'kg'}` : `${value.toLocaleString('de-DE')} ${unit}`;
}
/** Nie eine 0, solange niemand gezählt hat. */
export const levelText = ({ amount, unit, countedAt }: Supply) => countedAt === null ? 'Noch nicht gezählt' : formatAmount(amount, unit);

/** Ordner nach Name, „Ohne Ordner“ (`id: null`) zuletzt und nur mit Inhalt. Ein unbekannter Ordner zählt als keiner, damit nichts verschwindet. */
export type FolderView = { id: string | null; name: string; rows: Supply[]; counted: number };
export function folderViews({ supplies, folders = [] }: StockOverview): FolderView[] {
  const rows = Object.values(supplies).sort(byName), known = new Set(folders.map(({ id }) => id));
  const view = (id: string | null, name: string, inside: Supply[]): FolderView => ({ id, name, rows: inside, counted: inside.filter(({ countedAt }) => countedAt !== null).length });
  const loose = rows.filter(({ folderId }) => !folderId || !known.has(folderId));
  return [...[...folders].sort(byName).map(({ id, name }) => view(id, name, rows.filter(({ folderId }) => folderId === id))), ...(loose.length ? [view(null, noFolder, loose)] : [])];
}
export function countText({ rows: { length }, counted }: Pick<FolderView, 'rows' | 'counted'>) {
  if (!length) return 'Leer';
  return counted === length ? 'Alle gezählt' : counted ? `${counted} von ${length} gezählt` : 'Noch nicht gezählt';
}
/** Jedes Wort muss im Namen vorkommen, gleich in welchem Ordner. */
export function searchSupplies({ supplies }: Pick<StockOverview, 'supplies'>, query: string): Supply[] {
  const words = nameKey(query).split(' ').filter(Boolean);
  return Object.values(supplies).filter(({ name }) => words.every(word => nameKey(name).includes(word))).sort(byName);
}
export const folderOf = ({ folders = [] }: Pick<StockOverview, 'folders'>, id?: string | null) => folders.find(folder => folder.id === id);
export const folderName = (state: Pick<StockOverview, 'folders'>, id?: string | null) => folderOf(state, id)?.name ?? noFolder;
/** Artikel, deren Rezeptur diese Zutat nennt. */
export const usedIn = ({ recipes }: Pick<StockOverview, 'recipes'>, id: string) => Object.keys(recipes).filter(product => recipes[product].some(row => row.id === id));
/** Erste Ordner aus den bisherigen festen Gruppen. Eigene Zutaten ohne feste Gruppe bleiben „Ohne Ordner“. */
export function firstFolders({ supplies }: Pick<StockOverview, 'supplies'>) {
  const rows = Object.values(supplies).sort(byName);
  // Der Kassendienst bildet die Kennung aus dem ersten Namen. Darüber findet auch eine umbenannte Zutat ihre Gruppe.
  const groups = starterFolders.map(({ name, supplies: names }) => ({ name, names: new Set(names.map(same)), keys: new Set(names.map(entry => 'z-' + nameKey(entry).replaceAll(' ', '-').slice(0, 40))) }));
  const groupOf = (row: Supply) => (groups.find(({ names }) => names.has(same(row.name))) ?? groups.find(({ keys }) => keys.has(row.id)))?.name;
  return groups.map(({ name }) => ({ name, ids: rows.filter(row => groupOf(row) === name).map(({ id }) => id) })).filter(({ ids }) => ids.length);
}

export const savedRecipe = ({ recipes }: Pick<StockOverview, 'recipes'>, productId: string): RecipeRow[] => (recipes[productId] ?? []).map(({ id, amount }) => ({ id, amount: String(amount) }));
/** Die Reihenfolge der Zutaten hat keine Bedeutung. */
const sameRecipe = (a: RecipeRow[], b: RecipeRow[]) => a.length === b.length && a.every(row => b.some(other => other.id === row.id && other.amount.trim() === row.amount.trim()));
/** Eigenes behalten, Fremdes übernehmen, Überschneidungen beim Namen nennen. */
function rebaseRecipe(before: StockOverview, after: StockOverview, draft: RecipeEdit) {
  const [old, next] = [before, after].map(state => savedRecipe(state, draft.productId));
  const find = (rows: RecipeRow[], id: string) => rows.find(row => row.id === id);
  const notes: string[] = [];
  const now = ({ id, amount }: RecipeRow) => `„${after.supplies[id]?.name}“ jetzt ${formatAmount(Number(amount), after.supplies[id]?.unit)}`;
  const rows = draft.rows.flatMap(row => {
    const was = find(old, row.id), is = find(next, row.id), mine = was?.amount !== row.amount;
    if (!after.supplies[row.id]) {
      notes.push(`„${before.supplies[row.id]?.name ?? 'Eine Zutat'}“ gibt es nicht mehr`);
      return [];
    }
    if (is && is.amount !== was?.amount && is.amount !== row.amount) notes.push(now(is));
    if (!is && was) notes.push(`„${after.supplies[row.id].name}“ ist entfernt`);
    return is && !mine ? [is] : !is && was && !mine ? [] : [row];
  });
  for (const row of next) if (!find(draft.rows, row.id)) {
    const was = find(old, row.id);
    if (!was) rows.push(row);
    // Hier entfernt, anderswo neu oder geändert: Neues kommt dazu, Entferntes bleibt weg.
    if (was?.amount !== row.amount) notes.push(now(row));
  }
  return { rows, notes };
}

const same = (name: string) => clean(name).replace(/\s+/g, ' ').toLocaleLowerCase('de');
const tidy = (name: string) => clean(name).replace(/\s+/g, ' ');
const nameProblem = (rows: { id: string; name: string }[], name: string, own: string | undefined, taken: string) =>
  !tidy(name) ? 'Name fehlt' : rows.some(row => row.id !== own && same(row.name) === same(name)) ? taken : undefined;
const whole = (text: string, digits: number) => new RegExp(`^\\d{1,${digits}}$`).test(text.trim());
const typed = (values: Record<string, string>) => Object.entries(values).filter(([, value]) => value.trim());
const place = ({ folderId }: Pick<Supply, 'folderId'>, state: StockOverview) => folderOf(state, folderId)?.id ?? null;
const starter = (state: StockOverview, { name, unit, folderId }: Fresh): StockAction => {
  const folder = folderOf(state, folderId)?.name;
  return { kind: 'starter', supplies: [{ name: tidy(name), unit, ...(folder ? { folder } : null) }] };
};

function changes(state: StockOverview, draft: StockDraft): string[] {
  switch (draft.kind) {
    case 'count': {
      const { length } = typed(draft.values);
      return length ? [length === 1 ? '1 Menge eingetragen' : `${length} Mengen eingetragen`] : [];
    }
    case 'new': return tidy(draft.name) ? ['Neue Zutat'] : [];
    case 'supply': {
      const now = state.supplies[draft.id];
      return now ? [tidy(draft.name) !== now.name && 'Name geändert', draft.unit !== now.unit && 'Einheit geändert', draft.folderId !== place(now, state) && 'Ordner geändert'].filter(text => text !== false) : [];
    }
    case 'remove': return state.supplies[draft.id] ? ['Zutat entfernt'] : [];
    case 'folder': return draft.id ? tidy(draft.name) !== folderOf(state, draft.id)?.name ? ['Name geändert'] : [] : tidy(draft.name) ? ['Neuer Ordner'] : [];
    case 'removeFolder': return folderOf(state, draft.id) ? ['Ordner gelöscht'] : [];
    case 'move': return draft.folderId !== undefined && draft.ids.some(id => state.supplies[id] && place(state.supplies[id], state) !== draft.folderId) ? [`${supplyCount(draft.ids.length)} verschoben`] : [];
    case 'sort': return draft.folders.length ? [draft.folders.length === 1 ? '1 Ordner' : `${draft.folders.length} Ordner`] : [];
    case 'recipe': {
      if (draft.fresh) return ['Neue Zutat'];
      const saved = savedRecipe(state, draft.productId);
      return sameRecipe(draft.rows, saved) ? [] : [!saved.length ? 'Neue Rezeptur' : draft.rows.length ? 'Rezeptur geändert' : 'Rezeptur gelöscht'];
    }
  }
}

export const stockArea: Area<'lager', StockDraft> = {
  way: 'lager',
  version: state => state.version,
  seen: command => command.version,
  subject({ action }, state) {
    const name = (id: string) => state?.supplies[id]?.name ?? 'Zutat';
    switch (action.kind) {
      case 'count': return `${name(action.id)} gezählt`;
      case 'starter': return action.supplies.map(supply => supply.name).join(', ');
      case 'recipe': return 'Rezeptur';
      case 'remove': return `${name(action.id)} entfernt`;
      case 'removeFolder': return `${state ? folderName(state, action.id) : 'Ordner'} gelöscht`;
      case 'move': return action.ids.length === 1 ? name(action.ids[0]) : `${supplyCount(action.ids.length)} verschoben`;
      case 'sortIntoFolders': return 'Zutatenordner';
      case 'planning': return name(action.id);
      default: return action.name;
    }
  },
  sum: commands => commands.every(({ action }) => action.kind === 'count') ? `${supplyCount(commands.length)} gezählt` : undefined,
  changes,
  problem(state, draft) {
    const { supplies, folders = [] } = state;
    const inUse = (id: string) => { const { length } = usedIn(state, id); return length ? `Steht noch in ${recipeCount(length)}` : undefined; };
    const taken = (name: string, own?: string) => nameProblem(Object.values(supplies), name, own, 'Diese Zutat gibt es schon');
    switch (draft.kind) {
      case 'count': return typed(draft.values).filter(([, value]) => !whole(value, stockLimits.amount)).map(([id]) => `${supplies[id]?.name}: ganze Zahl in ${supplies[id]?.unit} eintragen`)[0];
      case 'new': return taken(draft.name);
      case 'supply': return taken(draft.name, draft.id) ?? (supplies[draft.id]?.unit !== draft.unit ? inUse(draft.id) : undefined);
      case 'remove': return inUse(draft.id);
      case 'folder': return nameProblem(folders, draft.name, draft.id, 'Diesen Ordner gibt es schon') ?? (!draft.id && folders.length >= stockLimits.folders ? `Höchstens ${stockLimits.folders} Ordner` : undefined);
      case 'recipe': {
        if (draft.fresh) return taken(draft.fresh.name);
        const wrong = draft.rows.find(({ amount }) => !whole(amount, stockLimits.recipe) || !Number(amount));
        return wrong && `${supplies[wrong.id]?.name}: ${wrong.amount.trim() ? `ganze Zahl in ${supplies[wrong.id]?.unit} eintragen` : 'Menge fehlt'}`;
      }
      default: return undefined;
    }
  },
  command(key, state, draft) {
    const action = ((): StockAction => {
      switch (draft.kind) {
        case 'count': {
          const [id, value] = typed(draft.values).sort(([a], [b]) => byName(state.supplies[a], state.supplies[b]))[0];
          return { kind: 'count', id, amount: Number(value) };
        }
        case 'new': return starter(state, draft);
        case 'supply': {
          const { id, unit, folderId } = draft, name = tidy(draft.name), now = state.supplies[id];
          return name !== now.name || unit !== now.unit ? { kind: 'edit', id, name, unit } : { kind: 'move', ids: [id], folderId };
        }
        case 'folder': return draft.id ? { kind: 'renameFolder', id: draft.id, name: tidy(draft.name) } : { kind: 'folder', name: tidy(draft.name) };
        case 'move': return { kind: 'move', ids: draft.ids, folderId: draft.folderId ?? null };
        case 'sort': return { kind: 'sortIntoFolders', folders: draft.folders };
        case 'recipe': return draft.fresh ? starter(state, draft.fresh)
          : { kind: 'recipe', productId: draft.productId, ingredients: draft.rows.map(({ id, amount }) => ({ id, amount: Number(amount) })) };
        default: return draft;
      }
    })();
    return { key, version: state.version, action };
  },
  rest(draft, { action }, state) {
    if (draft.kind === 'count' && action.kind === 'count') {
      const { [action.id]: _, ...values } = draft.values;
      return typed(values).length ? { draft: { kind: 'count', values }, next: true } : null;
    }
    // Name und Einheit sind gespeichert, der Ordner folgt als eigener Befehl.
    if (draft.kind === 'supply' && action.kind === 'edit') {
      const now = state.supplies[draft.id];
      return now && draft.folderId !== place(now, state) ? { draft: { ...draft, name: now.name, unit: now.unit }, next: true } : null;
    }
    if (draft.kind === 'recipe' && action.kind === 'starter') {
      const added = Object.values(state.supplies).find(({ name }) => same(name) === same(action.supplies[0].name));
      const { productId, rows } = draft;
      return { draft: { kind: 'recipe', productId, rows: added ? [...rows, { id: added.id, amount: '' }] : rows } };
    }
    return null;
  },
  resume({ action }, state) {
    switch (action.kind) {
      case 'count': return { kind: 'count', values: { [action.id]: String(action.amount) } };
      case 'starter': {
        const [{ name, unit, folder }] = action.supplies;
        return { kind: 'new', name, unit, folderId: state?.folders?.find(row => row.name === folder)?.id ?? null };
      }
      case 'recipe': return { kind: 'recipe', productId: action.productId, rows: action.ingredients.map(({ id, amount }) => ({ id, amount: String(amount) })) };
      case 'edit': return { ...action, kind: 'supply', folderId: (state && state.supplies[action.id] ? place(state.supplies[action.id], state) : null) };
      case 'renameFolder': return { ...action, kind: 'folder' };
      case 'sortIntoFolders': return { ...action, kind: 'sort' };
      case 'create': case 'planning': return null;
      default: return action;
    }
  },
  rebase(before, after, draft) {
    const notes: string[] = [];
    const gone = (id: string) => { notes.push(`„${before.supplies[id]?.name ?? 'Eine Zutat'}“ gibt es nicht mehr`); };
    /** Ein Ordner, den es nicht mehr gibt, wird „Ohne Ordner“. */
    const kept = (folderId: string | null) => {
      if (!folderId || folderOf(after, folderId)) return folderId;
      notes.push(`Den Ordner „${folderName(before, folderId)}“ gibt es nicht mehr`);
      return null;
    };
    switch (draft.kind) {
      case 'count': return { draft: { ...draft, values: Object.fromEntries(typed(draft.values).filter(([id]) => {
        const was = before.supplies[id], now = after.supplies[id];
        if (!now) gone(id);
        else if (was && was.unit !== now.unit) notes.push(`„${now.name}“ zählt jetzt in ${unitNames[now.unit]}, bitte neu eintragen`);
        else {
          if (was && was.countedAt !== now.countedAt) notes.push(`„${now.name}“ ist inzwischen gezählt: ${levelText(now)}`);
          return true;
        }
        return false;
      })) }, notes };
      case 'new': return { draft: { ...draft, folderId: kept(draft.folderId) }, notes };
      case 'supply': {
        const was = before.supplies[draft.id], now = after.supplies[draft.id];
        if (!was || !now) {
          if (!now) gone(draft.id);
          return { draft, notes };
        }
        if (was.name !== now.name) notes.push(`Name jetzt „${now.name}“`);
        if (was.unit !== now.unit) notes.push(`Einheit jetzt ${unitNames[now.unit]}`);
        const [old, next] = [place(was, before), place(now, after)];
        const folderId = follow(draft.folderId, old, next);
        if (old !== next) notes.push(`Ordner jetzt „${folderName(after, next)}“`);
        return { draft: { ...draft, name: follow(draft.name, was.name, now.name), unit: follow(draft.unit, was.unit, now.unit), folderId: kept(folderId) }, notes };
      }
      case 'folder': {
        const [was, now] = [folderOf(before, draft.id), folderOf(after, draft.id)];
        if (!draft.id || was?.name === now?.name) return { draft, notes };
        notes.push(now ? `Name jetzt „${now.name}“` : `Den Ordner „${was?.name}“ gibt es nicht mehr`);
        return { draft: now ? { ...draft, name: follow(draft.name, was?.name ?? '', now.name) } : { kind: 'folder', name: draft.name }, notes };
      }
      case 'move': {
        const ids = draft.ids.filter(id => { if (!after.supplies[id]) gone(id); return !!after.supplies[id]; });
        const { folderId } = draft;
        // Ohne den gewählten Ordner geht es zurück zur Auswahl.
        return { draft: { kind: 'move', ids, ...(folderId === undefined || kept(folderId) !== folderId ? null : { folderId }) }, notes };
      }
      case 'sort': return { draft: { ...draft, folders: after.folders?.length ? draft.folders.map(({ name, ids }) => ({ name, ids: ids.filter(id => after.supplies[id]) })) : firstFolders(after) }, notes };
      case 'recipe': {
        const next = rebaseRecipe(before, after, draft);
        return { draft: { ...draft, rows: next.rows, ...(draft.fresh ? { fresh: { ...draft.fresh, folderId: kept(draft.fresh.folderId) } } : null) }, notes: [...notes, ...next.notes] };
      }
      default: return { draft, notes };
    }
  },
};
