// "Heute" on the terminal: the operational state of this venue at a glance before anyone enters a
// PIN. Three rows: the business shift (offen, noch nicht geöffnet, geschlossen), occupied tables and
// who is on duty. Read-only, no amounts. Opening a shift stays on the shift screen.
import React from 'react';
import { activePeriod, appProfiles, openServiceTables, roomTables } from './model';
import type { Session } from './model';
import { berlinClock } from './time';
import { ListGroup, ListRow, StatusBadge } from './design/index';
import type { Tone } from './design/index';

type Facts = { shift: { label: string; tone: Tone; detail: string }; tables: string; onDuty: string };

/** "Dana", "Dana und Mira", "Dana, Mira und Kim"; more than three people as a count. */
function people(names: string[]) {
  if (!names.length) return 'Noch niemand';
  if (names.length > 3) return `${names.length} Personen`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
}

export function todayFacts(s: Session, now = new Date().toISOString()): Facts {
  const period = activePeriod(s);
  const shift: Facts['shift'] = !period
    ? { label: 'Nicht geplant', tone: 'neutral', detail: '' }
    : period.status === 'open'
      ? {
          label: 'Offen',
          tone: 'positive',
          detail: `Seit ${berlinClock(period.startedAt ?? period.scheduledStartAt, now)}`,
        }
      : period.status === 'scheduled'
        ? {
            label: 'Noch nicht geöffnet',
            tone: 'attention',
            detail: `Öffnet um ${berlinClock(period.scheduledStartAt, now)}`,
          }
        : {
            label: 'Geschlossen',
            tone: 'neutral',
            detail: period.endedAt ? `Seit ${berlinClock(period.endedAt, now)}` : '',
          };
  // Counter orders have no table; the count stays about the room plan.
  const total = roomTables(s).length;
  const busy = s.receptionOnly ? roomTables(s).filter(t => t.status !== 'free').length
    : openServiceTables(s).filter(t => !t.counter).length;
  const venueId = s.deviceAccess?.venueId;
  const onDuty = appProfiles(s)
    .filter(p => {
      const work = s.workSessions.findLast(w => w.staffProfileId === p.id && w.venueId === venueId);
      return work?.status === 'working' || work?.status === 'paused';
    })
    .map(p => p.displayName);
  return {
    shift,
    tables: s.receptionOnly
      ? busy === 0 ? 'Keine Übergabe' : `${busy} von ${total} mit Übergabe`
      : busy === 0 ? `Alle ${total} frei` : `${busy} von ${total} belegt`,
    onDuty: people(onDuty),
  };
}

export function TodayPanel({ session, now }: { session: Session; now?: string }) {
  const facts = todayFacts(session, now);
  return (
    <ListGroup title="Heute">
      <ListRow
        title="Schicht"
        subtitle={facts.shift.detail || undefined}
        trailing={<StatusBadge label={facts.shift.label} tone={facts.shift.tone} size="sm" />}
      />
      <ListRow title="Tische" value={facts.tables} />
      <ListRow title="Im Dienst" value={facts.onDuty} />
    </ListGroup>
  );
}
