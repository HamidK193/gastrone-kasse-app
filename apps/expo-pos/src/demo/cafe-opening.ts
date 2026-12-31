// Tisch öffnen mit dem ersten Artikel (AUSBAU-22-12, Abschnitt 17) als Zustandsmaschine, ohne React und ohne Netz.
import type { Line } from '../../../../packages/shift/live';
import { lineKey } from '../../../../packages/shift/order-options';

/**
 * `frei`: Nichts gewählt, am Server ist nichts passiert.
 * `oeffnet`: Der Auftrag ist unterwegs. `unklar`: Die Antwort blieb aus, derselbe Auftrag läuft weiter.
 * `offen`: bestätigt. `abgelehnt`: Den Tisch hat jemand anderes geöffnet oder der Server wollte nicht. Die Auswahl bleibt.
 */
export type OpeningPhase = 'frei' | 'oeffnet' | 'unklar' | 'offen' | 'abgelehnt';
export type Opening = {
  phase: OpeningPhase;
  /** Gewählte Artikel, die noch nicht im Entwurf eines Besuchs stehen. */
  lines: Line[];
  /** Gästezahl des Auftrags. */
  guests?: number;
  /** Besuch, in dessen Entwurf die Artikel gehören. */
  visitId?: string;
};
export type OpeningStep =
  | { kind: 'oeffnen'; guests: number; lines: Line[] }
  | { kind: 'auswahl'; lines: Line[] }
  | { kind: 'ohneAntwort' }
  | { kind: 'bestaetigt'; visitId: string }
  | { kind: 'abgelehnt' }
  /** Die Artikel gehören in diesen Besuch, auch wenn ihn jemand anderes begonnen hat. */
  | { kind: 'besuch'; visitId: string }
  /** Die Artikel stehen im Entwurf. */
  | { kind: 'uebergeben' };

export const untouched: Opening = { phase: 'frei', lines: [] };
/** Ein Auftrag ist am Server und noch nicht beantwortet. Bis dahin gibt es keinen zweiten. */
export const underway = ({ phase }: Opening) => phase === 'oeffnet' || phase === 'unklar';

/** Ein Schritt, der zum Zustand nicht passt, ändert nichts. */
export function advance(state: Opening, step: OpeningStep): Opening {
  switch (step.kind) {
    case 'oeffnen':
      return underway(state) || !step.lines.length ? state : { phase: 'oeffnet', lines: step.lines, guests: step.guests };
    case 'auswahl':
      if (underway(state)) return { ...state, lines: step.lines };
      if (state.phase !== 'abgelehnt' || state.visitId) return state;
      return step.lines.length ? { ...state, lines: step.lines } : untouched;
    case 'ohneAntwort':
      return state.phase === 'oeffnet' ? { ...state, phase: 'unklar' } : state;
    case 'bestaetigt':
      return underway(state) ? { ...state, phase: 'offen', visitId: step.visitId } : state;
    case 'abgelehnt':
      return underway(state) ? { ...state, phase: 'abgelehnt' } : state;
    case 'besuch':
      return state.phase === 'frei' || underway(state) ? state : { ...state, visitId: step.visitId };
    case 'uebergeben':
      return state.visitId ? { ...state, lines: [] } : state;
  }
}

/** Die Auswahl kommt zu dem dazu, was im Entwurf schon steht. Nichts wird gekürzt, eine zu hohe Menge lehnt der Server ab. */
export function mergeLines(draft: Line[], added: Line[]) {
  const merged = draft.map(line => ({ ...line }));
  for (const line of added) {
    const same = merged.find(entry => lineKey(entry) === lineKey(line));
    if (same) same.quantity += line.quantity;
    else merged.push({ ...line });
  }
  return merged;
}
