// Presentation helpers for the personal duty state (profile, shift, operator list).
// Pure functions without UI imports; the work rules themselves stay in access.ts.
import type { Tone } from './design/index';

export type DutyStatus = 'working' | 'paused' | 'ended' | undefined;

/** "45 Min.", "2 Std. 5 Min." – whole minutes, never rounded up. */
export function formatDuration(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.` : `${minutes} Min.`;
}

export const workEventLabel = {
  start: 'Arbeitsbeginn',
  pause: 'Pause begonnen',
  resume: 'Pause beendet',
  end: 'Arbeitsende',
} as const;

export function dutyBadge(status: DutyStatus): { label: string; tone: Tone } {
  if (status === 'working') return { label: 'Im Dienst', tone: 'positive' };
  if (status === 'paused') return { label: 'Pause', tone: 'attention' };
  return { label: 'Nicht im Dienst', tone: 'neutral' };
}

/** "1 Arbeitsabschnitt", "2 Arbeitsabschnitte". */
export function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** "2026-12-14" → "14.12.2026". */
export function germanDate(isoDate: string) {
  return isoDate.split('-').reverse().join('.');
}
