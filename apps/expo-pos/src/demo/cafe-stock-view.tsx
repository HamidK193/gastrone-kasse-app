// Einstellungen „Lager“: Ordner, Zutaten darin, Zählen und Verschieben. Die Einkaufsplanung bleibt im Kassen-Web.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StockUnit } from '../../../../packages/owner/management';
import { byName } from '../../../../packages/shift/sort';
import { sheetSettled, useSettled } from './cafe-fresh';
import { SmallInput } from './cafe-input';
import { berlinMoment } from './cafe-people';
import {
  countText, firstFolders, folderName, folderOf, folderViews, levelText, noFolder, recipeCount, searchSupplies, stockLimits, supplyCount, unitNames, usedIn,
  type StockDraft, type Supply,
} from './cafe-stock';
import { useWay, type WayClient } from './cafe-way';
import { Bar, SplitPage, WayBar, WayButtons, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import {
  Banner, Button, EmptyState, Field, IconButton, ListGroup, ListRow, PressableScale, Segmented, Sheet, Txt, color, pressScale, space,
} from './design/index';

export type StockWay = WayClient<'lager', StockDraft>;
type StockState = NonNullable<ReturnType<StockWay['getSnapshot']>['state']>;
const units = (['g', 'ml', 'Stück'] as const).map(value => ({ value, label: unitNames[value] }));

/** Ganze Menge mit ihrer Einheit daneben. Ein Komma bleibt stehen und wird vor dem Speichern beanstandet, statt still zu verschwinden. */
export function AmountInput({ label, unit, value, digits, disabled, change }: {
  label: string; unit: StockUnit; value: string; digits: number; disabled: boolean; change: (value: string) => void;
}) {
  return (
    <View style={styles.amount}>
      <SmallInput label={label} value={value} change={change} disabled={disabled} keyboardType="number-pad" maxLength={digits + 1} style={styles.input} />
      <Txt variant="caption" tone="secondary" maxFontSizeMultiplier={1.4} style={styles.unit}>{unit}</Txt>
    </View>
  );
}
export function UnitChoice({ unit, disabled, choose }: { unit: StockUnit; disabled: boolean; choose: (unit: StockUnit) => void }) {
  return (
    <View style={styles.label}>
      <Txt variant="callout" weight="semibold" tone="secondary">Einheit</Txt>
      <Segmented accessibilityLabel="Einheit" options={units} value={unit} disabled={disabled} onChange={choose} />
    </View>
  );
}
/** Alle Ordner zur Auswahl, „Ohne Ordner“ zuletzt. */
export function FolderChoice({ state, chosen, disabled, choose }: { state: StockState; chosen?: string | null; disabled: boolean; choose: (id: string | null) => void }) {
  return (
    <ListGroup dense>
      {[...[...state.folders ?? []].sort(byName), { id: null, name: noFolder }].map(({ id, name }) => (
        <ListRow key={id ?? 'ohne'} dense control="radio" title={name} checked={id === chosen} disabled={disabled} onPress={() => choose(id)} />
      ))}
    </ListGroup>
  );
}

function SupplyRow({ supply, folder, value, selected, disabled, open, type }: {
  supply: Supply; folder?: string; value: string; selected: boolean; disabled: boolean; open: () => void; type: (value: string) => void;
}) {
  const { name, unit } = supply;
  const level = [levelText(supply), folder].filter(Boolean).join(' · ');
  return (
    <View testID="stock-supply" style={[styles.row, selected && styles.selected]}>
      <PressableScale accessibilityLabel={`${name}, ${level}`} accessibilityHint="Öffnet die Zutat" accessibilityState={{ selected, disabled }} disabled={disabled}
        scaleTo={pressScale.tile} style={styles.open} onPress={open}>
        <Txt variant="callout" weight="semibold">{name}</Txt>
        <Txt variant="caption" tone="secondary" tabular>{level}</Txt>
      </PressableScale>
      <AmountInput label={`${name} gezählt in ${unitNames[unit]}`} unit={unit} value={value} digits={stockLimits.amount} disabled={disabled} change={type} />
    </View>
  );
}

/** `articleName`: Name eines Artikels zu seiner Kennung, für „Steht in 2 Rezepturen“. */
export function StockPage({ page, client, articleName }: { page: PageProps; client: StockWay; articleName: (id: string) => string | undefined }) {
  const { online, leave, finish, asking } = page;
  const { state, draft, saving, failure } = useWay(client);
  /** Offener Ordner, `null` ist „Ohne Ordner“. */
  const [opened, setOpened] = useState<string | null>();
  const [query, setQuery] = useState('');
  const [choosing, setChoosing] = useState(false);
  /** Nach dem Wechsel zwischen Ordnern und Zutaten zählt der zweite Tipp eines Doppeltipps nicht. */
  const tap = useSettled();
  const guarded = (act: () => void) => () => { if (tap.settled() && sheetSettled()) act(); };
  const disabled = !client.free;
  const change = (patch: Partial<StockDraft>) => client.change(patch);
  const begin = (next: StockDraft) => leave(() => client.edit(next));
  const close = () => leave(() => {});
  const views = state ? folderViews(state) : [];
  const folder = opened === undefined ? undefined : views.find(({ id }) => id === opened) ?? (opened === null ? { id: null, name: noFolder, rows: [], counted: 0 } : undefined);
  const searching = !folder && !!query.trim();
  const all = state ? Object.values(state.supplies) : [];
  const shown = folder?.rows ?? (state && searching ? searchSupplies(state, query) : []);
  const picking = draft?.kind === 'move' ? draft : undefined;
  const counting = draft?.kind === 'count' ? draft : undefined;
  const supply = state && draft && 'id' in draft && (draft.kind === 'supply' || draft.kind === 'remove') ? state.supplies[draft.id] : undefined;
  /** Eingetippte Mengen und die Auswahl bleiben beim Blättern durch die Ordner stehen. */
  const go = (next?: string | null) => {
    const move = () => { tap.change(); setQuery(''); setOpened(next); };
    if (!draft || counting || picking) move(); else leave(move);
  };
  const notes = <WayNotes client={client} online={online} finish={finish} />;
  const editOf = (row: Supply): StockDraft => ({ kind: 'supply', id: row.id, name: row.name, unit: row.unit, folderId: state && folderOf(state, row.folderId) ? row.folderId! : null });
  const fresh = (): StockDraft => ({ kind: 'new', name: '', unit: 'g', folderId: folder?.id ?? null });
  function type(id: string, value: string) {
    if (counting) change({ values: { ...counting.values, [id]: value } });
    else begin({ kind: 'count', values: { [id]: value } });
  }
  /** Ohne Antwort lässt sich nichts anderes öffnen. Dann schließt das Blatt, und die Liste zeigt, was offen ist. */
  const back = (next: StockDraft | null) => () => { if (client.free) client.edit(next); else close(); };
  const buttons = (title: string, cancel: () => void, more?: { destructive?: boolean; idle?: string }) => <WayButtons client={client} online={online} finish={finish} title={title} cancel={cancel} {...more} />;

  function form() {
    if (!state || !draft || (draft.kind !== 'new' && draft.kind !== 'supply' && draft.kind !== 'remove')) return undefined;
    const edited = draft.kind === 'remove' ? supply && editOf(supply) : draft;
    const used = supply ? usedIn(state, supply.id) : [];
    const names = used.map(id => articleName(id)).filter(name => name !== undefined).sort((a, b) => byName({ name: a }, { name: b }));
    return {
      key: draft.kind === 'new' ? 'neu' : draft.id, title: draft.kind === 'new' ? 'Neue Zutat' : supply?.name ?? 'Entfernte Zutat', close, saving,
      bar: draft.kind === 'remove' ? undefined : <WayBar client={client} online={online} finish={finish} />,
      body: (
        <>
          {draft.kind === 'remove' ? null : notes}
          {edited && 'unit' in edited && (supply || edited.kind === 'new') ? (
            <>
              <Field label="Name" value={edited.name} maxLength={stockLimits.name} autoFocus={edited.kind === 'new'} autoCorrect={false} disabled={disabled} onChangeText={name => change({ name })} />
              <UnitChoice unit={edited.unit} disabled={disabled || used.length > 0} choose={unit => change({ unit })} />
              {supply && edited.unit !== supply.unit ? <Banner tone="attention">Zählung und Einkaufsangaben gehen dabei verloren.</Banner> : null}
              <ListGroup dense>
                <ListRow dense title="Ordner" value={folderName(state, edited.folderId)} disabled={disabled} onPress={() => setChoosing(true)} />
                {supply ? <ListRow dense title="Bestand" subtitle={supply.countedAt ? `Gezählt am ${berlinMoment(supply.countedAt)}` : undefined} value={levelText(supply)} /> : null}
                {used.length ? <ListRow dense title={recipeCount(used.length)} subtitle={names.join(', ') || undefined} /> : null}
              </ListGroup>
            </>
          ) : null}
          {supply ? (
            <ListGroup dense>
              <ListRow dense icon="trash" destructive title="Zutat entfernen" subtitle={used.length ? `Steht noch in ${recipeCount(used.length)}` : undefined} chevron={false}
                disabled={disabled || used.length > 0} onPress={() => begin({ kind: 'remove', id: supply.id })} />
            </ListGroup>
          ) : null}
        </>
      ),
    };
  }

  const tools = !state ? undefined : folder ? (
    <View style={styles.tools}>
      <Txt variant="caption" tone="secondary" tabular accessibilityLiveRegion="polite" style={styles.count}>
        {picking ? `${picking.ids.length} ausgewählt` : folder.rows.length ? `${supplyCount(folder.rows.length)} · ${countText(folder)}` : countText(folder)}
      </Txt>
      <View style={styles.actions}>{picking ? pickTools() : (
        <>
          {folder.id ? <IconButton icon="pencil" size="sm" accessibilityLabel="Ordner bearbeiten" disabled={disabled} onPress={guarded(() => begin({ kind: 'folder', id: folder.id!, name: folder.name }))} /> : null}
          {folder.rows.length ? <Button title="Auswählen" size="xs" variant="secondary" disabled={disabled} onPress={guarded(() => begin({ kind: 'move', ids: [] }))} /> : null}
          <Button title="Neue Zutat" icon="plus" size="xs" disabled={disabled} onPress={guarded(() => begin(fresh()))} />
        </>
      )}</View>
    </View>
  ) : (
    <View>
      <View style={styles.line}>
        <Field label="Zutat suchen" placeholder="Suchen" variant="search" size="sm" autoCorrect={false} value={query} style={styles.fill} onChangeText={setQuery} />
        {picking ? null : <Button title="Neue Zutat" icon="plus" size="xs" disabled={disabled} onPress={guarded(() => begin(fresh()))} />}
      </View>
      <View style={styles.line}>
        <Txt variant="caption" tone="secondary" tabular accessibilityLiveRegion="polite" style={styles.fill}>
          {picking ? `${picking.ids.length} ausgewählt` : searching ? `${shown.length} von ${supplyCount(all.length)}` : supplyCount(all.length)}
        </Txt>
        {picking ? pickTools() : searching && shown.length ? <Button title="Auswählen" size="xs" variant="secondary" disabled={disabled} onPress={guarded(() => begin({ kind: 'move', ids: [] }))} /> : null}
      </View>
    </View>
  );
  function pickTools() {
    const ids = shown.map(({ id }) => id), chosen = picking?.ids ?? [], every = ids.length > 0 && ids.every(id => chosen.includes(id));
    return (
      <>
        {ids.length ? (
          <Button title={every ? 'Keine auswählen' : 'Alle auswählen'} size="xs" variant="secondary" disabled={disabled}
            onPress={() => change({ ids: every ? chosen.filter(id => !ids.includes(id)) : [...new Set([...chosen, ...ids])] })} />
        ) : null}
        <Button title="Abbrechen" size="xs" variant="quiet" disabled={saving} onPress={guarded(close)} />
      </>
    );
  }

  const list = (
    <ListGroup dense>
      {shown.map(row => {
        const place = searching && state ? folderName(state, row.folderId) : undefined;
        if (picking) {
          const checked = picking.ids.includes(row.id);
          return (
            <ListRow key={row.id} testID="stock-pick" dense control="checkbox" title={row.name} subtitle={[levelText(row), place].filter(Boolean).join(' · ')} checked={checked} disabled={disabled}
              onPress={() => change({ ids: checked ? picking.ids.filter(id => id !== row.id) : [...picking.ids, row.id] })} />
          );
        }
        return (
          <SupplyRow key={row.id} supply={row} folder={place} value={counting?.values[row.id] ?? ''} selected={supply?.id === row.id} disabled={disabled}
            open={guarded(() => { if (supply?.id !== row.id) begin(editOf(row)); })} type={value => type(row.id, value)} />
        );
      })}
    </ListGroup>
  );
  function overview() {
    if (!state) return <WayLoading failed={!!failure} />;
    const never = state.folders === undefined && all.length > 0;
    const proposal = never ? firstFolders(state) : [];
    if (!all.length && !views.length) return <EmptyState icon="package" title="Noch keine Zutaten" />;
    return (
      <>
        {views.length ? (
          <ListGroup dense>
            {views.map(view => (
              <ListRow key={view.id ?? 'ohne'} testID="stock-folder" dense title={view.name} subtitle={countText(view)} value={view.rows.length ? supplyCount(view.rows.length) : undefined}
                onPress={guarded(() => go(view.id))} />
            ))}
            {never || picking ? null : <ListRow dense icon="plus" title="Ordner anlegen" chevron={false} disabled={disabled} onPress={guarded(() => begin({ kind: 'folder', name: '' }))} />}
          </ListGroup>
        ) : null}
        {never && !picking ? (
          <ListGroup dense title="Zutaten in Ordner legen">
            {proposal.length ? (
              <ListRow dense title="Ordner übernehmen" subtitle={proposal.map(({ name }) => name).join(' · ')} value={`${proposal.length} Ordner`} disabled={disabled}
                onPress={guarded(() => begin({ kind: 'sort', folders: proposal }))} />
            ) : null}
            <ListRow dense icon="plus" title="Eigenen Ordner anlegen" chevron={false} disabled={disabled} onPress={guarded(() => begin({ kind: 'folder', name: '' }))} />
          </ListGroup>
        ) : null}
      </>
    );
  }

  const inSheet = !!draft && (draft.kind === 'folder' || draft.kind === 'removeFolder' || draft.kind === 'sort' || (draft.kind === 'move' && draft.folderId !== undefined));
  const masked = draft?.kind === 'new' || draft?.kind === 'supply' || draft?.kind === 'remove';
  const footer = counting && client.changes.length ? <WayBar client={client} online={online} finish={finish} />
    : picking ? <Bar hint={picking.ids.length ? supplyCount(picking.ids.length) : 'Zutaten auswählen'} title="Verschieben" disabled={disabled || !picking.ids.length} saving={saving} save={() => setChoosing(true)} />
    : page.back;
  /** Verschieben braucht nur Zutaten, die noch nicht dort liegen. */
  const moving = picking && (choosing || picking.folderId !== undefined);
  const stopMoving = () => { setChoosing(false); if (client.free) change({ folderId: undefined }); else close(); };
  const chosenFolder = draft?.kind === 'folder' || draft?.kind === 'removeFolder' ? views.find(({ id }) => id === draft.id) : undefined;
  return (
    <>
      <SplitPage page={{ ...page, back: footer }} title={folder?.name ?? 'Lager'} form={form()} tools={tools} onBack={folder ? () => go() : page.up}>
        {inSheet || masked ? null : notes}
        {folder || searching ? shown.length ? list : searching
          ? <EmptyState icon="search" title="Keine Zutat gefunden" action={{ label: 'Alle Ordner zeigen', onPress: () => setQuery('') }} />
          : <EmptyState icon="package" title="Noch nichts in diesem Ordner" /> : overview()}
      </SplitPage>
      {state && choosing && draft && (draft.kind === 'new' || draft.kind === 'supply') ? (
        <Sheet visible title="Ordner" onClose={() => setChoosing(false)}>
          <FolderChoice state={state} chosen={draft.folderId} disabled={disabled} choose={folderId => { change({ folderId }); setChoosing(false); }} />
        </Sheet>
      ) : null}
      {state && moving ? (
        <Sheet visible title={`${supplyCount(picking.ids.length)} verschieben`} dismissible={!saving} onClose={stopMoving} footer={buttons('Verschieben', stopMoving, { idle: 'Ordner auswählen' })}>
          {notes}
          <FolderChoice state={state} chosen={picking.folderId} disabled={disabled} choose={folderId => { change({ folderId }); setChoosing(false); }} />
        </Sheet>
      ) : null}
      {draft?.kind === 'remove' && supply ? (
        <Sheet visible title={`„${supply.name}“ entfernen?`} description="Zählung und Einkaufsangaben werden gelöscht." dismissible={!saving} onClose={back(editOf(supply))}
          footer={buttons('Entfernen', back(editOf(supply)), { destructive: true })}>
          {notes}
        </Sheet>
      ) : null}
      {draft?.kind === 'folder' && !asking ? (
        <Sheet key="folder" visible title={draft.id ? 'Ordner bearbeiten' : 'Neuer Ordner'} dismissible={!saving} onClose={close} footer={buttons('Speichern', close, { idle: draft.id ? undefined : 'Name eingeben' })}>
          {notes}
          <Field label="Name" value={draft.name} maxLength={stockLimits.folder} autoFocus={!draft.id} autoCorrect={false} disabled={disabled} onChangeText={name => change({ name })} />
          {draft.id ? (
            <Button title="Ordner löschen" size="sm" variant="secondary" destructive disabled={disabled} style={styles.start} onPress={() => { const { id } = draft; if (id) begin({ kind: 'removeFolder', id }); }} />
          ) : null}
        </Sheet>
      ) : null}
      {draft?.kind === 'removeFolder' && chosenFolder ? (
        <Sheet key="removeFolder" visible title={`„${chosenFolder.name}“ löschen?`} dismissible={!saving} onClose={back(null)} footer={buttons('Löschen', back(null), { destructive: true })}
          description={chosenFolder.rows.length ? `${supplyCount(chosenFolder.rows.length)} ${chosenFolder.rows.length === 1 ? 'liegt' : 'liegen'} danach unter „${noFolder}“.` : undefined}>
          {notes}
        </Sheet>
      ) : null}
      {draft?.kind === 'sort' ? (
        <Sheet visible title="Ordner übernehmen" dismissible={!saving} onClose={back(null)} footer={buttons('Ordner übernehmen', back(null))}>
          {notes}
          <ListGroup dense>{draft.folders.map(({ name, ids }) => <ListRow key={name} dense title={name} value={supplyCount(ids.length)} />)}</ListGroup>
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xs, minHeight: 44 },
  count: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, minHeight: 44 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  fill: { flex: 1, minWidth: 0 },
  label: { gap: 6 },
  start: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 52, paddingRight: space.sm },
  selected: { backgroundColor: color.accentSoft },
  open: { flex: 1, minWidth: 0, minHeight: 52, justifyContent: 'center', paddingLeft: space.md, paddingVertical: space.xxs },
  amount: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { width: 84, textAlign: 'right' },
  // Feste Breite, damit alle Felder an derselben Kante stehen.
  unit: { width: 36 },
});
