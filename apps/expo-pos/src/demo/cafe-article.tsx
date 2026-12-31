import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PilotItem, PilotModifier } from '../../../../packages/shift/pilot';
import { byName } from '../../../../packages/shift/sort';
import { ArticlePicture } from './cafe-article-picture';
import {
  addCode, changesOf, listedCodes, offers, priceCents, priceInput, problemsOf, removeCode, type DraftField, type Editing,
} from './cafe-menu';
import type { MenuClient, MenuSnapshot } from './cafe-menu-client';
import { spoken, Unconfirmed } from './cafe-menu-list';
import { sheetSettled } from './cafe-fresh';
import { decide, scanHint } from './cafe-scan';
import { useScan } from './cafe-scan-view';
import { knowsTax } from './cafe-tax';
import { MilkNote, TaxRow } from './cafe-tax-view';
import { photoUrl } from './cafe-transport';
import { Bar } from './cafe-way-view';
import { Banner, Checkbox, Field, haptic, IconButton, ListGroup, ListRow, Sheet, Txt, formatCents, space } from './design/index';

type Props = { client: MenuClient; snapshot: MenuSnapshot & { editing: Editing }; online: boolean; retry: () => void };

const rule = ({ required, min, max }: PilotModifier) =>
  required ? (min > 1 ? `Mindestens ${min}` : 'Pflicht') : max > 1 ? `Bis zu ${max}` : 'Freiwillig';

/** Milch, Größe und Extras zum Nachsehen. Geändert werden sie bis zur nächsten Stufe im Kassen-Web. */
function Choices({ modifierGroups, notePresets }: Pick<PilotItem, 'modifierGroups' | 'notePresets'>) {
  if (!modifierGroups.length && !notePresets.length) return null;
  return (
    <ListGroup dense title="Auswahl" footer="Ändern kannst du die Auswahl im Kassen-Web.">
      {modifierGroups.map(group => (
        <ListRow key={group.id} dense title={group.name} value={rule(group)}
          subtitle={group.options.map(option => option.name + (option.priceCents ? ` +${formatCents(option.priceCents)}` : '')).join(', ')} />
      ))}
      {notePresets.length ? <ListRow dense title="Hinweise" subtitle={notePresets.join(', ')} /> : null}
    </ListGroup>
  );
}

function Conflict({ editing }: { editing: Editing }) {
  if (!editing.conflict) return null;
  return editing.conflict.length ? (
    <Banner tone="attention" title="Inzwischen geändert">
      {editing.conflict.join('. ') + '. Deine Eingabe ist noch da. Prüf sie und speichere erneut.'}
    </Banner>
  ) : (
    <Banner tone="info">Am Sortiment hat inzwischen jemand gespeichert, an diesem Artikel nicht. Speichere einfach noch einmal.</Banner>
  );
}

/** Barcodes des Artikels. Ein Scan füllt die Liste auch ohne Tippen, solange kein anderes Textfeld aktiv ist. */
function Barcodes({ editing, problem, disabled, change }: { editing: Editing; problem?: string; disabled: boolean; change: (patch: Partial<Editing['draft']>) => void }) {
  const [typing, setTyping] = useState(false);
  const [unread, setUnread] = useState(false);
  const codes = listedCodes(editing);
  const { gtins, code = '' } = editing.draft;
  function take(next: string) {
    setTyping(false);
    const digits = next.replace(/\D/g, '');
    if (digits) change(addCode(editing, digits));
  }
  useScan(scan => {
    const { kind } = decide(scan.code, []);
    if (disabled || kind === 'other') haptic.error();
    else haptic.select();
    setUnread(kind === 'other');
    if (!disabled && kind !== 'other') take(scan.code);
  });
  return (
    <View style={styles.close}>
      <Field label="Barcode" value={code} placeholder={codes.length ? 'Weiteren scannen oder eingeben' : 'Scannen oder eingeben'} keyboardType="number-pad"
        tabular autoCorrect={false} autoComplete="off" maxLength={20} disabled={disabled}
        error={typing ? undefined : unread ? scanHint.other : problem} submitBehavior="submit"
        onChangeText={next => { setTyping(true); setUnread(false); change({ gtins, code: next.replace(/\D/g, '') }); }}
        onSubmitEditing={event => take(event.nativeEvent.text)} onBlur={() => take(code)} />
      {codes.map(other => (
        <View key={other} style={styles.code}>
          <Txt variant="callout" tabular selectable style={styles.title}>{other}</Txt>
          <IconButton icon="x" size="sm" accessibilityLabel={`Barcode ${other} entfernen`} disabled={disabled} onPress={() => change(removeCode(editing, other))} />
        </View>
      ))}
    </View>
  );
}

/** Blatt über der Maske. */
export type ArticleSheet = 'group' | 'tax';

/** Maske für einen vorhandenen oder neuen Artikel. Speichern und Hinweis stehen in `SaveBar`. */
export function ArticleForm({ client, snapshot, online, retry, choose }: Props & { choose: (sheet: ArticleSheet) => void }) {
  const { editing, menu, pending, saving, photo } = snapshot;
  const { item, draft, error } = editing;
  const locked = saving || !!pending;
  const problems = menu ? problemsOf(editing, menu) : {};
  const cents = priceCents(draft.price);
  const change = (patch: Partial<typeof draft>) => client.change(patch);
  // Bei einem neuen Artikel ist noch nichts falsch, nur weil es leer ist. Was fehlt, steht neben „Speichern“.
  const at = (field: DraftField) => error?.field === field ? error.message : item || (field === 'price' && draft.price) ? problems[field] : undefined;
  const groupError = at('groupId') ?? at('tax');
  const taxed = !!menu && knowsTax(menu);
  // Der zweite Tipp eines Doppeltipps im Blatt trifft hier die Zeile darunter.
  const open = (sheet: ArticleSheet) => { if (sheetSettled()) choose(sheet); };
  const changes = changesOf(editing);
  const loadPhoto = () => { if (item) void client.loadPhoto(item.id); };
  // Die Adresse mit der Kennung zeigt nach einem Tausch nie das alte Foto. Lädt sie nicht, kommt das Foto wie bei älteren Kassendiensten.
  const stored = draft.photo === undefined && item?.photoId && !photo ? photoUrl(item.photoId) : undefined;
  return (
    <>
      {pending ? <Unconfirmed what={spoken(pending)} saving={saving} online={online} retry={retry} /> : null}
      {editing.stale ? (
        <Banner tone="attention" title="Inzwischen geändert" action={{ label: 'Aktuellen Stand laden', onPress: () => void client.reload() }}>
          {snapshot.failure || 'Lade den aktuellen Stand. Deine Eingabe bleibt erhalten.'}
        </Banner>
      ) : <Conflict editing={editing} />}
      {error && !error.field ? <Banner tone="critical">{error.message}</Banner> : null}
      <Field label="Name" value={draft.name} maxLength={70} autoFocus={!item && !locked} disabled={locked} error={at('name')} onChangeText={name => change({ name })} />
      <View style={styles.pair}>
        <Field label="Preis" value={draft.price} placeholder="0,00" keyboardType="decimal-pad" tabular selectTextOnFocus maxLength={9} style={styles.price}
          disabled={locked} error={at('price')} trailing={<Txt tone="secondary">€</Txt>} onChangeText={price => change({ price })}
          onBlur={() => { if (cents && priceInput(cents) !== draft.price) change({ price: priceInput(cents) }); }} />
        <View style={styles.offer}>
          <Checkbox label="Anbieten" description={cents ? undefined : 'Erst mit Preis möglich'} checked={offers(draft)}
            disabled={locked || !cents} onChange={available => change({ available })} />
        </View>
      </View>
      <View style={styles.close}>
        <ListGroup>
          <ListRow dense title="Warengruppe" value={menu?.profile.groups.find(({ id }) => id === draft.groupId)?.name ?? 'Auswählen'} disabled={locked}
            onPress={() => open('group')} />
          {taxed ? <TaxRow snapshot={snapshot} disabled={locked} open={() => open('tax')} /> : null}
        </ListGroup>
        {groupError ? <Txt variant="callout" tone="critical" accessibilityRole="alert">{groupError}</Txt> : null}
        {taxed ? <MilkNote client={client} snapshot={snapshot} disabled={locked} /> : null}
      </View>
      <Field label="Beschreibung" value={draft.detail} maxLength={200} multiline disabled={locked} error={at('detail')} inputStyle={styles.detail}
        onChangeText={detail => change({ detail: detail.replace(/\s*\n\s*/g, ' ') })} />
      <Barcodes editing={editing} disabled={locked} change={change} problem={error?.field === 'gtins' ? error.message : problems.gtins} />
      <ArticlePicture shown={draft.photo !== undefined ? draft.photo : stored ?? photo?.uri ?? null} stored={stored ? { failed: loadPhoto } : undefined} status={draft.photo === undefined ? photo?.status : undefined}
        disabled={locked} error={at('photo')} reload={loadPhoto}
        change={next => change({ photo: next === null && !item?.hasPhoto ? undefined : next })}
        restore={item?.hasPhoto && draft.photo !== undefined ? () => change({ photo: undefined }) : undefined} />
      {item && changes.length ? (
        <Field label="Grund im Verlauf" value={editing.reason} placeholder={changes.join(', ')} maxLength={200} disabled={locked} error={at('reason')}
          onChangeText={reason => client.explain(reason)} />
      ) : null}
      {item ? <Choices {...item} /> : null}
    </>
  );
}

/** Blatt zur Warengruppe. Es liegt neben der Seite, damit es offen bleibt, wenn die Maske beim Drehen neben die Liste rückt. */
export function GroupSheet({ client, snapshot, close }: Pick<Props, 'client' | 'snapshot'> & { close: () => void }) {
  return (
    <Sheet visible title="Warengruppe" onClose={close}>
      <ListGroup dense>
        {[...snapshot.menu?.profile.groups ?? []].sort(byName).map(({ id, name, station }) => (
          <ListRow key={id} dense control="radio" title={name} value={station} checked={id === snapshot.editing.draft.groupId}
            onPress={() => { client.change({ groupId: id }); close(); }} />
        ))}
      </ListGroup>
    </Sheet>
  );
}

/** Was „Speichern“ bewirkt oder was dafür noch fehlt. */
export function saveHint({ editing, menu, pending, saving }: Props['snapshot'], online: boolean) {
  if (saving) return 'Wird gespeichert …';
  if (pending) return 'Erst die offene Änderung bestätigen';
  if (editing.stale || !menu) return 'Erst den aktuellen Stand laden';
  const changes = changesOf(editing);
  if (editing.item && !changes.length) return 'Noch nichts geändert';
  const missing = Object.values(problemsOf(editing, menu));
  if (missing.length) return missing.join(', ');
  if (!online) return 'Keine Verbindung zur Kasse';
  return editing.item ? changes.join(', ') : priceCents(editing.draft.price) ? 'Bereit zum Speichern' : 'Ohne Preis noch nicht in der Kasse';
}

export function SaveBar({ client, snapshot, online, save }: Omit<Props, 'retry'> & { save: () => void }) {
  return <Bar hint={saveHint(snapshot, online)} disabled={!client.ready || !online} saving={snapshot.saving} save={save} />;
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  price: { width: 138 },
  // Auf Höhe des Eingabefelds, unter dessen Beschriftung.
  offer: { flex: 1, minWidth: 0, minHeight: 48, marginTop: 26, justifyContent: 'center' },
  close: { gap: space.xxs },
  code: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.sm },
  detail: { minHeight: 60, textAlignVertical: 'top' },
  title: { flex: 1, minWidth: 0 },
});
