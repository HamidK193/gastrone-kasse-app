import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sizeLevels, standardSize, type SizeLevel, type SizeView } from './cafe-density';

// Gilt für das Gerät, nicht für die Person: Die Schlüssel stehen neben denen für Anmeldung und Entwürfe,
// Abmelden berührt sie nicht. Im Browser liegt AsyncStorage im dauerhaften Speicher.
const storageKey = (view: SizeView) => 'gastrone.ansicht.groesse.' + view;

let chosen: Partial<Record<SizeView, SizeLevel>> = {};
const listeners = new Set<() => void>();
function update(next: typeof chosen) {
  chosen = next;
  listeners.forEach(listener => listener());
}

/** Fehlt der Wert oder ist er unlesbar, bleibt der Standard. */
async function load(view: SizeView) {
  try {
    const stored = await AsyncStorage.getItem(storageKey(view));
    const level = sizeLevels.find(value => String(value) === stored);
    if (level && chosen[view] === undefined) update({ ...chosen, [view]: level });
  } catch {
    // Ohne Gerätespeicher gilt der Standard.
  }
}
// Schon beim Start der App: Bis jemand angemeldet ist, steht die Größe fest und nichts springt um.
for (const view of Object.keys(standardSize) as SizeView[]) void load(view);

const sizeOf = (view: SizeView): SizeLevel => chosen[view] ?? standardSize[view];

let writing: Promise<unknown> = Promise.resolve();
/** Gilt sofort. Schlägt das Speichern fehl, gilt die Größe bis zum Neustart der App. Meldet, ob sich etwas geändert hat. */
export function setSize(view: SizeView, level: number) {
  const next = sizeLevels[Math.min(sizeLevels.length, Math.max(1, Math.round(level))) - 1];
  if (next === undefined || next === sizeOf(view)) return false;
  update({ ...chosen, [view]: next });
  // Nacheinander, damit beim Ziehen die letzte Stufe gewinnt.
  writing = writing.then(() => AsyncStorage.setItem(storageKey(view), String(next))).catch(() => undefined);
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Artikelfotos in der Bestellung, für alle Ansichten dieses Geräts. Anfangs an.
const pictureKey = 'gastrone.ansicht.bilder';
let pictures: boolean | undefined;
async function loadPictures() {
  try {
    const stored = await AsyncStorage.getItem(pictureKey);
    if (stored !== 'aus' || pictures !== undefined) return;
    pictures = false;
    listeners.forEach(listener => listener());
  } catch {
    // Ohne Gerätespeicher bleiben sie an.
  }
}
void loadPictures();

export function setPictures(next: boolean) {
  pictures = next;
  listeners.forEach(listener => listener());
  writing = writing.then(() => AsyncStorage.setItem(pictureKey, next ? 'an' : 'aus')).catch(() => undefined);
}
export const usePictures = () => useSyncExternalStore(subscribe, () => pictures ?? true, () => true);

export const useSize = (view: SizeView) => useSyncExternalStore(subscribe, () => sizeOf(view), () => standardSize[view]);
