// Gemeinsame Teile der Einstellungsbereiche: Rahmen mit Liste und Maske, Hinweise zum Speichern und die Leiste darunter.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { sheetSettled, useFreshView } from './cafe-fresh';
import { SmallInput } from './cafe-input';
import type { Saved } from './cafe-menu-client';
import { Unconfirmed } from './cafe-menu-list';
import type { Way } from './cafe-protocol';
import { fullTime, typedTime } from './cafe-venue';
import { useWay, type WayClient } from './cafe-way';
import { Banner, Button, EmptyState, IconButton, Shimmer, Txt, space } from './design/index';
import { SharedFrame, type Done, type ShiftView } from './shared-frame';

/** Was jeder Bereich vom Rahmen der Einstellungen bekommt. */
export type PageProps = {
  frame: ShiftView; done?: Done; online: boolean;
  /** Platz für die Maske neben der Liste. */
  beside: boolean;
  /** Eine Ebene hinauf, am iPad fehlt sie, weil die Navigation links steht. */
  up?: () => void;
  back?: React.ReactNode;
  /** Jeder Weg aus einer Maske heraus. Fragt nach, wenn sonst eine Eingabe verloren ginge. */
  leave: (next: () => void) => void;
  finish: (work: Promise<Saved | undefined>) => void;
  /** Die Rückfrage „Änderungen verwerfen?“ steht gerade da. Ein eigenes Blatt macht ihr so lange Platz. */
  asking?: boolean;
};

/** Hinweis und „Speichern“ in einer Zeile. Kurz nach dem Schließen eines Blatts zählt der Tipp nicht, er galt noch dessen Knopf. */
export function Bar({ hint, title = 'Speichern', disabled, saving, save }: { hint: string; title?: string; disabled: boolean; saving: boolean; save: () => void }) {
  return (
    <View style={styles.bar}>
      <Txt variant="caption" tone="secondary" accessibilityLiveRegion="polite" style={styles.fill}>{hint}</Txt>
      <Button title={title} size="sm" haptic="none" disabled={disabled} loading={saving} onPress={() => { if (sheetSettled()) save(); }} />
    </View>
  );
}
/** Kopf der Maske, wenn sie am iPad neben der Liste steht. */
export function FormHead({ title, close, disabled, label = 'Schließen' }: { title: string; close: () => void; disabled: boolean; label?: string }) {
  return (
    <View style={styles.head}>
      <Txt variant="headline" accessibilityRole="header" style={styles.fill}>{title}</Txt>
      <IconButton icon="x" size="sm" accessibilityLabel={label} disabled={disabled} onPress={close} />
    </View>
  );
}

type Client<W extends Way, D> = { client: WayClient<W, D>; online: boolean };
/** Was „Speichern“ bewirkt oder was dafür noch fehlt. */
export function wayHint<W extends Way, D>(client: WayClient<W, D>, online: boolean) {
  const { saving, pending, stale, state, doubt } = client.getSnapshot();
  if (saving) return 'Wird gespeichert …';
  if (pending) return 'Erst die offene Änderung bestätigen';
  if (doubt) return 'Erst klären, ob es gespeichert ist';
  if (stale || !state) return 'Erst den aktuellen Stand laden';
  if (!client.changes.length) return 'Noch nichts geändert';
  return client.problem ?? (online ? client.changes.join(', ') : 'Keine Verbindung zur Kasse');
}
export function WayBar<W extends Way, D>({ client, online, finish }: Client<W, D> & Pick<PageProps, 'finish'>) {
  const { saving } = useWay(client);
  return <Bar hint={wayHint(client, online)} disabled={!client.ready || !online} saving={saving} save={() => finish(client.save())} />;
}
/** Knöpfe eines Blatts mit eigener Maske. Der zweite Tipp eines Doppeltipps galt noch dem Knopf, der das Blatt geöffnet hat. */
export function WayButtons<W extends Way, D>({ client, online, finish, title, destructive, cancel, idle }: Client<W, D> & Pick<PageProps, 'finish'> & {
  title: string; destructive?: boolean; cancel: () => void;
  /** Was als Erstes zu tun ist, solange noch nichts eingegeben ist. */
  idle?: string;
}) {
  const { saving, error } = useWay(client);
  const hint = idle && client.free && !client.changes.length ? idle : wayHint(client, online);
  const blocked = !client.ready || !online;
  const fresh = useFreshView();
  const guarded = (act: () => void) => () => { if (!fresh()) act(); };
  return (
    <>
      {blocked && !saving && !error ? <Txt variant="caption" tone="secondary" accessibilityLiveRegion="polite">{hint}</Txt> : null}
      <Button title={title} size="md" variant={destructive ? 'danger' : 'primary'} haptic="none" disabled={blocked} loading={saving} onPress={guarded(() => finish(client.save()))} />
      <Button title="Abbrechen" size="sm" variant="quiet" disabled={saving} onPress={guarded(cancel)} />
    </>
  );
}

const most = 4;
/** Offene Bestätigung, Ablehnung und was jemand anderes inzwischen geändert hat. */
export function WayNotes<W extends Way, D>({ client, online, finish }: Client<W, D> & Pick<PageProps, 'finish'>) {
  const { state, draft, pending, saving, loading, stale, failure, notes, error, doubt } = useWay(client);
  const check = () => void client.check();
  return (
    <>
      {pending ? (
        <Unconfirmed what={`Deine Änderung „${client.area.subject(pending, state)}“`} saving={saving} online={online} retry={() => finish(client.retry())} />
      ) : null}
      {doubt ? (
        <>
          <Banner tone="attention" title="Keine Antwort von der Kasse" action={doubt.known || loading ? undefined : { label: 'Stand laden', onPress: check }}>
            {doubt.known ? `Vielleicht ist es schon gespeichert. ${doubt.text}`.trim() : doubt.text}
          </Banner>
          {doubt.known ? (
            <View style={styles.pair}>
              <Button title="Fertig" size="sm" onPress={() => client.close()} />
              <Button title="Noch einmal eingeben" size="sm" variant="secondary" onPress={() => client.again()} />
            </View>
          ) : null}
        </>
      ) : null}
      {stale ? (
        <Banner tone="attention" title="Inzwischen geändert" action={loading ? undefined : { label: 'Aktuellen Stand laden', onPress: check }}>
          {failure || 'Lade den aktuellen Stand. Deine Eingabe bleibt erhalten.'}
        </Banner>
      ) : draft && notes ? notes.length ? (
        <Banner tone="attention" title="Inzwischen geändert">
          {`${notes.slice(0, most).join('. ')}.${notes.length > most ? ` Dazu ${notes.length - most} weitere.` : ''} Deine Eingabe ist noch da. Prüf sie und speichere erneut.`}
        </Banner>
      ) : <Banner tone="info">Inzwischen hat jemand etwas anderes gespeichert. Speichere einfach noch einmal.</Banner> : null}
      {error && !stale ? <Banner tone="critical" onDismiss={draft ? undefined : () => client.close()}>{error}</Banner> : null}
      {failure && !stale && !doubt ? <Banner tone="attention" title={state ? 'Nicht aktuell' : 'Nicht geladen'} action={{ label: 'Erneut laden', onPress: () => void client.load() }}>{failure}</Banner> : null}
    </>
  );
}

/** Platzhalter, bis der erste Stand da ist. */
export function WayLoading({ failed }: { failed: boolean }) {
  return failed ? <EmptyState icon="settings" title="Noch nicht geladen" /> : (
    <View accessible accessibilityLabel="Wird geladen" style={styles.loading}>
      {[62, 48, 70].map(width => <Shimmer key={width} width={`${width}%`} height={18} />)}
    </View>
  );
}

type SplitProps = {
  page: Pick<PageProps, 'frame' | 'done' | 'beside' | 'up' | 'back'>; title: string; children: React.ReactNode; tools?: React.ReactNode;
  /** Weg nach oben auch am iPad, etwa von „Kategorien“ zum Sortiment. */
  onBack?: () => void;
  form?: {
    key: string; title: string; body: React.ReactNode; bar: React.ReactNode; close: () => void; saving: boolean;
    /** Die Maske beginnt am iPad mit jedem neuen Schlüssel wieder oben, für Abläufe mit mehreren Schritten. */
    steps?: true;
  };
};
/** Liste und Maske: am iPad quer nebeneinander, sonst eine Ebene nach der anderen. */
export function SplitPage({ page: { frame, done, beside, up, back }, title, children, tools, onBack = up, form }: SplitProps) {
  if (form && !beside) return (
    <SharedFrame {...frame} done={done} title={form.title} scrollKey={form.key} onBack={form.close} footer={form.bar}>{form.body}</SharedFrame>
  );
  return (
    <SharedFrame {...frame} done={done} title={title} onBack={onBack} footer={back} tools={tools} sideKey={form?.steps ? form.key : undefined} sideFooter={form?.bar}
      side={form ? <><FormHead title={form.title} close={form.close} disabled={form.saving} />{form.body}</> : undefined}>
      {children}
    </SharedFrame>
  );
}

/** Uhrzeit mit dem Ziffernblock: „830“ wird 08:30. */
export function TimeInput({ label, value, change, disabled }: { label: string; value: string; change: (value: string) => void; disabled: boolean }) {
  return (
    <SmallInput label={label} value={value} change={text => change(typedTime(text))} disabled={disabled} keyboardType="number-pad" maxLength={5} placeholder="–:–" style={styles.time}
      onBlur={() => { if (fullTime(value) !== value) change(fullTime(value)); }} />
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  fill: { flex: 1, minWidth: 0 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  loading: { gap: space.lg, paddingVertical: space.md },
  time: { width: 66, paddingHorizontal: space.xxs, textAlign: 'center' },
});
