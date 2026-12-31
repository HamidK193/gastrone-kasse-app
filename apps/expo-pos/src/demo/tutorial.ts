import { canServe, currentWork, hasGrant } from './access';
import { pilot, type Session } from './model';

export function tutorialSteps(s: Session | null) {
  if (!s?.deviceAccess || !s.operator || s.operator.lockedAt || s.operator.revokedAt) return [];
  // Owner decision 15.12.2026: whoever holds the management right serves like everyone else and
  // additionally reaches the administration from the profile, without starting work time.
  const administration = hasGrant(s, 'catalog.manage') ? [
    { title: 'Verwaltung ohne Dienstbeginn', text: 'Artikel, Warengruppen und PINs erreichst du im Profil unter Verwaltung. Das startet keine Arbeitszeit. Änderungen erhalten historische Bestellungen und Belege.', route: '/administration' as const },
    { title: 'PINpflege', text: 'Setze nur PINs anderer Profile zurück. Die Person legt ihre PIN selbst fest; Freigabeprofile behalten die PIN-Pflicht.', route: '/administration' as const },
  ] : [];
  return [
    { title: 'Dein tatsächlicher Arbeitsbeginn', text: currentWork(s) ? 'Dein eigener Arbeitsabschnitt bleibt beim Profilwechsel erhalten. Pausen findest du im Profil.' : 'Trete der offenen betrieblichen Schicht bewusst bei. Anmeldung und PIN starten keine Arbeitszeit.', route: '/shift' as const },
    ...(canServe(s) ? [
      { title: 'Tische & Zuständigkeit', text: (pilot ? 'Öffne einen Tisch' : 'Öffne Tisch 7') + ', wähle eine Partei und nimm Artikel auf. Namen und Aufgaben stehen am Tisch. Direktes Servieren benötigt kein Tischdetail.', route: '/tables' as const },
      { title: 'Aufgaben bewusst erledigen', text: 'Servieren, Abräumen und Putzen bleiben sichtbar, bis ein Profil sie bestätigt. Manuelle Aufgaben kannst du hier ergänzen.', route: '/tasks' as const },
    ] : []),
    ...administration,
    { title: 'Wechsel, Sperre & Pause', text: 'Im Profil wechselst oder sperrst du die Bedienersitzung. Die persönliche Arbeitszeit verändert sich dadurch nicht.', route: '/profile' as const },
    { title: 'Bestellungen prüfen', text: s.stripeSandbox
      ? 'Nach dem Senden siehst du die Bons für Küche und Bar. Am Tisch kannst du über „Kassieren“ die Kartenzahlung mit Stripe testen.'
      : 'Nach dem Senden siehst du die Bons für Küche und Bar. Alle Bestellungen bleiben in dieser Sitzung. Neuladen oder Abmelden verwirft die Demo.', route: '/help' as const },
  ];
}
