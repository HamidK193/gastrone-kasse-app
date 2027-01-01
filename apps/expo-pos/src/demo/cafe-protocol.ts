import type { TestCheckout, TestCheckoutResult } from '../../../../packages/shift/live';
import type { VenueDetailsCommand, VenueDetailsState } from '../../../../packages/shift/types';
import type { ArticleCommand, NewArticleCommand, StockCommand, StockOverview } from '../../../../packages/owner/management';
import type { GroupCommand, StaffCommand, StaffState, TablePlan, TablePlanCommand, VenueCommand, VenueSettings } from '../../../../packages/owner/settings';
import type { PilotItem, PilotProfile } from '../../../../packages/shift/pilot';
import type { Transport } from '../../../../packages/shift/transport';
import type { SaleClient } from './cafe-sale';
import type { TableCards } from './cafe-table-card';
import type { TillLink } from './cafe-till';
import type { Workstation } from './shared-order';

export const roles = {
  service: 'Service', kueche: 'Küche', bar: 'Bar', leitung: 'Schichtleitung', inhaber: 'Inhaber',
};
export type CafeRole = keyof typeof roles;
/** Paket „Nur Kasse“ am Standort. Ohne Angabe gilt Kasse mit Service. */
export type Plan = 'kasse';
/** Paket aus Anmeldung oder Schichtstand, so gilt es schon vor dem ersten Schichtstand. */
export const planOf = (...sources: ({ plan?: Plan } | null | undefined)[]) => sources.find(source => source?.plan)?.plan;
export const roleName = (role: CafeRole, plan?: Plan) => plan === 'kasse' && role === 'service' ? 'Verkauf' : roles[role];
export const manages = (role: CafeRole) => role === 'leitung' || role === 'inhaber';
/** Die Einstellungen gehören der Inhaber:in. Der Server prüft das bei jedem Aufruf zusätzlich. */
export const configures = (role: CafeRole) => role === 'inhaber';
export const workstation = (role: CafeRole): Workstation =>
  role === 'bar' || role === 'kueche' ? role : 'service';

/**
 * `station`: gemeinsames Gerät in Küche oder Bar ohne Namen. Es darf nur Bons der eigenen Station fertig melden und zurückholen.
 * `pinRequired`: Ob diese Person ihre PIN eingibt. Ältere Kassendienste sagen es nicht.
 */
export type CafeProfile = { id: string; name: string; role: CafeRole; station?: true; pinRequired?: boolean };
/** Ohne Angabe des Kassendienstes hat nur die Inhaber:in eine PIN. */
export const needsPin = ({ role, pinRequired }: CafeProfile) => pinRequired ?? role === 'inhaber';
/** Schichtleitungen meldet erst ein Kassendienst an, der `pinRequired` nennt. */
export const selectable = ({ role, pinRequired }: CafeProfile) => role !== 'leitung' || pinRequired !== undefined;
/** `stations` und `logo` fehlen bei älteren Kassendiensten, `logo` ist `null` ohne Logo. */
export type Login = { login: string; profile: PilotProfile; scope: string; profiles?: CafeProfile[]; stations?: CafeProfile[]; plan?: Plan; logo?: string | null };
export type Credentials = { session: string; device: string };
export type ManageAction = { kind: 'open' | 'close' } | { kind: 'schedule'; start: string; end: string };
export type ManageCommand = ManageAction & { key: string; version: number };
export type ManageResult = { ok: boolean; message: string };

/**
 * Sortiment mit pausierten Artikeln und solchen ohne Preis. `withPhoto`: Kennungen der Artikel mit Bild. `photoIds`: zu jedem davon die Kennung
 * für `GET /v1/bild/<Kennung>`, ein neues Foto hat eine neue. Ein älterer Kassendienst nennt sie nicht.
 */
export type MenuState = { profile: PilotProfile; paused: PilotItem[]; withPhoto: string[]; photoIds?: Record<string, string>;
  /** Der Kassendienst kennt die Steuerart je Artikel (`tax`, `noMilk`), auch wenn noch kein Artikel eine eigene hat. */
  itemTax?: true };
export type MenuCommand = ArticleCommand | NewArticleCommand;
/** Einstellungen des Betriebs, je ein Weg unter `/v1/verwaltung/`. Kassenzeiten laufen in der App über `manage`, das auch öffnet und beendet. */
export type Settings = {
  betrieb: { state: VenueSettings; command: VenueCommand };
  /** Firma und Steuern im Belegbuch, jede Änderung ist eine neue Fassung. */
  angaben: { state: VenueDetailsState; command: VenueDetailsCommand };
  tische: { state: TablePlan; command: TablePlanCommand };
  mitarbeiter: { state: StaffState; command: StaffCommand };
  kategorien: { state: MenuState; command: GroupCommand };
  /** Zutaten, Ordner und Rezepturen, ohne Lieferanten und Einkaufspreise. */
  lager: { state: StockOverview; command: StockCommand };
};
export type Way = keyof Settings;
/** Der Kassendienst kennt diesen Weg noch nicht. Dann erscheint der Bereich nicht. */
export class Missing extends Error {}
export interface SettingsLink {
  read<W extends Way>(way: W): Promise<Settings[W]['state']>;
  /** Legt den Befehl zuerst auf dem Gerät ab. PINs und Passwörter nie: Solche Befehle stehen nur in der Anfrage. */
  write<W extends Way>(way: W, command: Settings[W]['command']): Promise<Settings[W]['state']>;
  /** Gesendet, aber ohne Antwort. Bleibt bis zur Antwort auf dem Gerät. */
  pending<W extends Way>(way: W): Settings[W]['command'] | null;
}
const ways: Way[] = ['betrieb', 'angaben', 'tische', 'mitarbeiter', 'kategorien', 'lager'];
/** Wartet eine Änderung am Betrieb auf ihre Bestätigung? */
export const awaitsAnswer = (link: SettingsLink | undefined) => !!link && ways.some(way => link.pending(way));
/** Enthält der Befehl eine PIN oder ein Passwort? */
export const secret = (command: Settings[Way]['command']) => 'confirm' in command
  || ('action' in command && (command.action.kind === 'password' || (command.action.kind === 'pin' || command.action.kind === 'create') && 'pin' in command.action && command.action.pin !== null));

/** Der Server hat geantwortet und die Änderung nicht übernommen. `outdated`: Jemand hat inzwischen gespeichert. */
export class Declined extends Error {
  outdated: boolean;
  constructor(message: string, outdated = false) {
    super(message);
    this.outdated = outdated;
  }
}
/** Ebenso, aber nur im Augenblick. Wer sofort wieder fragt, bekommt dieselbe Antwort. */
export class NotNow extends Declined {}

export interface StorageIO {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

// Readers are synchronous. Serialize writes and retry the last snapshot on storage errors.
export async function deviceCopy(storage: StorageIO, key: string) {
  let cache = await storage.get(key);
  let outstanding = Promise.resolve();
  let failed = false;
  function save(value: string) {
    outstanding = outstanding.then(async () => {
      try {
        await storage.put(key, value);
        failed = false;
      } catch {
        failed = true;
      }
    });
  }
  return {
    read: () => cache,
    write: (value: string) => {
      cache = value;
      save(value);
    },
    flush: async () => {
      if (failed && cache !== null) save(cache);
      await outstanding;
      if (failed) throw new Error('Das Gerät konnte den Stand nicht sichern.');
    },
  };
}
/** Entwürfe einer Person für ihren ShiftClient. */
export async function workingCopy(storage: StorageIO, prefix: string, station: Workstation) {
  const copy = await deviceCopy(storage, prefix + '.gastrone.shift.v1.' + station);
  return { ...copy, write: (_key: string, value: string) => copy.write(value) };
}

export type CafeConnection = {
  role: CafeRole;
  name?: string;
  profileId?: string;
  /** Gemeinsames Gerät einer Station. */
  shared?: boolean;
  profile: PilotProfile;
  transport: Transport & { flush(): Promise<void> };
  /** Auswahl an Tischen, die gerade öffnen, und gesehene Preise. Gehört wie der Entwurf zur Person. */
  desk?: { read(): string | null; write(value: string): void };
  expired(): boolean;
  /** Stand für die Personenwahl nach dem Abmelden: Name, Logo und Personen, soweit dieses Gerät sie seit der Anmeldung neu erfahren hat. */
  readonly account?: Login;
  /** Einstellungen des Betriebs, nur für die Inhaber:in. */
  settings?: SettingsLink;
  /** Kassenabschluss und Kassenbuch, für jedes persönliche Profil. Ob es sie gibt, sagt `board.dayClosing`. */
  till?: TillLink;
  leave(): Promise<string | undefined>;
  pending: ManageCommand | null;
  readonly checkoutPending: TestCheckout | null;
  checkout(command: TestCheckout): Promise<TestCheckoutResult>;
  manage(command: ManageCommand): Promise<ManageResult>;
  menu(): Promise<MenuState>;
  photo(id: string): Promise<string | null>;
  /** Gesendete Artikeländerung ohne Antwort des Servers. Bleibt bis zur Antwort auf dem Gerät. */
  readonly menuPending: MenuCommand | null;
  saveArticle(command: MenuCommand): Promise<MenuState>;
  plan?: Plan;
  /** Direktverkauf im Paket „Nur Kasse“. Der Stand gehört zu Gerät und Standort und überdauert die Anmeldung. */
  sales: SaleClient;
  /** Kartenzahlung an Tisch und Mitnahme über das Kartengerät. Ob es sie gibt, sagt `board.cardCheckout`. */
  cards?: TableCards;
};
