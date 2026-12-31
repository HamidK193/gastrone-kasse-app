// Courses ("Gänge") of an order line and their small state machine. Pure helpers over the RAM model;
// the commands that change state (`send`, `fireCourse`) live in model.ts and write the audit.
//
//   draft (course chosen, changeable)
//     └─ send ──> fired   course is "Sofort" or not later than the course already running
//     └─ send ──> held    later course: kitchen/bar get it as announced ("angekündigt"), not to cook
//   held ── fireCourse ──> fired   ("Hauptgang abrufen"; only the next held course, once per key)
//   fired ── markReady ──> servierbereit (serve task) ── serve ──> serviert (existing workflow)
import type { Product, Table, Unit } from './model';

export const courses = ['sofort', 'vorspeise', 'hauptgang', 'dessert'] as const;
export type Course = (typeof courses)[number];
export type CourseState = 'held' | 'fired';

export const courseLabels: Record<Course, string> = {
  sofort: 'Sofort',
  vorspeise: 'Vorspeise',
  hauptgang: 'Hauptgang',
  dessert: 'Dessert',
};

export const isCourse = (value: unknown): value is Course =>
  typeof value === 'string' && (courses as readonly string[]).includes(value);
export const courseRank = (course: Course) => courses.indexOf(course);

const starter = /vorspeise|salat|suppe|antipast|snack/i;
const dessert = /dessert|nachspeise|nachtisch|kuchen|\beis\b|eisbecher/i;

/**
 * Default course from the article's category: drinks and everything that is not food come at once;
 * food groups named like starters or desserts get that course, every other food is the main course.
 * An obvious dessert in a general kitchen group (the demo's "Kuchen") is recognised by its name.
 */
export function defaultCourse(product: Pick<Product, 'name' | 'group' | 'groupId' | 'revenueGroup'>): Course {
  if (product.revenueGroup !== 'food') return 'sofort';
  if (product.groupId === 'starter' || starter.test(product.group)) return 'vorspeise';
  if (product.groupId === 'dessert' || dessert.test(product.group) || dessert.test(product.name)) return 'dessert';
  return 'hauptgang';
}

/** Course of a unit; lines from before courses existed count as food = main, rest = at once. */
export const unitCourse = (unit: Pick<Unit, 'course' | 'revenueGroup'>): Course =>
  unit.course ?? (unit.revenueGroup === 'food' ? 'hauptgang' : 'sofort');

export const isHeld = (unit: Unit) => unit.status !== 'draft' && unit.courseState === 'held';

/** Highest food course that already went to the kitchen at this table (-1 = none yet). */
export function runningRank(table: Table) {
  const ranks = table.units
    .filter(u => u.status !== 'draft' && !isHeld(u))
    .map(u => courseRank(unitCourse(u)))
    .filter(rank => rank > 0);
  return ranks.length ? Math.max(...ranks) : -1;
}

/** Ranks that go out at once with this send; later courses are announced only. */
export function fireThreshold(table: Table, sending: Unit[]) {
  const running = runningRank(table);
  if (running > 0) return running;
  const later = [...sending, ...table.units.filter(isHeld)]
    .map(u => courseRank(unitCourse(u)))
    .filter(rank => rank > 0);
  return later.length ? Math.min(...later) : 0;
}

/** The next course waiting for its call at this table, with its units (all parties). */
export function nextHeldCourse(table: Table): { course: Course; units: Unit[] } | null {
  const held = table.units.filter(isHeld);
  if (!held.length) return null;
  const rank = Math.min(...held.map(u => courseRank(unitCourse(u))));
  const course = courses[rank];
  return { course, units: held.filter(u => unitCourse(u) === course) };
}
