import type { Closing } from '../ledger/types';

// Datenexporte im Cockpit (AUSBAU-22-12, Abschnitt 22). Alle Wege sind POST unter `/inhaber-api/`, nur mit Inhabersitzung.
// export/stand            ExportRange             -> ExportState
// export/dsfinvk          ExportRange             -> ZIP-Datei (application/zip), Name wie `dsfinvkName`
// export/datev/angaben    {} | DatevOfficeCommand -> DatevOfficeState, immer der neue Stand
// export/datev/protokoll  DatevLogCommand         -> DatevLogged
// Ablehnung wie überall: 400 und 409 mit `{ error }`. 409 heißt bei der Datei: kein Abschluss im Zeitraum, eine Summe passt
// nicht, das Belegbuch enthält etwas, das der Export nicht abbildet, oder es läuft schon ein Export.

/** Geschäftsdaten „2026-12-01“, beide einschließlich, höchstens zwölf Monate. */
export type ExportRange = { from: string; to: string };
/** Was der Export für diesen Zeitraum enthält und was ihm fehlt. Beträge nur aus gespeicherten Abschlüssen. */
export type ExportState = ExportRange & {
  /** Jeder Abschluss im Zeitraum, älteste zuerst. Leer heißt, es gibt nichts zu exportieren. */
  closings: Closing[];
  /** Tage im Zeitraum mit Belegen oder Kassenbuchungen ohne Abschluss. Sie fehlen in der Datei. */
  openDays: { businessDate: string; receipts: number; entries: number }[];
  /** Nummern der Abschlüsse, an deren Tag etwas noch nicht eingetragen war: Name und Anschrift oder jede Steuerkennung. Steuernummer oder USt-IdNr. genügt. */
  missing: { address: number[]; taxNumber: number[] };
};

export const dsfinvkName = ({ from, to }: ExportRange) => `gastrone-dsfinvk-TEST_${from}_${to}.zip`;

/** Konten der Steuerberatung. Dieselben Schlüssel wie `datevAccounts` im Cockpit. */
export const datevAccountKeys = ['revenue19', 'revenue7', 'revenue0', 'offset', 'cash', 'card', 'voucher', 'invoice', 'tip'] as const;
export type DatevAccountKey = typeof datevAccountKeys[number];
/** Angaben der Steuerberatung zum Standort. Jedes Feld steht da, ein leerer Text heißt „noch nicht eingetragen“. */
export type DatevOffice = {
  /** 1001 bis 9999999. */
  advisor: string;
  /** 1 bis 99999. */
  client: string;
  /** Erster Tag eines Monats, „2026-01-01“. Der Monat gilt für jedes Jahr. */
  yearStart: string;
  /** „4“ bis „8“. */
  accountLength: string;
  framework: '' | 'SKR03' | 'SKR04' | 'custom';
  /** 4 bis 8 Ziffern, nicht nur Nullen. Ist `accountLength` eingetragen, genau so viele. */
  accounts: Record<DatevAccountKey, string>;
  costCenter1: string;
  costCenter2: string;
};
/** `version` 0: noch nie gespeichert, alle Felder leer. */
export type DatevOfficeState = { version: number; office: DatevOffice };
/**
 * Immer alle Felder. `version` ist der gesehene Stand, weicht er ab: 409, nichts geändert. Unvollständig geht, falsch geformt nicht
 * (400 mit dem Feld im Text). Ob die Angaben zusammen eine Datei ergeben, etwa doppelte Konten, prüft das Cockpit vor dem Export.
 */
export type DatevOfficeCommand = { key: string; version: number; office: DatevOffice };

/**
 * Meldet eine fertige DATEV-Datei, bevor sie gespeichert wird. 409, wenn `closings` nicht genau die Abschlüsse im Zeitraum sind oder
 * dort noch ein Tag offen ist. Dann neu laden, die Datei neu bauen und mit neuem `key` melden.
 * Eine Wiederholung mit demselben `key` und Inhalt schreibt nichts und bekommt dieselbe Antwort.
 */
export type DatevLogCommand = ExportRange & {
  /** 32 Hexziffern in Kleinbuchstaben, wie beim Tagesabschluss. */
  key: string;
  /** Nummern der enthaltenen Abschlüsse, aufsteigend. */
  closings: number[];
  /** Buchungszeilen in der Datei, ohne Kopfzeilen. 1 bis 99999. */
  rows: number;
  /** SHA-256 der gespeicherten Datei, 64 Hexziffern in Kleinbuchstaben. */
  sha256: string;
};
export type DatevLogged = { key: string; loggedAt: string };
