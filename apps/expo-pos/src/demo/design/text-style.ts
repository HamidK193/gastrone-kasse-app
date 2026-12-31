// Shared text style resolution for Txt and AnimatedNumber (kept apart to avoid an import cycle).
import { TextStyle } from 'react-native';
import { color, fontFamily, fontWeight, TextVariant, typography } from './tokens';

export type TextTone =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'accent'
  | 'positive'
  | 'attention'
  | 'critical'
  | 'onAccent';

export const toneColor: Record<TextTone, string> = {
  primary: color.ink,
  secondary: color.inkSecondary,
  tertiary: color.inkTertiary,
  accent: color.accent,
  positive: color.positive,
  attention: color.attention,
  critical: color.critical,
  onAccent: color.onAccent,
};

export interface TextLook {
  variant?: TextVariant;
  tone?: TextTone;
  color?: string;
  weight?: keyof typeof fontWeight;
  tabular?: boolean;
  /** Rounded system design for numerals (clock, totals, table numbers). */
  rounded?: boolean;
  align?: TextStyle['textAlign'];
}

export function resolveTextStyle({
  variant = 'body',
  tone = 'primary',
  color: explicit,
  weight,
  tabular,
  rounded,
  align,
}: TextLook): TextStyle[] {
  const styles: TextStyle[] = [typography[variant], { color: explicit ?? toneColor[tone] }];
  if (weight) styles.push({ fontWeight: fontWeight[weight] });
  if (tabular) styles.push({ fontVariant: ['tabular-nums'] });
  if (rounded && fontFamily.rounded) styles.push({ fontFamily: fontFamily.rounded });
  if (align) styles.push({ textAlign: align });
  return styles;
}
