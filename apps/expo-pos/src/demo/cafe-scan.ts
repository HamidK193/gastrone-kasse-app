// Barcode-Scanner im Verkauf (AUSBAU-22-12, Abschnitt 12). Ein Scanner meldet sich als Tastatur: Hier werden seine Zeichen zu
// einem Code, geprüft und einem Artikel zugeordnet. Ohne React, Maße und Annahmen stehen in VERKAUFSANSICHT.md.
import type { Product } from '../../../../packages/shift/live';
import { gtinKey } from '../../../../packages/shift/gtin';
import { defaultOptions, optionQuote } from '../../../../packages/shift/order-options';

/** So lange ohne neues Zeichen, dann ist ein Code zu Ende. Viele Scanner schicken kein Enter. */
export const scanQuiet = 150;
/** So lange danach gehört ein Enter noch zum Scan, etwa das zweite Zeichen von CR und LF. Es löst nichts aus. */
export const scanTail = 1000;
/** Derselbe Code in dieser Zeit: Der Scanner hat ihn doppelt geliefert. */
export const scanRepeat = 300;
/** Kürzeres ohne Enter ist eine verirrte Taste und kein Scan. */
const shortest = 4;

/** `ended`: Der Scanner hat den Code selbst beendet, mit Enter, Tabulator oder Zeilenumbruch. */
export type Scan = { code: string; ended: boolean };
export type ScanClock = { now(): number; wait(run: () => void, milliseconds: number): () => void };
const deviceClock: ScanClock = {
  now: () => Date.now(),
  wait(run, milliseconds) {
    const timer = setTimeout(run, milliseconds);
    return () => clearTimeout(timer);
  },
};

/** Ablauf: bereit → liest → fertig → bereit. Jeder Code kommt genau einmal bei `done` an. */
export class ScanReader {
  private done: (scan: Scan) => void;
  private clock: ScanClock;
  private text = '';
  private last = -Infinity;
  private stop: (() => void) | undefined;

  constructor(done: (scan: Scan) => void, clock = deviceClock) {
    this.done = done;
    this.clock = clock;
  }
  /** Gerade kommen Zeichen an. */
  get reading() { return !!this.text; }
  /** Es wird gelesen oder ist eben erst fertig geworden. Bis dahin gehört jedes Enter zum Scan. */
  get active() { return this.reading || this.clock.now() - this.last < scanTail; }
  /** Das Eingabefeld darf geleert werden, ohne einen Code zu zerschneiden. */
  get resting() { return !this.reading && this.clock.now() - this.last >= 2 * scanQuiet; }

  /** Zeichen vom Scanner, einzeln oder am Stück. */
  type(chars: string) {
    chars.split(/[\r\n\t]/).forEach((part, index) => {
      if (index) this.end();
      if (!part) return;
      this.text += part;
      this.last = this.clock.now();
      this.watch();
    });
  }
  /** Enter oder Tabulator. Wahr, wenn die Taste zum Scan gehört und nirgends sonst ankommen darf. */
  end() {
    const { active } = this;
    if (this.reading) this.finish(true);
    return active;
  }
  private watch() {
    this.stop?.();
    this.stop = this.clock.wait(() => {
      // Kommt der Wecker selbst zu spät, war die App beschäftigt. Dann warten vielleicht noch Zeichen, der Code ist nicht zu Ende.
      const late = this.clock.now() - this.last - scanQuiet > 50;
      this.last = late ? this.clock.now() : this.last;
      if (late) this.watch();
      else this.finish(false);
    }, scanQuiet);
  }
  private finish(ended: boolean) {
    this.stop?.();
    this.stop = undefined;
    const code = this.text.trim();
    this.text = '';
    this.last = this.clock.now();
    if (code && (ended || code.length >= shortest)) this.done({ code, ended });
  }
}

/**
 * Was in einem Eingabefeld neu dazugekommen ist. Das Feld wächst, bis es in Ruhe geleert wird. Leeren und neue Zeichen können sich
 * überholen, dann steht der alte Text noch davor.
 */
export class FieldText {
  private known = '';
  private cleared = false;
  added(text: string) {
    const { known, cleared } = this;
    this.known = text;
    this.cleared = false;
    if (text.length > known.length && text.startsWith(known)) return text.slice(known.length);
    return cleared || !known.startsWith(text) ? text : '';
  }
  /** Wahr, wenn etwas zu leeren ist. */
  clear() {
    if (!this.known || this.cleared) return false;
    this.cleared = true;
    return true;
  }
}

/** Letzter Code im Verkauf. Kommt derselbe zu schnell noch einmal, hat ihn der Scanner doppelt geliefert. */
export class LastScan {
  private code = '';
  private at = -Infinity;
  private clock: Pick<ScanClock, 'now'>;
  constructor(clock: Pick<ScanClock, 'now'> = deviceClock) { this.clock = clock; }
  repeated(code: string) {
    const { code: before, at } = this;
    this.code = code;
    this.at = this.clock.now();
    return code === before && this.at - at < scanRepeat;
  }
}

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>;
/** Taste im Browser. Wahr, wenn sie zum Scan gehört und die Seite sie nicht sehen darf. `typing`: Ein Textfeld ist aktiv, es behält alles. */
export function catchKey(reader: ScanReader, { key, ctrlKey, metaKey, altKey }: Key, typing: boolean) {
  if (typing || ctrlKey || metaKey || altKey) return false;
  if (key === 'Enter' || key === 'Tab') return reader.end();
  if ([...key].length !== 1 || (key === ' ' && !reader.reading)) return false;
  reader.type(key);
  return true;
}

/** Artikel zu einem Barcode. Pausierte und solche ohne Preis stehen nicht im Angebot und werden deshalb nicht gefunden. */
export function productFor(products: Product[], code: string) {
  const key = gtinKey(code.trim());
  return key ? products.find(({ gtins }) => gtins?.some(other => gtinKey(other) === key)) : undefined;
}

export type Decision =
  /** `add`: eins dazu. `choose`: Eine Pflichtauswahl ohne Vorauswahl fehlt. `twice`: doppelt geliefert, zählt nicht noch einmal. */
  | { kind: 'add' | 'choose' | 'twice'; product: Product }
  | { kind: 'unknown' }
  /** Ziffern mit falscher Länge oder Prüfziffer, meist ein abgeschnittener Code. */
  | { kind: 'broken' }
  /** Kein Barcode für Artikel, etwa ein QR-Code. */
  | { kind: 'other' };

/** Der Code gehört zur Größe, sie wird nie gefragt. */
export function decide(code: string, products: Product[], repeated = false): Decision {
  if (!gtinKey(code)) return { kind: /^\d+$/.test(code) ? 'broken' : 'other' };
  const product = productFor(products, code);
  if (!product) return { kind: 'unknown' };
  return { kind: repeated ? 'twice' : optionQuote(product, defaultOptions(product)) ? 'add' : 'choose', product };
}

/** Hinweis zu Codes, die nichts bewirkt haben. */
export const scanHint = {
  broken: 'Nicht lesbar, bitte noch einmal.',
  other: 'Kein Artikel-Barcode.',
  unknown: (codes: string[]) => codes.length === 1 ? `Kein Artikel mit dem Barcode ${codes[0]} im Angebot. Nichts hinzugefügt.`
    : `Keine Artikel mit den Barcodes ${codes.join(', ')} im Angebot. Nichts davon ist hinzugefügt.`,
};
