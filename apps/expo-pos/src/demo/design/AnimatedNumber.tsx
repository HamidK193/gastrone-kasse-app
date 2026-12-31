import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { timing, useMotion } from './motion';
import { resolveTextStyle, TextLook } from './text-style';

export interface AnimatedNumberProps extends TextLook {
  /** The number. Its change direction decides whether digits rise (more) or fall (less). */
  value: number;
  /** Turns the number into text, e.g. `formatCents`. Default `String`. */
  format?: (value: number) => string;
  /** Spoken text. Default: the formatted value. */
  accessibilityLabel?: string;
  /** Text styles go to the glyphs, layout styles (margin, alignSelf …) to the row. */
  style?: StyleProp<TextStyle>;
  testID?: string;
}

const glyphKeys = new Set([
  'color',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'textAlign',
]);

function splitStyle(style: StyleProp<TextStyle>) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const glyph: Record<string, unknown> = {};
  const row: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) (glyphKeys.has(key) ? glyph : row)[key] = value;
  return { glyph: glyph as TextStyle, row: row as ViewStyle };
}

/**
 * Number that rolls only the digits that changed: the old digit leaves upward and the new one comes
 * up from below when the value grows (downward when it shrinks), 320 ms, interruptible. Digits are
 * matched from the right, so ones replace ones. Tabular numerals always. Reduced motion: the
 * changed digits cross-fade in place. Screen readers get the whole value once.
 */
export function AnimatedNumber({
  value,
  format = String,
  accessibilityLabel,
  style,
  testID,
  ...look
}: AnimatedNumberProps) {
  const text = format(value);
  const [state, setState] = useState({ value, direction: 1, generation: 0 });
  if (state.value !== value) {
    setState({ value, direction: value > state.value ? 1 : -1, generation: state.generation + 1 });
  }
  const { glyph, row } = splitStyle(style);
  const textStyle = [...resolveTextStyle({ ...look, tabular: true }), glyph];
  const flatText = StyleSheet.flatten(textStyle);
  const travel = Math.round((flatText?.fontSize ?? 17) * 0.62);
  const chars = Array.from(text);
  const justify =
    look.align === 'right' ? 'flex-end' : look.align === 'center' ? 'center' : 'flex-start';

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? text}
      style={[styles.row, { justifyContent: justify }, row]}
    >
      {chars.map((char, index) => (
        <RollingGlyph
          key={`d${chars.length - 1 - index}`}
          char={char}
          direction={state.direction}
          enterOnMount={state.generation > 0}
          travel={travel}
          textStyle={textStyle}
        />
      ))}
    </View>
  );
}

interface RollingGlyphProps {
  char: string;
  direction: number;
  enterOnMount: boolean;
  travel: number;
  textStyle: StyleProp<TextStyle>;
}

function RollingGlyph({ char, direction, enterOnMount, travel, textStyle }: RollingGlyphProps) {
  const { reduced } = useMotion();
  const [roll, setRoll] = useState(() => ({
    char,
    previous: enterOnMount ? '' : (null as string | null),
    run: enterOnMount ? 1 : 0,
    direction,
  }));
  if (roll.char !== char) {
    setRoll({ char, previous: roll.char, run: roll.run + 1, direction });
  }
  const progress = useSharedValue(roll.run > 0 ? 0 : 1);

  useEffect(() => {
    if (roll.run === 0) return;
    progress.set(0);
    progress.set(withTiming(1, timing.roll));
  }, [roll.run, progress]);

  const distance = reduced ? 0 : travel * roll.direction;
  const incoming = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.4),
    transform: [{ translateY: (1 - progress.value) * distance }],
  }));
  const outgoing = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - progress.value / 0.7),
    transform: [{ translateY: -progress.value * distance }],
  }));

  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.Text style={[textStyle, incoming]}>{roll.char}</Animated.Text>
      {roll.previous ? (
        <Animated.Text style={[textStyle, styles.outgoing, outgoing]}>{roll.previous}</Animated.Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline' },
  outgoing: { position: 'absolute', left: 0, top: 0 },
});
