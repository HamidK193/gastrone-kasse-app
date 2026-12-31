// Sold out ("Ausverkauft") and favourites of the order screen. Pure reads over the RAM session; the
// commands (`setSoldOut`, `favorite`) are in model.ts and catalog-admin.ts and write the audit.
import type { Cashier, Product, Session } from './model';
import { businessDateFor } from './time';

export type SoldOut = { businessDate: string; at: string; by: Cashier };

/** App-local grant of shift lead and owner: mark an article sold out and undo it. */
export const SOLD_OUT_GRANT = 'catalog.soldOut';

/**
 * Sold-out mark of a product that still applies at `at`. A mark only holds for the business day it
 * was set on (cut-off 05:00 Berlin), so the next business day starts with every article available.
 */
export function soldOutEntry(session: Session, productId: string, at = new Date().toISOString()) {
  const entry = session.soldOut?.[productId];
  return entry && entry.businessDate === businessDateFor(at) ? entry : undefined;
}

export const isSoldOut = (session: Session, productId: string, at?: string) =>
  !!soldOutEntry(session, productId, at);

/** Curated favourites in their manual order; products removed from the catalog are skipped. */
export function favoriteProducts(session: Session): Product[] {
  return (session.favorites ?? []).flatMap(id => session.catalog.filter(p => p.id === id));
}

/** Initial favourites of the demo venue (curated in the Verwaltung afterwards). */
export const initialFavorites = () => ['pils', 'limonade', 'wasser', 'cappuccino', 'bruschetta', 'pasta'];
