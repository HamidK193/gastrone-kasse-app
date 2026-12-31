// Device actions at the quiet end of the terminal. "Mit Zugangsdaten anmelden" leaves the demo device
// and opens the neutral sign-in with the form; "Demo zurücksetzen" starts the demo device again with
// fresh data and the terminal stays. Both confirm in a sheet; neither confirms an end of work.
import React from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { useDemo } from './context';
import { countLabel } from './duty';
import { demoAccount, pilot } from './model';
import { startMode, stationsAvailable } from './start-mode';
import { Button, ListGroup, ListRow, Sheet, Txt } from './design/index';

type Pending = 'credentials' | 'reset';

export function TerminalActions() {
  const { session, reset, logout, login } = useDemo();
  // The kind outlives `open` so the sheet keeps its wording during the exit animation.
  const [kind, setKind] = React.useState<Pending>('credentials');
  const [open, setOpen] = React.useState(false);
  const pending = !!session?.stripeSandbox?.pending;
  const openWork = session?.workSessions.filter(w => w.status !== 'ended').length ?? 0;
  const ask = (next: Pending) => {
    setKind(next);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const run = () => {
    setOpen(false);
    if (kind === 'reset') {
      reset();
      login(demoAccount.email, demoAccount.password);
      return;
    }
    startMode.credentials = true;
    logout();
    router.replace('/');
  };
  const openText =
    openWork === 0
      ? 'Es ist kein persönlicher Arbeitsabschnitt offen.'
      : `${countLabel(openWork, 'persönlicher Arbeitsabschnitt ist', 'persönliche Arbeitsabschnitte sind')}` +
        ' noch offen. Das bestätigt kein Arbeitsende.';

  return (
    <>
      <ListGroup separatorInset={56}>
        {Platform.OS === 'web' && stationsAvailable('terminal') ? (
          <ListRow
            title="Gemeinsame Schicht"
            subtitle={pilot ? 'Service, Küche und Bar im eigenen Tab · ohne Zahlung' : undefined}
            icon="swap"
            onPress={() => window.open('/?schicht=service', '_blank', 'noopener,noreferrer')}
          />
        ) : null}
        {pilot ? null : (
          <ListRow
            title="Mit Zugangsdaten anmelden"
            disabled={pending}
            icon="log-in"
            chevron={false}
            onPress={() => ask('credentials')}
          />
        )}
        <ListRow title="Demo zurücksetzen" icon="refresh" chevron={false} destructive disabled={pending}
          subtitle={pending ? 'Zuerst die offene Stripe-Testzahlung in der Tischübersicht prüfen.' : undefined}
          onPress={() => ask('reset')} />
      </ListGroup>
      <Sheet
        visible={open}
        onClose={close}
        title={kind === 'reset' ? 'Demo zurücksetzen?' : 'Demo verlassen?'}
        footer={
          <>
            <Button
              title={kind === 'reset' ? 'Demo zurücksetzen' : 'Demo verlassen'}
              variant="danger"
              onPress={run}
            />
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
