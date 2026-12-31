import { modifiersFor, notePresetsFor } from './modifiers';
import type { ProductGroup } from './catalog-admin';
import type { Product } from './model';
export const products: Product[] = [
  { id: 'limonade', name: 'Hauslimonade', group: 'Getränke', revenueGroup: 'drinks', detail: 'Zitrone, Minze, hausgemacht', cents: 490, size: true },
  { id: 'pils', name: 'Pils', group: 'Bier', groupId: 'beer', revenueGroup: 'drinks', detail: 'Vom Fass, 0,3 l', cents: 380 },
  { id: 'wasser', name: 'Mineralwasser', group: 'Getränke', revenueGroup: 'drinks', detail: 'Still oder sprudelnd, 0,33 l', cents: 320 },
  { id: 'espresso', name: 'Espresso', group: 'Kaffee', revenueGroup: 'drinks', detail: 'Doppio, frisch gemahlen', cents: 290 },
  { id: 'cappuccino', name: 'Cappuccino', group: 'Kaffee', revenueGroup: 'drinks', detail: 'Espresso, cremiger Milchschaum', cents: 390 },
  { id: 'latte-macchiato', name: 'Latte Macchiato', group: 'Kaffee', revenueGroup: 'drinks', detail: 'Milch, Espresso und Milchschaum', cents: 450 },
  { id: 'americano', name: 'Americano', group: 'Kaffee', revenueGroup: 'drinks', detail: 'Espresso mit heißem Wasser', cents: 340 },
  { id: 'bruschetta', name: 'Bruschetta', group: 'Vorspeisen', groupId: 'starter', revenueGroup: 'food', detail: 'Tomate, Basilikum, Knoblauch', cents: 790 },
  { id: 'pasta', name: 'Pasta al Limone', group: 'Küche', revenueGroup: 'food', detail: 'Tagliatelle, Zitrone, Parmesan', cents: 1690 },
  { id: 'bowl', name: 'Garten-Bowl', group: 'Küche', revenueGroup: 'food', detail: 'Ofengemüse, Kräuter, Hummus', cents: 1490,
    modifierGroups: [{
      id: 'topping', name: 'Topping', required: false, min: 0, max: 1,
      options: [{ id: 'feta', name: 'Feta', priceCents: 150 }, { id: 'seeds', name: 'Geröstete Kerne', priceCents: 80 }],
    }], notePresets: ['Dressing separat', 'Ohne Zwiebeln', 'Separat servieren'] },
  { id: 'kuchen', name: 'Zitronenkuchen', group: 'Küche', revenueGroup: 'food', detail: 'Ein Stück, heute frisch gebacken', cents: 450 },
];

export const initialGroups = (): ProductGroup[] => [
  { id: 'drinks', name: 'Getränke', superGroup: 'Bar', revenueGroup: 'drinks', version: 1 },
  { id: 'coffee', name: 'Kaffee', superGroup: 'Bar', revenueGroup: 'drinks', version: 1 },
  { id: 'beer', name: 'Bier', superGroup: 'Bar', revenueGroup: 'drinks', version: 1 },
  { id: 'starter', name: 'Vorspeisen', superGroup: 'Küche', revenueGroup: 'food', version: 1 },
  { id: 'food', name: 'Küche', superGroup: 'Küche', revenueGroup: 'food', version: 1 },
  { id: 'dessert', name: 'Desserts', superGroup: 'Küche', revenueGroup: 'food', version: 1 },
];
export function seedCatalog(products: Product[]) {
  return products.map(p => ({ ...p, version: 1, groupId: p.groupId ?? (p.id === 'kuchen' ? 'dessert' : p.group === 'Kaffee' ? 'coffee' : p.revenueGroup === 'food' ? 'food' : 'drinks'), group: p.id === 'kuchen' ? 'Desserts' : p.group, modifierGroups: modifiersFor(p), notePresets: notePresetsFor(p) }));
}
