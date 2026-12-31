import type { Product, RevenueGroup, Session } from './model';
import { actorFor, addAudit, hasGrant, requireAccess, serial } from './access';
import { identityFixture as f } from './pilot';
import { pinCredential, pinRequired } from './pin-verifier';

export type ProductGroup = { id: string; name: string; superGroup: string; revenueGroup: RevenueGroup; version: number };
type Command = { key: string; reason: string; expectedVersion: number };
export type AdminAction =
  | (Command & { type: 'saveProductGroup'; groupId?: string; values: Omit<ProductGroup, 'id' | 'version'> })
  | (Command & { type: 'saveProduct'; productId?: string; expectedGroupVersion: number; values: Pick<Product, 'name' | 'detail' | 'cents'> & { groupId: string; modifierGroups: NonNullable<Product['modifierGroups']>; notePresets: string[] } })
  | (Command & { type: 'managePin'; staffProfileId: string; operation: 'reset' | 'require' | 'remove' })
  | FavoriteAction;
/** Curating the "Favoriten" group of the order screen: no tax effect, so no reason is asked. */
export type FavoriteAction = { type: 'favorite'; productId: string; operation: 'pin' | 'unpin' | 'up' | 'down'; expectedVersion: number; key: string };
export const adminTypes = new Set(['saveProductGroup', 'saveProduct', 'managePin', 'favorite']);
export const MAX_FAVORITES = 16;
const favoriteWords = { pin: 'angeheftet', unpin: 'entfernt', up: 'nach vorn', down: 'nach hinten' } as const;
function applyFavorite(s: Session, a: FavoriteAction, at: string) {
  const before = [...(s.favorites ?? [])], product = s.catalog.find(p => p.id === a.productId), index = before.indexOf(a.productId);
  requireAccess(product, 'Produkt nicht verfügbar.');
  requireAccess(Number.isSafeInteger(a.expectedVersion) && a.expectedVersion === (s.favoritesVersion ?? 0), 'Favoriten inzwischen geändert. Bitte neu laden.');
  requireAccess(['pin', 'unpin', 'up', 'down'].includes(a.operation), 'Ungültige Favoritenaktion.');
  const after = [...before];
  if (a.operation === 'pin') {
    requireAccess(index < 0, `${product.name} ist schon ein Favorit.`);
    requireAccess(before.length < MAX_FAVORITES, `Höchstens ${MAX_FAVORITES} Favoriten.`);
    after.push(product.id);
  } else {
    requireAccess(index >= 0, `${product.name} ist kein Favorit.`);
    const to = a.operation === 'up' ? index - 1 : index + 1;
    if (a.operation === 'unpin') after.splice(index, 1);
    else { requireAccess(to >= 0 && to < after.length, 'Diese Reihenfolge ist schon erreicht.'); [after[index], after[to]] = [after[to], after[index]]; }
  }
  s.favorites = after; s.favoritesVersion = (s.favoritesVersion ?? 0) + 1;
  addAudit(s, 'favorites.changed', at, `${product.name} ${favoriteWords[a.operation]} · v${s.favoritesVersion}`, { key: a.key, favoritesChange: { before, after }, actor: actorFor(s)! });
}
const text = (value: string, max: number, min = 1) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);
const cents = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 99999999;
const unique = (values: string[]) => new Set(values.map(v => v.trim().toLocaleLowerCase('de-DE'))).size === values.length;
export function applyAdmin(s: Session, a: AdminAction, at: string) {
  requireAccess(hasGrant(s, a.type === 'managePin' ? 'team.pin.reset' : 'catalog.manage'), 'Keine Verwaltungsberechtigung.');
  if (a.type === 'favorite') { applyFavorite(s, a, at); return; }
  requireAccess(text(a.reason, 120, 3), 'Bitte einen Grund mit 3 bis 120 Zeichen ohne Steuerzeichen angeben.');
  requireAccess(Number.isSafeInteger(a.expectedVersion) && a.expectedVersion >= 0, 'Ungültige erwartete Version.');
  if (a.type === 'managePin') {
    const p = f.staffProfiles.find(p => p.id === a.staffProfileId), before = pinCredential(s, a.staffProfileId);
    requireAccess(p?.appOperator && p.status === 'active' && (p.venueIds as readonly string[]).includes(s.deviceAccess!.venueId) && p.id !== s.operator!.staffProfileId, 'Nur PINs anderer aktiver App-Profile verwalten.');
    requireAccess(before.version === a.expectedVersion, 'PIN-Einstellung inzwischen geändert. Bitte neu laden.');
    requireAccess(['reset', 'require', 'remove'].includes(a.operation), 'Ungültige PIN-Aktion.');
    requireAccess(a.operation !== 'remove' || !pinRequired(p.id), 'Freigabeprofile behalten die PIN-Pflicht.');
    requireAccess(a.operation !== 'require' || before.state === 'off', 'PIN-Pflicht ist bereits aktiv.');
    s.pinCredentials[p.id] = { state: a.operation === 'remove' ? 'off' : 'resetRequired', version: before.version + 1 };
    // Credential maintenance does not bypass a failed-attempt lock: recovery is separate.
    addAudit(s, 'profile.pinChanged', at, `${p.displayName} · ${a.operation} · v${before.version + 1} · ${a.reason.trim()}`, { key: a.key });
    return;
  }
  if (a.type === 'saveProductGroup') {
    const before = s.productGroups.find(g => g.id === a.groupId);
    requireAccess(!a.groupId || before, 'Warengruppe nicht verfügbar.');
    requireAccess((before?.version ?? 0) === a.expectedVersion, 'Warengruppe inzwischen geändert. Bitte neu laden.');
    const v = a.values;
    requireAccess(text(v.name, 40, 2) && text(v.superGroup, 40, 2) && ['food', 'drinks', 'other'].includes(v.revenueGroup), 'Warengruppe: Name, Obergruppe und Umsatzgruppe prüfen.');
    requireAccess(!['alle', 'favoriten'].includes(v.name.trim().toLocaleLowerCase('de-DE')), 'Dieser Name ist für die Artikelauswahl reserviert.');
    requireAccess(!s.productGroups.some(g => g.id !== before?.id && g.name.toLocaleLowerCase('de-DE') === v.name.trim().toLocaleLowerCase('de-DE')), 'Warengruppenname bereits vergeben.');
    const after: ProductGroup = { id: before?.id ?? serial(s), name: v.name.trim(), superGroup: v.superGroup.trim(), revenueGroup: v.revenueGroup, version: (before?.version ?? 0) + 1 };
    if (before) s.productGroups[s.productGroups.indexOf(before)] = after; else s.productGroups.push(after);
    s.catalog.filter(p => p.groupId === after.id).forEach(p => { p.group = after.name; p.revenueGroup = after.revenueGroup; p.version = (p.version ?? 1) + 1; });
    addAudit(s, a.type, at, `${after.name} · v${after.version} · ${a.reason.trim()}`, { key: a.key, catalogChange: { before, after } });
    return;
  }
  const before = s.catalog.find(p => p.id === a.productId), v = a.values;
  requireAccess(!a.productId || before, 'Produkt nicht verfügbar.');
  requireAccess((before?.version ?? 0) === a.expectedVersion, 'Produkt inzwischen geändert. Bitte neu laden.');
  const group = s.productGroups.find(g => g.id === v.groupId);
  requireAccess(group && group.version === a.expectedGroupVersion, 'Warengruppe inzwischen geändert. Bitte Zuordnung prüfen.');
  requireAccess(text(v.name, 60, 2) && text(v.detail, 120, 0) && cents(v.cents), 'Produktname, Beschreibung oder Integer-Centpreis ungültig.');
  requireAccess(Array.isArray(v.modifierGroups) && v.modifierGroups.length <= 12 && unique(v.modifierGroups.map(g => g.id)), 'Extragruppe doppelt oder zu viele Gruppen.');
  for (const g of v.modifierGroups) {
    requireAccess(text(g.id, 60) && text(g.name, 40) && typeof g.required === 'boolean' && Array.isArray(g.options) && g.options.length > 0 && g.options.length <= 20 && unique(g.options.map(o => o.id)), 'Ungültige Extragruppe oder doppelte Option.');
    requireAccess(Number.isSafeInteger(g.min) && Number.isSafeInteger(g.max) && g.min >= 0 && g.max >= Math.max(g.min, g.required ? 1 : 0) && g.max <= g.options.length, 'Extragruppe: Pflicht/min/max prüfen.');
    requireAccess(g.options.every(o => text(o.id, 60) && text(o.name, 60) && cents(o.priceCents)), 'Ungültige Option oder Integer-Aufpreis.');
  }
  requireAccess(v.cents + v.modifierGroups.reduce((n, g) => n + g.options.reduce((sum, o) => sum + o.priceCents, 0), 0) <= 99999999, 'Gesamtpreis zu groß.');
  requireAccess(Array.isArray(v.notePresets) && v.notePresets.length <= 20 && unique(v.notePresets) && v.notePresets.every(n => text(n, 120)), 'Notizvorlagen doppelt, zu lang oder ungültig.');
  const after: Product = { id: before?.id ?? serial(s), name: v.name.trim(), detail: v.detail.trim(), cents: v.cents, groupId: group.id, group: group.name, revenueGroup: group.revenueGroup, version: (before?.version ?? 0) + 1, modifierGroups: v.modifierGroups, notePresets: v.notePresets.map(n => n.trim()), ...(before?.size ? { size: true } : {}) };
  if (before) s.catalog[s.catalog.indexOf(before)] = after; else s.catalog.push(after);
  addAudit(s, a.type, at, `${after.name} · v${after.version} · ${a.reason.trim()}`, { key: a.key, catalogChange: { before, after }, actor: actorFor(s)! });
}
