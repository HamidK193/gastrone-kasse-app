import React, { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { Board, ShiftClient, Snapshot, Ticket } from '../../../../packages/shift/live';
import { lineKey, lineName, lineOptions, linePrice } from '../../../../packages/shift/order-options';
import { previewLink, previewMode } from '../../../../packages/shift/preview';
import {
  Banner, Button, Icon, IconButton, PressableScale, Screen, Segmented, StatusBadge, Txt, color, elevation, formatCents, radius, space,
  tone as tones, useLayoutMetrics, type IconName,
} from './design/index';
import type { Checkout } from './cafe-checkout';
import { confirmation, orderRow } from './cafe-density';
import { CafePage } from './cafe-layout';
import type { Hint } from './cafe-ready';
import type { Scroller } from './cafe-reveal';
import { stationName, totalFor, type Workstation } from './shared-order';

export interface ShiftView {
  cafe?: {
    profile: typeof import('./pilot').pilot; roleName: string; checkout?: Checkout; demoMenu?: () => void;
    /** Navigation, je nach Breite unten (`tabs`) oder links (`nav`), in den Einstellungen deren eigene (`rail`). */
    tabs: React.ReactNode; nav?: React.ReactNode; rail?: React.ReactNode;
    /** Offene Zahlung, offener Verkauf und das Demo-Menü, auf jeder Breite und in jeder Ansicht. */
    notices?: React.ReactNode;
    /** Meldung von anderen Geräten. Eine eigene Bestätigung geht vor. */
    hint?: Hint;
    /** Weg zu Profil und Abmelden auf einem Gerät ohne Leiste unten. */
    account?: () => void;
    /** Ruhige Zeile über den Übersichten, etwa zu einem Tag ohne Abschluss. Störungen gehen vor. */
    reminder?: { text: string; open: () => void };
  };
  client: ShiftClient;
  state: Snapshot;
  station: Workstation;
  city?: string;
}

const connection = {
  connecting: 'Verbinde …',
  online: 'Live',
  offline: 'Offline',
  pending: 'Sende …',
  uncertain: 'Unklar',
};
const stations = (['service', 'kueche', 'bar'] as const).map(value => ({ value, label: stationName[value] }));

const needsRetry = (state: Snapshot) => state.status === 'offline' || state.status === 'uncertain';

/** Störungen und abgelehnte Vorgänge bleiben über dem Inhalt stehen, bis sie geklärt oder geschlossen sind. */
function Notice({ client, state }: ShiftView) {
  const { status, error, message } = state;
  const retry = needsRetry(state);
  if (!retry && !(message && error)) return null;
  return (
    <Banner
      tone="attention"
      onDismiss={status === 'online' ? () => client.dismiss() : undefined}
      action={retry ? {
        label: status === 'uncertain' ? 'Vorgang prüfen' : 'Neu laden',
        onPress: () => client.refresh(),
      } : undefined}
    >
      {message || (status === 'offline' ? 'Verbindung unterbrochen.' : 'Noch keine Bestätigung erhalten.')}
    </Banner>
  );
}

/** Einzeilige Rückmeldung. Mit `dismiss` ist der Vorgang erledigt und sie lässt sich antippen und schließen. */
function Pill({ text, dismiss, icon = dismiss ? 'check-circle' : 'info' }: { text: string; dismiss?: () => void; icon?: IconName }) {
  const ink = dismiss ? color.positiveText : color.accentText;
  const body = (
    <>
      <Icon name={icon} size={16} color={ink} />
      <Txt variant="caption" weight="semibold" color={ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.message}>{text}</Txt>
    </>
  );
  const box = [styles.confirmation, dismiss ? styles.done : styles.waiting];
  return dismiss ? (
    <PressableScale accessibilityRole="button" accessibilityLabel={text} accessibilityHint="Schließt den Hinweis"
      accessibilityLiveRegion="polite" hitSlop={4} style={box} onPress={dismiss}>{body}</PressableScale>
  ) : <View accessibilityLiveRegion="polite" style={box}>{body}</View>;
}

/** Ergebnis einer Aktion außerhalb der Schicht, etwa „Pausiert · Latte“. Je Ergebnis ein neues Objekt, dann zählt die Zeit neu. */
export type Done = { text: string; dismiss: () => void };
function Finished({ text, dismiss, icon }: Done & { icon?: IconName }) {
  useEffect(() => {
    const timer = setTimeout(dismiss, confirmation.milliseconds);
    return () => clearTimeout(timer);
  }, [dismiss]);
  return <Pill text={text} dismiss={dismiss} icon={icon} />;
}

const confirmed = (state: Snapshot) => !state.error && !needsRetry(state) ? state.message : '';

/** Rückmeldung zu einem Vorgang der Schicht. Eine Bestätigung verschwindet von selbst oder beim Antippen. */
function Confirmation({ client, state }: ShiftView) {
  const { status } = state;
  const shown = confirmed(state);
  const done = !!shown && status === 'online';
  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => client.dismiss(), confirmation.milliseconds);
    return () => clearTimeout(timer);
  }, [client, done, shown]);
  return shown ? <Pill text={shown} dismiss={done ? () => client.dismiss() : undefined} /> : null;
}

/** Bleibt stehen, bis es erledigt ist. Es sperrt nichts und drängt sich nicht vor. */
function Reminder({ text, open }: { text: string; open: () => void }) {
  return (
    <PressableScale testID="unclosed-day" accessibilityRole="button" accessibilityLabel={text} accessibilityHint="Öffnet den Kassenabschluss" style={styles.reminder} onPress={open}>
      <Icon name="clock" size={16} color={color.attentionText} />
      <Txt variant="caption" weight="semibold" color={color.attentionText} style={styles.message}>{text}</Txt>
      <Icon name="chevron-right" size={16} color={color.attentionText} />
    </PressableScale>
  );
}

interface FrameProps extends ShiftView {
  children?: React.ReactNode;
  title?: string;
  onBack?: () => void;
  footer?: React.ReactNode;
  side?: React.ReactNode;
  sideFooter?: React.ReactNode;
  /** Kurze Seitenspalte: nur so hoch wie ihr Inhalt. */
  sideFit?: boolean;
  /** Mit jedem neuen Wert beginnt die Seitenspalte wieder oben. */
  sideKey?: string;
  tools?: React.ReactNode;
  list?: (inset: ViewStyle) => React.ReactNode;
  scrollKey?: string;
  /** Mit jedem neuen Wert springt der Inhalt nach oben. */
  toTop?: number;
  /** Verweis auf den Rollbereich der Seitenspalte, ohne sie auf den des Inhalts. */
  scroller?: React.RefObject<Scroller | null>;
  dense?: boolean;
  done?: Done;
  /** Knopf im Kopf vor „Demo“ oder „Profil“. */
  headerAction?: React.ReactNode;
  /** Ersetzt Betrieb und Rolle unter dem Titel. */
  caption?: string;
  /** Störung über die ganze Breite am unteren Rand, anstelle des Hinweises oben. Verschiebt den Inhalt nicht. */
  alert?: React.ReactNode;
  /** Ohne schwebende Bestätigung, wenn die Ansicht das Ergebnis selbst zeigt. */
  quiet?: boolean;
}
export function SharedFrame({ children, title, onBack, footer, side, sideFooter, sideFit, sideKey, tools, list, scrollKey, toTop, scroller, dense, done, headerAction, caption, alert, quiet, ...view }: FrameProps) {
  const { state, station } = view;
  const busy = state.status === 'pending' || state.status === 'uncertain';
  const { wide } = useLayoutMetrics();
  if (view.cafe) {
    const venue = state.board?.venue ?? view.cafe.profile?.name ?? 'GastrOne';
    const { hint, account, reminder } = view.cafe;
    const urgent = needsRetry(state) || (state.message && state.error);
    const subtitle = caption ?? [title ? venue : view.city, view.cafe.roleName].filter(Boolean).join(' · ');
    return (
      <CafePage dense={dense} neutral={!!view.cafe.demoMenu} tools={tools} scrollKey={scrollKey} toTop={toTop} scroller={scroller} title={title ?? venue} caption={subtitle} onBack={onBack} footer={footer}
        tabs={view.cafe.tabs} nav={view.cafe.nav} rail={view.cafe.rail} notices={view.cafe.notices} list={list} side={side} sideKey={sideKey} sideFooter={sideFooter} sideFit={sideFit}
        notice={!alert && urgent ? <Notice {...view} /> : reminder && !alert && !onBack && !view.cafe.rail ? <Reminder {...reminder} /> : null} alert={alert}
        confirmation={quiet ? null : done ? <Finished {...done} /> : confirmed(state) ? <Confirmation {...view} />
          : hint ? <Finished key={hint.id} {...hint} icon="bell" /> : null}
        status={view.cafe.demoMenu
          ? <>{headerAction}<Button title="Demo" size="sm" icon="info" onPress={view.cafe.demoMenu} /></>
          : (
            <>
              <StatusBadge style={styles.center} size="sm" label={connection[state.status]} tone={state.status === 'online' ? 'positive' : 'attention'} />
              {headerAction}
              {account ? <IconButton icon="user" accessibilityLabel="Profil und Abmelden" iconColor={color.inkSecondary} onPress={account} /> : null}
            </>
          )}>
        {children}
      </CafePage>
    );
  }
  const hub = () => { window.location.href = previewLink(5187); };
  return (
    <Screen
      onBack={onBack}
      contentWidth="readable"
      headerContent={
        <>
          <Txt variant="title" tone="onAccent" accessibilityRole="header">{title ?? state.board?.venue ?? 'GastrOne'}</Txt>
          <Txt variant="caption" color={color.onBrandSecondary}>
            {[previewMode() ? 'GastrOne' : 'Demo', view.city, state.actor || stationName[station]].filter(Boolean).join(' · ')}
          </Txt>
        </>
      }
      headerRight={
        <>
          <StatusBadge
            size="sm"
            label={connection[state.status]}
            tone={state.status === 'online' ? 'positive' : 'attention'}
            style={styles.center}
          />
          {wide ? (
            <Button icon="home" title="Übersicht" onPress={hub} size="sm" variant="secondary" disabled={busy} />
          ) : (
            <IconButton
              icon="home"
              accessibilityLabel="Übersicht"
              onPress={hub}
              disabled={busy}
              variant="brand"
            />
          )}
        </>
      }
      headerAccessory={
        <View style={styles.accessory}>
          {onBack ? null : (
            <Segmented
              options={stations}
              value={station}
              onChange={next => { window.location.href = `/?schicht=${next}`; }}
              disabled={busy}
              accessibilityLabel="Station wechseln"
            />
          )}
          <Notice {...view} />
          {quiet ? null : <Confirmation {...view} />}
        </View>
      }
      footer={footer}
    >
      {children}
    </Screen>
  );
}

/** Positionen eines Bons, der Preis steht rechts in der Zeile, Extras daneben oder schmal darunter. Bezahltes tritt zurück. */
export function TicketLines({ board, ticket }: { board: Board; ticket: Pick<Ticket, 'lines'> }) {
  const total = board.orderOptions ? totalFor(ticket.lines, board.products) : null;
  return (
    <View>
      {ticket.lines.map(line => {
        const labels = lineOptions(line, board.products);
        const price = board.orderOptions ? linePrice(line, board.products) : null;
        const settled = !!line.paid && line.paid >= line.quantity;
        return (
          <View key={lineKey(line)} style={styles.row}>
            <Txt variant="callout" weight="semibold" tabular color={settled ? color.inkSecondary : color.accentText} style={styles.count}>{line.quantity}×</Txt>
            <View style={styles.rowItem}>
              <Txt variant="callout" weight="semibold" tone={settled ? 'secondary' : 'primary'}>{lineName(line, board.products)}</Txt>
              {labels.length ? <Txt variant="caption" weight="medium" color={settled ? color.inkSecondary : color.accentText}>{labels.join(' · ')}</Txt> : null}
              {line.paid ? <Txt variant="caption" weight="medium" color={color.positiveText} tabular>{settled ? 'Bezahlt' : `${line.paid} bezahlt`}</Txt> : null}
            </View>
            {price !== null ? <Txt variant="caption" tone="secondary" tabular>{formatCents(price * line.quantity)}</Txt> : null}
          </View>
        );
      })}
      {total !== null && ticket.lines.length > 1 ? (
        <Txt variant="caption" tone="secondary" align="right" tabular>Gesamt {formatCents(total)}</Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignSelf: 'center' },
  confirmation: { minHeight: confirmation.height, maxWidth: '100%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: space.sm, borderRadius: radius.full, ...elevation.raised },
  done: { backgroundColor: tones.positive.bg },
  waiting: { backgroundColor: tones.accent.bg },
  message: { flexShrink: 1 },
  reminder: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, borderRadius: radius.md, borderCurve: 'continuous',
    backgroundColor: tones.attention.bg },
  accessory: { gap: space.xs, width: '100%', maxWidth: 720, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: orderRow.height, paddingVertical: 2 },
  count: { minWidth: 28 },
  rowItem: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.xs },
});
