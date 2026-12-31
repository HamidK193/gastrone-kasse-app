import { useEffect } from 'react';
import { catchKey } from './cafe-scan';
import type { ScanInputProps } from './cafe-scan-input';

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * Im Browser liest das Fenster mit, bevor ein Knopf die Taste sieht. Zeichen eines Scans und sein Enter kommen auf der Seite nicht
 * an, auch nicht in einem Blatt. Ein eigenes Feld je Blatt ist hier nicht nötig.
 */
export function ScanInput({ reader, sheet = false }: ScanInputProps) {
  useEffect(() => {
    if (sheet) return undefined;
    const press = (event: KeyboardEvent) => {
      if (!catchKey(reader, event, typing(event.target))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', press, true);
    return () => window.removeEventListener('keydown', press, true);
  }, [reader, sheet]);
  return null;
}
