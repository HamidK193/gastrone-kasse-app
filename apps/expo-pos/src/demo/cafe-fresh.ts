// Schutz vor dem zweiten Tipp eines Doppeltipps: Er war für die Ansicht davor bestimmt.
import { useRef, useState } from 'react';
import { folderTile } from './cafe-density';
import { sheetGuard } from './design/index';

/** Ein Doppeltipp auf den Knopf davor darf den Hauptknopf der neuen Ansicht nicht treffen, er liegt oft an derselben Stelle. */
export function useFreshView() {
  const [shown] = useState(() => Date.now());
  return () => Date.now() - shown < folderTile.settle;
}

/** Der Knopf unten im Blatt liegt über dem Hauptknopf der Ansicht. Kurz nach dem Schließen zählt dort kein Tipp. */
export const sheetSettled = () => Date.now() - sheetGuard.closed >= folderTile.settle;

/** Derselbe Schutz auf einer Ansicht, die stehen bleibt: Nach jedem Wechsel eines Blatts oder einer Leiste zählt kurz kein Tipp. */
export function useSettled() {
  const changed = useRef(0);
  return {
    change: () => { changed.current = Date.now(); },
    settled: () => Date.now() - changed.current >= folderTile.settle,
  };
}
