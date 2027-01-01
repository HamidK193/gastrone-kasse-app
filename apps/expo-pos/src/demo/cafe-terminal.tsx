import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { ShiftClient, type Station } from '../../../../packages/shift/live';
import { AppVersion, PendingUpdate } from './app-update';
import { AccessError, storage } from './cafe-transport';
import { byName } from '../../../../packages/shift/sort';
import { roomTables } from '../../../../packages/shift/takeaway';
import { awaitsAnswer, configures, manages, needsPin, planOf, roleName, roles, selectable, workstation, type CafeConnection, type CafeProfile, type CafeRole } from './cafe-protocol';
import { Avatar, Banner, Button, Card, EmptyState, Field, Icon, ListGroup, ListRow, PinPad, Screen, Stagger, Tile, Txt, color, space, type TabBarItem, useLayoutMetrics } from './design/index';
import { SharedFrame, type ShiftView } from './shared-frame';
import { Service } from './shared-shift';
import { useReadyHint } from './cafe-ready';
import { StationView } from './cafe-station';
import { readyTakeaways } from './cafe-takeaway';
import { CafeTasks } from './cafe-tasks';
import { useCheckout } from './cafe-checkout';
import { ShiftControls } from './cafe-controls';
import { deskOf } from './cafe-desk';
import { Counter, useSales } from './cafe-counter';
import { SaleNotice } from './cafe-sale-pay';
import { restoreBrand } from './cafe-brand';
import { restoreScanner } from './cafe-scan-device';
import { ScanHost } from './cafe-scan-view';
import { Settings, type SettingsSection } from './cafe-settings';

import { shortDay, unanswered } from './cafe-closing';
import { ClosingPage, type ClosingStart } from './cafe-closing-view';
import { TillClient, type TillSnapshot } from './cafe-till';

import { LoginForm, type Access } from './cafe-access';
import { CafeEntry, look, useDeviceBack, VenueLogo } from './cafe-layout';
import { navigation } from './cafe-rail';
import { LocalDemo, type DemoPlan } from './local-demo';
import { readyTickets, stationName, stationTickets } from './shared-order';

// Schon beim Start: Bis jemand angemeldet ist, steht fest, ob dieses Gerät einen Scanner hat und welches Logo es zeigt.
void restoreScanner(storage);
void restoreBrand(storage);

/** Ohne Kassenabschluss an diesem Zugang gibt es nichts zu beobachten. */
const noTill = { subscribe: () => () => {}, getSnapshot: () => undefined };
const stationIcon = (role: CafeRole) => role === 'bar' ? 'coffee' : 'utensils';

export function CafeTerminal() {
  const [access, setAccess] = useState<Access>();
  const [connection, setConnection] = useState<CafeConnection>();
  /** Laufende Übung. Ohne Paket fragt sie zuerst danach. Jeder Wechsel zählt weiter und beginnt sie neu. */
  const [demo, setDemo] = useState<{ run: number; plan: DemoPlan | null } | 0>(0);
  if (demo) return (
    <LocalDemo key={demo.run} plan={demo.plan} restart={next => setDemo({ run: demo.run + 1, plan: next ?? demo.plan })} exit={() => setDemo(0)} />
  );
  if (connection && access) return <Workplace connection={connection} onLeave={login => {
    setConnection(undefined);
    setAccess(login ? { api: access.api, account: { ...connection.account ?? access.account, login } } : undefined);
  }} />;
  if (access) return <ChooseProfile access={access} back={() => setAccess(undefined)} enter={setConnection} />;
  return <LoginForm enter={setAccess} startDemo={Platform.OS === 'ios' ? () => setDemo({ run: 1, plan: null }) : undefined} />;
}

type AccountProps = { access: Access; enter: (c: CafeConnection) => void };
export function ChooseProfile({ access, enter, back }: AccountProps & { back: () => void }) {
  const { width, height } = useLayoutMetrics();
  const [role, setRole] = useState<CafeRole>('service');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  /** Person, deren PIN gerade gefragt ist. */
  const [asked, ask] = useState<CafeProfile>();
  const { profiles, profile, stations = [], plan, logo } = access.account;
  async function logout() {
    if (busy) return;
    setEnding(true);
    setBusy(true);
    setError('');
    try {
      await access.api.logout(access.account.login);
      back();
    } catch (e) {
      setError(e instanceof AccessError ? e.message : 'Bitte erneut ausloggen.');
      setBusy(false);
    }
  }
  async function join(person?: CafeProfile) {
    if (busy || ending) return;
    setBusy(true);
    setError('');
    try {
      enter(await access.api.join(access.account, person?.role ?? role, pin, person?.id));
    } catch (e) {
      setError(e instanceof AccessError ? e.message : 'Gerät konnte nicht beitreten. Bitte Verbindung und Gerätespeicher prüfen.');
      setBusy(false);
      setPin('');
    }
  }
  /** Von der PIN zurück zur Personenwahl. Währenddessen bleibt die Taste ohne Wirkung, statt die App zu schließen. */
  const reselect = () => {
    if (busy) return;
    ask(undefined);
    setPin('');
    setError('');
  };
  // Die ältere Rollenwahl steht nicht in `CafeEntry` und braucht die Taste selbst.
  useDeviceBack(profiles === undefined ? () => { if (!busy) back(); } : undefined);
  if (profiles !== undefined) {
    const people = profiles.filter(selectable).sort(byName);
    if (asked) return (
      <CafeEntry narrow back={busy ? undefined : reselect} deviceBack={reselect}>
        <View style={[look.center, height < 740 && { flexDirection: 'row', justifyContent: 'center' }]}>
          <Avatar name={asked.name} colorKey={asked.id} size={height < 740 ? 40 : 64} />
          <Txt variant="title" accessibilityRole="header">{asked.name}</Txt>
        </View>
        <PinPad value={pin} onChange={value => { setPin(value); setError(''); }} length={4} disabled={busy}
          hint="Gib deine PIN ein." error={error} />
        <Button title="Anmelden" icon="arrow-right" iconPosition="trailing" loading={busy} disabled={pin.length !== 4}
          onPress={() => join(asked)} />
      </CafeEntry>
    );
    const columns = width >= 800 ? 4 : width >= 540 ? 3 : 2;
    const gap = width >= 700 ? space.lg : space.sm;
    return (
      <CafeEntry deviceBack={() => { void logout(); }}>
        <View style={look.center}>
          {logo ? <VenueLogo logo={logo} width={160} height={height < 700 ? 44 : 64} /> : null}
          <Txt variant="callout" weight="medium" tone="secondary">{profile.name}</Txt>
          <Txt variant={width >= 700 ? 'display' : 'largeTitle'} align="center" accessibilityRole="header">Wer bist du?</Txt>
        </View>
        {error ? <Banner tone="critical">{error}</Banner> : null}
        {people.length ? (
          <Stagger style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap }}
            itemStyle={{ flexBasis: columns === 4 ? '22%' : columns === 3 ? '30%' : '47%' }}>
            {people.map(person => (
              <Tile key={person.id} accessibilityLabel={`${person.name}, ${roleName(person.role, plan)}`} disabled={busy || ending} haptic="select"
                style={[look.center, { justifyContent: 'center', flexGrow: 1 }]} minHeight={width >= 700 ? 164 : 118}
                onPress={() => {
                  if (needsPin(person)) {
                    setError('');
                    ask(person);
                  } else void join(person);
                }}>
                <Avatar name={person.name} colorKey={person.id} size={width >= 700 ? 72 : 50} />
                <View style={{ gap: space.xxs }}>
                  <Txt variant="headline" align="center">{person.name}</Txt>
                  <Txt variant="callout" tone="secondary" align="center">{roleName(person.role, plan)}</Txt>
                </View>
              </Tile>
            ))}
          </Stagger>
        ) : <EmptyState title="Keine Profile eingerichtet" message="Bitte wende dich an die Leitung." icon="users" />}
        {stations.length ? (
          <View style={styles.shared}>
            <View>
              <Txt variant="headline" align="center" accessibilityRole="header">Gemeinsames Gerät</Txt>
              <Txt variant="callout" tone="secondary" align="center">Ohne Namen, zeigt nur die Bons der Station</Txt>
            </View>
            <View style={styles.stations}>
              {stations.map(station => (
                <Tile key={station.id} accessibilityLabel={`${station.name}, gemeinsames Gerät`} disabled={busy || ending} haptic="select"
                  minHeight={64} style={styles.station} onPress={() => void join(station)}>
                  <Icon name={stationIcon(station.role)} size={24} color={color.inkSecondary} />
                  <Txt variant="headline">{station.name}</Txt>
                </Tile>
              ))}
            </View>
          </View>
        ) : null}
        {busy && !ending ? <Txt align="center" tone="secondary">Anmeldung läuft …</Txt> : null}
        <PendingUpdate busy={busy} after="Danach meldest du dich einmal neu am Standort an." />
        <View style={look.center}>
          <Button title="Ausloggen" variant="quiet" icon="log-out" onPress={logout}
            disabled={busy} loading={ending ? busy : false} />
        </View>
      </CafeEntry>
    );
  }
  return (
    <Screen title={access.account.profile.name} subtitle={access.account.profile.city} contentWidth="readable"
      onBack={busy ? undefined : back}
      footer={<Button title="Gerät verbinden" loading={busy} disabled={manages(role) && !pin} onPress={() => join()} />}>
      <ListGroup title="Profil wählen">
        {(Object.keys(roles) as CafeRole[]).map(r => (
          <ListRow key={r} title={roles[r]} value={manages(r) ? 'PIN' : undefined}
            checked={role === r} disabled={busy} control="radio" onPress={() => { setRole(r); setPin(''); setError(''); }} />
        ))}
      </ListGroup>
      {manages(role) ? <Field label="PIN" secureTextEntry keyboardType="number-pad" value={pin} onChangeText={setPin} /> : null}
      {error ? <Banner tone="attention">{error}</Banner> : null}
    </Screen>
  );
}

// Der Reiter „Schicht“ bleibt nur der Schichtleitung, sie hat keine Einstellungen.
type Tab = 'station' | 'tables' | 'tasks' | 'sale' | 'receipts' | 'shift' | 'profile';
function Workplace({ connection, onLeave }: { connection: CafeConnection; onLeave: (login?: string) => void }) {
  const { role, profile, transport, shared } = connection;
  const { width } = useLayoutMetrics();
  const station = workstation(role);
  const own = station === 'service' ? undefined : station;
  const [client] = useState(() => {
    const created = new ShiftClient(station, transport);
    deskOf(created, connection.desk);
    return created;
  });
  const state = useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
  const expired = connection.expired();
  const [failed, setFailed] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    if (!expired && !failed && !signingOut) return client.start();
  }, [client, expired, failed, signingOut]);
  // Mit abgelaufener Anmeldung sieht niemand mehr, wofür das iPhone eine Karte liest. Der Versuch bleibt offen und klärt sich nach der nächsten.
  useEffect(() => {
    if (!expired) return;
    connection.sales.rest();
    connection.cards?.rest();
  }, [connection, expired]);
  const owner = configures(role);
  const [tab, select] = useState<Tab>(connection.pending && !owner ? 'shift' : own ? 'station' : 'tables');
  /** Station, an der jemand über „Aufgaben“ einspringt. */
  const [helping, help] = useState<Station>();
  // Eine Schichtaktion ohne Bestätigung öffnet nach dem Anmelden sofort die Stelle, an der sie sich klären lässt.
  const [settings, openSettings] = useState<SettingsSection | 'start' | undefined>(connection.pending && owner ? 'shift' : undefined);
  const [pending, setPending] = useState(connection.pending);
  const [managing, setManaging] = useState(false);
  /** Zählt das Antippen von „Tische“, während der Reiter schon offen ist. */
  const [home, goHome] = useState(0);
  /** Kassenabschluss und Kassenbuch. Angefangenes bleibt hier, auch wenn die Ansicht zugeht. */
  const [till] = useState(() => connection.till && new TillClient(connection.till, () => transport.id(), () => client.refresh()));
  const watched = till ?? noTill;
  const ledger = useSyncExternalStore<TillSnapshot | undefined>(watched.subscribe, watched.getSnapshot, watched.getSnapshot);
  /** Offene Seite im Profil. Jeder Reiter schließt sie. */
  const [closing, openClosing] = useState<ClosingStart>();
  /** Tisch, den der Kassenabschluss nennt und ein Tipp dort öffnet. */
  const [target, aim] = useState<number>();
  const leaving = useRef(false);
  const { board } = state;
  // Paket „Nur Kasse“: Verkauf und Belege statt Tischen, Aufgaben und Stationen.
  const plan = planOf(connection, board);
  const counter = plan === 'kasse';
  const shown = !counter || tab === 'receipts' || tab === 'shift' || tab === 'profile' ? tab : 'sale';
  // Das gemeinsame Gerät erhält nie Tische, auch wenn der Standort sie für alle freigibt.
  const tables = !shared && (!own || !!board?.teamOperations);
  const large = tab === 'station' ? own : tab === 'tasks' ? helping : undefined;
  const hint = useReadyHint(board, connection.name, counter || !tables || !!large);
  /** Wer an Tisch und Mitnahme kassiert. */
  const cashier = !!connection.profileId && !shared && !counter && (role === 'service' || role === 'inhaber' || !!board?.teamOperations);
  const payment = useCheckout(connection, state.status === 'online' && !managing && !pending, client.refresh, state.board, client, cashier ? connection.cards : undefined);
  const selling = useSales(counter ? connection.sales : undefined, state.status === 'online', client.refresh);
  const serving = !!payment.pending || !!selling?.pending || !!till?.sending || managing || state.status === 'pending' || state.status === 'uncertain';
  const busy = serving || !!pending;
  async function leave() {
    if (leaving.current || (busy && !expired)) return;
    leaving.current = true;
    setSigningOut(true);
    setFailed('');
    try {
      onLeave(await connection.leave());
    } catch (error) {
      setFailed(error instanceof AccessError ? error.message : 'Sicherung fehlgeschlagen. Bitte Speicher prüfen und erneut versuchen.');
      setSigningOut(false);
      leaving.current = false;
    }
  }
  if (expired) return (
    <CafeEntry narrow>
      <Txt variant="largeTitle">Zugang abgelaufen</Txt>
      <Banner tone="attention">{!counter ? 'Bitte erneut anmelden und dasselbe Profil wählen, um offene Vorgänge zu prüfen.'
        : selling?.pending ? 'Bitte erneut anmelden. Die Kasse prüft danach den offenen Vorgang. Nicht noch einmal kassieren.'
        : 'Bitte erneut anmelden. Der laufende Verkauf und geparkte Verkäufe bleiben auf diesem Gerät.'}</Banner>
      {failed ? <Banner tone="attention">{failed}</Banner> : null}
      <Button title="Neu anmelden" loading={signingOut} onPress={leave} />
    </CafeEntry>
  );
  if (failed || signingOut) return (
    <CafeEntry narrow>
      <Txt variant="title">{failed ? 'Abmeldung noch offen' : 'Abmeldung läuft …'}</Txt>
      {failed ? <Banner tone="attention">{failed}</Banner> : null}
      <Button title="Abmelden" loading={signingOut} onPress={leave} />
    </CafeEntry>
  );
  const items: TabBarItem<Tab>[] = [];
  if (counter) {
    items.push({ key: 'sale', label: 'Verkauf', icon: 'cash' }, { key: 'receipts', label: 'Belege', icon: 'receipt' });
  }
  if (own && !counter) {
    const open = board ? stationTickets(board.tables, own, 'queued').length : 0;
    items.push({ key: 'station', label: stationName[own], icon: stationIcon(own), badge: open || undefined,
      accessibilityLabel: open ? `${stationName[own]}, ${open === 1 ? '1 Bon' : open + ' Bons'} offen` : undefined });
  }
  if (tables && !counter) {
    const bons = board ? readyTickets(roomTables(board.tables)).length : 0, orders = board ? readyTakeaways(board).length : 0, ready = bons + orders;
    items.push({ key: 'tables', label: 'Tische', icon: 'tables', badge: ready || undefined,
      accessibilityLabel: ready ? 'Tische, ' + [bons && `${bons === 1 ? '1 Bon' : bons + ' Bons'} servierbereit`,
        orders && `${orders === 1 ? '1 Mitnahme' : orders + ' Mitnahmen'} fertig`].filter(Boolean).join(', ') : undefined });
  }
  if (!counter) items.push({ key: 'tasks', label: 'Aufgaben', icon: 'tasks' });
  if (manages(role) && !owner) items.push({ key: 'shift', label: 'Schicht', icon: 'clock' });
  items.push({ key: 'profile', label: 'Profil', icon: 'user' });
  const navigate = shared ? { nav: null, tabs: null } : navigation(width, { items, activeKey: shown, onSelect: next => {
    if (managing || signingOut) return;
    // „Aufgaben“ noch einmal antippen führt aus der großen Ansicht zurück zur Liste.
    if (next === tab) help(undefined);
    // Ebenso „Tische“ aus einem offenen Tisch. Laufende Vorgänge und Entwürfe hängen nicht an der Ansicht.
    if (next === tab && next === 'tables') goHome(home + 1);
    openClosing(undefined);
    aim(undefined);
    select(next);
  } });
  const notices = (
    <>
      {payment.notice}
      {counter ? <SaleNotice sales={connection.sales} state={selling} online={state.status === 'online'} card={board?.card} venue={board?.venue ?? profile.name} /> : null}
      {counter ? <ScanHost /> : null}
    </>
  );
  const checkout = cashier ? payment.checkout : undefined;
  // Wer Tische bedient oder kassiert, schließt auch ab: Im Café geht irgendwer als Letzter.
  const closes = till && board?.dayClosing && (role === 'service' || manages(role) || owner || board.teamOperations) ? till : undefined;
  const unclosed = closes && board?.unclosedDay ? shortDay(board.unclosedDay) : undefined;
  const reminder = unclosed && !large && !closing && !settings ? { text: `${unclosed} ist noch nicht abgeschlossen`, open: () => { select('profile'); openClosing('abschluss'); } } : undefined;
  const view: ShiftView = { station, client, state, city: profile.city, cafe: {
    profile, ...navigate, notices, checkout, hint, reminder, roleName: shared ? 'Gemeinsames Gerät' : connection.name ?? roleName(role, plan),
    account: shared && tab !== 'profile' ? () => select('profile') : undefined,
  } };
  const control = board?.control;
  const kept = counter ? 'Geparkte Verkäufe bleiben auf diesem Gerät.' : 'Offene Tische bleiben unverändert.';
  if (owner && settings) return (
    <Settings view={view} connection={connection} start={settings === 'start' ? undefined : settings} busy={busy}
      shift={{ pending, setPending, managing, setManaging }} close={() => openSettings(undefined)} />
  );
  if (tab === 'profile' && closing && closes) return (
    <ClosingPage view={view} till={closes} start={closing} unconfirmed={!!payment.pending || !!selling?.pending} close={() => openClosing(undefined)}
      openTable={tables && !counter ? id => { openClosing(undefined); aim(id); select('tables'); } : undefined}
      openSale={counter ? () => { openClosing(undefined); select('sale'); } : undefined} />
  );
  if (tab === 'profile') return (
    <SharedFrame {...view} cafe={{ ...view.cafe!, reminder: undefined }} title="Profil" onBack={shared ? () => select('station') : undefined} sideFit side={
      <Card style={look.stack}>
        <Txt variant="headline">Zugang</Txt>
        <Txt tone="secondary" variant="callout">{shared ? '' : counter ? 'Laufende und geparkte Verkäufe bleiben auf diesem Gerät. ' : 'Entwürfe bleiben bei deinem Profil. '}Nach dem Abmelden kannst du ein Profil wählen oder dich am Standort ausloggen.</Txt>
        {busy ? <Banner tone="attention">Bitte zuerst den offenen Vorgang prüfen.</Banner> : null}
        <Button title="Abmelden" icon="log-out" variant="secondary" disabled={busy} loading={signingOut} onPress={leave} />
      </Card>
    }>
      <View style={look.person}>
        <Avatar name={connection.name ?? roleName(role, plan)} colorKey={connection.profileId} size={48} />
        <View style={look.flex}>
          <Txt variant="headline">{connection.name ?? roleName(role, plan)}</Txt>
          {connection.name ? <Txt variant="caption" tone="secondary">{shared ? 'Gemeinsames Gerät' : roleName(role, plan)}</Txt> : null}
        </View>
      </View>
      {owner ? (
        <ListGroup dense>
          <ListRow dense title="Einstellungen" icon="settings" disabled={serving} onPress={() => openSettings(pending ? 'shift' : 'start')}
            subtitle={pending ? 'Schichtvorgang nicht bestätigt' : connection.menuPending ? 'Änderung am Sortiment nicht bestätigt'
              : awaitsAnswer(connection.settings) ? 'Änderung nicht bestätigt' : state.board?.logo === undefined ? 'Sortiment, Schicht und Zeiten' : 'Sortiment, Mitarbeiter, Betrieb'} />
        </ListGroup>
      ) : null}
      <ListGroup dense title={profile.name}>
        <ListRow dense title="Standort" icon="map-pin" value={profile.city} />
        {control ? <ListRow dense title="Schicht" icon="clock" value={control.open ? 'Offen' : 'Beendet'} /> : null}
        {control ? <ListRow dense title="Zeiten" icon="calendar-clock" value={`${control.start}–${control.end} Uhr`} /> : null}
      </ListGroup>
      {closes && ledger ? (
        <ListGroup dense>
          <ListRow dense title="Kasse abschließen" icon="cash" onPress={() => openClosing('abschluss')}
            subtitle={unanswered(ledger.flow) ? 'Abschluss nicht bestätigt' : unclosed && `${unclosed} ist noch offen`} />
          <ListRow dense title="Kassenbuch" icon="note" onPress={() => openClosing('kassenbuch')} subtitle={ledger.cash ? 'Buchung nicht bestätigt' : undefined} />
        </ListGroup>
      ) : null}
      <AppVersion busy={busy} after={`Danach meldest du dich neu an. ${kept}`} />
    </SharedFrame>
  );
  if (!board || !control) return (
    <SharedFrame {...view}>
      <EmptyState title={state.status === 'connecting' ? 'Schicht wird geladen …' : 'Schicht nicht erreichbar'}
        icon="store" message={state.status === 'connecting' ? undefined : 'Bitte Verbindung prüfen. Die Kasse versucht es automatisch erneut.'} />
      {state.status !== 'connecting' ? <Button title="Abmelden" variant="secondary" disabled={busy} onPress={leave} /> : null}
    </SharedFrame>
  );
  if (tab === 'shift' && manages(role)) return (
    <ShiftControls {...{ view, board, control, connection, pending, setPending, managing, setManaging }} />
  );
  // Belege und das Ergebnis des letzten Verkaufs bleiben auch nach Schichtende lesbar.
  if (counter && selling && (control.open || shown === 'receipts' || selling.done)) return (
    <Counter tab={shown === 'receipts' ? 'receipts' : 'sale'} {...{ board, view }} sales={connection.sales} state={selling} />
  );
  if (!control.open) return (
    <SharedFrame {...view}>
      <EmptyState title="Schicht geschlossen" icon="clock"
        message={`Die Schicht läuft von ${control.start} bis ${control.end} Uhr.${selling?.sale.lines.length || selling?.parked.length ? ' Offene Verkäufe bleiben auf diesem Gerät.' : ''}`}
        action={manages(role) ? { label: 'Zur Schicht', onPress: () => owner ? openSettings('shift') : select('shift') } : undefined} />
    </SharedFrame>
  );
  if (large) return (
    <StationView key={large} board={board} view={view} station={large} onBack={tab === 'tasks' ? () => help(undefined) : undefined} />
  );
  return tab === 'tables' && tables
    ? <Service board={board} view={view} home={home} first={target} />
    : <CafeTasks board={board} view={view} openStation={next => { if (next === own) select('station'); else help(next); }} />;
}

const styles = StyleSheet.create({
  shared: { gap: space.sm, alignItems: 'center' },
  stations: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, width: '100%' },
  station: { flexGrow: 1, flexBasis: 0, maxWidth: 240, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
});
