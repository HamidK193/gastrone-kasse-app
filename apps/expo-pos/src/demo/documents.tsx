import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { useDemo } from './context';
import { euro, hasGrant, ownReceipts } from './model';
import { berlinParts, berlinTime } from './time';
import { Button, Field, Notice, Row, s, Section, Segmented, Shell } from './ui';

export function ArchiveScreen() {
  const { session } = useDemo(); const [query, setQuery] = useState('');
  const receipts = ownReceipts(session!).filter(r => `${r.completionKind === 'free' ? 'Kostenlos abgeschlossen' : 'Zahlung'} ${r.id} ${r.tableId} ${r.partyName} ${r.cashier?.name} ${r.businessDate}`.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')));
  return <Shell title="Belegarchiv" back="/profile" navigation={false}><Notice>Archiv nur dieser RAM-Sitzung · Neuladen und Abmelden verwerfen alle Belege.</Notice><Field label="Beleg, Tisch, Person oder Geschäftsdatum suchen" search value={query} onChangeText={setQuery} />
    <Text style={s.caption}>{hasGrant(session!, 'receipts.view.register') ? 'Belege des Kassenlaufs' : 'Deine eigenen Belege'} · {receipts.length} Treffer</Text><View style={s.card}>{receipts.map(r => <Row key={r.id} title={`${r.id} · Tisch ${r.tableId}`} subtitle={`${r.businessDate} · ${r.partyName} · ${r.completionKind === 'free' ? 'Kostenlos abgeschlossen' : 'Abgerechnet'} von ${r.cashier?.name ?? 'Nicht hinterlegt'} · ${session!.printJobs.find(j => j.id === `receipt:${r.id}:1`)?.status === 'printed' ? 'Simuliert gedruckt' : 'Druckfreigabe / Ausgabe ausstehend'}`} value={euro(r.cents)} onPress={() => router.push(`/receipt/${r.id}`)} />)}</View>{!receipts.length && <Notice>Keine berechtigten Demobelege in dieser Auswahl.</Notice>}
  </Shell>;
}

export function PrinterScreen() {
  const { session, act } = useDemo(), printer = session!.printer!;
  const [name, setName] = useState(printer.name), [width, setWidth] = useState(String(printer.width)), [stations, setStations] = useState(printer.stations), [fail, setFail] = useState(printer.fail), [version, setVersion] = useState(printer.version), [error, setError] = useState('');
  const canManage = hasGrant(session!, 'register.open') || hasGrant(session!, 'catalog.manage');
  const receiptIds = new Set(ownReceipts(session!).map(r => r.id));
  const jobs = session!.printJobs.filter(j => j.kind === 'productionBon' || receiptIds.has(j.sourceId));
  return <Shell title="Drucker · Simulation" back="/profile" navigation={false}><Notice>Kein Gerät verbunden. „Gedruckt“ bedeutet hier ausschließlich simuliert gedruckt. Fehler bleiben offen, ohne die Zahlung zu wiederholen.</Notice>
    {!!canManage && <><Field label="Druckername" value={name} onChangeText={setName} /><Segmented values={['58', '80']} selected={width} onSelect={setWidth} /><Text style={s.caption}>Papierbreite in mm · simuliert</Text>{(['Küche', 'Bar'] as const).map(station => <Row key={station} title={station} selected={stations.includes(station)} onPress={() => setStations(stations.includes(station) ? stations.filter(s => s !== station) : [...stations, station])} />)}<Row title="Druckfehler simulieren" selected={fail} onPress={() => setFail(!fail)} /><Button title="Einstellungen speichern" onPress={() => { try { const next = act({ type: 'printerSettings', settings: { name, width: Number(width) as 58 | 80, stations, fail }, expectedVersion: version }); setVersion(next.printer!.version); setError(''); } catch (e) { setError((e as Error).message); } }} /></>}
    {!canManage && <Text style={s.caption}>{printer.name} · {printer.width} mm · Einstellungen nur durch Leitung / Verwaltung</Text>}{!!error && <Notice error>{error}</Notice>}
    <Section title="Ausgabeaufträge" />{jobs.map(job => <View key={job.id} style={s.card}><Row title={`${job.reprint ? 'Nachdruck · ' : ''}${job.kind === 'productionBon' ? 'Küche / Bar' : job.kind === 'hospitality' ? 'Bewirtungsvorlage' : 'Beleg'}`} subtitle={`${job.id} · Freigegeben von ${job.createdBy.name} · ${berlinTime(job.at)}`} /><Row title={job.status === 'printed' ? 'Simuliert gedruckt' : job.status === 'failed' ? 'Druck fehlgeschlagen' : 'Ausgabe ausstehend'} subtitle={`Versuche ${job.attempts}${job.error ? ` · ${job.error}` : ''}`} />{job.status === 'failed' && <Button secondary title="Denselben Auftrag erneut versuchen" onPress={() => { try { act({ type: 'retryPrint', jobId: job.id, expectedAttempts: job.attempts }); setError(''); } catch (e) { setError((e as Error).message); } }} />}</View>)}
    {!jobs.length && <Notice>Noch keine Ausgabe freigegeben. Belegdruck beginnt erst bei „Fertig“.</Notice>}
  </Shell>;
}

export function HospitalityScreen() {
  const { receipt: id } = useLocalSearchParams<{ receipt: string }>(); const { session, act } = useDemo();
  const receipt = ownReceipts(session!).find(r => r.id === id), previous = session!.hospitality.findLast(h => h.receiptId === id);
  const [fields, setFields] = useState(previous?.fields ?? { occasion: '', guests: '', place: 'Berlin · Demo', date: receipt ? berlinParts(receipt.at).date : '', host: '' });
  const [version, setVersion] = useState(previous?.version ?? 0), [error, setError] = useState(''), [message, setMessage] = useState('');
  if (!receipt) return <Shell title="Beleg nicht verfügbar" back="/archive" navigation={false}><Notice>Bitte einen eigenen berechtigten Beleg wählen.</Notice></Shell>;
  const copy = Math.max(0, ...session!.printJobs.filter(j => j.kind === 'hospitality' && j.sourceId === id).map(j => j.copy)) + 1;
  return <Shell title="Bewirtungsvorlage" back={`/receipt/${id}`} navigation={false}><Notice>Vorlage, fachlich zu prüfen. Kein Nachweis der steuerlichen Abzugsfähigkeit. Keine echten Teilnehmerdaten für diese Partnerdemo eingeben.</Notice>
    <View style={s.card}><Row title={`Original ${receipt.id}`} subtitle={`Damals Tisch ${receipt.tableId} · ${receipt.businessDate}`} /><Row title="Rechnung" value={euro(receipt.cents)} /><Row title="Trinkgeld" value={euro(receipt.tip)} /></View>
    {(Object.entries({ occasion: 'Anlass', guests: 'Bewirtete Personen', place: 'Ort', date: 'Tag der Bewirtung (YYYY-MM-DD)', host: 'Bewirtende Person' }) as [keyof typeof fields, string][]).map(([key, label]) => <Field key={key} label={label} value={fields[key]} onChangeText={value => setFields({ ...fields, [key]: value })} />)}
    <Text style={s.body}>Unterschrift: ____________________</Text><Text style={s.caption}>Nicht unterschrieben. Die Angaben sind eine getrennte, versionierte Anlage. Der Originalbeleg bleibt erhalten.</Text>
    <Button title="Vorlage bewusst speichern" onPress={() => { try { const next = act({ type: 'saveHospitality', receiptId: id, fields, expectedVersion: version, key: `hospitality:${id}:${version}:${session!.next}` }); setVersion(next.hospitality.findLast(h => h.receiptId === id)!.version); setError(''); setMessage('Getrennte Bewirtungsvorlage gespeichert.'); } catch (e) { setError((e as Error).message); } }} />
    <Button secondary title={copy === 1 ? 'Bewirtungsvorlage simuliert drucken' : 'Bewussten Nachdruck freigeben'} disabled={!previous || JSON.stringify(previous.fields) !== JSON.stringify(fields)} onPress={() => { try { act({ type: 'releasePrint', receiptId: id, kind: 'hospitality', copy }); setError(''); setMessage('Ausgabeauftrag angelegt. Druckstatus unter Drucker prüfen.'); } catch (e) { setError((e as Error).message); } }} />
    {!!message && <Notice>{message}</Notice>}{!!error && <Notice error>{error}</Notice>}<Button secondary title="Druckstatus prüfen" onPress={() => router.push('/printer')} />
  </Shell>;
}
