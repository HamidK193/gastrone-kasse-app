import React, { useEffect, useState } from 'react';
import { DimensionValue, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useMotion } from './motion';
import { color, duration, radius } from './tokens';

export interface ShimmerProps {
  /** Default '100%'. */
  width?: DimensionValue;
  /** Default 16 (one line of callout text). */
  height?: number;
  /** Default `radius.sm`; use `radius.full` for avatars and pills. */
  cornerRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Placeholder block for content that is on its way (shown only after ~1 s of waiting, in the size
 * of the result). A soft highlight sweeps across in 1.3 s, linear. Reduced motion: a slow pulse of
 * opacity instead of the sweep, because a frozen placeholder looks like a hang.
 */
export function Shimmer({ width = '100%', height = 16, cornerRadius = radius.sm, style }: ShimmerProps) {
  const { reduced } = useMotion();
  const [measured, setMeasured] = useState(0);
  const sweep = useSharedValue(0);

  useEffect(() => {
    sweep.set(0);
    sweep.set(
      withRepeat(
        withTiming(1, { duration: duration.shimmer * (reduced ? 1.2 : 1), easing: Easing.linear }),
        -1,
        reduced,
      ),
    );
    return () => cancelAnimation(sweep);
  }, [reduced, sweep]);

  const band = Math.max(60, measured * 0.45);
  const highlight = useAnimatedStyle(() =>
    reduced
      ? { opacity: 0.35 + 0.4 * sweep.value }
      : { transform: [{ translateX: -band + sweep.value * (measured + band * 2) }] },
  );
  const onLayout = (event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.block, { width, height, borderRadius: cornerRadius }, style]}
    >
      {measured > 0 ? (
        <Animated.View
          style={[
            styles.band,
            reduced ? StyleSheet.absoluteFill : { width: band },
            reduced ? styles.pulse : styles.gradient,
            highlight,
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { overflow: 'hidden', backgroundColor: color.surfaceSunken, borderCurve: 'continuous' },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  // Soft edges from a wide blurred shadow on a transparent band: no gradient image needed.
  gradient: { backgroundColor: 'rgba(255,255,255,0.55)', boxShadow: '0 0 24px 18px rgba(255,255,255,0.55)' },
  pulse: { backgroundColor: 'rgba(255,255,255,0.6)' },
});
