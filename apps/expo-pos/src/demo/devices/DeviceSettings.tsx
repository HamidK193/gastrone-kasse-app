import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  Banner, Button, Checkbox, Chip, color, Field, ListGroup, ListRow, Segmented, Sheet, space, StatusBadge, Txt,
} from '../design/index';
import { GastrOneMark } from '../media';
import { berlinClock } from '../time';
import {
  canUseStationPrintJob, DemoPrinter, DeviceChange, DeviceCommand, DeviceState, PaperWidth, PrintJob, PrintRoute,
  invalidLogoMessage, ReceiptTemplate, selectedLogo, Station, stationNames, stations,
} from './model';
import { pickReceiptLogo } from './pick-logo';

type Submit = (change: DeviceChange, expectedVersion?: number) => string;
type Editor = { kind: 'printer'; printer?: DemoPrinter } | { kind: 'route'; station: Station } | { kind: 'template' };
type Section = 'printers' | 'routes' | 'template' | 'status';
const sections: { value: Section; label: string }[] = [
  { value: 'printers', label: 'Drucker' },
  { value: 'routes', label: 'Routen' },
  { value: 'template', label: 'Belegvorlage' },
  { value: 'status', label: 'Druckstatus' },
];
let commandSequence = 0;

export function DeviceSettings({ state, onCommand, stationsOnly = false }: {
  state: DeviceState;
  stationsOnly?: boolean;
  onCommand: (command: DeviceCommand) => void;
}) {
  const [section, setSection] = useState<Section>('printers');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string>();
  const [showFailed, setShowFailed] = useState(false);
  const [limit, setLimit] = useState(10);
  const submit: Submit = (change, expectedVersion = state.version) => {
    const commandId = `devices-${Date.now()}-${++commandSequence}`;
    onCommand({ ...change, commandId, expectedVersion });
    return commandId;
  };
  const routeStations = stationsOnly ? stations.filter(item => item !== 'receipt') : stations;
  const printers = stationsOnly
    ? state.printers.filter(printer => !Object.values(state.routes.receipt).includes(printer.id)) : state.printers;
  const visibleJobs = stationsOnly ? state.jobs.filter(job => canUseStationPrintJob(state, job)) : state.jobs;
  const failed = visibleJobs.filter(job => job.attempts.at(-1)?.status === 'failed');
  const jobs = showFailed ? failed : visibleJobs;
  const selectedJob = visibleJobs.find(job => job.id === selectedJobId);
  const showTest = (change: Extract<DeviceChange, { type: 'testPrint' }>) => {
    const key = submit(change);
    setEditor(null);
    setSection('status');
    setShowFailed(false);
    setLimit(10);
    setSelectedJobId(`test:${key}`);
  };
  const titleOf = (id?: string) => state.printers.find(printer => printer.id === id)?.name;
  return (
    <View style={styles.stack}>
      <Txt variant="callout" tone="secondary">{stationsOnly ? 'Simulierte Druckwege für Küche und Bar.' : 'Hier eingerichtete Drucker und Ausgaben werden nur simuliert.'}</Txt>
      <View style={styles.row}>
        {sections.filter(item => !stationsOnly || item.value !== 'template').map(item => (
          <Chip key={item.value} label={item.label}
            accessibilityLabel={item.value === 'status' && failed.length ? `Druckstatus, ${failed.length} fehlgeschlagen` : item.label}
            count={item.value === 'status' && failed.length ? failed.length : undefined}
            selected={section === item.value} onPress={() => setSection(item.value)} />
        ))}
      </View>
      {section === 'printers' && (
        <ListGroup title="Drucker" aside={<Button title="Drucker hinzufügen" size="sm" variant="quiet" icon="plus"
          onPress={() => setEditor({ kind: 'printer' })} />}>
          {printers.length ? printers.map(printer => (
            <ListRow key={printer.id} title={printer.name} subtitle={`${printer.address} / ${printer.paper} mm`}
              trailing={<StatusBadge {...printerStatus(printer, state)} size="sm" />}
              onPress={() => setEditor({ kind: 'printer', printer })} />
          )) : <ListRow title="Keine Drucker eingerichtet" />}
        </ListGroup>
      )}
      {section === 'routes' && (
        <ListGroup title="Zuordnung">
          {routeStations.map(station => {
            const route = state.routes[station];
            const primary = titleOf(route.primary);
            const fallback = titleOf(route.fallback);
            return <ListRow key={station} title={stationNames[station]}
              subtitle={primary ? `Hauptdrucker ${primary}${fallback ? `\nAusweichdrucker ${fallback}` : ''}` : 'Kein Hauptdrucker'}
              onPress={() => setEditor({ kind: 'route', station })} />;
          })}
        </ListGroup>
      )}
      {section === 'template' && !stationsOnly && (
        <View style={styles.stack}>
          <ReceiptPreview template={state.template} paper={receiptPaper(state)} />
          <View style={styles.row}>
            <Button title="Vorlage bearbeiten" size="md" onPress={() => setEditor({ kind: 'template' })} />
            <Button title="Musterbeleg testen" size="md" variant="secondary"
              onPress={() => showTest({ type: 'testPrint', target: { station: 'receipt' } })} />
          </View>
        </View>
      )}
      {section === 'status' && (
        <View style={styles.stack}>
          <View style={styles.row}>
            <Chip label="Alle" selected={!showFailed} onPress={() => { setShowFailed(false); setLimit(10); }} />
            <Chip label="Fehlgeschlagen" count={failed.length} selected={showFailed}
              onPress={() => { setShowFailed(true); setLimit(10); }} />
          </View>
          <ListGroup title="Druckaufträge">
            {jobs.length ? jobs.slice(0, limit).map(job => {
              const last = job.attempts.at(-1)!;
              const station = 'station' in job.target ? stationNames[job.target.station] : undefined;
              return <ListRow key={job.id} title={job.label}
                subtitle={`${station ? `${station}\n` : ''}${last.detail}`}
                trailing={<StatusBadge {...attemptStatus(last.status)} size="sm" />}
                onPress={() => setSelectedJobId(job.id)} />;
            }) : <ListRow title={showFailed ? 'Keine fehlgeschlagenen Aufträge' : 'Noch keine Druckaufträge'} />}
          </ListGroup>
          {jobs.length > limit ? <Button title="Weitere Aufträge anzeigen" size="md" variant="quiet" onPress={() => setLimit(limit + 10)} /> : null}
        </View>
      )}
      {editor?.kind === 'printer' ? <PrinterEditor state={state} printer={editor.printer} submit={submit}
        onClose={() => setEditor(null)} onTest={printerId => showTest({ type: 'testPrint', target: { printerId } })} /> : null}
      {editor?.kind === 'route' ? <RouteEditor state={state} station={editor.station} submit={submit}
        onClose={() => setEditor(null)} onTest={() => showTest({ type: 'testPrint', target: { station: editor.station } })} /> : null}
      {!stationsOnly && editor?.kind === 'template' ? <TemplateEditor state={state} submit={submit} onClose={() => setEditor(null)} /> : null}
      {selectedJob ? <JobDetails job={selectedJob} onClose={() => setSelectedJobId(undefined)} submit={submit} /> : null}
    </View>
  );
}

function printerStatus(printer: DemoPrinter, state: DeviceState) {
  if (!printer.available) return { label: 'Ausfall', tone: 'critical' } as const;
  if (state.checks[printer.id]?.status === 'ok') return { label: 'Erreichbar', tone: 'positive' } as const;
  return { label: 'Ungeprüft', tone: 'neutral' } as const;
}

function attemptStatus(status: 'ok' | 'failed') {
  return status === 'ok'
    ? { label: 'Simuliert', tone: 'positive' } as const
    : { label: 'Fehler', tone: 'critical' } as const;
}

function useEditorState(state: DeviceState, submit: Submit, onClose: () => void) {
  const [version, setVersion] = useState(state.version);
  const [submitted, setSubmitted] = useState<string>();
  const saved = !!submitted && Object.hasOwn(state.handled, submitted);
  useEffect(() => {
    if (saved) onClose();
  }, [saved, onClose]);
  return {
    visible: !saved,
    conflict: version !== state.version,
    refresh: () => setVersion(state.version),
    save: (change: DeviceChange) => setSubmitted(submit(change, version)),
  };
}

function PrinterEditor({ state, printer, onClose, submit, onTest }: {
  state: DeviceState; printer?: DemoPrinter; onClose: () => void; submit: Submit; onTest: (id: string) => void;
}) {
  const empty = { name: '', address: '', paper: 80 as PaperWidth, available: true };
  const [draft, setDraft] = useState<Omit<DemoPrinter, 'id'>>(printer ?? empty);
  const [remove, setRemove] = useState(false);
  const editor = useEditorState(state, submit, onClose);
  const current = state.printers.find(entry => entry.id === printer?.id);
  const check = current && state.checks[current.id];
  const assigned = stations.filter(station => {
    const route = state.routes[station];
    return current && (route.primary === current.id || route.fallback === current.id);
  });
  const blocked = editor.conflict || (!!printer && !current);
  const unsaved = current && (
    draft.name !== current.name || draft.address !== current.address ||
    draft.paper !== current.paper || draft.available !== current.available
  );
  return (
    <Sheet visible={editor.visible} onClose={onClose} title={remove ? 'Drucker entfernen?' : printer ? 'Drucker bearbeiten' : 'Drucker hinzufügen'}
      footer={remove
        ? <View style={styles.row}>
          <Button title="Abbrechen" variant="secondary" size="md" onPress={() => setRemove(false)} />
          <Button title="Drucker entfernen" destructive variant="secondary" size="md" disabled={!current || blocked || !!assigned.length}
            onPress={() => current && editor.save({ type: 'removePrinter', printerId: current.id })} />
        </View>
        : <Button title="Drucker speichern" fullWidth disabled={blocked || !draft.name.trim() || !draft.address.trim()}
          onPress={() => editor.save({ type: 'savePrinter', printerId: printer?.id, printer: draft })} />}>
      {remove ? (
        <Txt tone="secondary">{current?.name} wird aus der Druckerliste entfernt. Bisherige Druckaufträge bleiben sichtbar.</Txt>
      ) : (
        <View style={styles.stack}>
          {!!editor.conflict && <Conflict onRefresh={() => { setDraft(current ?? empty); editor.refresh(); }} />}
          {!!printer && !current && <Banner tone="critical">Dieser Drucker wurde entfernt.</Banner>}
          <Field label="Name" value={draft.name} maxLength={50} onChangeText={name => setDraft({ ...draft, name })} />
          <Field label="Demo-Adresse" value={draft.address} placeholder="zum-beispiel.demo" maxLength={68}
            autoCapitalize="none" autoCorrect={false} onChangeText={address => setDraft({ ...draft, address })} />
          <Txt variant="callout" weight="semibold">Papierbreite</Txt>
          <Segmented accessibilityLabel="Papierbreite" options={[{ value: '58', label: '58 mm' }, { value: '80', label: '80 mm' }]}
            value={String(draft.paper)} onChange={value => setDraft({ ...draft, paper: value === '58' ? 58 : 80 })} />
          <Checkbox label="Ausfall simulieren" checked={!draft.available} onChange={outage => setDraft({ ...draft, available: !outage })} />
          {current ? <>
            <View style={styles.row}>
              <Button title="Verbindung testen" size="md" variant="secondary" disabled={blocked || unsaved}
                onPress={() => submit({ type: 'checkPrinter', printerId: current.id })} />
              <Button title="Testdruck" size="md" variant="secondary" disabled={blocked || unsaved} onPress={() => onTest(current.id)} />
            </View>
            {unsaved ? <Txt variant="callout" tone="secondary">Änderungen für den Test zuerst speichern.</Txt> : null}
            {check ? <Banner tone={check.status === 'ok' ? 'positive' : 'critical'}>{check.detail} {berlinClock(check.at)}</Banner> : null}
            {assigned.length ? (
              <Txt variant="callout" tone="secondary">Für das Entfernen zuerst die Zuordnung für {assigned.map(station => stationNames[station]).join(', ')} ändern.</Txt>
            ) : <Button title="Drucker entfernen" variant="quiet" destructive size="md" onPress={() => setRemove(true)} />}
          </> : null}
        </View>
      )}
    </Sheet>
  );
}

function RouteEditor({ state, station, onClose, submit, onTest }: {
  state: DeviceState; station: Station; onClose: () => void; submit: Submit; onTest: () => void;
}) {
  const [route, setRoute] = useState<PrintRoute>(state.routes[station]);
  const editor = useEditorState(state, submit, onClose);
  return (
    <Sheet visible={editor.visible} onClose={onClose} title={`Druckroute ${stationNames[station]}`}
      footer={<Button title="Route speichern" fullWidth disabled={editor.conflict}
        onPress={() => editor.save({ type: 'saveRoute', station, route })} />}>
      <View style={styles.stack}>
        {!!editor.conflict && <Conflict onRefresh={() => { setRoute(state.routes[station]); editor.refresh(); }} />}
        <ListGroup title="Hauptdrucker">
          <ListRow title="Nicht zugeordnet" control="radio" checked={!route.primary} onPress={() => setRoute({})} />
          {state.printers.map(printer => (
            <ListRow key={printer.id} title={printer.name} subtitle={printer.address} control="radio" checked={route.primary === printer.id}
              onPress={() => setRoute({ primary: printer.id, fallback: route.fallback === printer.id ? undefined : route.fallback })} />
          ))}
        </ListGroup>
        <ListGroup title="Ausweichdrucker">
          <ListRow title="Kein Ausweichdrucker" control="radio" checked={!route.fallback} onPress={() => setRoute({ primary: route.primary })} />
          {!!route.primary && state.printers.filter(printer => route.primary !== printer.id).map(printer => (
            <ListRow key={printer.id} title={printer.name} subtitle={printer.address} control="radio" checked={route.fallback === printer.id}
              onPress={() => setRoute({ ...route, fallback: printer.id })} />
          ))}
        </ListGroup>
        <Button title="Gespeicherte Route testen" size="md" variant="secondary" onPress={onTest} />
      </View>
    </Sheet>
  );
}

function TemplateEditor({ state, onClose, submit }: { state: DeviceState; onClose: () => void; submit: Submit }) {
  const [draft, setDraft] = useState(state.template);
  const [picking, setPicking] = useState(false);
  const [logoError, setLogoError] = useState('');
  const editor = useEditorState(state, submit, onClose);
  const chooseLogo = async () => {
    setLogoError('');
    setPicking(true);
    try {
      const logoUri = await pickReceiptLogo();
      if (logoUri) {
        const logoId = `logo-${Date.now()}-${++commandSequence}`;
        setDraft(previous => ({ ...previous, logo: true, logoId, logoUri }));
      }
    } catch (error) {
      setLogoError(error instanceof Error && error.message === invalidLogoMessage
        ? invalidLogoMessage : 'Das Logo ließ sich nicht laden. Wähle eine andere Datei.');
    } finally {
      setPicking(false);
    }
  };
  const save = () => {
    const { logoUri, ...fields } = draft;
    const template = draft.logoId !== state.template.logoId ? { ...fields, [selectedLogo]: logoUri } : fields;
    editor.save({ type: 'saveTemplate', template });
  };
  return (
    <Sheet visible={editor.visible} onClose={onClose} title="Belegvorlage bearbeiten"
      footer={<Button title="Vorlage speichern" fullWidth disabled={picking || editor.conflict || !draft.name.trim() || !draft.address.trim()}
        onPress={save} />}>
      <View style={styles.stack}>
        {!!editor.conflict && <Conflict onRefresh={() => { setDraft(state.template); editor.refresh(); }} />}
        <Field label="Betriebsname" value={draft.name} maxLength={70} onChangeText={name => setDraft({ ...draft, name })} />
        <Field label="Anschrift" value={draft.address} multiline maxLength={150} onChangeText={address => setDraft({ ...draft, address })} />
        <Checkbox label="Logo anzeigen" checked={draft.logo} onChange={logo => setDraft({ ...draft, logo })} />
        <View style={styles.row}>
          <Button title={draft.logoId ? 'Logo ändern' : 'Eigenes Logo auswählen'} variant="secondary" size="md"
            loading={picking} onPress={chooseLogo} />
          {draft.logoId ? <Button title="Standardlogo verwenden" variant="quiet" size="md" disabled={picking}
            onPress={() => { setLogoError(''); setDraft({ ...draft, logo: true, logoId: undefined, logoUri: undefined }); }} /> : null}
        </View>
        {logoError ? <Banner tone="attention">{logoError}</Banner> : null}
        <Field label="Fußzeile" value={draft.footer} multiline maxLength={180} onChangeText={footer => setDraft({ ...draft, footer })} />
        <Field label="Zusatztext für Bewirtung" value={draft.hospitality} multiline maxLength={220}
          onChangeText={hospitality => setDraft({ ...draft, hospitality })} />
        <ReceiptPreview template={draft} paper={receiptPaper(state)} />
      </View>
    </Sheet>
  );
}

function Conflict({ onRefresh }: { onRefresh: () => void }) {
  return (
    <View style={styles.stack}>
      <Banner tone="attention">Die Druckeinstellungen wurden inzwischen geändert. Lade sie neu, um weiterzubearbeiten.</Banner>
      <Button title="Aktuellen Stand laden" size="md" variant="secondary" onPress={onRefresh} />
    </View>
  );
}

function receiptPaper(state: DeviceState): PaperWidth | undefined {
  const route = state.routes.receipt;
  const primary = state.printers.find(printer => printer.id === route.primary);
  const fallback = state.printers.find(printer => printer.id === route.fallback);
  return (primary?.available === false && fallback?.available ? fallback : primary)?.paper;
}

function ReceiptPreview({ template, paper }: { template: ReceiptTemplate; paper?: PaperWidth }) {
  return (
    <View style={[styles.paper, { width: paper === 58 ? 214 : 284 }]}>
      <StatusBadge label="Demo-Musterbeleg" tone="attention" />
      {paper ? <Txt variant="caption" tone="secondary">{paper} mm</Txt> : null}
      {template.logo && template.logoUri
        ? <Image source={{ uri: template.logoUri }} accessibilityLabel="Eigenes Beleglogo" accessible
          resizeMode="contain" style={styles.receiptLogo} />
        : template.logo ? <GastrOneMark size={34} /> : null}
      <Txt variant="headline" style={styles.center}>{template.name}</Txt>
      <Txt variant="callout" style={styles.center}>{template.address}</Txt>
      <View style={styles.rule} />
      <Txt variant="callout" style={styles.center}>1 × Musterposition</Txt>
      {template.footer ? <Txt variant="callout" style={styles.center}>{template.footer}</Txt> : null}
      {template.hospitality ? <View style={styles.hospitality}>
        <Txt variant="caption" weight="semibold">Bewirtung</Txt>
        <Txt variant="caption" style={styles.center}>{template.hospitality}</Txt>
      </View> : null}
    </View>
  );
}

function JobDetails({ job, onClose, submit }: { job: PrintJob; onClose: () => void; submit: Submit }) {
  const last = job.attempts.at(-1)!;
  return (
    <Sheet visible onClose={onClose} title={job.label} description={job.kind === 'order' ? 'Trainingsbon' : 'Simulierter Druckauftrag'}
      footer={last.status === 'failed' ? <Button title="Erneut prüfen" fullWidth
        onPress={() => submit({ type: 'retryPrint', jobId: job.id, expectedAttempts: job.attempts.length })} /> : null}>
      <View style={styles.stack}>
        {'station' in job.target ? <Txt variant="headline">{stationNames[job.target.station]}</Txt> : null}
        {job.template ? <ReceiptPreview template={job.template} paper={last.paper} /> : null}
        {job.lines?.map(line => <Txt key={line.id} variant="callout">{line.quantity} × {line.label}</Txt>)}
        <ListGroup title="Versuche">
          {job.attempts.map((entry, index) => (
            <ListRow key={index} title={`Versuch ${index + 1} / ${berlinClock(entry.at)}`} subtitle={entry.detail}
              trailing={<StatusBadge {...attemptStatus(entry.status)} size="sm" />} />
          ))}
        </ListGroup>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
  paper: {
    maxWidth: '100%', alignSelf: 'center', alignItems: 'center', gap: space.xs,
    padding: space.md, backgroundColor: color.surface,
    borderWidth: 1, borderColor: color.hairlineStrong, borderStyle: 'dashed',
  },
  receiptLogo: { width: '100%', maxWidth: 140, height: 56 },
  center: { textAlign: 'center', maxWidth: '100%' },
  rule: { alignSelf: 'stretch', borderTopWidth: 1, borderColor: color.hairlineStrong },
  hospitality: { alignSelf: 'stretch', alignItems: 'center', gap: space.xxs, paddingTop: space.xs, borderTopWidth: 1, borderColor: color.hairline },
});
