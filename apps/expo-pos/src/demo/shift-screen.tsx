// "Schicht": before work one view with one action, "Dienst beginnen", under a large clock that
// shows the moment being recorded. Starting plays a short success moment, then the tables open.
// While working the large figure is the time on duty; confirmed timestamps and the end-of-work
// confirmation follow. Reached from the profile, no own tab. Profiles with the management right
// (the owner) also land here and get a quiet second way into "Verwaltung" that starts no work time.
import React, { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { dutyBadge, formatDuration, germanDate, workEventLabel } from './duty';
import {
  activePeriod,
  canCloseServicePeriod,
  canOpenServicePeriod,
  currentWork,
  entryRoute,
  hasGrant,
  openServiceTables,
  periodReminder,
  pilot,
  placeName,
  shiftDurations,
} from './model';
import { berlinClock, berlinInput, periodPolicy } from './time';
import { WorkEndSheet } from './work-end-sheet';
import { Shell } from './ui';
import {
  Banner,
  Button,
  haptic,
  ListGroup,
  ListRow,
  space,
  StatusBadge,
  SuccessMoment,
  Txt,
} from './design/index';

/** How long the success moment stays before the tables open (check draws in 280 ms). */
const JOINED_HOLD = 900;
const systemTime = () => new Date().toISOString();

const periodState = { open: 'Offen', ended: 'Beendet', scheduled: 'Geplant' } as const;
const periodTone = { open: 'positive', ended: 'neutral', scheduled: 'neutral' } as const;

export function ShiftScreen() {
  const { session, act, now: clock = systemTime } = useDemo();
  const [error, setError] = useState('');
  const [joined, setJoined] = useState<string | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [now, setNow] = useState(clock);
  const [endKey, setEndKey] = useState(0);
  const [endOpen, setEndOpen] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 15000);
    return () => clearInterval(timer);
  }, [clock]);
  useEffect(
    () => () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
    },
    [],
  );

  const state = session!;
  const work = currentWork(state);
  const period = activePeriod(state)!;
  const operator = state.operator!;
  const idle = !work || work.status === 'ended';
  const time = shiftDurations(work?.events ?? [], now);
  const open = openServiceTables(state);
  const pending = state.tables.filter(t => t.status !== 'free');
  const untilMidnight = !!pilot && !!state.stripeSandbox && period.status === 'ended'
    && Date.parse(now) >= Date.parse(period.hardEndAt);
  const canOpenPeriod = !untilMidnight && canOpenServicePeriod(state);
  const canManage = hasGrant(state, 'catalog.manage');

  const attempt = (action: () => void) => {
    try {
      action();
      setError('');
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
    }
  };
  const join = () =>
    attempt(() => {
      const next = act({ type: 'work', event: 'start' });
      haptic.success();
      if (next.receptionOnly) {
        router.replace(entryRoute(next));
        return;
      }
      setJoined(berlinInput(clock()).time);
      leaveTimer.current = setTimeout(() => router.replace(entryRoute(next)), JOINED_HOLD);
    });
  const startPeriod = () => attempt(() => act({ type: 'startPeriod' }));
  const reminder = periodReminder(state, now);
  const readyToClose =
    !pending.length &&
    state.tasks.every(t => t.status === 'done') &&
    (!!pilot || state.tasksDone.includes('mise-en-place'));
  const reminderText = readyToClose
    ? 'Sollende erreicht. Alles erledigt, du kannst die betriebliche Schicht schließen.'
    : pending.length
      ? `Sollende erreicht. Noch offen: ${pending.map(placeName).join(', ')}. Aufgaben prüfen.`
      : 'Sollende erreicht. Aufgaben prüfen.';
  const badge = dutyBadge(work?.status);
  const started = work?.events.find(event => event.type === 'start');

  if (joined) {
    return (
      <Shell title={`Hallo, ${operator.name}`} active="profile">
        <SuccessMoment title="Dienst begonnen" detail={`Seit ${joined} Uhr`} style={styles.success} />
      </Shell>
    );
  }

  const footer = idle ? (
    <Button
      title="Dienst beginnen"
      icon="play"
      haptic="none"
      disabled={period.status !== 'open'}
      onPress={join}
    />
  ) : (
    <Button
      title="Arbeitsende bestätigen"
      variant="secondary"
      onPress={() => {
        setEndKey(k => k + 1);
        setEndOpen(true);
      }}
    />
  );

  return (
    <Shell title={idle ? `Hallo, ${operator.name}` : 'Meine Arbeitszeit'} active="profile" footer={footer}>
      {state.receptionOnly ? <Banner tone="info">Mit Empfang · Berliner Demozeit</Banner> : null}
      {idle ? (
        <View style={styles.hero} accessible accessibilityLabel={`Jetzt ${berlinInput(now).time} Uhr`}>
          <Txt variant="callout" tone="secondary">
            {pilot ? 'Dein Testdienst beginnt um' : 'Deine Arbeitszeit beginnt um'}
          </Txt>
          <Txt variant="display" rounded tabular>
            {berlinInput(now).time}
          </Txt>
          <Txt variant="callout" tone="secondary">
            Danach geht es direkt zu den Tischen.
          </Txt>
        </View>
      ) : (
        <View style={styles.hero}>
          <StatusBadge label={badge.label} tone={badge.tone} />
          <Txt variant="display" rounded tabular accessibilityLabel={`Im Dienst ${formatDuration(time.workMs)}`}>
            {formatDuration(time.workMs)}
          </Txt>
          <Txt variant="callout" tone="secondary">
            {started ? `Seit ${berlinClock(started.at)}, Pause ${formatDuration(time.pauseMs)}` : undefined}
          </Txt>
        </View>
      )}

      {idle && canManage ? (
        <ListGroup>
          <ListRow
            title="Verwaltung"
            subtitle="Artikel, Warengruppen und PINs, ohne Dienstbeginn"
            icon="settings"
            accessibilityLabel="Verwaltung öffnen, ohne Dienstbeginn"
            onPress={() => router.replace('/administration')}
          />
        </ListGroup>
      ) : null}

      {untilMidnight ? (
        <Banner tone="attention">Die nächste Testschicht öffnet automatisch um Mitternacht.</Banner>
      ) : idle && period.status !== 'open' ? (
        <Banner
          tone="attention"
          title="Betriebliche Schicht geschlossen"
          action={canOpenPeriod ? { label: 'Neue betriebliche Schicht starten', onPress: startPeriod } : undefined}
        >
          {canOpenPeriod
            ? 'Starte die betriebliche Schicht, dann kannst du deinen Dienst beginnen.'
            : 'Wechsle im Profil zu Mira und starte als Schichtleitung eine neue Schicht. ' +
              'Die PIN steht in der Hilfe.'}
        </Banner>
      ) : null}
      {!idle && canOpenPeriod && period.status !== 'open' ? (
        <Button title="Neue betriebliche Schicht starten" variant="secondary" onPress={startPeriod} />
      ) : null}
      {period.status === 'ended' ? (
        <Banner tone="attention" title="Abschluss ausstehend">
          {`Offene Tische, Entwürfe und Aufgaben bleiben erhalten. Es gibt keinen automatischen Abschluss.${
            work && work.status !== 'ended' ? ' Dein Arbeitsende ist noch nicht bestätigt.' : ''
          }`}
        </Banner>
      ) : null}
      {reminder ? (
        <Banner
          tone="attention"
          action={{ label: 'In 15 Minuten erinnern', onPress: () => attempt(() => act({ type: 'snoozePeriod' })) }}
        >
          {reminderText}
        </Banner>
      ) : null}
      {state.serviceOnly && period.status === 'open' && canCloseServicePeriod(state) &&
        state.tables.some(t => t.units.some(unit => unit.status !== 'paid')) ? (
          <Banner tone="attention">
            {state.stripeSandbox
              ? 'Prüfe offene Entwürfe und Testzahlungen vor dem Schichtabschluss.'
              : 'Offene Bestellungen bleiben in der Service-Demo bestehen und sperren den betrieblichen Schichtabschluss.'}
          </Banner>
        ) : null}
      {reminder && readyToClose && canCloseServicePeriod(state) ? (
        <Button
          title="Betriebliche Schicht schließen"
          variant="secondary"
          onPress={() => attempt(() => act({ type: 'closePeriod' }))}
        />
      ) : null}
      {work?.status === 'paused' ? (
        <Banner tone="attention">Während der Pause ist der Service gesperrt. Beende die Pause im Profil.</Banner>
      ) : null}
      {error ? <Banner tone="critical">{error}</Banner> : null}

      <ListGroup title="Betriebliche Schicht">
        <ListRow
          title="Status"
          trailing={<StatusBadge label={periodState[period.status]} tone={periodTone[period.status]} />}
        />
        {state.stripeSandbox ? (
          <ListRow title="Testschicht" value="Berliner Ortszeit" />
        ) : pilot ? (
          <ListRow title="Testschicht" value="Training ab 11 Uhr" />
        ) : (
          <ListRow title="Zeitraum" value={`${periodPolicy.autoStartLocal}–${periodPolicy.plannedEndLocal} Uhr`} />
        )}
        <ListRow title="Tische im Service" value={String(open.length)} />
        <ListRow title="Geschäftsdatum" value={germanDate(state.registerShift!.businessDate)} />
      </ListGroup>

      {work ? (
        <ListGroup title="Bestätigte Zeitpunkte">
          {work.events.map((event, index) => (
            <ListRow
              key={index}
              title={workEventLabel[event.type]}
              subtitle={
                event.at !== event.recordedAt ? `Nachgetragen um ${berlinClock(event.recordedAt)}` : undefined
              }
              value={berlinClock(event.at)}
            />
          ))}
        </ListGroup>
      ) : null}

      {work?.status === 'working' ? (
        <ListGroup>
          <ListRow title="Offene Aufgaben prüfen" icon="tasks" onPress={() => router.push('/tasks')} />
        </ListGroup>
      ) : null}

      {endKey > 0 ? <WorkEndSheet key={endKey} visible={endOpen} onClose={() => setEndOpen(false)} /> : null}
    </Shell>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.xxs, paddingTop: space.xl, paddingBottom: space.lg },
  success: { paddingTop: space.xxxl * 2 },
});
