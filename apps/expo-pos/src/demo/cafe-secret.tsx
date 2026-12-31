// Felder für PIN und Passwort. Ihr Inhalt wird nie auf dem Gerät abgelegt.
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Field, PressableScale, color } from './design/index';

export function Reveal({ visible, toggle, what = 'Passwort' }: { visible: boolean; toggle: () => void; what?: string }) {
  return (
    <PressableScale accessibilityLabel={visible ? `${what} verbergen` : `${what} zeigen`} onPress={toggle}
      style={({ pressed }) => [styles.reveal, pressed && { backgroundColor: color.surfacePressed }]}>
      <Svg viewBox="0 0 24 24" width={21} height={21} fill="none" stroke={color.inkSecondary} strokeWidth={1.8}>
        <Path d="M2 12C4.8 7.4 8.1 5 12 5s7.2 2.4 10 7c-2.8 4.6-6.1 7-10 7s-7.2-2.4-10-7Z" />
        <Circle cx={12} cy={12} r={3.25} />
        {visible ? <Path d="M3 3L21 21" /> : null}
      </Svg>
    </PressableScale>
  );
}

type Props = { label: string; value: string; change: (value: string) => void; disabled: boolean; hint?: string };
/** Vier Ziffern mit dem Ziffernblock. */
export function PinField({ label, value, change, disabled, hint }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} value={value} hint={hint} disabled={disabled} secureTextEntry={!visible} keyboardType="number-pad" inputMode="numeric" tabular
      maxLength={4} autoComplete="off" autoCorrect={false} placeholder="Vier Ziffern" onChangeText={text => change(text.replace(/\D/g, ''))}
      trailing={<Reveal what={label} visible={visible} toggle={() => setVisible(!visible)} />} />
  );
}
/** Neues Passwort mit der normalen Tastatur. Der Browser soll es nicht mit einem gespeicherten vorbelegen. */
export function PasswordField({ label, value, change, disabled, hint }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} value={value} hint={hint} disabled={disabled} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false}
      autoComplete="new-password" maxLength={128} onChangeText={change} trailing={<Reveal what={label} visible={visible} toggle={() => setVisible(!visible)} />} />
  );
}

const styles = StyleSheet.create({
  reveal: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10, borderRadius: 22 },
});
