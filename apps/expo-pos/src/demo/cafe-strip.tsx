import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Board, SharedTable, Ticket } from '../../../../packages/shift/live';
import { partyLabel, tableParties } from '../../../../packages/shift/parties';
import { Button, Icon, PressableScale, Txt, color, radius, space } from './design/index';
import { toolRow } from './cafe-density';
import { waitingTables } from './cafe-wait';
import { waitText } from './wait-text';
import { placeName } from './place';
import type { ShiftView } from './shared-frame';
import { readyTickets, stationName } from './shared-order';

/**
 * Eine Zeile zum waagerechten Wischen: zuerst servierbereite Bons mit „Serviert“, danach Tische,
 * die zehn Minuten oder länger warten. `idle` hält die Zeile auch leer frei, damit Tische darunter
 * nicht unter dem Finger verrutschen.
 */
export function ActivityStrip({ board, view, open, serve = false, idle }: {
  board: Board; view: ShiftView; open: (table: SharedTable) => void; serve?: boolean; idle?: string;
}) {
  const ready = serve ? readyTickets(board.tables) : [];
  const waiting = waitingTables(board, view.state.lastSync);
  if (!ready.length && !waiting.length) {
    return idle ? <View style={styles.idle}><Txt variant="caption" tone="secondary">{idle}</Txt></View> : null;
  }
  const disabled = view.state.status !== 'online' || !!view.cafe?.checkout?.blocked;
  const readyChip = ({ table, ticket }: { table: SharedTable; ticket: Ticket }) => {
    const group = board.tableParties && tableParties(table).length > 1
      ? partyLabel(table, ticket.partyId ?? table.visitId!) : '';
    const title = placeName(table);
    const service = [stationName[ticket.station], group].filter(Boolean).join(' · ');
    return (
      <View key={ticket.id} style={[styles.chip, styles.ready]} testID="cafe-ready-ticket">
        <Txt variant="caption" weight="semibold" color={color.positiveText}>{`${title} · ${service}`}</Txt>
        <Button title="Serviert" accessibilityLabel={`Serviert · ${title} · ${service}`}
          size="xs" variant="secondary" disabled={disabled}
          onPress={() => { if (!disabled) void view.client.send(table, { kind: 'serve', ticketId: ticket.id }); }} />
      </View>
    );
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.scroller}
      contentContainerStyle={styles.strip}>
      {ready.length ? (
        <View style={styles.group} testID="cafe-ready-orders">
          <Txt variant="caption" weight="bold" color={color.positiveText} accessibilityRole="header"
            accessibilityLabel={`${ready.length} servierbereit`} tabular>{ready.length} bereit</Txt>
          {ready.map(readyChip)}
        </View>
      ) : null}
      {waiting.length ? (
        <View style={styles.group} testID="cafe-waiting-tables">
          <Txt variant="caption" weight="bold" color={color.attentionText} accessibilityRole="header"
            accessibilityLabel={waiting.length === 1 ? '1 Tisch wartet' : `${waiting.length} Tische warten`} tabular>
            {waiting.length} {waiting.length === 1 ? 'wartet' : 'warten'}
          </Txt>
          {waiting.map(({ table, minutes }) => (
            <PressableScale key={table.id} accessibilityRole="button" accessibilityLabel={`${placeName(table)} wartet seit ${minutes} Min.`}
              hitSlop={{ top: 4, bottom: 4 }} style={({ pressed }) => [styles.chip, styles.waiting, pressed && styles.pressed]}
              onPress={() => open(table)}>
              <Icon name="clock" size={14} color={color.attentionText} strokeWidth={2.25} />
              <Txt variant="caption" weight="semibold" color={color.attentionText} tabular>{`${placeName(table)} · ${waitText(minutes)}`}</Txt>
            </PressableScale>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  idle: { minHeight: toolRow, justifyContent: 'center' },
  scroller: { flexGrow: 0, minHeight: toolRow },
  strip: { alignItems: 'center', gap: space.sm, minHeight: toolRow, paddingHorizontal: 1 },
  group: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: toolRow },
  chip: { minHeight: 36, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.sm + 2, borderCurve: 'continuous' },
  ready: { paddingLeft: 10, paddingRight: 3, backgroundColor: color.positiveSoft },
  waiting: { paddingHorizontal: 10, gap: 5, backgroundColor: color.attentionSoft },
  pressed: { backgroundColor: color.surfacePressed },
});
