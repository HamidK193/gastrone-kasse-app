// Zugang zum Zahlungsbaustein im iPhone (AUSBAU-22-12, Abschnitt 26). Nur diese Datei kennt das Paket, und nur das Bündel für iOS enthält sie.
// Build 18 und 19 haben den Baustein nicht und bekommen trotzdem dasselbe App-Update: Ohne ihn darf hier nichts vom Paket laufen.
import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import { NativeModules, Platform } from 'react-native';
import { Phone } from './cafe-phone';

type Package = typeof import('@stripe/stripe-terminal-react-native');

const german = { type: 'hardcoded', locale: 'de-DE' } as const;
let reader: React.ReactElement | null = null;
const listeners = new Set<() => void>();
/**
 * Beim ersten Kassieren mit Karte. Das Paket greift schon beim Laden auf den Baustein zu, deshalb steht es nicht oben bei den Importen.
 * Misslingt das, sagt es `target` der Bedienung, und die Kasse läuft ohne Kartenleser weiter.
 */
function load(target: Phone) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { StripeTerminalProvider, useStripeTerminal } = require('@stripe/stripe-terminal-react-native') as Package;
  function Bridge() {
    const terminal = useStripeTerminal(target.events);
    useLayoutEffect(() => { target.attach(terminal); });
    return null;
  }
  reader = <StripeTerminalProvider tokenProvider={target.token} localeConfig={german} logLevel="none"><Bridge /></StripeTerminalProvider>;
  listeners.forEach(fn => fn());
}

/** Auch das iPad trägt den Baustein, kann aber keine Karten lesen. */
const equipped = !!NativeModules.StripeTerminalReactNative && !(Platform.OS === 'ios' && Platform.isPad);
export const phone = equipped ? new Phone(load) : undefined;

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
/** Steht einmal über der ganzen App und zeigt nichts. Bis zum ersten Kassieren mit Karte tut es auch nichts. */
export function PhoneHost() {
  return useSyncExternalStore(subscribe, () => reader);
}
