import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { pickArticleImage } from './article-image';
import { ArticlePhoto } from './article-photo';
import { Button, Shimmer, Txt, color, radius, space } from './design/index';
import { cameraAvailable, type PhotoSource } from './pick-image';

type Props = {
  shown: string | null;
  /** `shown` ist die Adresse des gespeicherten Fotos. Lädt sie nicht, geht es hier weiter. */
  stored?: { failed: () => void };
  /** Zustand des gespeicherten Bilds. Ohne Angabe wird keins geladen. */
  status?: 'loading' | 'ready' | 'failed';
  disabled: boolean; error?: string; reload: () => void; change: (photo: string | null) => void;
  /** Zurück zum gespeicherten Bild, solange die Änderung nicht gespeichert ist. */
  restore?: () => void;
};
/** Kleine Vorschau im Format 4:3 mit den Wegen daneben. */
export function ArticlePicture({ shown, stored, status, disabled, error, reload, change, restore }: Props) {
  const [picking, setPicking] = useState(false);
  const [failure, setFailure] = useState('');
  async function pick(source: PhotoSource) {
    if (picking) return;
    setPicking(true);
    setFailure('');
    const result = await pickArticleImage(source);
    setPicking(false);
    if (result.status === 'picked') change(result.photo);
    else if (result.status === 'failed') setFailure(result.message);
  }
  const action = (title: string, onPress: () => void, destructive = false) => (
    <Button title={title} size="xs" variant="secondary" destructive={destructive} disabled={disabled || picking} onPress={onPress} />
  );
  const text = failure || error;
  return (
    <View style={styles.box}>
      <Txt variant="callout" weight="semibold" tone="secondary">Bild</Txt>
      <View style={styles.row}>
        <View style={styles.frame}>
          {shown ? <ArticlePhoto uri={shown} style={styles.photo} cached={!!stored} onFailed={stored?.failed} />
            : status === 'loading' ? <Shimmer height={frame.height} cornerRadius={0} />
            : <Txt variant="caption" tone="secondary" align="center">{status === 'failed' ? 'Nicht geladen' : 'Kein Bild'}</Txt>}
        </View>
        <View style={styles.actions}>
          {status === 'failed' ? action('Bild erneut laden', reload) : null}
          {action(shown ? 'Anderes Foto wählen' : 'Foto auswählen', () => void pick('library'))}
          {cameraAvailable() ? action('Foto aufnehmen', () => void pick('camera')) : null}
          {shown ? action('Bild entfernen', () => { setFailure(''); change(null); }, true) : null}
          {restore ? action('Bisheriges Bild behalten', restore) : null}
        </View>
      </View>
      {text ? <Txt variant="callout" tone="critical" accessibilityRole="alert">{text}</Txt> : null}
    </View>
  );
}

const frame = { width: 112, height: 84 };
const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  frame: { ...frame, justifyContent: 'center', overflow: 'hidden', borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: color.surfaceSunken },
  photo: { width: '100%', height: '100%' },
  // Abstand so, dass sich die 44 hohen Tippflächen der 30 hohen Knöpfe nicht überlappen.
  actions: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: 14 },
});
