import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { ShiftClient, type Board, type SharedTable, type Ticket } from '../../../../packages/shift/live';
import {
  Button, Card, Chip, EmptyState, Field, Segmented, Tile, Txt, color, formatCents, space, useLayoutMetrics,
} from './design/index';
import { lineKey, lineName, lineOptions } from '../../../../packages/shift/order-options';
import { partyLabel, tableParties } from '../../../../packages/shift/parties';
import { roomTables, takeawayDesk } from '../../../../packages/shift/takeaway';
import { placeName } from './place';
import { pilot } from './pilot';
import { SharedFrame, type ShiftView } from './shared-frame';
import { currentTable, sameVisit, sortedTables, stationName, tableState, type SortMode, type Workstation } from './shared-order';
import { ServiceTable } from './shared-service';
import { chargeName, chargeWord } from './cafe-card';
import { UnresolvedRow } from './cafe-card-view';
import { deskOf } from './cafe-desk';
import { tableSize, tabletWidth, toolRow, touchTarget } from './cafe-density';
import { CafeGrid } from './cafe-layout';
import { useSizeControl } from './cafe-size-control';
import { StationView } from './cafe-station';
import { ActivityStrip } from './cafe-strip';
import { foundTakeaways } from './cafe-takeaway';
import { TakeawayRow, TakeawayStart } from './cafe-takeaway-view';
import { sheetSettled, useSettled } from './cafe-fresh';
import { boardTime, waitingMinutes } from './cafe-wait';
import { TableFace } from './table-face';
import { tableTint } from './table-tint';

export function SharedShift({ station }: { station: Workstation }) {
  const [client] = useState(() => new ShiftClient(station));
  const state = useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
  useEffect(() => client.start(), [client]);
  const view = { station, client, state, city: pilot?.city };
  if (!state.board) {
    return (
      <SharedFrame {...view}>
        <EmptyState title={state.status === 'connecting' ? 'Schicht wird geladen …' : 'Schicht nicht erreichbar'} icon="store" />
      </SharedFrame>
    );
  }
  return station === 'service'
    ? <Service view={view} board={state.board} />
    : <StationView view={view} board={state.board} station={station} />;
}

type Props = { view: ShiftView; board: Board };

function PreviousDrafts({ view, board }: Props) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const drafts = view.client.getOrphans();
  if (!drafts.length) return null;
  const offline = view.state.status !== 'online';
  return (
    <View style={styles.drafts}>
      <Button
        title={expanded ? 'Alte Entwürfe ausblenden' : 'Alte Entwürfe ansehen'}
        icon="history"
        size="sm"
        variant="secondary"
        badge={drafts.length}
        onPress={() => { setExpanded(!expanded); setConfirm(null); }}
      />
      {expanded ? drafts.map(draft => {
        const key = JSON.stringify([draft.visit, draft.partyId]);
        // Den Platz einer beendeten Mitnahme kann schon die nächste haben.
        const table = board.tables.find(t => t.id === draft.table && (draft.table < takeawayDesk || t.visitId === draft.visit));
        const label = board.tableParties && table?.visitId === draft.visit ? partyLabel(table, draft.partyId ?? draft.visit) : '';
        return (
        <Card key={key} padding="sm" style={styles.card}>
          <Txt variant="headline">
            {placeName(table ?? { id: draft.table })} · {label ? label + ' abgeschlossen' : 'Besuch beendet'}
          </Txt>
          {draft.lines.map(line => (
            <Txt key={lineKey(line)}>
              {line.quantity}× {[lineName(line, board.products), ...lineOptions(line, board.products)].join(' · ')}
            </Txt>
          ))}
          {confirm === key ? (
            <>
              <Txt>Den ungesendeten Entwurf endgültig entfernen?</Txt>
              <Button
                title="Endgültig verwerfen"
                size="md"
                variant="danger"
                disabled={offline}
                onPress={() => { view.client.discardOrphan(draft.visit, draft.partyId); setConfirm(null); }}
              />
              <Button title="Abbrechen" variant="quiet" size="sm" onPress={() => setConfirm(null)} />
            </>
          ) : (
            <Button
              title="Entwurf verwerfen"
              size="sm"
              variant="quiet"
              destructive
              disabled={offline}
              onPress={() => setConfirm(key)}
            />
          )}
        </Card>
      ); }) : null}
    </View>
  );
}

/** Stationen mit Bons in diesem Stand, Bar zuerst. */
const stationsOf = (table: SharedTable, status: Ticket['status']) => (['bar', 'kueche'] as const)
  .filter(station => table.tickets.some(ticket => ticket.status === status && ticket.station === station));

function stationTask(table: SharedTable, status: Ticket['status']) {
  const name = stationsOf(table, status).map(station => stationName[station]).join(' und ');
  return name ? `${name} ${status === 'ready' ? 'servieren' : 'in Arbeit'}` : undefined;
}

export function Service({ view, board, tasks = false, home = 0, first }: Props & { tasks?: boolean;
  /** Tisch, der beim Öffnen der Ansicht schon offen ist, etwa aus dem Kassenabschluss. */
  first?: number;
  /** Mit jedem neuen Wert geht es zurück zur Liste, wie mit „Zurück“. Suche und Sortierung bleiben. */
  home?: number;
}) {
  const { width = 390 } = useLayoutMetrics();
  const [sort, setSort] = useState<SortMode>('Nummer');
  const [selected, select] = useState<SharedTable | null>(() => board.tables.find(({ id }) => id === first) ?? null);
  /** „Kassieren“ im Streifen: Das Blatt steht gleich offen. */
  const [paying, pay] = useState<number>();
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<'Alle' | 'Restaurant' | 'Terrasse'>('Alle');
  const size = useSizeControl('tables', { enabled: !!view.cafe && !tasks });
  const desk = deskOf(view.client);
  const [asked, answer] = useState(home);
  /** „Mitnehmen“ liegt am Handy dort, wo eben noch „Wartet auf Abholung“ stand. */
  const back = useSettled();
  const open = (table: SharedTable, version?: number) => { pay(version); select(table); };
  if (asked !== home) {
    answer(home);
    select(null);
  }
  if (selected && asked === home) {
    // Der Besuch beginnt erst am Server. Wer den Tisch frei angetippt und etwas gewählt hat, geht mit in den neuen Besuch.
    const followed = desk.follow(selected);
    const draft = selected.id === takeawayDesk ? view.client.getTakeaway() : undefined;
    const table = currentTable(selected, board.tables) ?? followed ?? (draft?.visitId === selected.visitId ? draft : undefined);
    if (table && table === followed && !sameVisit(selected, table)) select(table);
    const leave = () => { back.change(); select(null); };
    if (!table) {
      return (
        <SharedFrame {...view} title={placeName(selected)} onBack={leave}>
          {selected.takeaway ? (
            <EmptyState icon="bag" title="Bestellung beendet" message="Ein anderes Gerät hat sie abgeschlossen." action={{ label: 'Zu den Tischen', onPress: leave }} />
          ) : (
            <EmptyState
              icon="swap"
              title="Belegung geändert"
              message="Bitte wähle den Tisch neu. Frühere Entwürfe bleiben getrennt."
              action={{ label: 'Zu den Tischen', onPress: leave }}
            />
          )}
        </SharedFrame>
      );
    }
    return (
      <ServiceTable
        view={view}
        board={board}
        table={table}
        payVersion={paying}
        leave={leave}
        onUpdate={next => {
          if (!next) back.change();
          select(previous => previous === selected ? next : previous);
        }}
      />
    );
  }
  const filter = !!view.cafe && !tasks;
  // Eine Mitnahme ist kein Tisch: Sie steht in ihrer eigenen Zeile und zählt nirgends mit.
  const all = roomTables(board.tables);
  const orders = foundTakeaways(board.tables, query).filter(t => !tasks || t.tickets.every(b => b.status !== 'queued'));
  const room = filter && area !== 'Alle' ? all.filter(t => t.room === area) : all;
  const matching = sortedTables(tasks ? room.filter(t => tableState(t, board).rank <= 2) : room, tasks ? 'Aufgabe' : sort, query, board);
  // „Aufgabe“ zeigt nur Tische, an denen etwas offen ist. `hidden` zählt die freien, die Bereich und Suche erfüllen.
  const due = !tasks && sort === 'Aufgabe';
  const tables = due ? matching.filter(t => t.status !== 'free') : matching;
  const hidden = matching.length - tables.length;
  const narrowed = !!query.trim() || area !== 'Alle';
  const summary = filter ? tables : all;
  const free = summary.filter(t => t.status === 'free').length;
  const ready = summary.filter(t => t.tickets.some(b => b.status === 'ready')).length;
  const seated = summary.filter(t => t.status === 'seated').length;
  const cleaning = summary.filter(t => t.status === 'cleaning').length;
  const count = due ? [`${tables.length || 'Kein'} ${tables.length > 1 ? 'Tische' : 'Tisch'} mit Aufgabe`, hidden && `${hidden} frei`].filter(Boolean).join(' · ')
    : filter ? `${tables.length} von ${all.length} Tischen · ${free} frei` : `Tische · ${free} frei`;
  const strip = filter && (board.teamOperations || view.station === 'service');
  const details = [!strip && ready && `${ready} zum Servieren`,
    seated && `${seated} zum Übernehmen`, cleaning && `${cleaning} zu reinigen`].filter(Boolean);
  const now = boardTime(board, view.state.lastSync);
  const tile = tableSize(width, size.level);
  const phone = width < tabletWidth;
  const start = strip && board.takeaway ? (
    <TakeawayStart client={view.client} wide={phone} open={() => {
      const next = back.settled() && sheetSettled() ? view.client.startTakeaway() : undefined;
      if (next) open(next);
    }} />
  ) : null;
  return (
    <SharedFrame {...view} title={view.cafe ? tasks ? 'Aufgaben' : 'Tische' : undefined} dense headerAction={phone ? undefined : start}
      footer={phone && start ? <View style={styles.foot}>{size.bar}{start}</View> : size.bar}>
      {filter ? <ActivityStrip board={board} view={view} open={open} pay={table => open(table, table.version)} serve={strip} idle="Nichts servierbereit, niemand wartet lange" /> : null}
      <PreviousDrafts view={view} board={board} />
      {filter ? view.cafe?.checkout?.device?.unresolved.map(entry => (
        <UnresolvedRow key={entry.key} entry={entry} open={() => { if (sheetSettled()) view.cafe?.checkout?.device?.inspect(entry); }} />
      )) : null}
      <View style={styles.tools}>
        {filter ? (
          <View style={styles.filters} accessibilityLabel="Bereich wählen">
            {(['Alle', 'Restaurant', 'Terrasse'] as const).map(value => (
              <Chip key={value} label={value} size="sm" selected={area === value} onPress={() => setArea(value)} />
            ))}
          </View>
        ) : null}
        {pilot || view.cafe ? (
          <Field label="Tisch oder Bereich suchen" placeholder="Suchen" variant="search" size="sm" value={query} onChangeText={setQuery}
            autoCorrect={false} style={styles.search} />
        ) : null}
        {!tasks ? (
          <View style={[styles.sort, size.button ? styles.sized : null]}>
            <View style={styles.order}>
              <Segmented options={['Nummer', 'Aufgabe', 'Frei zuerst']} value={sort} onChange={setSort} size="sm"
                accessibilityLabel="Tische sortieren" />
            </View>
            {size.button}
          </View>
        ) : null}
        <View style={styles.count}>
          <Txt variant="caption" tone="secondary" tabular>{count}</Txt>
          {details.length ? <Txt variant="caption" weight="semibold" color={color.accentText} tabular>{details.join(' · ')}</Txt> : null}
        </View>
      </View>
      <TakeawayRow tables={orders} board={board} view={view} now={now} open={open} />
      {!tables.length && hidden ? (
        <EmptyState title="Nichts offen" icon="check-circle"
          message={!narrowed ? 'Alle Tische sind frei.' : hidden === 1 ? `${placeName(matching[0])} ist frei.` : `${hidden} passende Tische sind frei.`}
          action={{ label: narrowed ? 'Freie Tische zeigen' : 'Alle Tische zeigen', onPress: () => setSort('Nummer') }} />
      ) : !tables.length && !(orders.length && query.trim()) ? (
        <EmptyState title={tasks && !query ? 'Keine offenen Aufgaben' : 'Kein Tisch gefunden'} icon={tasks && !query ? 'check-circle' : 'search'}
          message={tasks && !query ? 'Sobald etwas zu tun ist, erscheint der Tisch hier.' : 'Prüfe die Suche oder wähle einen anderen Bereich.'}
          action={filter && (query || area !== 'Alle') ? {
            label: 'Alle Tische zeigen', onPress: () => { setArea('Alle'); setQuery(''); },
          } : undefined} />
      ) : null}
      <CafeGrid min={tile.min} gap={tile.gap} maxWidth={view.cafe ? undefined : readable}>
        {tables.map(table => {
          const { label, tone, amount: due } = tableState(table, board, view.cafe?.checkout?.receipt(table.visitId));
          const stationStatus = view.cafe && label === 'Servieren' ? 'ready' : view.cafe && label === 'Offen' ? 'queued' : undefined;
          const taskLabel = stationStatus && stationTask(table, stationStatus);
          const title = placeName(table);
          const amount = due === undefined ? '' : due === null ? 'Preis prüfen' : formatCents(due);
          const isFree = table.status === 'free';
          const tint = tableTint(isFree, tone);
          const vacant = isFree || table.status === 'cleaning';
          const capacity = vacant
            ? table.seats === 1 ? '1 Platz' : `${table.seats} Plätze`
            : table.guests === 1 ? '1 Gast' : `${table.guests} Gäste`;
          const parties = board.tableParties && table.status === 'open' ? tableParties(table) : [];
          const draft = desk.at(table).lines.length > 0
            || (parties.length ? parties.some(p => view.client.getDraft(table, p.id).length > 0) : view.client.getDraft(table).length > 0);
          const groups = parties.length > 1 ? ' · ' + parties.length + ' Gruppen' : '';
          const minutes = waitingMinutes(table, now);
          return (
            <Tile
              key={table.id}
              testID="cafe-table-tile"
              onPress={() => open(table)}
              haptic="select"
              style={[styles.tile, tile.padding]}
              cornerRadius={tile.radius}
              minHeight={tile.height}
              tint={tint}
              accessibilityLabel={`${title}, ${taskLabel ?? label}${amount ? ', ' + amount : ''}, ${table.room}, ${capacity}${groups}${draft ? ', Entwurf' : ''}${minutes === undefined ? '' : `, seit ${minutes} Min.`}`}
            >
              <TableFace name={title} width={width} size={tile} tone={tone} tint={tint} amount={amount} minutes={minutes} draft={draft}
                status={table.card && label === chargeName(table.card) ? chargeWord(table.card) : label === 'Übernehmen' ? 'Gäste da' : taskLabel && label === 'Offen' ? 'In Arbeit' : label}
                stations={stationStatus ? stationsOf(table, stationStatus) : undefined} detail={capacity} guests={vacant ? undefined : table.guests} />
            </Tile>
          );
        })}
      </CafeGrid>
    </SharedFrame>
  );
}

/** Außerhalb des Café-Rahmens begrenzt `Screen` den Inhalt auf diese Breite. */
const readable = 720;

const styles = StyleSheet.create({
  // Jede Zeile ist 44 hoch, die sichtbaren Bedienelemente darin 32: Tippflächen berühren sich, ohne sich zu überdecken.
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xs },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: toolRow },
  search: { flexGrow: 1, flexShrink: 1, flexBasis: 100, minWidth: 100 },
  sort: { flexGrow: 1, flexShrink: 1, flexBasis: 264, maxWidth: 480, minHeight: toolRow, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  sized: { flexBasis: 264 + space.xs + touchTarget, maxWidth: 480 + space.xs + touchTarget },
  order: { flex: 1, minWidth: 0 },
  count: { flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, minHeight: 18, paddingBottom: 6 },
  tile: { flexGrow: 1 },
  foot: { gap: space.xs },
  card: { gap: space.xs, alignSelf: 'stretch' },
  drafts: { gap: space.xs, paddingVertical: space.xxs, alignItems: 'flex-start' },
});
