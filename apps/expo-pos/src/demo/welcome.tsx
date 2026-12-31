// Entry screens of the POS app. Each screen lives in its own file; this module keeps the
// historical import path for the routes and the legacy redirect screen.
import React from 'react';
import { Redirect } from 'expo-router';
import { useDemo } from './context';
import { entryRoute } from './model';

export { WelcomeScreen } from './entry-start';
export { OperatorsScreen } from './entry-operators';
export { ProfileScreen } from './profile-screen';
export { HelpScreen, simulation } from './help-screen';
export { SessionActions } from './session-actions';

/** Legacy routes (identity, archive, payment, …) send the person to the right entry point. */
export function IdentityScreen() {
  const { session } = useDemo();
  return <Redirect href={entryRoute(session)} />;
}
