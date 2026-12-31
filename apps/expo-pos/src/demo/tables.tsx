// Route `/tables`: area switch, filters, table grid. From 700 pt the selected table sits on the right.
// The area "Theke" lists open counter orders (no table) and starts a new one.
import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { drafts, pilot, placeName, roomTables, Table, total, unpaid } from './model';
import { NewCounterTile, OpenCounterSheet } from './counter-sheet';
import { openTasks } from './tasks-model';
import { OpenTableSheet } from './open-table-sheet';
import { useTablePanel } from './table-panel';
import { TableGrid, TableTile, TableTileData } from './table-tile';
import { tableBadge } from './table-format';
import { Banner, Button, EmptyState, ListGroup, ListRow, Segmented, Sheet, space } from './design/index';
import { serviceTile, toolRow } from './cafe-density';
import { Shell, useServiceLayout } from './ui';
import { PilotFloorPlan } from './pilot-floor-plan';
import { TableSearch } from './table-search';
import { compactAreaLabels, hasPendingHandover } from './table-search-model';
import { readTableSort, rememberTableSort, sortOverviewTables, TableSort, tableSortOptions, tableWork } from './table-overview';

type Filter = 'Alle' | 'Frei' | 'Meine' | 'Mit Aufgabe';
const filters: Filter[] = ['Alle', 'Frei', 'Meine', 'Mit Aufgabe'];

export function TablesScreen() {
  const { table: tableParam, party: partyParam } = useLocalSearchParams<{ table?: string; party?: string }>();
  const { session, now } = useDemo();
  const state = session!;
  const pendingStripe = state.stripeSandbox?.pending;
  const { tableColumns, expanded, compactAreas } = useServiceLayout();
  const [searchQuery, setSearchQuery] = useState<string>();
  const closeSearch = () => setSearchQuery(undefined);
  const [area, setArea] = useState('Alle');
  const [view, setView] = useState<'Raster' | 'Grundriss'>('Raster');
  const [filter, setFilter] = useState<Filter>('Alle');
  const [selection, setSelection] = useState<{ param?: string; id?: number; party?: string }>({});
  const [opening, setOpening] = useState<number | null>(null);
  const [counterSheet, setCounterSheet] = useState(false);
  const [appearanceSheet, setAppearanceSheet] = useState<'filter' | 'sort'>();
  const [localSort, setLocalSort] = useState<{ key: string; value: TableSort }>();
  const sortKey = `${state.id}:${state.deviceAccess?.issuedAt}`;
  const sort = localSort?.key === sortKey ? localSort.value : readTableSort(now, sortKey);
  const chooseSort = (value: TableSort) => {
    rememberTableSort(now, sortKey, value);
    setLocalSort({ key: sortKey, value });
    setAppearanceSheet(undefined);
  };

  // A link like /tables?table=8 (wide windows coming from /table/8) selects that table once.
  const current =
    selection.param === tableParam
      ? selection
      : { param: tableParam, id: tableParam ? Number(tableParam) : undefined, party: partyParam };
  const select = (id: number | undefined) => setSelection({ param: tableParam, id });

  const me = state.operator!.staffProfileId;
  const works = openTasks(state);
  const tasksAt = (t: Table) => works.filter(task => task.tableId === t.id).length;
  const matches: Record<Filter, (t: Table) => boolean> = {
    Alle: () => true,
    Frei: t => t.status === 'free',
    Meine: t => t.status !== 'free' && t.responsible?.id === me,
    'Mit Aufgabe': t => tasksAt(t) > 0,
  };
  const room = roomTables(state);
  const areas = ['Alle', ...new Set(room.map(t => t.area)), ...(state.receptionOnly ? [] : ['Theke'])];
  // Closed counter orders stay in RAM for the audit but leave every list.
  const listed = state.tables.filter(t => !(t.counter && t.status === 'free'));
  const inArea = listed.filter(t => area === 'Alle' || t.area === area);
  const work = new Map(listed.map(table => [table.id, tableWork(state, table, works)]));
  const tables = sortOverviewTables(inArea.filter(matches[filter]), sort, work, !!state.receptionOnly);
  const atCounter = area === 'Theke';
  const hasPlan = !!pilot?.plans?.length && !atCounter;
  const showPlan = hasPlan && view === 'Grundriss';
  const visible = showPlan ? tables.filter(t => !t.counter) : tables;
  const filterLabel = (value: Filter) => state.receptionOnly && value === 'Frei' ? 'Ohne Übergabe' : value;
  const filterCount = (value: Filter) => inArea.filter(t => (!showPlan || !t.counter) && matches[value](t)).length;

  const panel = useTablePanel({
    tableId: expanded ? current.id : undefined,
    partyParam: current.party,
    embedded: true,
    onCounterClosed: () => select(undefined),
  });

  const tileData = (t: Table): TableTileData => ({
    id: t.id,
    label: t.label,
    ...(t.counter ? { title: placeName(t) } : {}),
    badge: hasPendingHandover(t, !!state.receptionOnly) ? { label: 'Ohne Übergabe', tone: 'neutral' } : tableBadge(t),
    area: t.counter ? undefined : t.area,
    areaLabel: compactAreas ? compactAreaLabels[t.area] : undefined,
    seats: t.status === 'free' ? t.seats : undefined,
    work: work.get(t.id),
    free: t.status === 'free',
    receptionLocked: hasPendingHandover(t, !!state.receptionOnly),
    guests: t.counter ? 0 : t.guests,
    minutes: t.minutes,
    openCents: total(unpaid(t)) + total(drafts(t)),
    responsible: t.status === 'free' ? undefined : t.responsible?.name,
    tasks: tasksAt(t),
  });
  const press = (t: Table) => {
    if (t.receptionPrimary) {
      if (expanded) select(t.receptionPrimary);
      else router.push(`/table/${t.receptionPrimary}`);
      return;
    }
    if (state.receptionOnly && t.status === 'free') {
      if (expanded) select(t.id);
      return;
    }
    if (t.status === 'free') {
      if (expanded) select(t.id);
      setOpening(t.id);
    } else if (expanded) select(t.id);
    else router.push(`/table/${t.id}`);
  };
  const openingTable = state.tables.find(t => t.id === opening && t.status === 'free');

  const rightActions = expanded
    ? sortOverviewTables(listed.filter(table => work.get(table.id)?.actionable), 'Zu tun', work, !!state.receptionOnly).slice(0, 3)
    : [];
  const freeByArea = new Map<string, number>();
  if (expanded) for (const table of room) {
    if (table.status !== 'free' || table.receptionPrimary || hasPendingHandover(table, !!state.receptionOnly)) continue;
    freeByArea.set(table.area, (freeByArea.get(table.area) ?? 0) + 1);
  }
  const side = expanded ? (
    panel ? (
      <View style={styles.side}>
        {panel.header}
        {panel.body}
      </View>
    ) : (
      <View style={styles.side}>
        <ListGroup dense title="Jetzt im Service">
          {rightActions.length ? rightActions.map(table => (
            <ListRow dense key={table.id} title={placeName(table)} subtitle={work.get(table.id)?.label} onPress={() => press(table)} />
          )) : <ListRow dense title="Keine sofortige Aufgabe" />}
        </ListGroup>
        <ListGroup dense title="Freie Tische">
          {freeByArea.size ? [...freeByArea].map(([name, count]) => (
            <ListRow dense key={name} title={name} value={String(count)} onPress={() => {
              closeSearch();
              setArea(name);
              setFilter('Frei');
            }} />
          )) : <ListRow dense title={state.receptionOnly ? 'Freigabe über den Empfang' : 'Derzeit keine freien Tische'} />}
        </ListGroup>
      </View>
    )
  ) : undefined;

  return (
    <Shell wide dense title="Tische" active="tables" side={side} sideFooter={panel?.footer}
      titleAside={searchQuery !== undefined
        ? <Button title={compactAreas ? 'Schließen' : 'Suche schließen'} accessibilityLabel="Suche schließen" size="sm" variant="quiet" onPress={closeSearch} />
        : <Button title={compactAreas ? 'Suchen' : 'Tisch finden'} accessibilityLabel="Tisch finden" size="sm"
          variant="secondary" icon="search" onPress={() => setSearchQuery('')} />}>
      {state.stripeSandbox ? (
        <Banner title="Stripe-Testkasse" tone={pendingStripe ? 'attention' : 'info'}
          action={pendingStripe ? {
            label: 'Status prüfen',
            onPress: () => router.push({ pathname: '/payment', params: {
              table: pendingStripe.tableId, party: pendingStripe.partyId,
              units: pendingStripe.units.map(unit => unit.id).join(','),
            } }),
          } : undefined}>
          {pendingStripe ? 'Eine Testzahlung wartet auf Bestätigung.' : 'Kartenzahlungen laufen über die Stripe-Sandbox.'}
        </Banner>
      ) : null}
      {state.receptionOnly ? (
        <Banner title="Mit Empfang · ab 18:10">
          Platziere eine Gruppe im Empfang und bestätige ihre Übergabe hier.
        </Banner>
      ) : null}
      {searchQuery !== undefined ? (
        <TableSearch tables={room} receptionOnly={!!state.receptionOnly} query={searchQuery} onQuery={setSearchQuery}
          onSelect={table => { closeSearch(); press(table); }} onClose={closeSearch} />
      ) : <>
        {areas.length > 2 ? (
          <View style={styles.tools}>
            <Segmented
              size="sm"
              options={areas.map(name =>
                name === 'Alle'
                  ? { value: name, label: compactAreas ? 'Alle' : 'Alle Bereiche', accessibilityLabel: 'Alle Bereiche' }
                  : { value: name, label: compactAreas ? compactAreaLabels[name] ?? name : name, accessibilityLabel: name },
              )}
              value={area}
              onChange={setArea}
              accessibilityLabel="Bereich"
            />
          </View>
        ) : null}
        <View style={styles.controls}>
          <Button title={filterLabel(filter)} badge={filterCount(filter)}
            accessibilityLabel={`Filter: ${filterLabel(filter)}, ${filterCount(filter)}`} icon="filter" variant="secondary" size="xs"
            onPress={() => setAppearanceSheet('filter')} />
          {showPlan ? null : (
            <Button title={sort} accessibilityLabel={`Sortierung: ${sort}`} icon="chevron-down" iconPosition="trailing"
              variant="secondary" size="xs" onPress={() => setAppearanceSheet('sort')} />
          )}
          {hasPlan ? (
            <Segmented size="sm" options={['Raster', 'Grundriss']} value={view} onChange={setView} accessibilityLabel="Tischansicht" />
          ) : null}
        </View>
        {showPlan && visible.length ? (
          <PilotFloorPlan tables={visible} selectedId={expanded ? current.id : undefined} onSelect={press} />
        ) : visible.length || atCounter ? (
          <TableGrid columns={tableColumns} gap={serviceTile.gap}>
            {[
              ...(atCounter ? [<NewCounterTile key="new" onPress={() => setCounterSheet(true)} />] : []),
              ...tables.map(t => (
                <TableTile
                  key={t.id}
                  tile={tileData(t)}
                  selected={!!expanded && panel?.table.id === t.id}
                  onPress={() => press(t)}
                />
              )),
            ]}
          </TableGrid>
        ) : (
          <EmptyState
            icon="filter"
            title="Keine Tische für diese Auswahl."
            action={{
              label: 'Alle Tische zeigen',
              onPress: () => {
                setArea('Alle');
                setFilter('Alle');
              },
            }}
          />
        )}
      </>}
      <Sheet visible={!!appearanceSheet} onClose={() => setAppearanceSheet(undefined)}
        title={appearanceSheet === 'filter' ? 'Tische filtern' : 'Tische sortieren'}>
        {appearanceSheet === 'filter' ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Filter">
            <ListGroup>
              {filters.map(value => (
                <ListRow key={value} title={filterLabel(value)} value={String(filterCount(value))}
                  control="radio" checked={filter === value} onPress={() => { setFilter(value); setAppearanceSheet(undefined); }} />
              ))}
            </ListGroup>
          </View>
        ) : appearanceSheet === 'sort' ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Sortierung">
            <ListGroup>
              {tableSortOptions.map(value => (
                <ListRow key={value} title={value} control="radio" checked={sort === value} onPress={() => chooseSort(value)} />
              ))}
            </ListGroup>
          </View>
        ) : null}
      </Sheet>
      <OpenTableSheet
        table={openingTable}
        visible={!!openingTable}
        onClose={() => setOpening(null)}
        onOpened={(id, partyId) => {
          setOpening(null);
          router.push({ pathname: '/catalog', params: { table: id, party: partyId } });
        }}
      />
      <OpenCounterSheet
        visible={counterSheet}
        onClose={() => setCounterSheet(false)}
        onOpened={(id, partyId) => {
          setCounterSheet(false);
          if (expanded) select(id);
          router.push({ pathname: '/catalog', params: { table: id, party: partyId } });
        }}
      />
    </Shell>
  );
}

export { TableScreen } from './table-detail';

const styles = StyleSheet.create({
  // Rows of 44 pt: the small controls inside reach their touch height without overlapping.
  tools: { minHeight: toolRow, justifyContent: 'center' },
  controls: { minHeight: toolRow, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xs, rowGap: 14 },
  side: { gap: space.sm },
});
