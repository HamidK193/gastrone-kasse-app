// Verbindet den Barcode-Scanner mit den Ansichten: Wer gerade offen ist, bekommt den Code. Ein Blatt geht immer vor.
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { decide, ScanReader, scanHint, type Scan } from './cafe-scan';
import { setScanner, useScanner } from './cafe-scan-device';
import { ScanInput } from './cafe-scan-input';
import type { Product } from '../../../../packages/shift/live';
import { Banner, Card, Checkbox, haptic, keyGuard, setSheetGuest, space, Txt } from './design/index';

type Handler = (scan: Scan) => void;
type Place = 'page' | 'sheet';
const handlers: Record<Place, Handler[]> = { page: [], sheet: [] };
const reader = new ScanReader(scan => (handlers.sheet.at(-1) ?? handlers.page.at(-1))?.(scan));

/** Diese Ansicht nimmt Codes an, solange sie zu sehen ist. Ohne eingeschalteten Scanner kommt nie einer. */
export function useScan(handle: Handler, place: Place = 'page') {
  const latest = useRef(handle);
  useEffect(() => { latest.current = handle; });
  useEffect(() => {
    const run: Handler = scan => latest.current(scan);
    handlers[place].push(run);
    return () => { handlers[place] = handlers[place].filter(other => other !== run); };
  }, [place]);
}

let sheets = 0;
const watchers = new Set<() => void>();
function opened(count: 1 | -1) {
  sheets += count;
  watchers.forEach(watcher => watcher());
}
function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
}
const covered = () => sheets > 0;

/** Steht in jedem offenen Blatt. Ein Scan ändert dort nichts, der Hinweis sagt es. */
export function SheetScan() {
  const [seen, note] = useState(false);
  useScan(() => { haptic.error(); note(true); }, 'sheet');
  useEffect(() => {
    opened(1);
    return () => opened(-1);
  }, []);
  return (
    <>
      <ScanInput reader={reader} sheet />
      {seen ? (
        <View style={styles.sheet}>
          <Banner tone="attention">Gescannt, aber nichts hinzugefügt. Scannen geht wieder, sobald dieses Blatt geschlossen ist.</Banner>
        </View>
      ) : null}
    </>
  );
}

/** Einmal je Ansicht neben den Hinweisen der Kasse. Tut nichts, solange der Schalter aus ist. */
export function ScanHost() {
  return useScanner() ? <Listening /> : null;
}
function Listening() {
  const below = useSyncExternalStore(watch, covered, covered);
  useEffect(() => {
    setSheetGuest(<SheetScan />);
    return () => setSheetGuest(undefined);
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    // Hat das Eingabefeld den Fokus gerade verloren, landet das Enter auf einem Knopf. Deshalb zählen dort nur noch Berührungen.
    // Die Sprachausgabe löst Knöpfe ohne Berührung aus, mit ihr gilt die Sperre nur rund um einen Scan.
    let speaking = false;
    const listener = AccessibilityInfo.addEventListener('screenReaderChanged', on => { speaking = on; });
    AccessibilityInfo.isScreenReaderEnabled().then(on => { speaking = on; }, () => undefined);
    keyGuard.blocks = () => !speaking || reader.active;
    return () => {
      listener.remove();
      keyGuard.blocks = () => false;
    };
  }, []);
  return <ScanInput reader={reader} covered={below} />;
}

/** Ansicht ohne laufenden Verkauf: Der Scan ändert nichts, `children` sagt, wohin es zum Scannen geht. */
export function ScanStop({ children }: { children: string }) {
  const [seen, note] = useState(false);
  useScan(() => { haptic.error(); note(true); });
  return seen ? <Banner tone="attention" onDismiss={() => note(false)}>{`Gescannt, aber nichts hinzugefügt. ${children}`}</Banner> : null;
}

/** Einstellungen: Schalter für dieses Gerät und ein Feld zum Ausprobieren. */
export function ScannerSettings({ products }: { products: Product[] }) {
  const on = useScanner();
  const [last, note] = useState<Scan & { count: number }>();
  useScan(scan => {
    const { kind } = decide(scan.code, products);
    if (kind === 'broken' || kind === 'other') haptic.error();
    else haptic.success();
    note({ ...scan, count: (last?.count ?? 0) + 1 });
  });
  const result = last && decide(last.code, products);
  return (
    <>
      <Checkbox label="Barcode-Scanner" checked={on} onChange={next => { note(undefined); setScanner(next); }}
        description="Gilt nur für dieses Gerät. Der Scanner muss sich als Tastatur melden, eingebaut, über USB oder Bluetooth." />
      {on ? (
        <Card testID="scan-test" style={styles.test}>
          <Txt variant="caption" weight="semibold" tone="secondary">Letzter Code</Txt>
          {last && result ? (
            <View accessibilityLiveRegion="polite" style={styles.lines}>
              <Txt variant="title" tabular selectable>{last.code}</Txt>
              <Txt variant="callout" weight="semibold" tone={'product' in result ? 'positive' : 'critical'}>
                {'product' in result ? result.product.name : result.kind === 'unknown' ? 'Barcode gültig, aber an keinem Artikel im Angebot.' : scanHint[result.kind]}
              </Txt>
              <Txt variant="caption" tone="secondary" tabular>{`${last.count}. Scan, ${last.ended ? 'mit' : 'ohne'} Enter am Ende`}</Txt>
            </View>
          ) : <Txt variant="callout">Scanne einen Artikel. Hier wird nichts verkauft.</Txt>}
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: space.xl, paddingBottom: space.xs },
  test: { gap: space.xs },
  lines: { gap: space.xxs },
});
