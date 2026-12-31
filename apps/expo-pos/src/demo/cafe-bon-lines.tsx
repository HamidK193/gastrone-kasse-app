// Positionen eines Bons am Tisch mit Foto. Ohne Fotos, auf Belegen und in Küche und Bar steht `TicketLines`.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, Ticket } from '../../../../packages/shift/live';
import { lineKey, lineName, lineOptions, linePrice } from '../../../../packages/shift/order-options';
import { bonLine, linePhoto, orderRow } from './cafe-density';
import { DraftPhoto } from './cafe-photo';
import { Txt, color, formatCents, space, useLayoutMetrics } from './design/index';
import { totalFor } from './shared-order';

const countWidth = 28;

/** `width`: Platz im Bon. Wird es eng, rückt erst die Auswahl und dann der Preis unter den Namen, statt dass etwas umbricht. */
export function BonLines({ board, ticket, width }: { board: Board; ticket: Pick<Ticket, 'lines'>; width: number }) {
  const { fontScale } = useLayoutMetrics();
  const total = board.orderOptions ? totalFor(ticket.lines, board.products) : null;
  return (
    <View>
      {ticket.lines.map(line => {
        const product = board.products.find(({ id }) => id === line.productId);
        const name = lineName(line, board.products), labels = lineOptions(line, board.products).join(' · ');
        const cents = board.orderOptions ? linePrice(line, board.products) : null;
        const amount = cents === null ? '' : formatCents(cents * line.quantity);
        const settled = !!line.paid && line.paid >= line.quantity;
        const { below, under } = bonLine({ name, labels, price: amount, fontScale, room: width - countWidth - linePhoto.bon.side - 2 * space.xs });
        const choice = labels ? <Txt variant="caption" weight="medium" color={settled ? color.inkSecondary : color.accentText} style={styles.text}>{labels}</Txt> : null;
        const price = amount ? <Txt variant="caption" tone="secondary" tabular style={styles.price}>{amount}</Txt> : null;
        return (
          <View key={lineKey(line)} testID="bon-line" style={styles.row}>
            <Txt variant="callout" weight="semibold" tabular color={settled ? color.inkSecondary : color.accentText} style={styles.count}>{line.quantity}×</Txt>
            <DraftPhoto place="bon" photo={product?.photo} station={product?.station} />
            <View style={styles.item}>
              <View style={styles.line}>
                <Txt variant="callout" weight="semibold" tone={settled ? 'secondary' : 'primary'} style={styles.text}>{name}</Txt>
                {below ? null : choice}
                {under ? null : price}
              </View>
              {below && (choice || under) ? <View style={styles.line}>{choice}{under ? price : null}</View> : null}
              {line.paid ? <Txt variant="caption" weight="medium" color={color.positiveText} tabular>{settled ? 'Bezahlt' : `${line.paid} bezahlt`}</Txt> : null}
            </View>
          </View>
        );
      })}
      {total !== null && ticket.lines.length > 1 ? (
        <Txt variant="caption" tone="secondary" align="right" tabular>Gesamt {formatCents(total)}</Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: orderRow.height, paddingVertical: 2 },
  count: { minWidth: countWidth },
  item: { flex: 1, minWidth: 0 },
  line: { flexDirection: 'row', alignItems: 'baseline', columnGap: space.xs },
  text: { flexShrink: 1 },
  price: { marginLeft: 'auto' },
});
