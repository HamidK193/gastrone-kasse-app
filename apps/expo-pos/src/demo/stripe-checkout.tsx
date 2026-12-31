import React, { useRef, useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useDemo } from './context';
import { euro, placeName, type Party, type Table, unpaid } from './model';
import { partyTableRoute } from './party-context';
import { payStripeSandbox, stripeDemoId } from './stripe-sandbox';
import { Button, Notice, Row, s, Shell } from './ui';

export function StripeCheckout({ table, party, ids, receiptKey }: {
  table: Table; party: Party; ids: string[]; receiptKey: string;
}) {
  const { session, act } = useDemo();
  const scope = session!.stripeSandbox!;
  const pending = scope.pending;
  const retry = pending?.tableId === table.id && pending.partyId === party.id;
  const selected = new Set(retry ? pending.units.map(line => line.id) : ids);
  const units = unpaid(table, party.id).filter(unit => selected.has(unit.id));
  const amount = units.reduce((sum, unit) => sum + unit.cents, 0);
  const valid = units.length > 0 && units.length === (retry ? pending.units.length : ids.length) && amount >= 50;
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const back = partyTableRoute(table.id, party.id);
  const pendingRoute = pending && { pathname: '/payment' as const, params: {
    table: String(pending.tableId), party: pending.partyId, units: pending.units.map(unit => unit.id).join(','),
  } };
  async function pay() {
    if (busy.current || !valid || (pending && !retry)) return;
    busy.current = true;
    setWorking(true);
    setMessage('');
    let reserved = !!retry;
    try {
      const request = retry ? pending : {
        attempt: stripeDemoId(), tableId: table.id, partyId: party.id,
        units: units.map(unit => ({ id: unit.id, cents: unit.cents })),
      };
      if (!retry) {
        act({ type: 'beginStripeSandbox', payment: request });
        reserved = true;
      }
      const result = await payStripeSandbox(scope.run, request);
      if (result.status === 'paid' && result.reference) {
        const next = act({ type: 'pay', tableId: table.id, partyId: party.id, unitIds: request.units.map(unit => unit.id),
          key: receiptKey, method: 'card', received: 0, stripeTest: { attempt: request.attempt, reference: result.reference } });
        const receipt = next.receipts.find(candidate => candidate.stripeTestReference === result.reference);
        if (receipt) router.replace(`/receipt/${receipt.id}`);
      } else if (result.status === 'failed') {
        act({ type: 'failStripeSandbox', attempt: request.attempt });
        setMessage(result.error ?? 'Stripe konnte die Testzahlung nicht abschließen. Die Rechnung bleibt offen.');
      } else {
        setMessage('Stripe-Status unklar. Prüfe denselben Zahlungsversuch.');
      }
    } catch (error) {
      setMessage(reserved ? 'Stripe-Status unklar. Prüfe denselben Zahlungsversuch.' :
        error instanceof Error ? error.message : 'Stripe-Testzahlung momentan nicht verfügbar.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }
  return <Shell title="Stripe-Testzahlung" eyebrow={table.counter ? placeName(table) : `${placeName(table)} · ${party.name}`} back={back} navigation={false}
    footer={<Button title={working ? 'Stripe-Test läuft …' : retry ? 'Status prüfen' : `${euro(amount)} mit Stripe testen`}
      icon="card" disabled={!valid || working || (!!pending && !retry)} onPress={() => void pay()} />}>
    <Text style={s.body}>Kartenzahlung mit Stripe. Der S700 und die Karte werden in der Sandbox simuliert.</Text>
    {retry && !working ? <Notice>Die Positionen sind für diesen Zahlungsversuch vorgemerkt.</Notice> : null}
    {pendingRoute && !retry ? <Button secondary title="Offene Testzahlung prüfen" onPress={() => router.replace(pendingRoute)} /> : null}
    {message ? <Notice error>{message}</Notice> : null}
    {!valid ? <Notice>Wähle offene Positionen im Wert von mindestens 0,50 €.</Notice> : null}
    <View style={s.card}>
      {units.map(unit => <Row key={unit.id} title={unit.name} value={euro(unit.cents)} />)}
      <Row title="Kartenzahlung" value={euro(amount)} />
    </View>
  </Shell>;
}
