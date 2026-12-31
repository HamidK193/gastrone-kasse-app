// Confirmation of the personal end of work. Normally the current time is confirmed; after an
// automatically ended operating period the person states the actual Berlin end time, and in the
// repeated autumn hour chooses the real instant explicitly. Mount it fresh for every opening
// (parent changes `key`) so the proposal is "now" at the moment of opening.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { currentWork, openServiceTables, placeName, type Table } from './model';
import { berlinInput, berlinLocalCandidates, berlinTime } from './time';
import {
  Banner,
  Button,
  Field,
  haptic,
  ListGroup,
  ListRow,
  Sheet,
  space,
  Txt,
  useToast,
} from './design/index';

function openTablesText(tables: Table[]) {
  if (tables.some(t => t.label)) {
    return tables.map(placeName).join(', ') + (tables.length === 1 ? ' bleibt offen.' : ' bleiben offen.');
  }
  const ids = tables.map(t => t.id);
  if (!ids.length) return 'Es sind keine Tische offen.';
  if (ids.length === 1) return `Tisch ${ids[0]} bleibt offen.`;
  return `Tische ${ids.slice(0, -1).join(', ')} und ${ids.at(-1)} bleiben offen.`;
}

export function WorkEndSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { session, act, now } = useDemo();
  const toast = useToast();
  const [opened] = useState(() => now?.() ?? new Date().toISOString());
  const [endDate, setEndDate] = useState(() => berlinInput(opened).date);
  const [endTime, setEndTime] = useState(() => berlinInput(opened).time);
  const [endChoice, setEndChoice] = useState('');
  const [error, setError] = useState('');

  const work = currentWork(session!);
  const needsActualEnd =
    !!work &&
    session!.servicePeriods.some(
      p => p.status === 'ended' && p.pendingClose?.workSessionIds.includes(work.id),
    );
  const candidates = berlinLocalCandidates(endDate, endTime);
  const proposal = berlinInput(opened);
  const untouched = proposal.date === endDate && proposal.time === endTime && !endChoice;
  const endAt = untouched ? opened : endChoice || (candidates.length === 1 ? candidates[0] : '');
  const tables = openServiceTables(session!);

  const confirm = () => {
    try {
      if (needsActualEnd && !endAt) {
        throw new Error('Berliner Endzeit prüfen und bei Zeitumstellung einen Zeitpunkt wählen.');
      }
      act({ type: 'work', event: 'end', ...(needsActualEnd ? { occurredAt: endAt } : {}) });
      setError('');
      haptic.success();
      toast.show({ title: 'Arbeitsende bestätigt', detail: openTablesText(tables) });
      onClose();
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
    }
  };
  const isChosen = (at: string) =>
    endChoice === at || (!endChoice && new Date(at).getUTCHours() === new Date(opened).getUTCHours());

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Arbeitsende bestätigen"
      description={needsActualEnd ? 'Trag ein, wann du tatsächlich aufgehört hast.' : undefined}
      footer={
        <>
          <Button title="Arbeitsende bestätigen" haptic="none" onPress={confirm} />
          <Button title="Abbrechen" variant="secondary" onPress={onClose} />
        </>
      }
    >
      {needsActualEnd ? null : (
        <View style={styles.clock} accessible accessibilityLabel={`Arbeitsende ${proposal.time} Uhr`}>
          <Txt variant="display" rounded tabular>
            {proposal.time}
          </Txt>
          <Txt variant="callout" tone="secondary">
            Bestätigt wird die aktuelle Uhrzeit.
          </Txt>
        </View>
      )}
      <Txt>{openTablesText(tables)} Das ist kein Kassenabschluss.</Txt>
      {needsActualEnd ? (
        <>
          <Field
            label="Datum"
            hint="Format JJJJ-MM-TT"
            value={endDate}
            tabular
            autoCorrect={false}
            onChangeText={value => {
              setEndDate(value);
              setEndChoice('');
            }}
          />
          <Field
            label="Uhrzeit in Berlin"
            hint="Format HH:MM, zwischen deinem letzten Zeitpunkt und jetzt"
            value={endTime}
            tabular
            autoCorrect={false}
            onChangeText={value => {
              setEndTime(value);
              setEndChoice('');
            }}
          />
          {!candidates.length ? (
            <Banner tone="critical">
              Datum oder Uhrzeit ist ungültig oder fällt in die übersprungene Stunde der Zeitumstellung.
              Bitte korrigieren.
            </Banner>
          ) : null}
          {candidates.length > 1 ? (
            <ListGroup
              title="Welche Uhrzeit?"
              footer="Diese Uhrzeit kommt wegen der Zeitumstellung zweimal vor. Wähl den tatsächlichen Zeitpunkt."
            >
              {candidates.map((at, index) => (
                <ListRow
                  key={at}
                  title={berlinTime(at)}
                  subtitle={index === 0 ? 'Erstes Auftreten (Sommerzeit)' : 'Zweites Auftreten (Winterzeit)'}
                  control="radio"
                  checked={isChosen(at)}
                  onPress={() => setEndChoice(at)}
                />
              ))}
            </ListGroup>
          ) : null}
          <Txt variant="caption" tone="secondary">
            Die Erfassungszeit wird getrennt gespeichert.
          </Txt>
        </>
      ) : null}
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  clock: { alignItems: 'center', gap: space.xxs, paddingVertical: space.sm },
});
