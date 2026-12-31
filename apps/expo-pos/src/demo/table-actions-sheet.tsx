// The table's rarer actions in one sheet. One Modal, several views (menu → confirmation), so no
// second sheet is presented while the first one is closing.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useDemo } from './context';
import { drafts, Party, placeName, Table, unpaid } from './model';
import { berlinClock } from './time';
import { serviceCommand, ServiceEvent, serviceEvents } from './task-actions';
import { tableVacated, WorkflowCommand } from './tasks-model';
import {
  Banner,
  Button,
  Field,
  IconName,
  ListGroup,
  ListRow,
  Sheet,
  space,
  Stepper,
  Txt,
  useToast,
} from './design/index';
import { guestCount } from './table-format';

const eventNames: Record<string, string> = {
  open: 'Eröffnet',
  acceptReception: 'Vom Empfang übernommen',
  send: 'Bestellung gesendet',
  serve: 'Serviert',
  moveParty: 'Umgesetzt',
  moveTable: 'Tisch gewechselt',
  takeResponsibility: 'Übernommen',
  clean: 'Gereinigt',
  task: 'Aufgabe erledigt',
  fireCourse: 'Gang abgerufen',
  openCounter: 'Eröffnet',
  closeCounter: 'Geschlossen',
};
const MAX_PARTIES = 12;
const eventIcons: Record<WorkflowCommand['type'], IconName> = {
  markReady: 'bell',
  requestClear: 'platter',
  guestsDeparted: 'log-out',
  requestBill: 'receipt',
  clearService: 'platter',
  cleanTable: 'check',
};

type SheetView =
  | { kind: 'menu' }
  | { kind: 'event'; event: ServiceEvent; command: WorkflowCommand }
  | { kind: 'party'; name: string; guests: number; version: number }
  | { kind: 'responsibility'; version: number }
  | { kind: 'closeCounter'; version: number }
  | { kind: 'history' };

export function TableActionsSheet({
  table,
  party,
  visible,
  onClose,
  onPartyCreated,
  onCounterClosed,
}: {
  table: Table;
  party?: Party;
  visible: boolean;
  onClose: () => void;
  onPartyCreated: (partyId: string) => void;
  /** Counter orders: after "Thekenbestellung schließen" (leave the closed order). */
  onCounterClosed?: () => void;
}) {
  const { session, act } = useDemo();
  const toast = useToast();
  const [view, setView] = useState<SheetView>({ kind: 'menu' });
  const [error, setError] = useState('');
  const active = !['free', 'clean'].includes(table.status) && !tableVacated(table);
  const operator = session!.operator!;
  const mine = table.responsible?.id === operator.staffProfileId;
  const counter = !!table.counter;
  const name = placeName(table);
  const openSent = unpaid(table).length;

  const go = (next: SheetView) => {
    setError('');
    setView(next);
  };
  const close = () => {
    setError('');
    setView({ kind: 'menu' });
    onClose();
  };
  const run = (fn: () => void, done: string) => {
    try {
      fn();
      close();
      toast.show({ tone: 'positive', title: done });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const events = serviceEvents(session!, table);
  const ready = events.filter(event => event.command === 'markReady');
  const others = events.filter(event => event.command !== 'markReady');
  const menu = (
    <>
      {ready.length ? (
        // Kitchen and bar report per order. The dish is the row; the action is the group title.
        <ListGroup title="Servierbereit melden" separatorInset={60}>
          {ready.map(event => (
            <ListRow
              key={event.id}
              icon={eventIcons[event.command]}
              title={event.label.replace(/ servierbereit melden$/, '')}
              accessibilityLabel={event.label}
              onPress={() => go({ kind: 'event', event, command: serviceCommand(session!, table, event) })}
            />
          ))}
        </ListGroup>
      ) : null}
      {others.length ? (
        <ListGroup title="Service" separatorInset={60}>
          {others.map(event => (
            <ListRow
              key={event.id}
              icon={eventIcons[event.command]}
              title={event.label}
              onPress={() => go({ kind: 'event', event, command: serviceCommand(session!, table, event) })}
            />
          ))}
        </ListGroup>
      ) : null}
      <ListGroup title={counter ? 'Theke' : 'Tisch'} separatorInset={60}>
        {counter && active ? (
          <ListRow
            icon="check-circle"
            title="Thekenbestellung schließen"
            subtitle={openSent
              ? session!.serviceOnly ? 'Gesendete Bestellungen bleiben in der Demo offen.' : 'Erst nach dem Kassieren möglich'
              : undefined}
            disabled={openSent > 0}
            onPress={() => go({ kind: 'closeCounter', version: table.version })}
          />
        ) : null}
        {active && !counter && !session!.receptionOnly ? (
          <ListRow
            icon="plus"
            title="Neue Partei"
            subtitle={table.parties.length >= MAX_PARTIES ? 'Höchstens 12 Parteien je Tisch' : undefined}
            disabled={table.parties.length >= MAX_PARTIES}
            onPress={() =>
              go({
                kind: 'party',
                name: `Partei ${table.parties.length + 1}`,
                guests: 2,
                version: table.version,
              })
            }
          />
        ) : null}
        {active && !counter && !session!.receptionOnly ? (
          <ListRow
            icon="swap"
            title="Tisch verwalten"
            subtitle="Positionen, Partei oder ganzen Tisch umsetzen"
            onPress={() => {
              close();
              router.push({
                pathname: '/transfer',
                params: { table: table.id, ...(party ? { party: party.id } : {}) },
              });
            }}
          />
        ) : null}
        {active ? (
          <ListRow
            icon="user"
            title="Zuständigkeit übernehmen"
            subtitle={mine ? 'Du bist zuständig' : `Zuständig: ${table.responsible?.name ?? 'niemand'}`}
            disabled={mine}
            onPress={() => go({ kind: 'responsibility', version: table.version })}
          />
        ) : null}
        <ListRow icon="history" title="Verlauf" onPress={() => go({ kind: 'history' })} />
      </ListGroup>
    </>
  );

  let title = name;
  let description: string | undefined;
  let body: React.ReactNode = menu;
  let footer: React.ReactNode;

  if (view.kind === 'event') {
    const { event, command } = view;
    title = event.confirmTitle;
    description = event.detail;
    body = null;
    footer = <Button title={event.confirmLabel} onPress={() => run(() => act(command), event.doneTitle)} />;
  } else if (view.kind === 'party') {
    const draft = view;
    title = 'Neue Partei';
    description = 'Bestellt und zahlt getrennt. Bisherige Parteien bleiben erhalten.';
    body = (
      <View style={styles.form}>
        <Field label="Name der Partei" value={draft.name} onChangeText={name => go({ ...draft, name })} />
        <View style={styles.stepperRow}>
          <Txt variant="headline">Gäste</Txt>
          <Stepper
            value={draft.guests}
            min={1}
            max={12}
            format={guestCount}
            accessibilityLabel="Gäste der neuen Partei"
            onIncrement={() => go({ ...draft, guests: Math.min(12, draft.guests + 1) })}
            onDecrement={() => go({ ...draft, guests: Math.max(1, draft.guests - 1) })}
          />
        </View>
      </View>
    );
    footer = (
      <Button
        title="Partei anlegen"
        onPress={() =>
          run(() => {
            const name = draft.name.trim();
            const before = table.parties.map(p => p.id);
            const result = act({
              type: 'createParty',
              tableId: table.id,
              name,
              guests: draft.guests,
              key: ['party', session!.id, table.id, draft.version, name, draft.guests].join(':'),
              expectedVersion: draft.version,
            });
            const created = result.tables
              .find(t => t.id === table.id)
              ?.parties.find(p => !before.includes(p.id));
            if (created) onPartyCreated(created.id);
          }, 'Partei angelegt')
        }
      />
    );
  } else if (view.kind === 'responsibility') {
    const version = view.version;
    title = 'Zuständigkeit übernehmen?';
    description = `${name} geht von ${table.responsible?.name ?? 'niemandem'} an ${operator.name}.`;
    body = null;
    footer = (
      <Button
        title="Zuständigkeit übernehmen"
        onPress={() =>
          run(
            () =>
              act({
                type: 'takeResponsibility',
                tableId: table.id,
                expectedVersion: version,
                key: ['responsible', session!.id, table.id, version].join(':'),
              }),
            'Zuständigkeit übernommen',
          )
        }
      />
    );
  } else if (view.kind === 'closeCounter') {
    const version = view.version;
    const pending = drafts(table).length;
    title = `${name} schließen?`;
    const discarded =
      pending === 1 ? '1 nicht gesendete Position wird' : `${pending} nicht gesendete Positionen werden`;
    description = pending ? `${discarded} verworfen.` : 'Die Bestellung verschwindet aus der Thekenliste.';
    body = null;
    footer = (
      <Button
        title="Thekenbestellung schließen"
        variant={pending ? 'danger' : 'primary'}
        onPress={() =>
          run(() => {
            act({
              type: 'closeCounter',
              tableId: table.id,
              expectedVersion: version,
              key: ['counter-close', session!.id, table.id, version].join(':'),
            });
            onCounterClosed?.();
          }, 'Thekenbestellung geschlossen')
        }
      />
    );
  } else if (view.kind === 'history') {
    title = 'Verlauf';
    const entries = session!.audit.filter(a => a.tableId === table.id && eventNames[a.type]);
    body = entries.length ? (
      <ListGroup>
        {entries.map(a => (
          <ListRow
            key={a.id}
            title={eventNames[a.type]}
            subtitle={'name' in a.actor ? a.actor.name : 'System'}
            value={berlinClock(a.at)}
          />
        ))}
      </ListGroup>
    ) : (
      <Txt variant="callout" tone="secondary">
        Für diesen Tisch ist noch nichts verzeichnet.
      </Txt>
    );
  }

  const back =
    view.kind === 'menu' ? null : (
      <Button title="Zurück zu den Aktionen" variant="quiet" size="md" onPress={() => go({ kind: 'menu' })} />
    );

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={title}
      description={description}
      footer={
        footer || back ? (
          <>
            {footer}
            {back}
          </>
        ) : undefined
      }
    >
      {body}
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
});
