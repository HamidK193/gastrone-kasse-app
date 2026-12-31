import React from 'react';
import { router } from 'expo-router';
import { placeName, Session } from './model';
import { Button, EmptyState } from './design/index';
import { Shell } from './ui';

export const partyTableRoute = (tableId: number, partyId?: string) => ({
  pathname: '/table/[id]' as const,
  params: { id: tableId, ...(partyId ? { party: partyId } : {}) },
});

// Party IDs travel with every service link. A stale link never picks another party.
export function partyContext(session: Session, tableParam: string, partyParam?: string) {
  const table = session.tables.find(t => t.id === Number(tableParam));
  const party = partyParam ? table?.parties.find(p => p.id === partyParam) : undefined;
  const currentTable = partyParam ? session.tables.find(t => t.parties.some(p => p.id === partyParam)) : undefined;
  return { table, party, currentTable };
}

export function PartyUnavailable({
  session,
  tableParam,
  partyParam,
}: {
  session: Session;
  tableParam: string;
  partyParam?: string;
}) {
  const { table, currentTable } = partyContext(session, tableParam, partyParam);
  const moved = currentTable && currentTable.id !== Number(tableParam);
  const back = table ? partyTableRoute(table.id) : '/tables';
  return (
    <Shell
      title={moved ? 'Partei wurde umgesetzt' : 'Bitte Partei wählen'}
      back={back}
      navigation={false}
      footer={
        moved ? (
          <Button
            title={`Partei an ${placeName(currentTable)} öffnen`}
            onPress={() => router.replace(partyTableRoute(currentTable.id, partyParam))}
          />
        ) : undefined
      }
    >
      <EmptyState
        icon={moved ? 'swap' : 'users'}
        title={
          moved
            ? `Diese Partei sitzt jetzt an ${placeName(currentTable)}.`
            : 'Diese Auswahl ist nicht mehr gültig.'
        }
        message={
          moved
            ? 'Prüfe dort die Bestellung, bevor du weitermachst.'
            : 'Wähle Tisch und Partei neu. Es wurde nichts gebucht.'
        }
        action={{
          label: table ? `Zu ${placeName(table)}` : 'Zur Tischübersicht',
          onPress: () => router.replace(back),
        }}
      />
    </Shell>
  );
}
