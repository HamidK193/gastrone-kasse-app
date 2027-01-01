import type { CashEntry, CashKind, Closing, ClosingFigures, ClosingHead, CoinCount, LedgerReceipt, VenueDetails, VenueDetailsVersion } from '../ledger/types';
import type { PilotModifier, PilotProfile } from './pilot';

export type Role = 'empfang' | 'service' | 'kueche' | 'bar' | 'leitung';
export type Station = 'kueche' | 'bar';
export type Product = { id: string; name: string; cents: number; station: Station; modifierGroups?: PilotModifier[]; notePresets?: string[]; groupId?: string; detail?: string; gtins?: string[];
  /** Kennung des Artikelfotos für `GET /v1/bild/<photo>`. Sie hängt am Inhalt, ein neues Foto hat eine neue. */
  photo?: string };
export type OrderOption = { groupId: string; optionId: string };
export type Line = { productId: string; quantity: number; options?: OrderOption[]; note?: string };
export type TicketLine = Line & {
  /** Schon kassierte Menge aus Teilzahlungen. Fehlt sie, ist noch nichts von der Zeile bezahlt. */
  paid?: number;
  snapshot?: {
  name: string; cents: number; labels: string[];
  testTax?: {
    groupName: string; revenueGroup: 'essen' | 'getraenke' | 'sonstiges';
    rates: Record<TestCheckout['serviceMode'], number> | null;
  };
} };
export type TicketConfirmation = { name: string; at: string };
export type CompletedVisit = TicketConfirmation & {
  tableId: number;
  /** Name des Tischs beim Abräumen. Fehlt er, hieß er „Tisch“ und seine Kennung. */
  tableLabel?: string;
  visitId: string;
  served: (TicketConfirmation & { station: Station })[];
};
export type Ticket = {
  id: string; partyId?: string; station: Station; status: 'queued' | 'ready' | 'served'; lines: TicketLine[]; at: string;
  readyBy?: TicketConfirmation; servedBy?: TicketConfirmation;
  /** Tisch, an dem der Bon gesendet wurde. Nur gesetzt, wenn der Besuch seither umgezogen ist. */
  sentTableId?: number;
};
export type TicketCorrection = { ticketId: string; station: Station; lines: TicketLine[]; by: TicketConfirmation; reason: string };
/** Menge einer Bonzeile, die eine Teilzahlung begleicht. `lineIndex` zählt in `ticket.lines` ab 0. */
export type CheckoutItem = { ticketId: string; lineIndex: number; quantity: number };
/**
 * Ohne `items` zahlt die Gruppe alles auf einmal. Mit `items` nur diese Positionen, dann ist `totalCents` Pflicht: der Betrag
 * ohne Trinkgeld, den die Person gesehen hat. Weicht er vom gespeicherten Preis ab, wird nichts gebucht.
 */
export type TestCheckout = {
  key: string;
  tableId: number;
  expectedVersion: number;
  visitId: string;
  partyId?: string;
  method: 'bar' | 'karte';
  tipCents: number;
  serviceMode: 'inhouse' | 'takeaway';
  items?: CheckoutItem[];
  totalCents?: number;
};
export type TestReceipt = { number: string; totalCents: number; tipCents: number; partyLabel?: string };
export type TableParty = { id: string; guests: number; closed?: true;
  /** Alles bezahlt. Nach Teilzahlungen der letzte Beleg. */
  testReceipt?: TestReceipt;
  /** Belege der Teilzahlungen in Reihenfolge, auch der abschließende. */
  partReceipts?: TestReceipt[] };
export type TestCheckoutResult =
  | { key: string; ok: true; receipt: TestReceipt }
  | { key: string; ok: false; message: string };
/** Bestellung ohne Tisch. Die Nummer beginnt jeden Geschäftstag bei 1. */
export type Takeaway = { number: number;
  /** Für die Abholung, nur solange die Bestellung offen ist. Er steht weder im Verlauf noch am Beleg. */
  name?: string };
export type SharedTable = {
  id: number; label?: string; room: string; seats: number; version: number; guests: number;
  testReceipt?: TestReceipt;
  /** Wie an der Gruppe, solange der Tisch nicht aufgeteilt ist. */
  partReceipts?: TestReceipt[];
  parties?: TableParty[];
  corrections?: TicketCorrection[];
  /** Gesetzt, solange hier eine Bestellung zum Mitnehmen offen ist. `label` heißt dann „Mitnehmen 3“. */
  takeaway?: Takeaway;
  /** Laufende Kartenzahlung dieses Besuchs. */
  card?: TableCard;
  status: 'free' | 'seated' | 'open' | 'cleaning'; since: string | null; visitId: string | null; tickets: Ticket[];
};
export type PartyAction = { kind: 'splitParty'; partyId: string; guests: number }
  | { kind: 'addParty'; guests: number } | { kind: 'closeParty'; partyId: string }
  /** Neue Gästezahl einer offenen Gruppe. Ohne aufgeteilte Gruppen ist `partyId` die Kennung des Besuchs. */
  | { kind: 'guests'; partyId: string; guests: number };
export type Action = { kind: 'seat' | 'open'; guests: number } | { kind: 'take' | 'clear' | 'clean' }
  | { kind: 'send'; lines: Line[]; catalogRevision?: number; partyId?: string }
  /** `recall` holt einen versehentlich fertig gemeldeten Bon zurück, solange er nicht serviert ist. */
  | { kind: 'ready' | 'serve' | 'recall'; ticketId: string }
  | { kind: 'cancelTicket'; ticketId: string; reason: string; lineIndex?: number }
  | { kind: 'cancelVisit'; reason: string }
  /** Besuch auf einen freien Tisch umsetzen. `toVersion` ist der gesehene Stand des Zieltischs. */
  | { kind: 'moveTable'; toTableId: number; toVersion: number }
  /**
   * Neue Bestellung zum Mitnehmen mit ihren ersten Artikeln, `tableId` ist `takeawayDesk` und `expectedVersion` 0. Die Kennung des
   * Besuchs kommt vom Gerät, daran findet es seine Bestellung wieder. Im Verlauf stehen dafür `open` und `send`.
   */
  | { kind: 'takeaway'; visitId: string; lines: Line[]; catalogRevision?: number; name?: string }
  /** Bezahlt und ausgegeben. Offene Bons gelten damit als serviert, der Platz ist sofort frei. */
  | { kind: 'pickup' } | PartyAction;
export type ShiftEvent = {
  id: string; revision: number; kind: Action['kind'] | 'checkout'; actor: string; actorId?: string; label: string; tableId: number; at: string;
};
export type Control = { version: number; open: boolean; start: string; end: string; devices: string[]; stations?: { name: string; joinedAt: string }[]; date: string };
/**
 * Direktverkauf im Paket „Nur Kasse“: ein bezahlter Verkauf ohne Tisch. `totalCents` ist der Betrag, den die Person an der
 * Kasse gesehen hat, ohne Trinkgeld. Weicht er vom Preis des Servers ab, wird nichts gebucht.
 */
export type SaleCommand = {
  key: string; catalogRevision: number; lines: Line[]; totalCents: number;
  serviceMode: TestCheckout['serviceMode']; method: TestCheckout['method']; tipCents: number;
};
/** Storno eines ganzen Belegs. Er bleibt bestehen und bekommt einen Gegenbeleg. */
export type ReversalCommand = { key: string; receiptId: string; reason: string };
export type SaleResult = { key: string; ok: true; receipt: LedgerReceipt } | { key: string; ok: false; message: string };
/** `unklar`: Der Anbieter hat nicht geantwortet. Nur seine Antwort führt weiter, nie ein neuer Auftrag. */
export type CardState = 'angefordert' | 'am-geraet' | 'genehmigt' | 'abgelehnt' | 'unklar';
/** Zahlungsversuch am Kartengerät. `key` ist der Schlüssel des Verkaufs, ein Versuch ergibt höchstens einen Beleg. */
export type CardPayment = {
  key: string; state: CardState;
  /** Belasteter Betrag: Verkauf plus Trinkgeld. */
  amountCents: number;
  /** Warum abgelehnt: `verkauf` heißt, dass der Server den Verkauf nicht angenommen hat und das Gerät nichts davon weiß. */
  reason?: 'verkauf' | 'karte' | 'abbruch' | 'zeit' | 'geraet' | 'besetzt';
  /** Liest das Gerät die Karte selbst (`board.card.phone`), bezahlt es damit diesen Auftrag. Nur bei `am-geraet` und nur für das Gerät des Versuchs. */
  phone?: { secret: string };
  /** Beleg oder Grund der Ablehnung. `null` bei `genehmigt` heißt bezahlt, aber noch nicht gebucht. */
  result: SaleResult | null;
};
/** Kurzlebiger Zugang für den Zahlungsbaustein auf dem iPhone, Antwort von `/v1/karte/verbindung`. */
export type PhoneLink = { secret: string; location: string };
/** Kartenzahlung am Tisch oder beim Mitnehmen. Zustände wie beim Verkauf, `result` ist die Antwort von `/v1/checkout`. */
export type CheckoutCardPayment = Omit<CardPayment, 'result'> & { result: TestCheckoutResult | null };
/** Laufender Versuch an einem Tisch. Solange er offen ist, ändert sich an der Rechnung dieses Besuchs nichts. */
export type TableCard = { key: string; state: CardState; amountCents: number; partyId?: string };
/**
 * Unklar oder bezahlt und noch nicht gebucht, älteste zuerst. Jedes Gerät am Standort sieht sie, falls die Kasse ausfällt, die gesendet hat.
 * `label` nennt Tisch oder Mitnahme, im Direktverkauf fehlt es.
 */
export type UnresolvedCard = { key: string; state: 'unklar' | 'genehmigt'; amountCents: number; at: string; label?: string };
export type CardOutcome = 'annehmen' | 'ablehnen' | 'schweigen';
/** Belege des laufenden Geschäftstags, neueste zuerst. */
export type SaleReceipts = { businessDate: string; receipts: LedgerReceipt[] };

type Refused = { key: string; ok: false; message: string };
/** Gezähltes Bargeld für einen Geschäftstag. `coins` ist freiwillig und muss dann denselben Betrag ergeben. */
export type ClosingCheck = { businessDate: string; countedCents: number; coins?: CoinCount[] };
/** `check` gehört zur gesehenen Prüfung. Kam seither etwas dazu, wird nichts abgeschlossen. */
export type ClosingCheckResult = { ok: true; check: string; figures: ClosingFigures } | { ok: false; message: string };
/** `reason` ist Pflicht, wenn gezählter und erwarteter Bestand abweichen. Was nicht bleibt, gilt als entnommen. */
export type ClosingCommand = ClosingCheck & { key: string; check: string; reason?: string; remainingCents: number };
export type ClosingResult = { key: string; ok: true; closing: Closing } | Refused;
/** Anfrage an `abschluss/stand`. `month` wie „2026-12“ liefert zusätzlich diesen Monat. */
export type ClosingQuery = { month?: string };
/** Stand vor dem Zählen: ohne erwarteten Bestand und ohne Barsumme. */
export type ClosingState = {
  businessDate: string;
  /** Offene Geschäftstage, älteste zuerst. Nur der erste lässt sich abschließen. */
  days: { businessDate: string; receipts: number; entries: number }[];
  /** Testtage vor Beginn der Kassenführung. Der erste Abschluss schließt sie ungezählt mit ab. */
  earlier: { days: number; from: string; to: string } | null;
  /** Was den ersten offenen Tag noch hindert. An einem früheren Tag steht hier nie etwas. */
  openTables: { id: number; name: string; status: SharedTable['status'] }[];
  openCard: boolean;
  /** Offene Kassenbuchungen und die der letzten zehn Abschlüsse, neueste zuerst. */
  entries: CashEntry[];
  /** Die letzten zehn, neueste zuerst. Mit Beträgen nur für Schichtleitung und Inhaber:in. */
  closings: (ClosingHead | Closing)[];
  /**
   * Nur mit `month` in der Anfrage: alle Abschlüsse und Kassenbuchungen mit Geschäftsdatum in diesem Monat, neueste zuerst.
   * Beträge der Abschlüsse wie oben. Offene Kassenbuchungen haben kein `closing`.
   */
  month?: { closings: (ClosingHead | Closing)[]; entries: CashEntry[] };
};
/** Einlage oder Entnahme mit positivem Betrag, oder die Gegenbuchung zu einer Kassenbuchung. */
export type CashCommand =
  | { key: string; direction: 'einlage' | 'entnahme'; kind: CashKind; amountCents: number; text: string }
  | { key: string; reversesId: string; reason: string };
export type CashResult = { key: string; ok: true; entry: CashEntry } | Refused;
/** Neueste Fassung zuerst. Leer, solange nichts eingetragen ist. */
export type VenueDetailsState = { versions: VenueDetailsVersion[] };
/** `version` ist die gesehene Fassung, 0 ohne Angaben. */
export type VenueDetailsCommand = { key: string; version: number; details: VenueDetails };
export type VenueDetailsResult = { key: string; ok: true; details: VenueDetailsVersion } | Refused;

export type Board = {
  teamOperations?: true;
  /** Paket „Nur Kasse“: keine Tische, keine Bons, keine Stationen. Ohne Angabe gilt Kasse mit Service. */
  plan?: 'kasse';
  /** Angebundenes Kartengerät. Ohne Angabe wird Karte von Hand bestätigt. */
  card?: { name: string; simulated: boolean; unresolved: UnresolvedCard[];
    /** Das Gerät, auf dem kassiert wird, liest die Karte selbst. Kann es das nicht, wird von Hand bestätigt. */
    phone?: true };
  /** Der Server nimmt Kartenzahlungen am Tisch und beim Mitnehmen über das Kartengerät an (`/v1/checkout/karte`). */
  cardCheckout?: true;
  confirmedAt?: string;
  completedVisits?: CompletedVisit[];
  orderOptions?: true;
  catalogRevision?: number;
  testCheckout?: true;
  requiresCheckout?: true;
  tableParties?: true;
  /** Der Server kennt die Aktion `guests`. Fehlt das Feld, lässt sich die Gästezahl nach dem Öffnen nur lesen. */
  guestCount?: true;
  /** Der Server kennt Teilzahlungen (`items` in `TestCheckout`). */
  splitPayment?: true;
  /** Der Server kennt die Aktion `moveTable`. */
  moveTable?: true;
  /** Der Server kennt die Aktionen `takeaway` und `pickup`. */
  takeaway?: true;
  /** Der Server kennt Tagesabschluss und Kassenbuch. */
  dayClosing?: true;
  /** Ältester früherer Geschäftstag, der noch nicht abgeschlossen ist. Der Verkauf läuft trotzdem weiter. */
  unclosedDay?: string;
  catalogGroups?: PilotProfile['groups'];
  businessTotals?: { date: string; orderCount: number; orderCents: number | null; receiptCount?: number; testRevenueCents?: number };
  control?: Control;
  /** Kennung des Logos für `GET /v1/bild/<logo>`, `null` ohne Logo. `venue` ist der Anzeigename des Betriebs. */
  logo?: string | null;
  /** Aktueller Tischplan. Er gilt vor dem Plan aus der Anmeldung, der bei längerer Sitzung veraltet. */
  plans?: PilotProfile['plans'];
  revision: number; venue: string; businessDate: string; tables: SharedTable[]; products: Product[]; events: ShiftEvent[];
};
export type Snapshot = {
  board: Board | null; status: 'connecting' | 'online' | 'offline' | 'pending' | 'uncertain';
  message: string; error: boolean; actor: string; lastSync: string | null;
};
export type Request = { key: string; tableId: number; expectedVersion: number; action: Action };
export type Reply = { board: Board; actor: string; result?: { key: string; ok: boolean; message: string } };

// A read-only view over confirmed station tickets. No payment or guest data.
export type StockSignal = { ticket: string; table: number; at: string } &
  ({kind: 'send'; lines: Line[]} | {kind: 'serve'});
export type StockPage = { venueId: string; cursor: number; more: boolean; signals: StockSignal[] };
