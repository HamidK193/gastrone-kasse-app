import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Icon } from './Icon';
import { easeOut, spring, timing, useMotion } from './motion';
import { color, duration, Tone, tone as tones } from './tokens';

export interface SuccessCheckProps {
  /** Diameter in pt. Default 64. */
  size?: number;
  /** Default `positive`. */
  tone?: Tone;
  /** `solid` (default): filled circle, white check. `soft`: tinted circle, coloured check. */
  appearance?: 'solid' | 'soft';
  /** Ring that widens and fades once after the check lands (secondary motion). Default true. */
  ring?: boolean;
  /** Explicit colours, e.g. for a dark surface: `{ fill, mark }`. */
  colors?: { fill: string; mark: string };
  /** Change the key to play the animation again (one movement per event). */
  playKey?: string | number;
  /** Announced once, e.g. "Gesendet". */
  accessibilityLabel?: string;
}

/**
 * Success mark. The circle pops in (spring from 0.7 with fade), the check draws from left to right
 * (280 ms, starts 90 ms later) and a thin ring widens to 1.4 and fades. The drawing is a cover that
 * slides away (transform only), so it runs on every platform. Reduced motion: fades only.
 */
export function SuccessCheck({
  size = 64,
  tone = 'positive',
  appearance = 'solid',
  ring = true,
  colors,
  playKey,
  accessibilityLabel,
}: SuccessCheckProps) {
  const { reduced } = useMotion();
  const circle = useSharedValue(0);
  const reveal = useSharedValue(0);
  const pulse = useSharedValue(0);
  const set = tones[tone];
  const fill = colors?.fill ?? (appearance === 'solid' ? set.fg : set.bg);
  const mark = colors?.mark ?? (appearance === 'solid' ? color.onAccent : set.fg);
  const glyph = Math.round(size * 0.52);
  const stroke = size >= 40 ? 2.75 : 3;

  useEffect(() => {
    circle.set(0);
    reveal.set(0);
    pulse.set(0);
    if (reduced) {
      circle.set(withTiming(1, timing.fade));
      reveal.set(withTiming(1, timing.fade));
      return;
    }
    circle.set(withSpring(1, spring.pop));
    reveal.set(withDelay(90, withTiming(1, timing.check)));
    if (ring) pulse.set(withDelay(duration.check, withTiming(1, { duration: 420, easing: easeOut })));
  }, [playKey, reduced, ring, circle, reveal, pulse]);

  const circleStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, circle.value * 1.6),
    transform: reduced ? [] : [{ scale: 0.7 + 0.3 * circle.value }],
  }));
  const coverStyle = useAnimatedStyle(() =>
    reduced ? { opacity: 1 - reveal.value } : { transform: [{ translateX: reveal.value * glyph }] },
  );
  const ringStyle = useAnimatedStyle(() => ({
    opacity: pulse.value === 0 ? 0 : 0.45 * (1 - pulse.value),
    transform: [{ scale: 1 + 0.4 * pulse.value }],
  }));

  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityLiveRegion={accessibilityLabel ? 'polite' : 'none'}
      style={[styles.frame, { width: size, height: size }]}
    >
      {ring ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: size / 2, borderWidth: 2, borderColor: fill },
            ringStyle,
          ]}
        />
      ) : null}
      <Animated.View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: fill },
          appearance === 'solid' && !colors ? styles.solidDepth : null,
          circleStyle,
        ]}
      >
        <View style={[styles.glyph, { width: glyph, height: glyph }]}>
          <Icon name="check" size={glyph} color={mark} strokeWidth={stroke} />
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fill }, coverStyle]} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  circle: { alignItems: 'center', justifyContent: 'center' },
  solidDepth: {
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), 0 6px 16px -6px rgba(20,60,36,0.45)',
  },
  glyph: { overflow: 'hidden' },
});
