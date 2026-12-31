import type { Product } from './model';
import { coffeeGroups } from './product-coffee';

export type ModifierGroup = { id: string; name: string; required: boolean; min: number; max: number; options: { id: string; name: string; priceCents: number }[] };
export type ModifierSelection = { groupId: string; optionId: string };
export type ModifierSnapshot = ModifierSelection & { name: string; priceCents: number };
export function modifiersFor(product: Product): ModifierGroup[] {
  return product.modifierGroups ?? (product.size ? [
    { id: 'size', name: 'Größe', required: true, min: 1, max: 1, options: [{ id: 'normal', name: 'Normal 0,3 l', priceCents: 0 }, { id: 'large', name: 'Groß 0,5 l', priceCents: 100 }] },
    { id: 'extras', name: 'Extras', required: false, min: 0, max: 1, options: [{ id: 'ginger', name: 'Frischer Ingwer', priceCents: 50 }] },
  ] : product.group === 'Kaffee' ? coffeeGroups(product.id) : []);
}
export const opensCoffeeOptions = (product: Product) =>
  (product.groupId === 'coffee' || product.group === 'Kaffee') && modifiersFor(product).some(group => group.max > 0);

export function coffeeStandard(group: ModifierGroup) {
  if (group.max !== 1 || !['size', 'milk'].includes(group.id)) return undefined;
  return group.options.find(o => o.priceCents === 0);
}

export const notePresetsFor = (p: Product) => p.notePresets ?? (p.group === 'Kaffee' ? ['Extra heiß', 'Ohne Zucker'] : p.id === 'limonade' ? ['Ohne Eis', 'Wenig Eis'] : ['Separat servieren']);
export function selectionPrice(product: Product, selection: ModifierSelection[]) {
  const groups = modifiersFor(product), snapshots: ModifierSnapshot[] = [];
  const check = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
  check(new Set(selection.map(s => `${s.groupId}:${s.optionId}`)).size === selection.length, 'Extras nicht doppelt wählen.');
  for (const selected of selection) {
    const group = groups.find(g => g.id === selected.groupId), option = group?.options.find(o => o.id === selected.optionId);
    check(option, 'Diese Produktauswahl ist nicht verfügbar.');
    if (option) { check(Number.isSafeInteger(option.priceCents) && option.priceCents >= 0, 'Ungültiger Extra-Aufpreis.'); snapshots.push({ ...selected, name: option.name, priceCents: option.priceCents }); }
  }
  for (const group of groups) {
    const count = selection.filter(s => s.groupId === group.id).length;
    check(count >= Math.max(group.min, group.required ? 1 : 0) && count <= group.max, `${group.name}: bitte ${group.required ? 'Pflichtauswahl bestätigen' : 'Auswahl prüfen'}.`);
  }
  const cents = product.cents + snapshots.reduce((n, s) => n + s.priceCents, 0);
  check(Number.isSafeInteger(cents) && cents >= 0, 'Ungültiger Gesamtpreis.');
  return { cents, snapshots };
}
export function orderNote(product: Product, selected: string[], free: string) {
  if (selected.some(n => !notePresetsFor(product).includes(n)) || new Set(selected).size !== selected.length) throw new Error('Notizvorlage nicht verfügbar oder doppelt gewählt.');
  const note = [...selected, free.trim()].filter(Boolean).join(' · ');
  if (note.length > 120 || /[\p{Cc}\p{Cf}]/u.test(free) || /[\p{Cc}\p{Cf}]/u.test(note)) throw new Error('Notiz: höchstens 120 Zeichen ohne Steuerzeichen.');
  return note;
}
