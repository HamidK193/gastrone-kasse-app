// Steuerart in der Artikelmaske: die Zeile „Steuer“, ihr Blatt und die Auswahl, bei der ein Milchgetränk keines mehr ist.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { groupTax, ratesOn, taxKinds, type ServiceRates, type TaxKind } from '../../../../packages/shift/tax';
import { rateName } from './cafe-cash';
import { touchTarget } from './cafe-density';
import { sheetSettled, useFreshView } from './cafe-fresh';
import { chooseTax, marksOf, taxOf, toggleMark, type Editing } from './cafe-menu';
import type { MenuClient, MenuSnapshot } from './cafe-menu-client';
import { markGroups, markOf, taxName } from './cafe-tax';
import { Chip, ListGroup, ListRow, Sheet, Txt, space } from './design/index';
import { berlinParts } from './time';

type Shown = { snapshot: MenuSnapshot & { editing: Editing } };

/** Sätze von heute. Fehlen sie für diesen Tag, steht nur die Steuerart da. */
const today = (kind: TaxKind) => ratesOn(kind, berlinParts(new Date(Date.now()).toISOString()).date);
const name = (rate: number) => rateName(rate).replace(' ', '\u00a0');
/** „19 %“ oder „19 / 7 %“, bricht nie mittendrin um. */
const short = ({ inhouse, takeaway }: ServiceRates) => inhouse === takeaway ? name(inhouse) : `${name(inhouse).replace('\u00a0%', '')}\u00a0/\u00a0${name(takeaway)}`;
const long = ({ inhouse, takeaway }: ServiceRates) => inhouse === takeaway ? name(inhouse) : `hier ${name(inhouse)}, mitnehmen ${name(takeaway)}`;
const labelled = (kind: TaxKind, rates: (known: ServiceRates) => string, between = ' · ') => {
  const known = today(kind);
  return known ? taxName[kind] + between + rates(known) : taxName[kind];
};
/** Steuerart der gewählten Warengruppe. Ohne Warengruppe steht sie noch nicht fest. */
function ofGroup({ menu, editing }: Shown['snapshot']): TaxKind | undefined {
  const group = menu?.profile.groups.find(({ id }) => id === editing.draft.groupId);
  return group && groupTax(group);
}

export function TaxRow({ snapshot, disabled, open }: Shown & { disabled: boolean; open: () => void }) {
  const kind = taxOf(snapshot.editing) ?? ofGroup(snapshot);
  return (
    <ListRow testID="article-tax" dense title="Steuer" value={kind ? labelled(kind, short) : 'Wie Kategorie'} disabled={disabled}
      accessibilityLabel={`Steuer, ${kind ? labelled(kind, long, ', ') : 'wie Kategorie'}`} onPress={open} />
  );
}

/** Steht nur bei „Milchgetränk“: die Bedingung und die Auswahl, bei der trotzdem der Satz für Getränke gilt. */
export function MilkNote({ client, snapshot: { editing }, disabled }: Shown & { client: MenuClient; disabled: boolean }) {
  if (taxOf(editing) !== 'milchgetraenk') return null;
  const groups = editing.item ? markGroups(editing.item) : [];
  const marks = marksOf(editing), rates = today('getraenk');
  return (
    <View style={styles.note}>
      <Txt variant="caption" tone="secondary">Nur mit mindestens 75 % Kuhmilch im fertigen Getränk.</Txt>
      {groups.length ? <Txt variant="callout" weight="semibold" accessibilityRole="header">Mit dieser Auswahl {rates ? short(rates) : 'wie Getränk'}</Txt> : null}
      {groups.map(group => (
        <View key={group.id} style={styles.group}>
          {groups.length > 1 ? <Txt variant="caption" tone="secondary">{group.name}</Txt> : null}
          <View testID="no-milk" style={styles.options}>
            {group.options.map(option => {
              const mark = markOf(group, option);
              return (
                <Chip key={option.id} role="checkbox" label={option.name} selected={marks.includes(mark)} disabled={disabled} style={styles.option}
                  onPress={() => { if (sheetSettled()) client.change(toggleMark(editing, mark)); }} />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Blatt zur Steuer. Es liegt wie das zur Warengruppe neben der Seite. */
export function TaxSheet({ client, snapshot, close }: Shown & { client: MenuClient; close: () => void }) {
  const fresh = useFreshView();
  const { editing } = snapshot, chosen = taxOf(editing), group = ofGroup(snapshot);
  const choices = [{ tax: null, title: 'Wie Kategorie', detail: group && labelled(group, short) },
    ...taxKinds.map(tax => { const rates = today(tax); return { tax, title: taxName[tax], detail: rates ? long(rates) : undefined }; })];
  return (
    <Sheet visible title="Steuer" onClose={close}>
      <ListGroup dense>
        {choices.map(({ tax, title, detail }) => (
          <ListRow key={title} testID={'tax-' + (tax ?? 'kategorie')} dense control="radio" title={title} subtitle={detail} checked={tax === chosen}
            onPress={() => { if (fresh()) return; client.change(chooseTax(editing, tax)); close(); }} />
        ))}
      </ListGroup>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { gap: space.xs, paddingHorizontal: space.sm },
  group: { gap: space.xxs },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  option: { minHeight: touchTarget, maxWidth: '100%' },
});
