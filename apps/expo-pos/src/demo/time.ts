import { identityFixture } from './pilot';

export const periodPolicy = identityFixture.servicePeriodPolicy;
type PeriodClocks = { autoStartLocal: string; plannedEndLocal: string; hardEndLocal: string };
export type ServicePeriodPolicy = Omit<typeof periodPolicy, keyof PeriodClocks> & PeriodClocks;
const berlinFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function berlinParts(at: string) {
  const values = berlinFormatter.formatToParts(new Date(at));
  const part = (type: string) => values.find(p => p.type === type)!.value;
  return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')), minute: Number(part('minute')) };
}
export function businessDateFor(at: string) {
  const local = berlinParts(at);
  return local.hour < 5 ? new Date(Date.parse(`${local.date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10) : local.date;
}
function validWallTime(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  const wall = Date.parse(`${date}T${time}:00Z`);
  return Number.isFinite(wall) && new Date(wall).toISOString().slice(0, 10) === date;
}
// Planned windows: earlier instant in a fold; first valid minute after a gap.
// Personal time input deliberately retains its separate explicit-choice rules.
export function berlinInstant(date: string, time: string) {
  if (!validWallTime(date, time)) throw new Error('Ungültiges Berliner Datum oder geplante Uhrzeit.');
  const wall = Date.parse(`${date}T${time}:00Z`);
  for (let minutes = 0; minutes <= 180; minutes++) {
    const next = new Date(wall + minutes * 60000).toISOString();
    if (next.slice(0, 10) !== date) break;
    const candidates = berlinLocalCandidates(date, next.slice(11, 16));
    if (candidates.length) return candidates[0].replace('.000Z', 'Z');
  }
  throw new Error('Geplante Berliner Uhrzeit kann nicht aufgelöst werden.');
}
export function periodBounds(date: string, clocks: PeriodClocks = periodPolicy) {
  if (clocks.hardEndLocal !== '23:59') throw new Error('Das harte Schichtende muss 23:59 Europe/Berlin bleiben.');
  const bounds = { scheduledStartAt: berlinInstant(date, clocks.autoStartLocal), plannedEndAt: berlinInstant(date, clocks.plannedEndLocal), hardEndAt: berlinInstant(date, clocks.hardEndLocal) };
  if (!(Date.parse(bounds.scheduledStartAt) < Date.parse(bounds.plannedEndAt) && Date.parse(bounds.plannedEndAt) <= Date.parse(bounds.hardEndAt))) throw new Error('Schichtzeiten prüfen: Start muss vor Sollende liegen, spätestens 23:59.');
  return bounds;
}

export function berlinTime(at: string, relativeTo = new Date().toISOString()) {
  return new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', ...(berlinParts(at).date !== berlinParts(relativeTo).date ? { day: '2-digit', month: '2-digit', year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(at));
}
/** Clock time for tickets and lists: "15:46 Uhr", with the date when it is another day. */
export function berlinClock(at: string, relativeTo = new Date().toISOString()) {
  const sameDay = berlinParts(at).date === berlinParts(relativeTo).date;
  const time = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  if (sameDay) return `${time} Uhr`;
  const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' }).format(new Date(at));
  return `${day}, ${time} Uhr`;
}
export function berlinInput(at: string) {
  const p = berlinParts(at);
  return { date: p.date, time: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}` };
}
// Explicit choices for the repeated autumn hour; the missing spring hour has none.
export function berlinLocalCandidates(date: string, time: string) {
  if (!validWallTime(date, time)) return [];
  const wall = Date.parse(`${date}T${time}:00Z`);
  const candidates: string[] = [];
  for (let offset = -180; offset <= 180; offset += 15) {
    const at = new Date(wall + offset * 60000).toISOString(), parts = berlinInput(at);
    if (parts.date === date && parts.time === time) candidates.push(at);
  }
  return candidates;
}
