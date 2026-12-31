import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Board, SharedTable, Station, Ticket, TicketLine } from '../../../../packages/shift/live';
import { lineKey, lineName } from '../../../../packages/shift/order-options';
import { isTakeawayLabel } from '../../../../packages/shift/takeaway';
import { Button, Card, EmptyState, Icon, Txt, color, radius, space, useLayoutMetrics } from './design/index';
import { gridColumns, stationCard, stationColumns, stationText, stationUndo, tabletWidth, type StationSize } from './cafe-density';
import { CafeGrid, look } from './cafe-layout';
import { vibrate } from './cafe-ready';
import { ActionButton, CompactRow, rows } from './cafe-rows';
import { useSizeControl } from './cafe-size-control';
import { cancellations, cardHeight, choices, groupedLines, guestGroup, packed, stillRelevant, type Cancellation } from './cafe-station-model';
import { TakeawayMark } from './cafe-takeaway-view';
import { boardTime, ticketMinutes } from './cafe-wait';
import { useAwake } from './keep-awake';
import { calledName } from './place';
import { SharedFrame, type ShiftView } from './shared-frame';
import { articleSummary, stationName, stationTickets, timeOf } from './shared-order';
import { waitText } from './wait-text';

type Row = { table: SharedTable; ticket: Ticket };

/** Nach dem Nachrücken gilt ein Tipp noch der Karte, die vorher an dieser Stelle stand. */
function useSettled(position: string) {
  const moved = useRef(0);
  useEffect(() => { moved.current = Date.now(); }, [position]);
  return () => Date.now() - moved.current >= stationCard.settle;
}

/** Ein Bon, der seit dem vorigen Stand dazugekommen ist, vibriert einmal. Zurückgeholte Bons sind schon bekannt. */
function useArrival(board: Board, station: Station) {
  const known = useRef<Set<string> | undefined>(undefined);
  useEffect(() => {
    const tickets = board.tables.flatMap(table => table.tickets).filter(ticket => ticket.station === station);
    const before = known.current;
    known.current = new Set(tickets.map(ticket => ticket.id));
    if (before && tickets.some(ticket => ticket.status === 'queued' && !before.has(ticket.id))) vibrate();
  }, [board, station]);
}

/** „Gesehen“ gilt, bis die App neu startet, auch nach einem Wechsel des Reiters. */
const seen = new Set<string>();

/**
 * Abbrüche bleiben bis „Gesehen“ stehen, auch wenn der Service den Tisch inzwischen geschlossen hat.
 * `signals` steigt mit jedem Stand, der einen neuen bringt, nicht beim ersten. Nach einem Umzug nennt die Karte den neuen Tisch.
 */
function useCancellations(board: Board, station: Station, now: number) {
  const [previous, keep] = useState<{ kept: Cancellation[]; signals: number } | undefined>(undefined);
  const [, update] = useState(0);
  const relevant = (row: Cancellation) => !seen.has(row.key) && stillRelevant(row, board, now);
  const listed = cancellations(board, station);
  const added = listed.filter(row => !previous?.kept.some(({ key }) => key === row.key));
  const known = (previous?.kept ?? []).map(row => listed.find(({ key, place }) => key === row.key && place !== row.place) ?? row);
  const current = previous && !added.length && known.every((row, index) => row === previous.kept[index]) ? previous
    : { kept: [...known, ...added], signals: (previous?.signals ?? 0) + Number(!!previous && added.some(relevant)) };
  if (current !== previous) keep(current);
  const { kept, signals } = current;
  useEffect(() => { if (signals) vibrate(); }, [signals]);
  return { open: kept.filter(relevant), signals, confirm: (key: string) => { seen.add(key); update(count => count + 1); } };
}

/**
 * Der zuletzt hier gemeldete Bon, solange er noch nicht serviert oder zurückgeholt ist. `sent` wartet auf
 * die Bestätigung, auch auf eine verspätete. Bis dahin steht der vorige.
 */
function useReported(ready: Row[], online: boolean) {
  const [{ sent, shown }, set] = useState<{ sent?: string; shown?: string }>({});
  const isReady = (id?: string) => ready.some(({ ticket }) => ticket.id === id);
  const next = {
    sent: isReady(sent) || online ? undefined : sent,
    shown: isReady(sent) ? sent : isReady(shown) ? shown : undefined,
  };
  if (next.sent !== sent || next.shown !== shown) set(next);
  const current = next.shown;
  useEffect(() => {
    if (!current) return undefined;
    const timer = setTimeout(() => set(state => ({ ...state, shown: undefined })), stationUndo.milliseconds);
    return () => clearTimeout(timer);
  }, [current]);
  return { row: ready.find(({ ticket }) => ticket.id === current), report: (id: string) => set(state => ({ ...state, sent: id })) };
}

/**
 * Karten in natürlicher Höhe, Spalte für Spalte auch beim Vorlesen und mit der Tastatur. Über die Spalten
 * hinweg nach Alter vorzulesen ginge nur mit gemessenen, frei gesetzten Karten.
 */
function Columns({ heights, count, gap, card }: {
  heights: number[]; count: number; gap: number; card: (index: number, position: string) => React.ReactNode;
}) {
  const places = packed(heights, count, gap);
  return (
    <View style={[styles.columns, { gap }]}>
      {Array.from({ length: count }, (_, column) => (
        <View key={column} testID="cafe-station-column" style={[styles.column, { gap }]}>
          {places.map((at, index) => at.column === column ? card(index, `${column}:${at.top}`) : null)}
        </View>
      ))}
    </View>
  );
}

function Lines({ lines, board, size, quiet = color.inkSecondary }: { lines: TicketLine[]; board: Board; size: StationSize; quiet?: string }) {
  return (
    <View style={styles.lines}>
      {groupedLines(lines, board).map((block, index) => (
        <View key={index} style={[styles.block, index ? styles.divided : null]}>
          {block.group ? <Txt variant={stationText.group} weight="medium" color={quiet}
            style={[styles.group, size.group, { marginLeft: size.quantity + space.xs }]}>{block.group}</Txt> : null}
          {block.lines.map(line => {
            const { options, note } = choices(line, board);
            return (
              <View key={lineKey(line)} style={styles.line}>
                <Txt variant={stationText.article} tabular color={line.quantity > 1 ? color.accentText : color.ink}
                  style={[styles.quantity, size.article, { minWidth: size.quantity }, line.quantity > 1 ? styles.several : null]}>{line.quantity}×</Txt>
                <View style={styles.article}>
                  <Txt variant={stationText.article} style={size.article}>{lineName(line, board.products)}</Txt>
                  {options ? <Txt variant={stationText.choice} style={size.choice}>{options}</Txt> : null}
                  {note ? <Txt variant={stationText.choice} weight="bold" style={size.choice}>{note}</Txt> : null}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** „Mitnehmen“ klein vor Nummer und Name: Die ruft die Station aus, und in einer schmalen Karte bräche das lange Wort sonst mitten im Wort um. */
function Place({ name, takeaway, size, header = false }: { name: string; takeaway: boolean; size: StationSize; header?: boolean }) {
  const [word, ...called] = name.split(' ');
  const text = (
    <Txt variant={stationText.place} rounded tabular accessibilityRole={header ? 'header' : undefined} style={[size.place, takeaway ? styles.called : null]}>
      {takeaway ? <Txt variant={stationText.choice} weight="semibold" style={size.choice}>{word + ' '}</Txt> : null}
      {takeaway ? called.join(' ') : name}
    </Txt>
  );
  return takeaway ? <View style={styles.takeaway}><TakeawayMark height={size.place.lineHeight} />{text}</View> : text;
}

function Bon({ table, ticket, board, view, now, size, position, report }: Row & {
  board: Board; view: ShiftView; now: number; size: StationSize; position: string; report: (id: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const settled = useSettled(position);
  const minutes = ticketMinutes(ticket, now);
  const fresh = minutes === 0;
  const late = minutes !== undefined && minutes >= 10;
  const place = calledName(table);
  const group = guestGroup(board, table, ticket);
  const quantity = ticket.lines.reduce((sum, line) => sum + line.quantity, 0);
  async function finish() {
    if (!settled()) return;
    setSending(true);
    report(ticket.id);
    await view.client.send(table, { kind: 'ready', ticketId: ticket.id });
    setSending(false);
  }
  return (
    <Card padding="none" testID="cafe-station-ticket" style={[styles.card, { padding: size.padding }, late ? styles.late : null, fresh ? styles.fresh : null]}>
      <View style={styles.head}>
        <View style={look.flex}>
          <Place name={place} takeaway={!!table.takeaway} size={size} header />
          {group ? <Txt variant={stationText.choice} weight="semibold" style={size.choice}>{group}</Txt> : null}
        </View>
        {fresh ? <View style={styles.badge}><Txt variant={stationText.article} color={color.onAccent} style={size.article}>Neu</Txt></View>
          : minutes !== undefined ? (
            <Txt variant={stationText.article} weight={late ? 'bold' : 'medium'} color={late ? color.attentionText : color.inkSecondary} tabular style={size.article}>
              {waitText(minutes)}
            </Txt>
          ) : null}
      </View>
      <Lines lines={ticket.lines} board={board} size={size} quiet={late ? color.attentionText : undefined} />
      <ActionButton title="Fertig" icon="check" action={size.button} fullWidth loading={sending} disabled={view.state.status !== 'online'}
        accessibilityLabel={['Fertig', place, group, `${quantity} Artikel`].filter(Boolean).join(', ')} onPress={() => void finish()} />
    </Card>
  );
}

function Cancelled({ row, board, size, position, confirm }: {
  row: Cancellation; board: Board; size: StationSize; position: string; confirm: (key: string) => void;
}) {
  const settled = useSettled(position);
  return (
    <Card padding="none" testID="cafe-station-cancelled" style={[styles.card, { padding: size.padding }, styles.cancelled]}>
      <Place name={row.place} takeaway={isTakeawayLabel(row.place)} size={size} />
      <Lines lines={row.lines} board={board} size={size} quiet={color.criticalText} />
      <Txt variant={stationText.choice} color={color.criticalText} style={size.choice}>Grund: {row.reason}</Txt>
      <ActionButton title="Gesehen" action={size.button} variant="secondary" fullWidth accessibilityLabel={`Gesehen, ${row.place}`}
        onPress={() => { if (settled()) confirm(row.key); }} />
    </Card>
  );
}

const fullPlace = (board: Board, { table, ticket }: Row) => [calledName(table), guestGroup(board, table, ticket)].filter(Boolean).join(', ');
/** Alte Schichten ohne Namen kennen das Zurückholen nicht. */
const canRecall = (board: Board, view: ShiftView) => !!(board.teamOperations || view.cafe?.demoMenu);

function Recall({ table, ticket, board, view, position, size }: Row & { board: Board; view: ShiftView; position: string; size?: 'md' }) {
  const settled = useSettled(position);
  return (
    <Button title="Zurückholen" size={size} variant="secondary" style={styles.recall} disabled={view.state.status !== 'online'}
      accessibilityLabel={`Zurückholen, ${fullPlace(board, { table, ticket })}`}
      onPress={() => { if (settled()) void view.client.send(table, { kind: 'recall', ticketId: ticket.id }); }} />
  );
}

/** Steht nach dem eigenen „Fertig“ kurz am unteren Rand, denn „Fertig gemeldet“ liegt oft außerhalb des Bildes. */
function Reported({ row, board, view, position }: { row: Row; board: Board; view: ShiftView; position: string }) {
  const { width } = useLayoutMetrics();
  return (
    <View testID="cafe-station-reported" style={styles.reported}>
      <View style={look.flex} accessibilityLiveRegion="polite">
        <Txt variant={width < tabletWidth ? 'headline' : stationText.article} tabular>{fullPlace(board, row)} fertig gemeldet</Txt>
      </View>
      <Recall {...row} board={board} view={view} position={`${row.ticket.id}/${position}`} />
    </View>
  );
}

function Finished({ table, ticket, board, view, position }: Row & { board: Board; view: ShiftView; position: string }) {
  const { readyBy } = ticket;
  return (
    <CompactRow testID="cafe-station-ready">
      <View style={[rows.body, styles.finished]}>
        <View style={styles.takeaway}>
          {table.takeaway ? <Icon name="bag" size={18} color={color.accentText} strokeWidth={2.25} /> : null}
          <Txt variant="headline" tabular style={styles.called}>{fullPlace(board, { table, ticket })}</Txt>
        </View>
        <Txt variant="callout" tone="secondary" numberOfLines={2}>{articleSummary(ticket.lines, board.products)}</Txt>
        {readyBy ? <Txt variant="caption" tone="secondary" tabular>{readyBy.name}, {timeOf(readyBy)} Uhr</Txt> : null}
      </View>
      {canRecall(board, view) ? <Recall table={table} ticket={ticket} board={board} view={view} position={position} size="md" /> : null}
    </CompactRow>
  );
}

/**
 * Die Ansicht für Küche und Bar: ein Bon je Karte, ein Knopf je Karte. Hält den Bildschirm an.
 * Einziger Ort, an dem Bons groß stehen, auch in der Übung und in der Schichtvorschau.
 */
export function StationView({ view, board, station, onBack }: { view: ShiftView; board: Board; station: Station; onBack?: () => void }) {
  const { state, client } = view;
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const now = boardTime(board, state.lastSync);
  useAwake();
  useArrival(board, station);
  const cancelled = useCancellations(board, station, now);
  // Die Karte wandert sichtbar nach unten. Eine Bestätigung darüber würde nur Knöpfe verdecken.
  const quiet = !view.cafe?.demoMenu;
  const answered = quiet && state.status === 'online' && !state.error && !!state.message;
  useEffect(() => { if (answered) client.dismiss(); }, [answered, client]);

  const queued = stationTickets(board.tables, station, 'queued');
  const ready = stationTickets(board.tables, station, 'ready')
    .sort((a, b) => (b.ticket.readyBy?.at ?? b.ticket.at).localeCompare(a.ticket.readyBy?.at ?? a.ticket.at));
  const lost = state.status === 'offline' || state.status === 'uncertain';
  const reported = useReported(ready, state.status === 'online');
  const maxWidth = view.cafe ? undefined : tabletWidth;
  /** Das gemeinsame Gerät der Station hat keine Navigation, dort bleibt mehr Platz. */
  const nav = !!view.cafe?.nav;
  const sizing = useSizeControl('station', { enabled: !!view.cafe, header: true });
  const { count, text, size } = stationColumns({ width, fontScale, maxWidth, nav, level: sizing.level });
  const height = (card: Parameters<typeof cardHeight>[0]) => cardHeight(card, board, { text, fontScale, size });
  // Größe und alles, was über einer Karte steht, gehören zu ihrem Platz: Ändert es sich, rückt ihr Knopf nach.
  const above = `${sizing.level}/${count}/${cancelled.open.map(({ key }) => key).join()}`;
  const undo = reported.row && canRecall(board, view) && !lost
    ? <Reported row={reported.row} board={board} view={view} position={String(sizing.open)} /> : null;
  const waiting = queued.map(({ ticket }) => ticket.id).join();
  return (
    <SharedFrame {...view} title={view.cafe ? stationName[station] : undefined} onBack={onBack} quiet={quiet}
      toTop={cancelled.signals} headerAction={sizing.button}
      footer={undo || sizing.bar ? <View style={styles.foot}>{undo}{sizing.bar}</View> : null}
      caption={queued.length ? queued.length === 1 ? '1 Bon offen' : queued.length + ' Bons offen' : undefined}
      alert={lost ? (
        <View accessibilityRole="alert">
          <Txt variant={width < tabletWidth ? stationText.place : stationText.alert} weight="bold" color={color.onAccent}>Keine Verbindung</Txt>
          <Txt variant={stationText.article} color={color.onAccent} tabular>
            {state.status === 'uncertain' ? 'Der letzte Tipp ist noch nicht bestätigt.' : 'Neue Bons kommen nicht an.'}
            {Number.isFinite(now) ? ` Stand ${timeOf({ at: new Date(now).toISOString() })} Uhr` : null}
          </Txt>
        </View>
      ) : null}>
      {cancelled.open.length ? (
        <View style={styles.section} accessibilityLiveRegion="polite">
          <Txt variant={stationText.article} color={color.criticalText} accessibilityRole="header" style={size.article}>Nicht mehr machen</Txt>
          <Columns count={count} gap={size.gap} heights={cancelled.open.map(row => height({ ...row, reason: `Grund: ${row.reason}` }))}
            card={(index, position) => {
              const row = cancelled.open[index];
              return <Cancelled key={row.key} row={row} board={board} size={size} position={`${sizing.level}/${position}`} confirm={cancelled.confirm} />;
            }} />
        </View>
      ) : null}
      {queued.length ? (
        <Columns count={count} gap={size.gap}
          heights={queued.map(({ table, ticket }) => height({ place: calledName(table), group: guestGroup(board, table, ticket), lines: ticket.lines }))}
          card={(index, position) => {
            const { table, ticket } = queued[index];
            return (
              <Bon key={ticket.id} table={table} ticket={ticket} board={board} view={view} now={now} size={size}
                position={`${above}/${position}`} report={reported.report} />
            );
          }} />
      ) : <EmptyState title="Keine offenen Bons" icon="check-circle" />}
      {ready.length ? (
        <View style={styles.section}>
          <Txt variant="headline" tone="secondary" accessibilityRole="header">Fertig gemeldet</Txt>
          <CafeGrid gap={stationCard.gap} columns={gridColumns({ width, fontScale, min: stationCard.min, gap: stationCard.gap, maxWidth, nav })}>
            {ready.map(({ table, ticket }, index) => (
              <Finished key={ticket.id} table={table} ticket={ticket} board={board} view={view} position={`${above}/${waiting}/${index}`} />
            ))}
          </CafeGrid>
        </View>
      ) : null}
    </SharedFrame>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.xs },
  columns: { flexDirection: 'row' },
  column: { flex: 1, minWidth: 0 },
  card: { gap: space.sm },
  late: { backgroundColor: color.attentionSoft },
  fresh: { boxShadow: `0 0 0 3px ${color.accent}` },
  cancelled: { backgroundColor: color.criticalSoft },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  badge: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: color.accent },
  lines: { gap: space.sm },
  block: { gap: space.xs },
  divided: { borderTopWidth: 1, borderTopColor: color.hairline, paddingTop: space.sm },
  // `marginLeft` kommt aus der Größe: bündig mit dem Artikelnamen, also Breite der Menge und Abstand.
  group: { marginBottom: -space.xxs },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  quantity: { textAlign: 'center', borderRadius: radius.sm },
  several: { backgroundColor: color.accentSoft },
  article: { flex: 1, minWidth: 0, gap: 2 },
  finished: { paddingVertical: space.xs },
  takeaway: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  called: { flexShrink: 1 },
  recall: { paddingHorizontal: space.sm },
  foot: { gap: space.xs },
  reported: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
