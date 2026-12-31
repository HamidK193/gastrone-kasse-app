// Editors of the administration view: product group, product and its extra/size groups.
// Each is a sheet; saving goes through the versioned, audited catalog commands in the model.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import type { ProductGroup } from './catalog-admin';
import { countLabel } from './duty';
import { centsFromInput, euro, Product } from './model';
import { modifiersFor, notePresetsFor, type ModifierGroup } from './modifiers';
import { PhotoActions } from './photo-picker';
import { canManageArticlePhotos, photoRightMessage, usePhotos } from './photo-store';
import { ProductTile } from './product-tile';
import {
  Banner,
  Button,
  Checkbox,
  Field,
  IconButton,
  ListGroup,
  ListRow,
  Sheet,
  haptic,
  space,
  Txt,
  useLayoutMetrics,
} from './design/index';

export const moneyInput = (v: number) => `${Math.floor(v / 100)},${String(v % 100).padStart(2, '0')}`;
export const groupsLabel = { food: 'Essen', drinks: 'Getränke', other: 'Sonstiges' } as const;
const message = (e: unknown) => (e as Error).message;

function EditorFooter({ save, onSave, onCancel }: { save: string; onSave: () => void; onCancel: () => void }) {
  return (
    <>
      <Button title={save} onPress={onSave} />
      <Button title="Abbrechen" variant="secondary" onPress={onCancel} />
    </>
  );
}

type MoneyFieldProps = { label: string; value: string; onChangeText: (v: string) => void };

function MoneyField({ label, value, onChangeText }: MoneyFieldProps) {
  return (
    <Field
      label={label}
      value={value}
      onChangeText={onChangeText}
      keyboardType="decimal-pad"
      maxLength={9}
      tabular
      autoCorrect={false}
    />
  );
}

export function GroupEditor({
  group,
  onCancel,
  onSaved,
}: {
  group?: ProductGroup;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { session, act } = useDemo();
  const [name, setName] = useState(group?.name ?? '');
  const [superGroup, setSuper] = useState(group?.superGroup ?? '');
  const [revenueGroup, setRevenue] = useState<ProductGroup['revenueGroup']>(group?.revenueGroup ?? 'food');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [key] = useState(`group:${group?.id ?? 'new'}:${group?.version ?? 0}:${session!.next}`);
  const save = () => {
    try {
      act({
        type: 'saveProductGroup',
        groupId: group?.id,
        values: { name, superGroup, revenueGroup },
        expectedVersion: group?.version ?? 0,
        key,
        reason,
      });
      onSaved();
    } catch (e) {
      setError(message(e));
    }
  };
  return (
    <Sheet
      visible
      onClose={onCancel}
      title={group ? 'Warengruppe ändern' : 'Warengruppe anlegen'}
      footer={<EditorFooter save="Warengruppe speichern" onSave={save} onCancel={onCancel} />}
    >
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Oberwarengruppe" value={superGroup} onChangeText={setSuper} />
      <ListGroup
        title="Umsatzgruppe"
        footer="Gilt für künftige Bestellungen. Offene und historische Positionen bleiben unverändert."
      >
        {(['food', 'drinks', 'other'] as const).map(id => (
          <ListRow
            key={id}
            title={groupsLabel[id]}
            control="radio"
            checked={id === revenueGroup}
            onPress={() => setRevenue(id)}
          />
        ))}
      </ListGroup>
      <Field label="Änderungsgrund" value={reason} onChangeText={setReason} hint="Steuer: nach Fachprüfung." />
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

function maxSurcharge(groups: ModifierGroup[]) {
  return groups.reduce(
    (sum, g) =>
      sum +
      [...g.options]
        .sort((a, b) => b.priceCents - a.priceCents)
        .slice(0, g.max)
        .reduce((n, o) => n + o.priceCents, 0),
    0,
  );
}

export function ProductEditor({
  product,
  onCancel,
  onSaved,
}: {
  product?: Product;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { session, act } = useDemo();
  const [name, setName] = useState(product?.name ?? '');
  const [detail, setDetail] = useState(product?.detail ?? '');
  const [price, setPrice] = useState(moneyInput(product?.cents ?? 0));
  const [groupId, setGroupId] = useState(product?.groupId ?? session!.productGroups[0].id);
  const [groups, setGroups] = useState<ModifierGroup[]>(
    () => product ? modifiersFor(product).map(group => ({ ...group, options: group.options.map(option => ({ ...option })) })) : [],
  );
  const [notes, setNotes] = useState(() => product ? [...notePresetsFor(product)] : []);
  const [newNote, setNewNote] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [newGroup, setNewGroup] = useState(false);
  const [groupVersions] = useState(Object.fromEntries(session!.productGroups.map(g => [g.id, g.version])));
  const [key] = useState(`product:${product?.id ?? 'new'}:${product?.version ?? 0}:${session!.next}`);
  // Photos are not part of the versioned product: an existing product's photo changes at once and
  // stays out of the audit log; a new product keeps it here until the product is saved.
  const photos = usePhotos();
  const [pendingPhoto, setPendingPhoto] = useState<string | undefined>(undefined);
  const { wide } = useLayoutMetrics();
  const photo = product ? photos.article(product.id) : pendingPhoto;

  let preview = '';
  try {
    const base = centsFromInput(price);
    preview = groups.length
      ? `Grundpreis ${euro(base)}. Aufpreise pro Portion bis zu ${euro(maxSurcharge(groups))}.`
      : `Grundpreis ${euro(base)}.`;
  } catch {
    preview = '';
  }
  const free = /^0([,.]0{0,2})?$/.test(price.trim());
  const save = () => {
    try {
      if (newNote.trim()) throw new Error('Neue Notiz erst zur Liste hinzufügen oder das Eingabefeld leeren.');
      const next = act({
        type: 'saveProduct',
        productId: product?.id,
        expectedVersion: product?.version ?? 0,
        expectedGroupVersion: groupVersions[groupId],
        values: {
          name,
          detail,
          cents: centsFromInput(price),
          groupId,
          modifierGroups: groups,
          notePresets: notes,
        },
        key,
        reason,
      });
      if (!product && pendingPhoto) {
        const created = next.catalog.find(p => !session!.catalog.some(old => old.id === p.id));
        if (created) photos.set(next, { kind: 'article', id: created.id }, pendingPhoto);
      }
      onSaved();
    } catch (e) {
      setError(message(e));
    }
  };
  const pickedPhoto = (uri: string) => {
    if (product) photos.set(session, { kind: 'article', id: product.id }, uri);
    else if (canManageArticlePhotos(session)) setPendingPhoto(uri);
    else throw new Error(photoRightMessage.article);
    haptic.success();
  };
  const removePhoto = () => {
    if (product) photos.remove(session, { kind: 'article', id: product.id });
    else setPendingPhoto(undefined);
  };
  let previewCents = product?.cents ?? 0;
  try {
    previewCents = centsFromInput(price);
  } catch {
    // The price line below already asks to check the input.
  }
  const previewGroup = session!.productGroups.find(g => g.id === groupId);
  const tilePreview: Product = {
    id: product?.id ?? 'vorschau',
    name: name.trim() || 'Neues Produkt',
    detail,
    cents: previewCents,
    group: previewGroup?.name ?? product?.group ?? '',
    revenueGroup: previewGroup?.revenueGroup ?? product?.revenueGroup ?? 'food',
    modifierGroups: groups,
    notePresets: notes,
  };
  const closeModifier = () => {
    setNewGroup(false);
    setEditing(null);
  };

  return (
    <Sheet
      visible
      onClose={onCancel}
      title={product ? 'Produkt ändern' : 'Produkt anlegen'}
      footer={<EditorFooter save="Produkt speichern" onSave={save} onCancel={onCancel} />}
    >
      <Field label="Produktname" value={name} onChangeText={setName} />
      <Field label="Beschreibung" value={detail} onChangeText={setDetail} />
      <View style={styles.tight}>
        <MoneyField label="Grundpreis in EUR" value={price} onChangeText={setPrice} />
        <Txt variant="caption" tone={preview ? 'secondary' : 'critical'}>
          {preview || 'Preis prüfen, zum Beispiel 3,90.'}
        </Txt>
      </View>
      {free ? (
        <Banner>
          Gesendete Nullpreispositionen lassen sich ausdrücklich kostenlos abschließen. Positive Extras bleiben
          kostenpflichtig. Steuer: nach Fachprüfung.
        </Banner>
      ) : null}

      <View style={styles.section}>
        <Txt variant="title" accessibilityRole="header">
          Foto
        </Txt>
        <View style={[styles.photoArea, wide ? styles.photoAreaWide : null]}>
          {/* Live preview of the order tile; not interactive and hidden from assistive technology. */}
          <View
            style={styles.preview}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
          >
            <ProductTile
              product={tilePreview}
              count={0}
              showCategory={false}
              photoUri={photo}
              onPress={() => undefined}
              onOptions={() => undefined}
            />
          </View>
          <View style={[styles.photoActions, wide ? styles.flex : null]}>
            <PhotoActions shape="article" hasPhoto={!!photo} onPicked={pickedPhoto} onRemove={removePhoto} />
            <Txt variant="caption" tone="secondary">
              {product
                ? 'Gilt sofort und gehört nicht zum Änderungsprotokoll.'
                : 'Wird mit dem Produkt gespeichert.'}
            </Txt>
          </View>
        </View>
      </View>

      <ListGroup title="Warengruppe">
        {session!.productGroups.map(g => (
          <ListRow
            key={g.id}
            title={g.name}
            subtitle={groupsLabel[g.revenueGroup]}
            control="radio"
            checked={groupId === g.id}
            onPress={() => setGroupId(g.id)}
          />
        ))}
      </ListGroup>

      <ListGroup title="Varianten und Extras" footer="Größe, Milch, Toppings und andere Optionen für diesen Artikel.">
        {groups.map((g, i) => (
          <ListRow
            key={g.id}
            title={g.name}
            subtitle={`${g.required ? 'Pflicht' : 'Optional'}, ${g.min} bis ${g.max} wählbar: ${g.options
              .map(o => `${o.name} + ${euro(o.priceCents)}`)
              .join(', ')}`}
            numberOfLines={3}
            onPress={() => {
              setEditing(i);
              setNewGroup(false);
            }}
            trailing={
              <IconButton
                icon="trash"
                accessibilityLabel={`${g.name} entfernen`}
                onPress={() => setGroups(groups.filter((_, index) => index !== i))}
              />
            }
          />
        ))}
        <ListRow
          title="Auswahlgruppe hinzufügen"
          icon="plus"
          chevron={false}
          onPress={() => {
            setEditing(null);
            setNewGroup(true);
          }}
        />
      </ListGroup>

      <View style={styles.section}>
        <Txt variant="title" accessibilityRole="header">
          Notizvorlagen
        </Txt>
        {notes.map((n, i) => (
          <Field
            key={i}
            label={`Vorlage ${i + 1}`}
            value={n}
            onChangeText={v => setNotes(notes.map((old, index) => (index === i ? v : old)))}
            trailing={
              <IconButton
                icon="trash"
                size="sm"
                accessibilityLabel={`Vorlage ${i + 1} entfernen`}
                onPress={() => setNotes(notes.filter((_, index) => index !== i))}
              />
            }
          />
        ))}
        <Field
          label="Neue Notizvorlage"
          value={newNote}
          onChangeText={setNewNote}
          trailing={
            <Button
              title="Hinzufügen"
              variant="quiet"
              size="sm"
              accessibilityLabel="Notizvorlage hinzufügen"
              onPress={() => {
                if (newNote.trim()) {
                  setNotes([...notes, newNote.trim()]);
                  setNewNote('');
                }
              }}
            />
          }
        />
      </View>

      <Field
        label="Änderungsgrund"
        value={reason}
        onChangeText={setReason}
        hint="Preise und Notizen ändern nur künftige Positionen. Steuer: nach Fachprüfung."
      />
      {error ? <Banner tone="critical">{error}</Banner> : null}

      {newGroup || editing !== null ? (
        <ModifierEditor
          key={newGroup ? 'new' : groups[editing!].id}
          group={newGroup ? undefined : groups[editing!]}
          onCancel={closeModifier}
          onSave={g => {
            setGroups(editing === null ? [...groups, g] : groups.map((old, i) => (i === editing ? g : old)));
            closeModifier();
          }}
        />
      ) : null}
    </Sheet>
  );
}

export function ModifierEditor({
  group,
  onCancel,
  onSave,
}: {
  group?: ModifierGroup;
  onCancel: () => void;
  onSave: (g: ModifierGroup) => void;
}) {
  const [name, setName] = useState(group?.name ?? '');
  const [required, setRequired] = useState(group?.required ?? false);
  const [min, setMin] = useState(String(group?.min ?? 0));
  const [max, setMax] = useState(String(group?.max ?? 1));
  const [error, setError] = useState('');
  const [id] = useState(() => group?.id ?? `extra-${Date.now()}`);
  const [nextOption, setNextOption] = useState(1);
  const [options, setOptions] = useState(
    group?.options.map(o => ({ ...o, price: moneyInput(o.priceCents) })) ?? [
      { id: 'option-0', name: '', priceCents: 0, price: '0,00' },
    ],
  );
  const update = (i: number, patch: Partial<(typeof options)[number]>) =>
    setOptions(options.map((old, index) => (index === i ? { ...old, ...patch } : old)));
  const save = () => {
    try {
      if (!name.trim() || !/^\d{1,2}$/.test(min) || !/^\d{1,2}$/.test(max)) {
        throw new Error('Name und ganze Auswahlgrenzen angeben.');
      }
      const values = options.map(o => ({ id: o.id, name: o.name.trim(), priceCents: centsFromInput(o.price) }));
      if (
        values.some(o => !o.name) ||
        Number(min) > Number(max) ||
        Number(max) > options.length ||
        Number(max) < (required ? 1 : 0)
      ) {
        throw new Error('Optionen und Mindest- und Höchstauswahl prüfen.');
      }
      onSave({ id, name: name.trim(), required, min: Number(min), max: Number(max), options: values });
    } catch (e) {
      setError(message(e));
    }
  };
  const addOption = () => {
    let next = nextOption;
    while (options.some(o => o.id === `option-${next}`)) next++;
    setOptions([...options, { id: `option-${next}`, name: '', priceCents: 0, price: '0,00' }]);
    setNextOption(next + 1);
  };

  return (
    <Sheet
      visible
      onClose={onCancel}
      title="Auswahlgruppe"
      footer={<EditorFooter save="Auswahl übernehmen" onSave={save} onCancel={onCancel} />}
    >
      <Field label="Gruppenname" hint="Zum Beispiel Größe, Milch oder Topping" value={name} onChangeText={setName} />
      <Checkbox label="Pflichtauswahl" checked={required} onChange={setRequired} />
      <View style={styles.pair}>
        <View style={styles.flex}>
          <Field label="Mindestens" value={min} onChangeText={setMin} keyboardType="number-pad" tabular />
        </View>
        <View style={styles.flex}>
          <Field label="Höchstens" value={max} onChangeText={setMax} keyboardType="number-pad" tabular />
        </View>
      </View>
      <Txt variant="title" accessibilityRole="header">
        {countLabel(options.length, 'Option', 'Optionen')}
      </Txt>
      {options.map((o, i) => (
        <View key={o.id} style={styles.option}>
          <Field
            label={`Option ${i + 1}`}
            value={o.name}
            onChangeText={v => update(i, { name: v })}
            trailing={
              <IconButton
                icon="trash"
                size="sm"
                accessibilityLabel={`Option ${i + 1} entfernen`}
                onPress={() => setOptions(options.filter((_, index) => index !== i))}
              />
            }
          />
          <MoneyField label="Aufpreis in EUR" value={o.price} onChangeText={v => update(i, { price: v })} />
        </View>
      ))}
      <Button title="Option hinzufügen" icon="plus" variant="secondary" size="md" onPress={addOption} />
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tight: { gap: space.xxs },
  section: { gap: space.sm },
  pair: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  option: { gap: space.xs, paddingTop: space.xs },
  photoArea: { gap: space.sm },
  photoAreaWide: { flexDirection: 'row', alignItems: 'flex-start' },
  // About one grid column on a phone, so the preview shows the real proportions.
  preview: { width: 176, pointerEvents: 'none' },
  photoActions: { gap: space.xs },
});
