import React from 'react';
import { StyleSheet, View } from 'react-native';
import { color, Icon, PressableScale, radius, space, tintColors, Txt } from './design/index';
import type { Table } from './model';
import { pilot } from './pilot';
import { placeName } from './place';
import { tableBadge } from './table-format';
import { tableTint } from './table-tint';

type Props = { tables: Table[]; onSelect: (table: Table) => void; selectedId?: number };

/** The layout is a fixed map. Filters leave gaps, new tables stay reachable below the map. */
export function PilotFloorPlan({ tables, onSelect, selectedId }: Props) {
  function seat(table: Table) {
    const badge = tableBadge(table);
    const free = table.status === 'free';
    const name = placeName(table);
    const active = selectedId === table.id;
    const capacity = table.seats ? table.seats === 1 ? '1 Platz' : table.seats + ' Plätze' : '';
    const tint = tableTint(free, badge.tone);
    const hue = tint ? tintColors(tint) : undefined;
    const ink = active ? color.onAccent : hue?.text ?? color.ink;
    const fill = active ? color.brand : hue?.fill ?? color.surface;
    return (
      <PressableScale key={table.id} accessibilityRole="button" accessibilityState={{ selected: active }}
        accessibilityLabel={[name, badge.label, capacity].filter(Boolean).join(', ')}
        onPress={() => onSelect(table)}
        style={[styles.table, { backgroundColor: fill, borderColor: hue?.border ?? color.hairlineStrong },
          active ? styles.selected : null]}>
        <Txt variant="headline" color={ink} tabular numberOfLines={1}>
          {name.replace(/^(Tisch|Terrasse) /, '')}
        </Txt>
        <View style={styles.info}>
          <Icon size={15} color={ink} name={free ? 'users' : table.status === 'ready' ? 'bell' :
            badge.tone === 'attention' ? 'tasks' : table.status === 'ordered' ? 'send' : 'clock'} />
          <Txt variant="caption" color={ink} tabular>{free ? table.seats : table.guests}</Txt>
        </View>
      </PressableScale>
    );
  }
  return (
    <View style={styles.stack}>
      {(['Restaurant', 'Terrasse'] as const).map(area => {
        const visible = tables.filter(table => table.area === area);
        if (!visible.length) return null;
        const rows = pilot?.plans?.find(plan => plan.area === area)?.rows ?? [];
        const mapped = new Set(rows.flat());
        const others = visible.filter(t => !mapped.has(t.id));
        const free = visible.filter(t => t.status === 'free').length;
        return (
          <View key={area} style={styles.room}>
            <View style={styles.heading}>
              <Txt variant="headline">{area === 'Restaurant' ? 'Innen' : area}</Txt>
              <Txt variant="caption" tone="secondary">{free} von {visible.length} frei</Txt>
            </View>
            {visible.some(t => mapped.has(t.id)) && rows.map((row, i) => (
              <View key={i} style={styles.row}>
                {row.map((id, col) => {
                  const table = visible.find(t => t.id === id);
                  return <View style={styles.cell} key={col}>{table ? seat(table) : null}</View>;
                })}
              </View>
            ))}
            {others.length > 0 && (
              <>
                <Txt variant="caption" tone="secondary">Weitere Tische</Txt>
                <View style={styles.more}>{others.map(seat)}</View>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  selected: { boxShadow: `inset 0 0 0 2px ${color.highlight}` },
  stack: { gap: space.md },
  room: { backgroundColor: color.surfaceSunken, borderRadius: radius.md, padding: space.xs, gap: space.xxs },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  row: { flexDirection: 'row', gap: space.xxs },
  info: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  cell: { flex: 1, minWidth: 0 },
  more: { flexDirection: 'row', gap: space.xxs, flexWrap: 'wrap' },
  table: { minHeight: 58, minWidth: 44, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space.xxs, flexGrow: 1 },
});
