import React from 'react';
import { StyleSheet, View } from 'react-native';
import { placeName, type Table } from './model';
import { EmptyState, Field, ListGroup, ListRow, space, StatusBadge } from './design/index';
import { tableBadge } from './table-format';
import { hasPendingHandover, searchTables, submittedTable } from './table-search-model';

export function TableSearch({ tables, receptionOnly, query, onQuery, onSelect, onClose }: {
  tables: readonly Table[];
  receptionOnly: boolean;
  query: string;
  onQuery: (query: string) => void;
  onSelect: (table: Table) => void;
  onClose: () => void;
}) {
  const matches = searchTables(tables, query);
  return (
    <View style={styles.stack}>
      <Field
        label="Tischnummer, Bereich oder Bedienung"
        placeholder="Nummer, Bereich oder Name"
        variant="search"
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={70}
        value={query}
        onChangeText={onQuery}
        onKeyPress={event => { if (event.nativeEvent.key === 'Escape') onClose(); }}
        onSubmitEditing={() => {
          const table = submittedTable(matches, query, receptionOnly);
          if (table) onSelect(table);
        }}
      />
      {matches.length ? (
        <ListGroup>
          {matches.map(table => {
            const pending = hasPendingHandover(table, receptionOnly);
            const badge = pending ? { label: 'Ohne Übergabe', tone: 'neutral' as const } : tableBadge(table);
            const person = table.status !== 'free' ? table.responsible?.name : undefined;
            const subtitle = person ? `${table.area}\n${person}` : table.area;
            return (
              <ListRow key={table.id} title={placeName(table)} subtitle={subtitle}
                accessibilityLabel={[placeName(table), table.area, badge.label, person].filter(Boolean).join(', ')}
                trailing={<StatusBadge {...badge} size="sm" />}
                disabled={pending} onPress={() => { if (!pending) onSelect(table); }} />
            );
          })}
        </ListGroup>
      ) : <EmptyState icon="search" title="Kein Tisch gefunden." />}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.sm } });
