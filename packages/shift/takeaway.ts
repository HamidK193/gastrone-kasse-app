// Bestellung zum Mitnehmen (AUSBAU-22-12, Abschnitt 24): ein Besuch ohne Tisch, sonst wie am Tisch.
import type { SharedTable } from './types';

/** `tableId` einer neuen Bestellung. Den Platz vergibt der Server, damit zwei Geräte sich nie in die Quere kommen. */
export const takeawayDesk = 1000;
/** Tische enden bei 999. Offene Mitnahmen liegen ab hier, freie Plätze werden wieder benutzt. */
export const firstTakeaway = 1001;
/** So viele dürfen zugleich offen sein. */
export const maxTakeaways = 60;
export const maxTakeawayName = 24;

/** Name am Bon, am Beleg und im Verlauf. Der Name der abholenden Person steht nie darin. */
export const takeawayLabel = (number: number) => 'Mitnehmen ' + number;
/** Fasst „Mitnehmen 1“, „Mitnehmen 2“ … für Auswertungen zusammen. */
export const isTakeawayLabel = (label: string) => /^Mitnehmen \d+$/.test(label);

export const roomTables = (tables: SharedTable[]) => tables.filter(table => !table.takeaway);
export const openTakeaways = (tables: SharedTable[]) =>
  tables.filter(table => table.takeaway).sort((a, b) => a.takeaway!.number - b.takeaway!.number);
