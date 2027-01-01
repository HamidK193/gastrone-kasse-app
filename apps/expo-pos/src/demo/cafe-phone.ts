// Das iPhone liest die Karte selbst (AUSBAU-22-12, Abschnitt 26): verbinden, Karte lesen, bezahlen, abbrechen. Ohne React und ohne das
// Paket, den Zugang dazu gibt cafe-phone-host.ios.tsx. Ob bezahlt ist, sagt hier niemand, das weiß nur der Kassendienst.
// Verbindungsschlüssel und Kennung des Auftrags bleiben im Speicher. Sie stehen in keiner Ablage und in keiner Meldung.
import type { Reader, useStripeTerminal } from '@stripe/stripe-terminal-react-native';
import type { CardOutcome } from '../../../../packages/shift/live';
import type { PhoneLink } from '../../../../packages/shift/types';
import type { PhoneMode } from './cafe-card';
import { Declined, NotNow } from './cafe-protocol';

/** Was der Baustein hier können muss. Nur der Typ, das Paket selbst lädt allein die Datei für das iPhone. */
export type Terminal = Pick<ReturnType<typeof useStripeTerminal>, 'isInitialized' | 'initialize' | 'supportsReadersOfType' | 'discoverReaders' | 'connectReader'
  | 'disconnectReader' | 'clearCachedCredentials' | 'setSimulatedCard' | 'retrievePaymentIntent' | 'collectPaymentMethod' | 'cancelCollectPaymentMethod' | 'confirmPaymentIntent'>;
/** Zugang der angemeldeten Person. `place`: Der Leser gehört immer genau einem Standort. */
export type PhoneSource = { place: string; link(): Promise<PhoneLink> };
/** `card`: Testkarte für den simulierten Leser. */
export type PhoneOrder = { secret: string; amountCents: number; mode: PhoneMode; card?: CardOutcome };
/** `asked`: Die Bezahlung ist hinaus oder war schon entschieden, dieser Auftrag wird nie noch einmal gelesen. `left`: am iPhone selbst beendet. */
type Read = { asked: boolean; left: boolean; note: string };
export type Reading = { done: Promise<Read>; stop(): void };

const words = {
  standort: 'Für Kartenzahlungen braucht das iPhone seinen Standort. Erlaube ihn in den iPhone-Einstellungen unter „GastrOne Kasse“.',
  verbindung: 'Der Zahlungsdienst ist gerade nicht erreichbar.',
  geraet: 'Dieses iPhone kann keine Karten lesen.',
  dienst: 'Der Zahlungsdienst lässt dieses iPhone gerade keine Karten lesen.',
  baustein: 'Der Kartenleser im iPhone ist nicht gestartet. Öffne die App neu.',
  // Diese beiden stehen beim Gast unter „Karte nicht gelesen“.
  betrag: 'Der Betrag beim Zahlungsdienst ist ein anderer. Es wurde nichts abgebucht.',
  karte: 'Es wurde nichts abgebucht.',
};
type Trouble = keyof typeof words;
type Joined = { place: string; mode: PhoneMode };
/** Der Weg ohne das iPhone, hinter jedem dieser Sätze. */
export const instead = 'Bestätige die Karte von Hand oder kassiere bar.';
/** Meldungen des Bausteins, die einen eigenen Satz haben. Für alle anderen gilt, was gerade geschah. */
const causes: Record<string, Trouble | undefined> = {
  LOCATION_SERVICES_DISABLED: 'standort',
  CONNECTION_TOKEN_PROVIDER_ERROR: 'verbindung', STRIPE_API_CONNECTION_ERROR: 'verbindung', REQUEST_TIMED_OUT: 'verbindung', SESSION_EXPIRED: 'verbindung',
  NOT_CONNECTED_TO_INTERNET_AND_REQUIRE_ONLINE_SET: 'verbindung',
  UNSUPPORTED_SDK: 'geraet', TAP_TO_PAY_UNSUPPORTED_DEVICE: 'geraet', TAP_TO_PAY_INSECURE_ENVIRONMENT: 'geraet', TAP_TO_PAY_DEVICE_TAMPERED: 'geraet',
};
class PhoneError extends Error {
  constructor(readonly trouble?: Trouble, readonly code?: string) { super('iPhone liest keine Karte'); }
}
const codeOf = (error: unknown) => error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : undefined;
/** Der Baustein wirft nicht, er antwortet mit `error`. */
function check<T extends { error?: unknown }>(reply: T): T {
  if (reply.error) throw new PhoneError(undefined, codeOf(reply.error) ?? '');
  return reply;
}
const testCards: Partial<Record<CardOutcome, string>> = { annehmen: '4242424242424242', ablehnen: '4000000000000002' };

/** So lange wartet jemand auf das Verbinden. Es läuft danach weiter, und der nächste Tipp findet es vielleicht fertig vor. */
const patience = 45000;
/** So lange fragt der Baustein nach einer Absage nicht wieder nach einem Schlüssel. Mehr als 30 in fünf Minuten gibt der Kassendienst nicht aus. */
const pause = 10000;
/** So lange darf der Baustein für einen Schritt ohne Netz brauchen. */
const moment = 5000;

export class Phone {
  /** Lädt das Paket, danach meldet sich der Baustein mit `attach`. */
  private load: (phone: Phone) => void;
  private loaded = false;
  private waiting = new Set<() => void>();
  private terminal?: Terminal;
  private source?: PhoneSource;
  /** Standort beim Zahlungsdienst, aus der letzten Antwort des Kassendienstes. */
  private location = '';
  /** Warum der Kassendienst zuletzt keinen Zugang gab. */
  private refusal?: Trouble;
  /** Bis dahin fragt niemand mehr nach einem Schlüssel. */
  private quiet = 0;
  /** Standort, dessen Zugang der Baustein kennt. */
  private known?: string;
  private readers: Reader.Type[] = [];
  /** Verbunden und bereit. */
  private joined?: Joined;
  private connecting?: Promise<string>;
  /** Der Baustein verbindet sich von selbst neu, etwa nachdem die App im Hintergrund war. */
  private rejoining?: { done: Promise<void>; end(): void; joined?: Joined };
  private last: Promise<unknown> = Promise.resolve();

  constructor(load: (phone: Phone) => void) { this.load = load; }
  /** Nach dem Start des Bausteins gelten neue Funktionen, deshalb meldet cafe-phone-host.ios.tsx sie nach jedem Zeichnen. */
  attach(terminal: Terminal) {
    this.terminal = terminal;
    this.wake();
  }
  serve(source: PhoneSource) { this.source = source; }

  /** Der Baustein fragt beim Start mehrmals und will jedes Mal einen neuen Schlüssel. */
  token = async () => {
    try {
      if (!this.source || Date.now() < this.quiet) throw new PhoneError('verbindung');
      const { secret, location } = await this.source.link();
      this.location = location;
      return secret;
    } catch (error) {
      const later = error instanceof NotNow;
      if (later) this.quiet = Date.now() + pause;
      this.refusal = error instanceof Declined && !later ? 'dienst' : 'verbindung';
      throw new Error('Kein Zugang zum Zahlungsdienst.');
    }
  };
  /** Meldungen des Bausteins. */
  readonly events = {
    onUpdateDiscoveredReaders: (readers: Reader.Type[]) => {
      this.readers = readers;
      this.wake();
    },
    onDidStartReaderReconnect: () => {
      let end = () => {};
      const done = new Promise<void>(resolve => { end = resolve; });
      const joined = this.joined ?? this.rejoining?.joined;
      this.settle();
      this.rejoining = { done, end, joined };
    },
    onDidSucceedReaderReconnect: () => { this.settle(this.rejoining?.joined); },
    onDidFailReaderReconnect: () => { this.settle(); },
    onDidDisconnect: () => { this.settle(); },
  };
  private settle(joined?: Joined) {
    this.joined = joined;
    this.rejoining?.end();
    this.rejoining = undefined;
  }

  private wake() { this.waiting.forEach(look => look()); }
  /** Wartet, bis der Baustein etwas gemeldet hat. */
  private until(ready: () => boolean, cause: Trouble) {
    return new Promise<void>((resolve, reject) => {
      const end = (act: () => void) => {
        this.waiting.delete(look);
        clearTimeout(timer);
        act();
      };
      const look = () => {
        if (ready()) end(resolve);
      };
      const timer = setTimeout(() => end(() => reject(new PhoneError(cause))), moment);
      this.waiting.add(look);
      look();
    });
  }
  private get live() {
    if (!this.terminal) throw new PhoneError('baustein');
    return this.terminal;
  }
  private fits(mode: PhoneMode) { return this.joined?.mode === mode && this.joined.place === this.source?.place; }
  private explain(error: unknown, otherwise: Trouble) {
    if (!(error instanceof PhoneError)) return words.baustein;
    if (error.code === 'NOT_CONNECTED_TO_READER') this.joined = undefined;
    const token = error.code === 'CONNECTION_TOKEN_PROVIDER_ERROR' ? this.refusal : undefined;
    return words[error.trouble ?? token ?? causes[error.code ?? ''] ?? otherwise];
  }

  /** Verbindet beim ersten Mal und bleibt verbunden. Leer, sobald das iPhone eine Karte lesen kann, sonst der Satz, warum nicht. */
  prepare = async (mode: PhoneMode): Promise<string> => {
    if (this.fits(mode)) return '';
    this.connecting ??= this.connect(mode).then(() => this.fits(mode) ? '' : words.verbindung, (error: unknown) => this.explain(error, 'dienst'))
      .finally(() => { this.connecting = undefined; });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<string>(resolve => { timer = setTimeout(() => resolve(words.verbindung), patience); });
    try {
      return await Promise.race([this.connecting, late]);
    } finally { clearTimeout(timer); }
  };
  private async connect(mode: PhoneMode) {
    const simulated = mode === 'simuliert', { source } = this;
    if (!source) throw new PhoneError('verbindung');
    await this.rejoining?.done;
    if (this.fits(mode)) return;
    if (!this.loaded) this.load(this);
    this.loaded = true;
    await this.until(() => !!this.terminal, 'baustein');
    const { reader: older } = check(await this.live.initialize());
    await this.until(() => this.live.isInitialized, 'baustein');
    // Nach einem Neustart der Ansichten oder an einem anderen Standort gehört eine ältere Verbindung nicht hierher.
    if (older || this.joined) check(await this.live.disconnectReader() ?? {});
    this.joined = undefined;
    if (this.known !== source.place) check(await this.live.clearCachedCredentials() ?? {});
    this.known = source.place;
    const support = await this.live.supportsReadersOfType({ deviceType: 'tapToPay', discoveryMethod: 'tapToPay', simulated });
    if (!support.readerSupportResult) throw new PhoneError(causes[codeOf(support.error) ?? ''] ?? 'geraet');
    this.readers = [];
    check(await this.live.discoverReaders({ discoveryMethod: 'tapToPay', simulated }));
    await this.until(() => !!this.readers.length, 'geraet');
    // Der Name des Betriebs geht nicht mit, der Zahlungsdienst nimmt den, der dort zum Standort steht.
    check(await this.live.connectReader({ discoveryMethod: 'tapToPay', reader: this.readers[0], locationId: this.location }));
    this.joined = { place: source.place, mode };
  }

  /** Liest die Karte zu einem Auftrag und bezahlt ihn. Nie laufen zwei zugleich. Das Ergebnis steht danach nur beim Kassendienst. */
  read(order: PhoneOrder): Reading {
    const turn = { stopped: false, collecting: false };
    const before = this.last;
    const done = before.then(() => this.collect(order, turn)).catch((error: unknown): Read =>
      ({ asked: false, left: !turn.stopped && error instanceof PhoneError && error.code === 'CANCELED', note: turn.stopped ? '' : this.explain(error, 'karte') }));
    this.last = done;
    return { done, stop: () => {
      turn.stopped = true;
      if (turn.collecting) this.release();
    } };
  }
  private async collect({ secret, amountCents, mode, card }: PhoneOrder, turn: { stopped: boolean; collecting: boolean }): Promise<Read> {
    const idle = { asked: false, left: false, note: '' }, asked = { ...idle, asked: true };
    if (turn.stopped) return idle;
    const trouble = await this.prepare(mode);
    if (trouble || turn.stopped) return { ...idle, note: trouble };
    if (card) check(await this.live.setSimulatedCard(testCards[card] ?? ''));
    const { paymentIntent } = check(await this.live.retrievePaymentIntent(secret));
    // Schon bezahlt, abgebrochen oder unterwegs. Den Rest klärt der Kassendienst.
    if (paymentIntent?.status !== 'requiresPaymentMethod') return asked;
    if (paymentIntent.amount !== amountCents || paymentIntent.currency !== 'eur') return { ...idle, note: words.betrag };
    if (turn.stopped) return idle;
    turn.collecting = true;
    const read = await this.live.collectPaymentMethod({ paymentIntent }).finally(() => { turn.collecting = false; });
    // Abgebrochen gilt auch, wenn die Karte im selben Moment kam: Ohne den nächsten Schritt wird nichts belastet.
    if (turn.stopped) {
      if (!read.error) this.release();
      return idle;
    }
    const { paymentIntent: collected } = check(read);
    if (!collected) throw new PhoneError('karte');
    // Ab hier kann die Karte belastet sein, auch wenn keine Antwort kommt.
    await this.live.confirmPaymentIntent({ paymentIntent: collected }).catch(() => undefined);
    return asked;
  }
  /** Beendet das Lesen am iPhone. Kam die Karte schneller, meldet der Baustein einen Fehler, der nichts ändert. */
  private release() { void this.terminal?.cancelCollectPaymentMethod().catch(() => undefined); }
}
