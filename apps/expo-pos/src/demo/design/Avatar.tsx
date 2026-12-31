import React from 'react';
import { Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Txt } from './Text';
import { color, Tone, tone as tones } from './tokens';

/** Keep profile initials in the brand palette. Status colours are reserved for the dot. */
const hues = [
  { bg: color.sand, fg: color.ink },
  { bg: color.accentSoft, fg: color.accentText },
  { bg: color.highlight, fg: color.ink },
  { bg: color.surfaceSunken, fg: color.ink },
];

export interface AvatarProps {
  name: string;
  /** Diameter in pt. Default 40. */
  size?: number;
  /** Stable key for the hue, e.g. the person id. Default: the name. */
  colorKey?: string;
  /** Small status dot at the bottom right (state must also be said in text elsewhere). */
  status?: Tone;
  /** Optional photo (local file or blob URI). Falls back to initials while loading or on error. */
  photoUri?: string;
  /** Avatars are decorative next to a name. Set a label only when it stands alone. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
  return (first + last).toLocaleUpperCase('de-DE');
}

function hueFor(key: string) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) % 9973;
  return hues[hash % hues.length];
}

/** Initials in a round, calm, per-person color. */
export function Avatar({ name, size = 40, colorKey, status, photoUri, accessibilityLabel, style }: AvatarProps) {
  const [failed, setFailed] = React.useState<string | null>(null);
  const showPhoto = !!photoUri && failed !== photoUri;
  const hue = hueFor(colorKey ?? name);
  const fontSize = Math.round(size * 0.4);
  const dot = Math.max(10, Math.round(size * 0.28));
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: hue.bg },
        styles.edge,
        style,
      ]}
    >
      <Txt
        color={hue.fg}
        weight="semibold"
        allowFontScaling={false}
        style={{ fontSize, lineHeight: Math.round(fontSize * 1.2) }}
      >
        {initials(name)}
      </Txt>
      {showPhoto ? (
        <Image
          source={{ uri: photoUri }}
          accessible={false}
          resizeMode="cover"
          onError={() => setFailed(photoUri ?? null)}
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
        />
      ) : null}
      {status ? (
        <View
          style={[
            styles.status,
            { width: dot, height: dot, borderRadius: dot / 2, backgroundColor: tones[status].fg },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // Inset hairline keeps light fills crisp on white and on the warm canvas.
  edge: { boxShadow: 'inset 0 0 0 1px rgba(63,41,34,0.06)' },
  status: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    borderWidth: 2,
    borderColor: color.surface,
  },
});
