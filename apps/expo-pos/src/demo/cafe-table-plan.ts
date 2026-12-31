// Tischplan in den Einstellungen: Raster, Umsetzen, neue Tische und Abgleich. Ohne React und ohne Netz.
// Maßgeblich prüft der Server (scripts/pilot/floor-plan.ts). Gespeichert wird immer der ganze Plan.
import type { TablePlace, TablePlan } from '../../../../packages/owner/settings';
import { clean, follow, nameKey, type Area } from './cafe-way';

export type PlanArea = TablePlace['area'];
export const planAreas: PlanArea[] = ['Restaurant', 'Terrasse'];
/** `key` gilt nur in der Eingabe. Neue Tische haben noch keine Kennung vom Server. */
export type Place = Omit<TablePlace, 'id'> & { key: string; id?: number };
export type PlanDraft = { places: Place[] };
export const planLimits = { tables: 200, seats: 20, rows: 50, cols: 20, label: 24 } as const;

export const planDraft = ({ tables }: Pick<TablePlan, 'tables'>): PlanDraft => ({ places: tables.map(table => ({ ...table, key: String(table.id) })) });
export const inArea = (places: Place[], area: PlanArea) => places.filter(place => place.area === area);
export const seatsOf = (places: Pick<Place, 'seats'>[]) => places.reduce((sum, { seats }) => sum + seats, 0);
/** „12“ und „tisch  12“ meinen „Tisch 12“, damit der Name in der Kasse einheitlich bleibt. */
export function tableLabel(text: string, prefix = 'Tisch ') {
  const label = clean(text).replace(/\s+/g, ' ');
  const [, word, number] = /^(?:(tisch|terrasse) )?(\d+)$/i.exec(label) ?? [];
  return number ? (word ? word[0].toUpperCase() + word.slice(1).toLowerCase() + ' ' : prefix) + number : label;
}
/** Im Feld reicht die Nummer. */
export const shortLabel = (label: string) => label.replace(/^(?:Tisch|Terrasse) (?=\d)/, '');

/** Breite, die der Bereich hat. Neue Tische machen ihn nicht breiter. */
export const widthOf = (places: Place[], area: PlanArea) => Math.max(5, ...inArea(places, area).map(({ col }) => col + 1));
/** Raster zum Antippen mit einer freien Reihe unten. `fit`: so viele Spalten zeigt es mindestens, `spare`: so viele bleiben rechts vom letzten Tisch frei. */
export function gridOf(places: Place[], area: PlanArea, fit: number, spare = 0) {
  const here = inArea(places, area);
  const spots = new Map(here.map(place => [`${place.row}.${place.col}`, place]));
  const cols = Math.min(planLimits.cols, Math.max(fit, Math.max(0, ...here.map(({ col }) => col + 1)) + spare));
  const rows = Math.min(planLimits.rows, Math.max(3, ...here.map(({ row }) => row + 2)));
  return Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => spots.get(`${row}.${col}`)));
}
function freeSpot(places: Place[], area: PlanArea) {
  const taken = new Set(inArea(places, area).map(({ row, col }) => `${row}.${col}`));
  const width = widthOf(places, area);
  for (let row = 0; row < planLimits.rows; row++) for (let col = 0; col < width; col++) if (!taken.has(`${row}.${col}`)) return { row, col };
  return undefined;
}
const prefixOf = (places: Place[], area: PlanArea) =>
  area === 'Terrasse' && !inArea(places, area).some(({ label }) => /^Tisch \d/.test(label)) ? 'Terrasse ' : 'Tisch ';
/** Nächste freie Nummer in der Schreibweise des Bereichs. Ein entfernter, noch belegter Tisch behält seinen Namen so lange. */
export function nextNumber(places: Place[], area: PlanArea, leaving: TablePlan['leaving'] = []) {
  const prefix = prefixOf(places, area);
  return 1 + Math.max(0, ...[...places, ...leaving].flatMap(({ label }) => label.startsWith(prefix) && /^\d+$/.test(label.slice(prefix.length)) ? [Number(label.slice(prefix.length))] : []));
}
/** Neue Tische auf freien Plätzen, fortlaufend nummeriert. Vergebene Nummern werden übersprungen. */
export function addTables(places: Place[], area: PlanArea, { count = 1, seats = 4, first, leaving = [] }: {
  count?: number; seats?: number; first?: number; leaving?: TablePlan['leaving'];
} = {}): Place[] {
  const prefix = prefixOf(places, area);
  const known = new Set([...places, ...leaving].map(({ label }) => nameKey(label)));
  const next = [...places];
  let number = first ?? nextNumber(places, area, leaving);
  let fresh = Math.max(0, ...places.map(({ key }) => Number(/^neu-(\d+)$/.exec(key)?.[1] ?? 0)));
  while (next.length < Math.min(planLimits.tables, places.length + count)) {
    while (known.has(nameKey(prefix + number))) number++;
    const spot = freeSpot(next, area);
    if (!spot) break;
    next.push({ key: `neu-${++fresh}`, label: prefix + number++, seats, area, ...spot });
  }
  return next;
}
/** Umsetzen auf einen freien Platz. */
export const moveTo = (places: Place[], key: string, row: number, col: number) =>
  places.map(place => place.key === key ? { ...place, row, col } : place);
/** Im anderen Bereich bekommt der Tisch den nächsten freien Platz. */
export function changeArea(places: Place[], key: string, area: PlanArea) {
  const spot = freeSpot(places, area);
  return spot ? places.map(place => place.key === key && place.area !== area ? { ...place, area, ...spot } : place) : places;
}

const spotOf = ({ area, row, col }: Pick<Place, 'area' | 'row' | 'col'>) => [area, row, col].join('.');
const facts = ({ label, seats }: Pick<Place, 'label' | 'seats'>) => [label, seats].join('\n');
const seatText = (seats: number) => seats === 1 ? '1 Platz' : `${seats} Plätze`;

export const planArea: Area<'tische', PlanDraft> = {
  way: 'tische',
  version: state => state.revision,
  seen: command => command.revision,
  subject: () => 'Tischplan',
  changes({ tables }, { places }) {
    const before = new Map(tables.map(table => [table.id, table]));
    const known = places.flatMap(place => { const old = place.id === undefined ? undefined : before.get(place.id); return old ? [{ place, old }] : []; });
    const counts: [number, string][] = [
      [places.length - known.length, 'neu'],
      [known.filter(({ place, old }) => facts({ ...place, label: tableLabel(place.label) }) !== facts(old)).length, 'geändert'],
      [known.filter(({ place, old }) => spotOf(place) !== spotOf(old)).length, 'umgesetzt'],
      [tables.length - known.length, 'entfernt'],
    ];
    return counts.filter(([count]) => count).map(([count, text]) => `${count} ${text}`);
  },
  problem({ leaving }, { places }) {
    if (!places.length) return 'Ein Tisch muss bleiben';
    const names = new Set<string>();
    for (const { id, label } of places) {
      const name = tableLabel(label), key = nameKey(name);
      if (!key) return 'Ein Tisch hat keinen Namen';
      if (names.has(key)) return `„${name}“ gibt es doppelt`;
      names.add(key);
      if (leaving.some(row => row.id !== id && nameKey(row.label) === key)) return `„${name}“ ist noch belegt, bitte einen anderen Namen wählen`;
    }
    return undefined;
  },
  command: (key, { revision }, { places }) => ({ key, revision,
    tables: places.map(({ id, label, seats, area, row, col }) => ({ ...(id === undefined ? null : { id }), label: tableLabel(label), seats, area, row, col })) }),
  resume: ({ tables }) => ({ places: tables.map((table, index) => ({ ...table, key: table.id === undefined ? `neu-${index + 1}` : String(table.id) })) }),
  rebase(before, after, { places }) {
    const old = new Map(before.tables.map(table => [table.id, table])), now = new Map(after.tables.map(table => [table.id, table]));
    const mine = new Set(places.map(({ id }) => id));
    const notes: string[] = [];
    const merged = places.flatMap((place): Place[] => {
      if (place.id === undefined) return [place];
      const [was, is] = [old.get(place.id), now.get(place.id)];
      if (!is) {
        notes.push(`„${was?.label ?? place.label}“ ist entfernt`);
        return [];
      }
      if (!was) return [place];
      if (was.label !== is.label) notes.push(`„${was.label}“ heißt jetzt „${is.label}“`);
      if (was.seats !== is.seats) notes.push(`„${is.label}“ hat jetzt ${seatText(is.seats)}`);
      if (spotOf(was) !== spotOf(is)) notes.push(`„${is.label}“ ist umgesetzt`);
      const { area, row, col } = spotOf(place) === spotOf(was) ? is : place;
      return [{ ...place, label: follow(place.label, was.label, is.label), seats: follow(place.seats, was.seats, is.seats), area, row, col }];
    });
    for (const table of after.tables) {
      if (old.has(table.id) || mine.has(table.id)) continue;
      notes.push(`„${table.label}“ ist neu`);
      merged.push({ ...table, key: String(table.id) });
    }
    // Stehen danach zwei auf einem Platz, bleibt, wer dort gespeichert ist. Der andere weicht auf den nächsten freien aus.
    const stays = (place: Place) => { const is = place.id === undefined ? undefined : now.get(place.id); return !!is && spotOf(is) === spotOf(place); };
    const taken = new Set<string>();
    let settled = merged;
    for (const place of [...merged].sort((a, b) => Number(stays(b)) - Number(stays(a)))) {
      if (!taken.has(spotOf(place))) { taken.add(spotOf(place)); continue; }
      const free = freeSpot(settled, place.area);
      if (!free) continue;
      settled = moveTo(settled, place.key, free.row, free.col);
      taken.add(spotOf({ area: place.area, ...free }));
      notes.push(`„${place.label}“ steht jetzt auf dem nächsten freien Platz`);
    }
    return { draft: { places: settled }, notes };
  },
};
