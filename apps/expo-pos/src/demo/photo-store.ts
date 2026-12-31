// Photos of articles and people for the demo session. Deliberately outside the domain model: a photo
// is no fiscal data, so it is neither versioned with the product nor written to the audit log. The
// store lives in RAM only and is emptied when the demo is reset, logged out or started again.
import React from 'react';
import type { Session } from './model';
import { appProfiles, hasGrant, operatorValid } from './model';

export type PhotoTarget = { kind: 'article'; id: string } | { kind: 'person'; id: string };

/** Local picker results only: file, content, photo library, blob or inline image data. */
const localUri = /^(file|content|ph|assets-library|blob):|^data:image\//;
const keyOf = (target: PhotoTarget) => `${target.kind}:${target.id}`;

export const photoRightMessage = {
  article: 'Artikelfotos ändert nur, wer das Sortiment verwalten darf.',
  person: 'Du kannst nur dein eigenes Profilfoto ändern.',
} as const;

/** Article photos (and other people's photos) belong to the right to manage the catalog. */
export function canManageArticlePhotos(session: Session | null): boolean {
  return !!session && operatorValid(session) && hasGrant(session, 'catalog.manage');
}

/**
 * Who may change which photo. Everyone with a valid operator session changes their own profile
 * photo; article photos and the photos of other people need the right to manage the catalog.
 */
export function canChangePhoto(session: Session | null, target: PhotoTarget): boolean {
  if (!session || !operatorValid(session)) return false;
  if (target.kind === 'article') {
    return canManageArticlePhotos(session) && session.catalog.some(p => p.id === target.id);
  }
  if (!appProfiles(session).some(p => p.id === target.id)) return false;
  return target.id === session.operator!.staffProfileId || canManageArticlePhotos(session);
}

function requireRight(session: Session | null, target: PhotoTarget) {
  if (canChangePhoto(session, target)) return;
  throw new Error(photoRightMessage[target.kind]);
}

/** Frees a blob address on the web once nothing shows the photo any more. */
function release(uri: string | undefined) {
  if (!uri?.startsWith('blob:')) return;
  const url = (globalThis as { URL?: { revokeObjectURL?: (u: string) => void } }).URL;
  url?.revokeObjectURL?.(uri);
}

export class PhotoStore {
  private photos = new Map<string, string>();
  private listeners = new Set<() => void>();

  article(productId: string) {
    return this.photos.get(keyOf({ kind: 'article', id: productId }));
  }
  person(staffProfileId: string) {
    return this.photos.get(keyOf({ kind: 'person', id: staffProfileId }));
  }
  /** Sets or replaces a photo after the rights check. Throws a German message when not allowed. */
  set(session: Session | null, target: PhotoTarget, uri: string) {
    requireRight(session, target);
    if (typeof uri !== 'string' || !localUri.test(uri)) throw new Error('Dieses Bild lässt sich nicht verwenden.');
    const key = keyOf(target);
    const before = this.photos.get(key);
    if (before === uri) return;
    this.photos.set(key, uri);
    release(before);
    this.emit();
  }
  remove(session: Session | null, target: PhotoTarget) {
    requireRight(session, target);
    const key = keyOf(target);
    if (!this.photos.has(key)) return;
    release(this.photos.get(key));
    this.photos.delete(key);
    this.emit();
  }
  /** Demo reset: every photo of the session is gone. */
  clear() {
    if (!this.photos.size) return;
    this.photos.forEach(release);
    this.photos.clear();
    this.emit();
  }
  get size() {
    return this.photos.size;
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private emit() {
    this.listeners.forEach(listener => listener());
  }
}

/** The one store of the running app (RAM, one demo session at a time). */
export const photoStore = new PhotoStore();

/** Re-renders the calling screen when a photo changes and returns the store for lookups. */
export function usePhotos(): PhotoStore {
  const [, setVersion] = React.useState(0);
  React.useEffect(() => photoStore.subscribe(() => setVersion(v => v + 1)), []);
  return photoStore;
}
