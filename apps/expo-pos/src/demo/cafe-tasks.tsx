import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, SharedTable, Station, Ticket } from '../../../../packages/shift/live';
import { allPartiesFinished, partyLabel, selectedParty, tableParties } from '../../../../packages/shift/parties';
import { roomTables, takeawayDesk } from '../../../../packages/shift/takeaway';
import { Button, EmptyState, PressableScale, Segmented, StatusBadge, Txt, space, useLayoutMetrics } from './design/index';
import { taskSize, toolRow } from './cafe-density';
import { CafeGrid } from './cafe-layout';
import { ActionButton, Articles, CompactRow, microOf, PlaceLine, rowBody, rows } from './cafe-rows';
import { useSizeControl } from './cafe-size-control';
import { SharedFrame, TicketLines, type ShiftView } from './shared-frame';
import { calledName, placeName } from './place';
import { TestPayment } from './cafe-checkout';
import { articleSummary, currentTable, settlement, stationName, timeOf } from './shared-order';
import { ClearActivity, TicketActivity } from './cafe-visit';
import { ServiceTable } from './shared-service';
import { ActivityStrip } from './cafe-strip';
import { readyTakeaways } from './cafe-takeaway';
import { usePickup } from './cafe-takeaway-view';
import { boardTime, ticketMinutes } from './cafe-wait';

const statusName = { queued: 'Gesendet', ready: 'Bereit', served: 'Serviert' } as const;
const order = { ready: 0, queued: 1, served: 2 };
type Filter = 'Alle Bereiche' | 'Service' | 'Küche' | 'Bar';
const stationOf: Partial<Record<Filter, Station>> = { Küche: 'kueche', Bar: 'bar' };
type Status = 'Alle' | 'Offen' | 'Erledigt' | typeof statusName[Ticket['status']];

export function CafeTasks({ board, view, openStation }: {
  board: Board; view: ShiftView;
  /** Öffnet die große Ansicht für Küche oder Bar. */
  openStation?: (station: Station) => void;
}) {
  const [filter, setFilter] = useState<Filter>('Alle Bereiche');
  const [status, setStatus] = useState<Status>(board.teamOperations ? 'Offen' : 'Alle');
  const [selected, select] = useState<{ table: SharedTable; partyId?: string } | null>(null);
  const [clearVersion, setClearVersion] = useState<number>();
  const [disclosed, disclose] = useState<string>();
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const sizing = useSizeControl('tasks', { enabled: !!view.cafe });
  const size = taskSize({ width, fontScale, level: sizing.level });
  const service = board.teamOperations || view.station === 'service';
  const online = view.state.status === 'online';
  const pickup = usePickup(view);
  function openTable(table: SharedTable | null, clear = false, partyId?: string) {
    select(table && { table, partyId });
    setClearVersion(clear ? table?.version : undefined);
  }
  if (selected && service) {
    const table = currentTable(selected.table, board.tables);
    const leave = () => openTable(null);
    if (table) return <ServiceTable view={view} board={board} table={table} clearVersion={clearVersion} initialPartyId={selected.partyId}
      leave={leave} onUpdate={openTable} />;
    return (
      <SharedFrame {...view} title={placeName(selected.table)} onBack={leave}>
        <EmptyState {...selected.table.takeaway ? { title: 'Bestellung beendet', icon: 'bag' as const } : { title: 'Belegung geändert', icon: 'swap' as const }} action={{ label: 'Zu den Aufgaben', onPress: leave }} />
      </SharedFrame>
    );
  }
  const visible = (ticket: Ticket) => {
    if (board.teamOperations) return status === 'Erledigt' ? ticket.status === 'served' : ticket.status !== 'served';
    return status === 'Alle' || status === statusName[ticket.status];
  };
  const serviceFilter = filter === 'Alle Bereiche' || filter === 'Service';
  const completed = status === 'Erledigt' ? (board.completedVisits ?? []).flatMap(visit => {
    if (serviceFilter) return [visit];
    const served = visit.served.filter(entry => stationName[entry.station] === filter);
    return served.length ? [{ ...visit, served }] : [];
  }).map(visit => ({ ...visit, takeaway: visit.tableId >= takeawayDesk })) : [];
  const completedKeys = new Set(completed.map(visit => visit.visitId));
  const tickets = board.tables.flatMap(table => table.tickets.map(ticket => ({ table, ticket })))
    // Von einer Mitnahme zeigt die Liste nur, was noch zu machen ist. Fertig steht sie einmal für alle Bons da.
    .filter(({ table, ticket }) => !completedKeys.has(table.visitId ?? '') && visible(ticket) && !(table.takeaway && ticket.status === 'ready') &&
      (filter === 'Alle Bereiche' || (filter === 'Service' ? ticket.status !== 'queued' : stationName[ticket.station] === filter)))
    .sort((a, b) => order[a.ticket.status] - order[b.ticket.status] || a.ticket.at.localeCompare(b.ticket.at));
  const groupOf = (table: SharedTable, ticket: Ticket) => board.tableParties ? ticket.partyId ?? table.visitId ?? undefined : undefined;
  const firstVisit = new Map<number, Ticket>();
  const firstGroup = new Map<string, Ticket>();
  const groupKey = (table: SharedTable, ticket: Ticket) => JSON.stringify([table.id, groupOf(table, ticket)]);
  for (const { table, ticket } of tickets) {
    const key = groupKey(table, ticket);
    if (!firstGroup.has(key)) firstGroup.set(key, ticket);
    if (!firstVisit.has(table.id)) firstVisit.set(table.id, ticket);
  }
  function canClear(table: SharedTable) {
    return board.tableParties ? allPartiesFinished(table) && tableParties(table).every(p => !view.client.getDraft(table, p.id).length)
      : !view.client.getDraft(table).length;
  }
  function serviceAction(table: SharedTable, ticket: Ticket) {
    if (table.takeaway) return null;
    const partyId = groupOf(table, ticket);
    const open = () => openTable(table, false, partyId);
    if (firstGroup.get(groupKey(table, ticket)) === ticket) {
      const checkout = view.cafe?.checkout;
      const { due, receipt, canClear: cleared } = settlement(table, board, checkout?.receipt(table.visitId, partyId), partyId);
      if (due) {
        const hasDraft = view.client.getDraft(table, partyId).length > 0;
        return (
          <>
            <TestPayment compact size={size} table={table} board={board} partyId={partyId} checkout={checkout} disabled={!online} hasDraft={hasDraft} />
            <Button title="Zum Tisch" size="xs" variant="quiet" onPress={open} />
          </>
        );
      }
      if (receipt && cleared && firstVisit.get(table.id) === ticket && canClear(table)) return (
        <Button title="Tisch abräumen" size="xs" disabled={!online || checkout?.blocked}
          onPress={() => openTable(table, true, partyId)} />
      );
    }
    return null;
  }
  const showService = (board.teamOperations ? status !== 'Erledigt' : status === 'Alle') && serviceFilter;
  const checkout = view.cafe?.checkout;
  const rooms = roomTables(board.tables);
  const serviceTasks = showService ? rooms.filter(table => {
    if (table.status !== 'open') return table.status === 'cleaning' || table.status === 'seated';
    if (!board.teamOperations) return board.tableParties && !table.tickets.length && allPartiesFinished(table);
    return (board.tableParties || table.tickets.length > 0) && settlement(table, board, checkout?.receipt(table.visitId)).canClear;
  }) : [];
  const payments = showService && board.teamOperations ? rooms.flatMap(table => {
    const groups = board.tableParties ? tableParties(table).map(p => p.id) : [undefined];
    return groups.filter(id => settlement(table, board, checkout?.receipt(table.visitId, id), id).due)
      .map(partyId => ({ table, partyId }));
  }) : [];
  const orders = showService || (!board.teamOperations && status === 'Bereit' && serviceFilter) ? readyTakeaways(board) : [];
  const now = boardTime(board, view.state.lastSync);
  const station = stationOf[filter];
  return (
    <SharedFrame {...view} title="Aufgaben" dense footer={sizing.bar}>
      {view.cafe && service ? <ActivityStrip board={board} view={view} open={openTable} /> : null}
      <View style={styles.tools}>
        <View style={styles.stations}>
          <Segmented options={['Alle Bereiche', 'Service', 'Küche', 'Bar']} value={filter} onChange={setFilter} size="sm" accessibilityLabel="Station" />
        </View>
        <View style={styles.states}>
          <View style={styles.status}>
            <Segmented options={board.teamOperations ? ['Offen', 'Erledigt'] : ['Alle', 'Gesendet', 'Bereit', 'Serviert']}
              value={status} onChange={setStatus} size="sm" accessibilityLabel="Bonstatus" />
          </View>
          {sizing.button}
        </View>
      </View>
      {station && openStation && (board.teamOperations || view.station === station) ? (
        <View style={styles.large}>
          <Button title={`${filter} groß anzeigen`} size="sm" variant="secondary" icon={station === 'bar' ? 'coffee' : 'utensils'}
            onPress={() => openStation(station)} />
        </View>
      ) : null}
      <View style={styles.heading}>
        <Txt variant="caption" weight="semibold">Gemeinsame Bons</Txt>
        <Txt variant="caption" tone="secondary" tabular>{tickets.length === 1 ? '1 Bon' : tickets.length + ' Bons'}</Txt>
      </View>
      {!tickets.length && !serviceTasks.length && !payments.length && !orders.length && !completed.length ? (
        <EmptyState icon="check-circle" title="Keine Aufgaben in dieser Auswahl"
          message={online ? 'Neue Bons erscheinen hier automatisch.' : 'Bitte Verbindung prüfen.'} />
      ) : null}
      <CafeGrid min={size.min} gap={size.gap}>
        {payments.map(({ table, partyId }) => (
          <CompactRow key={JSON.stringify([table.id, table.visitId, partyId])} size={size}>
            <TestPayment compact size={size} place={placeName(table)} open={() => openTable(table, false, partyId)} table={table} board={board}
              partyId={partyId} checkout={checkout} disabled={!online} hasDraft={!!view.client.getDraft(table, partyId).length} />
          </CompactRow>
        ))}
        {orders.map(({ table, state, since }) => {
          const name = calledName(table), partyId = board.tableParties ? table.visitId ?? undefined : undefined;
          const open = () => openTable(table, false, partyId);
          return (
            <CompactRow key={'mitnehmen-' + table.visitId} testID="takeaway-task" size={size}>
              {!service ? <View style={rowBody(size)}><PlaceLine name={name} detail={state.label} size={size} /></View> : state.paid ? (
                <>
                  <PressableScale accessibilityRole="button" accessibilityLabel={`${name} öffnen, ${state.label}`} onPress={open} style={rowBody(size)}>
                    <PlaceLine name={name} detail={state.label} minutes={ticketMinutes({ at: since }, now)} size={size} />
                  </PressableScale>
                  <ActionButton title="Abgeholt" accessibilityLabel={`Abgeholt · ${name}`} action={size.button} disabled={pickup.disabled} onPress={() => pickup.collect(table)} />
                </>
              ) : (
                <TestPayment compact size={size} place={name} open={open} table={table} board={board}
                  partyId={partyId} checkout={checkout} disabled={!online} hasDraft={!!view.client.getDraft(table, partyId).length} />
              )}
            </CompactRow>
          );
        })}
        {serviceTasks.map(table => {
          const label = table.status === 'open' ? 'Tisch abräumen' : table.status === 'seated' ? 'Tisch übernehmen' : 'Tisch reinigen';
          const status = table.status === 'open' ? 'Abräumen' : table.status === 'seated' ? 'Übernahme' : 'Reinigung';
          const previous = table.status === 'cleaning' && board.completedVisits?.find(visit => visit.visitId === table.visitId && visit.tableId === table.id);
          return (
            <CompactRow key={'service-' + table.id} size={size}>
              <View style={rowBody(size)}>
                <PlaceLine name={placeName(table)} detail={table.room} size={size} />
                {previous ? <ClearActivity confirmation={previous} size={size} /> : <Txt variant="caption" tone="secondary" style={microOf(size)}>Service</Txt>}
              </View>
              {service ? <ActionButton title={label} action={size.button} variant={table.status === 'open' ? 'primary' : 'secondary'}
                disabled={!online || (table.status === 'open' && (!!checkout?.blocked || !canClear(table)))}
                onPress={() => openTable(table, table.status === 'open')} />
                : <StatusBadge label={status} size="sm" tone="attention" style={styles.badge} />}
            </CompactRow>
          );
        })}
        {tickets.map(({ table, ticket }) => {
          const title = calledName(table);
          const expanded = !service && disclosed === ticket.id;
          const partyId = groupOf(table, ticket);
          const group = partyId && tableParties(table).length > 1 ? partyLabel(table, partyId) : undefined;
          const paid = partyId && selectedParty(table, partyId)?.testReceipt;
          const station = stationName[ticket.station];
          const status = statusName[ticket.status];
          const quantity = ticket.lines.reduce((sum, line) => sum + line.quantity, 0);
          const served = ticket.status === 'served';
          const minutes = served ? undefined : ticketMinutes(ticket, now);
          const quick = (board.teamOperations || view.station === ticket.station) && ticket.status === 'queued' ? (
              <ActionButton title="Fertig melden" action={size.button} disabled={!online || checkout?.blocked}
                onPress={() => void view.client.send(table, { kind: 'ready', ticketId: ticket.id })} />
            ) : service && ticket.status === 'ready' ? (
              <ActionButton title="Serviert" action={size.button} disabled={!online || checkout?.blocked}
                onPress={() => void view.client.send(table, { kind: 'serve', ticketId: ticket.id })} />
            ) : null;
          const action = service && !board.teamOperations && !quick ? serviceAction(table, ticket) : null;
          // Knopf, Reihenfolge und Bestätigung sagen den Stand schon. Ohne sie steht er bei der Station.
          const state = quick || ticket.readyBy || ticket.servedBy ? undefined : status;
          const spoken = `${station}${group ? ' · ' + group : ''}, ${status}, ${quantity} Artikel: ${articleSummary(ticket.lines, board.products)}`;
          return (
            <CompactRow key={ticket.id} testID="cafe-task-ticket" below={action} size={size}>
              <PressableScale accessibilityRole="button"
                accessibilityLabel={`${service ? title + ' öffnen' : 'Details zu ' + title}, ${spoken}`}
                accessibilityState={service ? undefined : { expanded }}
                onPress={() => service ? openTable(table, false, partyId) : disclose(expanded ? undefined : ticket.id)} style={rowBody(size)}>
                <PlaceLine name={title} detail={[station, state, paid && 'Bezahlt'].filter(Boolean).join(' · ')} minutes={minutes} size={size}
                  icon={service ? undefined : expanded ? 'chevron-up' : 'chevron-down'} />
                {expanded ? <TicketLines board={board} ticket={ticket} />
                  : <Articles lines={ticket.lines} products={board.products} lead={group} size={size}
                    numberOfLines={size.lines === Infinity ? undefined : size.lines} limit={size.chars} />}
                <TicketActivity ticket={ticket} size={size} />
                {expanded ? <Txt variant="caption" tone="secondary" style={microOf(size)}>{table.room} · Gesendet um {timeOf(ticket)} Uhr</Txt> : null}
              </PressableScale>
              {quick}
            </CompactRow>
          );
        })}
        {completed.map(({ takeaway, ...visit }) => (
          <CompactRow key={'cleared-' + visit.visitId} testID="cafe-task-cleared" size={size}>
            <View style={rowBody(size)}>
              <View style={rows.inline}>
                <Txt variant="callout" weight="semibold" tabular style={size.place}>
                  {/* Der Name von damals: Der Tisch kann inzwischen anders heißen oder fehlen. */}
                  {placeName({ id: visit.tableId, label: visit.tableLabel })}
                </Txt>
                {serviceFilter || takeaway ? <ClearActivity confirmation={visit} size={size} takeaway={takeaway} /> : null}
              </View>
              {takeaway ? null : visit.served.map((entry, index) => (
                <Txt key={index} variant="caption" tone="secondary" tabular style={microOf(size)}>
                  {stationName[entry.station]} · Serviert von {entry.name} · {timeOf(entry)}
                </Txt>
              ))}
            </View>
          </CompactRow>
        ))}
      </CafeGrid>
    </SharedFrame>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm },
  stations: { flexGrow: 2, flexBasis: 300, minHeight: toolRow, justifyContent: 'center' },
  states: { flexGrow: 1, flexBasis: 240, minHeight: toolRow, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  status: { flex: 1, minWidth: 0 },
  large: { flexDirection: 'row', alignItems: 'center', minHeight: toolRow },
  badge: { alignSelf: 'center' },
  heading: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 18, paddingBottom: space.xxs },
});
