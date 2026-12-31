import React, { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { spring, timing, useMotion } from './motion';
import { Txt } from './Text';
import { color, radius } from './tokens';

export interface CountBadgeProps {
  value: number | string;
  /** `inverse` for use on an accent surface (white pill, accent text). */
  appearance?: 'accent' | 'inverse' | 'neutral';
  accessibilityLabel?: string;
}

/** Small counter pill. Bumps once (up in 90 ms, springs back) when the value changes. */
export function CountBadge({ value, appearance = 'accent', accessibilityLabel }: CountBadgeProps) {
  const { reduced } = useMotion();
  const scale = useSharedValue(1);
  const previous = useRef(value);

  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    if (reduced) return;
    scale.set(withSequence(withTiming(1.14, timing.bumpHalf), withSpring(1, spring.pop)));
  }, [value, reduced, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const colors = palette[appearance];

  return (
    <Animated.View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      style={[styles.pill, { backgroundColor: colors.bg }, animatedStyle]}
    >
      <Txt variant="caption" weight="bold" tabular rounded color={colors.fg}>
        {value}
      </Txt>
    </Animated.View>
  );
}

const palette = {
  accent: { bg: color.accent, fg: color.onAccent },
  inverse: { bg: color.onAccent, fg: color.accentText },
  neutral: { bg: 'rgba(63,41,34,0.08)', fg: color.ink },
};

const styles = StyleSheet.create({
  pill: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
