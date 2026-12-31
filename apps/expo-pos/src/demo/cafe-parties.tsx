import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Board, Line, SharedTable, ShiftClient, TableParty } from '../../../../packages/shift/live';
import { lineKey, optionQuote } from '../../../../packages/shift/order-options';
import { allPartiesFinished, partyFinished, partyLabel, partyTickets, tableParties } from '../../../../packages/shift/parties';
import {
  Banner, Button, Chip, Icon, ListGroup, ListRow, PressableScale, Sheet, Stepper, Txt,
  color, formatCents, radius, space,
} from './design/index';
import { sidePanel, touchTarget } from './cafe-density';
import { look } from './cafe-layout';
import { rows } from './cafe-rows';
import { maxQuantity, openFor, payable } from './shared-order';

type Props = { table: SharedTable; board: Board; client: ShiftClient; party: TableParty; disabled: boolean };
export const guests = (n: number) => n === 1 ? '1 Gast' : n + ' Gäste';
const price = (n: number | null) => n === null ? 'Prüfen' : formatCents(n);

function groupState({ table, board, party, client }: Props) {
  const tickets = partyTickets(table, party.id);
  const draft = client.getDraft(table, party.id);
  const finished = partyFinished(party);
  const open = finished ? 0 : openFor(tickets.flatMap(t => t.lines), board.products);
  const state = party.testReceipt ? 'Bezahlt' : party.closed ? 'Abgeschlossen'
    : draft.length ? 'Entwurf' : payable(table, party.id) ? 'Kassieren'
    : tickets.some(t => t.status === 'ready') ? 'Bereit' : tickets.length ? 'Gesendet' : 'Leer';
  return { open, state, finished };
}

/** Eine Gruppe je Reiter, erst ab zwei Gruppen. */
export function PartyBar(props: Props & { choose: (id: string) => void }) {
  const { table, party, choose } = props;
  const parties = tableParties(table);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  return (
    <View style={look.row}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.groups}
        contentContainerStyle={{ gap: 6, paddingVertical: 2, paddingHorizontal: 1 }}>
        {parties.map(p => {
          const selected = party.id === p.id;
          const { open, state, finished } = groupState({ ...props, party: p });
          const name = partyLabel(table, p.id);
          const detail = selected ? color.accentText : finished ? color.positiveText : color.inkSecondary;
          return (
            <PressableScale key={p.id} accessibilityRole="tab" aria-selected={selected}
              accessibilityState={{ selected }} haptic="select"
              accessibilityLabel={[name, guests(p.guests), state, price(open) + ' offen'].join(', ')}
              style={({ pressed }) => [styles.group, selected && styles.active, pressed && { opacity: 0.8 }]}
              onLayout={event => {
                if (selected) scroll.current?.scrollTo({ x: Math.max(0, event.nativeEvent.layout.x - 4), animated: false });
              }}
              onPress={() => choose(p.id)}>
              <View style={styles.row}>
                <Txt weight="bold" variant="caption" color={detail} style={styles.name}>{name}</Txt>
                <View style={[look.row, { alignItems: 'center', gap: 2 }]}>
                  <Icon name="users" size={12} color={detail} />
                  <Txt variant="caption" color={detail} weight="semibold" style={rows.micro}>{p.guests}</Txt>
                </View>
              </View>
              <View style={styles.row}>
                <Txt variant="caption" color={detail} style={rows.micro}>{state}</Txt>
                {finished ? <Icon name="check-circle" size={13} color={detail} />
                  : <Txt variant="caption" weight="bold" tabular color={detail} style={rows.micro}>{price(open)}</Txt>}
              </View>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Knopf im Kopf der Seitenspalte, sonst der stille Knopf der Zeile. */
const capsuleLook = (capsule: boolean) => capsule ? { variant: 'tonal', style: styles.capsule } as const : { variant: 'quiet' } as const;

/** Gästezahl des Tisches oder der gewählten Gruppe. Ohne `ask` steht sie nur da. Das Blatt dazu gehört wie jedes neben die Ansicht. */
export function GuestCount({ count, disabled, short = false, capsule = false, ask }: {
  count: number; disabled: boolean; ask?: () => void;
  /** Nur Symbol und Zahl, für die schmale Spalte. */
  short?: boolean;
  /** Ruhige Kapsel im Kopf der Seitenspalte. */
  capsule?: boolean;
}) {
  if (!ask) return <Txt variant="callout" weight="semibold" tabular style={styles.count}>{guests(count)}</Txt>;
  return (
    <Button testID="guest-count" title={short ? String(count) : guests(count)} accessibilityLabel={`${guests(count)}, Gästezahl ändern`} icon="users" size="xs" {...capsuleLook(capsule)}
      disabled={disabled} onPress={ask} />
  );
}

/** Ein Tipp auf die neue Zahl genügt. `asked`: die Zahl beim Öffnen. */
export function GuestSheet({ asked, count, max, disabled, change, close }: {
  asked: number; count: number; max: number; disabled: boolean; change: (count: number) => void; close: () => void;
}) {
  return (
    <Sheet visible title="Wie viele Gäste?" onClose={close}>
      {asked !== count ? <Banner tone="attention">Gästezahl geändert. Bitte schließen und neu prüfen.</Banner> : (
        <View style={styles.numbers} accessibilityRole="radiogroup">
          {Array.from({ length: Math.max(max, count) }, (_, index) => index + 1).map(n => (
            <Chip key={n} label={String(n)} accessibilityLabel={guests(n)} selected={n === count} disabled={disabled || n > max} style={styles.number}
              onPress={() => { close(); if (n !== count) change(n); }} />
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** Knopf zum Blatt „Neue Gruppe“, solange Plätze frei sind oder sich die gewählte Gruppe teilen lässt. `capsule`: kurz und als Kapsel für die Seitenspalte. */
export function PartyAdd({ table, party, disabled, capsule = false, open }: Pick<Props, 'table' | 'party' | 'disabled'> & { capsule?: boolean; open: () => void }) {
  if (allPartiesFinished(table) || (table.guests >= table.seats && (partyFinished(party) || party.guests <= 1))) return null;
  return <Button testID="party-add" title={capsule ? 'Gruppe' : 'Gruppe hinzufügen'} accessibilityLabel="Gruppe hinzufügen" icon="plus" size="xs" {...capsuleLook(capsule)}
    disabled={disabled} onPress={open} />;
}

/** `version`: der Tischstand beim Öffnen, auch beim Abschließen einer Gruppe. */
export function NewParty({ table, party, disabled, client, version, close }: Props & { version: number; close: () => void }) {
  const spare = table.seats - table.guests;
  const canSplit = !partyFinished(party) && party.guests > 1;
  const [split, setSplit] = useState(canSplit);
  const [count, setCount] = useState(canSplit ? Math.floor(party.guests / 2) : Math.min(2, spare));
  const max = split ? party.guests - 1 : spare;
  const stale = version !== table.version;
  const locked = disabled || stale || count < 1 || count > max;
  const name = partyLabel(table, party.id);
  const next = 'Gruppe ' + (tableParties(table).length + 1);
  return (
    <Sheet visible title="Neue Gruppe" onClose={close}
      footer={<Button title="Gruppe anlegen" disabled={locked} onPress={async () => {
        if (locked) return;
        if (await client.send(table, split ? { kind: 'splitParty', partyId: party.id, guests: count }
          : { kind: 'addParty', guests: count })) close();
      }} />}>
      {stale ? <Banner tone="attention">Tisch geändert. Bitte schließen und neu prüfen.</Banner> : (
        <>
          <ListGroup title="Gäste zuordnen">
            {canSplit ? <ListRow title="Gruppe aufteilen" subtitle={name + ' · ' + guests(party.guests)}
              control="radio" checked={split} onPress={() => { setSplit(true); setCount(Math.floor(party.guests / 2)); }} /> : null}
            {spare > 0 ? <ListRow title="Gäste hinzufügen" subtitle={spare === 1 ? '1 freier Platz' : spare + ' freie Plätze'}
              control="radio" checked={!split} onPress={() => { setSplit(false); setCount(Math.min(2, spare)); }} /> : null}
          </ListGroup>
          <View style={look.between}>
            <Txt variant="headline">{next}</Txt>
            <Stepper value={count} min={1} max={max} accessibilityLabel="Gäste der neuen Gruppe"
              onIncrement={() => setCount(Math.min(max, count + 1))} onDecrement={() => setCount(Math.max(1, count - 1))} />
          </View>
          <Txt>{split ? name + ' · ' + guests(party.guests - count) + '   /   ' : ''}{next} · {guests(count)}</Txt>
          <Txt tone="secondary">Insgesamt {guests(table.guests + (split ? 0 : count))}. Bisherige Positionen bleiben bei ihrer Gruppe.</Txt>
        </>
      )}
    </Sheet>
  );
}

export function CloseParty({ table, party, client, disabled, version, close }: Props & { version: number; close: () => void }) {
  const locked = disabled || table.version !== version;
  return (
    <Sheet visible title={partyLabel(table, party.id) + ' abschließen?'}
      onClose={close} description="Diese Gruppe hat nichts bestellt. Es entsteht kein Beleg."
      footer={<Button title="Ohne Bestellung abschließen" disabled={locked} onPress={async () => {
        if (locked || client.getDraft(table, party.id).length) return;
        if (await client.send(table, { kind: 'closeParty', partyId: party.id })) close();
      }} />}>
      {version !== table.version ? <Banner tone="attention">Tisch geändert. Bitte neu prüfen.</Banner>
        : <Txt>Für diese Gruppe kannst du danach keine Bestellung mehr aufnehmen.</Txt>}
    </Sheet>
  );
}

export function MoveDraft({ board, table, client, party, disabled, source, close }: Props & {
  source: { index: number; line: Line; version: number; revision?: number }; close: () => void;
}) {
  const { index, line } = source;
  const others = tableParties(table).filter(p => !partyFinished(p) && p.id !== party.id);
  const [targetId, select] = useState(others.length === 1 ? others[0].id : undefined);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');
  const target = others.find(p => p.id === targetId);
  const current = client.getDraft(table, party.id)[index];
  const product = board.products.find(p => p.id === line.productId);
  const quote = product && optionQuote(product, line.options);
  const match = target && client.getDraft(table, target.id).find(l => lineKey(l) === lineKey(line));
  const full = (match?.quantity ?? 0) + quantity > maxQuantity;
  const stale = !current || lineKey(current) !== lineKey(line) || line.quantity !== current.quantity
    || table.version !== source.version || board.catalogRevision !== source.revision;
  const locked = disabled || stale || full || !quote || !target;
  const from = partyLabel(table, party.id);
  return (
    <Sheet visible title="Position verschieben" onClose={close}
      description={[from, product?.name, ...(quote?.labels ?? []), line.note].filter(Boolean).join(' · ')}
      footer={<Button title="Verschieben" disabled={locked} onPress={() => {
        if (locked || !target) return;
        if (client.moveDraft(table, party.id, target.id, index, quantity)) close();
        else setError('Verschieben fehlgeschlagen. Bitte beide Entwürfe prüfen.');
      }} />}>
      <View style={look.between}>
        <Txt variant="headline">{quantity} von {line.quantity}</Txt>
        <Stepper value={quantity} min={1} max={line.quantity} accessibilityLabel="Menge verschieben"
          onIncrement={() => setQuantity(Math.min(line.quantity, quantity + 1))}
          onDecrement={() => setQuantity(Math.max(1, quantity - 1))} />
      </View>
      <ListGroup title="Zielgruppe">
        {others.map(p => <ListRow key={p.id} title={partyLabel(table, p.id)} value={guests(p.guests)}
          control="radio" checked={p.id === targetId} onPress={() => { select(p.id); setError(''); }} />)}
      </ListGroup>
      {quote && target ? <Txt variant="headline">{from} → {partyLabel(table, target.id)} · {price(quantity * quote.cents)}</Txt> : null}
      {stale || !quote ? <Banner tone="attention">Bestellung geändert. Bitte schließen und neu prüfen.</Banner>
        : full ? <Banner tone="attention">Die Zielgruppe hätte mehr als {maxQuantity} Stück dieser Auswahl.</Banner>
        : error ? <Banner tone="attention">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.xs },
  name: { lineHeight: 17 },
  // So breit wie die Gruppen darin. Danach wird gewischt.
  groups: { flexGrow: 0, flexShrink: 1 },
  group: { minWidth: 140, maxWidth: 240, minHeight: touchTarget, justifyContent: 'center', gap: 1, paddingVertical: 4,
    paddingHorizontal: space.xs, borderRadius: radius.sm + 2, borderWidth: 1, borderColor: color.hairlineStrong, backgroundColor: color.surface },
  // So weit eingerückt wie der Text im Knopf, der sonst hier steht.
  count: { paddingHorizontal: space.xs + 2 },
  // 34 hoch, mit `hitSlop` mindestens 44. Links am Symbol 2 weniger, damit der Inhalt mittig wirkt.
  capsule: { minHeight: sidePanel.head, paddingLeft: space.sm - 2, paddingRight: space.sm, borderRadius: radius.full },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: 6 },
  number: { minWidth: 56 },
  active: { backgroundColor: color.accentSoft, borderColor: color.brand },
});
