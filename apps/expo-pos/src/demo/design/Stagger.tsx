import React, { useEffect } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { enterRise, timing, useMotion } from './motion';
import { duration } from './tokens';

/** Only the first six items are offset; later ones arrive together with the sixth. */
const MAX_STEPS = 5;

export interface EnterItemProps {
  /** Position in the group; sets the delay (45 ms per step, capped after the sixth). */
  index?: number;
  children: React.ReactNode;
  /** Layout style of the wrapper (e.g. the grid cell width). */
  style?: StyleProp<ViewStyle>;
}

/**
 * One-time entrance for an item of a group: fades in and rises 8 pt (260 ms ease-out) after a
 * short delay by index. Plays once on mount, never again on re-render. Never blocks input.
 * Reduced motion: fade only. Use for the first appearance of a screen's grid or list, never for
 * things added hundreds of times per shift.
 */
export function EnterItem({ index = 0, children, style }: EnterItemProps) {
  const { reduced } = useMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    const delay = Math.min(index, MAX_STEPS) * duration.stagger;
    progress.set(withDelay(delay, withTiming(1, reduced ? timing.fade : timing.enter)));
    // Mount only: a re-render must not replay the entrance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: reduced ? [] : [{ translateY: (1 - progress.value) * enterRise }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export interface StaggerProps {
  children: React.ReactNode;
  /** Style of the container (gap, flexDirection, flexWrap …). */
  style?: StyleProp<ViewStyle>;
  /** Style of each item wrapper (e.g. a grid cell width). */
  itemStyle?: StyleProp<ViewStyle>;
}

/** Wraps each child in an EnterItem with increasing index: a quick staggered entrance, once. */
export function Stagger({ children, style, itemStyle }: StaggerProps) {
  const items = React.Children.toArray(children);
  return (
    <View style={style}>
      {items.map((child, index) => (
        <EnterItem
          key={React.isValidElement(child) && child.key !== null ? child.key : index}
          index={index}
          style={itemStyle}
        >
          {child}
        </EnterItem>
      ))}
    </View>
  );
}
