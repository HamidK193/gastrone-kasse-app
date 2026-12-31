// Route `/table/<id>`: guards for unknown tables and stale party links, then the table view.
// From 700 pt the tables overview shows the same view next to the grid, so wide windows move there.
import React from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useDemo } from './context';
import { partyTableRoute, PartyUnavailable } from './party-context';
import { useTablePanel } from './table-panel';
import { EmptyState } from './design/index';
import { Shell, useServiceLayout } from './ui';

export function TableScreen() {
  const { id, party } = useLocalSearchParams<{ id: string; party?: string }>();
  return <TableDetails key={id + ':' + (party ?? '')} id={id} partyParam={party} />;
}

function TableDetails({ id, partyParam }: { id: string; partyParam?: string }) {
  const { session } = useDemo();
  const { expanded } = useServiceLayout();
  const table = session!.tables.find(t => t.id === Number(id));
  if (!table) {
    return (
      <Shell title="Tisch nicht gefunden" back="/tables" navigation={false}>
        <EmptyState
          icon="tables"
          title="Diesen Tisch gibt es hier nicht."
          action={{ label: 'Zur Tischübersicht', onPress: () => router.replace('/tables') }}
        />
      </Shell>
    );
  }
  if (partyParam && !table.parties.some(p => p.id === partyParam)) {
    return <PartyUnavailable session={session!} tableParam={id} partyParam={partyParam} />;
  }
  if (expanded) {
    return (
      <Redirect
        href={{ pathname: '/tables', params: { table: table.id, ...(partyParam ? { party: partyParam } : {}) } }}
      />
    );
  }
  return <TableView tableId={table.id} partyParam={partyParam} />;
}

function TableView({ tableId, partyParam }: { tableId: number; partyParam?: string }) {
  const panel = useTablePanel({
    tableId,
    partyParam,
    onBack: () => router.replace('/tables'),
    onFreed: () => router.replace(partyTableRoute(tableId)),
    onCounterClosed: () => router.replace('/tables'),
  });
  if (!panel) return null;
  return (
    <Shell dense title={panel.title} hideTitle back="/tables" navigation={false} footer={panel.footer}>
      {panel.header}
      {panel.body}
    </Shell>
  );
}
