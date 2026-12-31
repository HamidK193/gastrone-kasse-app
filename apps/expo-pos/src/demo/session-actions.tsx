// Quiet end-of-screen group: help, sign out and demo reset. Both destructive actions are
// confirmed in a sheet that names the consequence; neither confirms an end of work.
import React, { useState } from 'react';
import { router } from 'expo-router';
import { useDemo } from './context';
import { countLabel } from './duty';
import { Button, ListGroup, ListRow, Sheet, Txt } from './design/index';

type Pending = 'logout' | 'reset';

export function SessionActions({ title, help = false }: { title?: string; help?: boolean }) {
  const { session, reset, logout } = useDemo();
  // The kind outlives `open` so the sheet keeps its wording during the exit animation.
  const [confirm, setConfirm] = useState<Pending>('logout');
  const [open, setOpen] = useState(false);
  const pending = !!session?.stripeSandbox?.pending;
  const openWork = session?.workSessions.filter(w => w.status !== 'ended').length ?? 0;
  const signedIn = !!session?.deviceAccess;
  const ask = (kind: Pending) => {
    setConfirm(kind);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const run = () => {
    if (confirm === 'reset') reset();
    else logout();
    setOpen(false);
    router.replace('/');
  };
  const confirmTitle = confirm === 'reset' ? 'Demo zurücksetzen' : signedIn ? 'Abmelden' : 'Zur Anmeldung';
  const openText =
    openWork === 0
      ? 'Es ist kein persönlicher Arbeitsabschnitt offen.'
      : `${countLabel(openWork, 'persönlicher Arbeitsabschnitt ist', 'persönliche Arbeitsabschnitte sind')}` +
        ' noch offen. Das bestätigt kein Arbeitsende.';

  return (
    <>
      <ListGroup title={title} separatorInset={56}>
        {help ? <ListRow title="Hilfe" icon="help" onPress={() => router.push('/help')} /> : null}
        <ListRow
          title={signedIn ? 'Abmelden' : 'Zurück zur Anmeldung'}
          subtitle={pending ? 'Zuerst die offene Stripe-Testzahlung in der Tischübersicht prüfen.' : undefined}
          disabled={pending}
          icon="log-out"
          chevron={false}
          onPress={() => ask('logout')}
        />
        <ListRow
          title="Demo zurücksetzen"
          disabled={pending}
          icon="refresh"
          chevron={false}
          destructive
          onPress={() => ask('reset')}
        />
      </ListGroup>
      <Sheet
        visible={open}
        onClose={close}
        title={confirm === 'reset' ? 'Demo zurücksetzen?' : signedIn ? 'Abmelden?' : 'Zur Anmeldung?'}
        footer={
          <>
            <Button title={confirmTitle} variant="danger" onPress={run} />
            <Button title="Abbrechen" variant="secondary" onPress={close} />
          </>
        }
      >
        <Txt>Bestellungen und Demozeiten dieser Sitzung werden verworfen.</Txt>
        <Txt tone="secondary">{openText}</Txt>
      </Sheet>
    </>
  );
}
