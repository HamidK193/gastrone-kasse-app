// Presentation helpers for the ordering view. No state changes here: the model keeps one draft
// unit per entry with an immutable price in cents; these helpers only group, label and build
// the existing `add` command. Money stays integer cents.
import type { Action, Course, Product, Session, Table, Unit } from './model';
import { pilot } from './model';
import { courses, unitCourse } from './courses';
import { ModifierSelection, modifiersFor, notePresetsFor, opensCoffeeOptions } from './modifiers';
import { formatCents } from './design/index';

/** "1 Position", "2 Positionen". */
export const positions = (count: number) => (count === 1 ? '1 Position' : `${count} Positionen`);

/** Spoken amount, e.g. "23,70 Euro". */
export const spokenCents = (cents: number) => formatCents(cents).replace('€', 'Euro');

/** A product needs the options sheet before it can be added (a required choice). */
export const requiresChoice = (product: Product) =>
  modifiersFor(product).some(group => group.required || group.min > 0);

/** A product offers optional extras worth a visible options affordance on its tile. */
export const hasOptionalExtras = (product: Product) =>
  !requiresChoice(product) && modifiersFor(product).some(group => group.options.length > 0);

export const opensProductOptions = (product: Product) =>
  requiresChoice(product) || opensCoffeeOptions(product) || (!!pilot && hasOptionalExtras(product));

/** Preselection that applied before this rework: legacy size products start with "Normal". */
export const defaultSelection = (product: Product): ModifierSelection[] =>
  product.size ? [{ groupId: 'size', optionId: 'normal' }] : [];

/** Splits a stored note back into chosen presets and the free text (inverse of `orderNote`). */
export function splitNote(product: Product, note: string | undefined) {
  const presets = notePresetsFor(product);
  const parts = (note ?? '').split(' · ').filter(Boolean);
  const chosen = parts.filter(part => presets.includes(part));
  const free = parts.filter(part => !presets.includes(part)).join(' · ');
  return { presets: [...new Set(chosen)], free };
}

/** Readable options line of a unit: chosen modifiers and note, without the catalog description. */
export const unitOptions = (unit: Unit) =>
  [...(unit.modifiers ?? []).map(m => m.name), ...(unit.note ?? '').split(' · ')].filter(Boolean).join(', ');

export type DraftLine = {
  key: string;
  units: Unit[];
  own: boolean;
};

/** Identical own drafts (same product, version, options, note, price) are shown as one line. */
export function draftLines(units: Unit[], operatorId: string): DraftLine[] {
  const lines = new Map<string, DraftLine>();
  for (const unit of units) {
    const own = unit.authorId === operatorId;
    const options = (unit.modifiers ?? []).map(m => `${m.groupId}:${m.optionId}`).sort().join(',');
    const key = [unit.productId ?? unit.name, unit.productVersion, options, unit.note ?? '', unit.cents,
      unit.authorId ?? '', unitCourse(unit)].join('|');
    const line = lines.get(key);
    if (line) line.units.push(unit);
    else lines.set(key, { key, units: [unit], own });
  }
  return [...lines.values()];
}

export type SentLine = {
  key: string;
  units: Unit[];
  at?: string;
  submittedBy?: Unit['submittedBy'];
  held: boolean;
};

/** Sent units grouped per order and identical options, with the time of their bon. */
export function sentLines(session: Session, units: Unit[]): SentLine[] {
  const lines = new Map<string, SentLine>();
  for (const unit of units) {
    const held = unit.courseState === 'held';
    const key = JSON.stringify([
      unit.orderId, unit.productId, unit.productVersion, unit.name, unit.modifiers, unit.note,
      unit.detail, unit.cents, unitCourse(unit), held,
    ]);
    const line = lines.get(key);
    if (line) line.units.push(unit);
    else {
      const bon = session.productionBons.find(b => b.orderId === unit.orderId && b.units.some(u => u.id === unit.id));
      lines.set(key, { key: unit.id, units: [unit], at: bon?.at, submittedBy: bon?.submittedBy, held });
    }
  }
  return [...lines.values()];
}

/** Lines grouped by course in serving order; empty courses are left out. */
export function byCourse<T extends { units: Unit[] }>(lines: T[]): { course: Course; lines: T[] }[] {
  return courses
    .map(course => ({ course, lines: lines.filter(line => unitCourse(line.units[0]) === course) }))
    .filter(group => group.lines.length > 0);
}

/** Stable retry key of a draft change, bound to the table version that was shown. */
export const draftKey = (session: Session, table: Table) =>
  ['draft', session.id, table.id, table.version].join(':');

/** The existing `add` command for one more unit with given options. */
export function addCommand(
  session: Session,
  table: Table,
  partyId: string,
  product: Product,
  options: {
    selection: ModifierSelection[];
    note: string;
    productVersion?: number;
    course?: Course;
    quantity?: number;
  },
): Extract<Action, { type: 'add' }> {
  return {
    type: 'add',
    tableId: table.id,
    partyId,
    productId: product.id,
    expectedProductVersion: options.productVersion ?? product.version ?? 1,
    expectedVersion: table.version,
    large: false,
    ginger: false,
    note: options.note,
    selection: options.selection,
    notePresets: [],
    quantity: options.quantity ?? 1,
    ...(options.course ? { course: options.course } : {}),
    key: draftKey(session, table),
  };
}

/**
 * One more unit exactly like an existing unit: the stepper "+" of a draft, or "nachbuchen" by tapping
 * a sent line. Always a new unsent draft of the same article, options, note and course; the sent unit
 * itself is never changed. A changed article (new version) is rejected by the model.
 */
export const repeatCommand = (session: Session, table: Table, product: Product, unit: Unit, quantity = 1) =>
  addCommand(session, table, unit.partyId, product, {
    selection: (unit.modifiers ?? []).map(({ groupId, optionId }) => ({ groupId, optionId })),
    note: unit.note ?? '',
    productVersion: unit.productVersion,
    course: unitCourse(unit),
    quantity,
  });
