// The private preview embeds one profile. No venue can be chosen by URL or browser storage.
import type { TaxKind } from './tax';

export type PilotTable = { id: number; label?: string; seats: number; area: 'Restaurant' | 'Terrasse' };
export type PilotModifier = {
  id: string; name: string; required: boolean; min: number; max: number;
  options: {
    id: string; name: string; priceCents: number;
    /** Macht aus einem Milchgetränk ein gewöhnliches Getränk, etwa Haferdrink oder „Ohne Milch“. Zählt nur für die Steuer. */
    noMilk?: true;
  }[];
  /** Vorgewählte Option einer Pflichtauswahl. Fehlt sie, muss jemand bewusst wählen. */
  defaultOptionId?: string;
};
export type PilotItem = {
  id: string; name: string; groupId: string; cents: number; detail: string;
  modifierGroups: PilotModifier[]; notePresets: string[];
  /** Barcodes wie eingegeben, verglichen wird mit `gtinKey`. Fehlt bei Artikeln ohne Code. */
  gtins?: string[];
  /** Eigene Steuerart. Fehlt sie, gilt die der Kategorie. */
  tax?: TaxKind;
};
export type PilotGroup = {
  id: string; name: string; station: 'Bar' | 'Küche';
  /** Kategorie, von der die Steuer beim Anlegen übernommen wurde. Die Steuerart selbst folgt aus `revenueGroup`. */
  taxGroup?: string;
  /** Feste Umsatzgruppe, zugleich die Steuerart (`groupTax`). Fehlt sie, folgt sie aus Bar (Getränke) oder Küche (Essen). */
  revenueGroup?: 'essen' | 'getraenke';
};
export type PilotProfile = {
  id: string; name: string; city: string; address: string; hours: string; menuSource: string; revision: number; paymentTypes?: string[];
  groups: PilotGroup[];
  plans?: { area: PilotTable['area']; rows: number[][] }[];
  items: PilotItem[]; unpriced?: PilotItem[]; favorites: string[]; tables: PilotTable[]; pending: string[];
};
export type PilotChanges = {
  revision: number;
  tables: PilotTable[];
  prices: Record<string, number>;
  options?: Record<string, Pick<PilotItem, 'modifierGroups' | 'notePresets'>>;
};
export function readPilot(): PilotProfile | undefined {
  const node = typeof document === 'undefined' ? null : document.getElementById('gastrone-pilot');
  if (!node) return undefined;
  const profile: PilotProfile = JSON.parse(node.textContent || '');
  if (!profile?.id || !profile.items?.length || !profile.tables?.length) throw new Error('Pilotprofil fehlt.');
  return profile;
}
