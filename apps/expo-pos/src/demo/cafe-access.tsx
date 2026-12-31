import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { useIdleUpdate } from './app-update';
import { AccessError, cafeApi } from './cafe-transport';
import { type Login } from './cafe-protocol';
import { CafeBrand, CafeEntry } from './cafe-layout';
import { Reveal } from './cafe-secret';
import { Banner, Button, Field, Icon, Txt, color, space, useLayoutMetrics } from './design/index';

export type Access = { api: ReturnType<typeof cafeApi>; account: Login };

export function LoginForm({ enter, startDemo }: { enter: (access: Access) => void; startDemo?: () => void }) {
  const { width, height } = useLayoutMetrics();
  const compact = height < 735 || width < 360;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nameInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const secret = useRef<React.ComponentRef<typeof TextInput>>(null);
  useIdleUpdate(!busy && !username && !password);
  async function login() {
    if (busy) return;
    if (!username.trim() || !password) {
      setError(!username.trim() ? 'Bitte gib deinen Benutzernamen ein.' : 'Bitte gib dein Passwort ein.');
      (!username.trim() ? nameInput : secret).current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const api = cafeApi();
      const account = await api.login(username, password);
      enter({ api, account });
    } catch (e) {
      setError(e instanceof AccessError ? e.message : 'Anmeldung fehlgeschlagen. Bitte versuche es erneut.');
      setBusy(false);
    }
  }
  return (
    <CafeEntry art>
      <View style={{ gap: compact ? space.lg : width >= 760 ? 52 : 32 }}>
        <CafeBrand />
        <View style={{ gap: space.xs }}>
          <Txt accessibilityRole="header" style={[styles.welcome, (compact || width < 900) && styles.compact]}>Willkommen</Txt>
          <Txt tone="secondary">{startDemo ? 'Mit Beispieldaten ohne Anmeldung ausprobieren.' : 'Melde dich an der Kasse an.'}</Txt>
          {startDemo ? <Button title="Demo starten" variant="secondary" icon="coffee" fullWidth disabled={busy}
            style={{ marginTop: space.xs }} onPress={startDemo} /> : null}
        </View>
        <View style={{ gap: compact ? space.md : space.lg }}>
          <View>
            <Field label="Benutzername" inputRef={nameInput} value={username}
              autoCorrect={false} autoCapitalize="none" autoComplete="username" returnKeyType="next"
              placeholder="Dein Benutzername" disabled={busy} inputStyle={styles.input}
              onSubmitEditing={() => secret.current?.focus()}
              onChangeText={value => { setUsername(value); setError(''); }} />
            <View pointerEvents="none" style={styles.leading}><Icon name="user" size={20} color={color.inkSecondary} /></View>
          </View>
          <View>
            <Field label="Passwort" inputRef={secret} secureTextEntry={!visible}
              value={password}
              autoCapitalize="none" autoCorrect={false} autoComplete="current-password" returnKeyType="go"
              placeholder="Dein Passwort" disabled={busy} inputStyle={styles.input}
              onChangeText={value => { setPassword(value); setError(''); }} onSubmitEditing={login}
              trailing={<Reveal visible={visible} toggle={() => setVisible(!visible)} />} />
            <View pointerEvents="none" style={styles.leading}><Icon name="lock" size={20} color={color.inkSecondary} /></View>
          </View>
          {error ? <Banner tone="critical">{error}</Banner> : null}
          <Button title="Anmelden" icon="arrow-right" iconPosition="trailing" fullWidth
            style={{ marginTop: space.xs }} onPress={login} loading={busy} />
        </View>
      </View>
    </CafeEntry>
  );
}

const styles = StyleSheet.create({
  welcome: {
    fontFamily: Platform.OS === 'android' ? 'serif' : Platform.OS === 'ios' ? 'Georgia' : 'Georgia, "Times New Roman", serif',
    fontWeight: '500', fontSize: 56, lineHeight: 62, letterSpacing: -1.7,
  },
  compact: { fontSize: 40, lineHeight: 46, letterSpacing: -1.1 },
  input: { paddingLeft: 31, minHeight: 52 },
  leading: { position: 'absolute', left: 16, bottom: 17 },
});
