import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Board, Line, Station } from '../../../../packages/shift/live';
import type { OrderItem } from '../../../../packages/shift/order-options';
import { byName } from '../../../../packages/shift/sort';
import type { pilot } from './pilot';
import { folderGrid, folderTile, stripOffset, toolRow, type SizeLevel } from './cafe-density';
import { CafeGrid, look, QuantityBadge } from './cafe-layout';
import { PhotoField, photoOf } from './cafe-photo';
import { Button, Chip, Field, Segmented, Tile, Txt, radius, space, useLayoutMetrics, useMotion } from './design/index';
import { productFor } from './cafe-scan';
import { matchesSearch } from './shared-order';

export type CatalogFilter = { station: Station; group: string; query: string };
export const initialFilter: CatalogFilter = { station: 'bar', group: '', query: '' };

const stations = ['bar', 'kueche'] as const;
/** Artikel ohne bekannte Warengruppe. Kennungen im Sortiment bestehen aus Buchstaben, Ziffern und Bindestrich. */
const others = { id: '*', name: 'Weitere' };
/** `count` zählt Kacheln, also Größenpaare einmal, `quantity` die Stückzahl im Entwurf. `photo`: das erste Foto darin. */
export type Folder = { id: string; name: string; station: Station; count: number; quantity: number; photo?: string };

/**
 * Ordner des Bereichs und die sichtbaren Artikel: Treffer der Suche oder der Inhalt des offenen Ordners, beides alphabetisch.
 * Gibt es insgesamt höchstens `limit` Ordner, stehen beide Bereiche zusammen, erst Getränke, dann Essen.
 * `codes`: Die Suche findet auch einen ganzen Barcode.
 */
export function filterCatalog(board: Board, profile: typeof pilot, items: OrderItem[], filter: CatalogFilter, lines: Line[], limit = 0, codes = false) {
  const groups = [...board.catalogGroups ?? profile?.groups ?? []].sort(byName);
  const sorted = [...items].sort(byName);
  const names = new Map(groups.map(group => [group.id, group.name]));
  const fallback = new Map(profile?.items.map(p => [p.id, p.groupId]));
  // Beide Größen eines Paars liegen immer in derselben Warengruppe.
  const groupOf = ({ products: [product] }: OrderItem) => {
    const id = product.groupId ?? fallback.get(product.id) ?? '';
    return names.has(id) ? id : others.id;
  };
  const inside = (station: Station, group?: string) =>
    sorted.filter(item => item.products[0].station === station && (group === undefined || groupOf(item) === group));
  const foldersOf = (station: Station) => (groups.length ? [...groups, others] : []).flatMap(({ id, name }): Folder[] => {
    const content = inside(station, id);
    if (!content.length) return [];
    const products = new Set(content.flatMap(item => item.products.map(p => p.id)));
    return [{ id, name, station, count: content.length, photo: content.map(photoOf).find(Boolean),
      quantity: lines.reduce((sum, line) => products.has(line.productId) ? sum + line.quantity : sum, 0) }];
  });
  const all = limit ? stations.flatMap(foldersOf) : [];
  const together = all.length > 0 && all.length <= limit;
  const folders = together ? all : foldersOf(filter.station);
  const selected = folders.some(folder => folder.id === filter.group && folder.station === filter.station) ? filter.group : '';
  const searching = filter.query.trim().length > 0;
  const coded = codes && searching ? productFor(board.products, filter.query) : undefined;
  const visible = searching
    ? sorted.filter(item => item.products.some(p => p === coded || matchesSearch(`${p.name} ${names.get(groupOf(item)) ?? ''}`, filter.query)))
    : selected ? inside(filter.station, selected) : folders.length ? [] : inside(filter.station);
  return { folders, together, selected, searching, visible, overview: !searching && !selected && folders.length > 0 };
}
export type Catalog = ReturnType<typeof filterCatalog>;

/** Weg durch Bereich, Ordner und Suche, am Tisch und im Direktverkauf derselbe. `limit` und `codes`: siehe `filterCatalog`. */
export function useCatalogPath(limit?: number, codes?: boolean) {
  const [filter, change] = useState(initialFilter);
  const swapped = useRef(0);
  /** Kurz nach dem Tausch von Ordnern und Artikeln zählt kein Tipp, sonst träfe ein Doppeltipp das Feld, das an derselben Stelle erscheint. */
  const settled = () => Date.now() - swapped.current >= folderTile.settle;
  const open = (group: string, station = filter.station) => {
    if (!settled()) return;
    if (!group !== !filter.group) swapped.current = Date.now();
    change({ station, group, query: '' });
  };
  /** Dasselbe von außen, etwa nach dem Senden: Die Leiste unten verschwindet, an ihrer Stelle liegen wieder Felder. */
  const hold = () => { swapped.current = Date.now(); };
  const showFolders = () => change({ ...initialFilter, station: filter.station });
  return {
    filter, change, settled, hold, open, showFolders,
    look(board: Board, profile: typeof pilot, items: OrderItem[], lines: Line[]) {
      const catalog = filterCatalog(board, profile, items, filter, lines, limit, codes);
      // Ist der offene Ordner leer geworden, bleibt die Übersicht stehen, auch wenn später wieder etwas darin liegt.
      if (filter.group && !catalog.selected) change({ ...filter, group: '' });
      return catalog;
    },
    /** Eine Ebene hoch: Suche leeren, dann aus dem Ordner zur Übersicht, erst von dort mit `leave` hinaus. */
    up: (catalog: Catalog, leave?: () => void) =>
      catalog.searching ? () => change({ ...filter, query: '' }) : catalog.selected ? showFolders : leave,
  };
}

type Open = (group: string, station?: Station) => void;
type Sections = Record<Station, string>;
type Props = {
  catalog: Catalog; filter: CatalogFilter; change: (filter: CatalogFilter) => void; open: Open;
  /** Namen der beiden Bereiche. */
  sections?: Sections;
  /** Enter in der Suche. */
  submit?: (query: string) => void;
};
const stationSections = { bar: 'Getränke / Bar', kueche: 'Essen / Küche' };

export function CatalogTools({ catalog, filter, change, open, sections = stationSections, submit }: Props) {
  return (
    <View>
      <View style={styles.row}>
        {catalog.together ? null : (
          <View style={styles.stations}>
            <Segmented options={stations.map(value => ({ value, label: sections[value] }))} size="sm"
              value={filter.station} accessibilityLabel="Sortiment" onChange={station => change({ ...initialFilter, station })} />
          </View>
        )}
        <Field label="Artikel oder Warengruppe suchen" placeholder="Suchen" value={filter.query} variant="search" size="sm" autoCorrect={false}
          submitBehavior={submit ? 'submit' : undefined} onSubmitEditing={submit ? event => submit(event.nativeEvent.text) : undefined}
          style={styles.search} onChangeText={query => change({ ...filter, query })} />
      </View>
      {catalog.selected && !catalog.searching ? (
        <FolderStrip folders={catalog.folders} selected={folderKey(filter.station, catalog.selected)} sections={sections} open={open} />
      ) : null}
    </View>
  );
}

/** Eine Warengruppe mit Getränken und Essen hat in jedem Bereich einen Ordner. */
const folderKey = (station: Station, id: string) => `${station}:${id}`;

/** Im offenen Ordner: links fest der Weg zur Übersicht, daneben die Ordner der Übersicht zum Wischen. */
function FolderStrip({ folders, selected, sections, open }: { folders: Folder[]; selected: string; sections: Sections; open: Open }) {
  const { reduced } = useMotion();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const view = useRef({ offset: 0, width: 0 });
  const chips = useRef(new Map<string, { x: number; width: number }>());
  const reveal = useCallback((animated: boolean) => {
    const chip = chips.current.get(selected);
    if (!chip || !view.current.width) return;
    const x = stripOffset(chip, view.current);
    if (x !== view.current.offset) scroll.current?.scrollTo({ x, animated });
  }, [selected]);
  useEffect(() => reveal(!reduced), [reveal, reduced]);
  return (
    <View style={styles.strip}>
      <Button title="Ordner" icon="chevron-left" size="xs" variant="secondary" testID="cafe-folder-back" accessibilityLabel="Alle Ordner"
        onPress={() => open('')} />
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={look.flex}
        contentContainerStyle={styles.chips} scrollEventThrottle={32} onScroll={event => { view.current.offset = event.nativeEvent.contentOffset.x; }}
        onLayout={event => { view.current.width = event.nativeEvent.layout.width; reveal(false); }}>
        {folders.map(({ id, name, station }) => {
          const key = folderKey(station, id);
          const twice = folders.some(other => other.name === name && other.station !== station);
          return (
            <View key={key} onLayout={event => {
              chips.current.set(key, event.nativeEvent.layout);
              if (key === selected) reveal(false);
            }}>
              <Chip label={twice ? `${name} (${sections[station]})` : name} size="sm" selected={key === selected} onPress={() => open(id, station)} />
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

type FoldersProps = {
  folders: Folder[]; open: Open; place?: string;
  /** Überschriften, wenn Getränke und Essen in einer Übersicht stehen. */
  sections?: Sections;
  /** Gewählte Größe, sonst der Standard. */
  level?: SizeLevel;
  /** Mit Fotos, soweit ein Ordner eins hat. */
  photos?: boolean;
};

/** Übersicht: je Warengruppe ein Feld mit Name und Zahl der Artikel, ohne Preis und ohne Plus. */
export function Folders({ folders, open, place = 'im Entwurf', sections, level, photos }: FoldersProps) {
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const { size, columns, name: nameFont, maxScale, photo: frame } = folderGrid({ width, fontScale, level, photos, names: folders.map(folder => folder.name) });
  const grid = (shown: Folder[]) => (
    <CafeGrid columns={columns} gap={size.gap}>
      {shown.map(({ id, name, station, count, quantity, photo }) => {
        const content = (
          <>
            <Txt variant="headline" weight="semibold" maxFontSizeMultiplier={maxScale} style={nameFont}>{name}</Txt>
            <View style={styles.facts}>
              <Txt variant="caption" tone="secondary" tabular style={size.fact}>{count} Artikel</Txt>
              {quantity ? <QuantityBadge quantity={quantity} font={size.fact} /> : null}
            </View>
          </>
        );
        return (
          <Tile key={folderKey(station, id)} testID="cafe-folder" haptic="select" cornerRadius={radius.md} minHeight={size.height}
            style={[styles.folder, { paddingHorizontal: frame ? 0 : size.padding }, quantity ? look.picked : null]}
            selected={quantity > 0} onPress={() => open(id, station)}
            accessibilityLabel={`${name}, ${count} Artikel${quantity ? `, ${quantity} ${place}` : ''}`}>
            {frame ? <PhotoField photo={photo} size={frame} inset={size.padding} testID="folder-photo">{content}</PhotoField> : content}
          </Tile>
        );
      })}
    </CafeGrid>
  );
  const parts = sections ? stations.map(station => ({ station, shown: folders.filter(folder => folder.station === station) })).filter(part => part.shown.length) : [];
  if (!sections || parts.length < 2) return grid(folders);
  return (
    <View style={styles.parts}>
      {parts.map(({ station, shown }) => (
        <View key={station} style={styles.part}>
          <Txt variant="caption" weight="semibold" tone="secondary" accessibilityRole="header">{sections[station]}</Txt>
          {grid(shown)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xs, minHeight: toolRow },
  stations: { flexGrow: 1, flexBasis: 246, minHeight: toolRow, justifyContent: 'center' },
  search: { flexGrow: 1, flexShrink: 1, flexBasis: 100, minWidth: 100 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: toolRow },
  chips: { alignItems: 'center', gap: 6, minHeight: toolRow, paddingHorizontal: 1 },
  folder: { flexGrow: 1, justifyContent: 'space-between', paddingVertical: space.xs, gap: 2 },
  parts: { gap: space.sm },
  part: { gap: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.xs },
});
