// Eine Zeile unter dem Kopf des offenen Tisches am Handy (AUSBAU-22-12, Abschnitt 16). Maße stehen in TISCHANSICHT.md.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, Ticket } from '../../../../packages/shift/live';
import { payKey, touchTarget } from './cafe-density';
import { look } from './cafe-layout';
import { rows } from './cafe-rows';
import { Icon, PressableScale, StatusBadge, Txt, color, elevation, formatCents, radius, space, useLayoutMetrics } from './design/index';
import { openFor } from './shared-order';

/** Vor der ersten Bestellung die Gästezahl, sonst der offene Betrag und die Zahl der bestellten Artikel. Antippen klappt die Bons auf. */
export function TableSummary({ guests, orders, board, paid = 0, hint, wraps = false, divides = false, expanded, toggle, end }: {
  guests: React.ReactNode; orders: Ticket[]; board: Board; expanded: boolean; toggle: () => void;
  /** Schon bezahlt aus Teilzahlungen. Steht dann anstelle der Zahl der Artikel. */
  paid?: number;
  /** Vor der ersten Bestellung können rechts zwei Knöpfe stehen. Was nicht mehr daneben passt, rutscht in eine zweite Zeile. */
  wraps?: boolean;
  /** Rechts steht „Getrennt zahlen“, allein oder mit „Kassieren“. Links zählt dann die wirkliche Textbreite, der Betrag wird nie gekürzt. */
  divides?: boolean;
  /** Warum „Kassieren“ gerade nicht geht. Steht anstelle der Zahl der Artikel, damit die Zeile nicht wächst. */
  hint?: string;
  /** Rechts in der Zeile: bekommt den Text links und stellt den Knopf daneben. */
  end: (body: React.ReactNode) => React.ReactNode;
}) {
  const { width, fontScale = 1 } = useLayoutMetrics();
  const lines = orders.flatMap(ticket => ticket.lines);
  const total = openFor(lines, board.products);
  const open = total === null ? 'Preis prüfen' : `${formatCents(total)} offen`;
  const pieces = paid ? `${formatCents(paid)} bezahlt` : `${lines.reduce((sum, line) => sum + line.quantity, 0)} Artikel`;
  const ready = orders.filter(ticket => ticket.status === 'ready').length;
  const fit = divides ? styles.first : wraps ? [styles.share, { flexBasis: guestsWidth * Math.max(1, fontScale) }] : styles.fill;
  const tight = divides && width / Math.max(1, fontScale) < payKey.tight;
  const body = orders.length ? (
    <PressableScale accessibilityRole="button" aria-expanded={expanded} accessibilityState={{ expanded }} onPress={toggle} style={[styles.body, fit]}
      accessibilityLabel={['Bestellte Artikel', open, hint ?? pieces, ready && `${ready === 1 ? '1 Bon' : `${ready} Bons`} servierbereit`].filter(Boolean).join(', ')}>
      <View style={divides ? styles.text : look.flex}>
        <Txt variant="callout" weight="semibold" tabular numberOfLines={1}>{open}</Txt>
        <Txt variant="caption" tone="secondary" tabular style={rows.micro}>{[hint ?? pieces, tight && ready && `${ready} bereit`].filter(Boolean).join(' · ')}</Txt>
      </View>
      {ready && !tight ? <StatusBadge size="sm" label={`${ready} bereit`} tone="positive" style={styles.badge} /> : null}
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={color.inkSecondary} />
    </PressableScale>
  ) : <View style={[styles.body, fit, styles.guests]}>{guests}</View>;
  return <View testID="table-summary" style={[styles.row, wraps || divides ? styles.wraps : null]}>{end(body)}</View>;
}

/** So viel Platz braucht die Gästezahl links mindestens, damit nichts abgeschnitten wird. */
const guestsWidth = 88;

const styles = StyleSheet.create({
  row: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', columnGap: space.xs, paddingRight: 4,
    borderRadius: radius.sm + 2, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.resting },
  wraps: { flexWrap: 'wrap' },
  fill: { flex: 1 },
  share: { flexGrow: 1, flexShrink: 1 },
  // Neben den Knöpfen geht aller freie Platz an den Betrag. Brechen sie um, füllen sie ihre Zeile selbst.
  first: { flexGrow: 999, flexShrink: 1, columnGap: space.xxs },
  text: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  body: { minWidth: 0, minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', columnGap: space.xs, paddingLeft: space.sm, paddingRight: space.xxs },
  guests: { paddingLeft: 2 },
  badge: { alignSelf: 'center' },
});
