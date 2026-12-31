// Photo pieces shared by the profile and the administration: the rows "Foto auswählen", "Foto
// aufnehmen", "Foto entfernen", the sheet for a person's photo and the round photo button for list
// rows. Picking goes through ./pick-image, storing through ./photo-store (RAM only).
//
// The two glyphs below use path data of Lucide 0.577.0 (camera, image), drawn like the kit icons.
// ISC License. Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of
// Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026.
// Permission to use, copy, modify, and/or distribute this software for any purpose with or without
// fee is hereby granted, provided that the above copyright notice and this permission notice appear
// in all copies. THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useDemo } from './context';
import { cameraAvailable, pickImage, PhotoShape, PhotoSource } from './pick-image';
import { canChangePhoto, photoRightMessage, PhotoTarget, usePhotos } from './photo-store';
import {
  Avatar,
  Banner,
  color,
  haptic,
  ListGroup,
  ListRow,
  PressableScale,
  radius,
  Sheet,
  space,
  useToast,
} from './design/index';

type GlyphName = 'camera' | 'image';

/** Line glyph in the stroke and size of the kit icons (22 pt in rows). */
export function PhotoGlyph({ name, size = 22, tint = color.inkSecondary }: {
  name: GlyphName;
  size?: number;
  tint?: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={tint}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      pointerEvents="none"
      accessible={false}
      style={styles.glyph}
    >
      {name === 'camera' ? (
        <>
          <Path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" />
          <Circle cx="12" cy="13" r="3" />
        </>
      ) : (
        <>
          <Rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
          <Circle cx="9" cy="9" r="2" />
          <Path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
        </>
      )}
    </Svg>
  );
}

/** Row-leading box so custom glyphs line up with kit row icons. */
function Lead({ children }: { children: React.ReactNode }) {
  return <View style={styles.lead}>{children}</View>;
}

export interface PhotoActionsProps {
  shape: PhotoShape;
  hasPhoto: boolean;
  /** Receives the local address of the picked photo. Throwing shows the message as a banner. */
  onPicked: (uri: string) => void;
  onRemove: () => void;
}

/** Choose, take or remove a photo. Cancel stays silent; denial and errors explain the next step. */
export function PhotoActions({ shape, hasPhoto, onPicked, onRemove }: PhotoActionsProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async (source: PhotoSource) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    const result = await pickImage(source, shape);
    setBusy(false);
    if (result.status === 'canceled') return;
    if (result.status !== 'picked') {
      haptic.error();
      setMessage(result.message);
      return;
    }
    try {
      onPicked(result.uri);
    } catch (e) {
      haptic.error();
      setMessage((e as Error).message);
    }
  };
  return (
    <>
      <ListGroup separatorInset={56}>
        <ListRow
          title="Foto auswählen"
          leading={<Lead><PhotoGlyph name="image" /></Lead>}
          disabled={busy}
          onPress={() => run('library')}
        />
        {cameraAvailable() ? (
          <ListRow
            title="Foto aufnehmen"
              leading={<Lead><PhotoGlyph name="camera" /></Lead>}
            disabled={busy}
            onPress={() => run('camera')}
          />
        ) : null}
        {hasPhoto ? (
          <ListRow
            title="Foto entfernen"
              icon="trash"
            destructive
            chevron={false}
            disabled={busy}
            onPress={onRemove}
          />
        ) : null}
      </ListGroup>
      {message ? <Banner tone="attention">{message}</Banner> : null}
    </>
  );
}

export interface PersonPhotoSheetProps {
  staffProfileId: string;
  name: string;
  visible: boolean;
  onClose: () => void;
}

/** Profile photo of one person: own photo from the profile, others' from the administration. */
export function PersonPhotoSheet({ staffProfileId, name, visible, onClose }: PersonPhotoSheetProps) {
  const { session } = useDemo();
  const photos = usePhotos();
  const toast = useToast();
  const [error, setError] = useState('');
  const target: PhotoTarget = { kind: 'person', id: staffProfileId };
  const own = session?.operator?.staffProfileId === staffProfileId;
  const photo = photos.person(staffProfileId);
  const subject = own ? 'Profilfoto' : `Foto von ${name}`;
  const finish = (title: string) => {
    haptic.success();
    onClose();
    toast.show({ title });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={subject}>
      <View style={styles.portrait}>
        <Avatar name={name} colorKey={staffProfileId} size={112} photoUri={photo} />
      </View>
      {canChangePhoto(session, target) ? (
        <PhotoActions
          shape="square"
          hasPhoto={!!photo}
          onPicked={uri => {
            photos.set(session, target, uri);
            finish(own ? 'Profilfoto gespeichert' : `Foto von ${name} gespeichert`);
          }}
          onRemove={() => {
            try {
              photos.remove(session, target);
              finish(own ? 'Profilfoto entfernt' : `Foto von ${name} entfernt`);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
      ) : (
        <Banner tone="info">{photoRightMessage.person}</Banner>
      )}
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

/** Round quiet button with the camera glyph, for list rows ("Foto von Alex ändern"). */
export function PhotoButton({ accessibilityLabel, onPress }: { accessibilityLabel: string; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed ? styles.buttonPressed : null]}
    >
      <PhotoGlyph name="camera" tint={color.ink} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  glyph: { flexShrink: 0 },
  lead: { width: 22, alignItems: 'center', justifyContent: 'center' },
  portrait: { alignItems: 'center', paddingVertical: space.xs },
  button: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { backgroundColor: color.surfaceSunken },
});
