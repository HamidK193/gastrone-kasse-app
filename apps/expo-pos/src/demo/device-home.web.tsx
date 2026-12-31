import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { WelcomeScreen } from './entry-start';
import { stationFrom } from './shared-order';
import { SharedShift } from './shared-shift';
import { stationsAvailable } from './start-mode';

export function DeviceHome() {
  const { schicht } = useLocalSearchParams<{ schicht?: string | string[] }>();
  const station = stationsAvailable('route') ? stationFrom(schicht) : null;
  return station ? <SharedShift key={station} station={station} /> : <WelcomeScreen />;
}
