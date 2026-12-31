// Laufende Zahlung am Kartengerät. Das eigene Blatt liegt über jeder Ansicht, bis der Kassendienst den Versuch entschieden hat.
// Ungeklärte Versuche anderer Geräte stehen als Zeile im Verkauf und sperren hier nichts.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, CardOutcome, UnresolvedCard } from '../../../../packages/shift/live';
import { cancellable, cardStatus, outcomesFor, settledStatus, type CardAttempt } from './cafe-card';
import { touchTarget } from './cafe-density';
import { useFreshView, useSettled } from './cafe-fresh';
import type { CardSale, OtherCard, SaleClient, SaleSnapshot } from './cafe-sale';
import { Button, Icon, PressableScale, Sheet, Txt, color, formatCents, radius, space } from './design/index';
import { berlinClock } from './time';

const outcomes: Record<CardOutcome, { title: string; testID: string }> = {
  annehmen: { title: 'Karte annehmen', testID: 'card-accept' },
  ablehnen: { title: 'Karte ablehnen', testID: 'card-decline' },
  schweigen: { title: 'Keine Antwort', testID: 'card-silent' },
};

type ChargeProps = {
  title: string; amountCents: number; attempt: CardAttempt; status: ReturnType<typeof cardStatus>; online: boolean; card?: Board['card'];
  /** Antwort des simulierten Geräts, die gerade unterwegs ist. */
  outcome: CardOutcome | null; answer: (outcome: CardOutcome) => void;
  footer: React.ReactNode;
  /** Fehlt beim eigenen Versuch: Ihn schließt nur sein Ergebnis. */
  close?: () => void;
};
/** Betrag groß, darunter, was gerade passiert. Das simulierte Gerät zeigt seine möglichen Antworten als Knöpfe. */
function Charge({ title, amountCents, attempt, status, online, card, outcome, answer, footer, close }: ChargeProps) {
  const amount = formatCents(amountCents);
  const answers = card?.simulated ? outcomesFor(attempt) : [];
  // Vorher weiß das Gerät noch nichts von dem Betrag und kann nicht antworten.
  const ready = online && !outcome && (attempt.state === 'am-geraet' || attempt.state === 'unklar');
  return (
    <Sheet visible dismissible={!!close} onClose={close ?? (() => {})} title={title} description={card?.simulated ? 'Testbeleg, es wird kein Geld bewegt.' : undefined} footer={footer}>
      <View style={styles.status}>
        <Txt variant={amount.length < 9 ? 'display' : 'largeTitle'} tabular align="center">{amount}</Txt>
        <View testID="card-state" accessibilityLiveRegion="polite" style={styles.words}>
          <Txt variant="headline" align="center" color={status.calm ? color.ink : color.attentionText}>{status.title}</Txt>
          <Txt variant="callout" tone="secondary" align="center">{status.text}</Txt>
        </View>
      </View>
      {answers.length ? (
        <View style={styles.device}>
          <Txt variant="callout" weight="semibold">Simuliertes Kartengerät</Txt>
          <Txt variant="caption" tone="secondary">Hier spielst du, was am Gerät passiert.</Txt>
          <View style={styles.answers}>
            {answers.map(value => (
              <Button key={value} {...outcomes[value]} size="md" variant="secondary" disabled={!ready} loading={outcome === value} style={styles.answer} onPress={() => answer(value)} />
            ))}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

type Props = { sales: SaleClient; state: SaleSnapshot; pending: CardSale; online: boolean; card?: Board['card'] };
/** Eigener Versuch dieses Geräts. */
export function CardSheet({ sales, state, pending, online, card }: Props) {
  // Das Blatt erscheint dort, wo eben noch „An Kartengerät senden“ stand. Der zweite Tipp eines Doppeltipps bricht nichts ab.
  const fresh = useFreshView();
  const { command, card: attempt } = pending;
  const stopping = !!attempt.cancel && attempt.state !== 'unklar' && attempt.state !== 'genehmigt';
  return (
    <Charge title="Kartenzahlung" amountCents={command.totalCents + command.tipCents} status={cardStatus(attempt, { online, reason: state.reason })}
      {...{ attempt, online, card }} outcome={state.outcome} answer={outcome => { if (!fresh()) sales.simulate(outcome); }}
      footer={cancellable(attempt) || stopping ? (
        <Button title="Abbrechen" testID="card-cancel" variant="secondary" loading={stopping} onPress={() => { if (!fresh()) sales.cancelCard(); }} />
      ) : (
        <Button title="Erneut prüfen" testID="card-check" variant="secondary" disabled={!online} onPress={() => { if (!fresh()) sales.retry(); }} />
      )} />
  );
}

/** Versuch eines anderen Geräts: Stand ansehen und klären. Schließen geht jederzeit, der eigene Verkauf bleibt, wie er ist. */
export function UnresolvedSheet({ sales, other, online, card, close }: { sales: SaleClient; other: OtherCard; online: boolean; card?: Board['card']; close: () => void }) {
  const fresh = useFreshView();
  const tapped = useSettled();
  // Mit dem Ergebnis rückt „Schließen“ nach. Der zweite Tipp auf eine Antwort soll es nicht gleich wieder wegnehmen.
  const guarded = <T extends unknown[]>(act: (...args: T) => void) => (...args: T) => {
    if (fresh() || !tapped.settled()) return;
    tapped.change();
    act(...args);
  };
  const { card: attempt, reason, result } = other;
  return (
    <Charge title={`Kartenzahlung von ${berlinClock(other.at)}`} amountCents={other.amountCents} status={result ? settledStatus(result) : cardStatus(attempt, { online, reason })}
      {...{ attempt, online, card }} outcome={other.outcome} answer={guarded(sales.answer)} close={guarded(close)}
      footer={result ? <Button title="Schließen" testID="card-close" variant="secondary" onPress={guarded(close)} />
        : <Button title="Erneut prüfen" testID="card-check" variant="secondary" disabled={!online} onPress={guarded(() => { void sales.check(); })} />} />
  );
}

/** Ruhige Zeile für die ungeklärte Kartenzahlung eines anderen Geräts. */
export function UnresolvedRow({ entry: { state, amountCents, at }, open }: { entry: UnresolvedCard; open: () => void }) {
  const what = state === 'genehmigt' ? 'Kartenzahlung noch ohne Beleg' : 'Kartenzahlung ungeklärt';
  return (
    <PressableScale testID="card-unresolved" accessibilityRole="button" accessibilityHint="Zeigt den Stand der Zahlung" haptic="tap" onPress={open}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
      <Icon name="card" size={18} color={color.inkSecondary} />
      <Txt variant="callout" tone="secondary" tabular style={styles.label}>{[what, formatCents(amountCents), berlinClock(at).replace(/ Uhr$/, '')].join(' · ')}</Txt>
      <Icon name="chevron-right" size={18} color={color.inkSecondary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  status: { alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  words: { alignItems: 'center', gap: space.xxs, minHeight: 68 },
  device: { gap: space.xxs, padding: space.sm, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.surfaceSunken },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingTop: space.xs },
  answer: { flexGrow: 1, flexBasis: 150 },
  row: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', columnGap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xxs,
    borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.surfaceSunken },
  pressed: { backgroundColor: color.surfacePressed },
  label: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});
