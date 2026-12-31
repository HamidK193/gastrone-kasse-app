import type { Board, SharedTable, Station, Ticket, TicketCorrection, TicketLine } from '../../../../packages/shift/live';
import { lineKey, lineName, lineOptions } from '../../../../packages/shift/order-options';
import { partyLabel, tableParties } from '../../../../packages/shift/parties';
import { stationCard, stationSize, tabletWidth, type StationSize } from './cafe-density';
import { placeName } from './place';
import { matchesSearch } from './shared-order';

/**
 * Aufeinanderfolgende Artikel einer Warengruppe. „Pistazie groß“ versteht die Küche erst mit „Pancakes“.
 * `group` fehlt, wenn sie unbekannt ist oder schon in jedem Artikelnamen steckt.
 */
export function groupedLines(lines: TicketLine[], board: Board): { group?: string; lines: TicketLine[] }[] {
  const blocks: { id?: string; name?: string; lines: TicketLine[] }[] = [];
  for (const line of lines) {
    const groupId = board.products.find(product => product.id === line.productId)?.groupId;
    const group = groupId === undefined ? undefined : board.catalogGroups?.find(({ id }) => id === groupId);
    const last = blocks.at(-1);
    if (last && last.id === group?.id) last.lines.push(line);
    else blocks.push({ id: group?.id, name: group?.name, lines: [line] });
  }
  return blocks.map(({ name, lines }) =>
    ({ group: name && lines.some(line => !matchesSearch(lineName(line, board.products), name)) ? name : undefined, lines }));
}

/** Auswahl als Aufzählung, die nur zwischen zwei Angaben umbricht. Der Hinweis des Service steht für sich. */
export function choices(line: TicketLine, board: Board) {
  const labels = lineOptions(line, board.products);
  const note = line.note && labels.at(-1) === line.note ? line.note : undefined;
  return { options: (note ? labels.slice(0, -1) : labels).map(label => label.replace(/ /g, '\u00a0')).join(', '), note };
}

export const guestGroup = (board: Board, table: SharedTable, ticket: Ticket) =>
  board.tableParties && table.visitId && tableParties(table).length > 1 ? partyLabel(table, ticket.partyId ?? table.visitId) : undefined;

export type Cancellation = Pick<TicketCorrection, 'ticketId' | 'lines' | 'reason'> & { key: string; at: string; place: string };

/** Abgebrochene Bons und Positionen einer Station, ältester Abbruch zuerst. */
export function cancellations(board: Board, station: Station): Cancellation[] {
  return board.tables.flatMap(table => (table.corrections ?? []).filter(row => row.station === station)
    .map(({ ticketId, lines, reason, by }) => ({
      key: JSON.stringify([ticketId, by.at, lines.map(lineKey)]), at: by.at, place: placeName(table), ticketId, lines, reason,
    }))).sort((a, b) => a.at.localeCompare(b.at));
}

const relevant = 15 * 60_000;

/**
 * Ist der übrige Bon schon serviert, war die Arbeit getan. Den Stand beim Abbruch nennt der Server nicht. Gesucht wird der Bon
 * selbst und nicht sein Tisch: Die Gäste können seit dem Abbruch umgezogen sein.
 */
export function stillRelevant({ at, ticketId }: Cancellation, board: Board, now: number) {
  return now - Date.parse(at) < relevant && !board.tables.some(table =>
    table.tickets.some(ticket => ticket.id === ticketId && ticket.status === 'served'));
}

/** Höhe, die ein Text bei dieser Breite ungefähr braucht. Umbruch nur an Leerzeichen wie auf der Karte. */
function wrapped(text: string, { fontSize, lineHeight }: { fontSize: number; lineHeight: number }, width: number, fontScale: number) {
  const chars = width / (fontSize * 0.55 * fontScale);
  let count = 1;
  let used = 0;
  for (const word of text.split(' ')) {
    if (used && used + 1 + word.length > chars) { count++; used = word.length; }
    else used += (used ? 1 : 0) + word.length;
  }
  return count * lineHeight * fontScale;
}

/** Geschätzte Höhe einer Karte in der eingestellten Größe. Sie entscheidet nur über die Spalte, gemessen wird nichts. */
export function cardHeight({ place, group, lines, reason }: { place: string; group?: string; lines: TicketLine[]; reason?: string }, board: Board,
  { text, fontScale = 1, size = stationSize(tabletWidth) }: { text: number; fontScale?: number; size?: StationSize }) {
  // Neben dem Tisch steht die Wartezeit, neben dem Artikel die Menge.
  const beside = text - 90 * size.article.fontSize / 22;
  const head = wrapped(place, size.place, beside, fontScale) + (group ? wrapped(group, size.choice, beside, fontScale) : 0);
  const article = text - size.quantity - 8;
  const body = groupedLines(lines, board).reduce((sum, block, index) => {
    const rows = block.lines.map(line => {
      const { options, note } = choices(line, board);
      return wrapped(lineName(line, board.products), size.article, article, fontScale) +
        [options, note].reduce((height, extra) => height + (extra ? 2 + wrapped(extra, size.choice, article, fontScale) : 0), 0);
    });
    return sum + (index ? 25 : 0) + (block.group ? 4 + wrapped(block.group, size.group, article, fontScale) : 0) +
      rows.reduce((height, row) => height + row, 8 * (rows.length - 1));
  }, 0);
  const parts = [head, body, ...(reason ? [wrapped(reason, size.choice, text, fontScale)] : []), size.button.height ?? 0];
  return Math.round(parts.reduce((height, part) => height + part, 2 * size.padding + 12 * (parts.length - 1)));
}

/** Legt Karten der Reihe nach in die bisher niedrigste Spalte, bei Gleichstand in die linke. Die erste steht damit immer oben links. */
export function packed(heights: number[], count: number, gap: number = stationCard.gap): { column: number; top: number }[] {
  const ends = Array.from({ length: count }, () => 0);
  return heights.map(height => {
    const column = ends.reduce((lowest, end, index) => end < ends[lowest] ? index : lowest, 0);
    const top = ends[column];
    ends[column] = top + height + gap;
    return { column, top };
  });
}
