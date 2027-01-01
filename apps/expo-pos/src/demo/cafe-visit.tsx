import React from 'react';
import { View } from 'react-native';
import type { Board, SharedTable, Ticket, TicketConfirmation } from '../../../../packages/shift/live';
import { lineName, lineOptions } from '../../../../packages/shift/order-options';
import { partlyPaid, tableParties } from '../../../../packages/shift/parties';
import { Banner, Button, Card, Field, ListGroup, ListRow, Sheet, Txt, space } from './design/index';
import { chargeAt } from './cafe-checkout';
import type { TaskSize } from './cafe-density';
import { microOf, rows } from './cafe-rows';
import { placeName } from './place';
import { TicketLines, type ShiftView } from './shared-frame';
import { stationName, timeOf } from './shared-order';

/** Wer den Bon wann fertig gemeldet und serviert hat, nebeneinander in einer Zeile. */
export function TicketActivity({ ticket, size }: { ticket: Ticket; size?: TaskSize }) {
  const { readyBy, servedBy } = ticket;
  if (!readyBy && !servedBy) return null;
  return (
    <View style={rows.inline}>
      {readyBy ? <Txt variant="caption" tone="secondary" tabular style={microOf(size)}>Fertig von {readyBy.name} · {timeOf(readyBy)}</Txt> : null}
      {servedBy ? <Txt variant="caption" tone="secondary" tabular style={microOf(size)}>Serviert von {servedBy.name} · {timeOf(servedBy)}</Txt> : null}
    </View>
  );
}

export function ClearActivity({ confirmation, size, takeaway = false }: { confirmation: TicketConfirmation; size?: TaskSize; takeaway?: boolean }) {
  return <Txt variant="caption" tone="secondary" tabular style={microOf(size)}>{takeaway ? 'Ausgegeben' : 'Abgeräumt'} von {confirmation.name} · {timeOf(confirmation)}</Txt>;
}

type Target = { version: number; ticket?: Ticket; lineIndex?: number | null };
/** Was storniert oder geschlossen werden soll, mit Grund. Liegt in der Ansicht des Tisches, damit beides das Drehen übersteht. */
export type Ending = { target: Target; reason: string };
type Visit = {
  board: Board; table: SharedTable; view: ShiftView;
  orders: Ticket[]; paid: boolean; hasDraft: () => boolean;
};
type Props = Visit & {
  begin: (ending: Ending) => void; clear?: () => void; closeGroup?: React.ReactNode;
  /** Falsch kurz nach dem Senden: Der zweite Tipp eines Doppeltipps öffnet hier kein Blatt. */
  settled?: () => boolean;
  /** In der Seitenspalte: Die Liste schließt am Rand der getönten Fläche ab, statt doppelt eingerückt zu sein. */
  beside?: boolean;
};

function endingOf({ table, view, orders, paid }: Visit) {
  const checkout = view.cafe?.checkout;
  /** Bezahltes bleibt stehen: Der ganze Bon geht nur ohne Teilzahlung, sonst nur seine unbezahlten Positionen. */
  const cancellable = orders.filter(row => !partlyPaid(row) || row.lines.some(line => !line.paid));
  return {
    cancellable, disabled: view.state.status !== 'online' || !!checkout?.blocked || !!chargeAt(table, checkout),
    canCancel: !paid && !table.testReceipt && cancellable.length > 0,
    empty: !table.tickets.length && !table.testReceipt && !paid
      && !tableParties(table).some(p => p.testReceipt || p.partReceipts?.length || checkout?.receipt(table.visitId, p.id)),
  };
}

/** Das Blatt „Bestellung korrigieren“ oder „Tisch schließen?“, zum Mitnehmen „Bestellung schließen?“. */
export function EndingSheet({ ending: { target, reason }, change, close, onClose, ...visit }: Visit & {
  ending: Ending; change: (ending: Ending) => void; close: () => void; onClose: () => void;
}) {
  const { board, table, view, orders, hasDraft } = visit;
  const { disabled, canCancel, empty } = endingOf(visit);
  const setTarget = (next: Target) => change({ target: next, reason });
  const stale = table.version !== target.version;
  const cleanReason = reason.trim().normalize('NFC');
  const valid = /^[^\p{Cc}]{3,100}$/u.test(cleanReason);
  const ticket = target?.ticket;
  const subject = table.takeaway ? 'Bestellung' : 'Tisch';
  const barred = !!ticket && (target.lineIndex === undefined ? partlyPaid(ticket) : target.lineIndex !== null && !!ticket.lines[target.lineIndex]?.paid);
  const locked = target.lineIndex === null || stale || disabled || !valid || barred ||
    (ticket ? !canCancel || !orders.some(t => t.id === ticket.id) : !empty || hasDraft());
  const submit = async () => {
    if (locked || !board.teamOperations) return;
    if (ticket) {
      const index = target.lineIndex;
      if (index === null || (index !== undefined && !ticket.lines[index])) return;
      close();
      await view.client.send(table, { kind: 'cancelTicket', ticketId: ticket.id, reason: cleanReason,
        ...(index !== undefined ? { lineIndex: index } : {}) });
    } else {
      if (hasDraft()) return;
      close();
      if (await view.client.send(table, { kind: 'cancelVisit', reason: cleanReason })) onClose();
    }
  };
  return (
    <Sheet visible title={ticket ? 'Bestellung korrigieren' : `${subject} schließen?`}
      description={[placeName(table), ticket && stationName[ticket.station], view.cafe?.roleName].filter(Boolean).join(' · ')}
      onClose={close}
      footer={<>
        <Button title={ticket ? target.lineIndex === null ? 'Auswahl bestätigen' : target.lineIndex === undefined ? 'Bon stornieren' : 'Position stornieren' : 'Schließen bestätigen'}
          variant="danger" disabled={locked} onPress={submit} />
        <Button title="Abbrechen" variant="quiet" onPress={close} />
      </>}>
      {stale ? <Banner tone="attention">{`${subject} geändert. Bitte schließen und neu prüfen.`}</Banner> : (
        <>
          {ticket ? (
            <ListGroup title="Was soll storniert werden?">
              {partlyPaid(ticket) ? null : <ListRow title="Ganzer Bon" control="radio" checked={target.lineIndex === undefined}
                onPress={() => setTarget({ version: target.version, ticket })} />}
              {/* Die Kennung einer Position ist ihre Stelle im ganzen Bon. */}
              {ticket.lines.map((line, index) => line.paid ? null : (
                <ListRow key={index} title={line.quantity + '× ' + lineName(line, board.products)}
                  subtitle={lineOptions(line, board.products).join(' · ') || undefined} control="radio"
                  checked={index === target.lineIndex} onPress={() => setTarget({ ...target, lineIndex: index })} />
              ))}
            </ListGroup>
          ) : null}
          <Txt>{ticket ? 'Die gesamte ausgewählte Menge entfällt. Die Korrektur bleibt im Verlauf.'
            : `${table.takeaway ? 'Die Bestellung' : 'Der Besuch'} endet ohne Beleg. Der Grund bleibt im Verlauf.`}</Txt>
          <Field label="Grund" value={reason} onChangeText={next => change({ target, reason: next })} hint="3 bis 100 Zeichen"
            error={reason && !valid ? 'Bitte 3 bis 100 Zeichen ohne Zeilenumbruch eingeben.' : null} />
        </>
      )}
    </Sheet>
  );
}

export function VisitEnd({ begin: open, clear, closeGroup, settled = () => true, beside = false, ...visit }: Props) {
  const { board, table, hasDraft } = visit;
  const { cancellable, canCancel, disabled, empty } = endingOf(visit);
  const begin = (target: Target) => { if (settled()) open({ target, reason: '' }); };
  const takeaway = !!table.takeaway;
  if (!board.teamOperations) return null;
  return (
    <>
      {table.corrections?.length ? (
        <Card padding="sm" style={{ gap: space.xs }}>
          <Txt variant="callout" weight="semibold">{takeaway ? 'Korrekturen' : 'Korrekturen am Tisch'}</Txt>
          {table.corrections.map((row, i) => (
            <View key={row.ticketId + ':' + i}>
              <Txt variant="caption" weight="semibold" tabular>{stationName[row.station]} · {row.by.name} · {timeOf(row.by)} Uhr</Txt>
              <TicketLines board={board} ticket={row} />
              <Txt variant="caption" tone="secondary">Grund · {row.reason}</Txt>
            </View>
          ))}
        </Card>
      ) : null}
      {/* Mit einem Entwurf ginge das Schließen nicht. Der Kasten stört dann nur, zum Beispiel neben jeder ersten Bestellung. */}
      {clear || canCancel || closeGroup || (empty && !hasDraft()) ? (
        <Card padding="sm" style={{ gap: space.xs }}>
          {takeaway ? null : <Txt variant="callout" weight="semibold">Tisch abschließen</Txt>}
          {clear ? <Button title="Tisch abräumen" size="md" disabled={disabled} onPress={clear} /> : null}
          {closeGroup}
          {canCancel ? (
            <>
              <Txt variant="caption" weight="semibold" tone="secondary" accessibilityRole="header">Bestellung korrigieren</Txt>
              <ListGroup style={beside ? { marginHorizontal: -space.sm } : undefined}>
                {cancellable.map(row => (
                  <ListRow key={row.id} dense title={stationName[row.station] + ' · ' + timeOf(row) + ' Uhr'}
                    subtitle={row.lines.filter(line => !line.paid).map(line => line.quantity + '× ' + lineName(line, board.products)).join(', ')}
                    value="Korrigieren" disabled={disabled} onPress={() => begin({ ticket: row, version: table.version, lineIndex: null })} />
                ))}
              </ListGroup>
            </>
          ) : null}
          {empty && !clear ? (
            <>
              {hasDraft() ? <Txt tone="secondary">{`Bitte vor dem Schließen alle Entwürfe ${takeaway ? '' : 'am Tisch '}prüfen und entfernen.`}</Txt> : null}
              <Button title={takeaway ? 'Bestellung schließen' : 'Tisch schließen'} size="sm" variant="secondary" destructive disabled={disabled || hasDraft()}
                onPress={() => begin({ version: table.version })} />
            </>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
