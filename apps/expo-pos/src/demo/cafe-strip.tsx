import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Board, SharedTable, Ticket } from '../../../../packages/shift/live';
import { partyLabel, tableParties } from '../../../../packages/shift/parties';
import { Button, Icon, PressableScale, Txt, color, radius, space } from './design/index';
import { toolRow } from './cafe-density';
import { chargeAt } from './cafe-checkout';
import { roomTables } from '../../../../packages/shift/takeaway';
import { readyTakeaways } from './cafe-takeaway';
import { usePickup } from './cafe-takeaway-view';
import { waitingTables } from './cafe-wait';
import { waitText } from './wait-text';
import { calledName, placeName } from './place';
import type { ShiftView } from './shared-frame';
import { readyTickets, stationName } from './shared-order';

/**
 * Eine Zeile zum waagerechten Wischen: zuerst servierbereite Bons mit „Serviert“, danach Tische,
 * die zehn Minuten oder länger warten. `idle` hält die Zeile auch leer frei, damit Tische darunter
 * nicht unter dem Finger verrutschen. Eine fertige Mitnahme steht einmal da, mit „Kassieren“ (`pay`) oder „Abgeholt“.
 */
export function ActivityStrip({ board, view, open, pay, serve = false, idle }: {
  board: Board; view: ShiftView; open: (table: SharedTable) => void; pay?: (table: SharedTable) => void; serve?: boolean; idle?: string;
}) {
  const ready = serve ? readyTickets(roomTables(board.tables)) : [];
  const orders = serve ? readyTakeaways(board) : [];
  const pickup = usePickup(view);
  const waiting = waitingTables(board, view.state.lastSync);
  const count = ready.length + orders.length;
  if (!count && !waiting.length) {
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
  const orderChip = ({ table, state }: typeof orders[number]) => (
    <View key={table.visitId} style={[styles.chip, styles.ready]} testID="takeaway-ready">
      <Icon name="bag" size={14} color={color.positiveText} strokeWidth={2.25} />
      <Txt variant="caption" weight="semibold" color={color.positiveText}>{calledName(table)}</Txt>
      {chargeAt(table, view.cafe?.checkout) ? <Txt variant="caption" color={color.positiveText} style={styles.running}>{state.label}</Txt>
        : state.paid ? <Button testID="takeaway-strip-pickup" title="Abgeholt" accessibilityLabel={`Abgeholt · ${calledName(table)}`} size="xs" variant="secondary" disabled={pickup.disabled} onPress={() => pickup.collect(table)} />
        : <Button testID="takeaway-strip-pay" title="Kassieren" accessibilityLabel={`Kassieren · ${calledName(table)}`} size="xs" variant="secondary" disabled={disabled} onPress={() => (pay ?? open)(table)} />}
    </View>
  );
  const waits = waiting.some(({ table }) => table.takeaway) ? ['Bestellung wartet', 'Bestellungen warten'] : ['Tisch wartet', 'Tische warten'];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.scroller}
      contentContainerStyle={styles.strip}>
      {count ? (
        <View style={styles.group} testID="cafe-ready-orders">
          <Txt variant="caption" weight="bold" color={color.positiveText} accessibilityRole="header"
            accessibilityLabel={orders.length ? `${count} bereit` : `${count} servierbereit`} tabular>{count} bereit</Txt>
          {ready.map(readyChip)}
          {orders.map(orderChip)}
        </View>
      ) : null}
      {waiting.length ? (
        <View style={styles.group} testID="cafe-waiting-tables">
          <Txt variant="caption" weight="bold" color={color.attentionText} accessibilityRole="header"
            accessibilityLabel={`${waiting.length} ${waits[Number(waiting.length > 1)]}`} tabular>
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
  running: { paddingRight: 7 },
  waiting: { paddingHorizontal: 10, gap: 5, backgroundColor: color.attentionSoft },
  pressed: { backgroundColor: color.surfacePressed },
});
