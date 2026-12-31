// Reiter „Rezeptur“ am Artikel. Er gehört zum Lager und speichert für sich, unabhängig von „Infos“.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { byName } from '../../../../packages/shift/sort';
import { sheetSettled } from './cafe-fresh';
import { folderName, savedRecipe, searchSupplies, stockLimits, unitNames, type RecipeEdit } from './cafe-stock';
import { AmountInput, FolderChoice, UnitChoice, type StockWay } from './cafe-stock-view';
import { useWay } from './cafe-way';
import { WayButtons, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import { Button, Field, IconButton, ListGroup, ListRow, Sheet, Txt, space } from './design/index';

type Props = { client: StockWay } & Pick<PageProps, 'online' | 'finish'>;

/** Zutaten von A bis Z, neue am Ende. Die Eingabe beginnt mit der ersten Änderung. */
export function RecipeForm({ client, productId, online, finish }: Props & { productId: string }) {
  const { state, draft, failure } = useWay(client);
  const mine = draft?.kind === 'recipe' && draft.productId === productId ? draft : undefined;
  const notes = mine?.fresh && client.free ? null : <WayNotes client={client} online={online} finish={finish} />;
  if (!state) return <>{notes}<WayLoading failed={!!failure} /></>;
  const disabled = !client.free;
  const supply = (id: string) => state.supplies[id] ?? { name: 'Gelöschte Zutat', unit: 'g' as const };
  const rows = mine?.rows ?? savedRecipe(state, productId).sort((a, b) => byName(supply(a.id), supply(b.id)));
  const change = (patch: Partial<RecipeEdit>) => {
    if (mine) client.change(patch);
    else client.edit({ kind: 'recipe', productId, rows, ...patch });
  };
  return (
    <>
      {notes}
      {rows.length ? (
        <ListGroup dense>
          {rows.map(({ id, amount }) => {
            const { name, unit } = supply(id);
            return (
              <View key={id} testID="recipe-row" style={styles.row}>
                <Txt variant="callout" weight="semibold" style={styles.fill}>{name}</Txt>
                <AmountInput label={`${name}, Menge in ${unitNames[unit]}`} unit={unit} value={amount} digits={stockLimits.recipe} disabled={disabled}
                  change={text => change({ rows: rows.map(row => row.id === id ? { id, amount: text } : row) })} />
                <IconButton icon="x" size="sm" accessibilityLabel={`${name} aus der Rezeptur nehmen`} disabled={disabled}
                  onPress={() => { if (sheetSettled()) change({ rows: rows.filter(row => row.id !== id) }); }} />
              </View>
            );
          })}
        </ListGroup>
      ) : <Txt variant="callout" tone="secondary">Noch keine Zutaten</Txt>}
      <Button title="Zutat hinzufügen" icon="plus" size="sm" variant="secondary" disabled={disabled} style={styles.start} onPress={() => { if (sheetSettled()) change({ adding: '' }); }} />
    </>
  );
}

/** Zutat suchen oder neu anlegen. Das Blatt liegt neben der Seite, damit es beim Drehen offen bleibt. */
export function IngredientSheet({ client, online, finish }: Props) {
  const { state, draft, saving, pending } = useWay(client);
  /** Befehl ohne Antwort, für den das Blatt geschlossen wurde. Der Hinweis dazu steht dann in der Rezeptur. */
  const [left, leave] = useState<string>();
  if (!state || draft?.kind !== 'recipe' || draft.adding === undefined || (pending && !saving && pending.key === left)) return null;
  const { rows, adding, fresh } = draft;
  const disabled = !client.free;
  const change = (patch: Partial<RecipeEdit>) => client.change(patch);
  const close = () => { if (pending) leave(pending.key); else change({ adding: undefined, fresh: undefined }); };
  if (fresh) {
    const back = () => { if (pending) leave(pending.key); else change({ fresh: undefined }); };
    const set = (patch: Partial<typeof fresh>) => change({ fresh: { ...fresh, ...patch } });
    return (
      <Sheet visible title="Neue Zutat" dismissible={!saving} onClose={close}
        footer={<WayButtons key="fresh" client={client} online={online} finish={finish} title="Anlegen" cancel={back} />}>
        <WayNotes client={client} online={online} finish={finish} />
        <Field label="Name" value={fresh.name} maxLength={stockLimits.name} autoCorrect={false} disabled={disabled} onChangeText={name => set({ name })} />
        <UnitChoice unit={fresh.unit} disabled={disabled} choose={unit => set({ unit })} />
        {state.folders?.length ? (
          <View style={styles.label}>
            <Txt variant="callout" weight="semibold" tone="secondary">Ordner</Txt>
            <FolderChoice state={state} chosen={fresh.folderId} disabled={disabled} choose={folderId => set({ folderId })} />
          </View>
        ) : null}
      </Sheet>
    );
  }
  const query = adding.trim();
  const found = searchSupplies(state, query);
  const hits = found.filter(({ id }) => !rows.some(row => row.id === id));
  const known = found.some(({ name }) => name.toLocaleLowerCase('de') === query.toLocaleLowerCase('de'));
  return (
    <Sheet visible title="Zutat hinzufügen" onClose={close}>
      <Field label="Zutat suchen" placeholder="Suchen oder neu anlegen" variant="search" size="sm" autoCorrect={false} autoFocus value={adding} onChangeText={text => change({ adding: text })} />
      {hits.length || (query && !known) ? (
        <ListGroup dense>
          {hits.map(({ id, name, folderId }) => (
            <ListRow key={id} testID="ingredient" dense title={name} value={state.folders?.length ? folderName(state, folderId) : undefined} chevron={false}
              onPress={() => change({ rows: [...rows, { id, amount: '' }], adding: undefined })} />
          ))}
          {query && !known ? (
            <ListRow key="neu" dense icon="plus" title={`„${query}“ neu anlegen`} chevron={false} onPress={() => change({ fresh: { name: query, unit: 'g', folderId: null } })} />
          ) : null}
        </ListGroup>
      ) : <Txt variant="callout" tone="secondary">{found.length ? 'Steht schon in der Rezeptur' : 'Noch keine Zutaten im Lager'}</Txt>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, minHeight: 52, paddingLeft: space.md, paddingRight: space.xxs },
  fill: { flex: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
  label: { gap: 6 },
});
