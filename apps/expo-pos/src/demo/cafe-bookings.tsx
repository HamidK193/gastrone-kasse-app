import React, { useState } from 'react';
import type { Board, Control } from '../../../../packages/shift/live';
import { lineKey, lineName, lineOptions, linePrice } from '../../../../packages/shift/order-options';
import { partlyPaid, partyFinished, partyLabel, partyTickets, tableParties } from '../../../../packages/shift/parties';
import { ListGroup, ListRow, Sheet, formatCents } from './design/index';
import { placeName } from './place';
import { checkoutRequired, openFor, openLines, stationName, timeOf } from './shared-order';

const status = { queued: 'In Arbeit', ready: 'Fertig', served: 'Serviert' };
const amount = (cents: number | null) => cents === null ? 'Preis prüfen' : formatCents(cents);

export function OpenBookings({ board }: { board: Board }) {
  const [visit, select] = useState<string | null>(null);
  const rows = board.tables.filter(t => t.status === 'open' && t.tickets.length && !t.testReceipt).map(table => {
    const groups = board.tableParties ? tableParties(table).filter(p => !partyFinished(p)) : [];
    // Ein ganz bezahlter Bon ist keine offene Buchung mehr, von einem teils bezahlten zählt der Rest.
    const tickets = (board.tableParties ? groups.flatMap(p => partyTickets(table, p.id)) : table.tickets)
      .filter(ticket => !partlyPaid(ticket) || openLines(ticket.lines).length);
    return { table, tickets, cents: openFor(tickets.flatMap(ticket => ticket.lines), board.products) };
  }).filter(row => row.tickets.length);
  const total = rows.reduce<number | null>((sum, row) =>
    sum === null || row.cents === null ? null : sum + row.cents, 0);
  const selected = visit && rows.find(row => row.table.visitId === visit);
  return (
    <>
      <ListGroup title="Offene Buchungen" footer={checkoutRequired(board)
        ? 'Bestellwerte bis zur bestätigten Testzahlung.' : 'Bestellwerte bis zum Abräumen, auch nach dem Servieren.'}>
        {!rows.length ? <ListRow title="Keine offenen Buchungen" /> : null}
        {rows.map(({ table, tickets, cents }) => (
          <ListRow key={table.id} title={placeName(table)} value={amount(cents)}
            subtitle={[!table.takeaway && table.room, tickets.length === 1 ? '1 Bon' : tickets.length + ' Bons'].filter(Boolean).join(' · ')}
            onPress={() => select(table.visitId)} />
        ))}
        {rows.length ? <ListRow title="Gesamt" value={amount(total)} /> : null}
      </ListGroup>
      {selected ? (
        <Sheet visible onClose={() => select(null)} title={placeName(selected.table)} description={`Bestellwert · ${amount(selected.cents)}`}>
          {selected.tickets.map(ticket => (
            <ListGroup key={ticket.id} title={[
              board.tableParties && !selected.table.takeaway && partyLabel(selected.table, ticket.partyId ?? selected.table.visitId!),
              stationName[ticket.station], status[ticket.status], timeOf(ticket),
            ].filter(Boolean).join(' · ')}>
              {openLines(ticket.lines).map(line => {
                const unit = linePrice(line, board.products);
                const labels = lineOptions(line, board.products);
                const price = labels.length ? 'Einzelpreis ' : 'Grundpreis ';
                return (
                  <ListRow key={lineKey(line)} title={`${line.quantity} × ${lineName(line, board.products)}`}
                    subtitle={unit === null ? 'Artikel fehlt' : [...labels, price + formatCents(unit)].join(' · ')}
                    value={amount(unit === null ? null : line.quantity * unit)} />
                );
              })}
            </ListGroup>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}

const berlin = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
export function ActiveStations({ control }: { control: Control }) {
  const stations = control.stations ?? control.devices.map(name => ({ name, joinedAt: '' }));
  return (
    <ListGroup title={`Aktive Geräte · ${stations.length}`} footer="Ein weiteres Gerät mit demselben Zugang anmelden und ein Profil wählen.">
      {stations.map(({ name, joinedAt }, index) => (
        <ListRow key={index} icon="user" title={name}
          subtitle={Number.isFinite(Date.parse(joinedAt)) ? `Beigetreten um ${berlin.format(new Date(joinedAt))} Uhr · Berlin` : undefined} />
      ))}
    </ListGroup>
  );
}
