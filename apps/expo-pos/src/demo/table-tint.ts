import type { Tint, Tone } from './design/index';

/** Free, occupied and ready tables share one palette in the grid, floor plan and shared shift. */
export function tableTint(free: boolean, tone: Tone): Tint | undefined {
  if (free) return undefined;
  if (tone === 'positive') return 'solid';
  return tone === 'neutral' ? 'accent' : tone;
}
