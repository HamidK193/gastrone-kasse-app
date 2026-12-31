import React from 'react';
import { StyleProp, Text, TextProps, TextStyle } from 'react-native';
import { AnimatedNumber } from './AnimatedNumber';
import { resolveTextStyle, TextLook, TextTone } from './text-style';
import { fontWeight, TextVariant } from './tokens';

export type { TextTone } from './text-style';

export interface TxtProps extends TextProps {
  /** Type style from the guideline. Default `body`. */
  variant?: TextVariant;
  /** Semantic color. Default `primary`. Ignored when `color` is set. */
  tone?: TextTone;
  /** Explicit color, e.g. a tint derived from a colored surface. */
  color?: string;
  /** Override the variant weight. */
  weight?: keyof typeof fontWeight;
  /** Tabular numerals for amounts, times, quantities and counters. */
  tabular?: boolean;
  /** Rounded system design for display numerals (clock, totals, table numbers). */
  rounded?: boolean;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
}

/** System-font text with the guideline's type scale. Dynamic Type stays enabled. */
export function Txt({ variant, tone, color, weight, tabular, rounded, align, style, ...rest }: TxtProps) {
  const look: TextLook = { variant, tone, color, weight, tabular, rounded, align };
  return <Text {...rest} style={[resolveTextStyle(look), style]} />;
}

const NBSP = ' ';

/**
 * Formats integer cents as German euro, e.g. 2370 -> "23,70 €", 123456 -> "1.234,56 €".
 * Pure integer arithmetic; non-integer input is rounded to whole cents before formatting.
 */
export function formatCents(cents: number, options: { signed?: boolean } = {}) {
  const whole = Number.isFinite(cents) ? Math.round(cents) : 0;
  const negative = whole < 0;
  const absolute = Math.abs(whole);
  const euros = String((absolute - (absolute % 100)) / 100).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rest = String(absolute % 100).padStart(2, '0');
  const sign = negative ? '−' : options.signed && whole > 0 ? '+' : '';
  return `${sign}${euros},${rest}${NBSP}€`;
}

export interface AmountProps extends Omit<TxtProps, 'children' | 'tabular'> {
  /** Amount in cents (integer). */
  cents: number;
  /** Prefix positive amounts with "+". */
  signed?: boolean;
  /**
   * Roll the changed digits when `cents` changes (totals, running sums). Off by default: static
   * prices in lists must not move.
   */
  animate?: boolean;
}

/** Money display. Always tabular numerals; screen readers hear "23,70 Euro". */
export function Amount({
  cents,
  signed,
  variant = 'body',
  weight = 'semibold',
  accessibilityLabel,
  animate = false,
  ...rest
}: AmountProps) {
  const text = formatCents(cents, { signed });
  const label = accessibilityLabel ?? text.replace('€', 'Euro');
  if (animate) {
    return (
      <AnimatedNumber
        value={cents}
        format={value => formatCents(value, { signed })}
        variant={variant}
        weight={weight}
        tone={rest.tone}
        color={rest.color}
        rounded={rest.rounded}
        align={rest.align}
        style={rest.style}
        accessibilityLabel={label}
        testID={rest.testID}
      />
    );
  }
  return (
    <Txt {...rest} variant={variant} weight={weight} tabular accessibilityLabel={label}>
      {text}
    </Txt>
  );
}
