import React from 'react';
import { StyleSheet, View } from 'react-native';
import { color, hairlineWidth } from './tokens';

export interface DividerProps {
  /** Left inset in pt (e.g. 16 to align with row text). Default 0. */
  inset?: number;
  /** Vertical line for side-by-side content. */
  vertical?: boolean;
  /** Space above and below (or left and right when vertical). Default 0. */
  spacing?: number;
  /** Calmer line for separators inside list blocks. */
  subtle?: boolean;
}

/** Hairline separator in the semi-transparent hairline color. */
export function Divider({ inset = 0, vertical = false, spacing = 0, subtle = false }: DividerProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={
        vertical
          ? [styles.vertical, { marginHorizontal: spacing }, subtle ? styles.subtle : null]
          : [styles.horizontal, { marginLeft: inset, marginVertical: spacing }, subtle ? styles.subtle : null]
      }
    />
  );
}

const styles = StyleSheet.create({
  horizontal: { height: hairlineWidth, alignSelf: 'stretch', backgroundColor: color.hairline },
  vertical: { width: hairlineWidth, alignSelf: 'stretch', backgroundColor: color.hairline },
  subtle: { backgroundColor: 'rgba(63,41,34,0.07)' },
});
