import React, { useState } from 'react';
import { View } from 'react-native';
import { useDemo } from './context';
import { Banner, Button, Checkbox, Chip, Field, ListGroup, ListRow, Sheet, space, Txt, useToast } from './design/index';
import { eligibleLeadershipProfiles, type LeadershipAction } from './leadership';
import { assignmentIsOpen, leadershipAtVenue, leadershipEnd, type LeadershipAssignment, type LeadershipDuration, type LeadershipRequest } from './leadership-policy';
import { pinCredential } from './pin-verifier';
import { berlinInput, berlinLocalCandidates } from './time';

const durations: { value: LeadershipDuration | 'permanent'; label: string }[] = [
  { value: '12h', label: '12 Stunden' }, { value: '24h', label: '24 Stunden' },
  { value: '7d', label: '7 Tage' }, { value: 'permanent', label: 'Unbefristet' },
];
const durationName = (value: LeadershipDuration | 'permanent') => durations.find(item => item.value === value)!.label;
const assignmentLabel = { scheduled: 'Geplant', active: 'Aktiv', expired: 'Abgelaufen', revoked: 'Widerrufen', invalidated: 'Zugang geändert' };
const requestLabel = { pending: 'Offen', approved: 'Angenommen', declined: 'Abgelehnt', withdrawn: 'Zurückgenommen' };
const displayDate = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' });
const timestamp = (at: string) => displayDate.format(new Date(at));
const endingDetail = (item: LeadershipAssignment) => item.endedAt
  ? `Ende ${timestamp(item.endedAt)} · ${item.endedBy ? `von ${item.endedBy}` : 'automatisch'}`
  : `Freigegeben von ${item.grantedBy}`;
const assignmentTime = (item: LeadershipAssignment) =>
  `Ab ${timestamp(item.startsAt)} · ${item.endsAt ? `bis ${timestamp(item.endsAt)}` : 'unbefristet'}`;

function LeadershipRights() {
  const { session } = useDemo();
  return (
    <Banner title="Rechte der Vertretung">
      Serviceschicht öffnen und beenden, Stationsdrucker für Küche und Bar verwalten, Artikel als ausverkauft
      melden oder freigeben und Tische nach bestätigter Reinigung ohne offene Posten freigeben.
      Finanz- und Verwaltungsrechte sind ausgeschlossen.
      {session?.serviceOnly ? ' In der Service-Demo bleiben offene Bestellungen bestehen. Sie sperren den Schichtabschluss.' : ''}
    </Banner>
  );
}

function DurationChips({ value, onChange, permanent = false }: {
  value: LeadershipDuration | 'permanent';
  onChange: (value: LeadershipDuration | 'permanent') => void;
  permanent?: boolean;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Dauer" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
      {durations.filter(item => permanent || item.value !== 'permanent').map(item => (
        <Chip key={item.value} label={item.label} selected={value === item.value} onPress={() => onChange(item.value)} />
      ))}
    </View>
  );
}

function useLeadershipAction() {
  const { session, act } = useDemo();
  const toast = useToast();
  const [error, setError] = useState('');
  function run(command: LeadershipAction['command'], revision: number, done: string, close: () => void) {
    try {
      act({ type: 'leadership', expectedRevision: revision, command,
        key: `${session!.id}:${session!.operator!.id}:${revision}:${command.kind}` });
      setError('');
      close();
      toast.show({ tone: 'positive', title: done });
    } catch (issue) {
      setError((issue as Error).message);
    }
  }
  return { run, error };
}

export function LeadershipProfile() {
  const { session } = useDemo();
  const s = session!;
  const actor = s.operator!;
  const [open, setOpen] = useState(false);
  if (!eligibleLeadershipProfiles(s).some(p => p.id === actor.staffProfileId)) return null;
  const state = leadershipAtVenue(s);
  const ownGrants = state.assignments.filter(item => item.staffId === actor.staffProfileId);
  const ownRequests = state.requests.filter(item => item.staffId === actor.staffProfileId);
  const assignment = ownGrants.findLast(assignmentIsOpen) ?? ownGrants.at(-1);
  const request = ownRequests.at(-1);
  const live = assignment && assignmentIsOpen(assignment) ? assignment : undefined;
  const latest = request && (request.status === 'pending' || !assignment || request.requestedAt > assignment.grantedAt) ? request : assignment;
  const subtitle = live ? `${assignmentLabel[live.status]} · ${assignmentTime(live)}`
    : latest && 'duration' in latest ? requestLabel[latest.status]
      : latest ? assignmentLabel[latest.status] : '12 Stunden, 24 Stunden oder 7 Tage';
  return (
    <>
      <ListRow title="Schichtvertretung" subtitle={subtitle} icon="clock" onPress={() => setOpen(true)} />
      {open ? (
        <LeadershipProfileSheet request={request} assignment={assignment} revision={state.revision} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function LeadershipProfileSheet({ request, assignment, revision, onClose }: {
  request?: LeadershipRequest; assignment?: LeadershipAssignment; revision: number; onClose: () => void;
}) {
  const { session } = useDemo();
  const { run, error } = useLeadershipAction();
  const [duration, setDuration] = useState<LeadershipDuration>('12h');
  const openRequest = request?.status === 'pending';
  const openAssignment = !!assignment && assignmentIsOpen(assignment);
  const pin = pinCredential(session!, session!.operator!.staffProfileId);
  const footer = openRequest ? <Button title="Antrag zurücknehmen" variant="secondary"
    onPress={() => run({ kind: 'withdraw', requestId: request.id }, revision, 'Antrag zurückgenommen', onClose)} />
    : openAssignment ? undefined : <Button title="Vertretung beantragen"
      onPress={() => run({ kind: 'request', duration }, revision, 'Antrag gesendet', onClose)} />;
  return (
    <Sheet visible title="Schichtvertretung" onClose={onClose} footer={footer}>
      <LeadershipRights />
      {request ? <ListRow title={`Antrag · ${requestLabel[request.status]}`}
        subtitle={`${durationName(request.duration)} · ${timestamp(request.decidedAt ?? request.requestedAt)}`} /> : null}
      {assignment ? <ListRow title={`Freigabe · ${assignmentLabel[assignment.status]}`}
        subtitle={`${assignmentTime(assignment)} · ${endingDetail(assignment)}`} /> : null}
      {pin.state !== 'set' ? <Banner>Vor der Freigabe brauchst du eine eigene PIN. Die Inhaberrolle kann die PIN-Einrichtung starten.</Banner> : null}
      {openAssignment || openRequest ? null : <DurationChips value={duration} onChange={value => {
        if (value !== 'permanent') setDuration(value);
      }} />}
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

type Selection =
  | { kind: 'request'; request: LeadershipRequest; credentialVersion: number; revision: number }
  | { kind: 'direct'; staffId: string; displayName: string; credentialVersion: number; revision: number }
  | { kind: 'revoke'; assignment: LeadershipAssignment; revision: number };

export function LeadershipAdministration() {
  const { session } = useDemo();
  const state = session!;
  const { revision, requests, assignments } = leadershipAtVenue(state);
  const [selection, setSelection] = useState<Selection | null>(null);
  const pending = requests.filter(request => request.status === 'pending');
  const open = assignments.filter(assignmentIsOpen);
  const decisions = requests.filter(request => request.status === 'declined' || request.status === 'withdrawn');
  const completed = assignments.filter(item => !assignmentIsOpen(item));
  const available = eligibleLeadershipProfiles(state).filter(profile =>
    !open.some(item => item.staffId === profile.id) && !pending.some(item => item.staffId === profile.id));
  return (
    <>
      <ListGroup title="Offene Anträge">
        {pending.length ? pending.map(request => (
          <ListRow key={request.id} title={request.displayName}
            subtitle={`${durationName(request.duration)} · ${timestamp(request.requestedAt)}`}
            onPress={() => setSelection({ kind: 'request', request, revision, credentialVersion: pinCredential(state, request.staffId).version })} />
        )) : <ListRow title="Keine offenen Anträge" />}
      </ListGroup>
      {open.length ? <ListGroup title="Geplant und aktiv">
        {open.map(assignment => <ListRow key={assignment.id} title={assignment.displayName}
          value={assignmentLabel[assignment.status]} subtitle={assignmentTime(assignment)}
          onPress={() => setSelection({ kind: 'revoke', assignment, revision })} />)}
      </ListGroup> : null}
      {available.length ? <ListGroup title="Direkt einsetzen">
        {available.map(profile => {
          const pin = pinCredential(state, profile.id);
          const locked = state.lockedProfiles.includes(profile.id);
          return <ListRow key={profile.id} title={profile.displayName}
            subtitle={locked ? 'Profil gesperrt' : pin.state !== 'set' ? 'Zuerst PIN unter „PINs“ einrichten' : 'Dauer und Beginn auswählen'}
            disabled={locked || pin.state !== 'set'}
            onPress={() => setSelection({ kind: 'direct', staffId: profile.id, displayName: profile.displayName,
              credentialVersion: pin.version, revision })} />;
        })}
      </ListGroup> : null}
      {completed.length || decisions.length ? <ListGroup title="Verlauf">
        {[...completed].reverse().map(item => <ListRow key={item.id} title={item.displayName}
          value={assignmentLabel[item.status]} subtitle={endingDetail(item)} />)}
        {[...decisions].reverse().map(item => <ListRow key={item.id} title={item.displayName} value={requestLabel[item.status]}
          subtitle={`${item.decidedBy} · ${timestamp(item.decidedAt!)} · ${durationName(item.duration)}`} />)}
      </ListGroup> : null}
      {selection ? <LeadershipAdminSheet selection={selection} onClose={() => setSelection(null)} /> : null}
    </>
  );
}

function LeadershipAdminSheet({ selection, onClose }: { selection: Selection; onClose: () => void }) {
  const { session, now } = useDemo();
  const { run, error } = useLeadershipAction();
  const [duration, setDuration] = useState<LeadershipDuration | 'permanent'>(selection.kind === 'request' ? selection.request.duration : '12h');
  const [schedule, setSchedule] = useState(false);
  const [date, setDate] = useState(() => berlinInput(now?.() ?? new Date().toISOString()).date);
  const [time, setTime] = useState('');
  const [inputError, setInputError] = useState('');
  if (selection.kind === 'revoke') {
    return (
      <Sheet visible title="Freigabe widerrufen?" description={selection.assignment.displayName} onClose={onClose}
        footer={<Button title="Freigabe widerrufen" variant="danger" onPress={() =>
          run({ kind: 'revoke', assignmentId: selection.assignment.id }, selection.revision, 'Freigabe widerrufen', onClose)} />}>
        <Txt tone="secondary">{assignmentTime(selection.assignment)}</Txt>
        {error ? <Banner tone="critical">{error}</Banner> : null}
      </Sheet>
    );
  }
  const request = selection.kind === 'request' ? selection.request : undefined;
  const staffId = selection.kind === 'direct' ? selection.staffId : selection.request.staffId;
  const name = selection.kind === 'direct' ? selection.displayName : selection.request.displayName;
  const pinReady = pinCredential(session!, staffId).state === 'set' && !session!.lockedProfiles.includes(staffId);
  const candidates = schedule ? berlinLocalCandidates(date, time) : [];
  const previewStart = schedule ? (candidates.length === 1 ? candidates[0] : undefined) : now?.() ?? new Date().toISOString();
  const previewEnd = previewStart ? leadershipEnd(previewStart, duration) : undefined;
  const approve = () => {
    setInputError('');
    if (schedule && candidates.length !== 1) {
      setInputError('Bitte ein gültiges lokales Datum und eine eindeutige Berliner Uhrzeit angeben.');
      return;
    }
    run({ kind: 'grant', staffId, credentialVersion: selection.credentialVersion, duration,
      ...(schedule ? { startsAt: candidates[0] } : {}), ...(request ? { requestId: request.id } : {}) },
    selection.revision, schedule ? 'Freigabe geplant' : 'Schichtvertretung freigegeben', onClose);
  };
  return (
    <Sheet visible title={request ? 'Antrag entscheiden' : 'Schichtvertretung freigeben'} description={name} onClose={onClose}
      footer={<>
        <Button title={request ? 'Antrag annehmen' : 'Freigabe bestätigen'} disabled={!pinReady} onPress={approve} />
        {request ? <Button title="Antrag ablehnen" variant="secondary"
          onPress={() => run({ kind: 'decline', requestId: request.id }, selection.revision, 'Antrag abgelehnt', onClose)} /> : null}
      </>}>
      {pinReady ? null : <Banner tone="attention">Unter „PINs“ die Einrichtung starten oder das Profil entsperren.</Banner>}
      {request ? <Txt variant="headline">{durationName(request.duration)}</Txt> : <DurationChips value={duration} onChange={setDuration} permanent />}
      <Checkbox label="Beginn planen" checked={schedule} onChange={setSchedule} />
      {schedule ? <>
        <Field label="Datum (JJJJ-MM-TT)" value={date} onChangeText={setDate} />
        <Field label="Berliner Uhrzeit (HH:MM)" value={time} onChangeText={setTime} placeholder="18:00" />
      </> : null}
      {previewStart ? (
        <ListGroup title="Zeitraum in Berliner Zeit">
          <ListRow title="Beginn" subtitle={schedule ? timestamp(previewStart) : `Sofort bei Bestätigung · ca. ${timestamp(previewStart)}`} />
          <ListRow title="Ende" subtitle={previewEnd ? timestamp(previewEnd) : 'Unbefristet'} />
        </ListGroup>
      ) : <Txt tone="secondary">Gib Datum und Uhrzeit ein, um den Zeitraum zu prüfen.</Txt>}
      <LeadershipRights />
      {error || inputError ? <Banner tone="critical">{inputError || error}</Banner> : null}
    </Sheet>
  );
}
