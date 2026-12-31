// Logo und Name des Cafés auf diesem Gerät. Die Anmeldeseite kennt beides erst nach der Anmeldung, deshalb merkt das Gerät sich den letzten Stand.
import { useSyncExternalStore } from 'react';
import type { StorageIO } from './cafe-protocol';

/** `logo` ist die Kennung für `GET /v1/bild/<logo>`. */
export type Brand = { name: string; logo: string };
const key = 'gastrone.geraet.betrieb';
let brand: Brand | undefined;
let known = false;
let device: StorageIO | undefined;
let writing: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
function update(next: Brand | undefined) {
  if (next?.name === brand?.name && next?.logo === brand?.logo) return false;
  brand = next;
  listeners.forEach(listener => listener());
  return true;
}

/** Einmal beim Start der App. Ohne lesbaren Wert steht GastrOne da. */
export async function restoreBrand(storage: StorageIO) {
  device = storage;
  try {
    const saved: unknown = JSON.parse(await storage.get(key) ?? 'null');
    if (!known && saved && typeof saved === 'object' && 'name' in saved && 'logo' in saved && typeof saved.name === 'string' && typeof saved.logo === 'string') {
      update({ name: saved.name, logo: saved.logo });
    }
  } catch {
    // Ohne Gerätespeicher gilt es bis zur Anmeldung.
  }
}
/** Was der Kassendienst nennt. Ältere nennen kein Logo (`undefined`), dann bleibt alles, wie es war. */
export function rememberBrand(name: string, logo: string | null | undefined) {
  if (logo === undefined) return;
  known = true;
  const next = logo ? { name, logo } : undefined;
  if (update(next)) writing = writing.then(() => device?.put(key, JSON.stringify(next ?? null))).catch(() => undefined);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useBrand = () => useSyncExternalStore(subscribe, () => brand, () => undefined);
