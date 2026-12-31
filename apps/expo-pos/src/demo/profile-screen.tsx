// "Profil": who is serving, the personal duty state with pause and end of work, operator switch,
// device lock and help. Profiles with the management right (owner) also find "Verwaltung" here, so
// switching between service and administration takes one tap. Everyone sets their own profile photo
// here (tap the avatar or "Profilfoto"); it stays in RAM. Demo functions sit at the very end.
import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { dutyBadge, formatDuration } from './duty';
import { canManageDevices, currentWork, hasGrant, identityFixture as f, shiftDurations } from './model';
import { PersonPhotoSheet, PhotoGlyph } from './photo-picker';
import { usePhotos } from './photo-store';
import { SessionActions } from './session-actions';
import { Shell } from './ui';
import { WorkEndSheet } from './work-end-sheet';
import { LeadershipProfile } from './leadership-ui';
import { HandoverSheet } from './handover-sheet';
import {
  Avatar,
  Banner,
  Button,
  haptic,
  ListGroup,
  ListRow,
  PressableScale,
  space,
  StatusBadge,
  Txt,
  useToast,
} from './design/index';

export function ProfileScreen() {
  const { session, act, now: sessionClock } = useDemo();
  const toast = useToast();
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => sessionClock?.() ?? new Date().toISOString());
  const [endKey, setEndKey] = useState(0);
  const [endOpen, setEndOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [photoKey, setPhotoKey] = useState(0);
  const [photoOpen, setPhotoOpen] = useState(false);
  const photos = usePhotos();
  useEffect(() => {
    const timer = setInterval(() => setNow(sessionClock?.() ?? new Date().toISOString()), 15000);
    return () => clearInterval(timer);
  }, [sessionClock]);

  const state = session!;
  const operator = state.operator!;
  const work = currentWork(state);
  const status = work?.status;
  const onDuty = status === 'working' || status === 'paused';
  const canReviewHandover = onDuty && hasGrant(state, 'service.order');
  const admin = hasGrant(state, 'catalog.manage');
  const time = shiftDurations(work?.events ?? [], now);
  const badge = dutyBadge(status);
  const photo = photos.person(operator.staffProfileId);
  const openPhoto = () => {
    setPhotoKey(k => k + 1);
    setPhotoOpen(true);
  };

  const attempt = (action: () => void) => {
    try {
      action();
      setError('');
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
    }
  };
  const togglePause = () =>
    attempt(() => {
      const event = status === 'working' ? 'pause' : 'resume';
      act({ type: 'work', event });
      toast.show({ title: event === 'pause' ? 'Pause begonnen' : 'Pause beendet' });
    });
  const leave = (type: 'switchOperator' | 'lockDevice') =>
    attempt(() => {
      act({ type });
      router.replace('/operators');
    });

  const footer = onDuty ? (
    <Button
      title={status === 'working' ? 'Pause beginnen' : 'Pause beenden'}
      icon={status === 'working' ? 'pause' : 'play'}
      onPress={togglePause}
    />
  ) : undefined;

  return (
    <Shell title="Profil" hideTitle active="profile" footer={footer}>
      <View style={styles.person}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={photo ? 'Profilfoto ändern' : 'Profilfoto hinzufügen'}
          onPress={openPhoto}
          style={styles.avatar}
        >
          <Avatar
            name={operator.name}
            colorKey={operator.staffProfileId}
            size={64}
            photoUri={photo}
            status={badge.tone === 'neutral' ? undefined : badge.tone}
          />
        </PressableScale>
        <View style={styles.personText}>
          <Txt variant="title" accessibilityRole="header">
            {operator.name}
          </Txt>
          <Txt variant="callout" tone="secondary">
            {f.roles[operator.role].label}
          </Txt>
          <StatusBadge label={badge.label} tone={badge.tone} size="sm" />
        </View>
      </View>

      {error ? <Banner tone="critical">{error}</Banner> : null}

      <ListGroup title="Dienst">
        {onDuty ? <ListRow title="Im Dienst" value={formatDuration(time.workMs)} /> : null}
        {onDuty ? <ListRow title="Pause" value={formatDuration(time.pauseMs)} /> : null}
        {canReviewHandover ? (
          <ListRow title="Übergabe prüfen" icon="tasks" onPress={() => setHandoverOpen(true)} />
        ) : null}
        {onDuty ? (
          <ListRow
            title="Arbeitsende bestätigen"
            icon="log-out"
            onPress={() => {
              setEndKey(k => k + 1);
              setEndOpen(true);
            }}
          />
        ) : (
          <ListRow title="Dienst beginnen" icon="play" onPress={() => router.replace('/shift')} />
        )}
      </ListGroup>

      <ListGroup separatorInset={56}>
        <ListRow title="Meine Arbeitszeit" icon="clock" onPress={() => router.replace('/shift')} />
        <ListRow
          title="Profilfoto"
          value={photo ? 'Ändern' : 'Hinzufügen'}
          leading={
            <View style={styles.lead}>
              <PhotoGlyph name="camera" />
            </View>
          }
          onPress={openPhoto}
        />
        {admin ? (
          <ListRow
            title="Verwaltung"
            subtitle="Artikel, Warengruppen und PINs"
            icon="settings"
            onPress={() => router.replace('/administration')}
          />
        ) : null}
        <LeadershipProfile />
        {!admin && canManageDevices(state) ? (
          <ListRow title={hasGrant(state, 'register.open') ? 'Drucker & Belege' : 'Stationsdrucker'} icon="receipt" onPress={() => router.push('/devices')} />
        ) : null}
        <ListRow title="Bediener wechseln" icon="swap" onPress={() => leave('switchOperator')} />
        <ListRow title="Gerät sperren" icon="lock" onPress={() => leave('lockDevice')} />
        <ListRow title="Hilfe" icon="help" onPress={() => router.push('/help')} />
      </ListGroup>

      <SessionActions title="Demo" />

      {photoKey > 0 ? (
        <PersonPhotoSheet
          key={photoKey}
          staffProfileId={operator.staffProfileId}
          name={operator.name}
          visible={photoOpen}
          onClose={() => setPhotoOpen(false)}
        />
      ) : null}
      {canReviewHandover && handoverOpen ? (
        <HandoverSheet session={state} at={sessionClock?.() ?? now} onClose={() => setHandoverOpen(false)} />
      ) : null}
      {endKey > 0 ? <WorkEndSheet key={endKey} visible={endOpen} onClose={() => setEndOpen(false)} /> : null}
    </Shell>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
  personText: { flex: 1, minWidth: 0, gap: 2 },
  avatar: { borderRadius: 32 },
  lead: { width: 22, alignItems: 'center', justifyContent: 'center' },
});
