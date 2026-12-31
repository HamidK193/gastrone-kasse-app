import { useCallback, useEffect, useState } from 'react';
import { Vibration } from 'react-native';
import type { Board, SharedTable, Ticket } from '../../../../packages/shift/live';
import { placeName } from './place';
import { readyTickets, stationName } from './shared-order';

/**
 * Ein Signal von anderen, das auch in der Hosentasche ankommt. Die Haptik aus `design/` beantwortet nur
 * die eigene Berührung. Geräte ohne Motor und Browser ohne die Funktion bleiben still.
 */
export function vibrate() {
  try {
    Vibration.vibrate();
  } catch {
    // Der sichtbare Hinweis steht trotzdem.
  }
}

/** „Küche fertig: Tisch 5, Mitnehmen 3“, ab drei nur die Anzahl. */
export function readyText(ready: { table: SharedTable; ticket: Ticket }[]) {
  const stations = (['kueche', 'bar'] as const).filter(station => ready.some(({ ticket }) => ticket.station === station));
  const places = [...new Set(ready.map(({ table }) => placeName(table)))];
  const many = ready.some(({ table }) => table.takeaway) ? ' Bestellungen' : ' Tische';
  return `${stations.map(station => stationName[station]).join(' und ')} fertig: ${places.length > 2 ? places.length + many : places.join(', ')}`;
}

/** Hinweis, den keine eigene Aktion ausgelöst hat. Mit neuer `id` beginnt seine Zeit von vorn. */
export type Hint = { id: string; text: string; dismiss: () => void };

type Watch = { board?: Board; ready?: string[]; shown: string[]; signals: number };

/**
 * Meldet Bons, die seit dem vorigen Stand jemand anderes fertig gemeldet hat. Der erste Stand zählt nicht.
 * `silent` merkt sich den Stand ohne Hinweis, damit nach der Stationsansicht nichts nachträglich erscheint.
 */
export function useReadyHint(board: Board | null, name: string | undefined, silent: boolean): Hint | undefined {
  const [previous, setWatch] = useState<Watch>({ shown: [], signals: 0 });
  let watch = previous;
  if (board && board !== previous.board) {
    const ready = readyTickets(board.tables);
    const added = silent || !previous.ready ? [] : ready.filter(({ ticket }) =>
      !previous.ready!.includes(ticket.id) && !(ticket.readyBy && ticket.readyBy.name === name));
    watch = {
      board, ready: ready.map(({ ticket }) => ticket.id),
      shown: silent ? [] : [...previous.shown, ...added.map(({ ticket }) => ticket.id)],
      signals: previous.signals + Number(added.length > 0),
    };
    setWatch(watch);
  }
  const { shown, signals } = watch;
  useEffect(() => { if (signals) vibrate(); }, [signals]);
  const dismiss = useCallback(() => setWatch(current => ({ ...current, shown: [] })), []);
  // Inzwischen servierte oder zurückgeholte Bons fallen aus dem Hinweis.
  const current = board && !silent && shown.length ? readyTickets(board.tables).filter(({ ticket }) => shown.includes(ticket.id)) : [];
  return current.length ? { id: shown.join(), text: readyText(current), dismiss } : undefined;
}
