import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { useDemo } from './context';
import { StripeCheckout } from './stripe-checkout';
import { cashierName, ownReceipts, pilot, placeName, Table, centsFromInput, euro, total, unpaid } from './model';
import { ReceiptQr } from './receipt-qr';
import { percentageTip } from './finance';
import { Icon } from './icons';
import { partyContext, partyTableRoute, PartyUnavailable } from './party-context';
import { Button, c, FocusPressable, Field, Notice, Row, s, Section, Segmented, Shell, Status } from './ui';

// Deterministic, bounded RAM key: reopening the same selection finds its receipt.
// The model also compares the full payload, so a hash collision cannot pay another selection.
function paymentKey(sessionId: number, tableId: string, partyId: string | undefined, ids: string[]) {
  const payload = JSON.stringify([sessionId, tableId, partyId, [...ids].sort()]);
  let first = 2166136261, second = 5381;
  for (let i = 0; i < payload.length; i++) {
    first = Math.imul(first ^ payload.charCodeAt(i), 16777619);
    second = Math.imul(second, 33) ^ payload.charCodeAt(i);
  }
  return `payment:${sessionId}:${(first >>> 0).toString(16)}:${(second >>> 0).toString(16)}`;
}

export function SplitScreen() {
  const { table: tableParam, party: partyParam } = useLocalSearchParams<{ table: string; party?: string }>();
  return <PartySplit key={`${tableParam}:${partyParam ?? ''}`} tableParam={tableParam} partyParam={partyParam} />;
}
function PartySplit({ tableParam, partyParam }: { tableParam: string; partyParam?: string }) {
  const { session } = useDemo();
  const { table, party } = partyContext(session!, tableParam, partyParam);
  const units = table && party ? unpaid(table, party.id) : [];
  const [selected, setSelected] = useState<string[]>(units.map(u => u.id));
  const chosen = units.filter(u => selected.includes(u.id));
  const all = chosen.length === units.length && units.length > 0;
  if (!table || !party) return <PartyUnavailable session={session!} tableParam={tableParam} partyParam={partyParam} />;
  return <Shell title="Rechnung" eyebrow={`${placeName(table)} · ${party.name}`} back={partyTableRoute(table.id, party.id)} navigation={false} footer={<><View style={[s.totalRow, { paddingBottom: 4 }]}><Text style={s.label}>{chosen.length} von {units.length} Positionen</Text><Text style={[s.value, { fontSize: 24, lineHeight: 30 }]}>{euro(total(chosen))}</Text></View><Button title="Weiter zur Zahlung" disabled={!chosen.length} onPress={() => router.push({ pathname: '/payment', params: { table: tableParam, party: party.id, units: chosen.map(u => u.id).join(',') } })} /></>}>
    <Text style={s.body}>Du kassierst nur {party.name}. Wähle, was zusammen bezahlt wird. Die übrigen Positionen dieser Partei bleiben offen.</Text>
    <View style={[s.totalRow, { marginTop: 8 }]}><Text style={s.sectionTitle}>Offene Positionen</Text><FocusPressable accessibilityRole="button" disabled={!units.length} onPress={() => setSelected(all ? [] : units.map(u => u.id))} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Text style={{ color: c.teal, fontSize: 17, lineHeight: 24 }}>{all ? 'Alle abwählen' : 'Alle wählen'}</Text></FocusPressable></View>
    {!!units.length && <View style={s.card}>{units.map(unit => <Row key={unit.id} title={unit.name} subtitle={unit.detail} value={euro(unit.cents)} selected={selected.includes(unit.id)} onPress={() => setSelected(selected.includes(unit.id) ? selected.filter(id => id !== unit.id) : [...selected, unit.id])} />)}</View>}
    {!units.length && <Notice>Hier sind keine gesendeten Positionen offen. Kehre zum Tisch zurück.</Notice>}
    <Text style={s.caption}>Für eine Teilrechnung wählst du einzelne Positionen ab. {session!.stripeSandbox ? 'Die Auswahl wird als Stripe-Testzahlung verarbeitet.' : 'Jede Position wird nur einmal simuliert bezahlt.'}</Text>
  </Shell>;
}
export function PaymentScreen() {
  const { table: tableParam, party: partyParam, units: unitParam = '' } = useLocalSearchParams<{ table: string; party?: string; units: string }>();
  return <PartyPayment key={`${tableParam}:${partyParam ?? ''}:${unitParam}`} tableParam={tableParam} partyParam={partyParam} unitParam={unitParam} />;
}
function PartyPayment({ tableParam, partyParam, unitParam }: { tableParam: string; partyParam?: string; unitParam: string }) {
  const { session, act } = useDemo();
  const [method, setMethod] = useState('Bar'), [received, setReceived] = useState('10,00'), [error, setError] = useState(''), [tipChoice, setTipChoice] = useState('Kein'), [freeTip, setFreeTip] = useState(''), [voucherCode, setVoucherCode] = useState(''), [failCard, setFailCard] = useState(false);
  const { table, party } = partyContext(session!, tableParam, partyParam);
  const ids = unitParam.split(',').filter(Boolean), units = table && party ? unpaid(table, party.id).filter(u => ids.includes(u.id)) : [];
  const pendingStripe = session!.stripeSandbox?.pending;
  const paymentIds = pendingStripe && pendingStripe.tableId === Number(tableParam) && pendingStripe.partyId === partyParam
    ? pendingStripe.units.map(unit => unit.id) : ids;
  const amount = total(units), key = paymentKey(session!.id, tableParam, partyParam, paymentIds);
  const existing = ownReceipts(session!).find(r => r.key === key);
  let receivedCents = 0; try { receivedCents = centsFromInput(received); } catch { /* Confirmation reports invalid input. */ }
  let tip = 0, tipError = ''; try { tip = tipChoice === 'Frei' ? centsFromInput(freeTip) : percentageTip(amount, tipChoice === '10 %' ? 10 : tipChoice === '15 %' ? 15 : 0); if (tip > amount) tipError = 'Trinkgeld höchstens Rechnungsbetrag.'; } catch (e) { tipError = (e as Error).message; }
  const voucher = session!.vouchers.find(v => v.code === voucherCode.trim().toUpperCase());
  const voucherCents = voucher ? Math.min(amount, voucher.balanceCents) : 0, external = amount - voucherCents + tip;
  const voucherError = !!voucherCode.trim() && (!voucher || voucherCents <= 0);
  const change = external === 0 ? 0 : Math.max(0, receivedCents - external);
  const confirm = () => { try {
    const result = act({ type: 'pay', tableId: Number(tableParam), partyId: party!.id, unitIds: ids, key, method: method === 'Bar' ? 'cash' : 'card', received: external === 0 ? 0 : method === 'Bar' ? centsFromInput(received) : 0, tip, ...(voucherCents ? { voucher: { id: voucher!.id, cents: voucherCents, expectedVersion: voucher!.version } } : {}), simulateCardFailure: failCard });
    const receipt = result.receipts.find(r => r.key === key);
    if (receipt) router.replace(`/receipt/${receipt.id}`);
  } catch (e) { setError((e as Error).message); } };
  if (!table || !party) return <PartyUnavailable session={session!} tableParam={tableParam} partyParam={partyParam} />;
  const selectionValid = units.length > 0 && units.length === ids.length && new Set(ids).size === ids.length;
  if (session!.stripeSandbox) return existing ? <Shell title="Stripe-Testzahlung erfolgreich" back={partyTableRoute(table.id, party.id)} navigation={false} footer={<Button title="Testbestätigung ansehen" onPress={() => router.replace(`/receipt/${existing.id}`)} />}><Notice>Diese Positionen sind bereits abgeschlossen.</Notice></Shell> : <StripeCheckout table={table} party={party} ids={ids} receiptKey={key} />;
  if (existing?.completionKind === 'free') return <Shell title="Kostenlos abgeschlossen" back={partyTableRoute(table.id, party.id)} navigation={false} footer={<Button title="Demobeleg ansehen" onPress={() => router.replace(`/receipt/${existing.id}`)} />}><Notice>Diese Positionen sind bereits kostenlos abgeschlossen von {cashierName(existing.cashier)}. Es wurde keine Zahlung erzeugt.</Notice></Shell>;
  if (!existing && selectionValid && amount === 0) return <FreeCheckout table={table} partyId={party.id} ids={ids} commandKey={key} />;
  return <Shell title="Zahlung" eyebrow={`Tisch ${table.id} · ${party.name}`} back={{ pathname: '/split', params: { table: tableParam, party: party.id } }} navigation={false} footer={<><Button icon={existing ? 'receipt' : method === 'Bar' ? 'cash' : 'card'} title={existing ? 'Demobeleg ansehen' : external === 0 ? 'Gutscheinzahlung simulieren' : method === 'Bar' ? `${euro(external)} bar simulieren` : `${euro(external)} per Karte simulieren`} disabled={!existing && (!selectionValid || amount === 0 || !!tipError || voucherError)} onPress={existing ? () => router.replace(`/receipt/${existing.id}`) : confirm} /><Text style={[s.caption, { textAlign: 'center', fontSize: 13 }]}>Keine echte Belastung · kein Zahlungsnachweis</Text></>}>
    <View style={{ gap: 7, paddingTop: 4, paddingBottom: 10 }}><Text style={s.label}>Rechnungsbetrag</Text><Text style={s.amount}>{euro(existing?.cents ?? amount)}</Text><Text style={s.caption}>{(existing?.units ?? units).length} Position{(existing?.units ?? units).length === 1 ? '' : 'en'} · Trinkgeld {euro(existing?.tip ?? tip)}</Text></View>
    {!!error && <Notice error>{error}</Notice>}
    {existing ? <Notice>Diese Zahlung wurde bereits simuliert. Der Demobeleg ist weiterhin verfügbar.</Notice> : <>
      <Section title="Freiwilliges Trinkgeld" /><Text style={s.caption}>Für Mitarbeitende · getrennt vom Rechnungsumsatz, vor Gutscheinabzug berechnet</Text><Segmented values={['Kein', '10 %', '15 %', 'Frei']} selected={tipChoice} onSelect={setTipChoice} />{tipChoice === 'Frei' && <Field label="Trinkgeld (€)" money value={freeTip} onChangeText={setFreeTip} />}{!!tipError && <Notice error>{tipError}</Notice>}
      <Section title="Fiktiver Mehrzweckgutschein" /><Field label="Demo-Gutscheincode (optional)" value={voucherCode} onChangeText={setVoucherCode} /><Button secondary small title="DEMO-GUT-10 verwenden" onPress={() => setVoucherCode('DEMO-GUT-10')} />{!!voucherCode && <Button secondary small title="Gutschein entfernen" onPress={() => setVoucherCode('')} />}
      {!!voucherError && <Notice error>Demo-Gutschein nicht verfügbar oder ohne Restguthaben.</Notice>}
      <View style={s.card}><Row title="Rechnung" value={euro(amount)} /><Row title="Gutscheinanteil" value={euro(voucherCents)} /><Row title="Trinkgeld" value={euro(tip)} /><Row title="Rest bar / Karte" value={euro(external)} />{!!voucher && <Row title="Guthaben nach Bestätigung" value={euro(voucher.balanceCents - voucherCents)} />}</View>
      <Text style={s.caption}>Nur lokale RAM-Einlösung. Kein Verkauf, kein echter Gutscheinanbieter. Bis zur Bestätigung wird nichts abgezogen.</Text>
      <Segmented values={['Bar', 'Karte']} selected={method} onSelect={v => { setMethod(v); setError(''); }} />
      {external === 0 ? <Notice>Vollständig durch Demo-Gutschein gedeckt. Keine zusätzliche Bar- oder Kartenzahlung.</Notice> : method === 'Bar' ? <>
        <Field label="Erhalten (€)" value={received} onChangeText={setReceived} money />
        <View style={{ flexDirection: 'row', gap: 8 }}>{['10,00', '20,00', (Math.floor(external / 100) + ',' + String(external % 100).padStart(2, '0'))].filter((v, i, allValues) => allValues.indexOf(v) === i).map(v => <View style={{ flex: 1 }} key={v}><Button secondary small title={`${v} €`} onPress={() => setReceived(v)} /></View>)}</View>
        <View style={[s.card, { padding: 20, gap: 10 }]}><View style={s.totalRow}><Text style={s.rowTitle}>Rückgeld</Text><Text style={[s.value, { fontSize: 28, lineHeight: 34 }]}>{euro(change)}</Text></View><Text style={s.caption}>{receivedCents < external ? 'Der erhaltene Betrag reicht noch nicht aus.' : `Trinkgeld ${euro(tip)} · bleibt separat`}</Text></View>
      </> : <View style={[s.card, { padding: 22, gap: 16 }]}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.light, alignItems: 'center', justifyContent: 'center' }}><Icon name="card" color={c.teal} size={26} /></View><View style={{ flex: 1, gap: 3 }}><Text style={s.rowTitle}>Kartenzahlung · Demo</Text><Text style={s.caption}>Keine Karte notwendig</Text></View></View><Text style={s.body}>Mit dem Button bestätigst du eine simulierte Kartenzahlung.</Text><Text style={s.caption}>Es wird keine Verbindung zu einem Terminal oder Zahlungsanbieter hergestellt.</Text></View>}
    </>}
    {!existing && method === 'Karte' && <Row title="Kartenfehler simulieren" subtitle="Bei Fehler kein Beleg und kein Gutscheinverbrauch" selected={failCard} onPress={() => setFailCard(!failCard)} />}
    <Section title="In dieser Rechnung" /><View style={s.card}>{(existing?.units ?? units).map(unit => <Row key={unit.id} title={unit.name} subtitle={unit.detail} value={euro(unit.cents)} />)}</View>
    {!existing && !selectionValid && <Notice>Die Auswahl ist nicht mehr vollständig für diese Partei offen. Gehe zurück zur Rechnung und wähle erneut. Es wurde nichts bezahlt.</Notice>}
  </Shell>;
}
function FreeCheckout({ table, partyId, ids, commandKey }: { table: Table; partyId: string; ids: string[]; commandKey: string }) {
  const { act } = useDemo();
  const preview = () => ({ schemaVersion: 1 as const, type: 'completeFree' as const, tableId: table.id, partyId, unitIds: [...ids].sort(), expectedTableVersion: table.version, reason: 'zeroPricedItems' as const, key: commandKey });
  const [command, setCommand] = useState(preview), [error, setError] = useState('');
  return <Shell title="Kostenlos abschließen" eyebrow={`Tisch ${table.id}`} back={partyTableRoute(table.id, partyId)} navigation={false} footer={<Button title="Bewusst kostenlos abschließen" onPress={() => { try { const next = act(command), id = next.completionResults[command.key]; router.replace(`/receipt/${id}`); } catch (e) { setError((e as Error).message); } }} />}>
    <Notice>Die ausgewählten gesendeten Positionen haben einschließlich ihrer Extras einen historischen Preis von 0,00 €. Du bestätigst ihren kostenlosen Abschluss ohne Zahlung, Trinkgeld oder Gutscheinverbrauch.</Notice>
    <View style={s.card}>{table.units.filter(u => ids.includes(u.id)).map(u => <Row key={u.id} title={u.name} subtitle={u.detail} value={euro(u.cents)} />)}</View><Text style={s.caption}>Grund: vorhandene Nullpreispositionen. Steuer: nach Fachprüfung. Die Bestätigung erstellt einen Demobeleg; andere Positionen bleiben offen.</Text>
    {!!error && <><Notice error>{error}</Notice><Button secondary title="Auswahl und Vorschau aktualisieren" onPress={() => { setCommand(preview()); setError(''); }} /></>}
  </Shell>;
}

export function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, act } = useDemo();
  const [printError, setPrintError] = useState('');
  const receipt = ownReceipts(session!).find(r => r.id === id);
  if (!receipt) return <Shell title="Beleg nicht vorhanden" back="/tables" navigation={false}><Notice>Demobelege bleiben nur in ihrer Sitzung verfügbar. Wähle einen Tisch aus der Übersicht.</Notice></Shell>;
  const currentTable = session!.tables.find(t => t.parties.some(p => p.id === receipt.partyId));
  const returnRoute = currentTable ? partyTableRoute(currentTable.id, receipt.partyId) : '/tables';
  const receiptTable = session!.tables.find(t => t.id === receipt.tableId) ?? pilot?.tables.find(t => t.id === receipt.tableId);
  if (receipt.stripeTestReference) return <Shell title="Stripe-Testzahlung erfolgreich" eyebrow={`${receiptTable ? placeName(receiptTable) : 'Tisch / Kasse ' + receipt.tableId} · ${receipt.partyName}`} back={returnRoute} navigation={false}
    footer={<Button title="Fertig" onPress={() => router.replace(returnRoute)} />}>
    <Notice>Testbestätigung · Stripe-Sandbox</Notice>
    <View style={s.card}>
      {receipt.units.map(unit => <Row key={unit.id} title={unit.name} value={euro(unit.cents)} />)}
      <Row title="Mit Karte bezahlt" value={euro(receipt.cents)} />
      <Row title="Abgerechnet von" value={cashierName(receipt.cashier)} />
    </View>
    <Text style={s.caption}>Stripe-Referenz {receipt.stripeTestReference}</Text>
  </Shell>;
  return <Shell title="Demobeleg" eyebrow={`Damals Tisch ${receipt.tableId} · ${receipt.partyName}`} back={returnRoute} navigation={false} footer={<><Button title="Fertig · Belegdruck freigeben" onPress={() => { try { const next = act({ type: 'releasePrint', receiptId: receipt.id, kind: 'receipt', copy: 1 }); const job = next.printJobs.find(j => j.id === `receipt:${receipt.id}:1`)!; setPrintError(job.status === 'failed' ? 'Druck fehlgeschlagen. Unter Druckstatus denselben Auftrag erneut versuchen.' : ''); } catch (e) { setPrintError((e as Error).message); } }} />{!!currentTable && <Button title={`Zur Partei · Tisch ${currentTable.id}`} onPress={() => router.replace(returnRoute)} />}<Button title="Zur Tischübersicht" secondary onPress={() => router.replace('/tables')} /></>}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 3 }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.light, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" color={c.teal} size={22} /></View><View style={{ gap: 3, flex: 1 }}><Text style={s.rowTitle}>{receipt.completionKind === 'free' ? 'Kostenlos abgeschlossen' : 'Zahlung simuliert'}</Text><Text style={s.caption}>Keine echte Zahlung durchgeführt</Text></View></View>
    <View style={[s.card, { padding: 22, gap: 18 }]}><View style={{ gap: 7, alignItems: 'center' }}><Text style={[s.sectionTitle, { fontSize: 23, lineHeight: 29 }]}>Ufer & Tisch</Text><Status label="Demobeleg · Beispieldaten" /><Text style={[s.caption, { textAlign: 'center' }]}>Kein Zahlungsnachweis · nicht fiskalisiert</Text></View><View style={{ height: 1, backgroundColor: c.line }} /><View style={{ gap: 4 }}><Text style={s.caption}>Tisch {receipt.tableId} · {receipt.partyName}</Text><Text style={s.caption}>{receipt.completionKind === 'free' ? 'Kostenlos abgeschlossen' : 'Abgerechnet'} von {cashierName(receipt.cashier)}</Text><Text style={s.caption}>{new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' }).format(new Date(receipt.at))} · Europe/Berlin</Text><Text style={s.caption}>Geschäftsdatum {receipt.businessDate}</Text></View>
      {receipt.units.map(unit => <View key={unit.id} style={[s.totalRow, { alignItems: 'flex-start' }]}><View style={{ flex: 1, gap: 3 }}><Text style={s.rowTitle}>{unit.name}</Text><Text style={s.caption}>{unit.detail}</Text></View><Text style={s.value}>{euro(unit.cents)}</Text></View>)}
      <View style={{ height: 1, backgroundColor: c.line }} /><View style={s.totalRow}><Text style={s.sectionTitle}>Gesamt</Text><Text style={[s.value, { fontSize: 28, lineHeight: 34 }]}>{euro(receipt.cents)}</Text></View>
      {receipt.completionKind === 'free' ? <Notice>Kostenlos abgeschlossen · keine Zahlung und keine Zahlart · Trinkgeld 0,00 € · kein Gutscheinverbrauch.</Notice> : <>      <View style={{ gap: 10 }}>{receipt.paymentParts.map((part, i) => <View key={i} style={s.totalRow}><Text style={s.caption}>{part.method === 'voucher' ? 'Gutschein' : part.method === 'cash' ? 'Bar' : 'Karte'} · simuliert</Text><Text style={s.rowTitle}>{euro(part.amountCents)}</Text></View>)}{[['Zahlart', receipt.paymentParts.map(p => p.method === 'voucher' ? 'Gutschein' : p.method === 'cash' ? 'Bar' : 'Karte').join(' + ') + ' · simuliert'], ['Erhalten', euro(receipt.received)], ['Rückgeld', euro(receipt.change)], ['Trinkgeld', euro(receipt.tip)]].map(([label, value]) => <View key={label} style={s.totalRow}><Text style={s.caption}>{label}</Text><Text style={s.rowTitle}>{value}</Text></View>)}</View></>}
      <Text style={[s.caption, { textAlign: 'center', fontSize: 13, marginTop: 4 }]}>{receipt.id} · nur in dieser Demo-Sitzung</Text></View>
    <ReceiptQr receiptId={receipt.id} />{!!printError && <Notice error>{printError}</Notice>}
    {session!.printJobs.filter(j => j.kind === 'receipt' && j.sourceId === receipt.id).map(job => <View key={job.id} style={s.card}><Row title={job.status === 'printed' ? 'Simuliert gedruckt' : 'Druck fehlgeschlagen / ausstehend'} subtitle={`${job.reprint ? 'Nachdruck · ' : ''}${job.id} · Freigegeben von ${job.createdBy.name} · Versuch ${job.attempts}`} />{job.status === 'failed' && <Button secondary title="Denselben Druckauftrag erneut versuchen" onPress={() => { try { act({ type: 'retryPrint', jobId: job.id, expectedAttempts: job.attempts }); setPrintError(''); } catch (e) { setPrintError((e as Error).message); } }} />}</View>)}
    <Button secondary title="Druckstatus und Einstellungen" onPress={() => router.push('/printer')} /><Button secondary title="Bewirtungsvorlage" onPress={() => router.push({ pathname: '/hospitality', params: { receipt: receipt.id } })} /><Button secondary title="Bewussten Beleg-Nachdruck freigeben" disabled={!session!.printJobs.some(j => j.id === `receipt:${receipt.id}:1` && j.status === 'printed')} onPress={() => { try { act({ type: 'releasePrint', receiptId: receipt.id, kind: 'receipt', copy: Math.max(1, ...session!.printJobs.filter(j => j.kind === 'receipt' && j.sourceId === receipt.id).map(j => j.copy)) + 1 }); } catch (e) { setPrintError((e as Error).message); } }} />
    <Text style={s.caption}>Nur simulierte Ausgabe. Keine PDF-Freigabe, kein echter Drucker. Beim Abmelden und Neuladen wird der Beleg verworfen.</Text>
  </Shell>;
}
