// Schalter „Barcode-Scanner“. Er gilt für das Gerät, nicht für die Person, und ist anfangs aus.
import { useSyncExternalStore } from 'react';
import type { StorageIO } from './cafe-protocol';

const key = 'gastrone.geraet.scanner';
let on = false;
let chosen = false;
let device: StorageIO | undefined;
let writing: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
function update(next: boolean) {
  on = next;
  listeners.forEach(listener => listener());
}

/** Einmal beim Start der App. Fehlt der Wert oder ist er unlesbar, bleibt der Schalter aus. */
export async function restoreScanner(storage: StorageIO) {
  device = storage;
  try {
    if (await storage.get(key) === 'an' && !chosen) update(true);
  } catch {
    // Ohne Gerätespeicher bleibt er aus.
  }
}
/** Gilt sofort. Lässt sich der Wert nicht ablegen, gilt er bis zum Neustart der App. */
export function setScanner(next: boolean) {
  chosen = true;
  update(next);
  writing = writing.then(() => device?.put(key, next ? 'an' : 'aus')).catch(() => undefined);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useScanner = () => useSyncExternalStore(subscribe, () => on, () => false);
