// Maße der kompakten Ansichten an einer Stelle (AUSBAU-22-12, Abschnitt 1).
// Ohne React-Import, damit tests/density.test.ts die Zielwerte nachrechnen kann.

/** Kleinste Tippfläche. Kleine Schaltflächen erreichen sie über `hitSlop` in einer Zeile dieser Höhe. */
export const touchTarget = 44;
/** Höhe einer Bedienzeile: Chips, Suche, Sortierung und der Streifen darüber. */
export const toolRow = touchTarget;
/** Schriftgrade unterhalb von `caption` (13). Kleiner als 11 wird nichts. */
export const microText = { fontSize: 11, lineHeight: 14, letterSpacing: 0 } as const;

export const tabletWidth = 700;
/** Obergrenze der Arbeitsfläche auf großen Bildschirmen. */
export const workWidth = 1480;

/** Kopf und Kacheln je Gerät. `min` ist die schmalste Kachel, `height` ihre Mindesthöhe. */
export const tableTile = {
  phone: { min: 80, gap: 6, height: 60 },
  tablet: { min: 118, gap: 8, height: 72 },
} as const;
/** Kachel der Vorführung mit Bedienung und nächstem Schritt in einer vierten Zeile. */
export const serviceTile = { min: 104, gap: 6, height: 64, maxHeight: 84, maxColumns: 10 } as const;
/**
 * Aufgabenzeile: auf dem iPad stehen mehrere nebeneinander, solange Tisch, Station und Wartezeit neben
 * dem Knopf in eine Zeile passen. `action` ist der breiteste Knopf mit Abstand und Zeilenrand.
 */
export const taskRow = { min: 380, gap: 4, height: 48, maxHeight: 56, action: 147 } as const;
/** Bestellte Position im Tisch: eine Zeile, Extras daneben oder schmal darunter. `bon`: Kopf mit Knopf und ein Artikel. */
export const orderRow = { height: 28, maxHeight: 44, bon: 72 } as const;
/** Gegebener Betrag im Zahlungsblatt. `min` fasst „Passend“ und „1.050 €“, `edge` ist der Rand des Blatts. */
export const cashChip = { min: 96, gap: 8, edge: 24 } as const;
/** Trinkgeld: ab 304 Innenbreite stehen alle fünf Felder in einer Zeile, darunter rutscht „Anderer Betrag“ in eine eigene. */
export const tipChip = { min: 56, gap: 6 } as const;
/** Höchstens drei Beträge nebeneinander, bei großer Geräteschrift weniger. */
export const cashColumns = (width: number, fontScale = 1) =>
  Math.min(3, Math.max(1, Math.floor((width - 2 * cashChip.edge + cashChip.gap) / ((cashChip.min + cashChip.gap) * Math.max(1, fontScale)))));
/**
 * Artikel im Entwurf (Abschnitt 18): Menge, Foto, Name und Preis, darunter die Auswahl. `plain`: Höhe ohne Fotos, `quantity`: Spalte der
 * Menge mit dem Rand davor, `gap`: Foto bis Name, zur Hälfte Teil der Tippfläche von Menge und Foto. `keys`: Minus und Plus sind 44 hoch
 * zu treffen, aber nur `pill` hoch zu sehen. `lift` und `drop` ziehen den unsichtbaren Rand in Name und Zeilenrand, damit die Zeile gleich hoch bleibt.
 */
export const reviewRow = { height: 72, plain: 56, padding: 8, quantity: 42, photo: 52, radius: 12, gap: 12, keys: touchTarget, pill: 32, lift: 3, drop: 6,
  name: { fontSize: 16, lineHeight: 21, letterSpacing: -0.15 }, detail: { fontSize: 13, lineHeight: 18 } } as const;
/** Dasselbe Foto kleiner: in „Getrennt zahlen“, in „Bestellte Artikel“ und in der Artikelliste der Einstellungen. */
export const linePhoto = {
  draft: { side: reviewRow.photo, radius: reviewRow.radius, icon: 22 }, split: { side: 40, radius: 10, icon: 18 }, bon: { side: 30, radius: 8, icon: 14 },
  menu: { side: 36, radius: 9, icon: 16 },
} as const;
/** Leiste unter dem Entwurf: am Handy 52 hoch, in der Seitenspalte 56 mit der Summe groß darüber. */
export const orderBar = { phone: 52, key: 56, sum: { fontSize: 28, lineHeight: 32, letterSpacing: -0.6 } } as const;
/** Menge am gewählten Feld. Der Rand gleicht aus, was das Abzeichen höher ist als der Preis daneben. */
export const quantityBadge = { height: 22, paddingHorizontal: 7 } as const;
/**
 * „Getrennt“ und „Kassieren“ nebeneinander. Beide haben dieselbe feste Breite, damit sie bei 390 neben „124,50 € offen“ passen und sonst
 * zusammen umbrechen. `group` fasst „Gruppe 2 kassieren“. `tight`: Darunter steht „1 bereit“ klein unter dem Betrag statt daneben.
 */
export const payKey = { width: 93, group: 174, gap: 6, tight: 375 } as const;
/** Leise Linie im Entwurf und über der Summe: `color.ink` mit 9 % Deckkraft. */
export const draftLine = 'rgba(63,41,34,0.09)';
/** Feine Innenkante der Fotos, damit helle Bilder nicht in der Fläche verlaufen. */
export const photoLine = 'rgba(0,0,0,0.07)';
/**
 * Leiste unten am Handy: Ab dieser Breite steht „Bestellung senden“ in einer Zeile neben Anzahl und Summe, darunter nur „Senden“.
 * 110 brauchen Ränder, Abstände und Symbol, 250 die Schrift. Sie wächst mit der Geräteschrift.
 */
export const fullSend = (width: number, fontScale = 1) => width >= 110 + 250 * fontScale;
/**
 * Doppeltipps: So lange zählt nach dem Tausch von Ordnern und Artikeln kein Tipp auf das Raster, damit ein Doppeltipp auf den
 * Ordner nicht den Artikel bestellt, der an derselben Stelle erscheint. `together`: Bis zu so vielen Ordnern zeigt der
 * Direktverkauf Getränke und Essen in einer Übersicht.
 */
export const folderTile = { settle: 350, together: 12 } as const;
/** Artikelzeile im Sortiment der Einstellungen: am iPad eine Tabellenzeile, am Handy mit der Warengruppe darunter. */
export const menuRow = { height: 44, maxHeight: 48, price: 88 } as const;
/** Navigation der Einstellungen links am iPad. Erst ab `split` bleibt daneben Platz für zwei Spalten. */
export const settingsRail = { width: 232, split: 1000 } as const;
/**
 * Stationsansicht für Küche und Bar: bewusst groß, aus 60 bis 100 cm lesbar und mit nassen Händen zu treffen.
 * Ergibt 1 Spalte bei 390, 2 bei 834 und 3 bei 1024. `settle`: so lange nimmt eine Karte nach dem Nachrücken
 * keinen Tipp an, damit ein doppelter Tipp nicht den nächsten Bon trifft.
 */
export const stationCard = { min: 300, gap: 12, padding: 14, action: 56, settle: 400 } as const;
/** Leiste nach dem eigenen „Fertig“: so lange lässt sich ein Fehltipp dort zurückholen. */
export const stationUndo = { milliseconds: 8000 } as const;
/** Schriftstile der Stationsansicht: Tisch, Artikel, Auswahl, Warengruppe und „Keine Verbindung“ am Tablet. */
export const stationText = { place: 'figure', article: 'title', choice: 'body', group: 'callout', alert: 'display' } as const;
/** Schriftgröße und Zeilenhöhe dieser Stile, um Kartenhöhen zu schätzen. */
export const stationLine = {
  place: { size: 30, height: 34 }, article: { size: 22, height: 28 }, choice: { size: 17, height: 24 }, group: { size: 15, height: 20 },
} as const;
/** Bestätigung nach einer Aktion: schwebt über dem unteren Rand und verschiebt nichts. */
export const confirmation = { height: 36, milliseconds: 4000 } as const;

/** Navigation der Kasse: ab `from` links in einer Leiste mit Symbol und Wort, darunter wie am Handy unten. */
export const navRail = { from: 1000, width: 72, item: 56 } as const;
/**
 * Bon neben den Artikeln: ab `from` fest rechts, als schwebende Fläche (Abschnitt 18). `padding` ist ihr Innenrand, `footer` der um die
 * Knöpfe: Radius 28 minus 14 ergibt den Knopfradius 14. `head`: Höhe von „Gäste“ und „Gruppe“.
 */
export const sidePanel = { from: 800, padding: 16, footer: 14, head: 34 } as const;
/** Abstand der Fläche oben, rechts und unten. Links hält der Seitenrand des Inhalts den Abstand. */
export const sideGap = (width: number) => width < navRail.from ? 8 : 12;

/**
 * Seitenrand. Neben der Leiste links ist er schmal: So behält die Station bei 1024 auf jeder Größe ihre Spalten.
 * `nav`: Es gibt eine Navigation, sie fehlt nur am gemeinsamen Gerät der Station. `split`: Rechts steht der Bon.
 */
export const pageEdge = (width: number, { nav = true, split = false }: { nav?: boolean; split?: boolean } = {}) =>
  width < tabletWidth ? 16 : width < navRail.from ? split ? 16 : 24 : !nav ? 36 : width < 1100 ? 12 : width < 1300 ? 20 : 24;
export const tableTileFor = (width: number) => width < tabletWidth ? tableTile.phone : tableTile.tablet;

/** Breite der Seitenspalte neben dem Hauptbereich. `settings`: Links steht die Navigation der Einstellungen. */
export const sideWidth = (width: number, settings = false) => settings ? width >= settingsRail.split ? Math.min(440, width * 0.39) : 0
  : width < sidePanel.from ? 0 : width < navRail.from ? 304 : width < 1100 ? 344 : width < 1300 ? 400 : 420;
/** Breite für Text in der Seitenspalte, am Handy in der ganzen Ansicht. */
export const sideText = (width: number) => sideWidth(width) ? sideWidth(width) - sideGap(width) - 2 * sidePanel.padding : width - 2 * pageEdge(width);
/** Breite für die Knöpfe darunter. */
export const sideActions = (width: number) => sideWidth(width) ? sideWidth(width) - sideGap(width) - 2 * sidePanel.footer : sideText(width);

type Space = { width: number; sidebar?: boolean; maxWidth?: number; nav?: boolean };
/** Breite, die einem Raster bleibt. */
const gridWidth = ({ width, sidebar = false, maxWidth = workWidth, nav = true }: Space) => {
  const side = sidebar ? sideWidth(width) : 0;
  return Math.min(maxWidth, width - (nav && width >= navRail.from ? navRail.width : 0) - side - 2 * pageEdge(width, { nav, split: side > 0 }));
};

/** Spaltenzahl eines Rasters. Größere Geräteschrift ergibt weniger, breitere Kacheln. */
export function gridColumns({ min, gap, fontScale = 1, ...space }: Space & { min: number; gap: number; fontScale?: number }) {
  return Math.max(1, Math.floor((gridWidth(space) + gap) / ((min + gap) * Math.max(1, fontScale))));
}

/** Rollweg einer Leiste, bis ein Eintrag ganz zu sehen ist: so kurz wie möglich, wenn Platz ist mit etwas vom Nachbarn. */
export function stripOffset({ x, width }: { x: number; width: number }, view: { offset: number; width: number }) {
  const peek = Math.max(0, Math.min(24, (view.width - width) / 2));
  return Math.max(0, Math.min(x - peek, Math.max(x + width + peek - view.width, view.offset)));
}

/** Zeichen, die sicher in eine Zeile passen, auch mit breiter Ersatzschrift im Browser. */
export const lineChars = (width: number, fontScale = 1, fontSize = 13) =>
  Math.max(12, Math.floor(width / (7.6 * (fontSize / 13) * Math.max(1, fontScale))));

// Größe der Felder (AUSBAU-22-12, Abschnitt 9). Fünf Stufen je Ansicht, 1 ist die kleinste. Fläche, Schrift und
// Knopf wachsen gemeinsam. Die Standardstufe übernimmt die Maße von oben.

export type SizeView = 'tables' | 'tasks' | 'station' | 'catalog';
export const sizeLevels = [1, 2, 3, 4, 5] as const;
export type SizeLevel = typeof sizeLevels[number];
export const standardSize = { tables: 2, tasks: 1, station: 3, catalog: 2 } as const satisfies Record<SizeView, SizeLevel>;

/** Direkt als Textstil verwendbar. */
const font = (fontSize: number, lineHeight: number) => ({ fontSize, lineHeight });
type Font = ReturnType<typeof font>;
/** Knopf aus dem Baukasten, ohne `size` der große mit 56. Darüber wächst mit `label` auch die Beschriftung. */
export type ActionSize = { size?: 'xs' | 'sm' | 'md'; height?: number; label?: Font };

export interface TableSize {
  min: number; gap: number; height: number; radius: number;
  padding: { paddingVertical: number; paddingLeft: number; paddingRight: number };
  /** Name ohne Nummer, das Wort „Tisch“ und die Nummer. */
  name: Font; word: Font; number: Font;
  status: Font; detail: Font; icon: number;
}
const inset = (paddingVertical: number, paddingLeft: number, paddingRight = paddingLeft) => ({ paddingVertical, paddingLeft, paddingRight });
const tableSizes: Record<'phone' | 'tablet', TableSize[]> = {
  phone: [
    { min: 63, gap: 6, height: 54, radius: 10, padding: inset(3, 4, 2),
      name: font(12, 17), word: font(11, 17), number: font(14, 17), status: font(11, 14), detail: font(11, 14), icon: 11 },
    { ...tableTile.phone, radius: 10, padding: inset(4, 6, 3),
      name: font(14, 19), word: font(11, 19), number: font(16, 19), status: font(13, 16), detail: font(11, 14), icon: 11 },
    { min: 104, gap: 6, height: 75, radius: 14, padding: inset(6, 9, 6),
      name: font(17, 25), word: font(12, 25), number: font(21, 25), status: font(15, 19), detail: font(13, 17), icon: 14 },
    { min: 110, gap: 6, height: 88, radius: 14, padding: inset(8, 10, 6),
      name: font(19, 30), word: font(13, 30), number: font(26, 30), status: font(17, 21), detail: font(15, 19), icon: 16 },
    { min: 140, gap: 6, height: 127, radius: 14, padding: inset(12, 14, 10),
      name: font(26, 50), word: font(18, 50), number: font(46, 50), status: font(22, 28), detail: font(18, 23), icon: 20 },
  ],
  tablet: [
    { min: 105, gap: 8, height: 61, radius: 10, padding: inset(5, 7),
      name: font(13, 20), word: font(12, 20), number: font(16, 20), status: font(12, 15), detail: font(11, 14), icon: 12 },
    { ...tableTile.tablet, radius: 10, padding: inset(7, 9),
      name: font(15, 22), word: font(13, 22), number: font(18, 22), status: font(13, 16), detail: font(11, 14), icon: 13 },
    { min: 146, gap: 8, height: 88, radius: 14, padding: inset(9, 12),
      name: font(18, 30), word: font(15, 30), number: font(26, 30), status: font(16, 20), detail: font(14, 18), icon: 16 },
    { min: 176, gap: 8, height: 107, radius: 14, padding: inset(11, 14),
      name: font(22, 38), word: font(18, 38), number: font(34, 38), status: font(19, 24), detail: font(16, 21), icon: 19 },
    { min: 224, gap: 8, height: 136, radius: 14, padding: inset(14, 18),
      name: font(28, 52), word: font(22, 52), number: font(48, 52), status: font(24, 30), detail: font(19, 24), icon: 22 },
  ],
};
export const tableSize = (width: number, level: SizeLevel = standardSize.tables) =>
  tableSizes[width < tabletWidth ? 'phone' : 'tablet'][level - 1];

/**
 * `action`: Platz für den breitesten Knopf mit Abstand und Zeilenrand. `lines`: höchstens so viele Zeilen Artikel.
 * Ab Stufe 3 liest jemand davon ab und bereitet zu: Dann fehlt kein Artikel, kein Wunsch und keine Notiz.
 */
const taskSizes = [
  { ...taskRow, inset: 2, left: 10, right: 6, lines: 2,
    place: font(15, 19), detail: font(13, 18), articles: font(13, 16), micro: font(11, 14), button: { size: 'xs', height: 30 } },
  { min: 390, gap: 6, height: 56, action: 170, inset: 4, left: 12, right: 8, lines: 2,
    place: font(17, 22), detail: font(14, 19), articles: font(14, 18), micro: font(12, 15), button: { size: 'sm', height: 36 } },
  { min: 460, gap: 8, height: 68, action: 202, inset: 8, left: 14, right: 12, lines: Infinity,
    place: font(19, 25), detail: font(15, 20), articles: font(16, 21), micro: font(13, 17), button: { size: 'md', height: 48 } },
  { min: 458, gap: 10, height: 80, action: 206, inset: 10, left: 16, right: 14, lines: Infinity,
    place: font(23, 29), detail: font(17, 23), articles: font(19, 25), micro: font(14, 18), button: { height: 56 } },
  { min: 620, gap: 12, height: 96, action: 262, inset: 14, left: 20, right: 18, lines: Infinity,
    place: font(30, 36), detail: font(21, 27), articles: font(24, 31), micro: font(16, 21), button: { height: 64, label: font(22, 28) } },
] as const;

/** Maße der Aufgabenzeile. `stacked`: Der Knopf steht unter den Artikeln, weil daneben zu wenig Platz bliebe. */
export function taskSize({ width, fontScale = 1, level = standardSize.tasks }: { width: number; fontScale?: number; level?: SizeLevel }) {
  const size = taskSizes[level - 1];
  const columns = gridColumns({ width, fontScale, min: size.min, gap: size.gap });
  const cell = gridWidth({ width }) / columns - size.gap;
  const stacked = level > 2 && (cell - size.action) / Math.max(1, fontScale) < 248;
  const text = stacked ? cell - size.left - size.right : cell - size.action;
  return { ...size, button: size.button as ActionSize, stacked,
    /** Zeichen für die Artikel in `lines` Zeilen, abzüglich Umbruch am Zeilenende. */
    chars: size.lines * (lineChars(text, fontScale, size.articles.fontSize) - 4) };
}
export type TaskSize = ReturnType<typeof taskSize>;
export const taskChars = (width: number, fontScale = 1, level?: SizeLevel) => taskSize({ width, fontScale, level }).chars;

const lineFont = ({ size, height }: { size: number; height: number }) => font(size, height);
const stationSizes = [
  { min: 224, gap: 10, padding: 10, quantity: 36,
    place: font(22, 27), article: font(16, 21), choice: font(14, 19), group: font(14, 18), button: { size: 'md', height: 48 } },
  { min: 254, gap: 10, padding: 12, quantity: 42,
    place: font(26, 30), article: font(19, 25), choice: font(15, 21), group: font(14, 19), button: { size: 'md', height: 48 } },
  { min: stationCard.min, gap: stationCard.gap, padding: stationCard.padding, quantity: 48,
    place: lineFont(stationLine.place), article: lineFont(stationLine.article), choice: lineFont(stationLine.choice), group: lineFont(stationLine.group),
    button: { height: stationCard.action } },
  { min: 380, gap: 14, padding: 16, quantity: 60,
    place: font(36, 41), article: font(27, 34), choice: font(21, 28), group: font(17, 23), button: { height: 64, label: font(21, 27) } },
  { min: 440, gap: 16, padding: 20, quantity: 74,
    place: font(46, 52), article: font(34, 42), choice: font(26, 34), group: font(20, 26), button: { height: 76, label: font(26, 32) } },
] as const;
/** Am Handy bricht ein langer Artikelname sonst mitten im Wort um. */
const largestOnPhone = { ...stationSizes[4], padding: 16, quantity: 64,
  place: font(40, 46), article: font(30, 37), choice: font(23, 30), group: font(18, 24), button: { height: 72, label: font(24, 30) } } as const;

export type StationSize = Record<'min' | 'gap' | 'padding' | 'quantity', number> & Record<'place' | 'article' | 'choice' | 'group', Font> & { button: ActionSize };
export const stationSize = (width: number, level: SizeLevel = standardSize.station): StationSize =>
  level === 5 && width < tabletWidth ? largestOnPhone : stationSizes[level - 1];

/** Spalten der Stationsansicht, die Breite für Text in einer Karte und ihre Maße. */
export function stationColumns({ width, fontScale = 1, maxWidth, nav, level }: {
  width: number; fontScale?: number; maxWidth?: number; nav?: boolean; level?: SizeLevel;
}) {
  const size = stationSize(width, level);
  const { min, gap, padding } = size;
  const count = gridColumns({ width, fontScale, min, gap, maxWidth, nav });
  return { count, text: (gridWidth({ width, maxWidth, nav }) + gap) / count - gap - 2 * padding, size };
}

/**
 * Ordner und Artikel, eine Stufe für beide. `name`: Schrift des Namens, `long`: kleinere Schrift, wenn ein Wort sonst nicht in
 * eine Zeile passt. Der Standard: ein Ordner mit zwei Zeilen Name und der Zahl der Artikel, elf davon passen bei 390 × 844.
 */
const catalogSizes = [
  { folder: { min: 130, gap: 8, height: 72, padding: 8, name: font(15, 20), long: font(13, 18), fact: font(12, 16) },
    product: { min: 92, gap: 6, height: 44, padding: 6, name: font(12, 16), long: font(11, 15), fact: font(12, 16) } },
  { folder: { min: 152, gap: 8, height: 80, padding: 10, name: font(17, 22), long: font(15, 20), fact: font(13, 18) },
    product: { min: 108, gap: 6, height: 50, padding: 8, name: font(13, 17), long: font(12, 17), fact: font(13, 18) } },
  { folder: { min: 186, gap: 8, height: 90, padding: 12, name: font(20, 26), long: font(17, 22), fact: font(15, 20) },
    product: { min: 132, gap: 8, height: 60, padding: 10, name: font(16, 20), long: font(14, 19), fact: font(15, 20) } },
  { folder: { min: 230, gap: 8, height: 106, padding: 14, name: font(24, 31), long: font(20, 26), fact: font(17, 23) },
    product: { min: 164, gap: 8, height: 74, padding: 12, name: font(20, 25), long: font(17, 22), fact: font(18, 23) } },
  { folder: { min: 300, gap: 10, height: 134, padding: 18, name: font(31, 38), long: font(25, 32), fact: font(21, 28) },
    product: { min: 214, gap: 8, height: 94, padding: 16, name: font(26, 32), long: font(21, 27), fact: font(23, 29) } },
] as const;
type CatalogTile = { min: number; gap: number; height: number; padding: number; name: Font; long: Font; fact: Font };
export type CatalogSize = Record<'folder' | 'product', CatalogTile>;
export const catalogSize = (level: SizeLevel = standardSize.catalog): CatalogSize => catalogSizes[level - 1];
/**
 * Gewünschter Abstand der Artikel, der weiteste zuerst (Abschnitt 18). Um so viel wird das Feld schmaler. Kostet das bei langen Namen eine
 * Spalte oder kleinere Schrift, gilt der nächste und zuletzt der aus `catalogSizes`.
 */
const productGaps = (width: number) => width < tabletWidth ? [8] : [10, 8];

/**
 * Foto links im Feld (AUSBAU-22-12, Abschnitt 16), im Ordner und am Artikel gleich groß. `gap`: Abstand zum Text und rechts vom Text,
 * `min`: schmalstes Artikelfeld. `product` und `folder`: kleinste Schrift eines Namens, dessen längstes Wort sonst nicht in zwei Spalten passt.
 */
const photoSizes = [
  { side: 40, gap: 6, min: 140, product: 11, folder: 12 },
  { side: 44, gap: 6, min: 162, product: 11, folder: 12 },
  { side: 52, gap: 8, min: 188, product: 13, folder: 15 },
  { side: 66, gap: 10, min: 240, product: 17, folder: 20 },
  { side: 86, gap: 12, min: 310, product: 21, folder: 25 },
] as const;
/**
 * Rand um das Foto, so schmal, dass das Feld kaum höher wird als ohne Foto. Im Feld mit Radius 14 bekommt es konzentrisch 10. Im Ordner ist
 * Höhe übrig, dort ist das Foto um `folder` größer.
 */
const photoEdge = { width: 4, folder: 4 } as const;
/** Ausschnitt: So viel größer als der Rahmen ist das Bild, damit die Speise ihn füllt und nicht der Tisch darunter. */
export const photoZoom = 1.35;
/** Foto neben dem Namen im Auswahlblatt. */
export const sheetPhoto = 60;
export type PhotoSize = { side: number; edge: number; gap: number };

/** Breite eines halbfetten Zeichens je Punkt Schriftgröße, auch mit breiter Ersatzschrift im Browser. */
export const boldChar = 0.64;
/**
 * Bestellte Position mit Foto: `room` ist die Breite neben Menge und Foto. Damit am Handy nichts umbricht, was ohne Foto in einer Zeile
 * steht, rückt zuerst die Auswahl unter den Namen (`below`) und erst danach auch der Preis (`under`).
 */
export function bonLine({ name, labels, price, room, fontScale = 1 }: { name: string; labels: string; price: string; room: number; fontScale?: number }) {
  const wide = (text: string, fontSize: number) => text ? text.length * boldChar * fontSize * Math.max(1, fontScale) + 8 : 0;
  const under = wide(name, 15) + wide(price, 13) > room + 8;
  return { under, below: under || wide(name, 15) + wide(labels, 13) + wide(price, 13) > room + 8 };
}
/** Breite des längsten Wortes in halbfetter Schrift. Schmaler darf ein Name nicht werden, sonst bricht er mitten im Wort um. */
export const wordWidth = (name: string, fontSize: number, fontScale = 1) => Math.ceil(longestWord([name]) * boldChar * fontSize * fontScale);
/** Zeichen im längsten Stück ohne Umbruchstelle. */
const longestWord = (names: string[]) => Math.max(1, ...names.flatMap(name => name.match(/[^\s-]+-?/g) ?? []).map(word => word.length));

/** Nur wenn ein Wort selbst in der ganzen Breite nicht in eine Zeile passt, wird die Schrift noch kleiner. `room`: Zeichen mal Schriftgröße je Zeile. */
const fitting = ({ fontSize, lineHeight }: Font, letters: number, room: number) => {
  const size = Math.min(fontSize, Math.floor(room / letters));
  return font(size, lineHeight - fontSize + size);
};

type Grid = { width: number; names: string[]; fontScale?: number; level?: SizeLevel;
  /** Mit Foto links im Feld. Die Antwort nennt dann mit `photo` seine Maße. */
  photos?: boolean };
type Tiles = Grid & { /** Abstand statt dem aus `catalogSizes`. */ gap?: number };
function catalogTile(kind: 'folder' | 'product', { level, gap }: Tiles): CatalogTile {
  const size = catalogSize(level)[kind];
  return gap === undefined ? size : { ...size, min: size.min - gap + size.gap, gap };
}
/**
 * Felder mit Foto: höchstens so viele Spalten wie ohne (`plain`), am Handy zwei. Auch hier bricht kein Wort in der Mitte um: Über zwei
 * Spalten fällt dafür eine weg, bei zwei Spalten wird zuerst die Schrift kleiner.
 */
function photoGrid(kind: 'folder' | 'product', tiles: Tiles, plain: number) {
  const { width, names, fontScale = 1, level = standardSize.catalog } = tiles;
  const size = catalogTile(kind, tiles);
  const { gap, [kind]: least } = photoSizes[level - 1];
  const side = photoSizes[level - 1].side + (kind === 'folder' ? photoEdge.folder : 0);
  const min = photoSizes[level - 1].min - size.gap + catalogSize(level)[kind].gap;
  const edge = photoEdge.width;
  const text = (columns: number) => (gridWidth({ width, sidebar: true }) + size.gap) / columns - size.gap - edge - side - 2 * gap;
  const letters = longestWord(names);
  const fits = (columns: number, fontSize: number) => letters * boldChar * fontSize * fontScale <= text(columns);
  let columns = Math.min(plain, Math.max(2, gridColumns({ width, min, gap: size.gap, fontScale, sidebar: true })));
  while (columns > 2 && !fits(columns, size.long.fontSize)) columns--;
  if (columns === 2 && !fits(2, least)) columns = 1;
  const room = text(columns) / boldChar;
  const scale = columns > 1 ? fontScale : Math.min(fontScale, Math.max(1, room / (letters * size.long.fontSize)));
  const photo: PhotoSize = { side, edge, gap };
  return {
    size: { ...size, height: Math.max(size.height, side + 2 * edge) }, columns, text: text(columns), photo,
    maxScale: scale < fontScale ? scale : undefined,
    font(word: number) {
      return [size.name, size.long].find(({ fontSize }) => word * fontSize * scale <= room) ?? fitting(size.long, word, room / scale);
    },
  };
}

/**
 * Spalten und Schrift der Ordner. Das längste Wort muss in eine Zeile passen, sonst bräche es mitten im Wort um.
 * Dafür fallen zuerst Spalten bis auf zwei weg, dann wird die Schrift kleiner, dann bleibt eine Spalte. `maxScale` begrenzt
 * dort die Geräteschrift, wenn selbst die ganze Breite nicht reicht.
 */
export function folderGrid(grid: Grid) {
  const plain = plainFolders(grid);
  if (!grid.photos) return plain;
  const { font: fontOf, ...pictured } = photoGrid('folder', grid, plain.columns);
  // Bis zur Standardgröße zählt, dass die Übersicht auf eine Seite passt: Reicht es nur für eine Spalte, stehen die Ordner ohne Foto.
  if (pictured.columns < 2 && plain.columns > 1 && (grid.level ?? standardSize.catalog) <= standardSize.catalog) return plain;
  return { ...pictured, name: fontOf(longestWord(grid.names)) };
}
function plainFolders({ width, names, fontScale = 1, level }: Grid): {
  size: CatalogTile; columns: number; text: number; name: Font; maxScale?: number; photo?: PhotoSize;
} {
  const size = catalogSize(level).folder;
  const { min, gap, padding, name, long } = size;
  const letters = longestWord(names);
  const text = (columns: number) => (gridWidth({ width, sidebar: true }) + gap) / columns - gap - 2 * padding;
  const scale = (columns: number, { fontSize }: Font) => text(columns) / (letters * boldChar * fontSize);
  for (let columns = Math.max(2, gridColumns({ width, min, gap, sidebar: true })); columns > 1; columns--) {
    if (scale(columns, name) >= fontScale) return { size, columns, text: text(columns), name };
  }
  if (scale(2, long) >= fontScale) return { size, columns: 2, text: text(2), name: long };
  const single = scale(1, name) >= 1 ? name : fitting(long, letters, text(1) / boldChar);
  return { size, columns: 1, text: text(1), name: single, maxScale: Math.max(1, scale(1, single)) };
}

/**
 * Spalten der Artikel und die Schrift je Name. Auch hier bricht kein Wort in der Mitte um: Zuerst wird nur der Name mit
 * dem zu langen Wort kleiner, dann fallen Spalten weg. `maxScale` begrenzt die Geräteschrift, wenn auch eine Spalte nicht reicht.
 */
export function productGrid(grid: Grid) {
  const tight = productTiles(grid);
  const roomy = productGaps(grid.width).filter(gap => gap > tight.size.gap).map(gap => productTiles({ ...grid, gap }));
  return roomy.find(({ columns, name }) => columns === tight.columns && grid.names.every(text => name(text).fontSize >= tight.name(text).fontSize)) ?? tight;
}
function productTiles(grid: Tiles) {
  const plain = plainProducts(grid);
  if (!grid.photos) return plain;
  const { font: fontOf, ...pictured } = photoGrid('product', grid, plain.columns);
  return { ...pictured, name: (text: string) => fontOf(longestWord([text])) };
}
function plainProducts(tiles: Tiles): {
  size: CatalogTile; columns: number; text: number; name: (text: string) => Font; maxScale?: number; photo?: PhotoSize;
} {
  const { width, names, fontScale = 1 } = tiles;
  const size = catalogTile('product', tiles);
  const { min, gap, padding, name, long } = size;
  /** Zeichen mal Schriftgröße, die in eine Zeile passen. */
  const room = (columns: number) => ((gridWidth({ width, sidebar: true }) + gap) / columns - gap - 2 * padding) / boldChar;
  const letters = longestWord(names);
  const widest = letters * long.fontSize;
  let columns = gridColumns({ width, min, gap, fontScale, sidebar: true });
  while (columns > 1 && room(columns) < widest * fontScale) columns--;
  const scale = Math.min(fontScale, Math.max(1, room(columns) / widest));
  const smaller = fitting(long, letters, room(columns));
  return {
    size, columns, text: room(columns) * boldChar, maxScale: scale < fontScale ? scale : undefined,
    name: (text: string) => longestWord([text]) * name.fontSize * scale <= room(columns) ? name : smaller,
  };
}
