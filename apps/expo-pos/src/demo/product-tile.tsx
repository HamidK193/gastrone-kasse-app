// Product tile for the ordering grid. A tint and counter show items in the current draft. Without a photo
// the tile is text only. With a photo (set in the administration) the photo bleeds into the top of
// the tile and the name keeps its tinted band below, so text never sits on the picture. In the one
// column layout the photo is a full-height panel at the leading edge. Tap = add or open the required
// choice, long press = options. A sold-out article recedes (no tint, "Ausverkauft" instead of the
// price) and cannot be added; who may undo it taps it to open the availability sheet.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Amount,
  color,
  CountBadge,
  haptic,
  IconButton,
  radius,
  space,
  StatusBadge,
  Tile,
  Txt,
} from './design/index';
import { ArticlePhoto } from './article-photo';
import { pilot, type Product } from './model';
import { hasOptionalExtras, opensProductOptions, spokenCents } from './order-units';

export interface ProductTileProps {
  product: Product;
  /** Units of this product in the current, unsent order. */
  count: number;
  /** Category line, only while "Alle" is selected. */
  showCategory: boolean;
  /** One column on narrow phones. The photo sits to the left of the text. */
  row?: boolean;
  /** Tap: add one unit, or open the options when a choice is required. */
  onPress: (product: Product) => void;
  /** Long press and the options affordance. */
  onOptions: (product: Product) => void;
  /** Local photo of the article (RAM-only photo store); omitted = text tile. */
  photoUri?: string;
  /** Sold out for today: the tile cannot add anything. */
  soldOut?: boolean;
  /** Only for people who may undo "Ausverkauft": tapping the sold-out tile opens that choice. */
  onSoldOutPress?: (product: Product) => void;
}

/** Tile padding `md` (14 pt): the photo cancels it to reach the tile edge. */
const TILE_PADDING = space.md - 2;

export function ProductTile({
  product,
  count,
  showCategory,
  row = false,
  onPress,
  onOptions,
  photoUri,
  soldOut = false,
  onSoldOutPress,
}: ProductTileProps) {
  const choice = opensProductOptions(product);
  const extras = hasOptionalExtras(product) && !soldOut;
  const inDraft = count > 0 && !soldOut;
  const openOptions = () => {
    haptic.select();
    onOptions(product);
  };
  // A single long word ("Zitronenkuchen") must not break mid-word in a two-column grid.
  const longWord = !row && product.name.split(/[\s-]+/).some(word => word.length >= 12);
  const label = [
    product.name,
    pilot ? product.detail : null,
    soldOut ? 'ausverkauft' : spokenCents(product.cents),
    count > 0 ? `${count} neu` : null,
    showCategory ? product.group : null,
  ]
    .filter(Boolean)
    .join(', ');

  const name = (
    <Txt
      variant={longWord ? 'callout' : 'headline'}
      weight="semibold"
      color={soldOut ? color.inkSecondary : color.ink}
      numberOfLines={pilot ? 3 : 2}
      style={styles.name}
    >
      {product.name}
    </Txt>
  );
  const detail = pilot && product.detail ? (
    <Txt variant="caption" tone="secondary">{product.detail}</Txt>
  ) : null;
  const category = showCategory ? (
    <Txt variant="caption" tone="secondary" numberOfLines={1}>
      {product.group}
    </Txt>
  ) : null;
  const price = soldOut
    ? <StatusBadge label="Ausverkauft" tone="critical" icon="x-circle" size="sm" />
    : <Amount cents={product.cents} variant="callout" tone={inDraft ? 'accent' : 'secondary'} />;
  const summary = (
    <>
      {name}
      {detail}
      {category}
      <View style={[styles.bottom, extras ? styles.bottomWithOptions : null]}>
        {price}
        {inDraft ? (
          <View pointerEvents="none" style={styles.count}>
            <CountBadge value={count} />
          </View>
        ) : null}
      </View>
    </>
  );
  const press = soldOut ? (onSoldOutPress ? () => onSoldOutPress(product) : undefined) : () => onPress(product);
  const hint = soldOut
    ? onSoldOutPress ? 'Öffnet die Verfügbarkeit.' : undefined
    : choice ? 'Öffnet die Auswahl.' : 'Fügt eine Portion hinzu.';

  return (
    <View style={styles.wrap}>
      <Tile
        tint={inDraft ? 'accent' : undefined}
        selected={inDraft}
        muted={soldOut}
        disabled={soldOut ? !onSoldOutPress : false}
        minHeight={row ? 64 : 104}
        onPress={press}
        onLongPress={soldOut ? press : openOptions}
        haptic={choice || soldOut ? 'none' : 'select'}
        accessibilityLabel={label}
        accessibilityHint={hint}
        style={[styles.tile, row ? styles.tileRow : null]}
      >
        {({ pressed }) => (
          <>
            {photoUri ? (
              <ArticlePhoto uri={photoUri} style={[row ? styles.photoRow : styles.photo, pressed ? styles.photoPressed : null]} />
            ) : null}
            {row ? <View style={styles.rowText}>{summary}</View> : summary}
          </>
        )}
      </Tile>
      {extras ? (
        <IconButton
          icon="sliders"
          size="sm"
          accessibilityLabel={`Optionen für ${product.name}`}
          iconColor={color.accent}
          onPress={openOptions}
          style={styles.options}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  tile: { flex: 1, gap: 2 },
  tileRow: { flexDirection: 'row', gap: space.sm },
  name: { minWidth: 0 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  count: { marginLeft: 'auto' },
  bottom: {
    marginTop: 'auto', paddingTop: space.xs, minHeight: 32,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xxs,
  },
  bottomWithOptions: { paddingRight: 36 },
  options: { position: 'absolute', right: space.xxs, bottom: space.xxs },
  // Photo on top: edge to edge, concentric with the tile's top corners, 16:9 of the 4:3 crop.
  photo: {
    marginTop: -TILE_PADDING,
    marginHorizontal: -TILE_PADDING,
    marginBottom: space.xs,
    aspectRatio: 16 / 9,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  // One column: a full-height panel at the leading edge.
  photoRow: {
    alignSelf: 'stretch',
    width: 76,
    marginVertical: -TILE_PADDING,
    marginLeft: -TILE_PADDING,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
  },
  // The photo dims a touch with the fill, so it sinks together with the tile.
  photoPressed: { opacity: 0.86 },
});
