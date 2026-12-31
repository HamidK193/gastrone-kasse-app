// Steuerart eines Artikels: was gilt, was vorgeschlagen wird und welche Auswahl aus einem Milchgetränk ein gewöhnliches macht.
// Ohne React und ohne Netz. Sätze und Regeln stehen in packages/shift/tax.ts, die Begründung in docs/compliance/UMSATZSTEUER.md.
import type { PilotItem, PilotModifier } from '../../../../packages/shift/pilot';
import type { TaxKind } from '../../../../packages/shift/tax';
import type { MenuState } from './cafe-protocol';

export const taxName: Record<TaxKind, string> = { speise: 'Speise', getraenk: 'Getränk', milchgetraenk: 'Milchgetränk' };

type Groups = Pick<PilotItem, 'modifierGroups'>;
type Options<T> = (Omit<PilotModifier, 'options'> & { options: (Omit<PilotModifier['options'][number], 'noMilk'> & { noMilk?: T })[] })[];
/** Eine Option im Sortiment, eindeutig über ihre Gruppe. */
export const markOf = (group: { id: string }, option: { id: string }) => `${group.id}/${option.id}`;
export const marksIn = ({ modifierGroups }: { modifierGroups: Options<boolean> }) =>
  modifierGroups.flatMap(group => group.options.filter(option => option.noMilk).map(option => markOf(group, option)));
/** Auswahl ohne Markierungen, zum Vergleichen und als Grundlage. */
export const unmarked = (groups: Options<boolean>): PilotModifier[] =>
  groups.map(group => ({ ...group, options: group.options.map(({ noMilk, ...option }) => option) }));
/** Setzt genau diese Markierungen. Was sich nicht ändert, geht unverändert mit. */
export const withMarks = (groups: PilotModifier[], marks: string[] | undefined): Options<boolean> => !marks ? groups : groups.map(group => ({
  ...group, options: group.options.map(option => marks.includes(markOf(group, option)) === !!option.noMilk ? option : { ...option, noMilk: !option.noMilk }),
}));

/**
 * Ein älterer Kassendienst lehnt `tax` und `noMilk` ab. Gezeigt und gesendet wird beides deshalb erst, wenn er es selbst nennt:
 * mit `itemTax` oder an irgendeinem Artikel.
 */
export const knowsTax = ({ itemTax, profile, paused }: MenuState) => !!itemTax
  || [...profile.items, ...profile.unpriced ?? [], ...paused].some(item => item.tax || marksIn(item).length);

const plant = /^(?:hafer|soja|mandel|kokos(?:nuss)?|reis|erbsen?)(?:drink|milch|getränk)?$/, addition = /sirup|aroma|creme|flocken|streusel/;
/** Pflanzendrink oder „Ohne Milch“ am Namen, nach denselben Regeln wie im Cockpit (`namesNoMilk`). Mandelsirup ersetzt keine Kuhmilch. */
function suggests({ name }: { name: string }) {
  const words = name.normalize('NFC').toLowerCase().match(/\p{L}+/gu) ?? [];
  return !words.some(word => addition.test(word)) && (words.some(word => plant.test(word)) || / ohne (?:kuh)?milch /.test(` ${words.join(' ')} `));
}
/** Vorschlag nach dem Namen, was kein Milchgetränk mehr ist. */
export const suggestedMarks = ({ modifierGroups }: Groups) =>
  modifierGroups.flatMap(group => group.options.filter(suggests).map(option => markOf(group, option)));
/** Klein halten: Pflichtauswahlen und Gruppen, in denen etwas markiert ist oder vorgeschlagen würde. Beim Abwählen verschwindet keine. */
export const markGroups = ({ modifierGroups }: Groups) =>
  modifierGroups.filter(group => group.required || group.options.some(option => option.noMilk || suggests(option)));
