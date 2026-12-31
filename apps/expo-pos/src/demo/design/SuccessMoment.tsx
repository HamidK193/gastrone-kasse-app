import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { haptic as signal } from './haptics';
import { enterRise, timing, useMotion } from './motion';
import { SuccessCheck } from './SuccessCheck';
import { Txt } from './Text';
import { space, Tone } from './tokens';

export interface SuccessMomentProps {
  /** Result in the action's words: "Bestellung gesendet", "Eingestempelt". */
  title: string;
  /** What happened, concretely, and what comes next: "3 Positionen an Küche und Bar". */
  detail?: string;
  /** Default `positive`. */
  tone?: Tone;
  /** Check diameter. Default 72; use 56 in compact sheets. */
  size?: number;
  /** Change to replay (one moment per event). */
  playKey?: string | number;
  /** Fire `haptic.success()` together with the check. Default false (most callers already do). */
  haptic?: boolean;
  /** Extra content under the text, e.g. the one follow-up Button. */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * The end of a flow: check draws in, then title and detail rise 8 pt into place (120 ms later),
 * announced once. For sheets that turn into their own confirmation and for full-screen results
 * (order sent, clocked in, plan published). Never for things done hundreds of times per shift.
 */
export function SuccessMoment({
  title,
  detail,
  tone = 'positive',
  size = 72,
  playKey,
  haptic = false,
  children,
  style,
}: SuccessMomentProps) {
  const { reduced } = useMotion();
  const text = useSharedValue(0);

  useEffect(() => {
    if (haptic) signal.success();
    text.set(0);
    text.set(withDelay(reduced ? 0 : 120, withTiming(1, timing.enter)));
  }, [playKey, haptic, reduced, text]);

  const textStyle = useAnimatedStyle(() => ({
    opacity: text.value,
    transform: reduced ? [] : [{ translateY: (1 - text.value) * enterRise }],
  }));

  return (
    <View style={[styles.wrap, style]}>
      <View
        style={styles.message}
        accessible
        accessibilityRole="summary"
        accessibilityLiveRegion="polite"
        accessibilityLabel={detail ? `${title}. ${detail}` : title}
      >
        <SuccessCheck size={size} tone={tone} playKey={playKey} />
        <Animated.View style={[styles.text, textStyle]}>
          <Txt variant="title" align="center">
            {title}
          </Txt>
          {detail ? (
            <Txt variant="callout" tone="secondary" align="center">
              {detail}
            </Txt>
          ) : null}
        </Animated.View>
      </View>
      {children ? <View style={styles.after}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  message: { alignItems: 'center', gap: space.md },
  text: { alignItems: 'center', gap: space.xxs, maxWidth: 380 },
  after: { alignSelf: 'stretch', gap: space.xs, paddingTop: space.xs },
});
