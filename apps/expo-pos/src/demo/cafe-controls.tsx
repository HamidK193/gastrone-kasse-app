import React, { useState } from 'react';
import { View } from 'react-native';
import { look } from './cafe-layout';
import type { Board, Control } from '../../../../packages/shift/live';
import { openTakeaways } from '../../../../packages/shift/takeaway';
import { planOf, type CafeConnection, type ManageAction, type ManageCommand, type ManageResult } from './cafe-protocol';
import { SharedFrame, type Done, type ShiftView } from './shared-frame';
import { ActiveStations, OpenBookings } from './cafe-bookings';
import { Banner, Button, Card, Field, ListGroup, ListRow, StatusBadge, Txt, formatCents, space } from './design/index';

export type ShiftTask = Pick<Props, 'pending' | 'setPending' | 'managing' | 'setManaging'>;
type Props = {
  view: ShiftView;
  board: Board;
  control: Control;
  connection: Pick<CafeConnection, 'manage'> & { transport: Pick<CafeConnection['transport'], 'id'> };
  pending: ManageCommand | null;
  setPending: (command: ManageCommand | null) => void;
  managing: boolean;
  setManaging: (busy: boolean) => void;
  /** Überschrift und Wege hinaus, wenn die Schicht in den Einstellungen steht. */
  page?: { title: string; onBack?: () => void; footer?: React.ReactNode; done?: Done };
  /** Weiteres unter den Zeiten, etwa die festen Schichten. */
  extra?: React.ReactNode;
};

export function ShiftControls({ view, board, control, connection, pending, setPending, managing, setManaging, page, extra }: Props) {
  const [edit, setEdit] = useState<Control>();
  const [confirm, setConfirm] = useState<number>();
  const [result, setResult] = useState<ManageResult>();
  const counter = planOf(board) === 'kasse';
  const active = board.tables.filter(t => t.status !== 'free').length;
  const orders = openTakeaways(board.tables).length;
  const count = (value: number, one: string, many: string) => value ? `${value} ${value === 1 ? one : many}` : '';
  const busy = [count(active - orders, 'Tisch', 'Tische'), count(orders, 'Mitnahme', 'Mitnahmen')].filter(Boolean).join(' und ');
  const online = view.state.status === 'online';
  const disabled = !online || managing || !!pending;
  const time = /^(0[5-9]|1\d|2[0-3]):[0-5]\d$/;
  const invalid = edit && (!time.test(edit.start) || !time.test(edit.end) || edit.start >= edit.end);
  const stale = edit && edit.version !== control.version;

  async function send(command: ManageCommand) {
    setManaging(true);
    setPending(command);
    setResult(undefined);
    try {
      const response = await connection.manage(command);
      setResult(response);
      setPending(null);
      if (response.ok) setEdit(undefined);
      view.client.refresh();
    } catch {
      setResult({ ok: false, message: 'Bestätigung fehlt. Bitte denselben Vorgang prüfen oder über Profil neu anmelden.' });
    } finally {
      setConfirm(undefined);
      setManaging(false);
    }
  }
  function submit(action: ManageAction) {
    if (disabled) return;
    void send({ ...action, key: connection.transport.id(), version: control.version });
  }

  const setup = (
    <>
      {view.cafe?.demoMenu ? <ListGroup title="Aktive Geräte · 1"><ListRow title="Dieses Gerät" /></ListGroup>
        : <ActiveStations control={control} />}
      <Card style={{ gap: space.sm }}>
        <Txt variant="title">{view.cafe?.demoMenu ? 'Beispielzeiten' : 'Automatische Schicht'}</Txt>
        {view.cafe?.demoMenu ? <Txt tone="secondary">In der Demo öffnest und beendest du die Schicht selbst.</Txt> : null}
        <Txt>{control.start} bis {control.end} Uhr · Berlin</Txt>
        {edit ? (
          <>
            <Field label="Beginn" value={edit.start} maxLength={5} onChangeText={start => setEdit({ ...edit, start })} disabled={disabled} />
            <Field label="Ende" value={edit.end} maxLength={5} onChangeText={end => setEdit({ ...edit, end })} disabled={disabled} />
            {invalid ? <Banner tone="attention">Bitte 05:00 bis 23:59 im Format HH:MM verwenden. Das Ende muss nach dem Beginn liegen.</Banner> : null}
            {stale ? <Banner tone="attention">Der Stand hat sich geändert. Bitte abbrechen und neu bearbeiten.</Banner> : null}
            <Button title="Zeiten speichern" disabled={disabled || stale || invalid}
              onPress={() => submit({ kind: 'schedule', start: edit.start, end: edit.end })} />
            <Button title="Abbrechen" variant="quiet" onPress={() => setEdit(undefined)} disabled={disabled} />
          </>
        ) : <Button title="Zeiten ändern" variant="secondary" onPress={() => setEdit(control)} disabled={disabled} />}
      </Card>
      {extra}
    </>
  );
  const totals = board.businessTotals;
  const businessDay = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const date = businessDay.format(new Date(control.date + 'T00:00:00Z'));
  return (
    <SharedFrame {...view} title="Schicht" sideFit side={setup} {...page}>
      <Card style={look.stack}>
        <View style={look.between}>
          <Txt variant="title">{date}</Txt>
          <StatusBadge label={control.open ? 'Offen' : 'Geschlossen'} tone={control.open ? 'positive' : 'neutral'} />
        </View>
        <Txt tone="secondary">{counter ? 'Geparkte Verkäufe bleiben nach dem Schichtende auf ihrem Gerät und lassen sich später fortsetzen.' : active ? `${busy} noch in Arbeit. Vor dem Abschluss alle ${orders ? 'Bestellungen beenden' : 'Tische freigeben'}.` : 'Alle Tische sind frei.'}</Txt>
        {control.open ? confirm === control.version && !active ? (
          <>
            <Txt weight="semibold">{view.cafe?.demoMenu ? 'Schicht in der Demo beenden?' : 'Schicht auf allen Geräten beenden?'}</Txt>
            <Button title="Jetzt beenden" disabled={disabled} variant="danger" onPress={() => submit({ kind: 'close' })} />
            <Button title="Abbrechen" variant="quiet" onPress={() => setConfirm(undefined)} disabled={disabled} />
          </>
        ) : (
          <Button title="Schicht beenden" disabled={disabled || active > 0} variant="secondary" onPress={() => setConfirm(control.version)} />
        ) : <Button title="Schicht öffnen" disabled={disabled} onPress={() => submit({ kind: 'open' })} />}
      </Card>
      {result ? <Banner tone={result.ok ? 'positive' : 'attention'}>{result.message}</Banner> : null}
      {pending ? <Button title="Offenen Vorgang prüfen" loading={managing} disabled={!online} onPress={() => void send(pending)} /> : null}
      {totals ? (
        <ListGroup title={`Geschäftstag · ${businessDay.format(new Date(totals.date + 'T00:00:00Z'))}`}>
          {counter ? null : <ListRow title="Auftragsbons" value={String(totals.orderCount)} />}
          {counter ? null : <ListRow title="Bestellwert" value={totals.orderCents === null ? 'Preis prüfen' : formatCents(totals.orderCents)} />}
          {totals.receiptCount !== undefined ? <ListRow title="Kassenbelege" value={String(totals.receiptCount)} /> : null}
          {totals.testRevenueCents !== undefined ? <ListRow title="Testumsatz" value={formatCents(totals.testRevenueCents)} /> : null}
        </ListGroup>
      ) : null}
      {counter ? null : <OpenBookings board={board} />}
    </SharedFrame>
  );
}
