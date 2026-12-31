import { identityFixture as f } from './pilot';
import type { Session } from './model';

export type PinCredential = { state: 'set' | 'off' | 'resetRequired' | 'notSet'; version: number; salt?: string; demoHash?: string };
export const pinCredential = (s: Session, id: string): PinCredential => s.pinCredentials[id] ?? { state: f.staffProfiles.find(p => p.id === id)?.pinState ?? 'notSet', version: 1 };
export function pinRequired(id: string) {
  const profile = f.staffProfiles.find(p => p.id === id);
  return !!profile && f.pinPolicyDemo.requiredForGrants.some(g => (f.roles[profile.role].grants as readonly string[]).includes(g));
}
// Root-approved, deliberately NON-cryptographic RAM-only demo verifier. Not security.
export function demoPinHash(pin: string, salt: string) {
  let hash = 2166136261;
  for (const c of `${salt}:${pin}`) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  return `demo-integer-v1:${hash.toString(16).padStart(8, '0')}`;
}
export function pinMatches(s: Session, id: string, pin: string | undefined) {
  const credential = pinCredential(s, id);
  return /^\d{4}$/.test(pin ?? '') && (credential.demoHash ? demoPinHash(pin!, credential.salt!) === credential.demoHash : pin === (f.demoOnly.pins as Record<string, string>)[id]);
}
