// Seite „Kassenabschluss“ im Profil: was noch offen ist, die Abschlüsse und das Kassenbuch eines Monats.
// Am Handy eine Ebene nach der anderen, ab dem iPad hoch stehen Liste und Einzelheiten nebeneinander.
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ClosingState } from '../../../../packages/shift/types';
import { BookingBar, BookingForm, bookingTitle, CashRows, EntryDetail } from './cafe-cashbook-view';
import {
  cashKinds, closingTotals, dayContent, differenceName, directionNames, firstMonth, hindrances, isClosing, longDay, monthName, monthOf, newBooking, plural, shiftMonth, shortDay, unanswered,
  type Booking, type CashDirection, type CashEntry, type Closing, type Hindrance,
} from './cafe-closing';
import { FlowBar, FlowBody } from './cafe-closing-flow';
import { ClosingDetail, Sums } from './cafe-closing-parts';
import { sideWidth } from './cafe-density';
import { useFreshView, useSettled } from './cafe-fresh';
import type { MonthRows, TillClient, TillSnapshot } from './cafe-till';
import { SplitPage, WayLoading } from './cafe-way-view';
import { Banner, Button, Card, EmptyState, IconButton, ListGroup, ListRow, Segmented, Txt, color, formatCents, haptic, space, useLayoutMetrics } from './design/index';
import type { Done, ShiftView } from './shared-frame';

const parts = [{ value: 'offen', label: 'Offen' }, { value: 'abschluesse', label: 'Abschlüsse' }, { value: 'kassenbuch', label: 'Kassenbuch' }] as const;
type Part = typeof parts[number]['value'];
type Detail = { kind: 'zaehlen' } | { kind: 'abschluss'; closing: Closing } | { kind: 'buchen' } | { kind: 'buchung'; entry: CashEntry };

/** Vorgänge ohne Antwort und Gründe, warum etwas nicht ging. `counting`: Der Ablauf steht gerade selbst da. */
function Notes({ till, snapshot, online, counting, book, confirm }: { till: TillClient; snapshot: TillSnapshot; online: boolean; counting: boolean; book: () => void; confirm: () => void }) {
  const { state, cash, sending, error, failure, flow } = snapshot;
  const lost = 'sending' in flow && flow.sending === 'unklar' && !counting;
  return (
    <>
      {lost ? (
        <Banner tone="attention" title="Abschluss noch nicht bestätigt" action={online && !cash ? { label: 'Erneut senden', onPress: confirm } : undefined}>
          Es kam keine Antwort. Er wird nicht doppelt abgeschlossen.
        </Banner>
      ) : null}
      {cash && !sending ? (
        <Banner tone="attention" title="Kassenbuchung noch nicht bestätigt" action={online ? { label: 'Erneut senden', onPress: book } : undefined}>
          Es kam keine Antwort. Sie wird nicht doppelt gebucht.
        </Banner>
      ) : null}
      {error ? <Banner tone="critical" onDismiss={() => till.dismiss()}>{error}</Banner> : null}
      {failure ? <Banner tone="attention" title={state ? 'Nicht aktuell' : 'Nicht geladen'} action={{ label: 'Erneut laden', onPress: () => void till.load() }}>{failure}</Banner> : null}
    </>
  );
}

type OpenProps = {
  state: ClosingState; stops: Hindrance[]; started: boolean; disabled: boolean; loading: boolean; begin: (businessDate: string) => void; reload: () => void;
  /** Fehlt, wenn es an diesem Zugang keine Tische oder keinen Verkauf gibt. */
  openTable?: (id: number) => void; openSale?: () => void;
};
function OpenDays({ state, stops, started, disabled, loading, begin, reload, openTable, openSale }: OpenProps) {
  const [first, ...later] = state.days, { earlier, closings: [last] } = state;
  if (!first) return earlier
    ? <EmptyState icon="check-circle" title="Nichts abzuschließen" message={`${plural(earlier.days, 'früherer Testtag geht', 'frühere Testtage gehen')} beim ersten Abschluss mit.`} />
    : <EmptyState icon="check-circle" title="Alles abgeschlossen" message={last ? `Zuletzt ${shortDay(last.businessDate)} mit Nr. ${last.number}` : undefined} />;
  return (
    <>
      <Card padding="sm" style={styles.day}>
        <View testID="closing-day">
          <Txt variant="headline">{longDay(first.businessDate)}</Txt>
          <Txt variant="callout" tone="secondary" tabular>{dayContent(first)}</Txt>
        </View>
        <Button testID="closing-start" title={started ? 'Weiter zählen' : 'Kasse abschließen'} size="md" disabled={disabled || stops.length > 0} onPress={() => begin(first.businessDate)} />
      </Card>
      {stops.length ? (
        <ListGroup dense title="Zuerst erledigen" aside={<Button title="Neu laden" size="xs" variant="quiet" icon="refresh" loading={loading} onPress={reload} />}>
          {stops.map(({ key, name, detail, table, takeaway, card }) => (
            <ListRow key={key} testID="closing-stop" dense title={name} subtitle={detail} icon={takeaway ? 'bag' : table !== undefined ? 'tables' : 'card'}
              onPress={table !== undefined ? openTable && (() => openTable(table)) : card ? openSale : undefined} />
          ))}
        </ListGroup>
      ) : null}
      {later.length ? (
        <ListGroup dense title="Weitere offene Tage">
          {later.map(day => <ListRow key={day.businessDate} dense title={shortDay(day.businessDate)} subtitle={dayContent(day)} />)}
        </ListGroup>
      ) : null}
    </>
  );
}

function ClosingRows({ closings, limited, selected, open }: Pick<MonthRows, 'closings' | 'limited'> & { selected?: string; open: (closing: Closing) => void }) {
  if (!closings.length) return <EmptyState icon="cash" title="Keine Abschlüsse in diesem Monat" />;
  const totals = closingTotals(closings);
  return (
    <>
      <ListGroup dense>
        {closings.map(row => {
          const { id, number, businessDate, staffName } = row, figures = isClosing(row) ? row.figures : undefined, difference = figures?.differenceCents;
          const result = !figures ? '' : difference === null ? 'nicht gezählt' : difference ? `${formatCents(Math.abs(difference))} ${differenceName(difference)}` : '';
          return (
            <ListRow key={id} testID="closing-row" dense title={shortDay(businessDate)} subtitle={['Nr. ' + number, staffName, result].filter(Boolean).join(' · ')}
              value={figures ? formatCents(figures.grossCents) : undefined} style={id === selected ? styles.selected : undefined} onPress={isClosing(row) ? () => open(row) : undefined} />
          );
        })}
      </ListGroup>
      {closings.some(isClosing) ? (
        <Sums rows={[{ name: 'Umsatz im Monat', value: formatCents(totals.grossCents), strong: true },
          ...(totals.differenceCents === null ? [] : [{ name: 'Unterschied', value: formatCents(totals.differenceCents, { signed: true }) }])]} />
      ) : null}
      {limited ? <Txt variant="caption" tone="secondary">Nur die letzten zehn Abschlüsse</Txt> : null}
    </>
  );
}

function Months({ month, latest, choose }: { month: string; latest: string; choose: (month: string) => void }) {
  return (
    <View style={styles.months}>
      <IconButton icon="chevron-left" size="sm" accessibilityLabel="Vorheriger Monat" disabled={month <= firstMonth} onPress={() => choose(shiftMonth(month, -1))} />
      <Txt variant="headline" align="center" accessibilityLiveRegion="polite" style={styles.month}>{monthName(month)}</Txt>
      <IconButton icon="chevron-right" size="sm" accessibilityLabel="Nächster Monat" disabled={month >= latest} onPress={() => choose(shiftMonth(month, 1))} />
    </View>
  );
}

/** Gilt bis zum ersten eigenen Schritt auf der Seite. */
function useUntouched(start: boolean) {
  const open = useRef(start);
  return { holds: () => open.current, end: () => { open.current = false; } };
}

export type ClosingStart = 'abschluss' | 'kassenbuch';
export function ClosingPage({ view, till, start, unconfirmed, close, openTable, openSale }: Pick<OpenProps, 'openTable' | 'openSale'> & {
  view: ShiftView; till: TillClient; start: ClosingStart;
  /** Auf diesem Gerät wartet noch eine Zahlung auf ihre Antwort. */
  unconfirmed: boolean; close: () => void;
}) {
  const snapshot = useSyncExternalStore(till.subscribe, till.getSnapshot, till.getSnapshot);
  const { state, flow, booking, cash, sending, loading, failure } = snapshot;
  const { width } = useLayoutMetrics();
  const board = view.state.board, online = view.state.status === 'online';
  const today = state?.businessDate ?? board?.businessDate ?? '';
  const month = snapshot.month || monthOf(today);
  const [part, setPart] = useState<Part>(start === 'kassenbuch' ? 'kassenbuch' : 'offen');
  // Ein Abschluss ohne Antwort steht sofort wieder da.
  const [detail, setDetail] = useState<Detail | undefined>(() => start === 'abschluss' && unanswered(flow) ? { kind: 'zaehlen' } : undefined);
  const [done, setDone] = useState<Done>();
  const fresh = useFreshView(), tap = useSettled();
  /** „Kasse abschließen“ aus dem Profil führt ohne Umweg zum Zählen, solange noch niemand etwas anderes angetippt hat. */
  const straight = useUntouched(start === 'abschluss');
  // Was andere Geräte inzwischen erledigt haben, steht im Schichtstand. Ändert es sich, stimmt auch dieser Stand nicht mehr.
  const changes = JSON.stringify([board?.tables.filter(table => table.status !== 'free').length, board?.card?.unresolved.length, board?.businessTotals?.receiptCount, board?.unclosedDay]);
  useEffect(() => {
    let live = true;
    void till.load(till.getSnapshot().month || monthOf(today)).then(loaded => {
      if (!live || !loaded || !straight.holds()) return;
      straight.end();
      const [day, ...later] = loaded.days;
      if (!day || later.length || hindrances(loaded, unconfirmed).length || till.waiting) return;
      till.begin(day.businessDate);
      setDetail({ kind: 'zaehlen' });
    });
    return () => { live = false; };
    // Nur Änderungen am Schichtstand laden neu, nicht jede Eingabe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [till, changes]);

  /** Jeder Wechsel der Ansicht. Der zweite Tipp eines Doppeltipps galt noch der Ansicht davor. */
  function move(act: () => void) {
    if (fresh() || !tap.settled()) return;
    tap.change();
    straight.end();
    act();
  }
  const settle = () => { if (till.getSnapshot().flow.step === 'fertig') till.leave(); };
  const show = (next?: Detail) => { settle(); setDone(undefined); setDetail(next); };
  const dismiss = () => move(() => show());
  function write(kind: CashDirection) {
    const kept: Booking = booking && booking.kind !== 'ausgleich'
      ? { ...booking, kind, type: booking.type && cashKinds[kind].includes(booking.type) ? booking.type : '' } : newBooking(kind);
    till.write(kept);
    show({ kind: 'buchen' });
  }
  async function book() {
    const text = await till.book();
    if (!text) return;
    haptic.success();
    tap.change();
    setDetail(current => current?.kind === 'buchen' || current?.kind === 'buchung' ? undefined : current);
    setDone({ text, dismiss: () => setDone(undefined) });
  }
  async function confirm() {
    // Neben dem Zählen stehen keine Beträge, auch nicht nach einer Ablehnung.
    setPart('offen');
    setDetail({ kind: 'zaehlen' });
    await till.confirm();
    if (till.getSnapshot().flow.step === 'fertig') haptic.success();
  }

  const rows = snapshot.rows?.month === month ? snapshot.rows : undefined;
  const known = [...rows?.entries ?? [], ...state?.entries ?? []];
  const beside = sideWidth(width) > 0;
  const counting = detail?.kind === 'zaehlen' && flow.step !== 'zu';
  const notes = <Notes {...{ till, snapshot, online, counting }} book={() => void book()} confirm={() => void confirm()} />;
  const latest = monthOf(today);

  function form() {
    if (!detail) return undefined;
    if (detail.kind === 'zaehlen') return flow.step === 'zu' ? undefined : {
      key: 'ablauf ' + flow.step, title: 'Kasse abschließen', close: dismiss, saving: false, steps: true as const,
      body: <FlowBody till={till} flow={flow} earlier={state?.earlier ?? null} />,
      bar: <FlowBar key={flow.step} till={till} flow={flow} online={online} blocked={!!cash} confirm={() => void confirm()} done={() => { tap.change(); show(); }}
        show={() => { if (flow.step === 'fertig') { tap.change(); show({ kind: 'abschluss', closing: flow.closing }); setPart('abschluesse'); } }} />,
    };
    if (detail.kind === 'abschluss') return {
      key: detail.closing.id, title: `Abschluss Nr. ${detail.closing.number}`, close: dismiss, saving: false, steps: true as const, body: <ClosingDetail closing={detail.closing} />, bar: undefined,
    };
    if (detail.kind === 'buchen') return booking && booking.kind !== 'ausgleich' ? {
      key: booking.kind, title: bookingTitle(booking), close: dismiss, saving: sending, body: <>{notes}<BookingForm till={till} snapshot={snapshot} booking={booking} /></>,
      bar: <BookingBar snapshot={snapshot} booking={booking} online={online} book={() => void book()} />,
    } : undefined;
    const entry = known.find(({ id }) => id === detail.entry.id) ?? detail.entry;
    const reversal = booking?.kind === 'ausgleich' && booking.entry.id === entry.id ? booking : null;
    return {
      key: entry.id, title: `Buchung Nr. ${entry.number}`, close: dismiss, saving: sending, steps: true as const, body: <>{notes}<EntryDetail till={till} snapshot={snapshot} entry={entry} known={known} /></>,
      bar: entry.reversesId || entry.reversedById ? undefined : <BookingBar snapshot={snapshot} booking={reversal} online={online} book={() => void book()} />,
    };
  }
  const opened = form();
  const frame: ShiftView = opened && !beside && view.cafe ? { ...view, cafe: { ...view.cafe, tabs: null } } : view;
  const waiting = !!cash || sending || unanswered(flow);

  function content() {
    if (!state) return <WayLoading failed={!!failure} />;
    if (part === 'offen') return (
      <OpenDays state={state} stops={hindrances(state, unconfirmed)} started={'draft' in flow && flow.businessDate === state.days[0]?.businessDate} disabled={waiting || counting} loading={loading}
        begin={day => move(() => { till.begin(day); show({ kind: 'zaehlen' }); })} reload={() => void till.load()} openTable={openTable} openSale={openSale} />
    );
    return (
      <>
        <Months month={month} latest={latest} choose={next => { show(); void till.load(next); }} />
        {part === 'kassenbuch' ? (
          <View style={styles.actions}>
            {(['einlage', 'entnahme'] as const).map(kind => (
              <Button key={kind} title={directionNames[kind]} size="sm" variant="secondary" disabled={!!cash || sending} style={styles.action} onPress={() => move(() => write(kind))} />
            ))}
          </View>
        ) : null}
        {!rows ? <WayLoading failed={!!failure} /> : part === 'abschluesse'
          ? <ClosingRows {...rows} selected={detail?.kind === 'abschluss' ? detail.closing.id : undefined} open={closing => move(() => show({ kind: 'abschluss', closing }))} />
          : <CashRows entries={rows.entries} known={known} selected={detail?.kind === 'buchung' ? detail.entry.id : undefined} open={entry => move(() => show({ kind: 'buchung', entry }))} />}
      </>
    );
  }

  return (
    <SplitPage page={{ frame, done, beside, up: () => move(() => { settle(); close(); }) }} title="Kassenabschluss" form={opened}
      tools={<Segmented fit accessibilityLabel="Ansicht" options={parts} value={part} onChange={next => { if (next === part) return; straight.end(); show(); setPart(next); }} />}>
      {opened && (detail?.kind === 'buchen' || detail?.kind === 'buchung') ? null : notes}
      {content()}
    </SplitPage>
  );
}

const styles = StyleSheet.create({
  day: { gap: space.sm },
  months: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, minHeight: 44 },
  month: { minWidth: 160, flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  action: { flexGrow: 1, flexBasis: 120, maxWidth: 240 },
  selected: { backgroundColor: color.accentSoft },
});
