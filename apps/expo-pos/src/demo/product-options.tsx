// Options for one product: course, required and optional choices, special requests, note, quantity.
// Shift lead and owner also find "Ausverkauft melden" here (long press on a tile opens this form).
// Used by the catalog sheet and by the full-screen route `/product/<id>` (editing from the table).
// The add/replace/remove commands and their checks are the model's; this file only collects input.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Amount,
  Banner,
  Button,
  Chip,
  Field,
  haptic,
  ListGroup,
  ListRow,
  radius,
  space,
  StatusBadge,
  Stepper,
  Txt,
} from './design/index';
import { ArticlePhoto } from './article-photo';
import { euro, pilot } from './model';
import type { Action, Party, Product, Session, Table, Unit } from './model';
import {
  coffeeStandard,
  ModifierGroup,
  ModifierSelection,
  modifiersFor,
  notePresetsFor,
  opensCoffeeOptions,
  orderNote,
  selectionPrice,
} from './modifiers';
import { defaultSelection, draftKey, splitNote } from './order-units';
import {
  impactVersion, ingredientImpact, ingredientSelectionProblem, ingredientVersion, isIngredientBlocked, isMilkIngredient,
  milkIngredients, unavailableMilkChoice, type MilkIngredient,
} from './ingredients';
import { Course, courseLabels, courses, defaultCourse } from './courses';

type Act = (action: Action) => Session;

export interface ProductOptionsArgs {
  session: Session;
  act: Act;
  /** Current cashier clock, including the linked reception demo. */
  at?: string;
  table: Table;
  party: Party;
  product: Product;
  /** Local article photo from the RAM photo store, shown above the price. */
  photoUri?: string;
  /** Own unsent unit that is being changed (replaced atomically by the model). */
  editing?: Unit;
  /** Number of identical units the edited line stands for (shown as a hint). */
  lineCount?: number;
  /** Identifies one opening of the form; a new token resets the input. */
  token: string;
  /** Quantity the form starts with (quantity prefix of the order screen). Default 1. */
  initialCount?: number;
  /** Shift lead and owner: offer "Ausverkauft melden" for a new line. */
  canMarkSoldOut?: boolean;
  /** Called after the model accepted the change. */
  onDone: (result: 'added' | 'saved' | 'removed' | 'soldOut') => void;
}

const MAX_QUANTITY = 12;

type Form = {
  token: string;
  selection: ModifierSelection[];
  presets: string[];
  note: string;
  course: Course;
  count: number;
  showMissing: boolean;
  confirmRemove: boolean;
  error: string;
  // Versions of the preview the person is looking at; a change in between is rejected by the model.
  versions: { table: number; product: number; ingredients: string };
  manageMilk?: boolean;
  milkPreview?: { id: MilkIngredient; blocked: boolean; version: string; impact: string; names: string[] };
};

function initialForm(args: ProductOptionsArgs): Form {
  const { product, editing, table, token, initialCount = 1, session, at = new Date().toISOString() } = args;
  const note = splitNote(product, editing?.note);
  const defaults = (pilot || opensCoffeeOptions(product)) ? modifiersFor(product).flatMap(group => {
    const option = coffeeStandard(group);
    const choice = option && { groupId: group.id, optionId: option.id };
    return choice && !isIngredientBlocked(session, choice, at) ? [choice] : [];
  }) : defaultSelection(product);
  return {
    token,
    selection: editing ? (editing.modifiers ?? []).map(({ groupId, optionId }) => ({ groupId, optionId })) : defaults,
    presets: note.presets,
    note: note.free,
    course: editing?.course ?? defaultCourse(product),
    count: Math.min(MAX_QUANTITY, Math.max(1, initialCount)),
    showMissing: false,
    confirmRemove: false,
    error: '',
    versions: { table: table.version, product: product.version ?? 1, ingredients: ingredientVersion(session, at) },
  };
}

type Guard = { busy: string | null };

const EMPTY = { body: null, footer: null };

/**
 * Form state and commands. Returns the scrollable body and the pinned footer, so one Sheet can
 * switch between the order and the options without presenting a second modal. A new `token`
 * starts a fresh form; `null` renders nothing.
 */
export function useProductOptions(args: ProductOptionsArgs | null): {
  body: React.ReactNode;
  footer: React.ReactNode;
} {
  const [form, setForm] = useState<Form | null>(() => (args ? initialForm(args) : null));
  // Blocks a second submit of the same form before the next render (double tap).
  const [guard] = useState<Guard>(() => ({ busy: null }));
  if (args && form?.token !== args.token) {
    setForm(initialForm(args));
    return EMPTY;
  }
  if (!args || !form) return EMPTY;
  const update = (patch: Partial<Form>) =>
    setForm(current => (current ? { ...current, ...patch } : current));
  return renderOptions(args, form, update, guard);
}

function renderOptions(
  args: ProductOptionsArgs,
  form: Form,
  update: (patch: Partial<Form>) => void,
  guard: Guard,
) {
  const { session, act, table, party, product, photoUri, editing, lineCount = 1, canMarkSoldOut, onDone, at = new Date().toISOString() } = args;
  const { selection, presets, note, course, count, showMissing, confirmRemove, error, versions } = form;
  const coffee = opensCoffeeOptions(product);
  const compact = !!pilot || coffee;
  const groups = modifiersFor(product).filter(group => group.max > 0);
  const orderedGroups = coffee ? [...groups].sort((a, b) => Number(b.id === 'size') - Number(a.id === 'size')) : groups;
  const usesMilk = product.revenueGroup === 'drinks' && groups.some(group => group.id === 'milk');
  const milkVersion = ingredientVersion(session, at);
  const staleMilk = usesMilk && versions.ingredients !== milkVersion;
  const noRequiredMilk = usesMilk && unavailableMilkChoice(session, product, at);
  const blockedChoice = ingredientSelectionProblem(session, product, selection, at);
  const milkBlocked = (groupId: string, optionId: string) => usesMilk && isIngredientBlocked(session, { groupId, optionId }, at);
  const missing = groups.filter(group =>
    selection.filter(s => s.groupId === group.id).length < Math.max(group.min, group.required ? 1 : 0));
  let cents = product.cents;
  let selectionError = '';
  try {
    cents = selectionPrice(product, selection).cents;
  } catch (e) {
    selectionError = (e as Error).message;
  }
  let noteError = '';
  try {
    orderNote(product, presets, note);
  } catch (e) {
    noteError = (e as Error).message;
  }
  const formError = error || (showMissing && missing.length === 0 ? selectionError : '');

  const run = (command: () => void, result: 'added' | 'saved' | 'removed' | 'soldOut') => {
    if (guard.busy === form.token) return;
    guard.busy = form.token;
    try {
      command();
      onDone(result);
    } catch (e) {
      guard.busy = null;
      update({ confirmRemove: false, error: (e as Error).message });
      haptic.error();
    }
  };

  const save = () => {
    if (selectionError || noteError || blockedChoice || noRequiredMilk || staleMilk) {
      update({ showMissing: true });
      haptic.error();
      return;
    }
    run(() => act({
      type: 'add', tableId: table.id, partyId: party.id, productId: product.id,
      expectedProductVersion: versions.product, expectedVersion: versions.table,
      ...(usesMilk && args.at ? { expectedIngredientVersion: versions.ingredients } : {}), large: false, ginger: false,
      note, selection, notePresets: presets, quantity: count, course, replaceUnitId: editing?.id,
      key: draftKey(session, { ...table, version: versions.table }),
    }), editing ? 'saved' : 'added');
  };

  const remove = () => {
    if (!editing) return;
    run(() => act({ type: 'remove', tableId: table.id, unitId: editing.id, expectedVersion: versions.table }),
      'removed');
  };

  const toggle = (group: ModifierGroup, optionId: string) => {
    if (milkBlocked(group.id, optionId)) return;
    const selected = selection.some(s => s.groupId === group.id && s.optionId === optionId);
    const keepOthers = (s: ModifierSelection) => group.max !== 1 || s.groupId !== group.id;
    if (selected && group.max === 1 && (group.required || group.min > 0 || (compact && coffeeStandard(group)))) return;
    update({
      error: '',
      selection: selected
        ? selection.filter(s => s.groupId !== group.id || s.optionId !== optionId)
        : [...selection.filter(keepOthers), { groupId: group.id, optionId }],
    });
  };

  const markSoldOut = () =>
    run(() => act({
      type: 'setSoldOut', productId: product.id, soldOut: true,
      key: ['soldOut', session.id, product.id, session.next].join(':'),
    }), 'soldOut');

  if (form.manageMilk && canMarkSoldOut) {
    const preview = form.milkPreview;
    const confirmMilk = () => {
      if (!preview) return;
      try {
        const next = act({
          type: 'setIngredientAvailability', ingredient: preview.id, blocked: preview.blocked,
          expectedVersion: preview.version, expectedImpact: preview.impact,
          key: [session.id, 'ingredient', preview.id, preview.version, preview.blocked].join(':'),
        });
        update({ manageMilk: false, milkPreview: undefined, error: '', versions: { ...versions, ingredients: ingredientVersion(next, at) } });
        haptic.success();
      } catch (e) {
        update({ milkPreview: undefined, error: (e as Error).message });
        haptic.error();
      }
    };
    return {
      body: <View style={styles.body}>
        {error ? <Banner tone="critical">{error}</Banner> : null}
        {preview ? (
          <View style={styles.group}>
            {preview.blocked ? (
              <Txt variant="callout" tone="secondary">
                {`${milkIngredients[preview.id]} wird für diese Getränke bis 05:00 Uhr (Berlin) gesperrt. Du kannst sie vorher freigeben.`}
              </Txt>
            ) : null}
            <ListGroup title="Betroffene Getränke">
              {preview.names.map((name, index) => <ListRow key={index} title={name} />)}
            </ListGroup>
          </View>
        ) : (
          <ListGroup title="Milchverfügbarkeit">
            {Object.entries(milkIngredients).flatMap(([id, name]) => {
              if (!isMilkIngredient(id)) return [];
              const impact = ingredientImpact(session.catalog, id);
              if (!impact.length) return [];
              const blocked = isIngredientBlocked(session, { groupId: 'milk', optionId: id }, at);
              return <ListRow key={id} title={name} value={blocked ? 'Gesperrt' : 'Verfügbar'}
                onPress={() => update({ error: '', milkPreview: {
                  id, blocked: !blocked, version: milkVersion, impact: impactVersion(impact), names: impact.map(item => item.name),
                } })} />;
            })}
          </ListGroup>
        )}
      </View>,
      footer: preview ? (
        <View style={styles.confirmActions}>
          <Button title="Zurück" variant="secondary" size="md" style={styles.confirmBack}
            onPress={() => update({ milkPreview: undefined })} />
          <Button title={`${milkIngredients[preview.id]} ${preview.blocked ? 'sperren' : 'freigeben'}`}
            variant={preview.blocked ? 'danger' : 'primary'} size="md" style={styles.confirmMilk} onPress={confirmMilk} />
        </View>
      ) : <Button title="Zurück zur Auswahl" variant="secondary" onPress={() => update({ manageMilk: false, error: '' })} />,
    };
  }

  const togglePreset = (text: string) =>
    update({ presets: presets.includes(text) ? presets.filter(p => p !== text) : [...presets, text] });

  const coursePicker = (
    <View style={styles.group}>
      <Txt variant="headline" accessibilityRole="header">Gang</Txt>
      <View style={styles.courses} accessibilityRole="radiogroup" accessibilityLabel="Gang">
        {courses.map(value => (
          <Chip
            key={value}
            label={courseLabels[value]}
            selected={course === value}
            onPress={() => update({ course: value, error: '' })}
          />
        ))}
      </View>
    </View>
  );
  const wishes = notePresetsFor(product);
  const body = (
    <View style={styles.body}>
      {!coffee && photoUri ? <ArticlePhoto uri={photoUri} style={styles.photo} /> : null}
      {!coffee ? <Amount cents={product.cents} variant="headline" tone="secondary" /> : null}
      {editing && lineCount > 1 ? (
        <Txt variant="callout" tone="secondary">{`Gilt für 1 von ${lineCount} gleichen Portionen.`}</Txt>
      ) : null}
      {formError ? (
        <Banner tone="critical" title="Nicht gespeichert">{formError}</Banner>
      ) : null}
      {staleMilk ? (
        <Banner tone="attention" title="Verfügbarkeit geändert" action={{
          label: 'Verfügbarkeit neu prüfen',
          onPress: () => update({ versions: { ...versions, ingredients: milkVersion }, error: '' }),
        }}>Prüfe deine Milchwahl. Die bisherige Auswahl bleibt erhalten.</Banner>
      ) : null}
      {noRequiredMilk ? <Banner tone="critical">Keine Pflicht-Milchauswahl verfügbar. Wähle ein anderes Getränk oder warte auf Freigabe.</Banner>
        : blockedChoice ? <Banner tone="attention">{blockedChoice}</Banner> : null}
      {!compact ? coursePicker : null}
      {orderedGroups.map(group => (
        <OptionGroup
          key={group.id}
          group={group}
          selection={selection}
          missing={showMissing ? missing.includes(group) : false}
          compact={compact}
          isBlocked={optionId => milkBlocked(group.id, optionId)}
          onManage={usesMilk && compact && canMarkSoldOut && !editing && group.id === 'milk'
            ? () => update({ manageMilk: true, milkPreview: undefined, error: '' }) : undefined}
          onToggle={optionId => toggle(group, optionId)}
        />
      ))}
      {compact && wishes.length > 0 ? (
        <View style={styles.group}>
          <Txt variant="headline" accessibilityRole="header">Sonderwünsche</Txt>
          <View style={styles.courses}>
            {wishes.map(text => (
              <Chip key={text} label={text} role="checkbox" selected={presets.includes(text)}
                onPress={() => togglePreset(text)} style={styles.choice} />
            ))}
          </View>
        </View>
      ) : wishes.length > 0 ? (
        <ListGroup title="Sonderwünsche" aside={<Txt variant="callout" tone="secondary">Optional</Txt>}>
          {wishes.map(text => (
            <ListRow
              key={text}
              title={text}
              control="checkbox"
              checked={presets.includes(text)}
              onPress={() => togglePreset(text)}
            />
          ))}
        </ListGroup>
      ) : null}
      <Field
        label="Notiz für die Zubereitung"
        value={note}
        onChangeText={value => update({ note: value, error: '' })}
        placeholder="Optional"
        error={noteError || null}
      />
      {compact ? coursePicker : null}
      <ListGroup>
        <ListRow
          title="Menge"
          trailing={
            <Stepper
              value={count}
              min={1}
              max={MAX_QUANTITY}
              onIncrement={() => update({ count: Math.min(MAX_QUANTITY, count + 1) })}
              onDecrement={() => update({ count: Math.max(1, count - 1) })}
              accessibilityLabel={`Menge ${product.name}`}
            />
          }
        />
      </ListGroup>
      {canMarkSoldOut && !editing ? (
        <ListGroup separatorInset={60}>
          <ListRow
            icon="x-circle"
            title="Ausverkauft melden"
            subtitle="Gilt bis zum Ende des Geschäftstags."
            chevron={false}
            onPress={markSoldOut}
          />
        </ListGroup>
      ) : null}
    </View>
  );

  const total = (
    <View style={styles.total} accessible accessibilityLabel={`Summe ${count} mal ${product.name}`}>
      <Txt variant="callout" tone="secondary">{count === 1 ? 'Summe' : `${count} Portionen`}</Txt>
      <Amount cents={cents * count} variant="headline" />
    </View>
  );

  const footer = confirmRemove && editing ? (
    <>
      <Txt variant="callout" tone="secondary">{`1 × ${product.name} wird aus dem Entwurf entfernt.`}</Txt>
      <View style={styles.actions}>
        <Button title="Abbrechen" variant="secondary" size="md" onPress={() => update({ confirmRemove: false })}
          style={styles.grow} />
        <Button title="Entfernen" variant="danger" size="md" onPress={remove} style={styles.grow} />
      </View>
    </>
  ) : (
    <>
      <View style={styles.actions}>
        {total}
        <Button
          title={editing ? 'Änderung speichern' : 'Hinzufügen'}
          icon={editing ? 'check' : 'plus'}
          haptic={editing ? 'tap' : 'select'}
          accessibilityLabel={`${editing ? 'Änderung speichern' : 'Hinzufügen'}, ${count} mal ${product.name}`}
          onPress={save}
          disabled={!!blockedChoice || noRequiredMilk || staleMilk}
          style={styles.grow}
        />
      </View>
      {editing ? (
        <Button title="Entfernen" variant="quiet" destructive size="sm" icon="trash"
          accessibilityLabel={`${product.name} entfernen`} onPress={() => update({ confirmRemove: true })} />
      ) : null}
    </>
  );

  return { body, footer };
}

/** Quiet aside of an optional group; names the limit only when it actually limits. */
const optionalHint = (group: ModifierGroup) =>
  group.max > 1 && group.max < group.options.length ? `Optional, bis ${group.max}` : 'Optional';

function OptionGroup({ group, selection, missing, compact, isBlocked, onManage, onToggle }: {
  group: ModifierGroup;
  selection: ModifierSelection[];
  missing: boolean;
  compact: boolean;
  isBlocked: (optionId: string) => boolean;
  onManage?: () => void;
  onToggle: (optionId: string) => void;
}) {
  const required = group.required || group.min > 0;
  const chosen = selection.filter(s => s.groupId === group.id).length;
  if (compact) {
    const single = group.max === 1 && (required || !!coffeeStandard(group));
    return (
      <View style={styles.group}>
        <View style={styles.optionHeading}>
          <Txt variant="headline" accessibilityRole="header">{group.name}</Txt>
          {onManage ? <Button title="Milchverfügbarkeit" variant="quiet" size="sm" onPress={onManage} /> : null}
        </View>
        <View style={styles.courses} accessibilityRole={single ? 'radiogroup' : undefined}
          accessibilityLabel={group.name}>
          {group.options.map(option => {
            const checked = selection.some(s => s.groupId === group.id && s.optionId === option.id);
            const blocked = isBlocked(option.id);
            const label = blocked ? `${option.name} gesperrt` : option.priceCents > 0 ? `${option.name} +${euro(option.priceCents)}` : option.name;
            return (
              <Chip key={option.id} label={label} role={single ? 'radio' : 'checkbox'}
                selected={checked} disabled={blocked || (!checked && group.max > 1 && chosen >= group.max)}
                onPress={() => onToggle(option.id)} style={styles.choice} />
            );
          })}
        </View>
        {missing ? (
          <Txt variant="callout" tone="critical" accessibilityLiveRegion="polite">
            {`${group.name}: bitte eine Auswahl treffen.`}
          </Txt>
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.group}>
      <ListGroup
        title={group.name}
        aside={required
          ? <StatusBadge label="Pflicht" tone={missing ? 'critical' : 'attention'} size="sm" />
          : <Txt variant="callout" tone="secondary">{optionalHint(group)}</Txt>}
      >
        {group.options.map(option => {
          const checked = selection.some(s => s.groupId === group.id && s.optionId === option.id);
          return (
            <ListRow
              key={option.id}
              title={option.name}
              subtitle={isBlocked(option.id) ? 'Gesperrt' : undefined}
              control={group.max === 1 ? 'radio' : 'checkbox'}
              checked={checked}
              disabled={isBlocked(option.id) || (!checked && group.max > 1 && chosen >= group.max)}
              onPress={() => onToggle(option.id)}
              trailing={option.priceCents > 0
                ? (
                  <Amount cents={option.priceCents} signed variant="callout" tone="secondary"
                    weight="regular" />
                )
                : <Txt variant="callout" tone="secondary">inkl.</Txt>}
            />
          );
        })}
      </ListGroup>
      {missing ? (
        <Txt variant="callout" tone="critical" accessibilityLiveRegion="polite">
          {`${group.name}: bitte eine Auswahl treffen.`}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  optionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  // Same 4:3 crop as picked, capped so the choices stay in view on a wide dialog.
  photo: { width: '100%', aspectRatio: 4 / 3, maxHeight: 240, borderRadius: radius.lg, borderCurve: 'continuous' },
  group: { gap: space.xs },
  courses: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingVertical: space.xxs },
  choice: { maxWidth: '100%' },
  total: { flexShrink: 0, minWidth: 88, gap: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  confirmActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  confirmBack: { paddingHorizontal: space.sm },
  confirmMilk: { flexGrow: 1, minWidth: 168, paddingHorizontal: space.sm },
  grow: { flex: 1 },
});
