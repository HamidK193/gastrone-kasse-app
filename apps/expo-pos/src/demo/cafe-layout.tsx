import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EnterItem, IconButton, OnSurface, Txt, avoidKeyboard, color, elevation, radius, space, useLayoutMetrics } from './design/index';
import { draftLine, gridColumns, pageEdge, quantityBadge, settingsRail, sideGap, sidePanel, sideWidth, workWidth } from './cafe-density';
import { useBrand } from './cafe-brand';
import type { Scroller } from './cafe-reveal';
import { photoUrl } from './cafe-transport';

/** Logo des Cafés in voller Form, ohne Beschnitt. Lädt es nicht, steht `fallback` da. */
export function VenueLogo({ logo, width, height, fallback = null }: { logo: string; width: number; height: number; fallback?: React.ReactNode }) {
  const [failed, fail] = useState<string>();
  return failed === logo ? fallback : (
    <Image testID="venue-logo" source={{ uri: photoUrl(logo), cache: 'force-cache' }} accessible={false} resizeMode="contain" fadeDuration={0}
      onError={() => fail(logo)} style={{ width, height }} />
  );
}

/** `neutral`: immer GastrOne, für die Übung ohne Standort. Sonst das Logo des Cafés, sobald der Kassendienst eines nennt. */
export function CafeBrand({ compact = false, neutral = false }: { compact?: boolean; neutral?: boolean }) {
  const { height } = useLayoutMetrics();
  const brand = useBrand();
  const size = compact || height < 700 ? 38 : 46;
  const own = <GastrOne compact={compact} size={size} />;
  if (!brand || neutral) return own;
  if (compact) return <VenueLogo logo={brand.logo} width={size + 6} height={size} fallback={own} />;
  return (
    <View style={look.brand}>
      <VenueLogo logo={brand.logo} width={size + 18} height={size + 6} />
      <Txt variant="title" weight="bold" style={look.shrink}>{brand.name}</Txt>
    </View>
  );
}
function GastrOne({ compact, size }: { compact: boolean; size: number }) {
  return (
    <View style={look.brand}>
      <Image source={require('../../assets/brand/gastrone-sand.png')} accessible={false} resizeMode="contain"
        style={{ width: size, height: size }} />
      {!compact ? <Txt weight="bold" style={look.wordmark}>Gastr<Txt style={look.wordmark} color={color.brand}>One</Txt></Txt> : null}
    </View>
  );
}

export function CafeEntry({ children, art = false, back, deviceBack = back, narrow = false }: {
  children: React.ReactNode; art?: boolean; back?: () => void; narrow?: boolean;
  /** Weg der Zurück-Taste am Android-Gerät, wenn er vom Knopf oben abweicht. */
  deviceBack?: () => void;
}) {
  useDeviceBack(deviceBack);
  const { width, height } = useLayoutMetrics();
  const safe = useSafeAreaInsets();
  const split = art && width >= 760;
  const short = height < 700;
  const edge = width < 360 ? 18 : width < 600 ? 26 : 48;
  // Center the small panorama a little lower, on the coffee and pastry.
  const artHeight = Math.max(80, Math.min(height * 0.24, height - 505, 310));
  const image = art ? (
    <View style={[look.art, split ? look.sideArt : {
      height: artHeight, borderRadius: 20, margin: 12, marginBottom: 0,
    }]}>
      <View style={[StyleSheet.absoluteFill, !split && { top: -Math.min((width - 24) / 4, artHeight * 0.75) }]}>
        <Image accessible={false} style={{ width: '100%', height: '100%' }} resizeMode="cover" source={require('../../assets/brand/cafe-art.jpg')} />
      </View>
    </View>
  ) : null;
  return (
    <KeyboardAvoidingView behavior={avoidKeyboard}
      style={[look.canvas, look.row, { paddingTop: safe.top, paddingLeft: safe.left, paddingRight: safe.right }]}>
      <ScrollView style={look.flex} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: safe.bottom }}>
        {split ? null : image}
        {back ? (
          <View style={{ paddingHorizontal: edge - 8, paddingTop: space.sm, alignItems: 'flex-start' }}>
            <IconButton icon="arrow-left" variant="secondary" accessibilityLabel="Zurück" onPress={back} />
          </View>
        ) : null}
        <View style={{ flexGrow: 1, justifyContent: art && !split ? 'flex-start' : 'center', paddingHorizontal: edge,
          paddingTop: short ? space.sm : art || !narrow ? space.xl : space.xs, paddingBottom: short ? space.sm : space.xl }}>
          <EnterItem style={[look.entry, { gap: short ? space.sm : space.xl, maxWidth: art ? 390 : narrow ? 354 : 856 }]}>
            {children}
          </EnterItem>
        </View>
      </ScrollView>
      {split ? image : null}
    </KeyboardAvoidingView>
  );
}

/** „Zurück“ am Android-Gerät geht denselben Weg wie der Knopf oben. Ohne diesen Knopf schließt es wie bisher die App. */
export function useDeviceBack(onBack?: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'android' || !onBack) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => back.remove();
  }, [onBack]);
}

type PageProps = {
  title: string; caption: string; onBack?: () => void; status: React.ReactNode;
  notice?: React.ReactNode;
  /** Störung über die ganze Breite unter dem Inhalt. */
  alert?: React.ReactNode;
  /** Schwebt über dem unteren Rand des Inhalts, damit beim Erscheinen und Verschwinden nichts verrutscht. */
  confirmation?: React.ReactNode;
  /** Navigation der Kasse: am Handy und am iPad hoch unten, darüber links in voller Höhe. */
  tabs: React.ReactNode; nav?: React.ReactNode;
  /** Offene Vorgänge. Sie gehören zu keiner Leiste und stehen deshalb in jeder Ansicht. */
  notices?: React.ReactNode;
  footer?: React.ReactNode;
  /** Navigation der Einstellungen links unter dem Kopf, statt der Navigation der Kasse. */
  rail?: React.ReactNode;
  /** Lange Liste mit eigenem Rollbereich anstelle von `children`. Erhält den seitlichen Abstand. */
  list?: (inset: ViewStyle) => React.ReactNode;
  /** Bleibt unter der Seitenspalte stehen, wenn sie neben dem Inhalt liegt. */
  sideFooter?: React.ReactNode;
  /** Kurze Seitenspalte ohne Bestellung: nur so hoch wie ihr Inhalt, eine Karte darin geht in ihr auf. */
  sideFit?: boolean;
  /** Mit jedem neuen Wert springt der Inhalt nach oben. */
  toTop?: number;
  /** Verweis auf den Rollbereich der Seitenspalte, ohne sie auf den des Inhalts. */
  scroller?: React.RefObject<Scroller | null>;
  /** Mit jedem neuen Wert beginnt die Seitenspalte wieder oben. */
  sideKey?: string;
  tools?: React.ReactNode; scrollKey?: string; side?: React.ReactNode; children?: React.ReactNode;
  /** Übersichten beginnen direkt unter dem Kopf und bestimmen ihre Abstände selbst. */
  dense?: boolean;
  /** Übung ohne Standort: im Kopf steht GastrOne und nicht das Logo des zuletzt angemeldeten Cafés. */
  neutral?: boolean;
};

export function CafePage({
  title, caption, status, onBack, notice, alert, confirmation, tabs, nav, notices, rail, footer, tools, list, scrollKey, toTop, scroller, side, sideKey, sideFooter, sideFit, children, dense, neutral,
}: PageProps) {
  const safe = useSafeAreaInsets();
  const { width } = useLayoutMetrics();
  const own = useRef<Scroller>(null);
  const column = sideWidth(width, !!rail);
  const split = !!side && column > 0;
  const scroll = split ? own : scroller ?? own;
  useEffect(() => { if (toTop) scroll.current?.scrollTo({ y: 0, animated: false }); }, [toTop, scroll]);
  useDeviceBack(onBack);
  const edge = rail ? space.md : pageEdge(width, { nav: !!nav, split });
  // Den Geräterand links hält die Navigation, sobald sie dort steht.
  const inset = { paddingLeft: edge + (nav ? 0 : safe.left), paddingRight: safe.right + edge };
  const main = { paddingLeft: rail ? edge : inset.paddingLeft, paddingRight: split ? edge : inset.paddingRight };
  // Ohne Leiste unten hält der unterste Teil selbst Abstand zum Geräterand.
  const bottom = tabs ? 0 : safe.bottom;
  // Die Fläche der Seitenspalte schwebt. Ihr Abstand unten reicht auch über den Balken am Geräterand.
  const gap = sideGap(width);
  const afloat = { paddingTop: gap, paddingRight: gap + safe.right, paddingBottom: Math.max(gap, footer ? 0 : bottom) };
  const end = { paddingBottom: space.xl + (footer ? 0 : bottom) };
  // Neben der Navigation der Einstellungen steht die Leiste genau unter dem Inhalt, „Speichern“ also an dessen rechter Kante.
  const beneath = { paddingLeft: safe.left + settingsRail.width + edge, paddingRight: split ? afloat.paddingRight : inset.paddingRight };
  // Neben einer Spalte bleibt die Bestätigung über der Liste und verdeckt nie die Knöpfe der Seitenspalte.
  const beside = split || !!rail;
  const floating = confirmation ? (
    <View pointerEvents="box-none" style={[look.confirmation, beside ? main : inset, { bottom: space.xs + (footer ? 0 : bottom) }]}>{confirmation}</View>
  ) : null;
  return (
    <View style={[look.canvas, look.row]}>
      {nav}
      <KeyboardAvoidingView behavior={avoidKeyboard} style={look.flex}>
        <View style={[look.header, inset, { paddingTop: safe.top + space.xs }]}>
          {onBack ? <IconButton icon="arrow-left" variant="secondary" onPress={onBack} accessibilityLabel="Zurück" />
            : nav ? null : <CafeBrand compact neutral={neutral} />}
          <View style={look.flex}>
            <Txt variant={width >= 700 ? 'title' : 'headline'} weight="bold" accessibilityRole="header">{title}</Txt>
            <Txt variant="caption" tone="secondary">{caption}</Txt>
          </View>
          {status}
        </View>
        {notice ? <View style={[inset, { paddingTop: space.xs }]}>{notice}</View> : null}
        <View style={[look.flex, look.row]}>
          {rail ? <View style={[look.rail, { width: safe.left + settingsRail.width, paddingLeft: safe.left + space.sm, paddingBottom: space.sm + bottom }]}>{rail}</View> : null}
          <View style={look.flex}>
            {tools ? (
              <View style={[main, { paddingTop: space.xxs }]}>
                <View style={look.work}>{tools}</View>
              </View>
            ) : null}
            {list ? list({ ...main, ...end }) : (
              <ScrollView key={scrollKey} ref={scroll} style={look.flex} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
                contentContainerStyle={[look.pageBody, main, end, (dense || !!tools) && { paddingTop: space.xxs }]}>
                <EnterItem style={[look.work, dense && { gap: 0 }]}>{children}{split ? null : side}</EnterItem>
              </ScrollView>
            )}
            {beside ? floating : null}
          </View>
          {split ? (
            <View style={[look.side, { width: column + safe.right }, afloat]}>
              {/* Außen der Schatten, innen der Beschnitt: Gedrückte Zeilen laufen nicht über die runden Ecken. */}
              <View testID="side-panel" style={[look.panel, sideFit ? look.fit : null]}>
                <View style={[look.panelClip, sideFit ? look.fit : null]}>
                  <OnSurface as={sideFit ? 'plain' : 'flat'}>
                    <ScrollView key={sideKey} ref={scroller} style={[look.flex, sideFit ? look.fit : null]} keyboardShouldPersistTaps="handled" contentContainerStyle={[look.panelBody, sideFit ? look.fitBody : null]}>
                      <EnterItem style={look.work}>{side}</EnterItem>
                    </ScrollView>
                    {sideFooter ? <View style={look.panelFooter}>{sideFooter}</View> : null}
                  </OnSurface>
                </View>
              </View>
            </View>
          ) : null}
          {beside ? null : floating}
        </View>
        {alert ? <View style={[look.alert, inset, { paddingBottom: space.sm + (footer ? 0 : bottom) }]}>{alert}</View> : null}
        {footer ? <View testID="page-footer" style={[look.footer, rail ? beneath : inset, { paddingBottom: space.xs + bottom }]}><View style={rail ? look.work : look.footerBody}>{footer}</View></View> : null}
        {tabs}
        {notices}
      </KeyboardAvoidingView>
    </View>
  );
}

export const look = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: '#FCF7EF' },
  flex: { flex: 1, minWidth: 0, minHeight: 0 },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  stack: { gap: space.md },
  center: { gap: space.sm, alignItems: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  shrink: { flexShrink: 1 },
  wordmark: { fontSize: 28, lineHeight: 36, letterSpacing: -1.2 },
  art: { borderRadius: 26, overflow: 'hidden', backgroundColor: color.surfaceSunken },
  sideArt: { width: '48%', marginVertical: 20, marginRight: 20 },
  entry: { width: '100%', alignSelf: 'center', gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.xs,
    backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.hairline },
  pageBody: { flexGrow: 1, paddingTop: space.sm, paddingBottom: space.xl },
  work: { gap: space.sm, width: '100%', alignSelf: 'center', maxWidth: workWidth },
  rail: { paddingRight: space.sm, paddingTop: space.sm, gap: space.xxs, backgroundColor: color.surface,
    borderRightWidth: 1, borderRightColor: color.hairline },
  side: { flexGrow: 0, flexShrink: 0 },
  panel: { flex: 1, minHeight: 0, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.raised },
  panelClip: { flex: 1, minHeight: 0, borderRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden' },
  panelBody: { flexGrow: 1, padding: sidePanel.padding, paddingBottom: space.xl },
  panelFooter: { padding: sidePanel.footer, borderTopWidth: 1, borderTopColor: draftLine },
  // Kurze Spalte: so hoch wie ihr Inhalt, höchstens wie die Spalte, dann rollt sie.
  fit: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  fitBody: { paddingBottom: sidePanel.padding },
  /** Gewählter Artikel oder Ordner: ein Rahmen, die Fläche bleibt weiß. */
  picked: { boxShadow: `0 0 0 2px ${color.accent}` },
  badge: { minWidth: quantityBadge.height, minHeight: quantityBadge.height, alignItems: 'center', justifyContent: 'center', paddingHorizontal: quantityBadge.paddingHorizontal,
    borderRadius: radius.full, backgroundColor: color.accent },
  confirmation: { position: 'absolute', left: 0, right: 0 },
  alert: { backgroundColor: color.critical, paddingTop: space.sm },
  footer: { backgroundColor: color.surface, paddingVertical: space.xs, ...elevation.bar },
  footerBody: { width: '100%', alignSelf: 'center', maxWidth: 680 },
});

/** Menge am Feld eines Artikels oder Ordners. Sie ist höher als der Preis daneben, macht das Feld aber nicht höher. */
export function QuantityBadge({ quantity, font }: { quantity: number; font: { fontSize: number; lineHeight: number } }) {
  return (
    <View style={[look.badge, { marginVertical: Math.min(0, (font.lineHeight - quantityBadge.height) / 2) }]}>
      <Txt variant="caption" weight="bold" tabular color={color.onAccent} style={font}>{quantity}×</Txt>
    </View>
  );
}

// Fixed tracks keep the last tile the same width when a filter removes its neighbours.
export function CafeGrid({ children, min = 160, gap = 12, sidebar = false, maxWidth, columns: fixed }: {
  children: React.ReactNode; min?: number; gap?: number; sidebar?: boolean; maxWidth?: number;
  /** Spaltenzahl, wenn die Ansicht sie selbst berechnet. */
  columns?: number;
}) {
  const { width = 390, fontScale = 1 } = useLayoutMetrics();
  const columns = fixed ?? gridColumns({ width, fontScale, min, gap, sidebar, maxWidth });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
      {React.Children.toArray(children).map((child, index) => (
        <View key={React.isValidElement(child) ? child.key : index} style={{ width: `${100 / columns}%`, padding: gap / 2 }}>
          {child}
        </View>
      ))}
    </View>
  );
}
