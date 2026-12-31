// Einstellungen „Sortiment“, Kategorien verwalten: anlegen, umbenennen, Bar oder Küche, löschen.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { articleCount, articlesIn, groupsOf, type GroupDraft, type GroupStation } from './cafe-groups';
import { useWay, type WayClient } from './cafe-way';
import { SplitPage, WayBar, WayButtons, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import { Button, Field, ListGroup, ListRow, Segmented, Sheet, Txt, space } from './design/index';

export type GroupsWay = WayClient<'kategorien', GroupDraft>;
const stations: GroupStation[] = ['Bar', 'Küche'];

export function GroupsPage({ page, client, onBack }: { page: PageProps; client: GroupsWay; onBack: () => void }) {
  const { online, leave, finish } = page;
  const { state, draft, saving, failure } = useWay(client);
  const [choosing, setChoosing] = useState(false);
  const disabled = !client.free;
  const change = (patch: Partial<GroupDraft>) => client.change(patch);
  const groups = state ? groupsOf(state) : [];
  const group = draft && 'id' in draft ? groups.find(({ id }) => id === draft.id) : undefined;
  const begin = (next: GroupDraft) => leave(() => client.edit(next));
  /** Ohne Antwort lässt sich nichts anderes öffnen. Dann schließt das Blatt, und die Liste zeigt, was offen ist. */
  const back = () => { if (client.free && edited) client.edit(edited); else leave(() => {}); };
  const edited = group && ({ kind: 'edit', id: group.id, name: group.name, station: group.station } as const);
  const notes = <WayNotes client={client} online={online} finish={finish} />;

  function form() {
    if (!state || !draft) return undefined;
    const shown = draft.kind === 'remove' ? edited : draft;
    const held = group ? articlesIn(state, group.id) : 0;
    return {
      key: draft.kind === 'create' ? 'neu' : draft.id, title: group?.name ?? (draft.kind === 'create' ? 'Neue Kategorie' : 'Gelöschte Kategorie'),
      close: () => leave(() => {}), saving, bar: draft.kind === 'remove' ? undefined : <WayBar client={client} online={online} finish={finish} />,
      body: (
        <>
          {draft.kind === 'remove' ? null : notes}
          {shown ? (
            <>
              <Field label="Name" value={shown.name} maxLength={40} autoFocus={shown.kind === 'create'} autoCorrect={false} disabled={disabled} onChangeText={name => change({ name })} />
              <View style={styles.label}>
                <Txt variant="callout" weight="semibold" tone="secondary">Bons gehen an</Txt>
                <Segmented accessibilityLabel="Bons gehen an" options={stations} value={shown.station} disabled={disabled} onChange={station => change({ station })} />
              </View>
            </>
          ) : null}
          {draft.kind === 'create' ? (
            <ListGroup dense>
              <ListRow dense title="Steuer wie" value={groups.find(({ id }) => id === draft.taxLike)?.name ?? 'Auswählen'} disabled={disabled} onPress={() => setChoosing(true)} />
            </ListGroup>
          ) : null}
          {edited ? (
            <ListGroup dense>
              <ListRow dense icon="trash" destructive title="Kategorie löschen" subtitle={held ? `Noch ${articleCount(held)} darin` : undefined} chevron={false}
                disabled={disabled || held > 0 || groups.length === 1} onPress={() => begin({ kind: 'remove', id: edited.id })} />
            </ListGroup>
          ) : null}
        </>
      ),
    };
  }
  return (
    <>
      <SplitPage page={page} title="Kategorien" onBack={onBack} form={form()} tools={state ? (
        <View style={styles.tools}>
          <Txt variant="caption" tone="secondary" tabular style={styles.fill}>{groups.length === 1 ? '1 Kategorie' : `${groups.length} Kategorien`}</Txt>
          <Button title="Neue Kategorie" icon="plus" size="xs" disabled={disabled} onPress={() => begin({ kind: 'create', name: '', station: 'Bar', taxLike: '' })} />
        </View>
      ) : undefined}>
        {draft ? null : notes}
        {state ? (
          <ListGroup dense>
            {groups.map(({ id, name, station }) => (
              <ListRow key={id} dense title={name} subtitle={station} value={articleCount(articlesIn(state, id))} disabled={disabled}
                onPress={() => { if (!draft || !('id' in draft) || draft.id !== id) begin({ kind: 'edit', id, name, station }); }} />
            ))}
          </ListGroup>
        ) : <WayLoading failed={!!failure} />}
      </SplitPage>
      {draft?.kind === 'create' && choosing ? (
        <Sheet visible title="Steuer wie" onClose={() => setChoosing(false)}>
          <ListGroup dense>
            {groups.map(({ id, name }) => (
              <ListRow key={id} dense control="radio" title={name} checked={id === draft.taxLike} onPress={() => { change({ taxLike: id }); setChoosing(false); }} />
            ))}
          </ListGroup>
        </Sheet>
      ) : null}
      {draft?.kind === 'remove' && edited ? (
        <Sheet visible title={`„${edited.name}“ löschen?`} dismissible={!saving} onClose={back}
          footer={<WayButtons client={client} online={online} finish={finish} title="Löschen" destructive cancel={back} />}>
          {notes}
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  fill: { flex: 1, minWidth: 0 },
  label: { gap: 6 },
});
