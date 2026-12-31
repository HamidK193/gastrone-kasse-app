// The table view as reusable parts: header, ticket (body) and action bar (footer). The phone route
// `/table/<id>` puts them into a Shell; the tables overview shows them as the right-hand panel from
// 700 pt. Rules are unchanged: same commands, versions and idempotency keys as before.
// Sent lines are grouped by course; a later course waits for its call ("Hauptgang abrufen" in the
// action bar, guarded against a double tap). Tapping a sent line books one more portion as a draft.
// Counter orders ("Theke") show their name and only the actions that make sense without a table.
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Href, router } from 'expo-router';
import { useDemo } from './context';
import { drafts, hasGrant, partyUnits, placeName, Session, Table, total, Unit, unpaid } from './model';
import { Course, courseLabels, nextHeldCourse } from './courses';
import { TaskList } from './task-actions';
import { financiallyComplete, taskScope, tableVacated } from './tasks-model';
import { berlinClock } from './time';
import { byCourse, repeatCommand, sentLines, unitOptions } from './order-units';
import { CourseSection, TicketGroup, TicketLine } from './ticket-line';
import { TableActionsSheet } from './table-actions-sheet';
import { OpenTableSheet } from './open-table-sheet';
import { ScreenHeader } from './screen-header';
import {
  Amount,
  Banner,
  Button,
  Chip,
  EmptyState,
  formatCents,
  haptic,
  IconButton,
  ListGroup,
  ListRow,
  Sheet,
  space,
  StatusBadge,
  Txt,
  useToast,
} from './design/index';
import { guestCount, positionCount, spokenCents, tableBadge } from './table-format';

type SheetName = 'none' | 'open' | 'clean' | 'takeover' | 'actions';
type PanelState = {
  key: string;
  party: string;
  sheet: SheetName;
  takeoverVersion: number | null;
  error: string;
  /** Course just called: its button shows the result for a moment and ignores a second tap. */
  fired?: Course;
};

export type TablePanel = {
  table: Table;
  title: string;
  header: React.ReactNode;
  body: React.ReactNode;
  footer?: React.ReactNode;
};

const stationOf = (unit: Unit) => (unit.revenueGroup === 'food' ? 'Küche' : 'Bar');
const FIRED_HOLD_MS = 2000;

type SentEntry = { key: string; units: Unit[]; unit: Unit; cents: number; meta?: string; held: boolean };

/** Sent lines, identical items of one order combined ("2×"), with station and time of their bon. */
function sentEntries(session: Session, units: Unit[], me: string): SentEntry[] {
  return sentLines(session, units).map(line => {
    const { at, held, submittedBy } = line;
    const unit = line.units[0];
    const station = stationOf(unit);
    const by = submittedBy && submittedBy.id !== me ? ` von ${submittedBy.name}` : '';
    const meta = held ? `${station}, angekündigt` : at ? `${station}, ${berlinClock(at)}${by}` : station;
    return { ...line, unit, cents: total(line.units), meta };
  });
}

/**
 * Builds the table view. `embedded` = shown next to the tables grid (no back button, navigation
 * pushes instead of replacing). `onFreed` runs after the table was released after cleaning.
 */
export function useTablePanel({
  tableId,
  partyParam,
  embedded = false,
  onBack,
  onFreed,
  onCounterClosed,
}: {
  tableId: number | undefined;
  partyParam?: string;
  embedded?: boolean;
  onBack?: () => void;
  onFreed?: () => void;
  /** After a counter order was closed (it leaves the lists). */
  onCounterClosed?: () => void;
}): TablePanel | null {
  const { session, act } = useDemo();
  const toast = useToast();
  const key = `${tableId ?? ''}:${partyParam ?? ''}`;
  const initial: PanelState = { key, party: partyParam ?? '', sheet: 'none', takeoverVersion: null, error: '' };
  const [stored, setStored] = useState<PanelState>(initial);
  const state = stored.key === key ? stored : initial;
  // Functional update: several patches in one handler (e.g. party created, then sheet closed) all apply.
  const patch = (next: Partial<PanelState>) =>
    setStored(previous => ({ ...(previous.key === key ? previous : initial), ...next }));

  // The "abgerufen" confirmation in the action bar steps back after a moment.
  useEffect(() => {
    if (!state.fired) return undefined;
    const release = () =>
      setStored(previous => (previous.key === key ? { ...previous, fired: undefined } : previous));
    const timer = setTimeout(release, FIRED_HOLD_MS);
    return () => clearTimeout(timer);
  }, [state.fired, key]);

  const selectedTable = session!.tables.find(t => t.id === tableId);
  const table = selectedTable?.receptionPrimary ? session!.tables.find(t => t.id === selectedTable.receptionPrimary) : selectedTable;
  if (!table) return null;

  const me = session!.operator!.staffProfileId;
  const only = table.parties.length === 1 ? table.parties[0] : undefined;
  const party = table.parties.find(p => p.id === state.party) ?? only;
  const draft = party ? drafts(table, party.id) : [];
  const open = party ? unpaid(table, party.id) : [];
  const active = !['free', 'clean'].includes(table.status) && !tableVacated(table);
  const counter = !!table.counter;
  const name = placeName(table);
  const waiting = active ? nextHeldCourse(table) : null;
  const badge = tableBadge(table);
  const navigate = (href: Href) => (embedded ? router.push(href) : router.replace(href));
  const catalog = (partyId: string) =>
    navigate({ pathname: '/catalog', params: { table: table.id, party: partyId } });
  const fail = (e: unknown) => patch({ error: (e as Error).message });

  const send = (takeover: boolean) => {
    if (!party) return;
    const foreign = draft.some(u => u.authorId && u.authorId !== me);
    if (!takeover && foreign) {
      patch({ sheet: 'takeover', takeoverVersion: table.version, error: '' });
      return;
    }
    const version = takeover && state.takeoverVersion !== null ? state.takeoverVersion : table.version;
    const count = draft.length;
    try {
      act({
        type: 'send',
        tableId: table.id,
        partyId: party.id,
        takeover,
        expectedVersion: version,
        key: ['send', session!.id, table.id, version].join(':'),
      });
      patch({ sheet: 'none', takeoverVersion: null, error: '' });
      haptic.success();
      toast.show({ tone: 'positive', title: 'Bestellung gesendet', detail: positionCount(count) });
    } catch (e) {
      fail(e);
    }
  };
  const fire = () => {
    if (!waiting || state.fired) return;
    const course = waiting.course;
    const label = courseLabels[course];
    const stations = [...new Set(waiting.units.map(stationOf))];
    try {
      act({
        type: 'fireCourse',
        tableId: table.id,
        course,
        expectedVersion: table.version,
        key: ['fire', session!.id, table.visitId, course, table.version].join(':'),
      });
      patch({ fired: course, error: '' });
      haptic.success();
      const target = stations.length > 1 ? 'Küche und Bar' : stations[0];
      const detail = `${positionCount(waiting.units.length)} an ${target}`;
      toast.show({ tone: 'positive', title: `${label} abgerufen`, detail });
    } catch (e) {
      fail(e);
    }
  };
  const rebook = (unit: Unit) => {
    const product = unit.productId ? session!.catalog.find(p => p.id === unit.productId) : undefined;
    if (!product) return;
    try {
      act(repeatCommand(session!, table, product, unit));
      patch({ error: '' });
      haptic.select();
      toast.show({ title: 'Nachgebucht', detail: `1 × ${unit.name}, noch nicht gesendet` });
    } catch (e) {
      fail(e);
    }
  };
  const fireLabel = state.fired ? `${courseLabels[state.fired]} abgerufen` : waiting
    ? `${courseLabels[waiting.course]} abrufen` : '';
  const waitingCount = waiting?.units.length ?? 0;
  const waitingText = waitingCount === 1 ? '1 Position wartet' : `${waitingCount} Positionen warten`;
  const fireButton = (primary: boolean) => (
    <Button
      title={fireLabel}
      size="md"
      icon={state.fired ? 'check' : 'bell'}
      variant={primary ? 'primary' : 'secondary'}
      haptic="none"
      disabled={!!state.fired}
      accessibilityLabel={waiting && !state.fired ? `${fireLabel}, ${waitingText}` : fireLabel}
      onPress={fire}
      style={styles.grow}
    />
  );
  const calling = !!waiting || !!state.fired;
  const clean = () => {
    try {
      act({ type: 'clean', ...taskScope(table, `clean:${session!.id}:${table.visitId}:${table.version}`) });
      patch({ party: '', sheet: 'none', error: '' });
      toast.show({ tone: 'positive', title: 'Tisch freigegeben' });
      onFreed?.();
    } catch (e) {
      fail(e);
    }
  };

  const actionsButton =
    table.status === 'free' ? null : (
      <IconButton
        icon="more"
        accessibilityLabel="Aktionen"
        onPress={() => patch({ sheet: 'actions', error: '' })}
      />
    );
  const seated = table.status !== 'free' && table.guests > 0;
  const lines = counter
    ? [table.counter?.name ? `Theke ${table.counter.number}` : 'Ohne Tisch']
    : [seated ? `${table.area}, ${guestCount(table.guests)}` : table.area];
  if (table.status !== 'free' && table.responsible) lines.push(`Zuständig: ${table.responsible.name}`);
  const header = (
    <ScreenHeader
      title={name}
      badge={<StatusBadge label={badge.label} tone={badge.tone} size="sm" />}
      lines={lines}
      onBack={embedded ? undefined : onBack}
      backLabel="Zurück zu den Tischen"
      trailing={actionsButton}
    />
  );

  const sheetError = state.sheet !== 'none' && state.error ? <Banner tone="critical">{state.error}</Banner> : null;
  const sheets = (
    <>
      <OpenTableSheet
        table={table.status === 'free' ? table : undefined}
        visible={state.sheet === 'open'}
        onClose={() => patch({ sheet: 'none' })}
        onOpened={(id, partyId) => {
          patch({ sheet: 'none', party: partyId });
          catalog(partyId);
        }}
      />
      <Sheet
        visible={state.sheet === 'clean'}
        onClose={() => patch({ sheet: 'none', error: '' })}
        title={`Ist ${name} gereinigt?`}
        description="Danach ist der Tisch frei für neue Gäste."
        footer={<Button title="Gereinigt und freigeben" icon="check" onPress={clean} />}
      >
        {sheetError}
      </Sheet>
      <Sheet
        visible={state.sheet === 'takeover'}
        onClose={() => patch({ sheet: 'none', takeoverVersion: null, error: '' })}
        title="Fremden Entwurf übernehmen?"
        description={
          `Der ursprüngliche Autor bleibt erhalten. ${session!.operator!.name} gibt die Bestellung frei.`
        }
        footer={<Button title="Übernehmen und senden" icon="send" haptic="none" onPress={() => send(true)} />}
      >
        {sheetError}
      </Sheet>
      {table.status !== 'free' ? (
        <TableActionsSheet
          table={table}
          party={party}
          visible={state.sheet === 'actions'}
          onClose={() => patch({ sheet: 'none' })}
          onPartyCreated={id => patch({ party: id })}
          onCounterClosed={onCounterClosed}
        />
      ) : null}
    </>
  );

  const chooser =
    table.parties.length > 1 ? (
      party ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="radiogroup"
          accessibilityLabel="Partei"
          style={styles.chipRow}
          contentContainerStyle={styles.chips}
        >
          {table.parties.map(p => (
            <Chip
              size="sm"
              key={p.id}
              label={p.name}
              selected={p.id === party.id}
              accessibilityLabel={`${p.name}, ${guestCount(p.guests)}, ${spokenCents(
                total(unpaid(table, p.id)) + total(drafts(table, p.id)),
              )}`}
              onPress={() => patch({ party: p.id, error: '' })}
            />
          ))}
        </ScrollView>
      ) : (
        <ListGroup dense title="Partei wählen">
          {table.parties.map(p => {
            const pending = drafts(table, p.id).length;
            return (
              <ListRow
                dense
                key={p.id}
                title={p.name}
                subtitle={[guestCount(p.guests), pending ? `${positionCount(pending)} nicht gesendet` : '']
                  .filter(Boolean)
                  .join(' · ')}
                trailing={<Amount cents={total(unpaid(table, p.id)) + total(drafts(table, p.id))} />}
                chevron
                onPress={() => patch({ party: p.id, error: '' })}
              />
            );
          })}
        </ListGroup>
      )
    ) : null;

  const ticket = party ? (
    <>
      {draft.length ? (
        <TicketGroup title="Neu">
          {draftSections(draft, unit => {
            const editable = active && !!unit.productId && unit.authorId === me;
            return (
              <TicketLine
                key={unit.id}
                name={unit.name}
                detail={unitOptions(unit) || undefined}
                cents={unit.cents}
                quantity={1}
                state="draft"
                meta={unit.authorId && unit.authorId !== me ? `von ${unit.author?.name ?? 'Service'}` : undefined}
                onPress={
                  editable
                    ? () =>
                        navigate({
                          pathname: '/product/[id]',
                          params: {
                            id: unit.productId!,
                            table: table.id,
                            party: party.id,
                            edit: unit.id,
                            origin: 'table',
                          },
                        })
                    : undefined
                }
              />
            );
          })}
        </TicketGroup>
      ) : null}
      {open.length ? (
        <TicketGroup title="Gesendet" footer={active ? 'Tipp auf eine Position bucht sie nach.' : undefined}>
          {sentSections(sentEntries(session!, open, me), item => (
            <TicketLine
              key={item.key}
              name={item.unit.name}
              detail={unitOptions(item.unit) || undefined}
              quantity={item.units.length}
              cents={item.cents}
              state="sent"
              waiting={item.held}
              meta={item.meta}
              onPress={active && item.unit.productId ? () => rebook(item.unit) : undefined}
              accessibilityHint={active ? 'Bucht eine weitere Portion als neue Position nach.' : undefined}
            />
          ))}
        </TicketGroup>
      ) : null}
      {calling && draft.length ? fireButton(false) : null}
      {draft.length || open.length ? (
        <View
          style={styles.total}
          accessible
          accessibilityLabel={`Summe ${spokenCents(total(open) + total(draft))}`}
        >
          <Txt variant="headline">{table.parties.length > 1 ? `Summe ${party.name}` : 'Summe'}</Txt>
          <Amount cents={total(open) + total(draft)} variant="title" rounded animate />
        </View>
      ) : active ? (
        <EmptyState
          icon="receipt"
          title="Noch keine Bestellung."
        />
      ) : null}
    </>
  ) : null;

  const body = (
    <>
      {state.sheet === 'none' && state.error ? <Banner tone="critical">{state.error}</Banner> : null}
      {table.status === 'free' ? (
        <EmptyState
          icon={counter ? 'check-circle' : 'users'}
          title={counter ? 'Diese Thekenbestellung ist geschlossen.' : session!.receptionOnly ? 'Ohne Übergabe' : 'Der Tisch ist frei.'}
        />
      ) : null}
      {session!.receptionOnly && table.status === 'free' ? (
        <Banner tone="info">Diese Vorschau öffnet freie Tische über eine Übergabe vom Empfang.</Banner>
      ) : null}
      {table.status === 'clean' ? (
        <EmptyState icon="check-circle" title="Gäste sind gegangen. Bitte reinigen." />
      ) : null}
      {tableVacated(table) && table.status !== 'clean' ? (
        <Banner tone="attention">
          {table.vacatedByMove
            ? 'Gesellschaft umgesetzt. Abservieren und Reinigen bleiben an diesem Tisch.'
            : 'Gäste gegangen. Offene Bestellungen bleiben erhalten.'}
        </Banner>
      ) : null}
      {!session!.serviceOnly && table.status !== 'free' ? (
        <CashSummary table={table} partyId={party?.id} />
      ) : null}
      {table.status !== 'free' ? chooser : null}
      {table.status !== 'free' ? ticket : null}
      {session!.stripeSandbox && party && active && open.length && hasGrant(session!, 'service.pay') ? (
        <Button title="Kassieren" icon="card" size="md" onPress={() => {
          const pending = session!.stripeSandbox!.pending;
          if (pending) {
            router.push({ pathname: '/payment', params: {
              table: pending.tableId, party: pending.partyId, units: pending.units.map(unit => unit.id).join(','),
            } });
          } else {
            router.push({ pathname: '/split', params: { table: table.id, party: party.id } });
          }
        }} />
      ) : null}
      <TaskList tableId={table.id} compact title="Offene Arbeiten" onFreed={onFreed} />
      {sheets}
    </>
  );

  let footer: React.ReactNode;
  if (table.status === 'free') {
    footer = counter || session!.receptionOnly ? undefined : (
      <Button title="Tisch öffnen" icon="users" size="md" onPress={() => patch({ sheet: 'open', error: '' })} />
    );
  } else if (table.status === 'clean') {
    footer = (
      <Button title="Tisch freigeben" icon="check" size="md" onPress={() => patch({ sheet: 'clean', error: '' })} />
    );
  } else if (party && active) {
    footer = draft.length ? (
      <View style={styles.footer}>
        <View style={styles.footerSummary}>
          <Txt variant="callout" tone="secondary">{`${positionCount(draft.length)} neu`}</Txt>
          <Amount cents={total(draft)} variant="headline" animate />
        </View>
        <View style={styles.footerButtons}>
          <Button
            title="Artikel hinzufügen"
            icon="plus"
            size="md"
            variant="secondary"
            onPress={() => catalog(party.id)}
            style={styles.grow}
          />
          <Button
            title="Bestellung senden"
            size="md"
            icon="send"
            badge={draft.length}
            haptic="none"
            accessibilityLabel={`Bestellung senden, ${positionCount(draft.length)}, ${spokenCents(total(draft))}`}
            onPress={() => send(false)}
            style={styles.grow}
          />
        </View>
      </View>
    ) : calling ? (
      <View style={styles.footerButtons}>
        <Button
          title="Artikel hinzufügen"
          icon="plus"
          size="md"
          variant="secondary"
          onPress={() => catalog(party.id)}
          style={styles.grow}
        />
        {fireButton(true)}
      </View>
    ) : (
      <Button title="Artikel hinzufügen" icon="plus" size="md" onPress={() => catalog(party.id)} />
    );
  } else if (calling && active) {
    footer = fireButton(true);
  }

  return { table, title: name, header, body, footer };
}

/** Drafts under their course heading as soon as more than one course is involved. */
function draftSections(units: Unit[], render: (unit: Unit) => React.ReactElement) {
  const groups = byCourse(units.map(unit => ({ units: [unit] })));
  if (groups.length < 2) return units.map(render);
  return groups.map(group => (
    <CourseSection key={group.course} label={courseLabels[group.course]}>
      {group.lines.map(line => render(line.units[0]))}
    </CourseSection>
  ));
}

/** Course sections when several courses are sent or one waits for its call; else plain lines. */
function sentSections(items: SentEntry[], render: (item: SentEntry) => React.ReactElement) {
  const groups = byCourse(items);
  if (groups.length < 2 && !items.some(item => item.held)) return items.map(render);
  return groups.map(group => (
    <CourseSection
      key={group.course}
      label={courseLabels[group.course]}
      badge={group.lines.some(item => item.held)
        ? <StatusBadge label="Wartet auf Abruf" tone="attention" size="sm" />
        : undefined}
    >
      {group.lines.map(render)}
    </CourseSection>
  ));
}

/** Cashier mode only (not the service version): what the whole table still owes. */
function CashSummary({ table, partyId }: { table: Table; partyId?: string }) {
  const tableOpen = unpaid(table);
  const tableDrafts = drafts(table);
  const status = tableOpen.length
    ? 'Gesendete Positionen offen'
    : tableDrafts.length
      ? 'Entwürfe offen'
      : financiallyComplete(table)
        ? 'Finanziell abgeschlossen'
        : 'Keine offenen gesendeten Positionen';
  const paid = partyId ? partyUnits(table, partyId).filter(u => u.status === 'paid').length : 0;
  return (
    <ListGroup dense title="Gesamter Tisch">
      <ListRow dense title={status} />
      <ListRow dense title="Zu kassieren" value={formatCents(total(tableOpen))} />
      {tableDrafts.length ? (
        <ListRow dense title="Noch nicht gesendet" value={formatCents(total(tableDrafts))} />
      ) : null}
      {paid ? <ListRow dense title="Abgeschlossene Positionen" value={String(paid)} /> : null}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  chips: { gap: space.xs, paddingVertical: 6 },
  chipRow: { flexGrow: 0, flexShrink: 0 },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.sm,
  },
  footer: { gap: space.xs },
  footerSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  footerButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  grow: { flexGrow: 1 },
});
