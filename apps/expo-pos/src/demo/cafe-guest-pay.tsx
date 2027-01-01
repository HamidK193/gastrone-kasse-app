// Ansicht für den Gast bei Kartenzahlung (AUSBAU-22-12, Abschnitt 25): Trinkgeld, Karte hinhalten, Ergebnis. Sie füllt den Bildschirm,
// zeigt nur die eigene Rechnung und führt allein über „Zurück“ zur Bedienung. Den Versuch selbst steuert cafe-card-run.ts.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Board, CardOutcome } from '../../../../packages/shift/live';
import { cancellable, guestStatus, type CardAttempt, type Verdict } from './cafe-card';
import type { CardView } from './cafe-card-run';
import { CardAnswers } from './cafe-card-view';
import { tipOf, tipSteps, type Tip } from './cafe-cash';
import { touchTarget } from './cafe-density';
import { useFreshView } from './cafe-fresh';
import {
  avoidKeyboard, Button, Field, Icon, OnSurface, PressableScale, sheetGuard, Txt, color, elevation, formatCents, radius, space, useLayoutMetrics, useSheetGuest,
  type IconName,
} from './design/index';

/**
 * „Dem Gast zeigen“. Liest das iPhone die Karte selbst, wartet die Ansicht, bis es bereit ist: `prepare` meldet dann nichts, sonst den Satz
 * für die Bedienung. `wanted`: Die Karte über das Gerät ist noch gewählt. Wer inzwischen anders kassiert, bekommt die Ansicht nicht mehr.
 */
export function useGuestOpen(prepare: (() => Promise<string>) | undefined, wanted: boolean, show: () => void) {
  const [{ waiting, trouble }, set] = useState({ waiting: false, trouble: '' });
  const latest = useRef({ prepare, show });
  useEffect(() => { latest.current = { prepare, show }; });
  if (!wanted && (waiting || trouble)) set({ waiting: false, trouble: '' });
  useEffect(() => {
    if (!waiting) return undefined;
    let ended = false;
    void Promise.resolve(latest.current.prepare?.() ?? '').then(text => {
      if (ended) return;
      set({ waiting: false, trouble: text });
      if (!text) latest.current.show();
    });
    return () => { ended = true; };
  }, [waiting]);
  return { waiting, trouble, open: () => { if (prepare) set({ waiting: true, trouble: '' }); else show(); } };
}
/** Steht im Blatt der Bedienung über „Dem Gast zeigen“, solange sich das iPhone verbindet. */
export function PhoneWaits({ waiting }: { waiting: boolean }) {
  return waiting ? <Txt testID="phone-waits" variant="caption" tone="secondary" align="center" accessibilityLiveRegion="polite">Das iPhone macht sich für Karten bereit …</Txt> : null;
}

/** Breite des Inhalts am iPad, am Handy der Rand links und rechts. */
const column = 440, edge = space.lg;
const sizes = [['display', 48], ['largeTitle', 32]] as const;
/** Größte Schrift, in der der Betrag auch bei großer Geräteschrift in eine Zeile passt. */
export function amountVariant(amount: string, width: number, fontScale = 1) {
  const room = Math.min(width - 2 * edge, column);
  return sizes.find(([, size]) => amount.length * size * fontScale * 0.58 <= room)?.[0] ?? 'title';
}

/**
 * Eigenes Fenster über allem, auch über der Navigation. `back`: Zurück-Taste am Gerät, ohne Angabe bleibt sie ohne Wirkung. Es öffnet wie
 * jedes Blatt (`transparent`), damit beide am iPhone im selben Moment wechseln können. Den Hintergrund deckt der Inhalt.
 */
function GuestWindow({ back, children }: { back?: () => void; children: React.ReactNode }) {
  const scanner = useSheetGuest();
  // Der zweite Tipp auf „Zurück“ oder „Zurück an die Bedienung“ gilt nichts, was dahinter liegt.
  useEffect(() => () => { sheetGuard.closed = Date.now(); }, []);
  return (
    <OnSurface as={false}>
      <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => back?.()}>
        <KeyboardAvoidingView behavior={avoidKeyboard} style={styles.root}>
          {scanner}
          {children}
        </KeyboardAvoidingView>
      </Modal>
    </OnSurface>
  );
}

type PageProps = {
  /** Name des Betriebs. */
  venue: string;
  /** Kleine Taste oben für die Bedienung. */
  back?: () => void; leaving?: boolean;
  /** Satz, der beim Erscheinen vorgelesen wird. */
  spoken: string;
  footer: React.ReactNode; children: React.ReactNode;
};
function GuestPage({ venue, back, leaving = false, spoken, footer, children }: PageProps) {
  const insets = useSafeAreaInsets();
  // Android und Browser lesen die Live-Bereiche selbst vor.
  useEffect(() => { if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spoken); }, [spoken]);
  return (
    <View testID="guest-pay" accessibilityViewIsModal aria-modal role="dialog" aria-label={`Kartenzahlung bei ${venue}`}
      style={[styles.page, { paddingTop: insets.top + space.xs, paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <View style={styles.head}>
        {back ? <Button testID="guest-pay-back" title="Zurück" icon="chevron-left" size="sm" variant="quiet" disabled={leaving}
          accessibilityHint="Für die Bedienung" onPress={back} /> : null}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" alwaysBounceVertical={false}>
        <Txt variant="callout" weight="semibold" tone="secondary" align="center">{venue}</Txt>
        {children}
      </ScrollView>
      <View style={styles.footer}>{footer}</View>
    </View>
  );
}

function BigAmount({ cents }: { cents: number }) {
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const amount = formatCents(cents);
  return <Txt testID="guest-amount" variant={amountVariant(amount, width, fontScale)} tabular align="center" accessibilityLabel={amount.replace('€', 'Euro')}>{amount}</Txt>;
}

/** Aufschrift, solange kein echtes Gerät angeschlossen ist. */
const testNote = (moved = false) => `Test, es ${moved ? 'wurde' : 'wird'} kein Geld bewegt`;

function TipKey({ testID, title, detail, selected, disabled = false, onPress, wide = false }: {
  testID: string; title: string; detail?: string; selected: boolean; disabled?: boolean; onPress: () => void;
  /** Eigene Zeile, sonst teilen sich die Stufen eine. */
  wide?: boolean;
}) {
  const { fontScale = 1 } = useLayoutMetrics();
  const ink = selected ? color.onAccent : color.ink;
  return (
    <PressableScale testID={testID} haptic="select" disabled={disabled} onPress={onPress} accessibilityRole="radio" aria-checked={selected}
      accessibilityState={{ checked: selected, disabled }} accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.key, wide ? styles.wide : { flexBasis: 84 * Math.max(1, fontScale) }, pressed ? styles.pressed : null,
        selected ? styles.selected : null, disabled ? styles.disabled : null]}>
      <Txt variant="headline" color={ink} align="center">{title}</Txt>
      {detail ? <Txt variant="callout" color={selected ? color.onAccent : color.inkSecondary} tabular align="center">{detail}</Txt> : null}
    </PressableScale>
  );
}

type TipProps = {
  venue: string;
  /** Rechnung ohne Trinkgeld. */
  total: number;
  /** Was die Bedienung gewählt hat, ist hier vorgewählt. */
  tip: Tip; change: (tip: Tip) => void;
  online: boolean; simulated?: boolean;
  /** Startet den Versuch. Ab dann ändert niemand mehr den Betrag. */
  next: () => void; back: () => void;
};
/** Betrag und Trinkgeld. */
export function GuestTip({ venue, total, tip, change, online, simulated = false, next, back }: TipProps) {
  const fresh = useFreshView();
  // Hier lag eben noch „Dem Gast zeigen“. Der zweite Tipp eines Doppeltipps wählt und startet nichts.
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  const tipCents = tipOf(total, tip);
  const typed = typeof tip === 'string';
  const due = formatCents(total + (tipCents ?? 0));
  return (
    <GuestWindow back={back}>
      <GuestPage venue={venue} back={guarded(back)} spoken={`${formatCents(total).replace('€', 'Euro')}. Trinkgeld wählen.`} footer={<>
        {!online ? <Txt variant="callout" weight="semibold" color={color.attentionText} align="center">Keine Verbindung. Gleich geht es weiter.</Txt>
          : simulated ? <Txt variant="caption" tone="secondary" align="center">{testNote()}</Txt> : null}
        <Button testID="guest-pay-next" title={`Weiter · ${due}`} accessibilityLabel={`Weiter, ${due.replace('€', 'Euro')}`} disabled={!online || tipCents === undefined} onPress={guarded(next)} />
      </>}>
        <BigAmount cents={total} />
        <View accessibilityRole="radiogroup" accessibilityLabel="Trinkgeld wählen" style={styles.tips}>
          <Txt variant="callout" weight="semibold" tone="secondary">Trinkgeld</Txt>
          <View style={styles.steps}>
            {tipSteps.filter(step => step).map(step => {
              const cents = tipOf(total, step);
              return <TipKey key={step} testID={`guest-tip-${step}`} title={`${step} %`} detail={cents === undefined ? 'zu hoch' : formatCents(cents)} selected={tip === step}
                disabled={cents === undefined} onPress={guarded(() => change(step))} />;
            })}
          </View>
          <TipKey wide testID="guest-tip-0" title="Kein Trinkgeld" selected={tip === 0} onPress={guarded(() => change(0))} />
          <TipKey wide testID="guest-tip-custom" title="Anderer Betrag" selected={typed} onPress={guarded(() => { if (!typed) change(''); })} />
          {typed ? (
            <Field label="Trinkgeld in Euro" value={tip} placeholder="0,00" keyboardType="decimal-pad" autoFocus tabular trailing={<Txt tone="secondary">€</Txt>}
              error={tip.trim() && tipCents === undefined ? 'Bitte einen Betrag wie 1,50 eingeben.' : undefined} onChangeText={change} />
          ) : null}
        </View>
      </GuestPage>
    </GuestWindow>
  );
}

const Sign = ({ icon, ink, tint }: { icon: IconName; ink: string; tint: string }) => (
  <View style={[styles.sign, { backgroundColor: tint }]}><Icon name={icon} size={36} color={ink} /></View>
);

type ChargeProps = Pick<CardView, 'reason' | 'outcome' | 'phone'> & {
  venue: string; online: boolean; card?: Board['card'];
  /** Offener Versuch. Fehlt er, ist er entschieden und `verdict` da. */
  charge?: { card: CardAttempt; amountCents: number }; verdict: Verdict | null;
  answer: (outcome: CardOutcome) => void; cancel: () => void; check: () => void;
  /** Gerät zurück an die Bedienung, nach „Bezahlt“ und nach einer Ablehnung. */
  done: () => void;
  /** Fehlt, wenn derselbe Betrag nicht noch einmal gesendet werden darf. */
  again?: () => void;
};
/** Karte hinhalten und Ergebnis. Beides bleibt ein Fenster, dahinter ist nie kurz die Kasse zu sehen. */
export function GuestCharge(props: ChargeProps) {
  const { charge, verdict, cancel, done } = props;
  if (verdict) return <GuestWindow back={done}><Outcome key="ergebnis" {...props} verdict={verdict} /></GuestWindow>;
  if (!charge) return null;
  return <GuestWindow back={cancellable(charge.card) ? cancel : undefined}><Holding key="karte" {...props} charge={charge} /></GuestWindow>;
}

function Holding({ venue, online, card, charge, reason, outcome, phone, answer, cancel, check }: ChargeProps & { charge: NonNullable<ChargeProps['charge']> }) {
  // Hier stand eben noch „Weiter“. Der zweite Tipp eines Doppeltipps bricht nichts ab.
  const fresh = useFreshView();
  const guarded = <T extends unknown[]>(act: (...args: T) => void) => (...args: T) => { if (!fresh()) act(...args); };
  const { card: attempt, amountCents } = charge;
  const { title, text, calm } = guestStatus(attempt, { online, reason, simulated: card?.simulated, phone });
  /** Abbruch gewünscht. Bis der Kassendienst antwortet, bleibt der Versuch offen. */
  const stopping = !!attempt.cancel && attempt.state !== 'unklar' && attempt.state !== 'genehmigt';
  const open = cancellable(attempt) || stopping;
  return (
    <GuestPage venue={venue} back={open ? guarded(cancel) : undefined} leaving={stopping} spoken={[formatCents(amountCents).replace('€', 'Euro'), title, text].filter(Boolean).join('. ')}
      footer={open ? <Button testID="card-cancel" title="Abbrechen" size="md" variant="quiet" loading={stopping} onPress={guarded(cancel)} />
        : <Button testID="card-check" title="Erneut prüfen" size="md" variant="secondary" disabled={!online} onPress={guarded(check)} />}>
      <Sign icon="card" ink={color.accentText} tint={color.accentSoft} />
      <BigAmount cents={amountCents} />
      <View testID="card-state" accessibilityLiveRegion="polite" style={styles.words}>
        <Txt variant="title" align="center" color={calm ? color.ink : color.attentionText}>{title}</Txt>
        {text ? <Txt variant="body" tone="secondary" align="center">{text}</Txt> : null}
      </View>
      {card?.simulated ? <Txt variant="callout" weight="semibold" tone="secondary" align="center">{testNote()}</Txt> : null}
      <CardAnswers {...{ attempt, online, card, outcome, phone }} answer={guarded(answer)} />
    </GuestPage>
  );
}

function Outcome({ venue, online, card, verdict, done, again }: ChargeProps & { verdict: Verdict }) {
  const fresh = useFreshView();
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  const amountCents = verdict.paid ? verdict.totalCents + verdict.tipCents : verdict.amountCents;
  const title = verdict.paid ? 'Bezahlt' : verdict.title, text = verdict.paid ? 'Danke' : verdict.text;
  const amount = formatCents(amountCents).replace('€', 'Euro');
  return (
    <GuestPage venue={venue} back={verdict.paid ? undefined : guarded(done)} spoken={`${title}. ${amount}. ${text}`} footer={<>
      {card?.simulated ? <Txt variant="caption" tone="secondary" align="center">{testNote(true)}</Txt> : null}
      {!verdict.paid && again ? <Button testID="guest-pay-again" title="Noch einmal versuchen" disabled={!online} onPress={guarded(again)} />
        : <Button testID="guest-pay-done" title="Zurück an die Bedienung" onPress={guarded(done)} />}
    </>}>
      {verdict.paid ? <Sign icon="check" ink={color.positiveText} tint={color.positiveSoft} /> : <Sign icon="x" ink={color.attentionText} tint={color.attentionSoft} />}
      <View testID="guest-verdict" accessibilityLiveRegion="polite" style={styles.words}>
        <Txt variant="title" align="center" accessibilityRole="header">{title}</Txt>
        <BigAmount cents={amountCents} />
        <Txt variant={verdict.paid ? 'title' : 'body'} tone={verdict.paid ? 'primary' : 'secondary'} align="center">{text}</Txt>
      </View>
      {verdict.paid && verdict.tipCents ? (
        <View style={styles.sums}>
          {([['Bestellung', verdict.totalCents], ['Trinkgeld', verdict.tipCents]] as const).map(([label, cents]) => (
            <View key={label} style={styles.sum}>
              <Txt variant="body" tone="secondary">{label}</Txt>
              <Txt variant="body" tabular>{formatCents(cents)}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </GuestPage>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.canvas },
  page: { flex: 1, width: '100%', maxWidth: column + 2 * edge, alignSelf: 'center' },
  head: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', paddingHorizontal: edge - space.sm },
  scroll: { flex: 1 },
  // Der Inhalt steht in der Mitte und rollt erst, wenn er bei großer Schrift nicht mehr passt.
  body: { flexGrow: 1, justifyContent: 'center', gap: space.lg, paddingHorizontal: edge, paddingVertical: space.md },
  footer: { gap: space.xs, paddingHorizontal: edge, paddingTop: space.sm },
  tips: { gap: space.xs },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  key: { flexGrow: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xxs, paddingVertical: space.xs,
    borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.resting },
  wide: { minHeight: 52 },
  pressed: { backgroundColor: color.surfacePressed },
  selected: { backgroundColor: color.accent },
  disabled: { opacity: 0.4 },
  sign: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  words: { alignItems: 'center', gap: space.xs },
  sums: { gap: space.xxs },
  sum: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.sm },
});
