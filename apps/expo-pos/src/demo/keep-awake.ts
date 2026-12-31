import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

let views = 0;

/**
 * Hält den Bildschirm an, solange die Ansicht offen ist. Jede Ansicht hat eine eigene Kennung, damit eine
 * schließende nie die Sperre der nächsten löst. Ohne Unterstützung im Browser passiert nichts.
 */
export function useAwake() {
  useEffect(() => {
    const tag = 'station-' + ++views;
    const hold = () => activateKeepAwakeAsync(tag).catch(() => undefined);
    let held = hold();
    // Der Browser gibt die Sperre frei, sobald der Reiter verdeckt ist.
    const again = () => { if (document.visibilityState === 'visible') held = held.then(hold); };
    const browser = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
    if (browser) document.addEventListener('visibilitychange', again);
    return () => {
      if (browser) document.removeEventListener('visibilitychange', again);
      held.then(() => deactivateKeepAwake(tag)).catch(() => undefined);
    };
  }, []);
}
