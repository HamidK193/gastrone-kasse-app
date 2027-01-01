// Android, Browser und Tests: Dieses Gerät liest keine Karten selbst. Das Gegenstück für das iPhone ist cafe-phone-host.ios.tsx.
// Die Endung bleibt `.tsx` wie dort: Metro sucht erst alle `.ts` und nähme eine solche Datei auch für das iPhone.
import type { Phone } from './cafe-phone';

export const phone: Phone | undefined = undefined;
export const PhoneHost = () => null;
