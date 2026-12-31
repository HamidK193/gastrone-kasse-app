// Reanimated configs for the motion table of the guideline. Only transform and opacity move.
// Never start from scale(0), never ease-in, exits are faster than entries.
import { Easing, useReducedMotion, WithSpringConfig, WithTimingConfig } from 'react-native-reanimated';
import { duration } from './tokens';

/** cubic-bezier(0.23, 1, 0.32, 1): a strong ease-out used for every timed movement. */
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
/** cubic-bezier(0.77, 0, 0.175, 1): for things that move from one place to another on screen. */
export const easeInOut = Easing.bezier(0.77, 0, 0.175, 1);
/** cubic-bezier(0.33, 1, 0.68, 1): rolling digits. */
export const easeRoll = Easing.bezier(0.33, 1, 0.68, 1);

export const timing = {
  pressIn: { duration: duration.pressIn, easing: easeOut },
  select: { duration: duration.select, easing: easeOut },
  sheetOut: { duration: duration.sheetOut, easing: easeOut },
  toastIn: { duration: duration.toastIn, easing: easeOut },
  toastOut: { duration: duration.toastOut, easing: easeOut },
  bumpHalf: { duration: duration.bump / 2, easing: easeOut },
  check: { duration: duration.check, easing: easeOut },
  fade: { duration: duration.fade, easing: easeOut },
  focus: { duration: duration.focus, easing: easeOut },
  roll: { duration: duration.roll, easing: easeRoll },
  enter: { duration: duration.enter, easing: easeOut },
} satisfies Record<string, WithTimingConfig>;

export const spring = {
  /** Release after press: back to scale 1. */
  pressOut: { duration: duration.pressOut, dampingRatio: 0.8 },
  /** Sliding thumb of the segmented control: arrives with a hint of life, no wobble. */
  segment: { duration: duration.segment, dampingRatio: 0.78 },
  /** Sheet entry: no strong overshoot. */
  sheetIn: { duration: duration.sheetIn, dampingRatio: 0.9 },
  /** Counter bump, check mark landing, PIN dot fill: small physical objects. */
  pop: { duration: 300, dampingRatio: 0.55 },
  /** Default settle without overshoot (toggles, marks). */
  settle: { duration: 280, dampingRatio: 1 },
} satisfies Record<string, WithSpringConfig>;

/** Scale value an entering element starts from (with opacity 0). */
export const enterScale = 0.94;
/** Distance in pt an entering list item rises from. */
export const enterRise = 8;

/**
 * Motion switch for components. With "Reduce Motion" scale, translation, rolls and shake are
 * dropped; fades remain. Reanimated reads the system setting once at app start.
 */
export function useMotion() {
  const reduced = useReducedMotion();
  return { reduced };
}
