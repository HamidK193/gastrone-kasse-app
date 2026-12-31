// Presentation helpers for the service screens (tables, table, tasks, transfer). No model changes:
// everything here reads the session and returns words, tones and correctly inflected counts.
import { formatCents } from './design/index';
import type { Tone } from './design/index';
import { drafts, isHeld, Table } from './model';

export const guestCount = (n: number) => (n === 1 ? '1 Gast' : `${n} Gäste`);
/** Dative after "mit": "mit 1 Gast", "mit 2 Gästen". */
export const guestsWith = (n: number) => (n === 1 ? '1 Gast' : `${n} Gästen`);
export const positionCount = (n: number) => (n === 1 ? '1 Position' : `${n} Positionen`);
export const partyCount = (n: number) => (n === 1 ? '1 Partei' : `${n} Parteien`);
export const taskCount = (n: number) => (n === 1 ? '1 Aufgabe' : `${n} Aufgaben`);

/** Minutes as short German text: "12 Min." or "2 Std. 5 Min.". */
export function minutesText(minutes: number) {
  if (minutes < 60) return `${minutes} Min.`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} Std. ${rest} Min.` : `${Math.floor(minutes / 60)} Std.`;
}

export type TableBadge = { label: string; tone: Tone };

/**
 * One status word and tone per table, used by the tile, the table header and the transfer targets.
 * Frei neutral, Belegt neutral, Bestellt accent, Servierbereit positive; everything that waits for
 * someone (Entwurf, Gang wartet auf Abruf, Zahlen, Gäste gegangen, Umgesetzt, Reinigen) attention.
 */
export function tableBadge(table: Table): TableBadge {
  if (table.receptionPrimary) return { label: `Mit Tisch ${table.receptionPrimary}`, tone: 'neutral' };
  if (table.status === 'free') return { label: table.counter ? 'Geschlossen' : 'Frei', tone: 'neutral' };
  if (table.status === 'clean') return { label: 'Reinigen', tone: 'attention' };
  if (table.vacatedByMove) return { label: 'Umgesetzt', tone: 'attention' };
  if (table.departure) return { label: 'Gäste gegangen', tone: 'attention' };
  if (drafts(table).length) return { label: 'Entwurf', tone: 'attention' };
  if (table.status === 'ready') return { label: 'Servierbereit', tone: 'positive' };
  if (table.units.some(isHeld)) return { label: 'Gang wartet', tone: 'attention' };
  if (table.status === 'ordered') return { label: 'Bestellt', tone: 'accent' };
  if (table.status === 'checkout') return { label: 'Zahlen', tone: 'attention' };
  return { label: 'Belegt', tone: 'neutral' };
}

/** Spoken amount for accessibility labels: "23,70 Euro". */
export const spokenCents = (cents: number) => formatCents(cents).replace('€', 'Euro');
