// Lesemodell des Belegbuchs (backend/ledger). Geld in ganzen Cent, Steuer in Basispunkten (1900 = 19 %).
// Zeitpunkte sind UTC mit Z, das Geschäftsdatum ist ein eigenes Feld JJJJ-MM-TT.
export type LedgerOrigin = 'kasse' | 'import-orderbird';
export type ReceiptKind = 'beleg' | 'storno';
export type ServiceMode = 'inhouse' | 'takeaway';
export type RevenueGroup = 'essen' | 'getraenke' | 'sonstiges';
export type MethodKind = 'bar' | 'karte' | 'gutschein' | 'sonstige';
export type TipRecipient = 'personal' | 'betrieb';
export type FiscalState = 'nicht-eingerichtet' | 'signiert' | 'ausfall' | 'importiert';

// Herkunft ist bei jedem Lesen Pflicht: Kasse-Test, Kasse-Echt und Import stehen nie in einer Summe.
// Erlaubt sind kasse/true (Serie T), kasse/false (Serie B) und import-orderbird/false (Serie I).
export type LedgerScope = { origin: LedgerOrigin; test: boolean };
export type DayRange = LedgerScope & { from: string; to: string };        // Geschäftsdaten, beide einschließlich
export type DayScope = LedgerScope & { businessDate: string };

export type LedgerLine = {
  position: number; articleRef: string | null; name: string; groupName: string; superGroup: string | null;
  revenueGroup: RevenueGroup; labels: string[];
  quantity: number;            // negativ bei Storno und Rücknahme
  unitCents: number; discountCents: number;
  grossCents: number;          // quantity * unitCents - discountCents, brutto
  taxRateBp: number;           // Steuersatz zum Verkaufszeitpunkt
  serviceMode: ServiceMode;
};
export type LedgerPayment = {
  methodKind: MethodKind; methodName: string;
  amountCents: number;         // Anteil am Belegbetrag, ohne Trinkgeld
  tipCents: number; tipRecipient: TipRecipient | null;
};
export type LedgerReceipt = {
  id: string; venueId: string; kind: ReceiptKind; origin: LedgerOrigin; test: boolean;
  series: 'T' | 'B' | 'I'; number: number;
  businessDate: string; closedAt: string;
  tableLabel: string | null; partyLabel?: string; guests: number | null; staffName: string;
  part?: number;               // laufende Nummer der Teilzahlung ab 1; nur der abschließende Beleg nennt Gäste
  totalCents: number;          // Summe der Positionen = Summe der Zahlungen, ohne Trinkgeld
  tipCents: number;            // nie Erlös
  reversesReceiptId: string | null;      // nur am Storno: der ursprüngliche Beleg
  reversedByReceiptId: string | null;    // nur am Beleg: sein Storno
  reversalReason?: string;               // nur am Storno, wenn beim Stornieren ein Grund angegeben wurde
  externalRef: string | null;            // nur Import: Kasse/Abschluss/Bon der Quelle
  fiscalState: FiscalState;
  lines: LedgerLine[]; payments: LedgerPayment[];
};
export type MethodTotal = { methodKind: MethodKind; amountCents: number; tipCents: number };
export type DailyTotals = {
  businessDate: string;
  receipts: number;            // Belege minus Stornos
  stornos: number;
  grossCents: number;          // Belege und Stornos saldiert, ohne Trinkgeld
  tipCents: number;
  payments: MethodTotal[];     // feste Reihenfolge bar, karte, gutschein, sonstige; nur vorhandene Zahlarten
};

export type CashKind = 'wechselgeld' | 'von-bank' | 'privateinlage' | 'an-bank' | 'privatentnahme' | 'trinkgeld' | 'einkauf' | 'sonstiges';
/** Kassenbuchung. Unveränderlich, einen Fehler behebt eine Gegenbuchung mit eigener Nummer. */
export type CashEntry = {
  id: string; number: number; businessDate: string; bookedAt: string; staffName: string;
  kind: CashKind; amountCents: number;   // Einlage positiv, Entnahme negativ
  text: string;                          // an der Gegenbuchung der Grund
  reversesId?: string;                   // nur an der Gegenbuchung: die ursprüngliche Buchung
  reversedById?: string;                 // nur an der ursprünglichen Buchung
  closing?: number;                      // Nummer des Abschlusses; fehlt, solange der Tag offen ist
};

export type TaxTotal = { taxRateBp: number; grossCents: number; netCents: number; taxCents: number };
export type CoinCount = { valueCents: number; count: number };
/** Summen eines Tagesabschlusses. Belege und Gegenbelege sind saldiert, Umsatz ist immer ohne Trinkgeld. */
export type ClosingFigures = {
  receipts: number; stornos: number;     // Belege und Gegenbelege, getrennt gezählt
  firstReceipt: string | null; lastReceipt: string | null;   // „T-12“; `null`, wenn nur Kassenbuchungen anfielen
  grossCents: number; taxes: TaxTotal[]; payments: MethodTotal[];
  otherTipCents: number;                 // Trinkgeld, das nicht bar gezahlt wurde
  openingCents: number;                  // Wechselgeld des vorigen Abschlusses
  cashCents: number; cashTipCents: number;
  depositCents: number; withdrawalCents: number;   // eine Gegenbuchung mindert die Seite ihrer ursprünglichen Buchung
  expectedCents: number;                 // openingCents + cashCents + cashTipCents + depositCents - withdrawalCents
  countedCents: number | null; coins?: CoinCount[];
  differenceCents: number | null;        // gezählt minus erwartet
};
/** Was jede angemeldete Person von einem Abschluss sieht. `counted: false`: Testtag vor Beginn der Kassenführung. */
export type ClosingHead = { id: string; number: number; test: true; businessDate: string; closedAt: string; staffName: string; counted: boolean };
export type Closing = ClosingHead & {
  figures: ClosingFigures; reason?: string;
  remainingCents: number;                // bleibt als Wechselgeld in der Kasse
  withdrawnCents: number | null;         // beim Abschluss entnommen
};

/** Betriebsangaben für Abschluss und Export. Unbekannte Steuernummer oder USt-ID ist `null`. */
export type VenueDetails = {
  name: string; street: string; postalCode: string; city: string;
  country: string;                       // ISO 3166 mit drei Buchstaben, etwa DEU
  taxNumber: string | null; vatId: string | null;
};
export type VenueDetailsVersion = VenueDetails & { version: number; businessDate: string; changedAt: string; staffName: string };
