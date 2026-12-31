// Kleines Eingabefeld für Menge, Anzahl oder Uhrzeit. Den Fokus zeigt der Rahmen wie bei `Field`, nie der schwarze Rand des Browsers.
import React, { useState } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputProps, type TextStyle } from 'react-native';
import { color, radius, space } from './design/index';

type Props = Omit<TextInputProps, 'style' | 'value' | 'onChangeText' | 'editable' | 'accessibilityLabel'> & {
  label: string; value: string; change: (value: string) => void; disabled?: boolean;
  /** Breite und Ausrichtung am jeweiligen Platz. */
  style?: TextStyle;
};
export function SmallInput({ label, value, change, disabled = false, style, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput selectTextOnFocus autoCorrect={false} autoComplete="off" placeholder="–" placeholderTextColor={color.inkSecondary} maxFontSizeMultiplier={1.4} {...rest}
      accessibilityLabel={label} value={value} editable={!disabled} onChangeText={change}
      onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
      style={[styles.input, Platform.OS === 'web' ? styles.web : null, style, focused ? styles.focused : null]} />
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 44, borderRadius: radius.sm, borderCurve: 'continuous', borderWidth: 1, borderColor: color.hairlineStrong, backgroundColor: color.surface,
    paddingHorizontal: space.xs, fontSize: 16, color: color.ink, fontVariant: ['tabular-nums'] },
  web: { outlineStyle: 'none' } as unknown as TextStyle,
  focused: { borderColor: color.accent, boxShadow: '0 0 0 3px rgba(173,66,32,0.22)' },
});
