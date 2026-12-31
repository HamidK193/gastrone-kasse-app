import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { createState, decodeState, State } from './domain';
export const STORAGE_KEY = 'gastrone/demo/schema-1'; // Stable namespace; payload schemas migrate explicitly.
async function withLock<T>(operation: () => Promise<T>): Promise<T> {
  if (Platform.OS !== 'web') return operation();
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks) throw new Error('Browser unterstützt keine sichere Schreibsperre. Bitte Expo Go oder einen aktuellen Browser verwenden.');
  return locks.request(STORAGE_KEY, operation);
}
export async function readState(deviceId: string, businessDate: string): Promise<State> {
  return withLock(async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const state = decodeState(raw);
      if (JSON.parse(raw).schema === 1) {
        state.audit.push({ id: `schema-1-to-2:${state.deviceId}`, type: 'schemaMigration', actor: 'System', role: 'Leitung', deviceId: state.deviceId, at: new Date().toISOString(), timeZone: 'Europe/Berlin', businessDate: state.businessDate, detail: 'Schema 1 → 2; Artikelpreise und Vorgänge unverändert, historische Artikelsnapshots ergänzt.' });
        await AsyncStorage.setItem(`${STORAGE_KEY}/migration/schema-1/${Date.now()}`, raw);
        const next = JSON.stringify(state); decodeState(next);
        await AsyncStorage.setItem(STORAGE_KEY, next);
      }
      return state;
    }
    const state = createState(deviceId, businessDate);
    const next = JSON.stringify(state); decodeState(next);
    await AsyncStorage.setItem(STORAGE_KEY, next);
    return state;
  });
}
export async function saveState(state: State, expected?: State): Promise<void> {
  // Validate before writing. A failed write is reported to the UI, never ignored.
  const raw = JSON.stringify(state); decodeState(raw);
  const commit = async () => {
    if (expected) {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored !== JSON.stringify(expected)) throw new Error('Ein anderer App-Stand hat diese Demo geändert. Gespeicherten Stand neu laden.');
    }
    await AsyncStorage.setItem(STORAGE_KEY, raw);
  };
  await withLock(commit); // One native JS runtime, serialized by the application command lock.
}
export async function archiveAndReset(state: State | null, deviceId: string, businessDate: string): Promise<State> {
  return withLock(async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw !== null) await AsyncStorage.setItem(`${STORAGE_KEY}/archive/${Date.now()}`, raw);
    const fresh = createState(state?.deviceId ?? deviceId, businessDate);
    const next = JSON.stringify(fresh); decodeState(next);
    await AsyncStorage.setItem(STORAGE_KEY, next); return fresh;
  });
}
