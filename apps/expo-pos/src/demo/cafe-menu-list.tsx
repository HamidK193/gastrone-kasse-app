import React from 'react';
import { FlatList, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import {
  Banner, Button, Chip, EmptyState, Field, IconButton, PressableScale, Shimmer, Txt,
  color, formatCents, pressScale, radius, space,
} from './design/index';
import { byName } from '../../../../packages/shift/sort';
import { menuRow, toolRow } from './cafe-density';
import { statusName, type MenuArticle, type MenuFilter } from './cafe-menu';
import type { MenuSnapshot } from './cafe-menu-client';
import { DraftPhoto } from './cafe-photo';
import type { MenuCommand } from './cafe-protocol';

const amount = (count: number) => count === 1 ? '1 Artikel' : count + ' Artikel';

type ToolProps = {
  snapshot: MenuSnapshot; articles: MenuArticle[]; shown: number; filter: MenuFilter; change: (filter: MenuFilter) => void;
  locked: boolean; add: () => void;
  /** Weg zu den Kategorien, sobald der Kassendienst ihn kennt. */
  groups?: () => void;
};
/** Suche, Auswahl und Anzahl. Es gilt immer genau eine Auswahl: alle, ein Zustand oder eine Warengruppe. */
export function MenuTools({ snapshot, articles, shown, filter, change, locked, add, groups }: ToolProps) {
  const { menu } = snapshot;
  const { query, status, group } = filter;
  const states = (['paused', 'unpriced'] as const)
    .map(value => ({ value, count: articles.filter(article => article.status === value).length }))
    .filter(({ value, count }) => count > 0 || status === value);
  const chips = menu ? (
    <>
      <Chip label="Alle" size="sm" selected={!status && !group} onPress={() => change({ query })} />
      {states.map(({ value, count }) => (
        <Chip key={value} label={statusName[value]} count={count} size="sm" selected={status === value} onPress={() => change({ query, status: value })} />
      ))}
      {[...menu.profile.groups].sort(byName).map(({ id, name }) => (
        <Chip key={id} label={name} size="sm" selected={group === id} onPress={() => change({ query, group: id })} />
      ))}
    </>
  ) : null;
  return (
    <View>
      <View style={styles.tools}>
        <Field label="Artikel suchen" placeholder="Suchen" variant="search" size="sm" autoCorrect={false} value={query} style={styles.search}
          onChangeText={text => change({ ...filter, query: text })} />
        <Button title="Neuer Artikel" icon="plus" size="xs" disabled={!menu || locked} onPress={add} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.strip}
        contentContainerStyle={styles.chips}>{chips}</ScrollView>
      {menu ? (
        <View style={styles.counts}>
          <Txt variant="caption" tone="secondary" tabular accessibilityLiveRegion="polite" style={styles.count}>
            {shown === articles.length ? amount(shown) : `${shown} von ${amount(articles.length)}`}
          </Txt>
          {groups ? <Button title="Kategorien verwalten" size="xs" variant="quiet" disabled={locked} onPress={groups} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export const spoken = ({ article, reason }: MenuCommand) => `„${article.name}“ (${reason})`;
/** Gesendete Änderung ohne Antwort. Steht in der Liste und in der Maske, bis sie geklärt ist. */
export function Unconfirmed({ what, saving, online, retry }: { what: string; saving: boolean; online: boolean; retry: () => void }) {
  return (
    <Banner tone="attention" title={saving ? 'Bestätigung wird abgewartet …' : 'Noch nicht bestätigt'}
      action={saving || !online ? undefined : { label: 'Erneut senden', onPress: retry }}>
      {`${what} ist vielleicht schon gespeichert. ${
        online ? 'Sende die Änderung noch einmal, sie zählt nur einmal.' : 'Sobald die Verbindung steht, kannst du sie erneut senden.'}`}
    </Banner>
  );
}

type RowProps = {
  article: MenuArticle; photo?: string; recipe: boolean; table: boolean; first: boolean; last: boolean; selected: boolean; disabled: boolean; blocked: boolean;
  open: () => void; toggle: () => void;
};
function ArticleRow({ article, photo, recipe, table, first, last, selected, disabled, blocked, open, toggle }: RowProps) {
  const { name, groupName, station, status, cents } = article;
  const price = status === 'unpriced' ? '' : formatCents(cents);
  const offered = status === 'offered';
  return (
    <View testID="menu-article" style={[styles.row, first && styles.first, last ? styles.last : styles.line, selected && styles.selected]}>
      <PressableScale accessibilityLabel={[name, groupName, price, statusName[status], recipe && 'mit Rezeptur'].filter(Boolean).join(', ')} accessibilityHint="Öffnet den Artikel"
        accessibilityState={{ selected, disabled }} disabled={disabled} scaleTo={pressScale.tile} style={styles.open} onPress={open}>
        <DraftPhoto photo={photo} station={station} place="menu" />
        <View style={table ? styles.cells : styles.lines}>
          <Txt variant="callout" weight="semibold" tone={offered ? 'primary' : 'secondary'} style={[styles.name, table && styles.nameCell]}>{name}</Txt>
          <Txt variant="caption" tone="secondary" style={[styles.group, table && styles.groupCell]}>{recipe ? `${groupName} · Rezeptur` : groupName}</Txt>
        </View>
        <View testID="menu-price" style={styles.end}>
          {price ? <Txt variant="callout" tone={offered ? 'primary' : 'secondary'} tabular align="right" style={styles.name}>{price}</Txt> : null}
          {offered ? null : (
            <Txt variant="caption" weight="semibold" color={status === 'paused' ? color.inkSecondary : color.attentionText} align="right" style={styles.group}>
              {statusName[status]}
            </Txt>
          )}
        </View>
      </PressableScale>
      {status === 'unpriced' ? (
        <IconButton icon="pencil" size="sm" iconColor={color.inkSecondary} accessibilityLabel={`Preis für ${name} eintragen`} disabled={disabled} onPress={open} />
      ) : (
        <IconButton icon={offered ? 'pause' : 'play'} size="sm" iconColor={offered ? color.inkSecondary : color.accent} disabled={disabled || blocked}
          accessibilityLabel={offered ? `${name} pausieren` : `${name} wieder anbieten`} onPress={toggle} />
      )}
    </View>
  );
}

type ListProps = {
  snapshot: MenuSnapshot; articles: MenuArticle[];
  /** Fotos aus der Kasse und Artikel mit Rezeptur, je Kennung des Artikels. */
  photos: ReadonlyMap<string, string | undefined>; recipes: ReadonlySet<string>;
  filter: MenuFilter; inset: ViewStyle; table: boolean; online: boolean;
  open: (article: MenuArticle) => void; toggle: (article: MenuArticle) => void;
  retry: () => void; reload: () => void; dismiss: () => void; showAll: () => void;
};
export function ArticleList({ snapshot, articles, photos, recipes, filter, inset, table, online, open, toggle, retry, reload, dismiss, showAll }: ListProps) {
  const { menu, failure, loading, saving, pending, notice, editing } = snapshot;
  const locked = saving || !!pending;
  const empty = !menu ? (loading ? (
    <View accessible accessibilityLabel="Sortiment wird geladen" style={styles.loading}>
      {[62, 48, 70, 54, 66].map(width => <Shimmer key={width} width={`${width}%`} height={18} />)}
    </View>
  ) : undefined) : (
    <EmptyState icon="search" title={filter.query.trim() ? 'Kein Artikel gefunden' : 'Keine Artikel in dieser Auswahl'}
      action={{ label: 'Alle Artikel zeigen', onPress: showAll }} />
  );
  const notes = (pending && !editing) || notice || failure ? (
    <View style={styles.notes}>
      {pending && !editing ? <Unconfirmed what={spoken(pending)} saving={saving} online={online} retry={retry} /> : null}
      {notice ? <Banner tone="attention" onDismiss={dismiss}>{notice}</Banner> : null}
      {failure ? <Banner tone="attention" title="Sortiment nicht geladen" action={{ label: 'Erneut laden', onPress: reload }}>{failure}</Banner> : null}
    </View>
  ) : undefined;
  return (
    <FlatList data={articles} keyExtractor={article => article.id} initialNumToRender={24} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      style={styles.list} contentContainerStyle={inset} ListHeaderComponent={notes} ListEmptyComponent={empty}
      renderItem={({ item, index }) => (
        <ArticleRow article={item} photo={photos.get(item.id)} recipe={recipes.has(item.id)} table={table} first={!index} last={index === articles.length - 1} selected={editing?.item?.id === item.id}
          disabled={locked} blocked={!online} open={() => open(item)} toggle={() => toggle(item)} />
      )} />
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: toolRow },
  search: { flex: 1, minWidth: 0 },
  strip: { flexGrow: 0 },
  chips: { alignItems: 'center', gap: 6, minHeight: toolRow, paddingHorizontal: 1 },
  counts: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs, paddingBottom: 6 },
  count: { flexShrink: 1 },
  list: { flex: 1 },
  notes: { gap: space.xs, paddingBottom: space.xs },
  loading: { gap: space.lg, paddingVertical: space.md },
  row: { minHeight: menuRow.height, flexDirection: 'row', alignItems: 'center', paddingRight: space.xxs, backgroundColor: color.surface },
  line: { borderBottomWidth: 1, borderBottomColor: color.hairline },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  selected: { backgroundColor: color.accentSoft },
  open: { flex: 1, minWidth: 0, minHeight: menuRow.height, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.sm, paddingRight: space.xs, paddingVertical: space.xxs },
  lines: { flex: 1, minWidth: 0 },
  cells: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: space.md },
  name: { lineHeight: 19 },
  nameCell: { flex: 3 },
  group: { lineHeight: 16 },
  groupCell: { flex: 2 },
  // Feste Breite, damit Preis, „Pausiert“ und „Ohne Preis“ in jeder Zeile an derselben Kante stehen.
  end: { width: menuRow.price },
});
