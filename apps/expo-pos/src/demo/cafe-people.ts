// Mitarbeiter in den Einstellungen: Personen, Rollen, PINs und das Passwort des Betriebs. Ohne React und ohne Netz.
// PIN und Passwort stehen nur in dieser Eingabe und in der Anfrage, nie auf dem Gerät. Maßgeblich prüft der Server (scripts/partner/cafe-staff.mjs).
import type { StaffAction, StaffCommand, StaffMember, StaffRole, StaffState } from '../../../../packages/owner/settings';
import { roles } from './cafe-protocol';
import { clean, follow, nameKey, type Area } from './cafe-way';

type Confirm = { confirm: string };
export type PersonDraft = Confirm & (
  | { kind: 'create'; name: string; role: StaffRole; pin: string }
  | { kind: 'edit'; id: string; name: string; role: StaffRole }
  | { kind: 'pin'; id: string; pin: string }
  | { kind: 'unpin'; id: string }
  | { kind: 'remove'; id: string }
  | { kind: 'password'; password: string; again: string }
);
const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'long', year: 'numeric' });
const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
/** „29. Dezember 2026, 14:30“. */
export const berlinMoment = (at: string) => `${day.format(new Date(at))}, ${clock.format(new Date(at))}`;
export const pinName: Record<StaffMember['pin'], string> = { eigene: 'PIN gesetzt', gemeinsam: 'Gemeinsame PIN', keine: 'Ohne PIN' };
/** Was jede Rolle an der Kasse darf, in der Reihenfolge ihrer Rechte. */
export const roleOptions: { role: StaffRole; can: string }[] = [
  { role: 'service', can: 'Bestellen, servieren, kassieren' },
  { role: 'bar', can: 'Getränke fertig melden, bestellen, kassieren' },
  { role: 'kueche', can: 'Speisen fertig melden, bestellen, kassieren' },
  { role: 'leitung', can: 'Dazu Kasse öffnen und schließen' },
  { role: 'inhaber', can: 'Dazu Einstellungen und Berichte' },
];
/** Inhaber:in und Schichtleitung melden sich immer mit PIN an. */
export const leads = (role: StaffRole) => role === 'inhaber' || role === 'leitung';
export const findPerson = (state: StaffState | null, draft: PersonDraft) => 'id' in draft ? state?.people.find(({ id }) => id === draft.id) : undefined;
export const editDraft = ({ id, name, role }: StaffMember): PersonDraft => ({ kind: 'edit', id, name, role, confirm: '' });
/** Das eigene Profil und die letzte Inhaber:in behalten ihre Rolle und lassen sich nicht entfernen. */
export const fixed = ({ people }: StaffState, person: StaffMember, self?: string) =>
  person.id === self ? 'Dein eigenes Profil' : person.role === 'inhaber' && people.filter(({ role }) => role === 'inhaber').length === 1 ? 'Eine Person muss Inhaber bleiben' : undefined;
/** Die eigene PIN ist Pflicht beim Passwort und bei allem, was ein Inhaberprofil betrifft. */
export const needsConfirm = (state: StaffState | null, draft: PersonDraft) =>
  draft.kind === 'password' || ('role' in draft && draft.role === 'inhaber') || findPerson(state, draft)?.role === 'inhaber';

const isPin = (text: string) => /^\d{4}$/.test(text);
const personName = (value: string) => clean(value).replace(/\s+/g, ' ');
function mistake(state: StaffState, draft: PersonDraft) {
  if ('id' in draft && !findPerson(state, draft)) return 'Diese Person gibt es nicht mehr';
  if ('name' in draft) {
    const key = nameKey(draft.name), own = 'id' in draft ? draft.id : undefined;
    if (!key) return 'Name fehlt';
    if (state.people.some(({ id, name }) => id !== own && nameKey(name) === key)) return `„${personName(draft.name)}“ gibt es schon`;
  }
  switch (draft.kind) {
    case 'create': return draft.pin ? isPin(draft.pin) ? undefined : 'Die PIN braucht vier Ziffern' : leads(draft.role) ? `${roles[draft.role]} braucht eine PIN` : undefined;
    case 'edit': {
      const person = findPerson(state, draft)!;
      return leads(draft.role) && draft.role !== person.role && person.pin !== 'eigene' ? 'Bitte zuerst eine PIN setzen' : undefined;
    }
    case 'pin': return isPin(draft.pin) ? undefined : 'Die PIN braucht vier Ziffern';
    case 'password': return draft.password.length < 12 ? 'Mindestens 12 Zeichen' : draft.password !== draft.password.trim() ? 'Kein Leerzeichen am Anfang oder Ende'
      : draft.password === draft.again ? undefined : 'Die Wiederholung stimmt nicht überein';
    default: return undefined;
  }
}
const subjects: Record<Exclude<StaffAction['kind'], 'create' | 'password'>, (name: string, action: StaffAction) => string> = {
  edit: name => name, remove: name => `${name} entfernt`,
  pin: (name, action) => 'pin' in action && action.pin === null ? `PIN von ${name} entfernt` : `Neue PIN für ${name}`,
};
export const peopleArea: Area<'mitarbeiter', PersonDraft> = {
  way: 'mitarbeiter',
  version: state => state.version,
  seen: command => command.version,
  subject({ action }, state) {
    if (action.kind === 'password') return 'Passwort des Betriebs';
    if (action.kind === 'create') return action.name;
    const name = state?.people.find(({ id }) => id === action.id)?.name;
    return subjects[action.kind](action.kind === 'edit' ? action.name : name ?? 'Person', action);
  },
  changes(state, draft) {
    switch (draft.kind) {
      case 'create': return ['Neue Person'];
      case 'edit': {
        const person = findPerson(state, draft);
        return [person?.name !== personName(draft.name) && 'Name geändert', person?.role !== draft.role && 'Rolle geändert'].filter(text => typeof text === 'string');
      }
      case 'pin': return draft.pin ? ['Neue PIN'] : [];
      case 'unpin': return ['PIN entfernen'];
      case 'remove': return ['Person entfernen'];
      case 'password': return draft.password ? ['Neues Passwort'] : [];
    }
  },
  problem: (state, draft) => mistake(state, draft) ?? (needsConfirm(state, draft) && !isPin(draft.confirm) ? 'Mit deiner PIN bestätigen' : undefined),
  command(key, state, draft): StaffCommand {
    const action = ((): StaffAction => {
      switch (draft.kind) {
        case 'create': return { kind: 'create', name: personName(draft.name), role: draft.role, pin: draft.pin || null };
        case 'edit': return { kind: 'edit', id: draft.id, name: personName(draft.name), role: draft.role };
        case 'pin': return { kind: 'pin', id: draft.id, pin: draft.pin };
        case 'unpin': return { kind: 'pin', id: draft.id, pin: null };
        case 'remove': return { kind: 'remove', id: draft.id };
        case 'password': return { kind: 'password', password: draft.password };
      }
    })();
    return { key, version: state.version, ...(needsConfirm(state, draft) ? { confirm: draft.confirm } : null), action };
  },
  // Befehle mit PIN oder Passwort bleiben nie liegen. Was hier ankommt, enthält keine.
  resume({ action }) {
    const confirm = '';
    switch (action.kind) {
      case 'create': return { ...action, pin: '', confirm };
      case 'edit': case 'remove': return { ...action, confirm };
      case 'pin': return action.pin === null ? { kind: 'unpin', id: action.id, confirm } : null;
      case 'password': return null;
    }
  },
  rebase(before, after, draft) {
    if (!('id' in draft)) return { draft, notes: [] };
    const [old, now] = [findPerson(before, draft), findPerson(after, draft)];
    if (!old || !now) return { draft, notes: old ? [`${old.name} ist inzwischen entfernt`] : [] };
    const notes = [old.name !== now.name && `Name jetzt „${now.name}“`, old.role !== now.role && `Rolle jetzt ${roles[now.role]}`, old.pin !== now.pin && `Jetzt: ${pinName[now.pin]}`]
      .filter(text => typeof text === 'string');
    return { draft: draft.kind === 'edit' ? { ...draft, name: follow(draft.name, old.name, now.name), role: follow(draft.role, old.role, now.role) } : draft, notes };
  },
  forget(draft) {
    const confirm = '';
    return draft.kind === 'password' ? { ...draft, password: '', again: '', confirm } : 'pin' in draft ? { ...draft, pin: '', confirm } : { ...draft, confirm };
  },
  evidence({ people, login }, { action }) {
    if (action.kind === 'password') return login.passwordChangedAt ? `Zuletzt geändert am ${berlinMoment(login.passwordChangedAt)}.` : 'Das Passwort ist seit der Einrichtung unverändert.';
    if (action.kind === 'create') return `„${action.name}“ ${people.some(({ name }) => nameKey(name) === nameKey(action.name)) ? 'steht jetzt' : 'steht nicht'} in der Liste.`;
    const person = people.find(({ id }) => id === action.id);
    return person ? `${person.name}: ${roles[person.role]}, ${pinName[person.pin]}.` : 'Die Person ist entfernt.';
  },
};
