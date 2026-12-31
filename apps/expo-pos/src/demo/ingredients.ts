import type { Product, Session } from './model';
import { modifiersFor, type ModifierSelection } from './modifiers';
import { businessDateFor } from './time';
import { pilot } from './pilot';

const demoMilk = { whole: 'Vollmilch', oat: 'Hafermilch', 'lactose-free': 'Laktosefrei' } as const;
export type MilkIngredient = keyof typeof demoMilk | 'soy' | 'almond' | 'coconut';
const milkIds: readonly MilkIngredient[] = ['whole', 'oat', 'lactose-free', 'soy', 'almond', 'coconut'];
export const milkIngredients: Partial<Record<MilkIngredient, string>> = pilot
  ? Object.fromEntries(pilot.items.flatMap(item => item.modifierGroups
    .filter(group => group.id === 'milk')
    .flatMap(group => group.options.filter(option => milkIds.some(id => id === option.id))
      .map(option => [option.id, option.name]))))
  : demoMilk;
export type IngredientAvailability = { revision: number; blocked: Partial<Record<MilkIngredient, string>> };

export function isMilkIngredient(id: string): id is MilkIngredient {
  return Object.hasOwn(milkIngredients, id);
}

export const ingredientRevision = (state: Session) => state.ingredientAvailability?.revision ?? 0;
export const ingredientVersion = (state: Session, at: string) => `${businessDateFor(at)}:${ingredientRevision(state)}`;

export function isIngredientBlocked(state: Session, option: ModifierSelection, at: string) {
  return option.groupId === 'milk' && isMilkIngredient(option.optionId) &&
    state.ingredientAvailability?.blocked[option.optionId] === businessDateFor(at);
}

export function ingredientImpact(catalog: readonly Product[], ingredient: MilkIngredient) {
  return catalog.filter(product => product.revenueGroup === 'drinks'
    && modifiersFor(product).some(group => group.id === 'milk' && group.options.some(option => option.id === ingredient)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function impactVersion(impact: readonly Product[]) {
  return JSON.stringify(impact.map(product => [product.id, product.version ?? 1]));
}

export function ingredientSelectionProblem(
  state: Session, product: Pick<Product, 'name' | 'revenueGroup'>, selection: readonly ModifierSelection[], at: string,
) {
  if (product.revenueGroup !== 'drinks') return undefined;
  const blocked = selection.find(option => isIngredientBlocked(state, option, at));
  return blocked && isMilkIngredient(blocked.optionId)
    ? `${product.name}: ${milkIngredients[blocked.optionId]} ist gesperrt. Bitte Milchwahl prüfen.`
    : undefined;
}

export function unavailableMilkChoice(state: Session, product: Product, at: string) {
  return product.revenueGroup === 'drinks' && modifiersFor(product).some(group =>
    group.id === 'milk' && group.options.filter(option =>
      !isIngredientBlocked(state, { groupId: group.id, optionId: option.id }, at)).length < Math.max(group.min, Number(group.required)));
}
