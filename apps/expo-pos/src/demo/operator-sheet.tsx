// PIN step of one profile on the terminal. Four states, derived from the session: enter PIN, set own
// new PIN after a reset, locked after failed attempts, and recovery approval by another authorised
// person. The rules live in access.ts; this file only presents them. On the iPhone the step is a
// bottom sheet; on the iPad (`inline`) it stands in the side panel next to the people, so switching
// to another person is one tap on their tile.
import React, { useState } from 'react';
import { router } from 'expo-router';
import { useDemo } from './context';
import { appProfiles, entryRoute, identityFixture as f } from './model';
import { usePhotos } from './photo-store';
import { pinCredential } from './pin-verifier';
import { StyleSheet, View } from 'react-native';
import {
  Avatar,
  Banner,
  Button,
  EnterItem,
  Field,
  haptic,
  IconButton,
  ListGroup,
  ListRow,
  PinPad,
  Sheet,
  space,
  Txt,
  useToast,
} from './design/index';

type FrameProps = { title: string; description?: string; footer?: React.ReactNode; children: React.ReactNode };

/** Inline presentation: person, title and close in one head row, then the same content as the sheet. */
function InlineStep({
  avatar,
  onClose,
  title,
  description,
  footer,
  children,
}: FrameProps & { avatar: React.ReactNode; onClose: () => void }) {
  return (
    <EnterItem style={styles.inline}>
      <View style={styles.head}>
        {avatar}
        <View style={styles.headText}>
          <Txt variant="title" accessibilityRole="header">
            {title}
          </Txt>
          {description ? (
            <Txt variant="callout" tone="secondary">
              {description}
            </Txt>
          ) : null}
        </View>
        <IconButton icon="x" accessibilityLabel="Anderes Profil" onPress={onClose} />
      </View>
      {children}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </EnterItem>
  );
}

const message = (e: unknown) => (e as Error).message;

/**
 * Who helps with a forgotten PIN. People who reset PINs themselves (the owner) cannot reset their
 * own in the app (`managePin` excludes the own profile); their way is the team area of the owner web.
 */
export function forgotPinHint(role: keyof typeof f.roles | undefined) {
  return role && (f.roles[role].grants as readonly string[]).includes('team.pin.reset')
    ? 'PIN vergessen? Im Besitzer-Web unter Team zurücksetzen.'
    : 'PIN vergessen? Frag Dana.';
}

export function OperatorSheet({
  profileId,
  visible,
  onClose,
  inline = false,
}: {
  profileId: string;
  visible: boolean;
  onClose: () => void;
  /** Present in place (iPad side panel) instead of a sheet. */
  inline?: boolean;
}) {
  const { session, act } = useDemo();
  const toast = useToast();
  const photos = usePhotos();
  const profiles = appProfiles(session!);
  const profile = profiles.find(p => p.id === profileId);
  const approvers = profiles.filter(
    p => p.id !== profileId && (f.roles[p.role].grants as readonly string[]).includes('operator.unlock.approve'),
  );
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [recovery, setRecovery] = useState(false);
  const [approver, setApprover] = useState(
    () => (approvers.find(p => p.id === 'demo-lead-mira') ?? approvers[0])?.id ?? '',
  );
  const [reason, setReason] = useState('Person persönlich bestätigt');

  const name = profile?.displayName ?? '';
  const role = profile ? f.roles[profile.role].label : '';
  const locked = session!.lockedProfiles.includes(profileId);
  const credential = pinCredential(session!, profileId);
  const mode = locked
    ? recovery
      ? 'recovery'
      : 'locked'
    : credential.state === 'resetRequired'
      ? 'newPin'
      : 'pin';
  const approverName = approvers.find(p => p.id === approver)?.displayName ?? '';
  const photo = (size: number) => (
    <Avatar name={name} colorKey={profileId} size={size} photoUri={photos.person(profileId)} />
  );
  const frame = ({ children, ...props }: FrameProps) =>
    inline ? (
      <InlineStep avatar={photo(56)} onClose={onClose} {...props}>
        {children}
      </InlineStep>
    ) : (
      <Sheet visible={visible} onClose={() => {
        setPin('');
        setFirstPin('');
        setError('');
        setRecovery(false);
        onClose();
      }} {...props}>
        {children}
      </Sheet>
    );

  const fail = (text: string) => {
    setError(text);
    setAttempt(a => a + 1);
    setPin('');
  };
  const typed = (value: string) => {
    setPin(value);
    if (value) setError('');
  };
  const unlock = (value: string) => {
    try {
      const next = act({ type: 'unlock', staffProfileId: profileId, pin: value });
      setPin('');
      router.replace(entryRoute(next));
    } catch (e) {
      fail(message(e));
    }
  };
  const setOwnPin = (value: string) => {
    if (!firstPin) {
      setFirstPin(value);
      setPin('');
      setError('');
      return;
    }
    const first = firstPin;
    setFirstPin('');
    try {
      if (value !== first) throw new Error('Die PIN-Eingaben stimmen nicht überein. Gib die neue PIN erneut ein.');
      act({ type: 'setNewPin', staffProfileId: profileId, pin: value, expectedVersion: credential.version });
      const next = act({ type: 'unlock', staffProfileId: profileId, pin: value });
      setPin('');
      setError('');
      router.replace(entryRoute(next));
    } catch (e) {
      fail(message(e));
    }
  };
  const approve = (value: string) => {
    try {
      act({
        type: 'approveRecovery',
        lockedProfileId: profileId,
        approverId: approver,
        approverPin: value,
        reason,
      });
      setPin('');
      setError('');
      setRecovery(false);
      haptic.success();
      toast.show({ title: 'Profil freigegeben', detail: `${name} kann die PIN wieder eingeben.` });
    } catch (e) {
      fail(message(e));
    }
  };

  if (mode === 'recovery') {
    return frame({
      title: `${name} freigeben`,
      description: 'Eine berechtigte Person bestätigt mit ihrer eigenen PIN.',
      footer: <Button title="Zurück" variant="secondary" onPress={() => setRecovery(false)} />,
      children: (
        <>
          <ListGroup title="Freigabe durch">
            {approvers.map(p => (
              <ListRow
                key={p.id}
                title={p.displayName}
                subtitle={f.roles[p.role].label}
                control="radio"
                checked={approver === p.id}
                onPress={() => {
                  setApprover(p.id);
                  setPin('');
                  setError('');
                }}
              />
            ))}
          </ListGroup>
          <Field label="Grund" value={reason} onChangeText={setReason} maxLength={120} />
          <PinPad
            disabled={!visible}
            value={pin}
            onChange={typed}
            onComplete={approve}
            error={error || null}
            errorKey={attempt}
            hint={`PIN von ${approverName}`}
            accessibilityLabel={`PIN von ${approverName}`}
          />
        </>
      ),
    });
  }

  if (mode === 'locked') {
    return frame({
      title: name,
      description: role,
      footer: (
        <>
          <Button
            title="Freigabe durch berechtigte Person"
            icon="unlock"
            onPress={() => {
              setRecovery(true);
              setPin('');
              setError('');
            }}
          />
          <Button title="Anderes Profil" variant="secondary" onPress={onClose} />
        </>
      ),
      children: (
        <Banner tone="attention" title="Profil vorübergehend gesperrt">
          Nach mehreren falschen PIN-Eingaben ist das Profil gesperrt. Eine berechtigte Person gibt es frei.
        </Banner>
      ),
    });
  }

  if (mode === 'newPin') {
    return frame({
      title: name,
      description: `Neue PIN festlegen. Nur ${name} selbst gibt sie ein.`,
      children: (
        <>
          <PinPad
            disabled={!visible}
            key={firstPin ? 'repeat' : 'first'}
            value={pin}
            onChange={typed}
            onComplete={setOwnPin}
            error={error || null}
            errorKey={attempt}
            hint={firstPin ? 'Neue PIN wiederholen' : 'Eigene neue PIN, vier Ziffern'}
            accessibilityLabel={firstPin ? 'Neue PIN wiederholen' : 'Eigene neue PIN'}
          />
          <Txt variant="caption" tone="secondary" align="center">
            Schritt {firstPin ? 2 : 1} von 2
          </Txt>
        </>
      ),
    });
  }

  return frame({
    title: name,
    description: role,
    children: (
      <>
        {/* The inline head already shows the person; the sheet shows them above the keys. */}
        {inline ? null : <View style={styles.who}>{photo(64)}</View>}
        <PinPad
          disabled={!visible}
          value={pin}
          onChange={typed}
          onComplete={unlock}
          error={error || null}
          errorKey={attempt}
          hint={forgotPinHint(profile?.role)}
          accessibilityLabel={`PIN für ${name}`}
        />
      </>
    ),
  });
}

const styles = StyleSheet.create({
  who: { alignItems: 'center' },
  inline: { gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  footer: { gap: space.xs },
});
