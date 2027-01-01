// Direktverkauf ohne Tisch: Artikel wählen und kassieren. Maße und Annahmen stehen in VERKAUFSANSICHT.md.
import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board } from '../../../../packages/shift/live';
import { orderCatalog, type OrderItem } from '../../../../packages/shift/order-options';
import { UnresolvedRow, UnresolvedSheet } from './cafe-card-view';
import { startPayment, tender, type Payment } from './cafe-cash';
import { CatalogTools, Folders, useCatalogPath } from './cafe-catalog';
import { folderTile, microText, orderBar, sideActions, sideWidth } from './cafe-density';
import { asksFirst, OptionsSheet, quickLine, startSelection, type Selection } from './cafe-options';
import { CatalogTiles } from './cafe-products';
import { DiscardDraft, DraftLines } from './cafe-review';
import { ParkedSheet, ParkSheet } from './cafe-sale-parked';
import { useSettled } from './cafe-fresh';
import { methodName, ModeChoice, modeName, PaySheet } from './cafe-sale-pay';
import { cardSale, maxSaleQuantity, parkName, pieces, saleState, type Method, type SaleClient, type SaleSnapshot } from './cafe-sale';
import { decide, LastScan, productFor, scanHint } from './cafe-scan';
import { useScanner } from './cafe-scan-device';
import { useScan } from './cafe-scan-view';
import { useSizeControl } from './cafe-size-control';
import { look } from './cafe-layout';
import type { Scroller } from './cafe-reveal';
import {
  Banner, Button, EmptyState, Icon, PressableScale, Txt, actionShadow, color, elevation, formatCents, haptic, radius, space, tintColors, useLayoutMetrics,
} from './design/index';
import { SharedFrame, type Done, type ShiftView } from './shared-frame';
import { berlinClock } from './time';

export type SaleProps = { board: Board; view: ShiftView; sales: SaleClient; state: SaleSnapshot };

const sections = { bar: 'Getränke', kueche: 'Essen' };

export function SaleView({ board, view, sales, state }: SaleProps) {
  const { width } = useLayoutMetrics();
  const split = sideWidth(width) > 0;
  const scanner = useScanner();
  const path = useCatalogPath(folderTile.together, scanner);
  /** Am Handy ist der laufende Verkauf eine eigene Ebene. */
  const [opened, open] = useState(false);
  const [selection, select] = useState<Selection>();
  const [payment, setPayment] = useState<Payment>();
  const [parking, setParking] = useState<'new' | 'list'>();
  const [note, setNote] = useState<Done>();
  const tap = useSettled();
  const barShown = useSettled();
  const scroller = useRef<Scroller>(null);
  const sizing = useSizeControl('catalog', { enabled: true, header: true, pictured: board.products.some(product => product.photo) });
  /** Was der letzte Scan nicht konnte. Unbekannte Codes bleiben stehen, bis jemand den Hinweis schließt. */
  const [refused, refuse] = useState<{ codes: string[] } | { text: string }>();
  const [last] = useState(() => new LastScan());

  const { sale, parked, pending, sending, failure, stored, other } = state;
  const { lines, serviceMode } = sale;
  const online = view.state.status === 'online';
  const { entries, quantity, total, missing, changed, ready } = saleState(sale, board.products);
  // Mit der letzten Zeile endet die Ebene, und ein neuer Preis führt vom Zahlungsblatt zurück zur Prüfung.
  if (opened && !lines.length) open(false);
  if (payment && !pending && !ready) setPayment(undefined);
  if (parking && !(parking === 'new' ? lines : parked).length) setParking(undefined);
  const tell = (text: string) => setNote({ text, dismiss: () => setNote(undefined) });

  const items = orderCatalog(board.products, view.cafe?.profile);
  const profile = view.cafe?.profile;
  const catalog = path.look(board, profile, items, lines);
  const selected = selection && items.find(item => item.id === selection.itemId);
  function choose(item: OrderItem) {
    if (path.settled() && tap.settled()) select(startSelection(item));
  }
  function add(item: OrderItem) {
    if (asksFirst(item)) return choose(item);
    if (!path.settled() || !tap.settled()) return;
    if (!split && !lines.length) barShown.change();
    sales.step(board, quickLine(item.products[0]), 1);
  }
  /** Ein Scan, auch als ganzer Code in der Suche. Er zählt nur im offenen Verkauf ohne Blatt davor. */
  function scan(code: string) {
    const repeated = last.repeated(code);
    const fail = (reason: NonNullable<typeof refused>) => { haptic.error(); refuse(reason); };
    if (pending || payment || selection || parking || other || state.verdict) return fail({ text: 'Gescannt, aber nichts hinzugefügt. Bitte erst das offene Blatt schließen.' });
    const result = decide(code, board.products, repeated);
    if (result.kind === 'unknown') return fail({ codes: [...new Set([...(refused && 'codes' in refused ? refused.codes : []), code])] });
    if (!('product' in result)) return fail({ text: scanHint[result.kind] });
    const { product } = result;
    const item = items.find(entry => entry.products.some(p => p.id === product.id));
    // Ein Hinweis zum Wiederholen ist mit dem nächsten lesbaren Code erledigt, ein unbekannter Artikel nicht.
    if (refused && !('codes' in refused)) refuse(undefined);
    if (result.kind === 'twice') return tell(`${product.name} · doppelt gelesen, zählt einmal`);
    if (result.kind === 'choose' && item) {
      haptic.select();
      return select(startSelection(item, undefined, product));
    }
    if (!split && !lines.length) barShown.change();
    if (!sales.step(board, quickLine(product), 1)) {
      const reason = sales.getSnapshot().failure;
      sales.dismiss();
      return fail({ text: `${reason} Nichts hinzugefügt.`.trim() });
    }
    haptic.success();
    const count = sales.getSnapshot().sale.lines.reduce((sum, line) => line.productId === product.id ? sum + line.quantity : sum, 0);
    tell(`${product.name} · ${count}× im Verkauf`);
  }
  useScan(({ code }) => { scan(code); });
  /** Enter in der Suche: Nur ein bekannter ganzer Barcode geht in den Verkauf, alles andere bleibt im Feld. */
  const submit = (query: string) => {
    if (!productFor(board.products, query)) return;
    path.change({ ...path.filter, query: '' });
    scan(query.trim());
  };
  /** Ein Wechsel der Ansicht. Kurz danach zählt kein zweiter, damit ein Doppeltipp nicht auch das trifft, was dort erscheint. */
  const go = (next: () => void) => () => {
    if (!tap.settled() || !barShown.settled()) return;
    tap.change();
    next();
  };
  const begin = (method: Method) => go(() => { sales.dismiss(); setPayment({ ...startPayment, method }); });
  /** Schließen geht immer, danach gilt derselbe Schutz. */
  const leave = (next: () => void) => () => { tap.change(); next(); };
  function pay() {
    if (!payment || total === null) return;
    const { tipCents, paid, ready: covered } = tender(total, payment);
    if (covered && online && tipCents !== undefined && paid !== undefined) {
      sales.pay(board, { method: payment.method, tipCents, givenCents: paid, device: !!sales.device(board) && !payment.manual });
    }
  }
  const now = () => new Date().toISOString();
  function park(name: string) {
    const at = now();
    const kept = sales.park(name, parkName(sale, parked, berlinClock(at)), at);
    tap.change();
    setParking(undefined);
    if (!kept) return;
    path.showFolders();
    tell(`Geparkt: ${kept}`);
  }
  function resume(id: string) {
    const at = now();
    const result = sales.resume(id, at, berlinClock(at));
    tap.change();
    setParking(undefined);
    if (!result) return;
    open(true);
    tell(result.parked ? `Geparkt: ${result.parked}` : `Fortgesetzt: ${result.name}`);
  }

  const sheets = pending ? (
    // Ohne klare Antwort übernimmt der Hinweis neben der Navigation. Zwei Blätter zugleich gibt es nie.
    payment && sending && !state.unclear && pending.kind === 'verkauf' && !cardSale(pending) ? (
      <PaySheet total={pending.command.totalCents} mode={pending.command.serviceMode} online={online} sending failure=""
        serve={() => {}} payment={payment} change={setPayment} confirm={() => {}} close={() => {}} card={sales.device(board)} venue={board.venue} />
    ) : null
  ) : state.verdict ? null : other ? (
    <UnresolvedSheet key={other.key} cards={sales} other={other} online={online} card={board.card} close={leave(() => sales.inspect(null))} />
  ) : payment && total !== null ? (
    <PaySheet total={total} mode={serviceMode} serve={mode => sales.serve(mode)} online={online} sending={false} failure={failure}
      card={sales.device(board)} prepare={sales.preparing(board)} venue={board.venue} payment={payment} change={setPayment} confirm={pay} close={leave(() => { setPayment(undefined); sales.dismiss(); })} />
  ) : selection && selected ? (
    <OptionsSheet item={selected} selection={selection} lines={lines} disabled={false} limit={maxSaleQuantity} noteLabel="Notiz" photos={sizing.photos}
      onChange={select} onCancel={() => select(undefined)}
      onApply={line => {
        if (!sales.configure(board, line, selection.original)) return;
        tap.change();
        select(undefined);
      }} />
  ) : parking === 'new' && lines.length ? (
    <ParkSheet suggestion={parkName(sale, parked, berlinClock(now()))} park={park} close={leave(() => setParking(undefined))} />
  ) : parking === 'list' && parked.length ? (
    <ParkedSheet parked={parked} products={board.products} running={lines.length > 0} resume={resume} drop={id => sales.drop(id)}
      close={leave(() => setParking(undefined))} />
  ) : null;

  const alerts = (
    <>
      {!stored ? <Banner tone="critical" title="Nicht gesichert">Dieses Gerät kann den Verkauf gerade nicht ablegen. Bitte Speicher prüfen und die App offen lassen.</Banner> : null}
      {failure && !payment ? <Banner tone="attention" onDismiss={() => sales.dismiss()}>{failure}</Banner> : null}
      {sales.unresolved(board).map(entry => <UnresolvedRow key={entry.key} entry={entry} open={go(() => sales.inspect(entry))} />)}
    </>
  );
  const hint = refused ? (
    <Banner tone="attention" onDismiss={() => refuse(undefined)} style={styles.hint}>{'codes' in refused ? scanHint.unknown(refused.codes) : refused.text}</Banner>
  ) : null;
  const cart = (
    <>
      {alerts}
      {missing ? <Banner tone="attention">Rot markierte Artikel gibt es gerade nicht oder ihnen fehlt eine Auswahl. Bitte ändern oder entfernen.</Banner> : null}
      {changed ? (
        <Banner tone="attention" title="Neue Preise" action={{ label: 'Neue Preise übernehmen', onPress: () => sales.accept(board) }}>
          Das Sortiment wurde geändert. Bitte prüfe die markierten Artikel.
        </Banner>
      ) : null}
      {quantity && total === 0 ? <Banner tone="attention">Ein Verkauf ohne Betrag lässt sich nicht kassieren.</Banner> : null}
      <View testID="sale-cart">
        <DraftLines disabled={false} limit={maxSaleQuantity} photos={sizing.photos} beside={split} scroller={scroller} entries={entries.map(({ line, product, name, quote, before }) => {
          const item = items.find(entry => entry.products.some(p => p.id === line.productId));
          return { line, name, quote, before, photo: sizing.photos ? product?.photo : undefined, station: product?.station, onEdit: item ? () => select(startSelection(item, line)) : undefined };
        })} onStep={(line, delta) => {
          // Mit dem letzten Artikel verschwindet am Handy die ganze Ebene.
          if (delta < 0 && quantity === 1) tap.change();
          sales.step(board, line, delta);
        }} />
        {lines.length ? null : (
          <Txt variant="callout" tone="secondary" style={styles.empty}>
            {catalog.overview ? 'Öffne einen Ordner und tippe die Artikel an.' : 'Tippe die Artikel an.'}
          </Txt>
        )}
      </View>
    </>
  );
  const discard = lines.length
    ? <DiscardDraft quantity={quantity} disabled={false} title="Verkauf verwerfen" open="kassiert" onDiscard={leave(() => sales.discard())} /> : null;
  const waiting = !online && lines.length ? <Txt variant="caption" tone="secondary">Kassieren geht wieder, sobald die Verbindung steht.</Txt> : null;
  /** Die schmale Spalte am iPad hoch und das kleine Handy fassen neben den Wörtern keine Symbole. */
  const icons = sideActions(width) >= 300;
  const actions = (
    <View style={styles.actions}>
      {waiting}
      <View style={styles.sum}>
        <ModeChoice mode={serviceMode} change={mode => sales.serve(mode)} />
        <Txt variant="title" tabular accessibilityLabel={total === null ? 'Preis prüfen' : `Summe ${formatCents(total)}`}>
          {total === null ? 'Preis prüfen' : formatCents(total)}
        </Txt>
      </View>
      <View style={styles.buttons}>
        <PressableScale testID="sale-park" accessibilityRole="button" accessibilityLabel="Parken" accessibilityState={{ disabled: !lines.length }} disabled={!lines.length}
          style={({ pressed }) => [styles.park, !lines.length ? styles.blocked : pressed ? styles.parkPressed : null]} onPress={go(() => setParking('new'))}>
          <Icon name="pause" size={20} color={lines.length ? color.ink : color.inkTertiary} />
          <Txt weight="semibold" color={lines.length ? color.ink : color.inkTertiary} maxFontSizeMultiplier={1.2} style={microText}>Parken</Txt>
        </PressableScale>
        {(['bar', 'karte'] as const).map(method => (
          <Button key={method} title={methodName[method]} testID={method === 'bar' ? 'sale-cash' : 'sale-card'} variant={method === 'bar' ? 'secondary' : 'primary'}
            icon={!icons ? undefined : method === 'bar' ? 'cash' : 'card'} disabled={!ready || !online} style={styles.method} onPress={begin(method)}
            accessibilityLabel={[methodName[method], ready && total !== null && formatCents(total)].filter(Boolean).join(', ')} />
        ))}
      </View>
    </View>
  );
  const resting = parked.length ? split ? (
    <Button title="Geparkt" testID="sale-parked" size="xs" variant="secondary" badge={parked.length} accessibilityLabel={`Geparkte Verkäufe, ${parked.length}`}
      onPress={go(() => setParking('list'))} />
  ) : (
    <Button title="Geparkte Verkäufe" testID="sale-parked" size="sm" variant="secondary" icon="pause" badge={parked.length} fullWidth
      onPress={go(() => setParking('list'))} />
  ) : null;

  if (!split && opened && lines.length) return (
    <SharedFrame key="cart" {...view} title={sale.name ?? 'Laufender Verkauf'} caption={pieces(lines)} onBack={leave(() => open(false))} headerAction={discard} footer={actions} done={note} tools={hint} dense>
      {sheets}
      <View style={styles.cart}>{cart}</View>
    </SharedFrame>
  );
  /** Links der Korb, rechts sofort kassieren. Was noch zu prüfen ist, steht im Korb. */
  const bar = (
    <View style={styles.actions}>
      {waiting}
      <View style={styles.buttons}>
        <PressableScale testID="sale-bar" accessibilityRole="button" haptic="tap" style={({ pressed }) => [styles.basket, pressed ? styles.pressed : null]}
          accessibilityLabel={['Laufender Verkauf', pieces(lines), modeName[serviceMode]].join(', ')} onPress={go(() => open(true))}>
          <View>
            <Txt variant="headline" tabular>{pieces(lines)}</Txt>
            <Txt variant="caption" tone="secondary">{modeName[serviceMode]}</Txt>
          </View>
          <Icon name="chevron-up" size={18} color={color.inkSecondary} />
        </PressableScale>
        {!ready || total === null ? <Button title="Prüfen" testID="sale-check" accessibilityLabel="Verkauf prüfen" style={styles.method} onPress={go(() => open(true))} /> : (
          <PressableScale testID="sale-pay" accessibilityRole="button" haptic="tap" accessibilityLabel={`Kassieren, ${formatCents(total)}`}
            accessibilityState={{ disabled: !online }} disabled={!online} onPress={begin('bar')}
            style={({ pressed }) => [styles.pay, !online ? styles.blocked : pressed ? styles.payPressed : null]}>
            <Txt variant="headline" color={online ? color.onAccent : color.inkTertiary}>Kassieren</Txt>
            <Txt variant="headline" tabular color={online ? color.onAccent : color.inkTertiary}>{formatCents(total)}</Txt>
          </PressableScale>
        )}
      </View>
    </View>
  );
  const basket = !split && lines.length ? bar : null;
  return (
    <SharedFrame key="sale" {...view} title="Verkauf" onBack={path.up(catalog)} done={note} headerAction={sizing.button}
      tools={<>{hint}<CatalogTools catalog={catalog} filter={path.filter} change={path.change} open={path.open} sections={sections} submit={scanner ? submit : undefined} /></>}
      scrollKey={JSON.stringify([path.filter.station, catalog.selected, path.filter.query])}
      side={split ? (
        <>
          <View style={styles.head}>
            <View style={look.flex}>
              <Txt variant={sale.name ? 'headline' : 'title'} accessibilityRole="header" numberOfLines={2}>{sale.name ?? (lines.length ? pieces(lines) : 'Neuer Verkauf')}</Txt>
              {sale.name && lines.length ? <Txt variant="caption" tone="secondary" tabular>{pieces(lines)}</Txt> : null}
            </View>
            {resting}
            {discard}
          </View>
          {cart}
        </>
      ) : undefined}
      sideFooter={split ? actions : undefined} scroller={split ? scroller : undefined}
      footer={basket || sizing.bar ? <View style={styles.actions}>{sizing.bar}{basket}</View> : null}>
      {split ? null : alerts}
      {split || !catalog.overview ? null : resting}
      {sheets}
      {catalog.overview ? <Folders folders={catalog.folders} open={path.open} place="im Verkauf" level={sizing.level} photos={sizing.photos} sections={catalog.together ? sections : undefined} />
        : catalog.visible.length ? (
          <CatalogTiles items={catalog.visible} searching={catalog.searching} options lines={lines} add={add} choose={choose} disabled={false}
            limit={maxSaleQuantity} place="im Verkauf" level={sizing.level} photos={sizing.photos} />
        ) : <EmptyState title="Kein Artikel gefunden" icon="search" message={catalog.searching ? 'Prüfe den Suchbegriff.' : 'Hier ist gerade nichts im Angebot.'} />}
    </SharedFrame>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: space.xs },
  hint: { marginVertical: space.xxs },
  cart: { gap: space.sm, paddingTop: space.xs },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', columnGap: space.xs },
  actions: { gap: space.xs },
  sum: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  buttons: { flexDirection: 'row', gap: space.xs },
  method: { flexGrow: 1, flexBasis: 0, paddingLeft: space.sm, paddingRight: space.sm },
  park: { minWidth: 60, minHeight: orderBar.key, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: space.xxs,
    borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.neutralSoft },
  parkPressed: { backgroundColor: tintColors('neutral').fillPressed },
  pressed: { backgroundColor: color.surfacePressed, ...elevation.pressed },
  blocked: { backgroundColor: color.surfaceSunken, boxShadow: 'none' },
  basket: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: space.xs, paddingLeft: space.sm, paddingRight: 10,
    borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.resting },
  // Bei 320 oder großer Schrift steht der Betrag unter dem Wort.
  pay: { minHeight: 56, flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 110, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', columnGap: space.xs,
    paddingHorizontal: space.sm, paddingVertical: 6, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.accent, ...actionShadow.accent },
  payPressed: { backgroundColor: color.accentPressed, ...actionShadow.pressed },
});
