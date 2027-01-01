import type { CardPayment, CardState, CheckoutCardPayment, Reply, SaleCommand, SaleReceipts, SaleResult, TestCheckout, TestCheckoutResult } from '../../../../packages/shift/live';
import type { CashResult, ClosingCheckResult, ClosingResult, ClosingState, PhoneLink } from '../../../../packages/shift/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomValues } from 'expo-crypto';
import { Platform } from 'react-native';
import {
  configures, Declined, deviceCopy, Missing, NotNow, secret, selectable, workingCopy, workstation, type CafeConnection, type CafeRole, type Credentials,
  type Login, type ManageResult, type MenuCommand, type MenuState, type Settings, type SettingsLink, type StorageIO, type Way,
} from './cafe-protocol';
import { rememberBrand } from './cafe-brand';
import type { AnyPayment, CardLink } from './cafe-card';
import { phone } from './cafe-phone-host';
import { TableCards, type TableCardLink } from './cafe-table-card';
import { SaleClient, type SaleLink } from './cafe-sale';
import { completeClosing, completeEntry, completeFigures, completeState } from './cafe-closing-replies';
import type { TillLink, TillPending } from './cafe-till';

const browser = Platform.OS === 'web';
export const cafeMode = !browser || (typeof document !== 'undefined' && document.documentElement.dataset.gastrone === 'cafe');

/** Adresse des Kassendienstes. Im Browser liegt er neben der Seite. */
const origin = browser ? '' : 'https://kasse.invalid';
/** Foto eines Artikels. Die Kennung gehört zum Inhalt, deshalb braucht der Weg keine Anmeldung und das Gerät darf die Datei behalten. */
export const photoUrl = (photo: string) => origin + '/v1/bild/' + photo;

/** Speicher dieses Geräts, im Browser der des Reiters. */
export const storage: StorageIO = {
  async get(key) {
    return browser ? window.sessionStorage.getItem(key) : AsyncStorage.getItem(key);
  },
  async put(key, value) {
    if (browser) window.sessionStorage.setItem(key, value);
    else await AsyncStorage.setItem(key, value);
  },
};

function id() {
  return Array.from(getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export class AccessError extends Error {}

const ways: Way[] = ['betrieb', 'angaben', 'tische', 'mitarbeiter', 'kategorien', 'lager'];
/** So lange gilt eine Anmeldung bis zur Personenwahl, wie am Kassendienst. */
const loginLife = 300000;
const tooManyPins = 'Zu viele falsche PINs. Nach fünf Minuten geht es wieder.';

/** Begründung des Kassendienstes. Eine Fehlerseite von woanders hat keine. */
async function explanation(response: Response) {
  const reply: unknown = await response.json().catch(() => null);
  const text = reply && typeof reply === 'object' && 'error' in reply ? reply.error : undefined;
  return typeof text === 'string' && text ? text : undefined;
}
const completeMenu = (state: MenuState | undefined) =>
  Array.isArray(state?.profile?.items) && Array.isArray(state.profile.groups) && Array.isArray(state.paused) && Array.isArray(state.withPhoto)
  && (state.photoIds === undefined || (!!state.photoIds && Object.values(state.photoIds).every(id => typeof id === 'string' && id)));
/** Ein Stand mit Lücken gilt als nicht angekommen. */
const completeWay: { [W in Way]: (state: Settings[W]['state'] | undefined) => boolean } = {
  betrieb: state => Number.isSafeInteger(state?.version) && typeof state?.name === 'string' && Array.isArray(state.shifts) && !!state.receipt,
  angaben: state => Array.isArray(state?.versions) && state.versions.every(({ version, name }) => Number.isSafeInteger(version) && typeof name === 'string'),
  tische: state => Number.isSafeInteger(state?.revision) && Array.isArray(state?.tables) && Array.isArray(state.leaving),
  mitarbeiter: state => Number.isSafeInteger(state?.version) && Array.isArray(state?.people) && typeof state.login?.username === 'string',
  kategorien: completeMenu,
  lager: state => Number.isSafeInteger(state?.version) && !!state?.supplies && typeof state.supplies === 'object' && !!state.recipes && typeof state.recipes === 'object'
    && (state.folders === undefined || Array.isArray(state.folders)),
};
const completeReceipt = (receipt: SaleReceipts['receipts'][number] | undefined) =>
  !!receipt?.id && Number.isSafeInteger(receipt.number) && Number.isSafeInteger(receipt.totalCents) && Number.isSafeInteger(receipt.tipCents)
  && Array.isArray(receipt.lines) && Array.isArray(receipt.payments);
const cardStates: Record<CardState, true> = { angefordert: true, 'am-geraet': true, genehmigt: true, abgelehnt: true, unklar: true };
const completeCheckout = (result: TestCheckoutResult | undefined, key: string) => result?.key === key && typeof result.ok === 'boolean' && (result.ok
  ? !!result.receipt?.number && Number.isSafeInteger(result.receipt.totalCents) && Number.isSafeInteger(result.receipt.tipCents)
  : typeof result.message === 'string');
/** Ein Stand ohne Beleg ist vollständig, ein Beleg mit Lücken nicht. „Abgelehnt“ gilt nur ohne Beleg. */
function completeCard<P extends AnyPayment>(payment: P | undefined, key: string, complete: (result: NonNullable<P['result']>) => boolean) {
  const { result } = payment ?? {};
  return payment?.key === key && Object.hasOwn(cardStates, payment.state) && Number.isSafeInteger(payment.amountCents)
    && (!result || (result.key === key && (!result.ok || payment.state === 'genehmigt') && complete(result)));
}
const completeSale = (result: SaleResult) => result.ok === true ? completeReceipt(result.receipt) : result.ok === false && typeof result.message === 'string';
/**
 * Direktverkauf je Standort, solange die App läuft. Auch die späte Antwort einer früheren Anmeldung trifft so den aktuellen
 * Stand und überschreibt ihn nie. Ein anderer Standort am selben Gerät hat seinen eigenen und sendet diesen nicht.
 */
const counters = new Map<string, SaleClient>();
/** Ebenso die Kartenzahlung an Tisch und Mitnahme. */
const tills = new Map<string, TableCards>();

export function cafeApi() {
  if (!cafeMode) throw new AccessError('Standortzugang nicht verfügbar.');
  type Session = { token: string; expired: boolean };
  type CardStart = 'verkauf/karte' | 'checkout/karte';
  type CardPath = CardStart | `${CardStart}/${'stand' | 'abbruch' | 'simulation'}`;
  type TillPath = 'abschluss/stand' | 'abschluss/pruefen' | 'abschluss' | 'kassenbuch';
  type Path = 'login' | 'join' | 'shift' | 'manage' | 'leave' | 'logout' | 'checkout' | 'sortiment' | 'sortiment/bild' | 'sortiment/artikel'
    | 'verkauf' | 'verkauf/storno' | 'verkauf/belege' | CardPath | 'karte/verbindung' | TillPath | `verwaltung/${Way}`;
  const isCard = (path: Path) => path.startsWith('verkauf/karte') || path.startsWith('checkout/karte');
  /** Wann der Kassendienst eine Anmeldung ausgestellt hat. Er vergisst sie nach fünf Minuten und antwortet dann wie bei einer falschen PIN. */
  const issued = new Map<string, number>();
  const outdatedLogin = (login: string) => Date.now() - (issued.get(login) ?? Date.now()) >= loginLife;
  async function post<T>(path: Path, body: unknown, session?: Session, patience = 10000): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session) headers.Authorization = 'Bearer ' + session.token;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), patience);
    try {
      const response = await fetch(origin + '/v1/' + path, {
        method: 'POST', credentials: browser ? 'same-origin' : 'omit', cache: 'no-store', redirect: 'error',
        signal: abort.signal, headers, body: JSON.stringify(body),
      });
      const settings = path.startsWith('verwaltung/'), till = path.startsWith('abschluss') || path === 'kassenbuch';
      if (path === 'karte/verbindung' && (response.status === 429 || response.status === 503)) throw new NotNow('Der Zahlungsdienst antwortet gerade nicht.');
      if (response.status === 429) {
        // Gezählt werden falsche PINs. Bis zur Sperre und danach ist nichts geändert.
        if (settings) throw new Declined(tooManyPins);
        throw new AccessError(path === 'join' && 'pin' in (body as object) && (body as { pin: string }).pin ? tooManyPins : 'Zu viele Versuche. Bitte später erneut versuchen.');
      }
      // Ältere Kassendienste kennen den Weg nicht. Ist beim Lesen in Wahrheit die Sitzung vorbei, meldet das gleich der nächste Schichtstand.
      if (settings && (response.status === 404 || (response.status === 403 && !Object.keys(body as object).length))) throw new Missing('Der Kassendienst kennt diesen Bereich noch nicht.');
      if (session && (response.status === 401 || response.status === 403)) {
        session.expired = true;
        throw new AccessError('Zugang abgelaufen. Bitte erneut anmelden.');
      }
      if ((settings || till || path.startsWith('sortiment') || path === 'manage') && (response.status === 400 || response.status === 409)) {
        throw new Declined(await explanation(response) ?? 'Bitte prüfe die Eingaben.', response.status === 409);
      }
      // Kartenzahlung: Nur 404 mit Begründung heißt, dass der Auftrag nie ankam, und nur 400 auf den Auftrag selbst, dass er nicht
      // angenommen ist. Jeder andere Fehler sagt nichts über die Zahlung, auch 404 von einem Dienst, der diese Wege nicht kennt.
      const card = isCard(path);
      if (card && !response.ok) {
        const asked = !path.endsWith('/karte');
        if (asked && response.status === 404 && await explanation(response)) return null as T;
        if (response.status === 409) throw new AccessError('Der Kassendienst kann diesen Vorgang gerade nicht zuordnen.');
        if (asked || response.status !== 400) throw new AccessError('Der Kassendienst antwortet gerade nicht.');
      }
      if ((card || path.startsWith('verkauf')) && response.status === 400) {
        throw new Declined(path === 'verkauf/belege' ? 'Die Belege lassen sich gerade nicht laden.'
          : 'Der Kassendienst hat die Angaben nicht angenommen.');
      }
      // Dieser Standort liest keine Karten am iPhone, oder der Kassendienst kennt den Weg noch nicht.
      if (path === 'karte/verbindung' && (response.status === 400 || response.status === 404 || response.status === 409)) throw new Declined('Kein Zugang zum Zahlungsdienst.');
      if (response.status === 403 || response.status === 400) {
        if (path === 'join') {
          const { login, pin } = body as { login: string; pin: string };
          throw new AccessError(outdatedLogin(login) ? 'Die Anmeldung ist abgelaufen. Bitte ausloggen und neu anmelden.'
            : pin ? 'Die PIN stimmt nicht. Versuch es noch einmal.' : 'Dieses Profil lässt sich nicht öffnen. Bitte ausloggen und neu anmelden.');
        }
        throw new AccessError('Bitte Benutzername und Passwort prüfen.');
      }
      if (!response.ok) throw new AccessError('Kassendienst vorübergehend nicht verfügbar. Bitte versuche es später erneut.');
      return await response.json();
    } catch (error) {
      if (error instanceof AccessError || error instanceof Declined || error instanceof Missing) throw error;
      if (isCard(path)) throw new AccessError('Die Kasse ist gerade nicht erreichbar und fragt gleich noch einmal nach.');
      throw new AccessError('Kasse nicht erreichbar. Prüfe deine Internetverbindung und versuche es erneut. Vielleicht ist die Kasse auch gerade aus.');
    } finally { clearTimeout(timeout); }
  }
  async function connect(account: Login, role: CafeRole, pin: string, profileId?: string): Promise<CafeConnection> {
    const { login, profile, scope, profiles, stations = [] } = account;
    if (!scope || !profile?.id || !login) throw new AccessError('Standortprofil fehlt.');
    const person = profiles && [...profiles, ...stations].find(p => p.id === profileId && p.role === role);
    const shared = !!person && stations.includes(person);
    if (profiles !== undefined && (!person?.id || !person.name || !selectable(person))) throw new AccessError('Profil nicht verfügbar.');
    const prefix = person ? 'gastrone.cafe.profile.' + JSON.stringify([scope, role, person.id])
      : 'gastrone.cafe.' + scope + '.' + role;
    const deviceKey = prefix + '.device';
    const device = await storage.get(deviceKey) ?? id();
    await storage.put(deviceKey, device);
    const transport = await workingCopy(storage, prefix, workstation(role));
    const desk = await deviceCopy(storage, prefix + '.tische');
    const manageKey = prefix + '.manage';
    const pending = JSON.parse(await storage.get(manageKey) ?? 'null');
    const checkoutKey = prefix + '.checkout';
    let checkoutPending: TestCheckout | null = JSON.parse(await storage.get(checkoutKey) ?? 'null');
    const menuKey = prefix + '.menu';
    let menuPending: MenuCommand | null = JSON.parse(await storage.get(menuKey) ?? 'null');
    async function answered() {
      await storage.put(menuKey, 'null');
      menuPending = null;
    }
    // Abschluss und Kassenbuchung gehören zum Gerät und Standort: Auch die nächste Person kann sie bestätigen lassen.
    const tillKey = (slot: keyof TillPending) => 'gastrone.cafe.kasse.' + scope + '.' + slot;
    const openTill: TillPending = {
      closing: JSON.parse(await storage.get(tillKey('closing')) ?? 'null'), cash: JSON.parse(await storage.get(tillKey('cash')) ?? 'null'),
    };
    const wayKey = (way: Way) => prefix + '.verwaltung.' + way;
    const openWays: { [W in Way]?: Settings[W]['command'] | null } = {};
    if (person && configures(role)) for (const way of ways) openWays[way] = JSON.parse(await storage.get(wayKey(way)) ?? 'null');
    let submitting = false;
    let teamOperations = false;
    const identity = { role, pin, device, profileId: person?.id };
    const credentials = await post<Credentials>('join', { login, ...identity });
    if (!credentials.session) throw new AccessError('Sitzung fehlt.');
    const session = { token: credentials.session, expired: false };
    /** Verkauf und Storno: Nur eine vollständige Antwort zu genau diesem Schlüssel gilt als Bestätigung. */
    async function book(path: 'verkauf' | 'verkauf/storno', command: { key: string }) {
      if (!person || shared || session.expired) throw new AccessError('Bitte zuerst persönlich anmelden.');
      const result = await post<SaleResult>(path, command, session);
      if (result?.key !== command.key || (result.ok === true ? !completeReceipt(result.receipt) : result.ok !== false || typeof result.message !== 'string')) {
        throw new AccessError('Die Antwort des Kassendienstes war unvollständig.');
      }
      return result;
    }
    /** Dieselben vier Wege unter `path`, im Direktverkauf und am Tisch. */
    function cardLink<C extends { key: string }, P extends AnyPayment>(path: CardStart, complete: (result: NonNullable<P['result']>) => boolean): CardLink<C, P> {
      async function ask(path: CardPath, body: { key: string }, patience = 5000) {
        if (!person || shared || session.expired) throw new AccessError('Bitte zuerst persönlich anmelden.');
        const payment = await post<P | null>(path, body, session, patience);
        if (payment !== null && !completeCard(payment, body.key, complete)) throw new AccessError('Die Antwort des Kassendienstes war unvollständig.');
        return payment;
      }
      return {
        async start(command) {
          const payment = await ask(path, command, 10000);
          if (!payment) throw new AccessError('Die Antwort des Kassendienstes war unvollständig.');
          return payment;
        },
        state: key => ask(`${path}/stand`, { key }), cancel: key => ask(`${path}/abbruch`, { key }),
        simulate: (key, outcome) => ask(`${path}/simulation`, { key, outcome } as { key: string }),
      };
    }
    const card: CardLink = cardLink<SaleCommand, CardPayment>('verkauf/karte', completeSale);
    const tableCard: TableCardLink = cardLink<TestCheckout, CheckoutCardPayment>('checkout/karte', result => completeCheckout(result, result.key));
    /** Zugang für den Zahlungsbaustein im iPhone. Er geht nur an ihn weiter und wird nirgends abgelegt. */
    async function phoneLink() {
      if (session.expired) throw new AccessError('Bitte zuerst persönlich anmelden.');
      const access = await post<PhoneLink>('karte/verbindung', {}, session);
      if (![access?.secret, access?.location].every(part => typeof part === 'string' && part)) throw new AccessError('Die Antwort des Kassendienstes war unvollständig.');
      return access;
    }
    if (person && !shared) phone?.serve({ place: scope, link: phoneLink });
    const link: SaleLink = {
      card,
      sell: command => book('verkauf', command), reverse: command => book('verkauf/storno', command),
      async receipts() {
        const day = await post<SaleReceipts>('verkauf/belege', {}, session);
        if (!Array.isArray(day?.receipts) || !day.receipts.every(completeReceipt)) throw new AccessError('Die Belege sind unvollständig angekommen. Bitte erneut laden.');
        return day;
      },
    };
    let known = account;
    /** Name und Logo gelten sofort überall, die Personen nach dem nächsten Abmelden. */
    function learn(name: string, logo: string | null | undefined, people = known.profiles) {
      known = { ...known, profile: { ...known.profile, name }, ...(logo === undefined ? null : { logo }), profiles: people };
      rememberBrand(name, logo);
    }
    /** Beim Abmelden nennt der Kassendienst alles wie bei der Anmeldung. Ein älterer nennt nur `login`, dann gilt weiter, was dieses Gerät schon weiß. */
    function renew({ profile, profiles, logo, stations, plan }: Partial<Login>) {
      if (!profile?.id || !profile.name || !Array.isArray(profiles)) return;
      // Ein Paket steht nur da, wenn der Standort eines hat.
      known = { ...known, profile, profiles, plan, ...(Array.isArray(stations) ? { stations } : null), ...(logo === undefined ? null : { logo }) };
      rememberBrand(profile.name, logo);
    }
    function learnFrom<W extends Way>(way: W, state: Settings[W]['state']) {
      if (way === 'betrieb') {
        const { name, logo } = state as Settings['betrieb']['state'];
        learn(name, logo);
      }
      if (way === 'mitarbeiter') learn(known.profile.name, known.logo, (state as Settings['mitarbeiter']['state']).people
        .map(({ id, name, role, pin }) => ({ id, name, role, pinRequired: pin !== 'keine' })));
      return state;
    }
    const settings: SettingsLink = {
      async read(way) {
        const state = way === 'kategorien' ? await post<MenuState>('sortiment', {}, session) : await post<Settings[typeof way]['state']>(`verwaltung/${way}`, {}, session);
        if (!completeWay[way](state as never)) throw new AccessError('Die Einstellungen sind unvollständig angekommen. Bitte erneut laden.');
        return learnFrom(way, state as Settings[typeof way]['state']);
      },
      pending: way => (openWays[way] ?? null) as never,
      async write(way, command) {
        const open = openWays[way];
        if (session.expired || (open && JSON.stringify(open) !== JSON.stringify(command))) throw new AccessError('Bitte zuerst die offene Änderung bestätigen.');
        const kept = !secret(command);
        async function answered() {
          if (!kept) return;
          await storage.put(wayKey(way), 'null');
          openWays[way] = null;
        }
        if (kept) {
          try {
            await storage.put(wayKey(way), JSON.stringify(command));
          } catch {
            throw new Declined('Dieses Gerät konnte die Änderung nicht sichern. Es wurde nichts gesendet.');
          }
          openWays[way] = command as never;
        }
        try {
          const large = 'change' in command && command.change.kind === 'logo' && !!command.change.image;
          const state = await post<Settings[typeof way]['state']>(`verwaltung/${way}`, command, session, large ? 30000 : 10000);
          if (!completeWay[way](state as never)) throw new AccessError('Bestätigung fehlt.');
          await answered();
          return learnFrom(way, state);
        } catch (error) {
          if (error instanceof Declined || error instanceof Missing) await answered();
          throw error;
        }
      },
    };
    /** Eine Ablehnung kommt mit Status 200 und steht fest. Eine Antwort mit Lücken gilt als nicht angekommen. */
    async function decide<R extends { ok: true } | { ok: false; message: string }>(path: TillPath, body: object, complete: (reply: Extract<R, { ok: true }>) => boolean) {
      const reply = await post<R>(path, body, session);
      const key = 'key' in body ? body.key : undefined;
      if (key === undefined || (reply as { key?: unknown } | null)?.key === key) {
        if (reply?.ok === false && typeof reply.message === 'string') throw new Declined(reply.message);
        if (reply?.ok === true && complete(reply as Extract<R, { ok: true }>)) return reply as Extract<R, { ok: true }>;
      }
      throw new AccessError('Die Antwort des Kassendienstes war unvollständig.');
    }
    /** Erst sichern, dann senden. Die Ablage leert nur, was sicher beantwortet ist, und nie den Vorgang einer späteren Anmeldung. */
    async function settle<S extends keyof TillPending, T>(slot: S, command: NonNullable<TillPending[S]>, send: () => Promise<T>): Promise<T> {
      const open = openTill[slot], text = JSON.stringify(command);
      if (session.expired || (open && JSON.stringify(open) !== text)) throw new AccessError('Bitte zuerst den offenen Vorgang bestätigen.');
      if (!open) {
        try {
          await storage.put(tillKey(slot), text);
        } catch {
          throw new AccessError('Dieses Gerät konnte den Vorgang nicht sichern. Es wurde nichts gesendet.');
        }
        openTill[slot] = command;
      }
      async function answered() {
        if (await storage.get(tillKey(slot)) === text) await storage.put(tillKey(slot), 'null');
        openTill[slot] = null as TillPending[S];
      }
      try {
        const result = await send();
        await answered();
        return result;
      } catch (error) {
        if (error instanceof Declined) await answered();
        throw error;
      }
    }
    const till: TillLink = {
      pending: openTill,
      async read(month) {
        const state = await post<ClosingState>('abschluss/stand', month ? { month } : {}, session);
        if (!completeState(state, month)) throw new AccessError('Der Stand der Kasse ist unvollständig angekommen. Bitte erneut laden.');
        return state;
      },
      async check(count) {
        const { check, figures } = await decide<ClosingCheckResult>('abschluss/pruefen', count,
          reply => typeof reply.check === 'string' && completeFigures(reply.figures) && reply.figures.countedCents === count.countedCents);
        return { check, figures };
      },
      close: command => settle('closing', command, async () => (await decide<ClosingResult>('abschluss', command, reply => completeClosing(reply.closing))).closing),
      book: command => settle('cash', command, async () => (await decide<CashResult>('kassenbuch', command, reply => completeEntry(reply.entry))).entry),
    };
    const sales = counters.get(scope) ?? new SaleClient({ store: await deviceCopy(storage, 'gastrone.cafe.verkauf.' + scope), id, phone, ...link });
    counters.set(scope, sales);
    sales.link(link);
    const cards = tills.get(scope) ?? new TableCards({ store: await deviceCopy(storage, 'gastrone.cafe.karte.' + scope), id, phone });
    tills.set(scope, cards);
    cards.link(tableCard);
    /** Wer an Tisch und Mitnahme kassiert. Nur dort gibt es etwas zu klären, bevor jemand geht. */
    const cashier = () => !!person && !shared && (teamOperations || role === 'service' || role === 'inhaber');
    return {
      get account() { return known; },
      ...(person && !shared && configures(role) ? { settings } : null),
      ...(person && !shared ? { till } : null),
      plan: account.plan, sales, cards, desk, role, profile, name: person?.name, profileId: person?.id, shared, pending, expired: () => session.expired,
      get checkoutPending() { return checkoutPending; },
      async checkout(command) {
        if (!cashier() || submitting || session.expired ||
          (checkoutPending && JSON.stringify(checkoutPending) !== JSON.stringify(command))) {
          throw new AccessError('Bitte zuerst die offene Testzahlung prüfen.');
        }
        submitting = true;
        try {
          await transport.flush();
          await storage.put(checkoutKey, JSON.stringify(command));
          checkoutPending = command;
          const result = await post<TestCheckoutResult>('checkout', command, session);
          if (!completeCheckout(result, command.key)) throw new AccessError('Bestätigung fehlt.');
          await storage.put(checkoutKey, 'null');
          checkoutPending = null;
          return result;
        } finally { submitting = false; }
      },
      async leave() {
        await transport.flush();
        await desk.flush();
        await sales.flush();
        await cards.flush();
        // Nach abgelaufener Anmeldung bleibt ein offener Vorgang auf dem Gerät und geht nach der nächsten Anmeldung hinaus.
        if (session.expired || !person) return;
        if (checkoutPending || submitting) throw new AccessError('Bitte zuerst die offene Testzahlung prüfen.');
        if (sales.getSnapshot().pending || (cashier() && cards.getSnapshot().pending)) throw new AccessError('Bitte zuerst den offenen Vorgang bestätigen lassen.');
        // Wer sich danach anmeldet, beginnt mit dem Verkauf und nicht mit dem Rückgeld der vorigen Person.
        sales.next();
        await sales.flush();
        const result = await post<Partial<Login>>('leave', {}, session);
        if (!result?.login) throw new AccessError('Abmeldung nicht bestätigt. Bitte erneut versuchen.');
        issued.set(result.login, Date.now());
        session.expired = true;
        renew(result);
        return result.login;
      },
      transport: {
        ...transport, id,
        async sync(role, _, request) {
          const reply = await post<Reply>('shift', { role, request }, session);
          teamOperations = reply.board?.teamOperations === true;
          if (reply.board) learn(reply.board.venue || known.profile.name, reply.board.logo);
          return reply;
        },
      },
      async manage(command) {
        await storage.put(manageKey, JSON.stringify(command));
        const result = await post<ManageResult>('manage', command, session).catch(error => {
          // Mit Begründung abgelehnt: Es ist nichts geändert, und der Vorgang ist erledigt.
          if (error instanceof Declined) return { ok: false, message: error.message };
          throw error;
        });
        if (typeof result?.ok !== 'boolean') throw new Error('Bestätigung fehlt.');
        await storage.put(manageKey, 'null');
        return result;
      },
      get menuPending() { return menuPending; },
      async menu() {
        const state = await post<MenuState>('sortiment', {}, session);
        if (!completeMenu(state)) throw new AccessError('Das Sortiment ist unvollständig angekommen. Bitte erneut laden.');
        return state;
      },
      async photo(id) {
        const reply = await post<{ photo: string | null }>('sortiment/bild', { id }, session);
        return typeof reply?.photo === 'string' ? reply.photo : null;
      },
      async saveArticle(command) {
        if (!configures(role) || session.expired || (menuPending && JSON.stringify(menuPending) !== JSON.stringify(command))) {
          throw new AccessError('Bitte zuerst die offene Änderung bestätigen.');
        }
        try {
          await storage.put(menuKey, JSON.stringify(command));
        } catch {
          throw new AccessError('Dieses Gerät konnte die Änderung nicht sichern. Es wurde nichts gesendet.');
        }
        menuPending = command;
        try {
          // Ein Bild braucht im schwachen WLAN länger als eine Bestellung.
          const state = await post<MenuState>('sortiment/artikel', command, session, command.article.photo ? 30000 : 10000);
          if (!completeMenu(state)) throw new AccessError('Bestätigung fehlt.');
          await answered();
          return state;
        } catch (error) {
          if (error instanceof Declined) await answered();
          throw error;
        }
      },
    };
  }
  return {
    async login(username: string, password: string) {
      const account = await post<Login>('login', { email: username.trim(), password });
      if (account?.login) issued.set(account.login, Date.now());
      if (account?.profile?.name) rememberBrand(account.profile.name, account.logo);
      return account;
    },
    async logout(login: string) {
      const result = await post<{ ok: boolean }>('logout', { login });
      if (!result?.ok) throw new AccessError('Ausloggen nicht bestätigt. Bitte erneut versuchen.');
    },
    join: (account: Login, role: CafeRole, pin: string, profileId?: string) => connect(account, role, pin, profileId),
  };
}
