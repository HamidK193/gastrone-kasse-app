// Open work (serve, clear, clean, collect, manual) as list rows, plus the service reports of a table.
// The same rows and the same confirmation serve the table view and the tasks view. A confirmed task
// stays in its place for a moment with a drawn check ("Erledigt"), then leaves the list.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useDemo } from './context';
import { identityFixture as f, placeName, Session, Table } from './model';
import {
  canConfirmServeTask,
  canConfirmDepartureTask,
  canDiscardOperationalTask,
  completeTaskCommand,
  openTasks,
  Task,
  taskBelongsToTableVisit,
  taskScope,
  taskTypeLabels,
  taskTypeOrder,
  tableVacated,
  WorkflowCommand,
} from './tasks-model';
import {
  Banner,
  Button,
  CheckboxMark,
  Field,
  ListGroup,
  ListRow,
  Sheet,
  space,
  SuccessCheck,
  Txt,
  useToast,
} from './design/index';
import { guestCount, guestsWith, minutesText, partyCount } from './table-format';
import { pendingReadyUnits } from './production-board';
import { sentLines, unitOptions } from './order-units';

/** How long a just-confirmed task stays visible with its check before it leaves the list. */
const DONE_HOLD = 1600;

const confirmTitles: Partial<Record<Task['type'], string>> = {
  departure: 'Gäste gegangen bestätigen',
  clear: 'Abservieren bestätigen',
  clean: 'Reinigen und Tisch freigeben',
  serve: 'Servieren bestätigen',
};
const doneTitles: Partial<Record<Task['type'], string>> = {
  departure: 'Gästeabgang bestätigt',
  clear: 'Abserviert',
  clean: 'Tisch freigegeben',
  serve: 'Serviert',
};

function useMinuteClock(clock?: () => string) {
  const [now, setNow] = useState(() => clock ? Date.parse(clock()) : Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(clock ? Date.parse(clock()) : Date.now()), 15000);
    return () => clearInterval(timer);
  }, [clock]);
  return now;
}

/** Subtitle lines of a task row: where, who. Each fact group on its own line. */
function taskLines(session: Session, item: Task, compact: boolean) {
  const table = session.tables.find(t => t.id === item.tableId);
  const previous = !!item.visitId && !taskBelongsToTableVisit(item, table);
  const previousCycle = ['clear', 'clean'].includes(item.type) && !previous && item.cycle !== table?.clearCycle;
  const responsible = f.staffProfiles.find(p => p.id === item.responsibleId)?.displayName;
  const lines: string[] = [];
  if (!compact) {
    if (item.tableId === undefined) lines.push('Ohne Tisch');
    else if (!previous && table?.guests && !table.counter) {
      lines.push(`${placeName(table)}, ${guestCount(table.guests)}`);
    } else lines.push(table ? placeName(table) : `Tisch ${item.tableId}`);
  }
  if (previous) lines.push('Gehört zum vorherigen Besuch');
  else if (previousCycle) lines.push('Gehört zur vorherigen Abservierrunde');
  if (item.type === 'serve' && table && !previous) {
    const articles = table.units.filter(u => item.unitIds?.includes(u.id));
    const details = sentLines(session, articles).map(line => {
      const unit = line.units[0];
      const name = line.units.length > 1 ? `${line.units.length} × ${unit.name}` : unit.name;
      return [name, unitOptions(unit)].filter(Boolean).join(' · ');
    });
    if (details.length) lines.push(`${item.station ? `${item.station}: ` : ''}${details.join(', ')}`);
  }
  lines.push(responsible ? `Zuständig: ${responsible}` : 'Noch niemand zuständig');
  return { lines, previous };
}

/** The same facts for the row: the title already names the table, so only the guests stay. */
function taskSummary(lines: string[], item: Task, table?: Table) {
  const place = table && placeName(table);
  return lines
    .map(line => place && item.title.startsWith(`${place} `) && line.startsWith(place) ? line.slice(place.length).replace(/^, /, '') : line)
    .filter(Boolean)
    .join(' · ');
}

/**
 * Open tasks as rows. `grouped` shows one list block per activity (tasks view), otherwise one block,
 * optionally filtered to a table (table view, `compact` titles by activity). Empty: renders nothing.
 */
export function TaskList({
  tableId,
  compact = false,
  grouped = false,
  title,
  onFreed,
}: {
  tableId?: number;
  compact?: boolean;
  grouped?: boolean;
  title?: string;
  onFreed?: () => void;
}) {
  const { session, act, now: clock } = useDemo();
  const toast = useToast();
  const [preview, setPreview] = useState<{ task: Task; key: string } | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [justDone, setJustDone] = useState<Task[]>([]);
  const now = useMinuteClock(clock);
  const tasks = openTasks(session!).filter(task => tableId === undefined || task.tableId === tableId);
  useEffect(() => {
    if (!justDone.length) return;
    const timer = setTimeout(() => setJustDone([]), DONE_HOLD);
    return () => clearTimeout(timer);
  }, [justDone]);
  // Open tasks plus the ones just confirmed here, in the original order (creation time).
  const shown = [...tasks, ...justDone.filter(done => !tasks.some(t => t.id === done.id))].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || (a.tableId ?? 0) - (b.tableId ?? 0) || a.id.localeCompare(b.id),
  );
  const isDone = (item: Task) => !tasks.some(t => t.id === item.id);

  const close = () => {
    setPreview(null);
    setReason('');
    setError('');
  };
  const finish = (discard = false) => {
    if (!preview) return;
    try {
      const disposition = discard ? 'obsolete' : undefined;
      act(completeTaskCommand(preview.task, preview.key, disposition, discard ? reason : undefined));
      const finished = preview.task;
      close();
      setJustDone(previous => [...previous, finished]);
      const done = discard ? 'Als entfallen bestätigt' : doneTitles[preview.task.type] ?? 'Erledigt';
      toast.show({ tone: 'positive', title: done });
      if (!discard && preview.task.type === 'clean') onFreed?.();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const open = (item: Task, previous: boolean) => {
    if (item.type === 'collect' && !previous && item.tableId !== undefined) {
      router.push(`/table/${item.tableId}`);
      return;
    }
    setPreview({
      task: JSON.parse(JSON.stringify(item)),
      key: `task:${session!.id}:${session!.next}:${item.version}:${item.type}`,
    });
    setReason('');
    setError('');
  };

  const row = (item: Task) => {
    if (isDone(item)) {
      const name = compact ? taskTypeLabels[item.type] : item.title;
      return (
        <ListRow
          dense
          key={item.id}
          title={name}
          subtitle="Erledigt"
          leading={<SuccessCheck size={22} ring={false} />}
          accessibilityLabel={`${name}, erledigt`}
        />
      );
    }
    const { lines, previous } = taskLines(session!, item, compact);
    const age = Math.max(0, Math.floor((now - Date.parse(item.createdAt)) / 60000));
    const name = compact ? taskTypeLabels[item.type] : item.title;
    return (
      <ListRow
        dense
        chevron={false}
        key={item.id}
        title={name}
        subtitle={compact ? lines.join(' · ') : taskSummary(lines, item, session!.tables.find(t => t.id === item.tableId))}
        value={minutesText(age)}
        leading={<CheckboxMark checked={false} />}
        accessibilityLabel={`${name}, ${lines.join(', ')}, seit ${minutesText(age)}`}
        accessibilityHint={item.type === 'collect' ? 'Öffnet den Tisch' : 'Erledigung bestätigen'}
        onPress={() => open(item, previous)}
      />
    );
  };

  const task = preview?.task;
  const actual = session!.tasks.find(t => t.id === task?.id);
  const obsolete = !!actual && canDiscardOperationalTask(session!, actual);
  const actualTable = session!.tables.find(t => t.id === actual?.tableId);
  const cannotPerform =
    !!actual &&
    ((actual.type === 'serve' && !canConfirmServeTask(session!, actual)) ||
      (actual.type === 'departure' && (!actualTable || !canConfirmDepartureTask(actualTable))) ||
      (['departure', 'clear', 'clean', 'collect'].includes(actual.type) &&
        (!taskBelongsToTableVisit(actual, actualTable) ||
          (actual.type !== 'collect' && actual.cycle !== actualTable?.clearCycle))));
  const sheetTitle = (task && confirmTitles[task.type]) ?? 'Aufgabe erledigt?';
  // The button names the action, never repeats the question.
  const confirmLabel = (task && confirmTitles[task.type]) ?? 'Erledigt bestätigen';
  const reasonValid = reason.trim().length >= 3;
  const discardOnly = cannotPerform && obsolete;

  const list = grouped ? (
    taskTypeOrder.map(type => {
      const group = shown.filter(t => t.type === type);
      return group.length ? (
        <ListGroup dense key={type} title={taskTypeLabels[type]} separatorInset={46}>
          {group.map(row)}
        </ListGroup>
      ) : null;
    })
  ) : shown.length ? (
    <ListGroup dense title={title} separatorInset={46}>
      {shown.map(row)}
    </ListGroup>
  ) : null;

  return (
    <>
      {list}
      <Sheet
        visible={!!preview}
        onClose={close}
        title={sheetTitle}
        description={task && actual ? [task.title, ...taskLines(session!, actual, true).lines].join('\n') : task?.title}
        footer={
          discardOnly ? (
            <Button
              title="Als entfallen bestätigen"
              disabled={!reasonValid}
              onPress={() => finish(true)}
            />
          ) : (
            <Button
              title={confirmLabel}
              disabled={cannotPerform || task?.type === 'collect'}
              onPress={() => finish()}
            />
          )
        }
      >
        <Txt variant="callout" tone="secondary">
          {task?.type === 'clean'
            ? `Wird mit deinem Namen (${session!.operator!.name}) festgehalten. Danach ist der Tisch frei.`
            : task?.type === 'departure'
              ? 'Bitte am Tisch prüfen. Bestätige erst, wenn alle Gäste gegangen sind.'
              : `Wird mit deinem Namen (${session!.operator!.name}) festgehalten.`}
        </Txt>
        {cannotPerform ? (
          <Banner tone="attention">
            Diese Arbeit gehört nicht mehr zum aktuellen Besuch. Sie bleibt offen, bis du sie mit Grund als
            entfallen bestätigst.
          </Banner>
        ) : null}
        {obsolete ? (
          <View style={{ gap: space.sm }}>
            <Field label="Grund für entfallen" value={reason} onChangeText={setReason} />
            {!discardOnly ? (
              <Button
                title="Als entfallen bestätigen"
                variant="secondary"
                size="md"
                disabled={!reasonValid}
                onPress={() => finish(true)}
              />
            ) : null}
          </View>
        ) : null}
        {error ? <Banner tone="critical">{error}</Banner> : null}
      </Sheet>
    </>
  );
}

export type ServiceEvent = {
  id: string;
  /** Row label in the actions sheet. */
  label: string;
  /** Title of the confirmation. */
  confirmTitle: string;
  /** Primary button of the confirmation. */
  confirmLabel: string;
  /** Toast after success. */
  doneTitle: string;
  /** One sentence for the confirmation. */
  detail: string;
  command: WorkflowCommand['type'];
  orderId?: string;
};

/** Sent orders of this visit that nobody has reported as ready yet (announced courses wait). */
function readyOrders(session: Session, table: Table) {
  const released = table.units.filter(u => u.status === 'sent' && u.courseState !== 'held');
  const orders = [...new Set(released.map(u => u.orderId))];
  return orders.filter((id): id is string => !!id && pendingReadyUnits(session, table, id).length > 0);
}

/** Service reports available for a table right now (same rules as before, now as data). */
export function serviceEvents(session: Session, table: Table): ServiceEvent[] {
  if (table.status === 'free') return [];
  const events: ServiceEvent[] = [];
  if (!tableVacated(table)) {
    for (const orderId of readyOrders(session, table)) {
      const names = pendingReadyUnits(session, table, orderId).map(u => u.name);
      events.push({
        id: `ready:${orderId}`,
        label:
          names.length === 1
            ? `${names[0]} servierbereit melden`
            : `${names[0]} + ${names.length - 1} weitere servierbereit melden`,
        confirmTitle: 'Servierbereitschaft bestätigen',
        confirmLabel: 'Servierbereit melden',
        doneTitle: 'Servierbereit gemeldet',
        detail: `${names.join(', ')} für ${placeName(table)}.`,
        command: 'markReady',
        orderId,
      });
    }
  }
  // Counter orders have no table to clear and no seated party that leaves.
  if (table.counter) return events;
  events.push({
    id: 'clear',
    label: table.clearedCycle === table.clearCycle ? 'Erneut Abservieren nötig' : 'Abservieren nötig',
    confirmTitle: 'Abservieren nötig melden',
    confirmLabel: 'Abservieren melden',
    doneTitle: 'Abservieren gemeldet',
    detail: `Legt eine Abservier-Aufgabe für ${placeName(table)} an.`,
    command: 'requestClear',
  });
  if (!tableVacated(table) && table.parties.length) {
    events.push({
      id: 'departed',
      label: 'Gäste gegangen',
      confirmTitle: 'Ganze Tischgesellschaft gegangen?',
      confirmLabel: 'Gäste gegangen bestätigen',
      doneTitle: 'Gäste gegangen',
      detail:
        `Gilt für ${partyCount(table.parties.length)} mit ${guestsWith(table.guests)} an ${placeName(table)}. ` +
        'Offene Bestellungen bleiben erhalten.',
      command: 'guestsDeparted',
    });
  }
  const collectOpen = openTasks(session).some(t => t.type === 'collect' && taskBelongsToTableVisit(t, table));
  if (!session.serviceOnly && table.units.some(u => u.status === 'sent') && !collectOpen) {
    events.push({
      id: 'bill',
      label: 'Rechnung gewünscht',
      confirmTitle: 'Rechnungswunsch bestätigen',
      confirmLabel: 'Rechnungswunsch melden',
      doneTitle: 'Rechnungswunsch gemeldet',
      detail: `${placeName(table)}.`,
      command: 'requestBill',
    });
  }
  return events;
}

/** Snapshot of a report at the moment it is chosen; the confirmation sends exactly this command. */
export function serviceCommand(session: Session, table: Table, event: ServiceEvent): WorkflowCommand {
  const key = `phase:${session.id}:${session.next}:${event.command}:${table.id}:${table.version}`;
  return { type: event.command, ...taskScope(table, key), ...(event.orderId ? { orderId: event.orderId } : {}) };
}
