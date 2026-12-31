// Kategorien des Sortiments: anlegen, umbenennen, Bar oder Küche, löschen. Ohne React und ohne Netz.
// Maßgeblich prüft der Server (scripts/pilot/management-store.ts).
import { byName } from '../../../../packages/shift/sort';
import type { MenuState } from './cafe-protocol';
import { clean, follow, nameKey, type Area } from './cafe-way';

export type GroupStation = 'Bar' | 'Küche';
export type GroupDraft =
  | { kind: 'create'; name: string; station: GroupStation; taxLike: string }
  | { kind: 'edit'; id: string; name: string; station: GroupStation }
  | { kind: 'remove'; id: string };
export const groupsOf = ({ profile }: MenuState) => [...profile.groups].sort(byName);
/** Auch pausierte Artikel und solche ohne Preis zählen. Ohne Kategorie hingen sie in der Luft. */
export const articlesIn = ({ profile, paused }: MenuState, id: string) => [...profile.items, ...profile.unpriced ?? [], ...paused].filter(item => item.groupId === id).length;
export const articleCount = (count: number) => count === 1 ? '1 Artikel' : `${count} Artikel`;
const find = (state: MenuState | null, id: string) => state?.profile.groups.find(group => group.id === id);
const groupName = (value: string) => clean(value).replace(/\s+/g, ' ');

export const groupsArea: Area<'kategorien', GroupDraft> = {
  way: 'kategorien',
  version: state => state.profile.revision ?? 0,
  seen: command => command.revision,
  subject: ({ action }, state) => action.kind === 'remove' ? `${find(state, action.id)?.name ?? 'Kategorie'} gelöscht` : action.name,
  changes(state, draft) {
    if (draft.kind === 'create') return ['Neue Kategorie'];
    if (draft.kind === 'remove') return ['Kategorie löschen'];
    const group = find(state, draft.id);
    return [group?.name !== groupName(draft.name) && 'Name geändert', group?.station !== draft.station && 'Station geändert'].filter(text => typeof text === 'string');
  },
  problem(state, draft) {
    if ('id' in draft && !find(state, draft.id)) return 'Diese Kategorie gibt es nicht mehr';
    if (draft.kind === 'remove') {
      const count = articlesIn(state, draft.id);
      return count ? `Noch ${articleCount(count)} darin` : state.profile.groups.length === 1 ? 'Eine Kategorie muss bleiben' : undefined;
    }
    const key = nameKey(draft.name), own = draft.kind === 'edit' ? draft.id : undefined;
    if (!key) return 'Name fehlt';
    if (state.profile.groups.some(({ id, name }) => id !== own && nameKey(name) === key)) return 'Diese Kategorie gibt es schon';
    return draft.kind === 'create' && !find(state, draft.taxLike) ? 'Steuer wählen' : undefined;
  },
  command: (key, state, draft) => ({ key, revision: groupsArea.version(state), action: 'name' in draft ? { ...draft, name: groupName(draft.name) } : draft }),
  resume: ({ action }) => action,
  rebase(before, after, draft) {
    if (draft.kind === 'create') return { draft, notes: [] };
    const [old, now] = [find(before, draft.id), find(after, draft.id)];
    if (!old || !now) return { draft, notes: old ? [`„${old.name}“ ist inzwischen gelöscht`] : [] };
    const notes = [old.name !== now.name && `Name jetzt „${now.name}“`, old.station !== now.station && `Jetzt bei ${now.station}`].filter(text => typeof text === 'string');
    return { draft: draft.kind === 'edit' ? { ...draft, name: follow(draft.name, old.name, now.name), station: follow(draft.station, old.station, now.station as GroupStation) } : draft, notes };
  },
};
