// Table tile for the overview and the grid that keeps tiles of one row at equal height.
// Three short lines (table, status word, amount and time) plus the next action or the person in charge.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EnterItem, formatCents, radius, space, Tile } from './design/index';
import { guestCount, minutesText, spokenCents, TableBadge, taskCount } from './table-format';
import { serviceTile } from './cafe-density';
import { TableFace } from './table-face';
import { tableTint } from './table-tint';

export type TableTileData = {
  id: number;
  /** Counter orders: "Theke 3" or the guest's name, instead of the table number. */
  title?: string;
  label?: string;
  badge: TableBadge;
  free: boolean;
  area?: string;
  areaLabel?: string;
  seats?: number;
  receptionLocked?: boolean;
  work?: { label?: string; actionable?: boolean };
  guests: number;
  /** Minutes since the order (demo value from the session), 0 = none. */
  minutes: number;
  /** Sent and unsent, in cents. */
  openCents: number;
  responsible?: string;
  tasks: number;
};

function spoken(tile: TableTileData) {
  const name = tile.title ?? tile.label ?? `Tisch ${tile.id}`;
  const capacity = tile.seats === 1 ? '1 Platz' : tile.seats ? `${tile.seats} Plätze` : '';
  if (tile.free) return [name, tile.badge.label, tile.area, capacity].filter(Boolean).join(', ');
  return [
    name,
    tile.badge.label,
    tile.area,
    tile.work?.label,
    tile.guests ? guestCount(tile.guests) : '',
    tile.openCents ? `${spokenCents(tile.openCents)} offen` : '',
    tile.minutes ? `seit ${minutesText(tile.minutes)}` : '',
    tile.responsible ? `zuständig ${tile.responsible}` : '',
    tile.tasks ? `${taskCount(tile.tasks)} offen` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** One line on a tile; the accessibility label and the side list keep the full wording. */
const shortSteps: Record<string, string> = {
  'Bestellung aufnehmen': 'Bestellen',
  'Gästeabgang prüfen': 'Abgang prüfen',
  'Übernahme prüfen': 'Übernahme',
  'Zahlung ansehen': 'Zahlung',
  'Aufgabe offen': 'Aufgabe',
};

export function TableTile({
  tile,
  selected = false,
  onPress,
}: {
  tile: TableTileData;
  selected?: boolean;
  onPress: () => void;
}) {
  const tint = tableTint(tile.free, tile.badge.tone);
  const serves = tile.work?.label === 'Servieren';
  // The status word already says "Entwurf" or "Reinigen"; the fourth line only adds what is new.
  const step = tile.work?.label;
  const next = step && !serves && !step.toLowerCase().includes(tile.badge.label.toLowerCase()) ? shortSteps[step] ?? step : undefined;
  const others = tile.tasks - (serves || next ? 1 : 0);

  return (
    <Tile
      tint={tint}
      muted={tile.receptionLocked}
      selected={selected}
      cornerRadius={radius.sm + 2}
      minHeight={serviceTile.height}
      onPress={onPress}
      accessibilityLabel={spoken(tile)}
      accessibilityHint={tile.receptionLocked ? 'Freigabe durch den Empfang nötig' : tile.title ? 'Thekenbestellung anzeigen' : tile.free ? 'Tisch öffnen' : 'Tisch anzeigen'}
      style={styles.tile}
    >
      <TableFace
        wide
        name={tile.label ?? tile.title ?? `Tisch ${tile.id}`}
        status={serves ? 'Servieren' : tile.badge.label}
        tone={serves ? 'positive' : tint === 'accent' ? 'accent' : tile.badge.tone}
        tint={tint}
        guests={tile.free ? undefined : tile.guests}
        amount={tile.openCents ? formatCents(tile.openCents) : undefined}
        minutes={tile.minutes || undefined}
        detail={tile.free ? [tile.areaLabel ?? tile.area, tile.seats === 1 ? '1 Platz' : tile.seats ? `${tile.seats} Plätze` : ''].filter(Boolean).join(', ') : undefined}
        note={next ? { icon: tile.work?.actionable ? 'arrow-right' : 'bell', text: next, strong: tile.work?.actionable }
          : others > 0 ? { icon: 'bell', text: taskCount(others), strong: true }
            : tile.responsible ? { icon: 'user', text: tile.responsible } : undefined}
      />
    </Tile>
  );
}

/**
 * Grid cell that enters with a short stagger only if it was there on the screen's first render.
 * Cells added later (filter, new table) appear at once: the entrance plays once per screen entry.
 */
function GridCell({ index, animate, children }: { index: number; animate: boolean; children: React.ReactNode }) {
  const [enter] = useState(animate);
  if (!enter) return <View style={styles.cell}>{children}</View>;
  return (
    <EnterItem index={index} style={styles.cell}>
      {children}
    </EnterItem>
  );
}

/** Rows of `columns` tiles; tiles of one row share the tallest height, the last row keeps the width. */
export function TableGrid({ columns, gap = space.sm, children }: { columns: number; gap?: number; children: React.ReactNode[] }) {
  // Cells present on the first render enter with a stagger; once settled, new cells just appear.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 0);
    return () => clearTimeout(timer);
  }, []);
  const rows: React.ReactNode[][] = [];
  children.forEach((child, index) => {
    if (index % columns === 0) rows.push([]);
    rows[rows.length - 1].push(child);
  });
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={[styles.row, { gap }]}>
          {Array.from({ length: columns }, (_, c) => (
            <GridCell key={c} index={r * columns + c} animate={!settled}>
              {row[c] ?? null}
            </GridCell>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  cell: { flex: 1, minWidth: 0 },
  tile: { flex: 1, paddingVertical: 6, paddingHorizontal: space.xs },
});
