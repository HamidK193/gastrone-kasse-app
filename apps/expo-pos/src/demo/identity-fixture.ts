// Exact local mirror of the Root fixture; public fake credentials stay outside session data.
export const identityFixture = {
  "schemaVersion": "demo-identitaet-25.v3",
  "contract": "docs/plan25/VERTRAEGE-25.md",
  "simulation": true,
  "notice": "Simulation – keine echte Zugriffskontrolle. Alle Betriebe, Personen, Zugänge und PINs sind erfunden.",
  "organization": { "id": "demo-org-ufer", "name": "Ufer & Tisch GmbH (fiktiv)" },
  "businessDatePolicies": [
    { "id": "demo-berlin-0500", "version": 1, "timeZone": "Europe/Berlin", "cutoffLocalTime": "05:00", "status": "assumption" }
  ],
  "venues": [
    { "id": "demo-venue-mitte", "organizationId": "demo-org-ufer", "name": "Ufer & Tisch", "city": "Berlin", "timeZone": "Europe/Berlin", "businessDatePolicyId": "demo-berlin-0500", "demoData": true },
    { "id": "demo-venue-kreuzberg", "organizationId": "demo-org-ufer", "name": "Ufer & Tisch Kreuzberg", "city": "Berlin", "timeZone": "Europe/Berlin", "businessDatePolicyId": "demo-berlin-0500", "demoData": false }
  ],
  "foreignVenueIdsForNegativeTests": ["demo-venue-fremd"],
  "devices": [
    { "id": "demo-device-iphone-1", "venueId": "demo-venue-mitte", "label": "Service-iPhone 1" }
  ],
  "registers": [
    { "id": "demo-register-1", "venueId": "demo-venue-mitte", "label": "Kasse 1" }
  ],
  "principals": [
    { "id": "demo-principal-service-device", "kind": "sharedDevice", "client": "app", "login": "service@demo.gastrone.app", "demoPassword": "ServiceDemo25", "label": "Service-Geräte Ufer & Tisch", "accessMode": "singleVenue", "venueId": "demo-venue-mitte", "accessGrants": [] },
    { "id": "demo-principal-owner-dana", "kind": "person", "client": "web", "login": "owner@demo.gastrone.app", "demoPassword": "OwnerDemo25", "staffProfileId": "demo-owner-dana", "label": "Dana", "accessMode": "singleVenue", "venueId": "demo-venue-mitte", "accessGrants": [] }
  ],
  "memberships": [
    { "id": "demo-membership-device-mitte", "principalId": "demo-principal-service-device", "organizationId": "demo-org-ufer", "venueIds": ["demo-venue-mitte"], "role": "deviceAccess", "status": "active", "version": 1 },
    { "id": "demo-membership-owner", "principalId": "demo-principal-owner-dana", "organizationId": "demo-org-ufer", "venueIds": ["demo-venue-mitte"], "role": "owner", "status": "active", "version": 2 }
  ],
  "deviceAccessGrants": ["service.order", "service.pay", "service.table.move", "service.draft.takeover", "operator.unlock.approve", "receipts.view.own", "receipts.view.register", "reports.view.register", "worktime.view.own", "register.open", "register.close", "order.void.approve", "refund.approve", "team.view", "catalog.manage", "team.pin.reset"],
  "staffProfiles": [
    { "id": "demo-owner-dana", "displayName": "Dana", "role": "owner", "venueIds": ["demo-venue-mitte"], "status": "active", "appOperator": true, "appPurpose": "administration", "pinState": "set", "webAccount": "active", "version": 3 },
    { "id": "demo-lead-mira", "displayName": "Mira", "role": "shiftLead", "venueIds": ["demo-venue-mitte"], "status": "active", "appOperator": true, "pinState": "set", "webAccount": "invited", "version": 1 },
    { "id": "demo-service-alex", "displayName": "Alex", "role": "service", "venueIds": ["demo-venue-mitte"], "status": "active", "appOperator": true, "pinState": "set", "webAccount": "none", "version": 1 },
    { "id": "demo-service-sam", "displayName": "Sam", "role": "service", "venueIds": ["demo-venue-mitte"], "status": "active", "appOperator": true, "pinState": "set", "webAccount": "none", "version": 1 },
    { "id": "demo-service-kim", "displayName": "Kim", "role": "service", "venueIds": ["demo-venue-mitte"], "status": "active", "appOperator": true, "pinState": "off", "webAccount": "none", "version": 1 },
    { "id": "demo-service-jona", "displayName": "Jona", "role": "service", "venueIds": ["demo-venue-mitte"], "status": "deactivated", "appOperator": false, "pinState": "notSet", "webAccount": "none", "version": 3 }
  ],
  "externalAccess": [
    { "id": "demo-auditor-kanzlei", "displayName": "Kanzlei Beispiel", "role": "auditor", "venueIds": ["demo-venue-mitte"], "status": "active", "webAccount": "active", "validUntil": "2026-12-31", "version": 1 }
  ],
  "appOperatorOrder": ["demo-service-alex", "demo-service-sam", "demo-service-kim", "demo-lead-mira", "demo-owner-dana"],
  "roles": {
    "owner": { "label": "Inhaber:in", "grants": ["operator.unlock.approve", "register.open", "register.close", "order.void.approve", "refund.approve", "receipts.view.venue", "reports.view.venue", "worktime.view.team", "team.view", "team.manage", "team.pin.reset", "team.roles.assign", "team.owner.manage", "catalog.manage", "venue.settings", "export.operational", "export.fiscal", "audit.view"] },
    "admin": { "label": "Administration", "grants": ["operator.unlock.approve", "receipts.view.venue", "reports.view.venue", "team.view", "team.manage", "team.pin.reset", "team.roles.assign", "catalog.manage", "export.operational", "audit.view"] },
    "shiftLead": { "label": "Schichtleitung", "grants": ["service.order", "service.pay", "service.table.move", "service.draft.takeover", "operator.unlock.approve", "register.open", "register.close", "order.void.approve", "refund.approve", "receipts.view.register", "reports.view.register", "worktime.view.own", "team.view"] },
    "service": { "label": "Service", "grants": ["service.order", "service.pay", "service.table.move", "service.draft.takeover", "receipts.view.own", "worktime.view.own"] },
    "auditor": { "label": "Revisionsleser:in", "grants": ["receipts.view.venue", "reports.view.venue", "audit.view"] }
  },
  "assignableRolesBy": {
    "owner": ["owner", "admin", "shiftLead", "service", "auditor"],
    "admin": ["service", "auditor"]
  },
  "operationalGrants": ["service.order", "service.pay", "service.table.move", "service.draft.takeover", "receipts.view.own", "worktime.view.own"],
  "grantImplies": {
    "receipts.view.venue": ["receipts.view.register", "receipts.view.own"],
    "receipts.view.register": ["receipts.view.own"],
    "reports.view.venue": ["reports.view.register"],
    "worktime.view.team": ["worktime.view.own"]
  },
  "grants": {
    "venues.select": { "label": "Ausdrücklich freigegebene Standorte auswählen", "demo": false, "package": 2 },
    "service.order": { "label": "Bestellungen aufnehmen und senden", "demo": true },
    "service.pay": { "label": "Kassieren (simuliert)", "demo": true },
    "service.table.move": { "label": "Positionen, Parteien und Tische umsetzen", "demo": true },
    "service.draft.takeover": { "label": "Fremde Entwürfe bewusst übernehmen", "demo": true },
    "operator.unlock.approve": { "label": "Gesperrte Bedienerprofile freigeben", "demo": true },
    "register.open": { "label": "Kassenlauf öffnen", "demo": false, "package": 5 },
    "register.close": { "label": "Kassenlauf schließen", "demo": false, "package": 5 },
    "order.void.approve": { "label": "Storno gesendeter Positionen genehmigen", "demo": false, "package": 4 },
    "refund.approve": { "label": "Erstattungen genehmigen", "demo": false, "package": 4 },
    "receipts.view.own": { "label": "Eigene Belege einsehen", "demo": true },
    "receipts.view.register": { "label": "Belege des Kassenlaufs einsehen", "demo": true },
    "receipts.view.venue": { "label": "Alle Belege des Betriebs einsehen", "demo": true },
    "reports.view.register": { "label": "Berichte des Kassenlaufs", "demo": false, "package": 3 },
    "reports.view.venue": { "label": "Berichte des Betriebs", "demo": true },
    "worktime.view.own": { "label": "Eigene Arbeitszeit einsehen", "demo": true },
    "worktime.view.team": { "label": "Arbeitszeiten des Teams einsehen (zweckgebunden)", "demo": false, "package": 3 },
    "team.view": { "label": "Team ansehen", "demo": true },
    "team.manage": { "label": "Profile anlegen, umbenennen, sperren, deaktivieren", "demo": true },
    "team.pin.reset": { "label": "PINs verwalten (zurücksetzen, Pflicht aktivieren, entfernen)", "demo": true },
    "team.roles.assign": { "label": "Rollen zuweisen", "demo": true },
    "team.owner.manage": { "label": "Inhaberrolle verwalten (starke Bestätigung)", "demo": true },
    "catalog.manage": { "label": "Sortiment bearbeiten", "demo": true },
    "venue.settings": { "label": "Betriebsdaten bearbeiten", "demo": true },
    "export.operational": { "label": "Operative Auszüge", "demo": false, "package": 5 },
    "export.fiscal": { "label": "DATEV-/Fiskalexporte", "demo": false, "package": 6 },
    "audit.view": { "label": "Team- und Sicherheitsverlauf einsehen", "demo": true }
  },
  "states": {
    "profileStatus": { "active": "Aktiv", "suspended": "Gesperrt (durch Betrieb)", "deactivated": "Deaktiviert (ausgeschieden)" },
    "runtimeLock": { "locked": "Vorübergehend gesperrt (PIN-Fehlversuche)" },
    "pinState": { "set": "PIN festgelegt", "off": "Ohne PIN", "resetRequired": "Neue PIN erforderlich", "notSet": "Keine App-PIN" },
    "webAccount": { "none": "Kein Webzugang", "invited": "Einladung offen", "active": "Webzugang aktiv", "expired": "Abgelaufen" },
    "membershipStatus": { "active": "Aktiv", "devicePending": "Gerätefreigabe ausstehend", "suspended": "Pausiert", "expired": "Abgelaufen" }
  },
  "servicePeriodPolicy": { "id": "demo-service-period", "version": 1, "venueId": "demo-venue-mitte", "timeZone": "Europe/Berlin", "autoStartLocal": "10:00", "plannedEndLocal": "22:00", "reminderEveryMinutes": 15, "hardEndLocal": "23:59", "status": "assumption" },
  "pinPolicyDemo": { "length": 4, "optional": true, "requiredForGrants": ["operator.unlock.approve", "order.void.approve", "refund.approve"], "managedByGrant": "team.pin.reset", "maxFailedAttempts": 3, "lockUntil": "recoveryApproval", "recoveryGrant": "operator.unlock.approve", "selfApproval": false, "persistsAcrossReload": false },
  "demoOnly": {
    "warning": "Fiktive Demo-PINs für die Partnerdemo. Nur in der ausdrücklich beschrifteten Demo-Hilfe anzeigen, nie in Zustand, Audit, Beleg oder Log speichern.",
    "pins": { "demo-service-alex": "1111", "demo-service-sam": "1111", "demo-lead-mira": "1111", "demo-owner-dana": "1111" }
  }
} as const;
