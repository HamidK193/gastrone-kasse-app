import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useDemo } from './context';
import { deviceAccessValid, entryRoute, routeGate } from './model';
import { Notice, Shell } from './ui';

// Guard every deep link before rendering a screen. A URL cannot restore RAM data.
export function demoScreen(Screen: React.ComponentType, access: 'service' | 'account' | 'identity' | 'operators' | 'administration' | 'devices' = 'service') {
  return function DemoRoute() {
    const { session } = useDemo();
    const { venueId } = useLocalSearchParams<{ venueId?: string | string[] }>();
    if (session && deviceAccessValid(session) && venueId !== undefined && (typeof venueId !== 'string' || venueId !== session.deviceAccess!.venueId)) {
      return <Shell title="Standort nicht verfügbar" navigation={false} back={entryRoute(session)}><Notice error>Dieser Aufruf gehört nicht zu deinem Standortzugang.</Notice></Shell>;
    }
    const redirect = routeGate(session, access);
    return redirect ? <Redirect href={redirect} /> : <Screen key={session!.id} />;
  };
}
