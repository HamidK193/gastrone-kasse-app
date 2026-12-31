import React, { useEffect, useRef } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { FieldText, type ScanReader } from './cafe-scan';

export type ScanInputProps = {
  reader: ScanReader;
  /** Feld in einem Blatt. Auf Android ist es ein eigenes Fenster und braucht deshalb ein eigenes. */
  sheet?: boolean;
  /** Ein Blatt liegt darüber und liest selbst. */
  covered?: boolean;
};

/** Rollen und Tippen neben die Knöpfe nehmen den Fokus weg. So schnell kommt er zurück. */
const refocus = 250;

/**
 * Unsichtbares Eingabefeld für den Scanner. Hardwaretasten meldet React Native auf Android nur über ein Textfeld mit Fokus. Es behält
 * ihn auch nach Enter, damit das Enter nie bei einem Knopf ankommt, und öffnet keine Bildschirmtastatur. Ein echtes Textfeld geht vor.
 */
export function ScanInput({ reader, covered = false }: ScanInputProps) {
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const text = useRef(new FieldText());
  useEffect(() => {
    if (covered) return undefined;
    text.current = new FieldText();
    const hold = () => {
      if (reader.resting && text.current.clear()) input.current?.clear();
      if (!TextInput.State.currentlyFocusedInput()) input.current?.focus();
    };
    hold();
    const timer = setInterval(hold, refocus);
    return () => clearInterval(timer);
  }, [reader, covered]);
  if (covered) return null;
  return (
    <TextInput ref={input} testID="scan-input" style={styles.input} showSoftInputOnFocus={false} submitBehavior="submit" disableKeyboardShortcuts caretHidden
      contextMenuHidden disableFullscreenUI autoCorrect={false} autoCapitalize="none" autoComplete="off" spellCheck={false} importantForAutofill="no"
      textContentType="none" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      onChangeText={value => reader.type(text.current.added(value))} onSubmitEditing={() => { reader.end(); }} />
  );
}

const styles = StyleSheet.create({
  input: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, padding: 0, opacity: 0 },
});
