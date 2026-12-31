// Help: what the demo covers, its limits (the one place that explains the simulation), the
// fictional credentials and PINs, the tutorial as a numbered list and the demo controls.
import React, { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { appProfiles, demoAccount, deviceAccessValid, entryRoute, hasGrant, identityFixture as f, pilot } from './model';
import { tutorialSteps } from './tutorial';
import { Shell } from './ui';
import { Banner, Button, ListGroup, ListRow, space, Txt } from './design/index';

export const simulation = 'Simulation – keine echte Zugriffskontrolle';

const covers = [
  'Profil wählen und Dienst beginnen',
  'Tische öffnen, Artikel aufnehmen und an Küche und Bar senden',
  'Aufgaben am Tisch und in der Liste erledigen',
  'Pause, Arbeitsende, Bediener wechseln und Gerät sperren',
];
const limits = pilot ? [
  'Training mit fiktiven Bedienprofilen. Keine Zahlung, kein echter Druck und keine Zeiterfassung für den Betrieb.',
  'Die Kasse lädt Preise und Tische beim Öffnen aus der Einrichtung. Änderungen in der Kasse gelten nur in diesem Tab.',
  'Beim Neuladen oder Abmelden gehen die Übungsbestellungen verloren.',
] : [
  `${simulation}.`,
  'Alle Daten liegen nur im Arbeitsspeicher. Neuladen oder Abmelden verwirft die Demo, auch Sperren.',
  'App und Besitzer-Web sind nicht verbunden. Keine Zahlung, kein Druck, keine Serverprüfung.',
  'Die PIN-Prüfung ist ein Demo-Verfahren ohne Sicherheit, die echte Prüfung erfolgt später auf dem Server.',
  'Demozeiten sind kein Arbeitszeitnachweis.',
];
const sandboxLimits = [
  'Die Stripe-Sandbox simuliert Karte und Lesegerät. Es fließt kein Geld. Bitte keine echten Kartendaten eingeben.',
  'Bestellungen und offene Testzahlungen bleiben beim Neuladen im selben Tab erhalten. Eine unklare Zahlung immer über „Status prüfen“ klären.',
  'Die Kasse nutzt die Berliner Ortszeit und fiktive Profile. Es gibt keinen Arbeitszeitnachweis, echten Druck oder steuerlichen Beleg.',
  'Die gemeinsame Schicht hat eigene Bestellungen und läuft ohne Zahlung.',
];
const tryOut = pilot ? [
  'Kim wählen und „Dienst beginnen“ tippen.',
  'Einen freien Tisch öffnen und die Gästezahl bestätigen.',
  'Cappuccino klein oder groß wählen, Milch auswählen und eine Speise hinzufügen.',
  'Bestellung senden. Unter „Aufgaben“ die Bons für Küche und Bar prüfen.',
] : [
  'Demo starten und Kim wählen, Kim braucht keine PIN.',
  'Dienst beginnen.',
  'Tisch 7 öffnen und eine Hauslimonade groß mit Ingwer aufnehmen.',
  'Bestellung prüfen und senden. Am Tisch stehen danach 6,40 € und der Bon für die Bar.',
  'Dana bedient genauso und erreicht zusätzlich im Profil die Verwaltung, auch ohne Dienstbeginn.',
];

export function HelpScreen() {
  const { session, act } = useDemo();
  const [error, setError] = useState('');
  const steps = tutorialSteps(session);
  const instructions = session?.stripeSandbox ? [
    ...tryOut,
    'Am Tisch „Kassieren“ wählen, Positionen prüfen und „Weiter zur Zahlung“ antippen. Den Betrag mit Stripe testen.',
  ] : tryOut;
  const valid = !!session && deviceAccessValid(session);
  const pins = f.demoOnly.pins as Record<string, string>;
  const attempt = (action: () => void) => {
    try {
      action();
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Shell title="Hilfe" navigation={false} back={entryRoute(session)}>
      {error ? <Banner tone="critical">{error}</Banner> : null}

      <ListGroup title="Das zeigt die Demo">
        {covers.map(text => (
          <ListRow key={text} title={text} icon="check" numberOfLines={3} />
        ))}
        {session?.stripeSandbox ? <ListRow title="Kartenzahlung in der Stripe-Sandbox testen" icon="card" /> : null}
      </ListGroup>

      <ListGroup title="Grenzen der Demo">
        <View style={styles.block}>
          {(session?.stripeSandbox ? sandboxLimits : limits).map(text => (
            <Txt key={text} variant="callout" tone="secondary">
              {text}
            </Txt>
          ))}
        </View>
      </ListGroup>

      {valid ? (
        <>
          {pilot ? null : (
            <ListGroup title="Fiktiver Zugang">
              <ListRow title="E-Mail" value={demoAccount.email} />
              <ListRow title="Passwort" value={demoAccount.password} />
            </ListGroup>
          )}

          <ListGroup
            title="Fiktive PINs"
            footer="Ausgangszustand. Kim ist ohne PIN. Neu festgelegte PINs werden nie angezeigt."
          >
            {appProfiles(session)
              .filter(p => Object.hasOwn(pins, p.id))
              .map(p => (
                <ListRow key={p.id} title={p.displayName} subtitle={f.roles[p.role].label} value={pins[p.id]} />
              ))}
          </ListGroup>

          <ListGroup title="So probierst du es aus">
            {instructions.map((text, index) => (
              <ListRow key={text} title={`${index + 1}. ${text}`} numberOfLines={4} />
            ))}
          </ListGroup>

          {steps.length ? (
            <ListGroup title="Rundgang" footer="Tippe auf einen Schritt, um den Bereich zu öffnen.">
              {steps.map((step, index) => (
                <ListRow
                  key={step.title}
                  title={`${index + 1}. ${step.title}`}
                  subtitle={step.text}
                  numberOfLines={6}
                  onPress={() => router.push(step.route)}
                />
              ))}
            </ListGroup>
          ) : null}

          <ListGroup title="Demo-Steuerung" footer="Simuliert, dass der Betrieb einem Profil die Rechte entzieht.">
            {appProfiles(session).map(p => {
              const revoked = session.revokedProfiles.includes(p.id);
              return (
                <ListRow
                  key={p.id}
                  title={p.displayName}
                  subtitle={revoked ? 'Rechte entzogen' : 'Rechte aktiv'}
                  trailing={
                    <Button
                      title={revoked ? 'Wiederherstellen' : 'Entziehen'}
                      variant="secondary"
                      size="sm"
                      accessibilityLabel={
                        `${p.displayName}: ` + (revoked ? 'wiederherstellen' : 'Rechteentzug simulieren')
                      }
                      onPress={() =>
                        attempt(() =>
                          act({ type: revoked ? 'demoRestore' : 'demoRevoke', staffProfileId: p.id }),
                        )
                      }
                    />
                  }
                />
              );
            })}
            {hasGrant(session, 'register.open') ? (
              <ListRow
                title="Neue betriebliche Schicht starten"
                icon="play"
                onPress={() => attempt(() => act({ type: 'startPeriod' }))}
              />
            ) : null}
          </ListGroup>
        </>
      ) : (
        <Txt>
          Für Zugangshilfe wende dich an die verantwortliche Person deines Betriebs. Auf der Startseite
          kannst du die Demo ohne Zugangsdaten starten.
        </Txt>
      )}
    </Shell>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.md },
});
