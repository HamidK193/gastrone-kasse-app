import React from 'react';
import { View } from 'react-native';
import type { Line, OrderOption, Product } from '../../../../packages/shift/live';
import { defaultOptions, optionQuote, variantLabel, type OrderItem } from '../../../../packages/shift/order-options';
import { Banner, Button, Chip, Field, ListGroup, ListRow, Sheet, Txt, color, formatCents, space } from './design/index';
import { sheetPhoto } from './cafe-density';
import { Photo, photoOf } from './cafe-photo';
import { configureLine, maxQuantity } from './shared-order';

export type Selection = {
  itemId: string;
  productId?: string;
  options: OrderOption[];
  original?: Line;
  note: string;
};

/** Eine bestehende Zeile (`original`) behält ihre Wahl, nur ein neuer Artikel beginnt mit der Vorauswahl. `product`: Die Größe steht schon fest. */
export function startSelection(item: OrderItem, original?: Line, product = item.products.length === 1 ? item.products[0] : undefined): Selection {
  return {
    itemId: item.id,
    productId: original?.productId ?? product?.id,
    options: original ? original.options ?? [] : product ? defaultOptions(product) : [],
    note: original?.note ?? '',
    original,
  };
}

export function configurable(item: OrderItem) {
  return item.products.length > 1 || !!item.products[0].modifierGroups?.length || !!item.products[0].notePresets?.length;
}

/** Die Größe oder eine Pflichtauswahl ohne Vorauswahl fehlt. Alles andere geht mit einem Tipp in die Bestellung. */
export const asksFirst = ({ products }: OrderItem) => products.length > 1 || !optionQuote(products[0], defaultOptions(products[0]));

/** Die Zeile, die ein Tipp oder ein Scan anlegt: ein Stück mit der Vorauswahl. */
export function quickLine(product: Product): Line {
  const options = sorted(defaultOptions(product));
  return { productId: product.id, quantity: 1, ...(options.length ? { options } : {}) };
}

/**
 * Nach einem Wechsel der Größe bleibt alles Gewählte, auch was es dort nicht gibt: Beim Zurückwechseln ist es wieder da.
 * Die Vorauswahl füllt nur Fragen, die neu dazukommen. Gibt es die gewählte Milch dort nicht, muss jemand neu wählen.
 */
function resized(selection: Selection, before: Product | undefined, next: Product) {
  const answered = new Set([...selection.options.map(option => option.groupId), ...(before?.modifierGroups ?? []).map(group => group.id)]);
  return [...selection.options, ...defaultOptions(next).filter(option => !answered.has(option.groupId))];
}

function available(product: Product, options: OrderOption[]) {
  return options.filter(({ groupId, optionId }) =>
    product.modifierGroups?.some(group => group.id === groupId && group.options.some(o => o.id === optionId)));
}

function sorted(options: OrderOption[]) {
  const compare = (a: string, b: string) => a < b ? -1 : a === b ? 0 : 1;
  return [...options].sort((a, b) => compare(a.groupId, b.groupId) || compare(a.optionId, b.optionId));
}

type Props = {
  groupName?: string;
  item: OrderItem; selection: Selection; lines: Line[]; disabled: boolean;
  onChange: (selection: Selection) => void; onCancel: () => void; onApply: (line: Line) => void;
  limit?: number; noteLabel?: string;
  /** Mit Foto neben dem Namen, wenn es eins gibt. */
  photos?: boolean;
};

export function OptionsSheet({
  item, selection, lines, disabled, onChange, onCancel, onApply, groupName, limit = maxQuantity, noteLabel = 'Notiz für den Bon', photos,
}: Props) {
  const { original, productId } = selection;
  const product = item.products.find(p => p.id === productId);
  const options = product ? sorted(available(product, selection.options)) : [];
  const quote = product && optionQuote(product, options);
  const quantity = original?.quantity ?? 1;
  const note = selection.note.normalize('NFC').trim();
  const line = product && { productId: product.id, quantity, ...(note ? { note } : {}), ...(options.length ? { options } : {}) };
  const full = !!line && !configureLine(lines, line, original, limit);
  const size = item.products.length > 1;
  const missing = !product ? ['Größe'] : (product.modifierGroups ?? [])
    .filter(group => options.filter(o => o.groupId === group.id).length < Math.max(group.min, group.required ? 1 : 0)).map(group => group.name);
  const ask = missing.length ? `Bitte ${missing.join(', ').replace(/, ([^,]*)$/, ' und $1')} wählen.` : 'Bitte Auswahl prüfen.';
  const apply = original ? 'Änderungen übernehmen' : 'Hinzufügen';
  const photo = photos ? product?.photo ?? photoOf(item) : undefined;
  return (
    <Sheet visible title={item.name} onClose={onCancel} lead={photo ? <Photo photo={photo} side={sheetPhoto} testID="option-photo" /> : undefined}
      description={[groupName, original ? `Auswahl für ${quantity} Stück ändern` : undefined].filter(Boolean).join(' · ') || undefined}
      footer={<>
        {disabled ? <Banner tone="attention">Verbindung oder laufenden Vorgang prüfen.</Banner>
          : full ? <Banner tone="attention">Höchstens {limit} Stück je Auswahl. Bitte Menge prüfen.</Banner>
          : !quote ? <Txt variant="caption" weight="semibold" color={color.attentionText}>{ask}</Txt> : null}
        <Button title={apply} size="md" badge={quote ? formatCents(quantity * quote.cents) : undefined}
          accessibilityLabel={apply} accessibilityHint={quote ? `Zusammen ${formatCents(quantity * quote.cents)}` : ask}
          disabled={disabled || full || !quote} onPress={() => {
            if (line && quote && !disabled && !full) onApply(line);
          }} />
        <Button title="Abbrechen" variant="quiet" size="sm" onPress={onCancel} />
      </>}>
      {size ? (
        <ListGroup dense title="Größe" aside="Pflicht">
          {item.products.map(p => (
            <ListRow key={p.id} dense title={variantLabel(item, p)} value={formatCents(p.cents)}
              control="radio" checked={p.id === productId} disabled={disabled} haptic="select"
              onPress={() => onChange({ ...selection, productId: p.id, options: resized(selection, product, p) })} />
          ))}
        </ListGroup>
      ) : null}
      {selection.options.length > options.length ? <Banner tone="attention">Frühere Optionen sind nicht mehr verfügbar. Bitte Auswahl prüfen.</Banner> : null}
      {product?.modifierGroups?.map(group => {
        const picked = options.filter(o => o.groupId === group.id);
        const min = Math.max(group.min, group.required ? 1 : 0);
        const single = group.max === 1;
        const hint = single ? min ? 'Pflicht' : 'Optional' : min ? `${min}–${group.max} wählen` : `Bis zu ${group.max}`;
        return (
          <ListGroup key={group.id} dense title={group.name} aside={hint}>
            {group.options.map(option => {
              const selected = picked.some(o => o.optionId === option.id);
              const extra = option.priceCents;
              return (
                <ListRow key={option.id} dense title={option.name} value={extra === 0 ? undefined : (extra > 0 ? '+' : '−') + formatCents(Math.abs(extra))}
                  control={single && min ? 'radio' : 'checkbox'} checked={selected} haptic="select"
                  disabled={disabled || (!single && !selected && picked.length >= group.max)}
                  onPress={() => {
                    if (single && min && selected) return;
                    const rest = options.filter(o => o.groupId !== group.id || (!single && o.optionId !== option.id));
                    if (!selected) rest.push({ groupId: group.id, optionId: option.id });
                    onChange({ ...selection, options: rest });
                  }} />
              );
            })}
          </ListGroup>
        );
      })}
      {product ? (
        <View style={{ gap: space.sm }}>
          <Field label={noteLabel} value={selection.note} maxLength={100} disabled={disabled}
            placeholder="Optional" hint={`${selection.note.length} von 100 Zeichen`}
            onChangeText={value => onChange({ ...selection, note: value.replace(/\p{Cc}/gu, ' ') })} />
          {product.notePresets?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm }}>
              {product.notePresets.map(preset => {
                const parts = note.split(', ').filter(Boolean);
                const picked = parts.includes(preset);
                const next = (picked ? parts.filter(part => part !== preset) : [...parts, preset]).join(', ');
                return <Chip key={preset} role="checkbox" size="sm" label={preset} selected={picked} disabled={disabled || next.length > 100}
                  onPress={() => onChange({ ...selection, note: next })} />;
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}
