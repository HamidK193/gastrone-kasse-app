// Start without a device session. On the first open of the app the demo device signs in by itself
// (start-mode.ts), so the Kasse opens straight on the terminal; meanwhile only the mark shows. The
// neutral start below appears after someone leaves the demo device or resets it from the profile. It
// shows no restaurant data: mark, name, one line, "Demo starten" and, folded behind a quiet action,
// the sign-in with credentials. iPhone: actions in thumb reach. iPad: one centred group.
import React, { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { GastrOneMark } from './media';
import { demoAccount, deviceAccessValid, entryRoute, pilot } from './model';
import { SessionActions } from './session-actions';
import { launchDemo, startMode } from './start-mode';
import { Shell } from './ui';
import {
  Banner,
  Button,
  color,
  elevation,
  Field,
  IconButton,
  radius,
  Screen,
  space,
  StatusBadge,
  Txt,
  useLayoutMetrics,
} from './design/index';

export function WelcomeScreen() {
  const { session, login } = useDemo();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [credentials, setCredentials] = useState(() => startMode.credentials);
  const { wide } = useLayoutMetrics();
  // First open only: later visits of the start never sign in by themselves. The timer keeps the
  // sign-in out of the effect body and runs once even when development mounts the effect twice.
  React.useEffect(() => {
    const timer = setTimeout(() => {
      try {
        launchDemo(session, login);
      } catch (e) {
        setError((e as Error).message);
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (session) {
    if (deviceAccessValid(session)) return <Redirect href={entryRoute(session)} />;
    return (
      <Shell title="Erneut anmelden" navigation={false}>
        <Banner tone="attention">Der Standortzugang ist nicht mehr verfügbar. Melde dich erneut an.</Banner>
        <SessionActions />
      </Shell>
    );
  }

  if (startMode.launchPending && !error) {
    return (
      <Screen hideHeader contentStyle={styles.launch}>
        <StatusBar style="dark" />
        <GastrOneMark size={56} />
      </Screen>
    );
  }

  const signIn = (address: string, secret: string) => {
    try {
      login(address, secret);
      setPassword('');
      router.replace('/operators');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const submit = () => signIn(email, password);
  const fillDemo = () => {
    setEmail(demoAccount.email);
    setPassword(demoAccount.password);
    setError('');
  };
  const toggleCredentials = () => {
    startMode.credentials = !credentials;
    setCredentials(!credentials);
    setError('');
  };

  if (pilot) return (
    <Screen title={pilot.name} subtitle={pilot.city} badge={<StatusBadge label="Training" />}>
      {error ? <Banner tone="critical">{error}</Banner> : null}
      <Button title="Training starten" onPress={() => signIn(demoAccount.email, demoAccount.password)} />
    </Screen>
  );

  const actions = (
    <View style={styles.actions}>
      {credentials ? (
        <Button title="Anmelden" icon="log-in" onPress={submit} />
      ) : (
        <Button title="Demo starten" onPress={() => signIn(demoAccount.email, demoAccount.password)} />
      )}
      <Button
        title={credentials ? 'Ohne Zugangsdaten fortfahren' : 'Mit Zugangsdaten anmelden'}
        variant="quiet"
        size="md"
        onPress={toggleCredentials}
      />
    </View>
  );

  return (
    <Screen hideHeader contentStyle={styles.fill} footer={wide ? undefined : actions}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        <StatusBadge label="Demo" />
        <IconButton icon="help" accessibilityLabel="Hilfe öffnen" onPress={() => router.push('/help')} />
      </View>

      <View style={styles.center}>
        <View style={styles.group}>
          <View style={styles.markTile}>
            <GastrOneMark size={44} />
          </View>
          <View style={styles.text}>
            <Txt variant="largeTitle" accessibilityRole="header">
              GastrOne Kasse
            </Txt>
            <Txt tone="secondary">
              {credentials
                ? 'Melde dieses Gerät mit dem Zugang deines Standorts an.'
                : 'Tische öffnen, Bestellungen aufnehmen und an Küche und Bar senden.'}
            </Txt>
          </View>

          {credentials ? (
            <View style={styles.form}>
              <Field
                label="E-Mail"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="username"
                returnKeyType="next"
              />
              <Field
                label="Passwort"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!show}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                trailing={
                  <Button
                    title={show ? 'Verbergen' : 'Anzeigen'}
                    variant="quiet"
                    size="sm"
                    accessibilityLabel={show ? 'Passwort verbergen' : 'Passwort anzeigen'}
                    onPress={() => setShow(!show)}
                  />
                }
              />
              <Button title="Demo-Zugang verwenden" variant="quiet" size="md" onPress={fillDemo} />
            </View>
          ) : null}

          {error ? <Banner tone="critical">{error}</Banner> : null}
          {wide ? actions : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  launch: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  fill: { flexGrow: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // The group sits in the optical centre of the free height instead of stretching a panel over it.
  center: { flexGrow: 1, justifyContent: 'center', paddingBottom: space.xxl },
  group: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: space.xl },
  // The mark keeps its light ground: a white tile like an app icon on the warm canvas.
  markTile: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
    ...elevation.raised,
  },
  text: { gap: space.xs },
  actions: { gap: space.xs },
  form: { gap: space.md },
});
