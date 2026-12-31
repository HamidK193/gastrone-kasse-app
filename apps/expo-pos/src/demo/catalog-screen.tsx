// "Bestellen": text tiles, tap adds one unit, required choices and extras in one sheet.
// Phones: cart bar at the bottom opens the order sheet. Wide: the bon stays visible on the right.
// "Favoriten" (curated in the Verwaltung, fixed order) is the first group. "Menge" next to the
// search sets a quantity for the next article. Sold-out articles cannot be added; shift lead and
// owner mark them via long press and undo them by tapping the tile. The search covers all articles.
import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import {
  Amount,
  Banner,
  Button,
  Chip,
  color,
  CountBadge,
  EmptyState,
  Field,
  haptic,
  Icon,
  IconButton,
  radius,
  Sheet,
  space,
  Txt,
  useToast,
} from './design/index';
import type { Product, Table, Unit } from './model';
import {
  drafts,
  favoriteProducts,
  hasGrant,
  isSoldOut,
  placeName,
  pilot,
  SOLD_OUT_GRANT,
  soldOutEntry,
  total,
  unpaid,
} from './model';
import {
  addCommand,
  DraftLine,
  defaultSelection,
  positions,
  repeatCommand,
  opensProductOptions,
  SentLine,
  spokenCents,
} from './order-units';
import { QuantityKey, QuantityStrip } from './quantity-keys';
import { berlinClock } from './time';
import { OrderPanel, SendOrderFooter } from './order-panel';
import { partyContext, partyTableRoute, PartyUnavailable } from './party-context';
import { useProductOptions } from './product-options';
import { usePhotos } from './photo-store';
import { ProductTile } from './product-tile';
import { TableGrid } from './table-tile';
import { guestCount } from './table-format';
import { Shell, useServiceLayout } from './ui';

type CatalogParams = { table: string; party?: string; q?: string; category?: string };
type OptionsTarget = {
  token: string;
  productId: string;
  unitId?: string;
  lineCount?: number;
  /** Quantity prefix the form starts with. */
  initialCount?: number;
  /** Phone: opened from the order sheet, closing returns there. */
  fromReview: boolean;
};
type SheetContent =
  | { mode: 'review' }
  | ({ mode: 'options' } & OptionsTarget)
  | { mode: 'availability'; productId: string };

const ALL = 'Alle';
const FAVORITES = 'Favoriten';

export function CatalogScreen() {
  const params = useLocalSearchParams<CatalogParams>();
  const { session, act, now } = useDemo();
  const layout = useServiceLayout();
  const at = now?.();
  const toast = useToast();
  const [search, setSearch] = useState(params.q ?? '');
  const [category, setCategory] = useState(
    params.category ?? (session && favoriteProducts(session).length ? FAVORITES : ALL),
  );
  const [quantity, setQuantity] = useState(1);
  const [digits, setDigits] = useState(false);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<SheetContent | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [opened, setOpened] = useState(0);
  const photos = usePhotos();
  const { table, party } = partyContext(session!, params.table, params.party);
  const product = (id: string) => session!.catalog.find(p => p.id === id);
  const optionsTarget = sheet?.mode === 'options' ? sheet : null;
  const optionsProduct = optionsTarget ? product(optionsTarget.productId) : undefined;
  const editing = optionsTarget?.unitId
    ? table?.units.find(u => u.id === optionsTarget.unitId && u.status === 'draft')
    : undefined;
  const options = useProductOptions(table && party && optionsProduct ? {
    session: session!,
    act,
    at,
    table,
    party,
    product: optionsProduct,
    photoUri: photos.article(optionsProduct.id),
    editing,
    lineCount: optionsTarget?.lineCount,
    initialCount: optionsTarget?.initialCount,
    canMarkSoldOut: hasGrant(session!, SOLD_OUT_GRANT),
    token: optionsTarget!.token,
    onDone: result => {
      setError('');
      if (result === 'soldOut') {
        toast.show({ title: 'Ausverkauft gemeldet', detail: optionsProduct?.name });
        setSheetOpen(false);
      } else if (optionsTarget?.fromReview) setSheet({ mode: 'review' });
      else setSheetOpen(false);
    },
  } : null);

  if (!table) {
    return (
      <Shell title="Tisch wählen" back="/tables" navigation={false}>
        <EmptyState title="Öffne zuerst einen Tisch in der Übersicht."
          action={{ label: 'Zur Tischübersicht', onPress: () => router.replace('/tables') }} />
      </Shell>
    );
  }
  if (!party) {
    return <PartyUnavailable session={session!} tableParam={params.table} partyParam={params.party} />;
  }
  if (['free', 'clean'].includes(table.status)) {
    return (
      <Shell title="Tisch zuerst öffnen" back={partyTableRoute(table.id)} navigation={false}>
        <EmptyState title={`Öffne ${placeName(table)}, bevor du Artikel aufnimmst.`}
          action={{
            label: `Zu ${placeName(table)}`,
            onPress: () => router.replace(partyTableRoute(table.id)),
          }} />
      </Shell>
    );
  }

  const operatorId = session!.operator!.staffProfileId;
  const returnLabel = table.counter ? 'Zur Thekenbestellung' : 'Zum Tisch';
  const draft = drafts(table, party.id);
  const sent = unpaid(table, party.id);
  const foreign = draft.some(unit => unit.authorId !== operatorId);
  const wide = layout.expanded;
  // Two columns from about 350 pt; below that one column of wide tiles, so long names never break
  // inside a word.
  const columns = layout.productColumns;
  const query = search.trim().toLocaleLowerCase('de-DE');
  const favorites = favoriteProducts(session!);
  // Favourites removed in the Verwaltung meanwhile: fall back to all articles.
  const shown = category === FAVORITES && !favorites.length ? ALL : category;
  // Searching looks through every article, so a match never hides behind the chosen group.
  const source = query ? session!.catalog
    : shown === FAVORITES ? favorites
      : session!.catalog.filter(p => shown === ALL || p.group === shown);
  const visible = source.filter(p => (p.name + ' ' + p.detail).toLocaleLowerCase('de-DE').includes(query));
  const groups = pilot
    ? session!.productGroups.filter(group => session!.catalog.some(item => item.groupId === group.id))
    : session!.productGroups;
  const groupNames = [...(favorites.length ? [FAVORITES] : []), ALL, ...groups.map(g => g.name)];
  const canMarkSoldOut = hasGrant(session!, SOLD_OUT_GRANT);
  const counts = new Map<string, number>();
  draft.forEach(unit => {
    if (unit.productId) counts.set(unit.productId, (counts.get(unit.productId) ?? 0) + 1);
  });

  const toTable = () => {
    setSheetOpen(false);
    router.replace(partyTableRoute(table.id, party.id));
  };
  const attempt = (command: () => void) => {
    try {
      command();
      setError('');
      return true;
    } catch (e) {
      setError((e as Error).message);
      haptic.error();
      return false;
    }
  };
  const openOptions = (target: Omit<OptionsTarget, 'token'>) => {
    const token = String(opened + 1);
    setOpened(opened + 1);
    setSheet({ mode: 'options', token, ...target });
    setSheetOpen(true);
  };
  /** The quantity prefix applies to exactly one article tap, then falls back to one portion. */
  const takeQuantity = () => {
    const count = quantity;
    setQuantity(1);
    setDigits(false);
    return count;
  };
  const tap = (item: Product) => {
    if (isSoldOut(session!, item.id, at)) return;
    if (opensProductOptions(item)) {
      openOptions({ productId: item.id, fromReview: false, initialCount: takeQuantity() });
      return;
    }
    if (attempt(() => act(addCommand(session!, table, party.id, item,
      { selection: defaultSelection(item), note: '', quantity })))) takeQuantity();
  };
  const rebook = (line: SentLine) => {
    const unit = line.units[0];
    const item = unit.productId ? product(unit.productId) : undefined;
    if (!item) return;
    if (attempt(() => act(repeatCommand(session!, table, item, unit, quantity)))) {
      takeQuantity();
      haptic.select();
    }
  };
  const openAvailability = (item: Product) => {
    setSheet({ mode: 'availability', productId: item.id });
    setSheetOpen(true);
  };
  const setAvailable = (productId: string) => {
    const item = product(productId);
    const ok = attempt(() => act({
      type: 'setSoldOut', productId, soldOut: false,
      key: ['available', session!.id, productId, session!.next].join(':'),
    }));
    if (!ok) return;
    toast.show({ tone: 'positive', title: 'Wieder verfügbar', detail: item?.name });
    setSheetOpen(false);
  };
  const pressQuantity = () => {
    if (quantity > 1) {
      setQuantity(1);
      setDigits(false);
    } else setDigits(!digits);
  };
  const increment = (line: DraftLine) => {
    const unit = line.units[0];
    const item = unit.productId ? product(unit.productId) : undefined;
    if (!item) return;
    attempt(() => act(repeatCommand(session!, table, item, unit)));
  };
  const decrement = (line: DraftLine) => {
    const unit = line.units[line.units.length - 1];
    attempt(() => act({ type: 'remove', tableId: table.id, unitId: unit.id, expectedVersion: table.version }));
  };
  const edit = (line: DraftLine) => {
    const unit = line.units[0];
    if (!unit.productId) return;
    openOptions({
      productId: unit.productId,
      unitId: unit.id,
      lineCount: line.units.length,
      fromReview: !wide,
    });
  };
  const send = () => {
    if (!draft.length || foreign) return;
    const count = draft.length;
    const ok = attempt(() => act({
      type: 'send', tableId: table.id, partyId: party.id, expectedVersion: table.version,
      key: ['send', session!.id, table.id, table.version].join(':'),
    }));
    if (!ok) return;
    haptic.success();
    toast.show({ tone: 'positive', title: 'Bestellung gesendet', detail: positions(count) });
    toTable();
  };

  const panel = (
    <OrderPanel
      session={session!}
      drafts={draft}
      sent={sent}
      error={error}
      onDismissError={() => setError('')}
      onIncrement={increment}
      onDecrement={decrement}
      onEdit={edit}
      onRebook={rebook}
      returnLabel={returnLabel}
      onOpenTable={toTable}
    />
  );
  const sendFooter = draft.length ? (
    <SendOrderFooter count={draft.length} cents={total(draft)} onSend={send} blocked={foreign} returnLabel={returnLabel}
      onOpenTable={toTable} />
  ) : (
    <Button title={returnLabel} variant="quiet" fullWidth onPress={toTable} />
  );
  const cartBar = draft.length ? (
    <CartBar units={draft} onReview={() => {
      setSheet({ mode: 'review' });
      setSheetOpen(true);
    }} />
  ) : (
    <Button title={returnLabel} variant="quiet" fullWidth onPress={toTable} />
  );

  const closeSheet = () => {
    if (sheet?.mode === 'options' && sheet.fromReview && !wide) setSheet({ mode: 'review' });
    else setSheetOpen(false);
  };
  const showingOptions = sheet?.mode === 'options';
  const availability = sheet?.mode === 'availability' ? product(sheet.productId) : undefined;
  const availabilityEntry = availability ? soldOutEntry(session!, availability.id, at) : undefined;
  const sheetVisible = sheetOpen && (showingOptions || !!availability || !wide);
  const sheetTitle = showingOptions ? optionsProduct?.name : availability ? availability.name : 'Bestellung';
  const sheetBody = showingOptions ? options.body : availability ? (
    <Txt tone="secondary">
      {availabilityEntry
        ? `Ausverkauft seit ${berlinClock(availabilityEntry.at)}, gemeldet von ${availabilityEntry.by.name}. ` +
          'Ab dem nächsten Geschäftstag ist der Artikel von selbst wieder bestellbar.'
        : 'Der Artikel ist wieder bestellbar.'}
    </Txt>
  ) : panel;
  const sheetFooter = showingOptions ? options.footer : availability ? (
    availabilityEntry ? (
      <Button title="Wieder verfügbar" icon="undo" onPress={() => setAvailable(availability.id)} />
    ) : null
  ) : sendFooter;

  return (
    <Shell
      wide
      hideTitle
      title={placeName(table)}
      back={partyTableRoute(table.id, party.id)}
      navigation={false}
      footer={cartBar}
      side={panel}
      sideFooter={sendFooter}
      brandDetail={
        <CatalogHeader
          table={table}
          partyName={session!.receptionOnly ? `${party.name} · ${guestCount(party.guests)}` : table.parties.length > 1 ? party.name : undefined}
          guests={!session!.receptionOnly && !table.counter ? party.guests : undefined}
          onBack={toTable}
        />
      }
      pinned={
        <>
          <View style={styles.searchRow}>
            <Field label="Artikel suchen" variant="search" value={search} onChangeText={setSearch}
              placeholder="Artikel suchen" style={styles.search} />
            <QuantityKey value={quantity} open={digits} onPress={pressQuantity} />
          </View>
          {digits ? (
            <QuantityStrip onPick={value => {
              setQuantity(value);
              setDigits(false);
            }} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}
              contentContainerStyle={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Kategorie">
              {groupNames.map(name => (
                <Chip key={name} label={name} selected={shown === name} onPress={() => setCategory(name)} />
              ))}
            </ScrollView>
          )}
        </>
      }
    >
      {!wide && error ? (
        <Banner tone="critical" title="Nicht ausgeführt" onDismiss={() => setError('')}>{error}</Banner>
      ) : null}
      {visible.length ? (
        <TableGrid columns={columns}>
          {visible.map(item => (
            <ProductTile
              key={item.id}
              product={item}
              count={counts.get(item.id) ?? 0}
              showCategory={shown === ALL || !!query}
              row={columns === 1}
              photoUri={photos.article(item.id)}
              soldOut={isSoldOut(session!, item.id, at)}
              onSoldOutPress={canMarkSoldOut ? openAvailability : undefined}
              onPress={tap}
              onOptions={target =>
                openOptions({ productId: target.id, fromReview: false, initialCount: takeQuantity() })}
            />
          ))}
        </TableGrid>
      ) : (
        <EmptyState
          icon="search"
          title={query
            ? `Kein Artikel passt zu „${search.trim()}“.`
            : shown === FAVORITES
              ? 'Noch keine Favoriten. Dana legt sie in der Verwaltung fest.'
              : 'In dieser Kategorie gibt es keine Artikel.'}
          action={{
            label: query ? 'Suche löschen' : 'Alle Artikel zeigen',
            onPress: () => {
              setSearch('');
              setCategory(ALL);
            },
          }}
        />
      )}
      <Sheet
        visible={sheetVisible}
        onClose={closeSheet}
        title={sheetTitle}
        footer={sheetFooter}
      >
        {sheetBody}
      </Sheet>
    </Shell>
  );
}

function CatalogHeader({ table, partyName, guests, onBack }: {
  table: Table; partyName?: string; guests?: number; onBack: () => void;
}) {
  // A named counter order keeps its number visible ("Herr Maier", below it "Theke 3").
  const sub = partyName ?? (table.counter?.name ? `Theke ${table.counter.number}` : undefined);
  return (
    <View style={styles.header}>
      <IconButton icon="chevron-left" variant="brand" accessibilityLabel="Zurück" onPress={onBack} style={styles.back} />
      <View style={styles.headerText}>
        <Txt variant="title" tone="onAccent" accessibilityRole="header">{placeName(table)}</Txt>
        {sub ? <Txt variant="callout" color={color.onBrandSecondary}>{sub}</Txt> : null}
      </View>
      {guests === undefined ? null : (
        <View style={styles.guests}>
          <Icon name="users" size={16} color={color.ink} />
          <Txt variant="callout" weight="semibold">{guestCount(guests)}</Txt>
        </View>
      )}
    </View>
  );
}

/** Phone cart bar: what is new and its sum, one action to review and send. */
function CartBar({ units, onReview }: { units: Unit[]; onReview: () => void }) {
  const cents = total(units);
  return (
    <View style={styles.cart}>
      <View style={styles.cartSummary} accessible
        accessibilityLabel={`${units.length} neu, ${spokenCents(cents)}`}>
        <View style={styles.cartCount}>
          <CountBadge value={units.length} />
          <Txt variant="callout" tone="secondary">neu</Txt>
        </View>
        <Amount cents={cents} variant="title" rounded animate />
      </View>
      <Button
        title="Prüfen"
        icon="receipt"
        accessibilityLabel={`Prüfen, ${positions(units.length)}, ${spokenCents(cents)}`}
        onPress={onReview}
        style={styles.cartButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  back: { flexShrink: 0 },
  headerText: { flex: 1, minWidth: 0 },
  guests: {
    flexDirection: 'row', alignItems: 'center', gap: space.xxs, backgroundColor: color.highlight,
    borderRadius: radius.full, paddingHorizontal: space.sm, paddingVertical: space.xs,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  search: { flex: 1, minWidth: 0 },
  chips: { gap: space.xs, paddingVertical: space.xxs },
  chipRow: { flexGrow: 0, flexShrink: 0 },
  cart: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cartSummary: { flex: 1, minWidth: 0, gap: 2 },
  cartCount: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  cartButton: { flexShrink: 0, minWidth: 132 },
});
