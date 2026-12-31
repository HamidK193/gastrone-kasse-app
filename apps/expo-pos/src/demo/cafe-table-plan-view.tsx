// Einstellungen „Tische“: Plan je Bereich. Tisch antippen, dann den neuen Platz antippen. „Speichern“ übernimmt den ganzen Plan.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSettled } from './cafe-fresh';
import {
  addTables, changeArea, gridOf, inArea, moveTo, nextNumber, planAreas, planDraft, planLimits, seatsOf, shortLabel, tableLabel, widthOf,
  type Place, type PlanArea, type PlanDraft,
} from './cafe-table-plan';
import { useWay, type WayClient } from './cafe-way';
import { FormHead, WayBar, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import { Button, Field, PressableScale, Segmented, Sheet, Stepper, Txt, color, haptic, pressScale, radius, space, useLayoutMetrics } from './design/index';
import { SharedFrame } from './shared-frame';

export type PlanWay = WayClient<'tische', PlanDraft>;
const cell = { min: 56, max: 130, height: 56, gap: 6 };
const tables = (count: number) => count === 1 ? '1 Tisch' : `${count} Tische`;
const seats = (count: number) => count === 1 ? '1 Platz' : `${count} Plätze`;
const amount = (value: number, label: string, change: (value: number) => void, max: number, disabled: boolean) => (
  <View style={styles.amount}>
    <Txt variant="callout" weight="semibold" style={styles.fill}>{label}</Txt>
    <Stepper accessibilityLabel={label} size="sm" value={value} min={1} max={max} disabled={disabled} onIncrement={() => change(value + 1)} onDecrement={() => change(value - 1)} />
  </View>
);

type GridProps = { places: Place[]; area: PlanArea; picked?: string; disabled: boolean; pick: (key?: string) => void; move: (row: number, col: number) => void };
/** Die Spalten füllen die Fläche. Freie Plätze lassen sich erst antippen, wenn ein Tisch gewählt ist, dann steht rechts immer eine Spalte frei. */
export function PlanGrid({ places, area, picked, disabled, pick, move }: GridProps) {
  const [room, setRoom] = useState(0);
  const cols = Math.min(planLimits.cols, Math.max(widthOf(places, area), Math.ceil((room + cell.gap) / (cell.max + cell.gap))));
  const rows = gridOf(places, area, cols, picked ? 1 : 0);
  const width = Math.min(cell.max, Math.max(cell.min, Math.floor((room - cell.gap * (cols - 1)) / cols)));
  const [large, line] = [Math.floor(width / 14), Math.floor(width / 7)];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.plan}
      onLayout={({ nativeEvent }) => setRoom(Math.floor(nativeEvent.layout.width) - 2 * space.xs)}>
      {rows.map((places, row) => (
        <View key={row} style={styles.row}>
          {places.map((place, col) => {
            if (!place) return picked ? (
              <PressableScale key={col} testID="plan-free" accessibilityLabel={`Freier Platz, Reihe ${row + 1}, Platz ${col + 1}`} accessibilityHint="Setzt den Tisch hierhin"
                disabled={disabled} scaleTo={pressScale.tile} style={[styles.cell, styles.target, { width }]} onPress={() => move(row, col)} />
            ) : <View key={col} style={[styles.cell, styles.free, { width }]} />;
            const selected = place.key === picked;
            const label = shortLabel(place.label);
            return (
              <PressableScale key={col} testID="plan-table" accessibilityLabel={`${place.label || 'Tisch ohne Namen'}, ${seats(place.seats)}, Reihe ${row + 1}, Platz ${col + 1}`}
                accessibilityState={{ selected, disabled }} disabled={disabled} scaleTo={pressScale.tile} style={[styles.cell, styles.table, selected && styles.picked, { width }]}
                onPress={() => pick(selected ? undefined : place.key)}>
                <Txt variant={label.length > large ? 'caption' : 'headline'} weight="semibold" align="center" tabular numberOfLines={label.length > line ? 2 : 1} maxFontSizeMultiplier={1.2}
                  style={label.length > large ? styles.long : undefined}>{label}</Txt>
                <Txt variant="caption" tone="secondary" align="center" tabular numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.seats}>{`${place.seats} Pl.`}</Txt>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

function PlaceForm({ place, disabled, change, setArea, remove }: {
  place: Place; disabled: boolean; change: (patch: Partial<Place>) => void; setArea: (area: PlanArea) => void; remove: () => void;
}) {
  return (
    <>
      <Field label="Name oder Nummer" value={place.label} maxLength={planLimits.label} autoCorrect={false} disabled={disabled} onChangeText={label => change({ label })}
        onBlur={() => { const label = tableLabel(place.label); if (label !== place.label) change({ label }); }} />
      {amount(place.seats, 'Plätze', next => change({ seats: next }), planLimits.seats, disabled)}
      <Segmented accessibilityLabel="Bereich" options={planAreas} value={place.area} disabled={disabled} onChange={setArea} />
      <Button title="Tisch entfernen" size="sm" variant="secondary" destructive disabled={disabled} style={styles.start} onPress={remove} />
    </>
  );
}

export function TablePlanPage({ page: { frame, done, online, beside, up, back, finish }, client }: { page: PageProps; client: PlanWay }) {
  const { width } = useLayoutMetrics();
  const { state, draft, failure } = useWay(client);
  const [area, showArea] = useState<PlanArea>('Restaurant');
  const [picked, setPicked] = useState<string>();
  const [sheet, setSheet] = useState<'place' | 'many'>();
  /** Nach jeder Wahl und jedem Wechsel eines Blatts zählt der zweite Tipp eines Doppeltipps nicht. */
  const tap = useSettled();
  const pick = (key?: string) => { tap.change(); setPicked(key); };
  const open = (next?: 'place' | 'many') => { tap.change(); setSheet(next); };
  const guarded = (act: () => void) => () => { if (tap.settled()) act(); };
  const [many, setMany] = useState({ count: 5, seats: 4, first: '' });
  const frameProps = { ...frame, done, title: 'Tische', onBack: up };
  const notes = <WayNotes client={client} online={online} finish={finish} />;
  if (!state) return <SharedFrame {...frameProps} footer={back}>{notes}<WayLoading failed={!!failure} /></SharedFrame>;
  const { leaving } = state;
  const { places } = draft ?? planDraft(state);
  const place = places.find(({ key }) => key === picked);
  const disabled = !client.free;
  // Die Eingabe beginnt mit der ersten Änderung.
  const put = (next: Place[]) => {
    if (draft) client.change({ places: next });
    else client.edit({ places: next });
  };
  const change = (patch: Partial<Place>) => put(places.map(other => other === place ? { ...other, ...patch } : other));
  function add(count: number, options: { seats: number; first?: number }) {
    const next = addTables(places, area, { ...options, count, leaving });
    put(next);
    haptic.success();
    return next.slice(places.length);
  }
  function remove() {
    put(places.filter(other => other !== place));
    pick();
    open();
  }
  const form = place ? (
    <PlaceForm key={place.key} place={place} disabled={disabled} change={change} remove={guarded(remove)}
      setArea={next => { put(changeArea(places, place.key, next)); showArea(next); }} />
  ) : null;
  const first = Number(many.first) || nextNumber(places, area, leaving);
  const planned = sheet === 'many' ? addTables(places, area, { count: many.count, seats: many.seats, first, leaving }).slice(places.length) : [];
  const changed = client.changes.length > 0;
  const strip = place && !beside ? (
    <View style={styles.strip}>
      <View style={styles.fill}>
        <Txt variant="callout" weight="semibold" numberOfLines={1}>{`${tableLabel(place.label) || 'Ohne Namen'} · ${seats(place.seats)}`}</Txt>
        <Txt variant="caption" tone="secondary">Zum Umsetzen freien Platz antippen</Txt>
      </View>
      <Button title="Bearbeiten" size="sm" variant="secondary" disabled={disabled} onPress={guarded(() => open('place'))} />
    </View>
  ) : null;
  const footer = strip || changed ? <>{strip}{changed ? <WayBar client={client} online={online} finish={finish} /> : null}</> : back;
  return (
    <>
      <SharedFrame {...frameProps} footer={footer} sideFit
        side={beside && place ? <><FormHead title={tableLabel(place.label) || 'Ohne Namen'} label="Tisch schließen" disabled={false} close={() => pick()} />{form}</> : undefined}
        tools={(
          <View style={styles.tools}>
            <Segmented accessibilityLabel="Bereich im Plan" value={area} onChange={next => { showArea(next); pick(); }}
              options={planAreas.map(value => ({ value, label: `${value} ${inArea(places, value).length}` }))} />
            <View style={styles.actions}>
              <Txt variant="caption" tone="secondary" tabular accessibilityLiveRegion="polite" style={styles.fill}>{`${tables(places.length)} · ${seats(seatsOf(places))}`}</Txt>
              <Button title="Mehrere" accessibilityLabel="Mehrere anlegen" size="xs" variant="secondary" disabled={disabled}
                onPress={guarded(() => { setMany({ count: 5, seats: 4, first: String(nextNumber(places, area, leaving)) }); open('many'); })} />
              <Button title={width < 360 ? 'Tisch' : 'Tisch hinzufügen'} accessibilityLabel="Tisch hinzufügen" icon="plus" size="xs" disabled={disabled || places.length >= planLimits.tables}
                onPress={guarded(() => pick(add(1, { seats: 4 })[0]?.key))} />
            </View>
          </View>
        )}>
        {notes}
        <PlanGrid {...{ places, area, picked: place?.key, disabled }} pick={key => { if (key || tap.settled()) pick(key); }} move={(row, col) => { if (place) { haptic.select(); put(moveTo(places, place.key, row, col)); } }} />
        {leaving.length ? (
          <Txt variant="caption" tone="secondary">{`Noch belegt und danach weg: ${leaving.map(({ label }) => label).join(', ')}`}</Txt>
        ) : null}
      </SharedFrame>
      {sheet === 'place' && place && !beside ? (
        <Sheet visible title={tableLabel(place.label) || 'Ohne Namen'} onClose={guarded(() => open())} footer={<Button title="Fertig" size="md" onPress={guarded(() => open())} />}>{form}</Sheet>
      ) : null}
      {sheet === 'many' ? (
        <Sheet visible title="Mehrere Tische anlegen" onClose={guarded(() => open())}
          footer={<Button title={`${tables(planned.length)} anlegen`} size="md" disabled={disabled || !planned.length}
            onPress={guarded(() => { add(many.count, { seats: many.seats, first }); open(); })} />}>
          {amount(many.count, 'Anzahl', count => setMany({ ...many, count }), 50, disabled)}
          {amount(many.seats, 'Plätze je Tisch', next => setMany({ ...many, seats: next }), planLimits.seats, disabled)}
          <Field label="Erste Nummer" value={many.first} keyboardType="number-pad" tabular maxLength={3} disabled={disabled} onChangeText={text => setMany({ ...many, first: text.replace(/\D/g, '') })} />
          <Txt variant="callout" tone="secondary" accessibilityLiveRegion="polite">
            {planned.length > 1 ? `${planned[0].label} bis ${planned.at(-1)!.label} im Bereich ${area}` : planned.length ? `${planned[0].label} im Bereich ${area}` : 'Kein Platz mehr im Plan'}
          </Txt>
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tools: { gap: space.xxs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  fill: { flex: 1, minWidth: 0 },
  scroll: { flexGrow: 0, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.surface },
  plan: { flexDirection: 'column', gap: cell.gap, padding: space.xs },
  row: { flexDirection: 'row', gap: cell.gap },
  cell: { minHeight: cell.height, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, borderCurve: 'continuous', borderWidth: 1 },
  free: { borderColor: 'transparent' },
  target: { borderStyle: 'dashed', borderColor: color.hairlineStrong },
  table: { borderColor: color.hairline, backgroundColor: color.neutralSoft, paddingHorizontal: 2 },
  picked: { borderColor: color.accent, backgroundColor: color.accentSoft },
  long: { lineHeight: 15 },
  seats: { fontSize: 11, lineHeight: 14 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  amount: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  start: { alignSelf: 'flex-start' },
});
