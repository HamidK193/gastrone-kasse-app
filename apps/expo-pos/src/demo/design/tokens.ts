// GastrOne · Konzept 05 „Terrakotta & Sand“, 16. Dezember 2026.
// Shared verbatim with apps/personal-app/src/design. Keep it free of app imports.
import { Platform, StyleSheet, TextStyle, ViewStyle } from 'react-native';

export const color = {
  ink: '#3F2922',
  inkSecondary: '#73594C',
  inkTertiary: '#846653',
  canvas: '#FBF5EA',
  surface: '#FFFDF9',
  surfacePressed: '#F9EDDF',
  surfaceSunken: '#F1E5D6',
  hairline: '#E6D6C6',
  hairlineStrong: '#C4AA95',
  brand: '#92391E',
  brandRaised: '#A55034',
  onBrandSecondary: '#FFE9CD',
  accent: '#AD4220',
  accentPressed: '#8C3318',
  accentSoft: '#FFE0CC',
  accentText: '#8B3318',
  onAccent: '#FFFFFF',
  sand: '#FFE9CD',
  highlight: '#FFCC89',
  // Keep status colours separate from the terracotta action colour.
  positive: '#217541',
  positiveSoft: '#E0F7E5',
  positiveText: '#135C30',
  attention: '#986106',
  attentionSoft: '#FFF0D0',
  attentionText: '#79480C',
  critical: '#B22245',
  criticalPressed: '#8F1538',
  criticalSoft: '#FFE9EE',
  criticalText: '#8F1538',
  neutralSoft: '#F4E9DD',
  positiveOnBrand: '#82E09D',
  attentionOnBrand: '#F8C970',
  criticalOnBrand: '#FFD1D6',
  scrim: 'rgba(63,41,34,0.42)',
  focusRing: '#AD4220',
} as const;

export type ColorToken = keyof typeof color;

/**
 * Category hues for POS product categories and Team work areas. Each hue has a soft `fill`, a
 * `border` tint, a readable `text` (≥ 6.8:1 on its fill) and a `strong` mark colour for dots and
 * bars (≥ 3:1 on the fill). Calm on purpose: same lightness and chroma per role across all hues.
 */
export type CategoryHue = 'sky' | 'sage' | 'honey' | 'clay' | 'rose' | 'plum';

export interface HueSet {
  fill: string;
  fillPressed: string;
  border: string;
  text: string;
  strong: string;
}

export const category: Record<CategoryHue, HueSet> = {
  // fill oklch(0.955 0.028 240), pressed (0.93 0.035), border (0.86 0.055),
  // text (0.42 0.095 245), strong (0.60 0.12 245)
  sky: {
    fill: '#E0F3FF',
    fillPressed: '#D4ECFD',
    border: '#B1D7F2',
    text: '#13517D',
    strong: '#3786C3',
  },
  // fill oklch(0.955 0.032 145), pressed (0.93 0.04),
  // border (0.86 0.06), text (0.42 0.085 148), strong (0.60 0.12 148)
  sage: {
    fill: '#E4F6E3',
    fillPressed: '#D8EFD8',
    border: '#B9DCB9',
    text: '#285931',
    strong: '#479356',
  },
  // fill oklch(0.962 0.040 85), pressed (0.935 0.05),
  // border (0.87 0.075 80), text (0.45 0.085 65), strong (0.62 0.12 70)
  honey: {
    fill: '#FFF1D5',
    fillPressed: '#F9E8C4',
    border: '#EECF9C',
    text: '#754A1A',
    strong: '#B47825',
  },
  // fill oklch(0.955 0.030 50), pressed (0.93 0.038),
  // border (0.86 0.06 48), text (0.45 0.12 42), strong (0.62 0.14 45)
  clay: {
    fill: '#FFEBDF',
    fillPressed: '#FEE1D2',
    border: '#F3C6AF',
    text: '#8A3915',
    strong: '#C96736',
  },
  // fill oklch(0.955 0.025 5), pressed (0.93 0.032),
  // border (0.86 0.055 5), text (0.44 0.12 5), strong (0.60 0.15 5)
  rose: {
    fill: '#FFEAEE',
    fillPressed: '#FCE0E5',
    border: '#F2C3CC',
    text: '#86304A',
    strong: '#C75374',
  },
  // fill oklch(0.955 0.025 320), pressed (0.93 0.032),
  // border (0.86 0.05 320), text (0.42 0.11 320), strong (0.60 0.13 320)
  plum: {
    fill: '#F8EBFB',
    fillPressed: '#F2E1F6',
    border: '#E0C7E6',
    text: '#673672',
    strong: '#A264B0',
  },
};

export const categoryHues = Object.keys(category) as CategoryHue[];

/** Fixed meanings first; everything else gets a stable hue from its name. */
const knownCategories: Record<string, CategoryHue> = {
  getränke: 'sky',
  softdrinks: 'sky',
  wasser: 'sky',
  service: 'sky',
  kaffee: 'honey',
  heißgetränke: 'honey',
  frühstück: 'honey',
  küche: 'clay',
  speisen: 'clay',
  hauptgerichte: 'clay',
  pizza: 'clay',
  pasta: 'clay',
  vorspeisen: 'sage',
  salate: 'sage',
  beilagen: 'sage',
  desserts: 'rose',
  kuchen: 'rose',
  nachspeisen: 'rose',
  bar: 'plum',
  wein: 'plum',
  bier: 'plum',
  cocktails: 'plum',
};

/**
 * Stable hue for a category or work area name ("Getränke", "Küche", "Bar"). Known names keep a fixed
 * meaning, unknown names hash to a hue that never changes between renders or app starts.
 */
export function categoryHue(name: string): CategoryHue {
  const key = name.trim().toLocaleLowerCase('de-DE');
  const known = knownCategories[key];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) % 9973;
  return categoryHues[hash % categoryHues.length];
}

/** Colour set for a category or area name. */
export function categoryColors(name: string): HueSet {
  return category[categoryHue(name)];
}

/** 4-point scale. Use the named steps, never ad-hoc numbers. */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

/**
 * Radius scale built for concentric nesting: inner = outer − padding. Common pairs: `lg` 20 with 6
 * padding holds `md` 14; `lg` 20 with 12 padding holds `sm` 8; `xl` 28 with 8 padding holds `lg` 20.
 */
export const radius = {
  xs: 6, // check marks, tiny marks
  sm: 8, // badges, small fields, children of a 20 card with 12 padding
  md: 14, // buttons, inputs, segment track, small tiles
  lg: 20, // cards, list blocks, tiles
  xl: 28, // sheets, dialogs, floating tab bar
  full: 999,
} as const;

/** Radius of a child nested `padding` pt inside a surface with radius `outer`. Never below 2. */
export function innerRadius(outer: number, padding: number) {
  return Math.max(2, outer - padding);
}

/** Minimum touch target (pt) and main-action heights. */
export const size = {
  hit: 44,
  control: 48,
  action: 56,
} as const;

/** Layout breakpoints in pt. From `wide` on, iPad layouts show content side by side. */
export const breakpoint = {
  wide: 700,
} as const;

export const edge = {
  phone: 16,
  tablet: 24,
} as const;

/**
 * Rounded system design for numerals (SF Pro Rounded on Apple devices). Used for display numbers:
 * clock, totals, table numbers, counters. Falls back to the normal system font elsewhere.
 */
export const fontFamily = {
  rounded: Platform.select({
    ios: 'ui-rounded',
    web: 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif',
    default: undefined,
  }),
} as const;

export type TextVariant =
  | 'display'
  | 'largeTitle'
  | 'title'
  | 'figure'
  | 'headline'
  | 'body'
  | 'callout'
  | 'caption';

/**
 * Type scale. Large sizes get tighter tracking and leading, small sizes stay at 0. `figure` is the
 * display style for numbers inside tiles and totals (use with `rounded` and `tabular`).
 */
export const typography: Record<TextVariant, TextStyle> = {
  display: { fontSize: 48, lineHeight: 52, fontWeight: '700', letterSpacing: -1.2 },
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.7 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.35 },
  figure: { fontSize: 30, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.15 },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400', letterSpacing: -0.1 },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: 0 },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: 0.05 },
};

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

/** Motion values in milliseconds. Reanimated configs live in motion.ts. */
export const duration = {
  pressIn: 110,
  pressOut: 260,
  select: 180,
  segment: 340,
  sheetIn: 340,
  sheetOut: 220,
  toastIn: 260,
  toastOut: 180,
  toastHold: 2400,
  bump: 180,
  shake: 360,
  check: 280,
  fade: 160,
  focus: 160,
  roll: 320,
  enter: 260,
  stagger: 45,
  shimmer: 1300,
} as const;

export const pressScale = {
  control: 0.97, // buttons, keys, chips
  tile: 0.98, // tiles, cards and full-width rows
} as const;

/** Use the same warm brown as the text for contact and ambient shadows. */
const shade = (alpha: number) => `rgba(63,41,34,${alpha})`;

/**
 * Elevation. Each level is one light source in layers: a 1 pt semi-transparent ring (the edge, no
 * extra border needed), a tight contact shadow and a soft ambient shadow. Surfaces never get both a
 * border and a ring.
 * - `flat`: lies in the canvas (sunken fields).
 * - `resting`: cards, list blocks, tiles, secondary buttons.
 * - `raised`: segment thumb, dragged or lifted things, selected tile.
 * - `floating`: sheet, toast, dialog, floating tab bar.
 * - `pressed`: a resting surface under the finger sinks (ring stays, lift goes).
 * - `bar`: sticky footer bar, light falls upward onto content.
 */
export const elevation: Record<'flat' | 'resting' | 'raised' | 'floating' | 'pressed' | 'bar', ViewStyle> = {
  flat: { boxShadow: 'none' },
  resting: {
    boxShadow: `0 0 0 1px ${shade(0.06)}, 0 1px 2px ${shade(0.05)}, 0 3px 10px -3px ${shade(0.07)}`,
  },
  raised: {
    boxShadow: `0 0 0 1px ${shade(0.05)}, 0 2px 4px -1px ${shade(0.08)}, 0 10px 24px -8px ${shade(0.16)}`,
  },
  floating: {
    boxShadow: `0 0 0 1px ${shade(0.05)}, 0 6px 14px -4px ${shade(0.1)}, 0 24px 48px -12px ${shade(0.24)}`,
  },
  pressed: { boxShadow: `0 0 0 1px ${shade(0.07)}, 0 1px 1px ${shade(0.04)}` },
  bar: { boxShadow: `0 -1px 0 ${shade(0.06)}, 0 -10px 28px -14px ${shade(0.16)}` },
};

/** Tactile highlight for filled buttons: light from above on the top edge plus a tinted drop. */
export const actionShadow = {
  accent: {
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 2px rgba(117,45,23,0.30), 0 6px 14px -6px rgba(146,57,30,0.45)',
  } as ViewStyle,
  critical: {
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(90,17,35,0.30), 0 6px 14px -6px rgba(140,21,55,0.40)',
  } as ViewStyle,
  pressed: { boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.16)' } as ViewStyle,
};

/** Earlier names, kept valid. `float` = elevation.floating, `raised` = elevation.raised. */
export const shadow: Record<'float' | 'raised' | 'resting', ViewStyle> = {
  float: elevation.floating,
  raised: elevation.raised,
  resting: elevation.resting,
};

export const hairlineWidth = StyleSheet.hairlineWidth;

/** Visible keyboard focus (web). Applied by PressableScale and Field. */
export const focusRing: ViewStyle = {
  outlineColor: color.focusRing,
  outlineStyle: 'solid',
  outlineWidth: 2,
  outlineOffset: 2,
};

export type Tone = 'neutral' | 'accent' | 'positive' | 'attention' | 'critical';

/**
 * Per semantic tone: `fg` for icons, dots and short bold labels, `bg` for the soft surface, `text`
 * for running text on that surface (darker shade of the same hue, never grey), `border` for a
 * semi-transparent edge on the soft surface.
 */
export const tone: Record<Tone, { fg: string; bg: string; text: string; border: string }> = {
  neutral: { fg: color.inkSecondary, bg: color.neutralSoft, text: color.ink, border: color.hairline },
  accent: { fg: color.accent, bg: color.accentSoft, text: color.accentText, border: 'rgba(173,66,32,0.20)' },
  positive: {
    fg: color.positive,
    bg: color.positiveSoft,
    text: color.positiveText,
    border: 'rgba(33,117,65,0.20)',
  },
  attention: {
    fg: color.attention,
    bg: color.attentionSoft,
    text: color.attentionText,
    border: 'rgba(152,97,6,0.22)',
  },
  critical: {
    fg: color.critical,
    bg: color.criticalSoft,
    text: color.criticalText,
    border: 'rgba(178,34,69,0.20)',
  },
};

/** Solid terracotta draws attention to a table ready for service. */
export type Tint = CategoryHue | Tone | 'solid';

/** Colours of a tinted surface, the same shape for category hues and semantic tones. */
export function tintColors(tint: Tint): HueSet {
  if (tint === 'solid') return {
    fill: color.accent,
    fillPressed: color.accentPressed,
    border: color.brand,
    text: color.onAccent,
    strong: color.onAccent,
  };
  if (tint in category) return category[tint as CategoryHue];
  const t = tone[tint as Tone];
  const pressed: Record<Tone, string> = {
    neutral: '#EEE0D1',
    accent: '#FFDBC4',
    positive: '#D5F0DB', // oklch(0.93 0.040 152)
    attention: '#F7E6C3', // oklch(0.93 0.050 85)
    critical: '#FAD8DF',
  };
  return { fill: t.bg, fillPressed: pressed[tint as Tone], border: t.border, text: t.text, strong: t.fg };
}
