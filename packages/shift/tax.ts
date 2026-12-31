// Umsatzsteuer im Café. Quellen, Beispiele und Annahmen: docs/compliance/UMSATZSTEUER.md
import type { PilotGroup, PilotItem } from './pilot';
import type { OrderOption } from './types';

/**
 * `speise`: Essen. `getraenk`: Getränke und andere Waren. `milchgetraenk`: Getränk mit mindestens 75 % Kuhmilch im fertigen
 * Getränk. Pflanzendrinks zählen nicht als Milch.
 */
export type TaxKind = 'speise' | 'getraenk' | 'milchgetraenk';
export type ServiceRates = { inhouse: number; takeaway: number };
export const taxKinds: readonly TaxKind[] = ['speise', 'getraenk', 'milchgetraenk'];

/** Gesetzliche Sätze in Basispunkten, jeweils ab einem Tag. Eine Änderung kommt als neue Zeile dazu, alte Zeilen bleiben stehen. */
const periods: readonly { from: string; rates: Readonly<Record<TaxKind, ServiceRates>> }[] = [
  { from: '2026-01-01', rates: {
    speise: { inhouse: 700, takeaway: 700 },
    getraenk: { inhouse: 1900, takeaway: 1900 },
    milchgetraenk: { inhouse: 1900, takeaway: 700 },
  } },
];

/** Sätze an einem Kalendertag (`JJJJ-MM-TT`, Berlin). `null`: Für diesen Tag ist nichts hinterlegt. */
export function ratesOn(kind: TaxKind, day: string): ServiceRates | null {
  const period = [...periods].reverse().find(({ from }) => from <= day);
  return period ? { ...period.rates[kind] } : null;
}

/** Steuerart einer Kategorie. Sie folgt der Umsatzgruppe, ohne feste Umsatzgruppe der Station. */
export const groupTax = ({ revenueGroup, station }: Pick<PilotGroup, 'revenueGroup' | 'station'>): TaxKind =>
  (revenueGroup ?? (station === 'Bar' ? 'getraenke' : 'essen')) === 'essen' ? 'speise' : 'getraenk';

/** Steuerart eines Artikels, wie er im Sortiment steht. */
export const itemTax = (item: Pick<PilotItem, 'tax'>, group: Pick<PilotGroup, 'revenueGroup' | 'station'>): TaxKind =>
  item.tax ?? groupTax(group);

/** Steuerart der bestellten Fassung: Mit Haferdrink oder ohne Milch ist ein Milchgetränk keines mehr. */
export function orderedTax(item: Pick<PilotItem, 'tax' | 'modifierGroups'>, group: Pick<PilotGroup, 'revenueGroup' | 'station'>,
  options: readonly OrderOption[] = []): TaxKind {
  const kind = itemTax(item, group);
  if (kind !== 'milchgetraenk') return kind;
  const without = options.some(({ groupId, optionId }) =>
    item.modifierGroups.find(row => row.id === groupId)?.options.find(row => row.id === optionId)?.noMilk);
  return without ? 'getraenk' : kind;
}
