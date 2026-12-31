import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Line } from '../../../../packages/shift/live';
import { lineKey, type OrderItem } from '../../../../packages/shift/order-options';
import { productGrid, type SizeLevel } from './cafe-density';
import { CafeGrid, look, QuantityBadge } from './cafe-layout';
import { asksFirst, configurable, quickLine } from './cafe-options';
import { PhotoField, photoOf } from './cafe-photo';
import { Icon, Tile, Txt, color, formatCents, haptic, radius, space, useLayoutMetrics } from './design/index';
import { maxQuantity } from './shared-order';

export interface ProductProps {
  items: OrderItem[];
  /** Größen und Extras lassen sich wählen. */
  options: boolean;
  lines: Line[];
  add: (item: OrderItem) => void;
  /** Öffnet die Auswahl mit langem Druck, auch wenn ein Tipp den Artikel sofort hinzufügt. */
  choose?: (item: OrderItem) => void;
  disabled: boolean;
  /** Höchste Menge einer Zeile. */
  limit?: number;
  /** Wo die Menge am Feld zählt, für die Sprachausgabe. */
  place?: string;
  /** Gewählte Größe, sonst der Standard. */
  level?: SizeLevel;
  /** Mit Fotos, soweit ein Artikel eins hat. */
  photos?: boolean;
}

/** Inhalt eines Ordners oder Treffer der Suche. */
export function CatalogTiles({ items, searching, ...props }: ProductProps & { searching: boolean }) {
  return (
    <View style={styles.stack}>
      {searching ? <Txt variant="caption" tone="secondary" tabular>{items.length} Treffer</Txt> : null}
      <ProductGrid items={items} {...props} />
    </View>
  );
}

export function ProductGrid({ items, lines, add, choose, options, disabled, limit = maxQuantity, place = 'im Entwurf', level, photos }: ProductProps) {
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const { size, columns, name: nameFont, maxScale, photo } = productGrid({ width, fontScale, level, photos, names: items.map(item => item.name) });
  return (
    <CafeGrid columns={columns} gap={size.gap}>
      {items.map(item => {
        const count = lines.reduce((n, line) => item.products.some(p => p.id === line.productId) ? n + line.quantity : n, 0);
        const asks = options && asksFirst(item);
        const key = lineKey(options ? quickLine(item.products[0]) : { productId: item.id });
        const full = !asks && (lines.find(line => lineKey(line) === key)?.quantity ?? 0) >= limit;
        const open = choose && options && configurable(item) ? () => { haptic.select(); choose(item); } : undefined;
        const price = (item.products.length > 1 ? 'ab ' : '') + formatCents(Math.min(...item.products.map(p => p.cents)));
        const content = (
          <>
            <Txt variant="caption" weight="semibold" numberOfLines={3} maxFontSizeMultiplier={maxScale} style={nameFont(item.name)}>{item.name}</Txt>
            <View style={styles.price}>
              <Txt variant="caption" tone="secondary" tabular style={size.fact}>{price}</Txt>
              {count ? <QuantityBadge quantity={count} font={size.fact} />
                : asks ? <Icon name="chevron-right" size={size.fact.fontSize + 1} color={color.inkTertiary} /> : null}
            </View>
          </>
        );
        return (
          <Tile
            key={item.id}
            style={[styles.product, photo ? { paddingHorizontal: 0, paddingVertical: photo.edge } : { paddingHorizontal: size.padding }, count ? look.picked : null]}
            haptic="select"
            cornerRadius={radius.md}
            minHeight={size.height}
            onPress={() => add(item)}
            onLongPress={open}
            longPressLabel="Auswahl öffnen"
            accessibilityLabel={`${item.name}, ${price}, ${count} ${place}${asks ? ', Auswahl öffnen' : ''}`}
            disabled={disabled || full}
            selected={count > 0}
          >
            {photo ? <PhotoField photo={photoOf(item)} size={photo} inset={size.padding} testID="product-photo">{content}</PhotoField> : content}
          </Tile>
        );
      })}
    </CafeGrid>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xs },
  product: { flexGrow: 1, justifyContent: 'space-between', paddingVertical: 6, gap: 2 },
  price: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.xs },
});
