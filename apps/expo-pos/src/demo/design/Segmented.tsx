import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from './haptics';
import { spring, timing, useMotion } from './motion';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { color, elevation, innerRadius, radius } from './tokens';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  accessibilityLabel?: string;
}

export interface SegmentedProps<T extends string = string> {
  /** Plain strings (value = label) or `{ value, label }`. 2 to 5 options. */
  options: readonly (T | SegmentOption<T>)[];
  value: T;
  onChange: (value: T) => void;
  /** Describes the group for screen readers, e.g. "Bereich". */
  accessibilityLabel?: string;
  disabled?: boolean;
  /**
   * md 44pt with equal widths (default). sm 32pt with 13pt labels, 44pt hit area and widths that
   * follow the labels, so a long option stays whole next to short ones.
   */
  size?: 'md' | 'sm';
  /**
   * md with widths that follow the labels, one line each. For long single words, which equal widths
   * would break in the middle on a small phone. The whole 44pt track takes the tap.
   */
  fit?: boolean;
}

const PAD = 3;
const TRACK_RADIUS = radius.md;
const SMALL_RADIUS = radius.sm + 2;

function normalize<T extends string>(option: T | SegmentOption<T>): SegmentOption<T> {
  return typeof option === 'string' ? { value: option, label: option } : option;
}

/** Segmented control with a springing selection thumb (340 ms, 0.78). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  disabled,
  size = 'md',
  fit = false,
}: SegmentedProps<T>) {
  const items = options.map(normalize);
  const small = size === 'sm';
  const whole = fit && !small;
  const current = items.find(item => item.value === value) ?? items[0];
  // Measured per segment: widths may differ (sm, fit) and change with the device font.
  const [frames, setFrames] = useState<Record<string, { x: number; width: number }>>({});
  const frame = current && frames[current.value];
  const left = frame?.x ?? 0;
  const segment = frame?.width ?? 0;
  const { reduced } = useMotion();
  const offset = useSharedValue(0);
  const thumbWidth = useSharedValue(0);
  const visible = useSharedValue(0);

  useEffect(() => {
    if (segment === 0) return;
    if (visible.get() === 0 || reduced) {
      offset.set(left);
      thumbWidth.set(segment);
      visible.set(withTiming(1, timing.fade));
    } else {
      offset.set(withSpring(left, spring.segment));
      thumbWidth.set(withSpring(segment, spring.segment));
    }
  }, [left, segment, reduced, offset, thumbWidth, visible]);

  const thumbStyle = useAnimatedStyle(() => ({
    opacity: visible.value,
    width: thumbWidth.value,
    transform: [{ translateX: offset.value }],
  }));

  const measure = (key: string) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setFrames(known => known[key]?.x === x && known[key]?.width === width ? known : { ...known, [key]: { x, width } });
  };

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, small ? styles.smallTrack : null, disabled ? styles.disabled : null]}
    >
      {segment > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.thumb, small ? styles.smallThumb : null, thumbStyle]} />
      ) : null}
      {items.map(item => {
        const selected = item.value === value;
        return (
          <PressableScale
            key={item.value}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityLabel={item.accessibilityLabel ?? item.label}
            accessibilityState={{ selected, disabled: !!disabled }}
            aria-selected={selected}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(item.value);
            }}
            onLayout={measure(item.value)}
            hitSlop={small ? { top: 6, bottom: 6 } : undefined}
            style={[styles.item, small ? styles.smallItem : whole ? styles.wholeItem : styles.equalItem]}
          >
            <Txt
              variant={small ? 'caption' : 'callout'}
              weight={selected ? 'semibold' : 'regular'}
              tone={selected ? 'primary' : 'secondary'}
              align="center"
              numberOfLines={whole ? 1 : 2}
              adjustsFontSizeToFit={whole}
            >
              {item.label}
            </Txt>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: TRACK_RADIUS,
    borderCurve: 'continuous',
    backgroundColor: color.surfaceSunken,
    boxShadow: 'inset 0 1px 2px rgba(63,41,34,0.06)',
  },
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: 0,
    borderRadius: innerRadius(TRACK_RADIUS, PAD),
    borderCurve: 'continuous',
    backgroundColor: color.surface,
    ...elevation.raised,
  },
  item: { minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  equalItem: { flex: 1, minHeight: 38, paddingHorizontal: 8, paddingVertical: 6 },
  smallTrack: { padding: 2, borderRadius: SMALL_RADIUS },
  smallThumb: { top: 2, bottom: 2, borderRadius: innerRadius(SMALL_RADIUS, 2) },
  // Widths by label never go with `flex: 1`: next to it, iOS and Android read `flexBasis: 'auto'` as 0 and the widths stay equal.
  smallItem: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 28, paddingHorizontal: 6, paddingVertical: 3 },
  // Reaches over the track padding, so the target is 44pt high while track and thumb keep their size.
  wholeItem: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minHeight: 38 + 2 * PAD,
    marginVertical: -PAD,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  disabled: { opacity: 0.4 },
});
