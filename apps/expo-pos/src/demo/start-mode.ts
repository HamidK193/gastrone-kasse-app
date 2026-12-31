// How the app starts without a device session. Decision of 15.12.2026: the demo build behaves like a
// Kasse that was already set up for the demo venue. On the first open of the app the demo device signs
// in by itself and the terminal ("Profil wählen") is the first screen. Only after someone leaves the
// demo device on purpose does the neutral start (without restaurant data) appear. Working time never
// starts here: the device session has no operator and no work session.
import { previewMode } from '../../../../packages/shift/preview';
import { demoAccount, pilot } from './model';
import type { Session } from './model';

export const startMode = {
  /** True until the first open of this app run has started the demo device once. */
  launchPending: true,
  /** The neutral start opens with the credential form (set by "Mit Zugangsdaten anmelden"). */
  credentials: false,
};

// The private training profile never joins the shared preview via a query parameter.
export function stationsAvailable(entry: 'route' | 'terminal') {
  if (previewMode()) return true;
  return !pilot && (entry === 'route' || (typeof window !== 'undefined' && window.location?.port === '8083'));
}

/** Starts the demo device on the first open of the app. Returns whether it signed in. */
export function launchDemo(session: Session | null, login: (email: string, password: string) => void) {
  if (session || !startMode.launchPending) return false;
  startMode.launchPending = false;
  login(demoAccount.email, demoAccount.password);
  return true;
}
