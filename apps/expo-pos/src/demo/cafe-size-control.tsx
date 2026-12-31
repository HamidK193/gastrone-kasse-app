import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent, type GestureResponderEvent, type KeyDownEvent, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Button, Chip, IconButton, PressableScale, Txt, color, elevation, focusRing, haptic, radius, space, spring, useLayoutMetrics, useMotion } from './design/index';
import { sizeLevels, standardSize, tabletWidth, touchTarget, type SizeLevel, type SizeView } from './cafe-density';
import { setPictures, setSize, usePictures, useSize } from './cafe-size';

const names: Record<SizeView, string> = { tables: 'Größe der Tische', tasks: 'Größe der Aufgaben', station: 'Größe der Bons', catalog: 'Größe der Artikel' };
const last = sizeLevels.length;

function change(view: SizeView, level: number) {
  if (setSize(view, level)) haptic.select();
}

/** Ein Feld als Symbol. Der Baukasten kennt keines für „kleiner“ und „größer“. */
const Glyph = ({ size, ink = color.ink }: { size: number; ink?: string }) => (
  <View style={{ width: size, height: Math.round(size * 0.8), borderRadius: size > 14 ? 5 : 3, borderCurve: 'continuous', borderWidth: 2, borderColor: ink }} />
);

/** Öffnet und schließt die Leiste. In einer Bedienzeile 32 hoch wie die Segmentleiste daneben, im Kopf ohne Fläche. */
function SizeButton({ view, open, header, onPress }: { view: SizeView; open: boolean; header?: boolean; onPress: () => void }) {
  const ink = open ? color.accentText : color.inkSecondary;
  return (
    <PressableScale testID="cafe-size-button" accessibilityRole="button" accessibilityLabel={names[view] + ' einstellen'}
      accessibilityState={{ expanded: open }} aria-expanded={open} hitSlop={header ? undefined : { top: 6, bottom: 6 }} onPress={onPress}
      style={({ pressed }) => [styles.opener, header ? styles.header : styles.tool,
        open ? styles.active : pressed ? styles.pressed : null]}>
      <Glyph size={9} ink={ink} />
      <Glyph size={16} ink={ink} />
    </PressableScale>
  );
}

/** Regler mit fünf Rasten. Ziehen, Antippen, Pfeiltasten und Wischen beim Vorlesen führen zur selben Stufe. */
export function SizeSlider({ label, level, onChange }: { label: string; level: SizeLevel; onChange: (level: number) => void }) {
  const [width, setWidth] = useState(0);
  const [held, hold] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const { reduced } = useMotion();
  const left = useRef(0);
  const placed = useRef(false);
  const offset = useSharedValue(0);
  const range = Math.max(1, width - thumb);
  const target = range * (level - 1) / (last - 1);
  useEffect(() => {
    if (!width) return;
    offset.set(placed.current && !reduced ? withSpring(target, spring.settle) : target);
    placed.current = true;
  }, [offset, reduced, target, width]);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  // `locationX` gilt nur beim Aufsetzen sicher für die Leiste, danach zählt der Weg auf der Seite.
  const follow = ({ nativeEvent }: GestureResponderEvent) => {
    if (width) onChange(Math.round((nativeEvent.pageX - left.current - thumb / 2) / range * (last - 1)) + 1);
  };
  const keys: Record<string, number> = { ArrowRight: level + 1, ArrowUp: level + 1, ArrowLeft: level - 1, ArrowDown: level - 1, Home: 1, End: last };
  return (
    <View testID="cafe-size-slider" style={[styles.slider, keyboard && !held ? focusRing : styles.quiet]} pointerEvents="box-only" accessible tabIndex={0}
      onFocus={() => setKeyboard(true)} onBlur={() => setKeyboard(false)}
      accessibilityRole="adjustable" accessibilityLabel={label}
      aria-valuemin={1} aria-valuemax={last} aria-valuenow={level} aria-valuetext={`Stufe ${level} von ${last}`}
      accessibilityActions={[{ name: 'increment', label: 'Größer' }, { name: 'decrement', label: 'Kleiner' }]}
      onAccessibilityAction={({ nativeEvent }: AccessibilityActionEvent) => {
        onChange(nativeEvent.actionName === 'increment' ? level + 1 : level - 1);
      }}
      onKeyDown={(event: KeyDownEvent) => {
        const next = keys[event.nativeEvent.key];
        if (next === undefined) return;
        event.preventDefault();
        onChange(next);
      }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={event => {
        left.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
        hold(true);
        follow(event);
      }}
      onResponderMove={follow} onResponderRelease={() => hold(false)} onResponderTerminate={() => hold(false)}>
      <View style={styles.line} />
      <View style={styles.stops}>
        {sizeLevels.map(value => <View key={value} style={styles.stop} />)}
      </View>
      {width ? <Animated.View style={[styles.thumb, held ? styles.held : null, moved]} /> : null}
    </View>
  );
}

/** Am Handy steht der Regler in einer eigenen Zeile über die ganze Breite, sonst liegen die Rasten zu eng für den Finger. */
function SizeBar({ view, level, photos, close }: { view: SizeView; level: SizeLevel; close: () => void;
  /** Schalter „Bilder“. Ohne Angabe gibt es keinen. */
  photos?: boolean;
}) {
  const { width = 390 } = useLayoutMetrics();
  const phone = width < tabletWidth;
  const step = (by: 1 | -1, size: number) => {
    const end = by < 0 ? level === 1 : level === last;
    return (
      <PressableScale accessibilityRole="button" accessibilityLabel={by < 0 ? 'Kleiner' : 'Größer'} disabled={end} style={styles.step}
        onPress={() => change(view, level + by)}>
        <Glyph size={size} ink={end ? color.inkTertiary : color.ink} />
      </PressableScale>
    );
  };
  const name = <Txt variant="callout" tone="secondary" style={phone ? styles.name : null}>{names[view]}</Txt>;
  const end = (
    <View style={styles.end}>
      {phone ? name : null}
      {photos === undefined ? null : (
        <Chip testID="size-photos" role="checkbox" size="sm" label="Bilder" selected={photos} onPress={() => setPictures(!photos)} />
      )}
      <Button title="Standard" size="sm" variant="quiet" disabled={level === standardSize[view]} onPress={() => change(view, standardSize[view])} />
      <IconButton icon="x" accessibilityLabel="Größe schließen" iconColor={color.inkSecondary} onPress={close} />
    </View>
  );
  return (
    <View testID="cafe-size-bar" style={phone ? null : styles.bar}>
      {phone ? end : name}
      <View style={phone ? styles.end : styles.control}>
        {step(-1, 13)}
        <SizeSlider label={names[view]} level={level} onChange={next => change(view, next)} />
        {step(1, 24)}
      </View>
      {phone ? null : end}
    </View>
  );
}

/**
 * Gewählte Stufe einer Ansicht mit Knopf und Leiste. Die Leiste gehört in den Fuß: Dort bleibt sie unter dem
 * Finger stehen, während die Ansicht darüber wächst, und liegt außerhalb des Rollbereichs.
 * Ohne `enabled` gilt der Standard, weil dann niemand zurückstellen könnte. `pictured`: Es gibt Artikelfotos. Dann steht in der
 * Leiste auch der Schalter „Bilder“, und `photos` sagt, ob sie zu zeigen sind.
 */
export function useSizeControl(view: SizeView, { enabled, header, pictured = false }: { enabled: boolean; header?: boolean; pictured?: boolean }) {
  const chosen = useSize(view);
  const pictures = usePictures();
  const [open, setOpen] = useState(false);
  if (!enabled) return { level: standardSize[view], open: false, photos: false, button: null, bar: null };
  return {
    level: chosen, open, photos: pictured && pictures,
    button: <SizeButton view={view} open={open} header={header} onPress={() => setOpen(!open)} />,
    bar: open ? <SizeBar view={view} level={chosen} photos={pictured ? pictures : undefined} close={() => setOpen(false)} /> : null,
  };
}

const thumb = 26;
const styles = StyleSheet.create({
  opener: { width: touchTarget, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3, borderCurve: 'continuous' },
  tool: { height: 32, paddingBottom: 9, borderRadius: radius.sm + 2, backgroundColor: color.surface, ...elevation.resting },
  header: { height: touchTarget, paddingBottom: 15, borderRadius: radius.full },
  active: { backgroundColor: color.accentSoft },
  pressed: { backgroundColor: color.surfacePressed },
  bar: { flexDirection: 'row', alignItems: 'center', columnGap: space.xs },
  control: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1 },
  step: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  end: { flexDirection: 'row', alignItems: 'center' },
  // Im Browser gehört die Berührung der Leiste, die Seite darf dabei nicht rollen.
  slider: { flex: 1, height: touchTarget, justifyContent: 'center', borderRadius: radius.sm, cursor: 'pointer', userSelect: 'none', touchAction: 'none' } as ViewStyle,
  quiet: { outlineStyle: 'none' } as unknown as ViewStyle,
  line: { position: 'absolute', left: thumb / 2, right: thumb / 2, height: 3, borderRadius: 2, backgroundColor: color.hairlineStrong },
  stops: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: thumb / 2 - 1.5 },
  stop: { width: 3, height: 11, borderRadius: 2, backgroundColor: color.inkTertiary },
  thumb: { position: 'absolute', left: 0, width: thumb, height: thumb, borderRadius: radius.full, backgroundColor: color.accent, ...elevation.raised },
  held: { backgroundColor: color.accentPressed },
});
