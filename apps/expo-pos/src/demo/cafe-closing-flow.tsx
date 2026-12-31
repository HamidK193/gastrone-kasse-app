// „Kasse abschließen“: Zählen, Vergleichen, Wechselgeld, Bestätigen. Der Ablauf selbst steht in `cafe-closing.ts`, hier nur seine Ansicht.
// Beim Zählen steht hier kein erwarteter Betrag und auch nichts, woraus er sich ausrechnen ließe.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { ClosingState } from '../../../../packages/shift/types';
import { AmountPad } from './cafe-amount-pad';
import {
  amountText, cashSteps, coinName, coinSum, coinValues, countFor, countedCents, earlierText, longDay, noteValues, plural, remainingOf,
  type ClosingFlow, type CountDraft,
} from './cafe-closing';
import { differenceRow, Sums } from './cafe-closing-parts';
import { sheetSettled, useFreshView } from './cafe-fresh';
import { SmallInput } from './cafe-input';
import type { TillClient } from './cafe-till';
import { Banner, Button, Field, ListGroup, Segmented, SuccessCheck, Txt, color, formatCents, space } from './design/index';

export type Running = Exclude<ClosingFlow, { step: 'zu' }>;
type At<S extends ClosingFlow['step']> = Extract<ClosingFlow, { step: S }>;
type Edit = (change: Partial<CountDraft>) => void;

const steps = [
  { step: 'zaehlen', name: 'Zählen', heading: 'Bargeld zählen' }, { step: 'vergleichen', name: 'Vergleichen', heading: 'Vergleichen' },
  { step: 'wechselgeld', name: 'Wechselgeld', heading: 'Wie viel bleibt in der Kasse?' }, { step: 'bestaetigen', name: 'Bestätigen', heading: 'Stimmt alles?' },
] as const;
const ways = [{ value: 'betrag', label: 'Betrag' }, { value: 'stueck', label: 'Scheine und Münzen' }] as const;

function Pieces({ title, values, coins, edit, disabled }: { title: string; values: readonly number[]; coins: CountDraft['coins']; edit: Edit; disabled: boolean }) {
  return (
    <ListGroup dense title={title}>
      {values.map(value => {
        const text = coins[value] ?? '', sum = coinSum({ [value]: text });
        return (
          <View key={value} testID="coin-row" style={styles.coin}>
            <Txt variant="callout" weight="semibold" tabular style={styles.coinName}>{coinName(value)}</Txt>
            <SmallInput label={`Anzahl ${coinName(value)}`} value={text} change={next => edit({ coins: { ...coins, [value]: next } })} disabled={disabled}
              keyboardType="number-pad" maxLength={5} style={styles.count} />
            <Txt variant="callout" tone={sum === null ? 'critical' : 'secondary'} tabular align="right" style={styles.coinSum}>{sum === null ? 'Anzahl prüfen' : sum ? formatCents(sum) : ''}</Txt>
          </View>
        );
      })}
    </ListGroup>
  );
}

function Counting({ flow, edit }: { flow: At<'zaehlen'>; edit: Edit }) {
  const { draft, checking, problem } = flow;
  return (
    <>
      <Segmented accessibilityLabel="Bargeld eingeben" options={ways} value={draft.way} disabled={checking} onChange={way => edit({ way })} />
      {draft.way === 'betrag' ? (
        <AmountPad label="Gezähltes Bargeld" value={draft.amount} change={amount => edit({ amount })} disabled={checking} invalid={!!problem && !countFor(flow)} />
      ) : (
        <>
          <Pieces title="Scheine" values={noteValues} coins={draft.coins} edit={edit} disabled={checking} />
          <Pieces title="Münzen" values={coinValues} coins={draft.coins} edit={edit} disabled={checking} />
        </>
      )}
    </>
  );
}
function Comparing({ flow, edit }: { flow: At<'vergleichen'>; edit: Edit }) {
  const { checked: { figures, count }, changed, draft } = flow, difference = figures.differenceCents ?? 0;
  return (
    <>
      {changed ? <Banner tone="attention">Inzwischen ist etwas dazugekommen. Bitte noch einmal vergleichen.</Banner> : null}
      <Sums rows={[
        ...cashSteps(figures).map(({ name, cents }) => ({ name, value: formatCents(cents) })),
        { name: 'Erwartet', value: formatCents(figures.expectedCents), strong: true },
        { name: 'Gezählt', value: formatCents(count.countedCents), strong: true }, differenceRow(difference),
      ]} />
      {difference ? <Field label="Woher kommt der Unterschied?" value={draft.reason} maxLength={100} autoComplete="off" onChangeText={reason => edit({ reason })} /> : null}
    </>
  );
}
function Change({ flow, edit }: { flow: At<'wechselgeld'>; edit: Edit }) {
  const { checked: { figures: { openingCents }, count: { countedCents: counted } }, draft, problem } = flow, remaining = remainingOf(draft.remaining, counted);
  const choices = [...(openingCents > 0 && openingCents < counted ? [{ name: 'Wie bisher', cents: openingCents }] : []), ...(counted > 0 ? [{ name: 'Alles', cents: counted }] : [])];
  return (
    <AmountPad label="Wechselgeld" value={draft.remaining} change={next => edit({ remaining: next })} invalid={!!problem}>
      <View style={styles.sums}>
        <Txt variant="callout" tone="secondary" tabular>Gezählt {formatCents(counted)}</Txt>
        <Txt variant="callout" weight="semibold" tabular accessibilityLiveRegion="polite">Entnommen {typeof remaining === 'number' ? formatCents(counted - remaining) : '–'}</Txt>
      </View>
      {choices.length ? (
        <View style={styles.choices}>
          {choices.map(({ name, cents }) => <Button key={name} title={`${name} ${formatCents(cents)}`} size="sm" variant="secondary" onPress={() => edit({ remaining: amountText(cents) })} />)}
        </View>
      ) : null}
    </AmountPad>
  );
}
const lost = '„Erneut senden“ schließt nicht doppelt ab.';
function Unanswered({ sending }: { sending: boolean }) {
  return <Banner tone="attention" title={sending ? 'Bestätigung wird abgewartet …' : 'Noch nicht bestätigt'}>{sending ? undefined : `Es kam keine Antwort. ${lost}`}</Banner>;
}
function Confirming({ flow, earlier }: { flow: At<'bestaetigen'>; earlier: ClosingState['earlier'] }) {
  const { checked: { figures, count: { countedCents: counted } }, draft, sending } = flow, remaining = remainingOf(draft.remaining, counted), difference = figures.differenceCents ?? 0;
  return (
    <>
      <Sums rows={[
        { name: 'Umsatz', value: formatCents(figures.grossCents), note: plural(figures.receipts, 'Beleg', 'Belege') }, { name: 'Gezählt', value: formatCents(counted) },
        { ...differenceRow(difference, difference ? draft.reason.trim() : undefined), strong: false },
        ...(typeof remaining === 'number' ? [{ name: 'Entnommen', value: formatCents(counted - remaining) }, { name: 'Bleibt in der Kasse', value: formatCents(remaining), strong: true }] : []),
      ]} />
      {earlier ? <Txt variant="caption" tone="secondary">{earlierText(earlier)}</Txt> : null}
      {sending === 'unklar' ? <Unanswered sending={false} /> : <Txt variant="caption" tone="secondary">Ein Abschluss lässt sich danach nicht mehr ändern.</Txt>}
    </>
  );
}
/** Nach einem Neustart ist nur noch bekannt, was gesendet wurde. */
function Reopened({ flow: { command, sending } }: { flow: At<'offen'> }) {
  const { businessDate, countedCents: counted, reason, remainingCents } = command;
  return (
    <>
      <Txt variant="callout" weight="semibold">{longDay(businessDate)}</Txt>
      <Unanswered sending={sending === 'laeuft'} />
      <Sums rows={[
        { name: 'Gezählt', value: formatCents(counted) }, ...(reason ? [{ name: 'Grund', value: '', note: reason }] : []),
        { name: 'Entnommen', value: formatCents(counted - remainingCents) }, { name: 'Bleibt in der Kasse', value: formatCents(remainingCents), strong: true },
      ]} />
    </>
  );
}
function Finished({ closing: { number, businessDate, figures, withdrawnCents, remainingCents } }: At<'fertig'>) {
  return (
    <>
      <View style={styles.done}>
        <SuccessCheck size={48} />
        <View style={styles.doneText}>
          <Txt variant="headline" accessibilityRole="header" accessibilityLiveRegion="polite">Abschluss Nr. {number} ist fertig</Txt>
          <Txt variant="callout" tone="secondary">{longDay(businessDate)}</Txt>
        </View>
      </View>
      <Sums rows={[
        { name: 'Umsatz', value: formatCents(figures.grossCents) }, ...(withdrawnCents === null ? [] : [{ name: 'Entnommen', value: formatCents(withdrawnCents) }]),
        { name: 'Bleibt in der Kasse', value: formatCents(remainingCents), strong: true },
      ]} />
    </>
  );
}

export function FlowBody({ till, flow, earlier }: { till: TillClient; flow: Running; earlier: ClosingState['earlier'] }) {
  if (flow.step === 'fertig') return <Finished {...flow} />;
  if (flow.step === 'offen') return <Reopened flow={flow} />;
  const edit: Edit = change => till.edit(change);
  const at = steps.findIndex(({ step }) => step === flow.step), { name, heading } = steps[at];
  return (
    <>
      <View style={styles.head}>
        <Txt variant="caption" tone="secondary">{longDay(flow.businessDate)}</Txt>
        <View testID="closing-steps" accessible accessibilityLabel={`Schritt ${at + 1} von ${steps.length}, ${name}`} style={styles.steps}>
          {steps.map(({ step }, index) => <View key={step} style={[styles.step, index <= at ? styles.reached : null]} />)}
        </View>
        <Txt variant="headline" accessibilityRole="header">{heading}</Txt>
      </View>
      {flow.step === 'zaehlen' ? <Counting flow={flow} edit={edit} /> : flow.step === 'vergleichen' ? <Comparing flow={flow} edit={edit} />
        : flow.step === 'wechselgeld' ? <Change flow={flow} edit={edit} /> : <Confirming flow={flow} earlier={earlier} />}
    </>
  );
}

type BarProps = {
  till: TillClient; flow: Running; online: boolean;
  /** Eine Kassenbuchung wartet noch auf ihre Antwort. Sie gehört vielleicht in diesen Tag. */
  blocked: boolean;
  confirm: () => void; done: () => void; show: () => void;
};
/** Knöpfe des Schritts. Jeder Schritt bekommt eine neue Leiste, damit der zweite Tipp eines Doppeltipps nie den nächsten Schritt auslöst. */
export function FlowBar({ till, flow, online, blocked, confirm, done, show }: BarProps) {
  const fresh = useFreshView();
  const guarded = (act: () => void) => () => { if (!fresh() && sheetSettled()) act(); };
  const problem = 'problem' in flow ? flow.problem : '';
  const sending = 'sending' in flow && flow.sending === 'laeuft', busy = sending || (flow.step === 'zaehlen' && flow.checking);
  const asks = flow.step === 'zaehlen' || flow.step === 'bestaetigen' || flow.step === 'offen';
  const counted = flow.step === 'zaehlen' && flow.draft.way === 'stueck' ? countedCents(flow.draft) : null;
  const waiting = asks && !busy && (blocked ? 'Erst die offene Kassenbuchung bestätigen' : !online ? 'Keine Verbindung zur Kasse' : '');
  const hint = waiting || problem || (sending ? 'Wird abgeschlossen …' : busy ? 'Wird verglichen …' : counted === null ? '' : `Gezählt ${formatCents(counted)}`);
  const back = flow.step === 'vergleichen' ? { title: 'Neu zählen', act: () => till.back() } : flow.step === 'wechselgeld' || (flow.step === 'bestaetigen' && flow.sending !== 'unklar') ? { title: 'Zurück', act: () => till.back() }
    : flow.step === 'fertig' ? { title: 'Abschluss ansehen', act: show } : undefined;
  const next = flow.step === 'fertig' ? { title: 'Fertig', act: done } : flow.step === 'offen' || (flow.step === 'bestaetigen' && flow.sending === 'unklar') ? { title: 'Erneut senden', act: confirm }
    : flow.step === 'bestaetigen' ? { title: 'Kasse abschließen', act: confirm } : { title: 'Weiter', act: flow.step === 'zaehlen' ? () => void till.count() : () => till.next() };
  return (
    <View style={styles.bar}>
      {hint ? <Txt variant="callout" tone={!waiting && problem ? 'critical' : 'secondary'} tabular accessibilityLiveRegion="polite" accessibilityRole={!waiting && problem ? 'alert' : undefined}>{hint}</Txt> : null}
      <View style={styles.keys}>
        {back ? <Button testID="closing-back" title={back.title} size="md" variant="secondary" disabled={busy} style={styles.back} onPress={guarded(back.act)} /> : null}
        <Button testID="closing-next" title={next.title} size="md" disabled={!!waiting} loading={busy} style={styles.next} onPress={guarded(next.act)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs },
  steps: { flexDirection: 'row', gap: space.xxs },
  step: { flex: 1, height: 4, borderRadius: 2, backgroundColor: color.hairlineStrong },
  reached: { backgroundColor: color.accent },
  coin: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 50, paddingHorizontal: space.sm },
  coinName: { flex: 1, minWidth: 0 },
  count: { width: 72, textAlign: 'right' },
  coinSum: { flex: 1.4, minWidth: 0 },
  sums: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.sm, rowGap: 2 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  done: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  doneText: { flex: 1, minWidth: 0, gap: 2 },
  bar: { gap: space.xs },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  back: { flexGrow: 1, paddingHorizontal: space.sm },
  next: { flexGrow: 2, paddingHorizontal: space.sm },
});
