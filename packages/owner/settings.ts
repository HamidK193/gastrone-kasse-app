// Einstellungen des Betriebs. Web (`/inhaber-api/…`) und App (`/v1/verwaltung/…`) benutzen dieselben Befehle.
// Vorgabe: docs/product/COCKPIT-29-12.md. Uhrzeiten sind Ortszeit „HH:MM“, Wochentage 1 (Montag) bis 7 (Sonntag).
import type { PilotTable } from '../shift/pilot';

export type WeekDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** Ein fehlender Wochentag heißt geschlossen. */
export type OpeningDay = { day: WeekDay; open: string; close: string };
/** Feste Schichtzeit wie „Frühschicht“. Grundlage für den späteren Dienstplan, keine gebuchte Arbeitszeit. */
export type ShiftTemplate = { id: string; name: string; start: string; end: string; days: WeekDay[] };

/** Aussehen neuer Testbelege. Pflichtangaben wie Name, Anschrift und Steuer stehen immer auf dem Beleg. */
export type ReceiptLook = {
  width: 58 | 80;
  showLogo: boolean;
  /** Name zusätzlich zum Logo. Ohne Logo steht der Name immer da. */
  showName: boolean;
  header: string;
  footer: string;
  showTable: boolean;
  showStaff: boolean;
  /** Felder für Anlass, bewirtete Personen, Ort und Unterschrift anhängen. */
  hospitality: boolean;
};

export type VenueSettings = {
  version: number;
  /** Anzeigename in Web und App. Der Firmenname auf Belegen kommt aus den Betriebsangaben. */
  name: string;
  /** Kennung des Logos für `GET /v1/bild/<logo>`, `null` ohne Logo. Sie hängt am Inhalt. */
  logo: string | null;
  phone: string;
  email: string;
  website: string;
  /** `null`: noch nichts eingetragen. */
  hours: OpeningDay[] | null;
  kitchenUntil: string | null;
  shifts: ShiftTemplate[];
  receipt: ReceiptLook;
};
export type VenueChange =
  | { kind: 'name'; name: string }
  /** JPEG oder PNG als Daten-URL, höchstens 300 KB Dateigröße. `null` entfernt das Logo. */
  | { kind: 'logo'; image: string | null }
  | { kind: 'contact'; phone: string; email: string; website: string }
  | { kind: 'hours'; hours: OpeningDay[]; kitchenUntil: string | null }
  /** Ohne `id` vergibt der Server eine. Was fehlt, ist gelöscht. */
  | { kind: 'shifts'; shifts: (Omit<ShiftTemplate, 'id'> & { id?: string })[] }
  | { kind: 'receipt'; receipt: ReceiptLook };
/** `version` ist der gesehene Stand. Weicht er ab: 409, nichts geändert. */
export type VenueCommand = { key: string; version: number; change: VenueChange };

/** Tisch im Raster seines Bereichs, `row` und `col` ab 0. */
export type TablePlace = { id: number; label: string; seats: number; area: PilotTable['area']; row: number; col: number };
export type TablePlan = {
  revision: number;
  tables: TablePlace[];
  /** Entfernte Tische, die gerade belegt sind. Sie verschwinden, sobald sie frei sind. */
  leaving: { id: number; label: string }[];
};
/** Immer der ganze Plan. Ohne `id` ist der Tisch neu, was fehlt, wird entfernt. */
export type TablePlanCommand = { key: string; revision: number; tables: (Omit<TablePlace, 'id'> & { id?: number })[] };

export type GroupAction =
  /** `taxLike`: vorhandene Kategorie, deren Steuerzuordnung gilt. */
  | { kind: 'create'; name: string; station: 'Bar' | 'Küche'; taxLike: string }
  | { kind: 'edit'; id: string; name: string; station: 'Bar' | 'Küche' }
  | { kind: 'remove'; id: string };
export type GroupCommand = { key: string; revision: number; action: GroupAction };

export type StaffRole = 'inhaber' | 'leitung' | 'service' | 'bar' | 'kueche';
/** `pin: 'gemeinsam'`: Die Person nutzt noch die gemeinsame PIN der Inhaber:innen oder der Schichtleitung. */
export type StaffMember = { id: string; name: string; role: StaffRole; pin: 'eigene' | 'gemeinsam' | 'keine' };
export type StaffState = { version: number; people: StaffMember[]; login: { username: string; passwordChangedAt: string | null } };
export type StaffAction =
  | { kind: 'create'; name: string; role: StaffRole; pin: string | null }
  | { kind: 'edit'; id: string; name: string; role: StaffRole }
  /** `null` entfernt die eigene PIN. Geht nicht bei Inhaber:in und Schichtleitung. */
  | { kind: 'pin'; id: string; pin: string | null }
  | { kind: 'remove'; id: string }
  | { kind: 'password'; password: string };
/** `confirm`: PIN der angemeldeten Person. Pflicht beim Passwort und bei allem, was ein Inhaberprofil betrifft. */
export type StaffCommand = { key: string; version: number; confirm?: string; action: StaffAction };

/**
 * Person in der Antwort von `/v1/login`. Daneben stehen dort `logo` wie in `VenueSettings` und in `profile` der Anzeigename und der
 * aktuelle Tischplan. `/v1/leave` antwortet beim Personenwechsel genauso, nur ohne `viewer`.
 */
export type LoginPerson = { id: string; name: string; role: StaffRole; pinRequired: boolean };

/** Kassenzeiten und Stand jetzt, wie `Control` ohne Geräte. */
export type RegisterHours = { version: number; open: boolean; start: string; end: string };
export type RegisterHoursCommand = { key: string; version: number; start: string; end: string };

/**
 * Wege, jeweils POST. Lesen mit `{}`, ändern mit dem Befehl. Die Antwort ist immer der neue Stand.
 * betrieb       {} | VenueCommand          -> VenueSettings
 * tische        {} | TablePlanCommand      -> TablePlan
 * kategorien    GroupCommand               -> ManagementState (Web), Sortiment wie `/v1/sortiment` (App)
 * mitarbeiter   {} | StaffCommand          -> StaffState
 * kassenzeiten  {} | RegisterHoursCommand  -> RegisterHours
 * angaben       {} | VenueDetailsCommand   -> VenueDetailsState (Firma und Steuern im Belegbuch, siehe `packages/shift/types.ts`)
 * lager         {} | StockCommand          -> StockOverview (Zutaten, Ordner und Rezepturen, siehe `management.ts`)
 */
export const settingsPaths = ['betrieb', 'tische', 'kategorien', 'mitarbeiter', 'kassenzeiten', 'angaben', 'lager'] as const;
