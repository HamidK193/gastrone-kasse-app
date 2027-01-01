// Kassieren im Direktverkauf: Zahlungsblatt, Klärung eines offenen Vorgangs und Abschluss.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board } from '../../../../packages/shift/live';
import { cashOptions, changeOf, tender, type Payment } from './cafe-cash';
import { cashChip, cashColumns, touchTarget } from './cafe-density';
import { useFreshView, useSettled } from './cafe-fresh';
import { GuestCharge, GuestTip, PhoneWaits, useGuestOpen } from './cafe-guest-pay';
import { CafeGrid, look } from './cafe-layout';
import { ScanStop } from './cafe-scan-view';
import { TipChoice } from './cafe-tip';
import { cardSale, receiptNumber, type Method, type SaleClient, type SaleSnapshot, type ServiceMode } from './cafe-sale';
import { Banner, Button, Chip, Field, Icon, Sheet, Txt, color, formatCents, space, useLayoutMetrics } from './design/index';
import { SharedFrame, type ShiftView } from './shared-frame';

export const modeName: Record<ServiceMode, string> = { inhouse: 'Hier', takeaway: 'Mitnehmen' };
export const methodName: Record<Method, string> = { bar: 'Bar', karte: 'Karte' };

/** Verzehrart zum Wählen. Sie bestimmt den Steuersatz und steht deshalb überall, wo gleich gebucht wird. */
export function ModeChoice({ mode, disabled = false, wide = false, change }: {
  mode: ServiceMode; disabled?: boolean;
  /** Beide Felder teilen sich die ganze Breite. */
  wide?: boolean;
  change: (mode: ServiceMode) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Verzehrart" style={wide ? styles.pair : styles.modes}>
      {(['inhouse', 'takeaway'] as const).map(value => (
        <Chip key={value} label={modeName[value]} selected={mode === value} disabled={disabled} style={wide ? [styles.choice, styles.half] : styles.mode}
          onPress={() => change(value)} />
      ))}
    </View>
  );
}

/** Betrag mit Bezeichnung in einer Zeile. */
export function AmountRow({ label, cents, strong = false }: { label: string; cents: number; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Txt variant={strong ? 'headline' : 'callout'} tone={strong ? 'primary' : 'secondary'} style={styles.label}>{label}</Txt>
      <Txt variant={strong ? 'headline' : 'callout'} tone={strong ? 'primary' : 'secondary'} tabular>{formatCents(cents)}</Txt>
    </View>
  );
}

type PayProps = {
  total: number; mode: ServiceMode; serve: (mode: ServiceMode) => void; payment: Payment; change: (payment: Payment) => void;
  sending: boolean; online: boolean; failure: string; confirm: () => void; close: () => void;
  /** Angebundenes Kartengerät. Ohne Angabe bestätigt die Person die Karte von Hand. */
  card?: Board['card'];
  /** Macht dieses iPhone bereit, bevor der Gast es bekommt. Liefert den Satz, warum es nicht geht. */
  prepare?: () => Promise<string>;
  /** Name des Betriebs für die Ansicht des Gastes. */
  venue: string;
};
export function PaySheet({ total, mode, serve, payment, change: update, sending, online, failure, confirm, close, card, prepare, venue }: PayProps) {
  /** Der Gast hat das Gerät und wählt das Trinkgeld. */
  const [shown, show] = useState(false);
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const fresh = useFreshView();
  const swap = useSettled();
  // Der erste Tipp war noch für die Ansicht davor bestimmt. Das gilt auch für den Hintergrund, der das Blatt schließt.
  const guarded = <T extends unknown[]>(act: (...args: T) => void) => (...args: T) => { if (!fresh() && swap.settled()) act(...args); };
  const change = guarded(update);
  const leave = guarded(close);
  const { method, given, custom, tip } = payment;
  const { tipCents, due, paid, change: back, ready } = tender(total, payment);
  const cash = method === 'bar';
  const typed = !!custom.trim();
  const returned = back === undefined ? '…' : formatCents(Math.abs(back));
  const amounts = cashOptions(due);
  const device = !cash && !!card && !payment.manual;
  const { waiting, trouble, open } = useGuestOpen(prepare, device, () => show(true));
  const title = cash ? 'Bar bezahlt' : device ? 'Dem Gast zeigen' : 'Am Kartengerät bezahlt';
  /** Der Handweg bucht erst mit einem zweiten Tipp, damit niemand aus Versehen ohne Zahlung abschließt. */
  const byHand = (manual: boolean) => { swap.change(); update({ ...payment, manual }); };
  if (shown && device) return (
    <GuestTip venue={venue} total={total} tip={tip} change={value => update({ ...payment, tip: value })} online={online} simulated={card.simulated}
      next={() => { show(false); confirm(); }} back={() => { swap.change(); show(false); }} />
  );
  return (
    <Sheet visible title="Kassieren" description={device && !card.simulated ? 'Testbeleg, die Karte wird wirklich belastet.' : 'Testbeleg, es wird kein Geld bewegt.'} dismissible={!sending} onClose={leave}
      footer={<>
        {!online ? <Txt variant="caption" weight="semibold" color={color.attentionText}>Keine Verbindung. Kassieren geht wieder, sobald sie steht.</Txt> : null}
        <PhoneWaits waiting={waiting} />
        <Button title={title} testID={device ? 'guest-pay-open' : 'sale-confirm'} badge={cash ? formatCents(due) : undefined} accessibilityLabel={`${title}, ${formatCents(due)}`}
          loading={sending || waiting} disabled={!ready || !online} onPress={guarded(device ? open : confirm)} />
        {!cash && card ? (
          <View style={styles.quiet}>
            <Button title="Abbrechen" variant="quiet" size="sm" disabled={sending} onPress={leave} />
            {device ? <Button title="Von Hand bestätigen" testID="card-manual" variant="quiet" size="sm" disabled={sending} onPress={guarded(() => byHand(true))} />
              : <Button title="Zurück zum Kartengerät" testID="card-device" variant="quiet" size="sm" disabled={sending} onPress={guarded(() => byHand(false))} />}
          </View>
        ) : <Button title="Abbrechen" variant="quiet" size="sm" disabled={sending} onPress={leave} />}
      </>}>
      {trouble || failure ? <Banner tone="attention">{trouble || failure}</Banner> : null}
      <View style={styles.row}>
        <View style={styles.label}>
          <Txt variant="headline">Zu zahlen</Txt>
          {tipCents ? <Txt variant="caption" tone="secondary" tabular>{`${formatCents(total)} + ${formatCents(tipCents)} Trinkgeld`}</Txt> : null}
        </View>
        <Txt variant="largeTitle" tabular>{formatCents(due)}</Txt>
      </View>
      <View style={styles.choices}>
        <View style={styles.group}><ModeChoice wide mode={mode} disabled={sending} change={guarded(serve)} /></View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Zahlart" style={[styles.pair, styles.group]}>
          {(['bar', 'karte'] as const).map(value => (
            <Chip key={value} label={methodName[value]} icon={value === 'bar' ? 'cash' : 'card'} selected={method === value} disabled={sending}
              style={[styles.choice, styles.half]} onPress={() => change({ ...payment, method: value, manual: false })} />
          ))}
        </View>
      </View>
      <TipChoice total={total} tip={tip} disabled={sending} choose={value => change({ ...payment, tip: value })} enter={value => update({ ...payment, tip: value })} />
      {cash ? <>
        <View accessibilityRole="radiogroup" accessibilityLabel="Gegeben">
          <CafeGrid columns={cashColumns(width, fontScale)} gap={cashChip.gap}>
            <Chip label="Passend" selected={!typed && given === null} disabled={sending} style={styles.choice}
              onPress={() => change({ ...payment, given: null, custom: '' })} />
            {amounts.map(cents => (
              <Chip key={cents} label={formatCents(cents).replace(',00', '')} selected={!typed && given === cents} disabled={sending} style={styles.choice}
                onPress={() => change({ ...payment, given: cents, custom: '' })} />
            ))}
          </CafeGrid>
        </View>
        <View style={styles.fields}>
          <Field label="Anders gegeben" value={custom} placeholder="0,00" keyboardType="decimal-pad" tabular disabled={sending} style={styles.field}
            trailing={<Txt tone="secondary">€</Txt>} error={typed && paid === undefined ? 'Bitte einen Betrag wie 12,50 eingeben.' : undefined}
            onChangeText={value => update({ ...payment, custom: value })} />
          <View style={[styles.field, styles.back]} accessibilityLiveRegion="polite">
            <Txt variant="callout" weight="semibold" tone="secondary">{back !== undefined && back < 0 ? 'Es fehlen' : 'Rückgeld'}</Txt>
            <Txt variant={returned.length < 9 ? 'largeTitle' : 'title'} tabular color={back !== undefined && back < 0 ? color.attentionText : color.ink}>{returned}</Txt>
          </View>
        </View>
      </> : device ? null : (
        <Banner tone="info">Nimm den Betrag am Kartengerät ein. Bestätige erst, wenn das Gerät die Zahlung angenommen hat.</Banner>
      )}
    </Sheet>
  );
}

/** Offener Vorgang ohne Bestätigung, bei Karte in der Ansicht für den Gast. Bis er geklärt ist, geht an diesem Gerät nichts anderes. */
export function SaleNotice({ sales, state, online, card, venue = '' }: { sales: SaleClient; state?: SaleSnapshot; online: boolean; card?: Board['card']; venue?: string }) {
  const { pending, unclear, sending, reason } = state ?? {};
  const charge = cardSale(pending);
  if (state && (charge || state.verdict)) return (
    <GuestCharge {...{ venue, online, card }} verdict={state.verdict} reason={state.reason} outcome={state.outcome} phone={state.phone}
      charge={charge ? { card: charge.card, amountCents: charge.command.totalCents + charge.command.tipCents } : undefined}
      answer={sales.simulate} cancel={sales.cancelCard} check={sales.retry} done={sales.handBack}
      again={state.verdict && !state.verdict.paid && state.verdict.again ? sales.retryCard : undefined} />
  );
  if (!pending || !unclear) return null;
  const sold = pending.kind === 'verkauf' ? pending : undefined;
  const due = sold ? sold.command.totalCents + sold.command.tipCents : 0;
  const back = sold && sold.givenCents !== null ? sold.givenCents - due : 0;
  return (
    <Sheet visible dismissible={false} onClose={() => {}} title={sold ? 'Verkauf noch nicht bestätigt' : 'Storno noch nicht bestätigt'}
      footer={<Button title="Erneut prüfen" testID="sale-retry" loading={sending} disabled={!online} onPress={sales.retry} />}>
      <Banner tone="attention">
        {sold ? 'Nicht noch einmal kassieren. Die Kasse fragt denselben Vorgang erneut ab, er wird nur einmal gebucht.'
          : `Der Storno zu Beleg ${pending.kind === 'storno' ? pending.number : ''} wird erneut abgefragt. Er wird nur einmal gebucht.`}
      </Banner>
      {sold ? (
        <View>
          <AmountRow strong label={sold.command.method === 'bar' ? 'Bar bezahlt' : 'Mit Karte bezahlt'} cents={due} />
          {back > 0 ? <AmountRow label="Rückgeld" cents={back} /> : null}
        </View>
      ) : null}
      <Txt variant="callout" tone="secondary">
        {!online ? 'Die Kasse wartet auf die Verbindung und prüft dann von selbst.' : sending ? 'Antwort wird abgewartet …' : reason || 'Die Kasse prüft gleich noch einmal.'}
      </Txt>
    </Sheet>
  );
}

/** Abschluss eines Verkaufs: Rückgeld groß, dann sofort weiter. */
export function SaleDone({ view, sales, state, showReceipt }: { view: ShiftView; sales: SaleClient; state: SaleSnapshot; showReceipt: () => void }) {
  const fresh = useFreshView();
  const { done } = state;
  if (!done) return null;
  const { receipt, late } = done;
  const back = changeOf(done);
  const amount = formatCents(back ?? receipt.totalCents + receipt.tipCents);
  return (
    <SharedFrame {...view} title="Verkauf" quiet
      footer={
        <View style={styles.next}>
          <Button title="Beleg ansehen" size="md" variant="secondary" style={styles.view} onPress={() => { if (!fresh()) showReceipt(); }} />
          <Button title="Nächster Verkauf" testID="sale-next" style={styles.forward} onPress={() => { if (!fresh()) sales.next(); }} />
        </View>
      }>
      <ScanStop>Tippe zuerst auf „Nächster Verkauf“.</ScanStop>
      {late ? <Banner tone="attention">Der Abbruch kam zu spät. Die Karte war schneller, der Verkauf ist bezahlt.</Banner> : null}
      <View testID="sale-done" style={styles.done}>
        <Icon name="check-circle" size={40} color={color.positiveText} />
        <View style={look.center}>
          <Txt variant="headline" accessibilityRole="header">{back === undefined ? 'Mit Karte bezahlt' : back ? 'Rückgeld' : 'Passend bezahlt'}</Txt>
          <Txt variant={amount.length < 9 ? 'display' : 'largeTitle'} tabular align="center">{back === 0 ? formatCents(receipt.totalCents + receipt.tipCents) : amount}</Txt>
        </View>
        <View style={styles.facts}>
          <View style={styles.row}>
            <Txt variant="headline" style={styles.label}>Beleg</Txt>
            <Txt variant="headline" tabular>{receiptNumber(receipt)}</Txt>
          </View>
          {back ? <AmountRow label="Bar erhalten" cents={done.givenCents ?? 0} /> : null}
          {back || receipt.tipCents ? <AmountRow label="Verkauf" cents={receipt.totalCents} /> : null}
          {receipt.tipCents ? <AmountRow label="Trinkgeld" cents={receipt.tipCents} /> : null}
          <Txt variant="caption" tone="secondary">{receipt.reversedByReceiptId ? 'Dieser Beleg ist storniert.'
            : view.state.board?.card?.simulated ? 'Testbeleg, es wurde kein Geld bewegt.' : 'Testbeleg, kein Gästebeleg.'}</Txt>
        </View>
      </View>
    </SharedFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.sm, minHeight: 28 },
  label: { flexShrink: 1 },
  pair: { flexDirection: 'row', gap: space.xs },
  quiet: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.xs },
  modes: { flexDirection: 'row', gap: 6 },
  mode: { minHeight: touchTarget },
  choice: { minHeight: touchTarget + 4 },
  half: { flexGrow: 1, flexBasis: 0 },
  /** Am iPad stehen Verzehrart und Zahlart nebeneinander, am Handy untereinander. */
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  group: { flexGrow: 1, flexBasis: 230 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  field: { flexGrow: 1, flexBasis: 140 },
  back: { alignItems: 'flex-end', gap: space.xxs },
  next: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  view: { flexGrow: 1, flexBasis: 170 },
  forward: { flexGrow: 2, flexBasis: 230 },
  done: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingVertical: space.lg },
  facts: { width: '100%', maxWidth: 360, gap: 2 },
});
