// Einstellungen der Inhaber:in: eigene Ansicht neben dem Service, siehe EINSTELLUNGEN.md.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppVersion, hasAppVersion } from './app-update';
import { ArticleForm, GroupSheet, SaveBar, type ArticleSheet } from './cafe-article';
import { ShiftControls, type ShiftTask } from './cafe-controls';
import { sideWidth, toolRow } from './cafe-density';
import { sheetSettled, useFreshView, useSettled } from './cafe-fresh';
import { GroupsPage } from './cafe-groups-view';
import { filterArticles, menuArticles, type MenuArticle, type MenuFilter } from './cafe-menu';
import { useScanner } from './cafe-scan-device';
import { ScannerSettings } from './cafe-scan-view';
import { MenuClient, type Saved } from './cafe-menu-client';
import { ArticleList, MenuTools } from './cafe-menu-list';
import { PeoplePage } from './cafe-people-view';
import { planOf, type CafeConnection } from './cafe-protocol';
import { ReceiptPage } from './cafe-receipt-view';
import { IngredientSheet, RecipeForm } from './cafe-recipe-view';
import { ShiftTimes, ShiftTimeSheet } from './cafe-shift-times';
import { StockPage } from './cafe-stock-view';
import { TaxSheet } from './cafe-tax-view';
import { TablePlanPage } from './cafe-table-plan-view';
import { detailsDraft } from './cafe-venue';
import { VenuePage } from './cafe-venue-view';
import { FormHead, WayBar, type PageProps } from './cafe-way-view';
import { Ways } from './cafe-ways';
import {
  Button, EmptyState, Icon, ListGroup, ListRow, PressableScale, Segmented, Sheet, Txt, color, haptic, radius, space, useLayoutMetrics,
  type IconName,
} from './design/index';
import { SharedFrame, type Done, type ShiftView } from './shared-frame';

export type SettingsSection = 'menu' | 'stock' | 'tables' | 'shift' | 'people' | 'venue' | 'receipt' | 'scanner' | 'app';
type ArticleTab = 'infos' | 'recipe';
const articleTabs: { value: ArticleTab; label: string }[] = [{ value: 'infos', label: 'Infos' }, { value: 'recipe', label: 'Rezeptur' }];
type Section = { key: SettingsSection; title: string; icon: IconName; value?: string };

/** Am iPad steht die Navigation links und bleibt sichtbar. */
function Rail({ sections, active, choose, leave, disabled, home }: {
  sections: Section[]; active?: SettingsSection; choose: (key: SettingsSection) => void; leave: () => void; disabled: boolean; home: string;
}) {
  return (
    <ScrollView style={styles.rail} contentContainerStyle={styles.entries} showsVerticalScrollIndicator={false}>
      <Button title={home} icon="arrow-left" size="xs" variant="secondary" fullWidth disabled={disabled} onPress={leave} />
      <Txt variant="headline" accessibilityRole="header" style={styles.heading}>Einstellungen</Txt>
      {sections.map(({ key, title, icon, value }) => {
        const selected = key === active;
        const ink = selected ? color.accentText : color.ink;
        return (
          <PressableScale key={key} accessibilityLabel={[title, value].filter(Boolean).join(', ')} accessibilityState={{ selected, disabled }}
            disabled={disabled} style={({ pressed }) => [styles.entry, selected ? styles.selected : pressed && styles.pressed]} onPress={() => choose(key)}>
            <Icon name={icon} size={18} color={ink} />
            <View style={styles.title}>
              <Txt variant="callout" weight="semibold" color={ink}>{title}</Txt>
              {value ? <Txt variant="caption" tone="secondary" style={styles.value}>{value}</Txt> : null}
            </View>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

/** Fragt nach, bevor eine Eingabe verloren geht. „Verwerfen“ liegt dort, wo eben noch „Abbrechen“ stand. */
function Discard({ text, keep, discard }: { text: string; keep: () => void; discard: () => void }) {
  const fresh = useFreshView();
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  return (
    <Sheet visible title="Änderungen verwerfen?" onClose={guarded(keep)} description={text}
      footer={
        <>
          <Button title="Weiter bearbeiten" size="md" onPress={guarded(keep)} />
          <Button title="Verwerfen" size="md" variant="secondary" destructive haptic="heavy" onPress={guarded(discard)} />
        </>
      } />
  );
}

type Props = {
  view: ShiftView; connection: CafeConnection; start?: SettingsSection; busy: boolean; shift: ShiftTask; close: () => void;
};
export function Settings({ view, connection, start, busy, shift, close }: Props) {
  const { width, wide } = useLayoutMetrics();
  const [chosen, choose] = useState(start);
  const [filter, setFilter] = useState<MenuFilter>({ query: '' });
  const [client] = useState(() => new MenuClient(connection));
  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
  const [ways] = useState(() => new Ways(connection.settings, () => connection.transport.id()));
  useSyncExternalStore(ways.subscribe, ways.getSnapshot, ways.getSnapshot);
  /** „Kategorien“ steht eine Ebene unter dem Sortiment. */
  const [grouping, setGrouping] = useState(false);
  /** „Warengruppe“ oder „Steuer“ ist über der Artikelmaske offen. */
  const [choosing, setChoosing] = useState<ArticleSheet>();
  /** Reiter am Artikel. „Rezeptur“ gehört zum Lager und speichert für sich. */
  const [tab, setTab] = useState<ArticleTab>('infos');
  const [leaving, setLeaving] = useState<{ next: () => void }>();
  const [done, setDone] = useState<Done>();
  /** Nach dem Speichern liegt der Rückweg dort, wo eben noch „Speichern“ stand. */
  const saved = useSettled();
  const scanner = useScanner();
  const { menu, editing, saving, pending } = snapshot;
  const articles = menu ? menuArticles(menu) : [];
  const section = chosen ?? (wide ? 'menu' : undefined);
  useEffect(() => { [ways.venue, ways.details, ways.plan, ways.people, ways.stock].forEach(way => void way.load()); }, [ways]);
  useEffect(() => {
    // Das Lager nennt Artikel beim Namen, der Artikel zeigt seine Rezeptur.
    if (section === 'menu' || (section === 'stock' && !client.getSnapshot().menu)) void client.load();
    const needed = section === 'menu' ? grouping ? [ways.groups] : [ways.stock] : section === 'stock' ? [ways.stock] : section === 'tables' ? [ways.plan] : section === 'people' ? [ways.people]
      : section === 'shift' ? [ways.venue] : section === 'venue' || section === 'receipt' ? [ways.venue, ways.details] : [];
    needed.filter(way => !way.getSnapshot().loading).forEach(way => void way.load());
  }, [client, ways, section, grouping]);

  const board = view.state.board;
  const { address } = connection.profile;
  // Mit den Kennungen aus dem Sortiment haben auch pausierte Artikel ihr Foto. Ein älterer Kassendienst nennt nur die der angebotenen im Schichtstand.
  const photos = new Map(menu?.photoIds ? Object.entries(menu.photoIds) : board?.products.map(({ id, photo }) => [id, photo]));
  const recipes = new Set(Object.entries(ways.stock.getSnapshot().state?.recipes ?? {}).filter(([, rows]) => rows.length).map(([id]) => id));
  const control = board?.control;
  const counter = planOf(connection, board) === 'kasse';
  const home = counter ? 'Zurück zum Verkauf' : 'Zurück zum Service';
  const locked = saving || shift.managing || ways.saving;
  // Ein Kassendienst, der den Schlüssel `logo` nennt, kennt die neuen Bereiche. Dann stehen sie sofort da und nicht erst nach dem Laden.
  const expected = !!connection.settings && board?.logo !== undefined;
  const offered = (way: (typeof ways.all)[number]) => !way.getSnapshot().missing && (expected || way.offered);
  /** Jeder Weg aus einer Maske heraus. Eine ungespeicherte Eingabe wird nie still verworfen. */
  function leave(next: () => void) {
    if (locked) return;
    if (client.unsaved || ways.unsaved) setLeaving({ next });
    else {
      client.close();
      ways.close();
      next();
    }
  }
  const go = (key?: SettingsSection) => { setGrouping(false); choose(key); };
  function open(article: MenuArticle | null, next: ArticleTab = 'infos', group?: string) {
    client.open(article, group);
    setTab(next);
  }
  async function finish(work: Promise<Saved | undefined>) {
    const result = await work;
    if (!result) return undefined;
    saved.change();
    haptic.success();
    setDone({ text: `${result.title} · ${result.detail}`, dismiss: () => setDone(undefined) });
    return result;
  }
  /** Artikel mit seiner Rezeptur zeigen, etwa weil dort noch eine Eingabe wartet. */
  async function openRecipe(id: string) {
    const known = client.getSnapshot().menu ?? await client.load();
    const article = known && menuArticles(known).find(row => row.id === id);
    if (!article) return;
    go('menu');
    open(article, 'recipe');
  }
  async function saveArticle() {
    const id = editing?.item?.id;
    const result = await finish(client.save());
    // Gespeichert sind nur die Infos. Eine begonnene Rezeptur bleibt offen.
    if (result && id && ways.stock.unsaved) await openRecipe(id);
  }
  const retry = () => void finish(client.retry());
  async function finishWay(work: Promise<Saved | undefined>) {
    const answer = work.then(result => {
      if (result) {
        const { state } = ways.groups.getSnapshot();
        if (state) client.adopt(state);
        view.client.refresh();
      }
      return result;
    });
    await finish(answer);
    // Eine abgelehnte Änderung aus „Betrieb“, „Schicht und Zeiten“ oder „Belegvorlage“ öffnet sich dort, wohin sie gehört.
    if (await answer) return;
    const { draft } = ways.venue.getSnapshot();
    if (draft) go(draft.kind === 'receipt' ? 'receipt' : draft.kind === 'shift' ? 'shift' : 'venue');
    const stock = ways.stock.getSnapshot().draft;
    if (stock?.kind === 'recipe' && client.getSnapshot().editing?.item?.id !== stock.productId) await openRecipe(stock.productId);
  }
  const change = ways.venue.getSnapshot().pending?.change.kind;
  const unconfirmed = (open: boolean) => open ? 'Nicht bestätigt' : undefined;
  const waiting = (way: (typeof ways.all)[number]) => !!way.getSnapshot().pending;

  const sections: Section[] = [
    { key: 'menu', title: 'Sortiment', icon: 'list', value: unconfirmed(!!pending || waiting(ways.groups)) },
    ...(ways.stock.offered ? [{ key: 'stock', title: 'Lager', icon: 'package', value: unconfirmed(waiting(ways.stock)) } as const] : []),
    ...(!counter && offered(ways.plan) ? [{ key: 'tables', title: 'Tische', icon: 'tables', value: unconfirmed(waiting(ways.plan)) } as const] : []),
    { key: 'shift', title: 'Schicht und Zeiten', icon: 'clock', value: unconfirmed(!!shift.pending || change === 'shifts') ?? (control ? (control.open ? 'Offen' : 'Beendet') : undefined) },
    ...(offered(ways.people) ? [{ key: 'people', title: 'Mitarbeiter', icon: 'users', value: unconfirmed(waiting(ways.people)) } as const] : []),
    ...(offered(ways.venue) ? [
      { key: 'venue', title: 'Betrieb', icon: 'store', value: unconfirmed(waiting(ways.details) || (!!change && change !== 'shifts' && change !== 'receipt')) } as const,
      { key: 'receipt', title: 'Belegvorlage', icon: 'receipt', value: unconfirmed(change === 'receipt') } as const,
    ] : []),
    // Zuerst im Paket „Nur Kasse“, danach am Tisch.
    ...(counter ? [{ key: 'scanner', title: 'Barcode-Scanner', icon: 'barcode', value: scanner ? 'Ein' : 'Aus' } as const] : []),
    ...(hasAppVersion() ? [{ key: 'app', title: 'App', icon: 'refresh' } as const] : []),
  ];
  const rail = wide ? <Rail home={home} sections={sections} active={section} disabled={locked} leave={() => leave(close)}
    choose={key => { if (key !== section || grouping) leave(() => go(key)); }} /> : undefined;
  const frame: ShiftView = { ...view, cafe: view.cafe && { ...view.cafe, tabs: null, nav: null, rail } };
  const back = wide ? undefined : (
    <Button title={home} icon="arrow-left" size="sm" variant="secondary" disabled={locked} style={styles.back}
      onPress={() => { if (saved.settled() && sheetSettled()) leave(close); }} />
  );
  const up = wide ? undefined : () => leave(() => go(undefined));
  const online = view.state.status === 'online';
  const beside = wide && sideWidth(width, true) > 0;
  const page: PageProps = { frame, done, online, beside, up, back, leave, finish: work => void finishWay(work), asking: !!leaving };

  function content() {
    if (section === 'menu') return grouping ? <GroupsPage page={page} client={ways.groups} onBack={() => leave(() => setGrouping(false))} /> : assortment();
    if (section === 'stock') return <StockPage page={page} client={ways.stock} articleName={id => articles.find(article => article.id === id)?.name} />;
    if (section === 'tables') return <TablePlanPage page={page} client={ways.plan} />;
    if (section === 'people') return <PeoplePage page={page} client={ways.people} self={connection.profileId} />;
    if (section === 'venue') return <VenuePage page={page} venue={ways.venue} details={ways.details} address={address} />;
    if (section === 'receipt') return (
      <ReceiptPage page={page} venue={ways.venue} details={ways.details} counter={counter} openDetails={() => leave(() => {
        go('venue');
        const { state } = ways.details.getSnapshot();
        if (state) ways.details.edit(detailsDraft(state, address));
      })} />
    );
    if (section === 'shift') return board && control ? (
      <ShiftControls {...{ view: frame, board, control, connection }} {...shift} page={{ title: 'Schicht und Zeiten', onBack: up, footer: back, done }}
        extra={offered(ways.venue) ? <ShiftTimes venue={ways.venue} online={online} finish={page.finish} /> : undefined} />
    ) : (
      <SharedFrame {...frame} title="Schicht und Zeiten" onBack={up} footer={back}>
        <EmptyState icon="clock" title={view.state.status === 'connecting' ? 'Schicht wird geladen …' : 'Schicht nicht erreichbar'} />
      </SharedFrame>
    );
    if (section === 'scanner') return (
      <SharedFrame {...frame} title="Barcode-Scanner" onBack={up} footer={back}><ScannerSettings products={board?.products ?? []} /></SharedFrame>
    );
    if (section === 'app') return (
      <SharedFrame {...frame} title="App" onBack={up} footer={back}>
        <AppVersion title="" busy={busy} after={`Danach meldest du dich neu an. ${counter ? 'Geparkte Verkäufe bleiben auf diesem Gerät.' : 'Offene Tische bleiben unverändert.'}`} />
      </SharedFrame>
    );
    return (
      <SharedFrame {...frame} title="Einstellungen" footer={back}>
        <ListGroup dense>
          {sections.map(({ key, title, icon, value }) => <ListRow key={key} dense title={title} icon={icon} value={value} onPress={() => go(key)} />)}
        </ListGroup>
      </SharedFrame>
    );
  }

  function assortment() {
    const title = editing?.item?.name ?? 'Neuer Artikel';
    const name = editing?.item?.id ?? 'neu';
    const parts = editing ? { client, online, snapshot: { ...snapshot, editing } } : undefined;
    const item = editing?.item && ways.stock.offered ? editing.item : undefined;
    const recipe = item && tab === 'recipe' ? item : undefined;
    const form = parts ? (
      <>
        {item ? <Segmented accessibilityLabel="Ansicht des Artikels" options={articleTabs} value={tab} onChange={setTab} /> : null}
        {recipe ? <RecipeForm key={'rezeptur ' + name} client={ways.stock} productId={recipe.id} online={online} finish={page.finish} />
          : <ArticleForm key={name} {...parts} retry={retry} choose={setChoosing} />}
      </>
    ) : undefined;
    const bar = recipe ? <WayBar client={ways.stock} online={online} finish={page.finish} /> : parts ? <SaveBar {...parts} save={() => void saveArticle()} /> : undefined;
    const dismiss = () => leave(() => {});
    if (form && !beside) return <SharedFrame {...frame} done={done} title={title} scrollKey={name} onBack={dismiss} footer={bar}>{form}</SharedFrame>;
    const shown = filterArticles(articles, filter);
    const table = wide && !form;
    return (
      <SharedFrame {...frame} done={done} title="Sortiment" onBack={up} footer={back}
        tools={<MenuTools {...{ snapshot, articles, filter }} shown={shown.length} change={setFilter} locked={locked || !!pending}
          groups={offered(ways.venue) ? () => leave(() => setGrouping(true)) : undefined}
          add={() => leave(() => open(null, 'infos', filter.group))} />}
        list={inset => (
          <ArticleList {...{ snapshot, filter, inset, online, retry, photos, recipes }} articles={shown} table={table}
            open={article => { if (article.id !== editing?.item?.id) leave(() => open(article)); }}
            toggle={article => void finish(client.toggle(article))} reload={() => void client.load()} dismiss={() => client.dismiss()}
            showAll={() => setFilter({ query: '' })} />
        )}
        side={form ? <><FormHead title={title} label="Artikel schließen" close={dismiss} disabled={locked} />{form}</> : undefined} sideFooter={bar} />
    );
  }

  return (
    <>
      {content()}
      {section === 'menu' && choosing === 'group' && editing ? <GroupSheet client={client} snapshot={{ ...snapshot, editing }} close={() => setChoosing(undefined)} /> : null}
      {section === 'menu' && choosing === 'tax' && editing ? <TaxSheet client={client} snapshot={{ ...snapshot, editing }} close={() => setChoosing(undefined)} /> : null}
      {section === 'menu' && editing?.item && tab === 'recipe' && !leaving ? <IngredientSheet client={ways.stock} online={online} finish={page.finish} /> : null}
      {section === 'shift' && !leaving ? <ShiftTimeSheet venue={ways.venue} online={online} finish={page.finish} close={() => leave(() => {})} /> : null}
      {leaving ? (
        <Discard keep={() => setLeaving(undefined)} discard={() => { setLeaving(undefined); client.close(); ways.close(); leaving.next(); }}
          text={ways.unsaved ? 'Deine Eingabe ist noch nicht gespeichert.' : editing?.item ? `„${editing.item.name}“ ist noch nicht gespeichert.` : 'Der neue Artikel ist noch nicht gespeichert.'} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  rail: { flex: 1 },
  entries: { gap: space.xxs },
  heading: { paddingHorizontal: space.xs, paddingTop: space.sm, paddingBottom: space.xxs },
  entry: { minHeight: toolRow, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs,
    borderRadius: radius.sm + 2, borderCurve: 'continuous' },
  selected: { backgroundColor: color.accentSoft },
  pressed: { backgroundColor: color.surfacePressed },
  title: { flex: 1, minWidth: 0 },
  value: { lineHeight: 16 },
  back: { alignSelf: 'center' },
});
