// Kartenzahlung für die Bedienung: ungeklärte Versuche anderer Geräte als Zeile und Blatt, dazu die Antworten des simulierten Geräts.
// Den eigenen Versuch zeigt die Ansicht für den Gast (cafe-guest-pay.tsx).
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, CardOutcome, UnresolvedCard } from '../../../../packages/shift/live';
import { cardStatus, chargeName, outcomesFor, settledStatus, type CardAttempt, type PhoneView } from './cafe-card';
import type { CardRunner, OtherCard } from './cafe-card-run';
import { touchTarget } from './cafe-density';
import { useFreshView, useSettled } from './cafe-fresh';
import { Button, Icon, PressableScale, Sheet, Txt, color, formatCents, radius, space } from './design/index';
import { berlinClock } from './time';

const outcomes: Record<CardOutcome, { title: string; testID: string }> = {
  annehmen: { title: 'Karte annehmen', testID: 'card-accept' },
  ablehnen: { title: 'Karte ablehnen', testID: 'card-decline' },
  schweigen: { title: 'Keine Antwort', testID: 'card-silent' },
};

type AnswerProps = {
  attempt: CardAttempt; online: boolean; card?: Board['card'];
  /** Antwort des simulierten Geräts, die gerade unterwegs ist. */
  outcome: CardOutcome | null; answer: (outcome: CardOutcome) => void;
  /** Nur am eigenen Versuch eines iPhones, das die Karte selbst liest. */
  phone?: PhoneView | null;
};
/** Das simulierte Gerät zeigt seine möglichen Antworten als Knöpfe. Ein echtes hat keine, und eine Testkarte liest nur das iPhone des Versuchs. */
export function CardAnswers({ attempt, online, card, outcome, answer, phone }: AnswerProps) {
  const answers = card?.simulated && (!card.phone || attempt.phone) && phone?.step !== 'fremd' ? outcomesFor(attempt) : [];
  if (!answers.length) return null;
  // Vorher weiß das Gerät noch nichts von dem Betrag und kann nicht antworten.
  const ready = online && !outcome && (attempt.state === 'am-geraet' || attempt.state === 'unklar') && !attempt.cancel && (!attempt.phone || phone?.step === 'bereit');
  return (
    <View style={styles.device}>
      <Txt variant="callout" weight="semibold">Simuliertes Kartengerät</Txt>
      <Txt variant="caption" tone="secondary">Hier spielst du, was am Gerät passiert.</Txt>
      <View style={styles.answers}>
        {answers.map(value => (
          <Button key={value} {...outcomes[value]} size="md" variant="secondary" disabled={!ready} loading={outcome === value} style={styles.answer} onPress={() => answer(value)} />
        ))}
      </View>
    </View>
  );
}

type ChargeProps = AnswerProps & { title: string; place?: string; amountCents: number; status: ReturnType<typeof cardStatus>; footer: React.ReactNode; close: () => void };
/** Betrag groß, darunter, was gerade passiert. */
function Charge({ title, place, amountCents, status, footer, close, ...device }: ChargeProps) {
  const amount = formatCents(amountCents);
  return (
    <Sheet visible onClose={close} title={title} description={[place, device.card?.simulated && 'Testbeleg, es wird kein Geld bewegt.'].filter(Boolean).join(' · ') || undefined} footer={footer}>
      <View style={styles.status}>
        <Txt variant={amount.length < 9 ? 'display' : 'largeTitle'} tabular align="center">{amount}</Txt>
        <View testID="card-state" accessibilityLiveRegion="polite" style={styles.words}>
          <Txt variant="headline" align="center" color={status.calm ? color.ink : color.attentionText}>{status.title}</Txt>
          <Txt variant="callout" tone="secondary" align="center">{status.text}</Txt>
        </View>
      </View>
      <CardAnswers {...device} />
    </Sheet>
  );
}

/** Versuch eines anderen Geräts: Stand ansehen und klären. Schließen geht jederzeit, der eigene Verkauf bleibt, wie er ist. */
export function UnresolvedSheet({ cards, other, online, card, close }: { cards: Pick<CardRunner<never, never>, 'answer' | 'check'>; other: OtherCard; online: boolean; card?: Board['card']; close: () => void }) {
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
    <Charge title={`Kartenzahlung von ${berlinClock(other.at)}`} place={other.label} amountCents={other.amountCents} status={result ? settledStatus(result) : cardStatus(attempt, { online, reason })}
      {...{ attempt, online, card }} outcome={other.outcome} answer={guarded(cards.answer)} close={guarded(close)}
      footer={result ? <Button title="Schließen" testID="card-close" variant="secondary" onPress={guarded(close)} />
        : <Button title="Erneut prüfen" testID="card-check" variant="secondary" disabled={!online} onPress={guarded(() => { void cards.check(); })} />} />
  );
}

/** Ruhige Zeile für die ungeklärte Kartenzahlung eines anderen Geräts, mit Tisch oder Mitnahme, wenn sie dazu gehört. */
export function UnresolvedRow({ entry: { state, amountCents, at, label }, open }: { entry: UnresolvedCard; open: () => void }) {
  return (
    <PressableScale testID="card-unresolved" accessibilityRole="button" accessibilityHint="Zeigt den Stand der Zahlung" haptic="tap" onPress={open}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
      <Icon name="card" size={18} color={color.inkSecondary} />
      <Txt variant="callout" tone="secondary" tabular style={styles.label}>{[chargeName({ state }), label, formatCents(amountCents), berlinClock(at).replace(/ Uhr$/, '')].filter(Boolean).join(' · ')}</Txt>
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
