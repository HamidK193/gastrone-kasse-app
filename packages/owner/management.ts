import type { PilotItem, PilotModifier, PilotProfile } from '../shift/pilot';
import type { TaxKind } from '../shift/tax';

// Einstellungen des Betriebs (Tische, Mitarbeiter, Logo, Kategorien) stehen in `settings.ts`.
export type StockUnit = 'g' | 'ml' | 'Stück';
export type PurchaseSettings = {
  supplier: string;
  packAmount: number;
  packCents: number;
  leadDays: number;
  reorderAt: number;
  target: number;
};
export type StockSupply = {
  id: string;
  name: string;
  unit: StockUnit;
  amount: number;
  /** `null`: angelegt, aber noch nie gezählt. `amount` ist dann 0 und kein Bestand. */
  countedAt: string | null;
  planning?: PurchaseSettings;
  /** Ordner der Zutat. Fehlt er, liegt sie unter „Ohne Ordner“. */
  folderId?: string;
};
export type StockFolder = { id: string; name: string };
export type RecipeIngredient = { id: string; amount: number };
export type StockState = {
  version: number;
  supplies: Record<string, StockSupply>;
  recipes: Record<string, RecipeIngredient[]>;
  /** Fehlt, solange der Betrieb noch keine Ordner hat. */
  folders?: StockFolder[];
};
/** Antwort von `lager`: derselbe Stand wie im Web, nur ohne Lieferanten und Einkaufspreise (`planning`). */
export type StockOverview = Omit<StockState, 'supplies'> & { supplies: Record<string, Omit<StockSupply, 'planning'>> };
export type StockAction =
  | { kind: 'create'; name: string; unit: StockUnit; amount: number }
  /** Zutatenliste ohne Bestand anlegen. Bereits vorhandene Namen bleiben unverändert. */
  | { kind: 'starter'; supplies: { name: string; unit: StockUnit; folder?: string }[] }
  | { kind: 'count'; id: string; amount: number }
  | { kind: 'recipe'; productId: string; ingredients: RecipeIngredient[] }
  | { kind: 'planning'; id: string; settings: PurchaseSettings }
  /** Name oder Einheit ändern. Eine neue Einheit verwirft Zählung und Einkaufsdaten, weil deren Mengen nicht mehr stimmen. */
  | { kind: 'edit'; id: string; name: string; unit: StockUnit }
  /** Zutat entfernen. Geht nur, solange keine Rezeptur sie verwendet. */
  | { kind: 'remove'; id: string }
  | { kind: 'folder'; name: string }
  | { kind: 'renameFolder'; id: string; name: string }
  /** Ordner löschen. Seine Zutaten liegen danach unter „Ohne Ordner“. */
  | { kind: 'removeFolder'; id: string }
  /** `folderId: null` heißt „Ohne Ordner“. */
  | { kind: 'move'; ids: string[]; folderId: string | null }
  /** Erste Ordner aus einer Zuordnung, etwa den bisherigen festen Gruppen. Vorhandene Zuordnungen bleiben. */
  | { kind: 'sortIntoFolders'; folders: { name: string; ids: string[] }[] };
export type StockCommand = { key: string; version: number; action: StockAction };

type OptionInput = Omit<PilotModifier['options'][number], 'noMilk'> & {
  /** Fehlt die Angabe, bleibt die gespeicherte. So löscht ein älteres Gerät nichts, was es nicht kennt. */
  noMilk?: boolean;
};
/** Angaben zu einem Artikel. Fehlt `tax`, bleibt die gespeicherte Steuerart, `null` stellt auf die der Kategorie zurück. */
type ArticleInput = Omit<PilotItem, 'id' | 'tax' | 'modifierGroups'> & {
  modifierGroups: (Omit<PilotModifier, 'options'> & { options: OptionInput[] })[];
  tax?: TaxKind | null; available: boolean; photo?: string | null;
};
/** Neuer Artikel: Die Kennung vergibt der Server, die Station kommt aus der Warengruppe, die Steuerart ohne `tax` ebenso. */
export type NewArticleCommand = {
  key: string;
  revision: number;
  reason: string;
  article: ArticleInput;
};
/** Fehlt `gtins`, bleiben die gespeicherten Barcodes erhalten. Nur eine leere Liste löscht sie. */
export type ArticleCommand = {
  key: string;
  revision: number;
  reason: string;
  article: ArticleInput & { id: string };
};
/** Zuordnung eines Artikelnamens aus der bisherigen Kasse zu Obergruppe und Warengruppe. */
export type ImportGroup = { name: string; group: 'food' | 'drinks' | 'other'; groupName: string };
export type ManagementState = {
  profile: PilotProfile;
  paused: PilotItem[];
  photos: Record<string, string>;
  stock: StockState;
  /** Fehlt, wenn für den Standort keine Zuordnung hinterlegt ist. */
  importGroups?: ImportGroup[];
};

/** Ein Vorgang im Verlauf „Wer hat was gemacht“. Zeitlich geordnet, ohne Summen oder Vergleiche je Person. */
export type ActivityEntry = {
  id: string;
  at: string;
  area: 'tisch' | 'verkauf' | 'kasse' | 'sortiment' | 'lager' | 'betrieb' | 'mitarbeiter';
  /** Kennung des Profils. `null` bei Vorgängen ohne persönliche Anmeldung. */
  actorId: string | null;
  /** Name zum Zeitpunkt des Vorgangs. `null`, wenn nur die Kennung festgehalten wurde. */
  actor: string | null;
  /** Tisch, Artikel oder Zutat, etwa „Tisch 12“ oder „Cappuccino groß“. */
  subject: string;
  /** Was passiert ist, etwa „Serviert“ oder „Preis geändert“. */
  label: string;
  /** Angegebener Grund, etwa bei Storno oder Preisänderung. */
  reason?: string;
};
export type ActivityDay = { venueId: string; businessDate: string; entries: ActivityEntry[] };

export const managementPath = '/inhaber-api';
