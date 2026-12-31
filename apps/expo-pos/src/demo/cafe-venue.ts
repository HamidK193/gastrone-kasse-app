// Betrieb in den Einstellungen: Auftritt, Kontakt, Zeiten, feste Schichten, Belegvorlage und Firmenangaben. Ohne React und ohne Netz.
// Maßgeblich prüft der Server (scripts/pilot/venue-settings.ts, backend/shift/closing.ts). Hier steht, was die Maske vorher sagen kann.
import type { OpeningDay, ReceiptLook, ShiftTemplate, VenueChange, VenueSettings, WeekDay } from '../../../../packages/owner/settings';
import type { VenueDetailsCommand, VenueDetailsState } from '../../../../packages/shift/types';
import { clean, follow, nameKey, type Area } from './cafe-way';

export const weekDays: { day: WeekDay; name: string; short: string }[] = [
  { day: 1, name: 'Montag', short: 'Mo' }, { day: 2, name: 'Dienstag', short: 'Di' }, { day: 3, name: 'Mittwoch', short: 'Mi' },
  { day: 4, name: 'Donnerstag', short: 'Do' }, { day: 5, name: 'Freitag', short: 'Fr' }, { day: 6, name: 'Samstag', short: 'Sa' }, { day: 7, name: 'Sonntag', short: 'So' },
];
/** Wochentage kurz, ab drei aufeinanderfolgenden mit Strich: „Mo–Fr, So“. */
export function daysLabel(days: WeekDay[]) {
  if (days.length === 7) return 'Täglich';
  const runs: WeekDay[][] = [];
  for (const day of [...days].sort()) {
    const last = runs.at(-1);
    if (last && last.at(-1) === day - 1) last.push(day);
    else runs.push([day]);
  }
  const short = (day: WeekDay) => weekDays[day - 1].short;
  return runs.flatMap(run => run.length > 2 ? [`${short(run[0])}–${short(run.at(-1)!)}`] : run.map(short)).join(', ');
}
/** Öffnungszeiten in einer Zeile, Tage mit gleichen Zeiten zusammen. */
export function hoursLabel(hours: OpeningDay[] | null) {
  if (!hours) return 'Noch nichts eingetragen';
  if (!hours.length) return 'Geschlossen';
  const times = new Map<string, WeekDay[]>();
  for (const { day, open, close } of hours) times.set(`${open}–${close}`, [...times.get(`${open}–${close}`) ?? [], day]);
  return [...times].map(([time, days]) => `${daysLabel(days)} ${time}`).join(' · ');
}

const time = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Beim Tippen: Der Ziffernblock hat keinen Doppelpunkt, er kommt von selbst. */
export function typedTime(text: string) {
  if (/^\d{1,2}:\d{0,2}$/.test(text)) return text;
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}
/** Nach dem Tippen: „8“ wird 08:00, „830“ 08:30. Was keine Uhrzeit ergibt, bleibt stehen. */
export function fullTime(text: string) {
  if (time.test(text)) return text;
  const digits = text.replace(/\D/g, '');
  const [hour, minute] = digits.length < 3 ? [digits, '00'] : [digits.slice(0, -2), digits.slice(-2)];
  const guess = `${hour.padStart(2, '0')}:${minute}`;
  return digits && time.test(guess) ? guess : text;
}

export type HoursDraft = Record<WeekDay, { open: boolean; from: string; to: string }>;
export type VenueDraft =
  | { kind: 'name'; name: string }
  /** `null` entfernt das Logo, ohne Angabe ist noch keins gewählt. */
  | { kind: 'logo'; image?: string | null }
  | { kind: 'contact'; phone: string; email: string; website: string }
  | { kind: 'hours'; days: HoursDraft; kitchen: string }
  /** Eine feste Schicht. Ohne `id` ist sie neu. */
  | { kind: 'shift'; id?: string; name: string; start: string; end: string; days: WeekDay[]; remove?: true }
  | { kind: 'receipt'; receipt: ReceiptLook };

const usual = { from: '08:00', to: '18:00' };
const hoursOf = (state: Pick<VenueSettings, 'hours'>) => Object.fromEntries(weekDays.map(({ day }) => {
  const known = state.hours?.find(row => row.day === day);
  return [day, known ? { open: true, from: known.open, to: known.close } : { open: false, ...usual }];
})) as HoursDraft;
const openDays = (days: HoursDraft): OpeningDay[] => weekDays.filter(({ day }) => days[day].open).map(({ day }) => ({ day, open: fullTime(days[day].from), close: fullTime(days[day].to) }));
export function draftOf<K extends 'name' | 'logo' | 'contact' | 'hours' | 'receipt'>(state: VenueSettings, kind: K) {
  const { name, phone, email, website, kitchenUntil, receipt } = state;
  const drafts = { name: { kind: 'name', name }, logo: { kind: 'logo' }, contact: { kind: 'contact', phone, email, website },
    hours: { kind: 'hours', days: hoursOf(state), kitchen: kitchenUntil ?? '' }, receipt: { kind: 'receipt', receipt } } as const satisfies Record<string, VenueDraft>;
  return drafts[kind] as VenueDraft;
}
export const shiftDraft = (shift?: ShiftTemplate): VenueDraft =>
  shift ? { kind: 'shift', ...shift } : { kind: 'shift', name: '', start: '08:00', end: '14:00', days: [1, 2, 3, 4, 5] };
/** Die Zeiten des ersten geöffneten Tages für alle geöffneten. */
export function sameHours(days: HoursDraft): HoursDraft | undefined {
  const [first, ...rest] = weekDays.filter(({ day }) => days[day].open);
  if (!first || rest.every(({ day }) => days[day].from === days[first.day].from && days[day].to === days[first.day].to)) return undefined;
  return Object.fromEntries(weekDays.map(({ day }) => [day, days[day].open ? { ...days[first.day] } : days[day]])) as HoursDraft;
}

const receiptNames: Record<keyof ReceiptLook, string> = {
  width: 'Breite', showLogo: 'Logo', showName: 'Name', header: 'Kopftext', footer: 'Fußtext', showTable: 'Tisch', showStaff: 'Bedienung', hospitality: 'Bewirtungsangaben',
};
const receiptKeys = Object.keys(receiptNames) as (keyof ReceiptLook)[];
const contactNames = { phone: 'Telefon', email: 'E-Mail', website: 'Webseite' } as const;
const contactKeys = Object.keys(contactNames) as (keyof typeof contactNames)[];
const isNow = (label: string, value: string) => value ? `${label} jetzt „${value}“` : `${label} jetzt leer`;
/** Wie der Server Kopf- und Fußtext speichert. */
const block = (value: string) => value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
const cleanReceipt = (receipt: ReceiptLook): ReceiptLook => ({ ...receipt, header: block(receipt.header), footer: block(receipt.footer) });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const shiftLine = ({ start, end, days }: Omit<ShiftTemplate, 'id' | 'name'>) => `${start}–${end}, ${daysLabel(days)}`;

const subjects: Record<VenueChange['kind'], string> = {
  name: 'Name', logo: 'Logo', contact: 'Kontakt', hours: 'Öffnungszeiten', shifts: 'Feste Schichten', receipt: 'Belegvorlage',
};
export const logoLimit = 450_000;

export const venueArea: Area<'betrieb', VenueDraft> = {
  way: 'betrieb',
  version: state => state.version,
  seen: command => command.version,
  subject: ({ change }) => subjects[change.kind],
  changes(state, draft) {
    switch (draft.kind) {
      case 'name': return clean(draft.name) !== state.name ? ['Name geändert'] : [];
      case 'logo': return draft.image ? [state.logo ? 'Logo geändert' : 'Logo gewählt'] : draft.image === null && state.logo ? ['Logo entfernt'] : [];
      case 'contact': return contactKeys.filter(key => clean(draft[key]) !== state[key]).map(key => `${contactNames[key]} geändert`);
      case 'hours': {
        const before = hoursOf(state);
        const changed = weekDays.filter(({ day }) => draft.days[day].open !== before[day].open || (draft.days[day].open && !same(draft.days[day], before[day])));
        return [
          ...(changed.length || (!state.hours && weekDays.every(({ day }) => !draft.days[day].open) && draft.kitchen) ? [changed.length ? `${daysLabel(changed.map(({ day }) => day))} geändert` : 'Geschlossen'] : []),
          ...(fullTime(draft.kitchen) !== (state.kitchenUntil ?? '') ? ['Warme Küche geändert'] : []),
        ];
      }
      case 'shift': {
        const before = state.shifts.find(({ id }) => id === draft.id);
        if (draft.remove) return before ? ['Schicht gelöscht'] : [];
        if (!before) return ['Neue Schicht'];
        return clean(draft.name) !== before.name || shiftLine({ ...draft, start: fullTime(draft.start), end: fullTime(draft.end) }) !== shiftLine(before) ? ['Schicht geändert'] : [];
      }
      case 'receipt': {
        const mine = cleanReceipt(draft.receipt);
        return receiptKeys.filter(key => mine[key] !== state.receipt[key]).map(key => `${receiptNames[key]} geändert`);
      }
    }
  },
  problem(state, draft) {
    switch (draft.kind) {
      case 'name': return clean(draft.name) ? undefined : 'Name fehlt';
      case 'logo': return undefined;
      case 'contact': {
        const [phone, email, website] = [clean(draft.phone), clean(draft.email), clean(draft.website)];
        if (phone && (!/^\+?[\d\s()/.-]+$/.test(phone) || phone.replace(/\D/g, '').length < 3)) return 'Telefonnummer prüfen';
        if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(email)) return 'E-Mail-Adresse prüfen';
        return website && !/^(https?:\/\/)?[^\s<>"\\@./]+(\.[^\s<>"\\@./]+)+([/?#][^\s<>"\\@]*)?$/i.test(website) ? 'Webadresse prüfen' : undefined;
      }
      case 'hours': {
        for (const { open, close, day } of openDays(draft.days)) {
          const { name } = weekDays[day - 1];
          if (!time.test(open) || !time.test(close)) return `${name}: Uhrzeit wie 08:30 eingeben`;
          if (open >= close) return `${name}: Ende liegt vor dem Beginn`;
        }
        return draft.kitchen && !time.test(fullTime(draft.kitchen)) ? 'Warme Küche: Uhrzeit wie 21:30 eingeben' : undefined;
      }
      case 'shift': {
        if (draft.remove) return undefined;
        const key = nameKey(draft.name), [start, end] = [fullTime(draft.start), fullTime(draft.end)];
        if (!key) return 'Name fehlt';
        if (state.shifts.some(shift => shift.id !== draft.id && nameKey(shift.name) === key)) return 'Diese Schicht gibt es schon';
        if (!time.test(start) || !time.test(end)) return 'Uhrzeit wie 08:30 eingeben';
        return start >= end ? 'Ende liegt vor dem Beginn' : draft.days.length ? undefined : 'Wochentag fehlt';
      }
      case 'receipt': return (['header', 'footer'] as const).filter(key => block(draft.receipt[key]).split('\n').length > 6)
        .map(key => `${receiptNames[key]}: höchstens 6 Zeilen`)[0];
    }
  },
  command(key, state, draft) {
    const change = ((): VenueChange => {
      switch (draft.kind) {
        case 'name': return { kind: 'name', name: clean(draft.name) };
        case 'logo': return { kind: 'logo', image: draft.image ?? null };
        case 'contact': return { kind: 'contact', phone: clean(draft.phone), email: clean(draft.email), website: clean(draft.website) };
        case 'hours': return { kind: 'hours', hours: openDays(draft.days), kitchenUntil: fullTime(draft.kitchen) || null };
        case 'receipt': return { kind: 'receipt', receipt: cleanReceipt(draft.receipt) };
        case 'shift': {
          const { id, days } = draft;
          const mine = { ...(id ? { id } : null), name: clean(draft.name), start: fullTime(draft.start), end: fullTime(draft.end), days: [...days].sort() };
          const kept = state.shifts.map(shift => shift.id === id ? draft.remove ? undefined : mine : shift).filter(shift => !!shift);
          return { kind: 'shifts', shifts: id ? kept : [...kept, mine] };
        }
      }
    })();
    return { key, version: state.version, change };
  },
  resume({ change }) {
    switch (change.kind) {
      case 'hours': return { kind: 'hours', days: hoursOf(change), kitchen: change.kitchenUntil ?? '' };
      // Der Befehl nennt alle Schichten, nicht die eine, um die es ging.
      case 'shifts': return null;
      default: return change;
    }
  },
  rebase(before, after, draft) {
    switch (draft.kind) {
      case 'name': return { draft: { ...draft, name: follow(draft.name, before.name, after.name) }, notes: before.name === after.name ? [] : [isNow('Name', after.name)] };
      case 'logo': return { draft, notes: before.logo === after.logo ? [] : [after.logo ? 'Logo geändert' : 'Logo entfernt'] };
      case 'contact': return {
        draft: { ...draft, ...Object.fromEntries(contactKeys.map(key => [key, follow(draft[key], before[key], after[key])])) },
        notes: contactKeys.filter(key => before[key] !== after[key]).map(key => isNow(contactNames[key], after[key])),
      };
      case 'hours': {
        const [old, now] = [hoursOf(before), hoursOf(after)];
        const notes = weekDays.filter(({ day }) => !same(old[day], now[day]))
          .map(({ day, name }) => `${name} jetzt ${now[day].open ? `${now[day].from}–${now[day].to}` : 'geschlossen'}`);
        if (before.kitchenUntil !== after.kitchenUntil) notes.push(`Warme Küche jetzt ${after.kitchenUntil ? `bis ${after.kitchenUntil}` : 'leer'}`);
        return { draft: { ...draft, days: Object.fromEntries(weekDays.map(({ day }) => [day, follow(draft.days[day], old[day], now[day])])) as HoursDraft,
          kitchen: follow(draft.kitchen, before.kitchenUntil ?? '', after.kitchenUntil ?? '') }, notes };
      }
      case 'shift': {
        const [old, now] = [before, after].map(({ shifts }) => shifts.find(({ id }) => id === draft.id));
        if (!draft.id || !old || same(old, now)) return { draft, notes: [] };
        if (!now) return { draft: { ...draft, id: undefined }, notes: draft.remove ? [] : [`„${old.name}“ ist inzwischen gelöscht`] };
        return { draft: { ...draft, name: follow(draft.name, old.name, now.name), start: follow(draft.start, old.start, now.start),
          end: follow(draft.end, old.end, now.end), days: follow(draft.days, old.days, now.days) }, notes: [`Schicht jetzt „${now.name}“ ${shiftLine(now)}`] };
      }
      case 'receipt': return {
        draft: { ...draft, receipt: Object.fromEntries(receiptKeys.map(key => [key, follow(draft.receipt[key], before.receipt[key], after.receipt[key])])) as ReceiptLook },
        notes: receiptKeys.filter(key => before.receipt[key] !== after.receipt[key]).map(key => `${receiptNames[key]} geändert`),
      };
    }
  },
};

// Firma und Steuern. Sie gehören ins Belegbuch, jede Änderung ist dort eine neue Fassung.
type VenueDetails = VenueDetailsCommand['details'];
export type DetailKey = keyof VenueDetails;
type DetailTexts = Record<DetailKey, string>;
type Address = Pick<DetailTexts, 'street' | 'postalCode' | 'city'>;
/** `proposed`: Anschrift aus dem Standort, solange noch keine Angaben gespeichert sind. Sie allein ist keine eigene Eingabe. */
export type DetailsDraft = DetailTexts & { proposed?: Address };
export const detailNames: DetailTexts = {
  name: 'Firmenname', street: 'Straße und Hausnummer', postalCode: 'PLZ', city: 'Ort', country: 'Land', taxNumber: 'Steuernummer', vatId: 'USt-IdNr.',
};
export const detailLimits: Record<DetailKey, number> = { name: 60, street: 60, postalCode: 10, city: 62, country: 3, taxNumber: 20, vatId: 15 };
const detailKeys = Object.keys(detailNames) as DetailKey[];
export const countries: Record<string, string> = { DEU: 'Deutschland', AUT: 'Österreich', CHE: 'Schweiz' };
/** Die gültige Fassung, `undefined` ohne Angaben. */
export const currentDetails = ({ versions }: VenueDetailsState) => versions.reduce<VenueDetailsState['versions'][number] | undefined>((last, row) => last && last.version > row.version ? last : row, undefined);
/** „Musterweg 1, 12345 Musterstadt“ in Teile, wie im Web. Was sich nicht eindeutig lesen lässt, ergibt keinen Vorschlag. */
export function addressParts(address: string): Address | undefined {
  const match = /^([^,\n]*\p{L}[^,\n]*\s\d+\s?[a-z]?(?:\s?[-/]\s?\d+\s?[a-z]?)?)\s*[,\n]\s*(\d{5})\s+(\p{L}[^,\n\d]*)$/iu.exec(address.trim());
  if (!match) return undefined;
  const [street, postalCode, city] = match.slice(1).map(part => part.trim());
  return street.length > detailLimits.street || city.length > detailLimits.city ? undefined : { street, postalCode, city };
}
/** `address`: Anschrift des Standorts als Vorschlag, bis die ersten Angaben gespeichert sind. */
export function detailsDraft(state: VenueDetailsState, address = ''): DetailsDraft {
  const now = currentDetails(state);
  const proposed = now ? undefined : addressParts(address);
  return { ...Object.fromEntries(detailKeys.map(key => [key, now?.[key] ?? (key === 'country' ? 'DEU' : '')])) as DetailTexts, ...proposed, ...(proposed ? { proposed } : null) };
}
export const detailsArea: Area<'angaben', DetailsDraft> = {
  way: 'angaben',
  version: state => currentDetails(state)?.version ?? 0,
  seen: command => command.version,
  subject: () => 'Firma und Steuern',
  changes(state, draft) {
    const before = { ...detailsDraft(state), ...draft.proposed };
    return detailKeys.filter(key => clean(draft[key]) !== before[key]).map(key => `${detailNames[key]} geändert`);
  },
  problem: (_, draft) => (['name', 'street', 'postalCode', 'city'] as const).filter(key => !clean(draft[key])).map(key => `${detailNames[key]} fehlt`)[0],
  command(key, state, draft) {
    const text = Object.fromEntries(detailKeys.map(field => [field, clean(draft[field])])) as DetailTexts;
    return { key, version: detailsArea.version(state), details: { ...text, taxNumber: text.taxNumber || null, vatId: text.vatId || null } };
  },
  resume: ({ details }) => ({ ...details, taxNumber: details.taxNumber ?? '', vatId: details.vatId ?? '' }),
  rebase(before, after, draft) {
    const [old, now] = [detailsDraft(before), detailsDraft(after)];
    const { proposed } = draft;
    if (proposed && !currentDetails(after)) return { draft, notes: [] };
    // Ein unberührter Vorschlag weicht dem, was jemand anderes gespeichert hat.
    const start = { ...old, ...proposed };
    return { draft: Object.fromEntries(detailKeys.map(key => [key, follow(draft[key], start[key], now[key])])) as DetailTexts,
      notes: detailKeys.filter(key => old[key] !== now[key]).map(key => isNow(detailNames[key], key === 'country' ? countries[now[key]] ?? now[key] : now[key])) };
  },
};
