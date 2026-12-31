// Neue App-Stände ohne neuen Build. Spezifikation: docs/product/AUSBAU-22-12.md, Abschnitt 4.
// Beim Kaltstart sucht expo-updates selbst. Hier kommen die Rückkehr in den Vordergrund und Geräte dazu, die den ganzen
// Tag offen liegen. Ein geladener Stand startet nur dort, wo niemand arbeitet: auf der leeren Anmeldung oder nach Antippen.
import React, { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { Banner, Button, ListGroup, ListRow, Txt } from './design/index';

// Im Browser meldet expo-updates ebenfalls `isEnabled`, obwohl es dort nichts zu laden gibt.
export const hasAppVersion = () => Updates.isEnabled && Platform.OS !== 'web';

const minutes = 60_000;
export const recheckAfter = 10 * minutes;
const openDeviceEvery = 30 * minutes;

/** `true`, wenn seit der letzten Suche genug Zeit vergangen ist. Ein Fehlschlag sperrt die nächste Suche nicht. */
export function shouldCheck(now: number, last: number | null) {
  return last === null || now < last || now - last >= recheckAfter;
}

/** Ein geladener Stand darf nur starten, wenn die App sichtbar ist und niemand eine Eingabe begonnen hat. */
export function mayRestart(state: { pending: boolean; idle: boolean; appState: string }) {
  return state.pending && state.idle && state.appState === 'active';
}

const stamp = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
export const versionLabel = (createdAt: Date | undefined) =>
  createdAt ? stamp.format(createdAt) + ' Uhr' : 'Unbekannt';

async function loadLatest(): Promise<boolean> {
  const found = await Updates.checkForUpdateAsync();
  if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
  const loaded = await Updates.fetchUpdateAsync();
  return loaded.isNew || loaded.isRollBackToEmbedded;
}

/** Einmal im Wurzel-Layout. Sucht und lädt im Hintergrund, startet aber nie selbst neu. */
export function AppUpdates() {
  useEffect(() => {
    if (!hasAppVersion()) return;
    let last: number | null = Date.now();
    async function look() {
      if (AppState.currentState !== 'active' || !shouldCheck(Date.now(), last)) return;
      last = Date.now();
      try {
        await loadLatest();
      } catch {
        last = null;
      }
    }
    const listener = AppState.addEventListener('change', () => void look());
    const timer = setInterval(() => void look(), openDeviceEvery);
    return () => {
      listener.remove();
      clearInterval(timer);
    };
  }, []);
  return null;
}

/** Für die Anmeldung: startet den geladenen Stand, solange dort nichts eingegeben ist. */
export function useIdleUpdate(idle: boolean) {
  const { isUpdatePending } = Updates.useUpdates();
  const [appState, setAppState] = useState<string>(() => AppState.currentState ?? 'active');
  useEffect(() => {
    const listener = AppState.addEventListener('change', setAppState);
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (mayRestart({ pending: isUpdatePending, idle, appState })) Updates.reloadAsync().catch(() => {});
  }, [isUpdatePending, idle, appState]);
}

type Note = 'searching' | 'current' | 'failed';
const notes: Record<Note, string> = {
  searching: 'Suche läuft …',
  current: 'Du hast die neueste Version.',
  failed: 'Suche nicht möglich. Bitte prüfe die Internetverbindung.',
};

/** Hinweis mit Knopf, sobald ein neuer Stand geladen ist. Für Orte, an denen ein Neustart nichts verwirft. */
export function PendingUpdate({ busy = false, after }: { busy?: boolean; after: string }) {
  const { isUpdatePending } = Updates.useUpdates();
  const [failed, setFailed] = useState(false);
  if (!isUpdatePending) return null;
  return (
    <>
      <Banner tone={failed ? 'attention' : 'positive'}>
        {failed ? 'Start nicht möglich. Bitte schließe die App und öffne sie neu.' : 'Neue Version geladen'}
      </Banner>
      <Txt tone="secondary" variant="callout">{after}</Txt>
      <Button title="Neue Version starten" icon="refresh" disabled={busy}
        onPress={() => { Updates.reloadAsync().catch(() => setFailed(true)); }} />
    </>
  );
}

/** Stand der App im Profil, in den Einstellungen und im Demo-Menü. Im Browser ohne Inhalt, dort gilt immer die ausgelieferte Seite. */
export function AppVersion({ title = 'App', ...props }: { busy?: boolean; after: string; title?: string }) {
  const { currentlyRunning, isUpdatePending } = Updates.useUpdates();
  const [note, setNote] = useState<Note>();
  if (!hasAppVersion()) return null;
  async function search() {
    setNote('searching');
    try {
      setNote(await loadLatest() ? undefined : 'current');
    } catch {
      setNote('failed');
    }
  }
  return (
    <>
      <ListGroup dense title={title}>
        <ListRow dense title="Stand" value={versionLabel(currentlyRunning.createdAt)} />
        {isUpdatePending ? null : (
          <ListRow dense title="Nach neuer Version suchen" icon="refresh" chevron={false} subtitle={note ? notes[note] : undefined}
            disabled={note === 'searching'} onPress={() => void search()} />
        )}
      </ListGroup>
      <PendingUpdate {...props} />
    </>
  );
}
