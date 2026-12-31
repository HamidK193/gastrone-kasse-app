import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Line } from '../../../../packages/shift/live';
import { lineKey } from '../../../../packages/shift/order-options';
import { Button, Icon, IconButton, PressableScale, Sheet, Stepper, Txt, color, elevation, formatCents, radius, space, useLayoutMetrics, useMotion } from './design/index';
import { draftLine, folderTile, fullSend, orderBar, reviewRow, sidePanel, touchTarget, wordWidth } from './cafe-density';
import { DraftPhoto } from './cafe-photo';
import { nearestOffset, reveal, unfoldedOffset, type RowView, type Scroller } from './cafe-reveal';
import { maxQuantity, stationName } from './shared-order';

export type DraftLine = {
  line: Line; name: string;
  station?: 'bar' | 'kueche';
  quote?: { cents: number; labels: string[] } | null;
  /** Kennung des Artikelfotos. */
  photo?: string;
  /** Preis, den die Zeile vor einer Änderung im Sortiment hatte. */
  before?: number;
  /** Auswahl und Notiz ändern, zu einer anderen Gruppe verschieben. */
  onEdit?: () => void; onMove?: () => void;
};

/** Zeile, an der etwas zu klären ist. Jedes neue Objekt holt Minus und Plus wieder dorthin und die Zeile ins Bild. */
export type DraftFocus = { key: string };

const amountOf = (line: Line) => `${line.quantity}×${lineKey(line)}`;

/**
 * Zuletzt berührte Zeile: angetippt, neu oder in der Menge geändert, beim Öffnen die unterste oder die aus `focus`. Nach dem
 * Entfernen gibt es keine, damit ein Doppeltipp auf Minus nicht die Zeile trifft, die nachrückt.
 */
function useTouched(lines: Line[], focus?: DraftFocus) {
  const amounts = lines.map(amountOf);
  const last = lines.at(-1);
  const [touched, set] = useState({ amounts, key: focus?.key ?? (last && lineKey(last)), focus });
  const known = new Set(touched.amounts);
  const changed = lines.filter((_, index) => !known.has(amounts[index])).at(-1);
  const kept = lines.some(line => lineKey(line) === touched.key) ? touched.key : undefined;
  const asked = focus && focus !== touched.focus ? focus.key : undefined;
  const current = { amounts, key: asked ?? (changed ? lineKey(changed) : kept), focus };
  if (asked || changed || current.key !== touched.key || amounts.length !== touched.amounts.length) set(current);
  return [current.key, (key: string) => set({ amounts, key, focus })] as const;
}

/**
 * Hält die Zeile mit Minus und Plus im Bild. Was zu klären ist (`focus`), steht danach in der Mitte. Sonst rollt nur die Seitenspalte: Eine
 * Zeile, die durch das Raster, einen Scan oder das Auswahlblatt dazukommt oder ihre Menge ändert, rückt so kurz wie möglich ganz herein.
 * Ein Tipp in der Liste selbst rollt nicht, sonst rutschte die Taste unter dem Finger weg. Nur wenn die aufgeklappte Zeile unten
 * abgeschnitten ist, folgt sie nach dem Schutz vor Doppeltipps.
 */
function useRowInView(lines: Line[], { focus, scroller, beside, reduced }: {
  focus?: DraftFocus; scroller?: React.RefObject<Scroller | null>; beside: boolean; reduced: boolean;
}) {
  /** Die Zeile mit Minus und Plus. Jede Zeile, zu der gerollt wird, ist zugleich diese. */
  const shown = useRef<RowView>(null);
  const seen = useRef<{ amounts: string[]; focus?: DraftFocus }>({ amounts: [] });
  /** Menge, die ein Tipp in der Zeile selbst ergibt. */
  const own = useRef<string>(undefined);
  const unfolding = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!focus) return undefined;
    // Eine eben geöffnete Ansicht liegt am Gerät erst im nächsten Bild fertig da.
    const frame = requestAnimationFrame(() => { void reveal(shown.current, scroller?.current, !reduced); });
    return () => cancelAnimationFrame(frame);
  }, [focus, scroller, reduced]);
  const settle = () => {
    clearTimeout(unfolding.current);
    unfolding.current = undefined;
  };
  const amounts = lines.map(amountOf);
  useEffect(() => {
    const before = seen.current;
    seen.current = { amounts, focus };
    const changed = amounts.filter(amount => !before.amounts.includes(amount));
    const tapped = own.current;
    if (changed.length) own.current = undefined;
    // Mehrere neue Zeilen zugleich: Ein Tisch oder ein geparkter Verkauf wurde geöffnet, die Liste bleibt oben.
    if (!beside || changed.length !== 1 || changed[0] === tapped || focus !== before.focus) return undefined;
    settle();
    const frame = requestAnimationFrame(() => { void reveal(shown.current, scroller?.current, !reduced, nearestOffset); });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Nur eine andere Menge zählt, nicht jedes neue Bild der Liste.
  }, [amounts.join()]);
  useEffect(() => settle, [focus]);
  /** Jeder weitere Tipp in der Zeile schiebt das Rollen hinaus. */
  const unfold = () => {
    settle();
    unfolding.current = setTimeout(() => {
      unfolding.current = undefined;
      void reveal(shown.current, scroller?.current, !reduced, unfoldedOffset);
    }, folderTile.settle);
  };
  /** Tipp auf Minus oder Plus. Die neue Menge zählt dann nicht als Änderung von außen. */
  const stepped = (line: Line, delta: -1 | 1) => {
    own.current = amountOf({ ...line, quantity: line.quantity + delta });
    if (unfolding.current !== undefined) unfold();
  };
  return { shown, unfold, stepped };
}

/**
 * Bon als ruhige Liste, im Verkauf und am Tisch dieselbe: je Zeile Menge, Foto, Name und Preis, dazwischen feine Linien ab dem Namen.
 * Antippen ändert Auswahl und Notiz. Minus und Plus stehen nur in der zuletzt berührten Zeile unter dem Preis, Menge und Foto holen sie
 * dorthin. Neben einer langen Auswahl rutschen sie eine Zeile tiefer.
 *
 * Die Tippfläche zum Bearbeiten liegt unter dem Text der ganzen Zeile, die übrigen Knöpfe liegen darüber und nie darin.
 */
export function DraftLines({ entries, disabled, locked = false, limit = maxQuantity, focus, scroller, photos = false, beside = false, onStep }: {
  entries: DraftLine[]; disabled: boolean; focus?: DraftFocus;
  /** Rollbereich, in dem die Liste liegt. */
  scroller?: React.RefObject<Scroller | null>;
  /** Menge darf nur noch sinken (bereits bezahlt). */
  locked?: boolean;
  limit?: number;
  /** Mit Foto oder Ersatzfeld in jeder Zeile. */
  photos?: boolean;
  /** In der Seitenspalte: ohne eigenen Kasten über die ganze Breite ihrer Fläche. */
  beside?: boolean;
  onStep: (line: Line, delta: -1 | 1) => void;
}) {
  const [active, touch] = useTouched(entries.map(entry => entry.line), focus);
  const removed = useRef(0);
  const { reduced } = useMotion();
  const { fontScale = 1 } = useLayoutMetrics();
  const { shown, unfold, stepped } = useRowInView(entries.map(entry => entry.line), { focus, scroller, beside, reduced });
  if (!entries.length) return null;
  const list = (
    <>
      {entries.map(({ line, name, station, quote, before, photo, onEdit, onMove }, index) => {
        const key = lineKey(line);
        const label = [name, ...quote?.labels ?? []].join(', ');
        /** Nach dem Entfernen rücken die Zeilen nach, ein zweiter Tipp öffnet dann nichts. */
        const pick = (then?: () => void) => () => {
          if (Date.now() - removed.current < folderTile.settle) return;
          touch(key);
          if (beside && key !== active) unfold();
          then?.();
        };
        const step = (delta: -1 | 1) => () => {
          if (delta < 0 && line.quantity === 1) removed.current = Date.now();
          stepped(line, delta);
          onStep(line, delta);
        };
        const editable = !!onEdit && !disabled;
        const problem = !station ? 'Nicht verfügbar' : !quote ? 'Bitte Auswahl bearbeiten' : undefined;
        const details = !!quote?.labels.length || !!problem || before !== undefined;
        return (
          <View key={key} ref={key === active ? shown : undefined} testID="cafe-review-line" style={[styles.row, { minHeight: photos ? reviewRow.height : reviewRow.plain }]}>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Menge ändern: ${label}`} accessibilityState={{ expanded: key === active }} focusStyle={styles.focus}
              style={({ pressed }) => [styles.lead, pressed ? styles.pressed : null]} onPress={pick()}>
              <Txt variant="callout" weight="semibold" tabular color={color.accentText} style={styles.quantity}>{line.quantity}×</Txt>
              {photos ? <DraftPhoto photo={photo} station={station} /> : null}
            </PressableScale>
            <PressableScale accessibilityRole="button" accessibilityLabel={editable ? `${label} bearbeiten` : label} accessibilityHint={station ? stationName[station] : undefined}
              scaleTo={1} focusStyle={styles.focus} style={({ pressed }) => [styles.edit, pressed ? styles.pressed : null]} onPress={pick(editable ? onEdit : undefined)}
              // VoiceOver tippt sonst auf die Mitte der Zeile, dort können Minus und Plus liegen.
              onAccessibilityTap={pick(editable ? onEdit : undefined)} />
            <View style={styles.body}>
              {index ? <View style={styles.line} /> : null}
              <View aria-hidden style={styles.top}>
                <Txt variant="callout" weight="semibold" style={[styles.name, { flexBasis: wordWidth(name, reviewRow.name.fontSize, fontScale) }]}>{name}</Txt>
                {quote ? <Txt variant="callout" weight="medium" tabular style={styles.price}>{formatCents(quote.cents * line.quantity)}</Txt> : null}
              </View>
              {details || key === active ? (
                <View style={[styles.foot, key === active ? styles.raised : null]}>
                  {details ? (
                    <View aria-hidden style={[styles.details, key === active ? styles.beside : null]}>
                      {quote?.labels.length ? <Txt variant="caption" tone="secondary" style={reviewRow.detail}>{quote.labels.join(' · ')}</Txt> : null}
                      {problem ? <Txt variant="caption" weight="semibold" tone="critical" style={reviewRow.detail}>{problem}</Txt>
                        : before !== undefined ? <Txt variant="caption" weight="semibold" color={color.attentionText} tabular style={reviewRow.detail}>Neuer Preis, vorher {formatCents(before * line.quantity)}</Txt> : null}
                    </View>
                  ) : null}
                  {key === active ? (
                    <View style={styles.keys}>
                      {onMove ? (
                        <IconButton icon="swap" size="sm" iconColor={color.inkSecondary} disabled={disabled || !quote}
                          accessibilityLabel={`${name} · Position verschieben`} onPress={onMove} />
                      ) : null}
                      <Stepper value={line.quantity} min={1} max={locked ? line.quantity : limit} removeAtMin size="xs"
                        onIncrement={step(1)} onDecrement={step(-1)} accessibilityLabel={label} disabled={disabled ? !locked : false} />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </>
  );
  // Außen der Schatten, innen der Beschnitt für gedrückte Zeilen an den runden Ecken.
  return beside ? <View style={styles.wide}>{list}</View> : <View style={styles.block}><View style={styles.clip}>{list}</View></View>;
}

/** Auf schmalen Handys fehlt neben Anzahl und Summe der Platz. Vorgelesen wird immer der ganze Name. */
const shortTitle = { 'Bestellung senden': 'Senden', 'Tisch öffnen': 'Öffnen' };

/**
 * Senden ohne Zwischenschritt. Am Handy eine Zeile: links Anzahl und Summe, sie öffnen und schließen den Entwurf (`toggle`),
 * rechts der Knopf. In der Seitenspalte liegt der Entwurf schon da, dort steht die Summe über dem Knopf.
 */
export function OrderBar({ quantity, total, open = false, toggle, title = 'Bestellung senden', discard, disabled, onSend }: {
  quantity: number; total: number | null; open?: boolean; toggle?: () => void; title?: keyof typeof shortTitle; disabled: boolean; onSend: () => void;
  /** Papierkorb links vom Knopf. Am Handy steht er im Kopf des Entwurfs. */
  discard?: React.ReactNode;
}) {
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const pieces = `${quantity} Artikel`;
  const sum = total === null ? undefined : formatCents(total);
  const send = (
    <Button title={toggle && !fullSend(width, fontScale) ? shortTitle[title] : title} size={toggle ? 'md' : 'lg'} testID="order-send" disabled={disabled} style={[styles.send, toggle ? styles.low : null]} onPress={onSend}
      accessibilityLabel={[title, pieces, sum].filter(Boolean).join(', ')} />
  );
  if (!toggle) return (
    <View style={styles.stack}>
      <View style={styles.sum}>
        <View style={styles.count}>
          <Txt variant="callout" weight="semibold">Gesamt</Txt>
          <Txt variant="caption" tone="secondary" tabular>{pieces}</Txt>
        </View>
        {sum ? <Txt variant="figure" tabular rounded maxFontSizeMultiplier={1.5} style={[styles.total, orderBar.sum]}>{sum}</Txt>
          : <Txt variant="headline" tone="critical" style={styles.total}>Bitte prüfen</Txt>}
      </View>
      <View style={styles.bar}>
        {discard}
        {send}
      </View>
    </View>
  );
  return (
    <View style={styles.bar}>
      <PressableScale testID="order-draft" accessibilityRole="button" haptic="tap" accessibilityState={{ expanded: open }} aria-expanded={open}
        accessibilityLabel={['Entwurf', pieces, sum ?? 'bitte prüfen'].join(', ')} accessibilityHint={open ? 'Zurück zu den Artikeln' : 'Ändern, verschieben oder verwerfen'}
        style={({ pressed }) => [styles.draft, pressed ? styles.draftPressed : null]} onPress={toggle}>
        <View>
          <Txt variant="callout" weight="semibold" tabular style={styles.draftCount}>{pieces}</Txt>
          <Txt variant="caption" tone={sum ? 'secondary' : 'critical'} tabular style={styles.draftSum}>{sum ?? 'Bitte prüfen'}</Txt>
        </View>
        <Icon name={open ? 'chevron-down' : 'chevron-up'} size={16} color={color.inkSecondary} />
      </PressableScale>
      {send}
    </View>
  );
}

/** Papierkorb für den ganzen Entwurf. Fragt immer nach. */
export function DiscardDraft({ quantity, disabled, onDiscard, title = 'Entwurf verwerfen', open = 'gesendet', large = false }: {
  quantity: number; disabled: boolean; onDiscard: () => void; title?: string;
  /** Was mit den Artikeln noch nicht geschehen ist. */
  open?: string;
  /** Als Fläche neben „Bestellung senden“, sonst nur das Symbol. */
  large?: boolean;
}) {
  const [asking, ask] = useState(false);
  return (
    <>
      <IconButton icon="trash" {...(large ? { size: 'lg', variant: 'tonal', style: styles.trash } as const : {})} iconColor={color.inkSecondary} accessibilityLabel={title} disabled={disabled} onPress={() => ask(true)} />
      {asking ? (
        <Sheet visible title={title + '?'} onClose={() => ask(false)}
          description={quantity === 1 ? `Der Artikel wurde noch nicht ${open}.` : `${quantity} Artikel wurden noch nicht ${open}.`}
          footer={<>
            <Button title="Verwerfen" size="md" variant="danger" disabled={disabled} onPress={() => { ask(false); onDiscard(); }} />
            <Button title="Abbrechen" size="sm" variant="quiet" onPress={() => ask(false)} />
          </>} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.resting },
  clip: { paddingVertical: space.xxs, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden' },
  // Bis an den Rand der Fläche, auch die gedrückte Zeile.
  wide: { marginHorizontal: -sidePanel.padding },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  pressed: { backgroundColor: color.surfacePressed },
  // Der Beschnitt der Liste würde einen Rahmen außerhalb verdecken.
  focus: { outlineOffset: -2 },
  // Menge und Foto. Liegt über der Tippfläche der Zeile, die links darunter durchläuft.
  lead: { zIndex: 1, minWidth: touchTarget, flexDirection: 'row', alignItems: 'center', paddingRight: reviewRow.gap / 2 },
  // Zweistellige Mengen und große Schrift machen die Spalte breiter, statt umzubrechen.
  quantity: { minWidth: reviewRow.quantity, paddingLeft: space.md, paddingRight: 2, lineHeight: 20 },
  edit: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  body: { flex: 1, minWidth: 0, justifyContent: 'center', paddingVertical: reviewRow.padding, paddingLeft: reviewRow.gap / 2, paddingRight: space.md, pointerEvents: 'box-none' },
  line: { position: 'absolute', top: 0, left: reviewRow.gap / 2, right: space.md, height: 1, backgroundColor: draftLine, pointerEvents: 'none' },
  // Bräche ein Wort des Namens um, rutscht der Preis in die nächste Zeile.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: space.xs, pointerEvents: 'none' },
  name: { flexGrow: 1, flexShrink: 1, minWidth: 0, ...reviewRow.name },
  price: { marginLeft: 'auto', ...reviewRow.name },
  // Passt die Auswahl nicht neben die Tasten, stehen sie darunter.
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: space.xs, pointerEvents: 'box-none' },
  raised: { marginTop: -reviewRow.lift, marginBottom: -reviewRow.drop },
  details: { flexGrow: 1, flexShrink: 1, minWidth: 0, pointerEvents: 'none' },
  beside: { paddingTop: reviewRow.lift },
  // Die sichtbare Kapsel des Zählers beginnt 4 weiter innen und schließt so mit dem Preis ab.
  keys: { height: reviewRow.keys, marginLeft: 'auto', marginRight: -4, flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  stack: { gap: space.sm },
  sum: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.xs, paddingHorizontal: space.xxs },
  count: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  total: { marginLeft: 'auto' },
  trash: { borderRadius: radius.md },
  bar: { flexDirection: 'row', gap: space.xs },
  draft: { minHeight: orderBar.phone, flexDirection: 'row', alignItems: 'center', columnGap: space.xs, paddingLeft: space.sm, paddingRight: 10,
    borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.resting },
  draftCount: { lineHeight: 18 },
  draftSum: { lineHeight: 16 },
  draftPressed: { backgroundColor: color.surfacePressed, ...elevation.pressed },
  send: { flex: 1, minWidth: 0, paddingHorizontal: space.sm },
  low: { minHeight: orderBar.phone },
});
