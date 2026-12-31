// Route `/transfer`: move open items, a party or the whole table. Steps: choose → target → preview →
// confirm. Nothing changes before the last confirmation; versions guard against concurrent changes.
import React, { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { Action, Party, partyUnits, placeName, roomTables, Table, total, Unit } from './model';
import { partyContext, partyTableRoute, PartyUnavailable } from './party-context';
import { ScreenHeader } from './screen-header';
import {
  Amount,
  Banner,
  Button,
  EmptyState,
  Field,
  formatCents,
  Icon,
  ListGroup,
  ListRow,
  radius,
  space,
  color,
  Tile,
  tintColors,
  Txt,
} from './design/index';
import type { Tint } from './design/index';
import { guestCount, guestsWith, partyCount, positionCount, tableBadge } from './table-format';
import { tableTint } from './table-tint';
import { Shell } from './ui';

type Mode = 'units' | 'party' | 'table';
type Step = 'select' | 'target' | 'preview';
const titles: Record<Mode, string> = {
  units: 'Positionen verschieben',
  party: 'Partei umsetzen',
  table: 'Ganzen Tisch umsetzen',
};
const stepTitles: Record<Step, string> = { select: 'Positionen wählen', target: 'Ziel wählen', preview: 'Prüfen' };
type Preview = {
  action: Action;
  source: Table;
  target: Table;
  partyName: string;
  targetPartyName?: string;
  unitIds: string[];
  cents: number;
  guests: number;
  parties: number;
};

export function TransferScreen() {
  const { table: tableParam, party: partyParam } = useLocalSearchParams<{ table: string; party?: string }>();
  return (
    <TransferFlow key={`${tableParam}:${partyParam ?? ''}`} tableParam={tableParam} partyParam={partyParam} />
  );
}

const unitState = (unit: Unit) =>
  unit.status === 'paid' ? 'Bezahlt' : unit.status === 'draft' ? 'Noch nicht gesendet' : 'Gesendet, bleibt gesendet';

function TransferFlow({ tableParam, partyParam }: { tableParam: string; partyParam?: string }) {
  const { session, act } = useDemo();
  const [mode, setMode] = useState<Mode | null>(null);
  const [step, setStep] = useState<Step>('select');
  const [selected, setSelected] = useState<string[]>([]);
  const [targetId, setTargetId] = useState<number | null>(null);
  const [targetPartyId, setTargetPartyId] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const confirming = useRef(false);
  const { table, party } = partyContext(session!, tableParam, partyParam);

  if (!table || (partyParam && !party)) {
    return <PartyUnavailable session={session!} tableParam={tableParam} partyParam={partyParam} />;
  }
  const cancelRoute = partyTableRoute(table.id, party?.id);
  if (table.status === 'free' || !table.parties.length) {
    return (
      <Shell title="Keine Tischgesellschaft" back={cancelRoute} navigation={false}>
        <EmptyState
          icon="users"
          title="An diesem Tisch sitzt niemand zum Umsetzen."
          action={{ label: `Zu ${placeName(table)}`, onPress: () => router.replace(cancelRoute) }}
        />
      </Shell>
    );
  }
  const source = table;
  const sourceUnits = party ? partyUnits(source, party.id) : [];
  const movable = sourceUnits.filter(u => u.status !== 'paid');
  const chosen = movable.filter(u => selected.includes(u.id));
  const target = session!.tables.find(t => t.id === targetId);
  const steps: Step[] = mode === 'units' ? ['select', 'target', 'preview'] : ['target', 'preview'];

  function targetReason(candidate: Table) {
    if (candidate.status === 'clean') return 'Erst abräumen und freigeben';
    const movingGuests = mode === 'table' ? source.guests : mode === 'party' ? party?.guests ?? 0 : 0;
    if (movingGuests && candidate.seats !== undefined && candidate.guests + movingGuests > candidate.seats) {
      return `Nur ${candidate.seats} Plätze`;
    }
    if (mode === 'table') {
      if (candidate.id === source.id) return 'Das ist der Quelltisch';
      return candidate.status !== 'free' ? 'Für den ganzen Tisch muss das Ziel frei sein' : '';
    }
    if (mode === 'party') {
      if (candidate.id === source.id) return 'Die Partei sitzt bereits hier';
      return candidate.parties.length >= 12 ? 'Hat bereits 12 Parteien' : '';
    }
    if (candidate.status === 'free') return 'Zuerst Tisch öffnen und eine Partei anlegen';
    if (!candidate.parties.some(p => candidate.id !== source.id || p.id !== party?.id)) return 'Keine andere Partei';
    return '';
  }
  function chooseTarget(candidate: Table) {
    setTargetId(candidate.id);
    setTargetPartyId('');
    setError('');
    const collision = candidate.parties.some(
      p => p.name.toLocaleLowerCase('de-DE') === party?.name.toLocaleLowerCase('de-DE'),
    );
    const suffix = ` (${placeName(source)})`;
    setName(collision ? `${party!.name.slice(0, 40 - suffix.length)}${suffix}` : party?.name ?? '');
  }
  function prepare() {
    if (!mode || !target) return;
    try {
      const unavailable = targetReason(target);
      if (unavailable) throw new Error(unavailable);
      const key = [
        'transfer', session!.id, source.id, source.version, target.id, target.version, mode,
      ].join(':');
      const versions = { expectedSourceVersion: source.version, expectedTargetVersion: target.version };
      const targetParty = target.parties.find(p => p.id === targetPartyId);
      if (mode === 'units' && (!chosen.length || !targetParty)) {
        throw new Error('Wähle offene Positionen und eine Zielpartei.');
      }
      if (mode === 'party' && (name.trim().length < 2 || name.trim().length > 40)) {
        throw new Error('Der Parteiname braucht 2 bis 40 Zeichen.');
      }
      if (
        mode === 'party' &&
        target.parties.some(p => p.name.toLocaleLowerCase('de-DE') === name.trim().toLocaleLowerCase('de-DE'))
      ) {
        throw new Error('Dieser Name ist am Ziel bereits vergeben. Wähle bitte einen anderen Namen.');
      }
      const action: Action =
        mode === 'units'
          ? {
              type: 'moveUnits',
              tableId: source.id,
              fromPartyId: party!.id,
              unitIds: chosen.map(u => u.id),
              toTableId: target.id,
              toPartyId: targetPartyId,
              key,
              ...versions,
            }
          : mode === 'party'
            ? {
                type: 'moveParty',
                tableId: source.id,
                partyId: party!.id,
                toTableId: target.id,
                name: name.trim(),
                key,
                ...versions,
              }
            : { type: 'moveTable', tableId: source.id, toTableId: target.id, key, ...versions };
      const units = mode === 'table' ? source.units : mode === 'party' ? sourceUnits : chosen;
      setPreview({
        action,
        source,
        target,
        partyName: mode === 'party' ? name.trim() : party?.name ?? '',
        targetPartyName: targetParty?.name,
        unitIds: units.map(u => u.id),
        cents: total(units.filter(u => u.status !== 'paid')),
        guests: mode === 'units' ? 0 : mode === 'table' ? source.guests : party!.guests,
        parties: mode === 'table' ? source.parties.length : 1,
      });
      setError('');
      setStep('preview');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function confirm() {
    if (!preview || confirming.current) return;
    confirming.current = true;
    try {
      act(preview.action);
      const targetParty = mode === 'units' ? targetPartyId : mode === 'party' ? party!.id : undefined;
      router.replace(partyTableRoute(preview.target.id, targetParty));
    } catch (e) {
      confirming.current = false;
      setError((e as Error).message);
    }
  }
  function startMode(next: Mode) {
    setMode(next);
    setStep(next === 'units' ? 'select' : 'target');
    setTargetId(null);
    setTargetPartyId('');
    setPreview(null);
    setError('');
  }
  function back() {
    setError('');
    if (!mode) return router.replace(cancelRoute);
    const index = steps.indexOf(step);
    if (index <= 0) {
      setMode(null);
      setTargetId(null);
      setPreview(null);
      return;
    }
    if (step === 'preview') setPreview(null);
    setStep(steps[index - 1]);
  }

  const headerLines = [party ? `${placeName(source)}, ${party.name}` : placeName(source)];
  if (mode) headerLines.push(`Schritt ${steps.indexOf(step) + 1} von ${steps.length}: ${stepTitles[step]}`);
  const header = (
    <ScreenHeader
      title={mode ? titles[mode] : 'Tisch verwalten'}
      lines={headerLines}
      onBack={back}
      backLabel={mode ? 'Zurück' : `Zurück zu ${placeName(source)}`}
    />
  );

  let footer: React.ReactNode;
  if (mode && step === 'select') {
    footer = (
      <Button
        title="Ziel wählen"
        icon="arrow-right"
        iconPosition="trailing"
        disabled={!chosen.length}
        onPress={() => setStep('target')}
      />
    );
  } else if (mode && step === 'target') {
    footer = (
      <Button
        title="Vorschau anzeigen"
        disabled={!target || !!targetReason(target) || (mode === 'units' && !targetPartyId)}
        onPress={prepare}
      />
    );
  } else if (mode && step === 'preview') {
    footer = <Button title="Wechsel bestätigen" icon="check" onPress={confirm} />;
  }

  return (
    <Shell
      title={mode ? titles[mode] : 'Tisch verwalten'}
      hideTitle
      back={cancelRoute}
      navigation={false}
      footer={footer}
    >
      {header}
      {mode ? <StepBar count={steps.length} current={steps.indexOf(step)} /> : null}
      {error ? <Banner tone="critical">{error}</Banner> : null}
      {!mode ? <ModeChoice hasParty={!!party} onChoose={startMode} /> : null}
      {mode === 'units' && step === 'select' ? (
        <>
          {movable.length ? (
            <ListGroup title="Offene Positionen" aside={`${chosen.length} gewählt`}>
              {movable.map(unit => (
                <ListRow
                  key={unit.id}
                  title={unit.name}
                  subtitle={unitState(unit)}
                  value={formatCents(unit.cents)}
                  control="checkbox"
                  checked={selected.includes(unit.id)}
                  onPress={() =>
                    setSelected(
                      selected.includes(unit.id) ? selected.filter(id => id !== unit.id) : [...selected, unit.id],
                    )
                  }
                />
              ))}
            </ListGroup>
          ) : (
            <EmptyState icon="receipt" title="Diese Partei hat keine offenen Positionen." />
          )}
          {sourceUnits.some(u => u.status === 'paid') ? (
            <ListGroup title="Bezahlt" footer="Bezahlte Positionen bleiben bei ihrer Partei.">
              {sourceUnits
                .filter(u => u.status === 'paid')
                .map(unit => (
                  <ListRow key={unit.id} title={unit.name} value={formatCents(unit.cents)} disabled />
                ))}
            </ListGroup>
          ) : null}
        </>
      ) : null}
      {mode && step === 'target' ? (
        <>
          <Txt variant="callout" tone="secondary">
            {mode === 'table'
              ? `${partyCount(source.parties.length)} mit ${guestsWith(source.guests)} wechseln gemeinsam.`
              : mode === 'party'
                ? `${party!.name} mit ${guestsWith(party!.guests)} bleibt eine eigene Partei.`
                : `${positionCount(chosen.length)} für ${formatCents(total(chosen))} wechseln die Partei.`}
          </Txt>
          <ListGroup title="Zieltisch">
            {roomTables(session!).map(candidate => {
              const reason = targetReason(candidate);
              const occupancy =
                candidate.status === 'free'
                  ? 'Frei'
                  : `${partyCount(candidate.parties.length)}, ${guestCount(candidate.guests)}`;
              return (
                <ListRow
                  key={candidate.id}
                  title={placeName(candidate)}
                  subtitle={[candidate.area, reason || occupancy].join('\n')}
                  control="radio"
                  checked={targetId === candidate.id}
                  disabled={!!reason}
                  onPress={reason ? undefined : () => chooseTarget(candidate)}
                />
              );
            })}
          </ListGroup>
          {target && mode === 'units' ? (
            <ListGroup title="Zielpartei">
              {target.parties
                .filter(p => target.id !== source.id || p.id !== party!.id)
                .map(p => (
                  <ListRow
                    key={p.id}
                    title={p.name}
                    subtitle={guestCount(p.guests)}
                    control="radio"
                    checked={targetPartyId === p.id}
                    onPress={() => setTargetPartyId(p.id)}
                  />
                ))}
            </ListGroup>
          ) : null}
          {target && mode === 'party' ? (
            <Field
              label="Name der Partei am Ziel"
              value={name}
              onChangeText={setName}
              hint="Bestehende Parteien am Ziel bleiben getrennt."
            />
          ) : null}
        </>
      ) : null}
      {mode && step === 'preview' && preview ? (
        <PreviewSummary preview={preview} mode={mode} party={party} />
      ) : null}
    </Shell>
  );
}

function ModeChoice({ hasParty, onChoose }: { hasParty: boolean; onChoose: (mode: Mode) => void }) {
  const needsParty = hasParty ? undefined : 'Zuerst am Tisch eine Partei wählen';
  return (
    <ListGroup title="Was soll wechseln?" separatorInset={60}>
      <ListRow
        icon="list"
        title={titles.units}
        subtitle={needsParty ?? 'Offene Positionen einer anderen Partei zuordnen'}
        disabled={!hasParty}
        onPress={hasParty ? () => onChoose('units') : undefined}
      />
      <ListRow
        icon="users"
        title={titles.party}
        subtitle={needsParty ?? 'Partei mit Gästen und Bestellung an einen anderen Tisch'}
        disabled={!hasParty}
        onPress={hasParty ? () => onChoose('party') : undefined}
      />
      <ListRow
        icon="swap"
        title={titles.table}
        subtitle="Alle Parteien gemeinsam an einen freien Tisch"
        onPress={() => onChoose('table')}
      />
    </ListGroup>
  );
}

function PreviewSummary({ preview, mode, party }: { preview: Preview; mode: Mode; party?: Party }) {
  const from = [preview.source.area, mode !== 'table' && party ? party.name : ''].filter(Boolean).join('\n');
  const to = [preview.target.area, preview.targetPartyName ?? (mode === 'party' ? preview.partyName : '')]
    .filter(Boolean)
    .join('\n');
  const badge = tableBadge(preview.target);
  const units = preview.source.units.filter(unit => preview.unitIds.includes(unit.id));
  const sourceStays = mode === 'units' || (mode === 'party' && preview.source.parties.length > 1);
  return (
    <>
      <View
        style={styles.route}
        accessible
        accessibilityLabel={`Von ${placeName(preview.source)} nach ${placeName(preview.target)}`}
      >
        <RouteEnd label="Von" table={preview.source} lines={from} tint={tintFor(preview.source)} />
        <View style={styles.arrow}>
          <Icon name="arrow-right" size={20} color={color.onAccent} strokeWidth={2.25} />
        </View>
        <RouteEnd label="Nach" table={preview.target} lines={to || badge.label} tint={tintFor(preview.target)} />
      </View>
      <ListGroup title="Was wechselt">
        {mode === 'table'
          ? preview.source.parties.map(p => <ListRow key={p.id} title={p.name} value={guestCount(p.guests)} />)
          : null}
        <ListRow title={mode === 'units' ? 'Offene Positionen' : 'Positionen'} value={String(preview.unitIds.length)} />
        {mode !== 'units' ? <ListRow title="Gäste" value={String(preview.guests)} /> : null}
        <ListRow title="Offener Betrag" trailing={<Amount cents={preview.cents} />} />
      </ListGroup>
      {units.length ? (
        <ListGroup title="Positionen">
          {units.map(unit => (
            <ListRow key={unit.id} title={unit.name} subtitle={unitState(unit)} value={formatCents(unit.cents)} />
          ))}
        </ListGroup>
      ) : null}
      <Banner tone="info">
        {mode === 'units'
          ? 'Gäste bleiben an ihrem Platz. Preise und Sendestatus bleiben erhalten.'
          : sourceStays
            ? 'Andere Parteien bleiben am Ursprung. Der Verlauf behält Tisch und Namen.'
            : `${placeName(preview.source)} muss danach abserviert und gereinigt werden.`}
      </Banner>
    </>
  );
}

/** Tint of a table in the route preview: the same state colour as its tile in the overview. */
function tintFor(table: Table): Tint | undefined {
  return tableTint(table.status === 'free', tableBadge(table).tone);
}

function RouteEnd({ label, table, lines, tint }: { label: string; table: Table; lines: string; tint?: Tint }) {
  const hue = tint ? tintColors(tint) : undefined;
  const ink = hue?.text ?? color.ink;
  const quiet = hue?.text ?? color.inkSecondary;
  return (
    <Tile tint={tint} padding="lg" style={styles.end}>
      <Txt variant="caption" color={quiet}>
        {label}
      </Txt>
      <Txt variant="figure" rounded tabular color={ink}>{placeName(table)}</Txt>
      <Txt variant="callout" color={quiet}>
        {lines}
      </Txt>
    </Tile>
  );
}

/** Progress of the flow as segments: done and current filled, the rest sunken. */
function StepBar({ count, current }: { count: number; current: number }) {
  return (
    <View style={styles.steps} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.step, index <= current ? styles.stepDone : null]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  route: { flexDirection: 'row', alignItems: 'stretch', gap: space.xs },
  end: { flex: 1, minWidth: 0, gap: 2 },
  arrow: {
    alignSelf: 'center',
    width: 36,
    height: 36,
    marginHorizontal: -space.md,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: color.brand,
    boxShadow: '0 0 0 3px ' + color.canvas,
  },
  steps: { flexDirection: 'row', gap: space.xxs },
  step: { flex: 1, height: 4, borderRadius: radius.full, backgroundColor: color.surfaceSunken },
  stepDone: { backgroundColor: color.accent },
});
