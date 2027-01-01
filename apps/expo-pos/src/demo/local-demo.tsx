import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { ShiftClient, type Board } from '../../../../packages/shift/live';
import { allPartiesFinished, canCheckoutParty, tableParties } from '../../../../packages/shift/parties';
import { roomTables } from '../../../../packages/shift/takeaway';
import { AppVersion } from './app-update';
import { ReceiptSummary, useCheckout } from './cafe-checkout';
import { CafeEntry, look } from './cafe-layout';
import { navigation } from './cafe-rail';
import { ShiftControls } from './cafe-controls';
import { Counter, useSales } from './cafe-counter';
import type { ManageCommand } from './cafe-protocol';
import { SaleNotice } from './cafe-sale-pay';
import { readyTakeaways } from './cafe-takeaway';
import { CafeTasks } from './cafe-tasks';
import { Button, Card, Icon, Sheet, Tile, Txt, color, useLayoutMetrics, type TabBarItem } from './design/index';
import { StationView } from './cafe-station';
import { localRegister, type ExampleSale } from './local-register';
import { localSales } from './local-sales';
import { TicketLines, type ShiftView } from './shared-frame';
import { stationTickets } from './shared-order';
import { Service } from './shared-shift';

export type DemoPlan = 'service' | 'kasse';
const planName: Record<DemoPlan, string> = { service: 'Kasse mit Service', kasse: 'Nur Kasse' };
type Tab = 'tables' | 'kueche' | 'bar' | 'service';
/** Mit einem Paket beginnt die Übung in diesem neu. */
type Props = { restart: (plan?: DemoPlan) => void; exit: () => void };

/** Ohne Paket (`null`) steht zuerst die Auswahl. */
export function LocalDemo({ plan = 'service', ...props }: Props & { plan?: DemoPlan | null }) {
  if (!plan) return <DemoChoice {...props} />;
  return plan === 'kasse' ? <CounterDemo {...props} /> : <ServiceDemo {...props} />;
}

function DemoChoice({ restart, exit }: Props) {
  return (
    <CafeEntry narrow back={exit}>
      <Txt variant="largeTitle" accessibilityRole="header">Was möchtest du ausprobieren?</Txt>
      {([['service', 'tables', 'Tische, Bestellungen, Küche und Bar'], ['kasse', 'cash', 'Direkt an der Theke verkaufen, ohne Tische']] as const).map(([plan, icon, text]) => (
        <Tile key={plan} accessibilityLabel={`${planName[plan]}, ${text}`} haptic="select" minHeight={96} style={look.person} onPress={() => restart(plan)}>
          <Icon name={icon} size={28} color={color.inkSecondary} />
          <View style={look.flex}>
            <Txt variant="headline">{planName[plan]}</Txt>
            <Txt variant="callout" tone="secondary">{text}</Txt>
          </View>
        </Tile>
      ))}
      <Txt variant="callout" tone="secondary">Beispieldaten nur auf diesem Gerät. Es wird kein Geld bewegt. Du kannst später im Demo-Menü wechseln.</Txt>
    </CafeEntry>
  );
}

function DemoMenu({ plan, close, restart, exit, shift, guide, children }: Props & {
  plan: DemoPlan; close: () => void; shift: () => void; guide: string[]; children?: React.ReactNode;
}) {
  const other = plan === 'kasse' ? 'service' : 'kasse';
  return (
    <Sheet visible title="Demo · Beispieldaten" onClose={close}
      description="Nur auf diesem Gerät. Es wird kein Geld bewegt."
      footer={<Button title="Zurück zur Demo" onPress={close} />}>
      <Button title="Schicht" icon="clock" variant="secondary" onPress={shift} />
      <Txt variant="headline">So funktioniert die Kasse</Txt>
      {guide.map(text => <Txt key={text}>{text}</Txt>)}
      <Txt tone="secondary" variant="callout">Beim Wechsel, Neustart oder Beenden werden alle Beispieldaten dieser Übung verworfen.</Txt>
      <Button title={`Zu „${planName[other]}“ wechseln`} icon="swap" variant="secondary" onPress={() => restart(other)} />
      <Button title="Demo neu starten" icon="refresh" variant="secondary" onPress={() => restart()} />
      <Button title="Demo beenden" icon="log-out" variant="secondary" onPress={exit} />
      <AppVersion after="Die Demo beginnt danach neu." />
      {children}
    </Sheet>
  );
}

const serviceGuide = [
  'Öffne einen Tisch und bestelle zum Beispiel aus dem Ordner „Kaffee“ einen Cappuccino mit Hafermilch und unter „Essen / Küche“ eine Garten-Bowl.',
  'Melde die Bons unter „Bar“ und „Küche“ fertig. Markiere sie unter „Service“ als serviert. Dann kannst du kassieren, abräumen und den Tisch wieder freigeben.',
  'Bei „Karte“ hältst du dem Gast das Gerät hin. Er wählt das Trinkgeld, danach spielst du die Antwort des Kartengeräts.',
  'Mit „Mitnehmen“ bestellst du ohne Tisch und kassierst gleich danach. „Abgeholt“ beendet die Bestellung.',
];
const counterGuide = [
  'Öffne den Ordner „Kaffee“ und tippe einen Espresso an. Wähle „Hier“ oder „Mitnehmen“ und dann „Bar“ oder „Karte“. Am Handy beginnst du mit „Kassieren“.',
  'Bei „Karte“ hältst du dem Gast das Gerät hin. Er wählt das Trinkgeld, danach spielst du die Antwort des Kartengeräts.',
  'Mit „Parken“ legst du einen Verkauf beiseite. Unter „Belege“ siehst du alle Verkäufe und kannst einen Beleg stornieren.',
];

function ServiceBills({ board, sales }: { board: Board; sales: ExampleSale[] }) {
  return (
    <>
      {sales.length ? <Txt variant="title">Bisherige Testbelege</Txt> : null}
      {sales.map(sale => (
        <Card key={sale.receipt.number} style={look.stack}>
          <Txt variant="headline">{sale.takeaway ?? `Tisch ${sale.tableId} · ${sale.groupName}`} · {sale.method === 'bar' ? 'Bar' : 'Karte'} · {sale.serviceMode === 'inhouse' ? 'Im Haus' : 'Außer Haus'}</Txt>
          {sale.tickets.map(ticket => <TicketLines key={ticket.id} board={board} ticket={ticket} />)}
          <ReceiptSummary receipt={sale.receipt} />
        </Card>
      ))}
    </>
  );
}

/** Schicht der Übung mit ihrer Steuerung. */
function useExercise(plan?: 'kasse') {
  const [register] = useState(() => localRegister(undefined, plan));
  const [client] = useState(() => new ShiftClient('service', register.transport));
  const state = useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
  useEffect(() => client.start(), [client]);
  const [pending, setPending] = useState<ManageCommand | null>(null);
  const [managing, setManaging] = useState(false);
  const [menu, showMenu] = useState(false);
  return { register, client, state, shift: { connection: register, pending, setPending, managing, setManaging }, menu, showMenu };
}

function ServiceDemo({ restart, exit }: Props) {
  const { register, client, state, shift, menu, showMenu } = useExercise();
  const { width } = useLayoutMetrics();
  const [tab, select] = useState<Tab | 'shift'>('tables');
  const { board } = state;
  const payment = useCheckout(register, state.status === 'online', () => { client.dismiss(); client.refresh(); }, board, client, register.cards);
  if (!board?.control) return null;
  const control = board.control;
  const serviceCount = readyTakeaways(board).length + roomTables(board.tables).filter(t => t.status === 'cleaning' || t.tickets.some(b => b.status === 'ready')
    || (t.status === 'open' && (allPartiesFinished(t) || tableParties(t).some(p => canCheckoutParty(t, p.id))))).length;
  const items: TabBarItem<Tab>[] = [
    { key: 'tables', label: 'Tische', icon: 'tables' },
    { key: 'kueche', label: 'Küche', icon: 'utensils', badge: stationTickets(board.tables, 'kueche', 'queued').length || undefined },
    { key: 'bar', label: 'Bar', icon: 'coffee', badge: stationTickets(board.tables, 'bar', 'queued').length || undefined },
    { key: 'service', label: 'Service', icon: 'tasks', badge: serviceCount || undefined },
  ];
  const navigate = control.open ? navigation<Tab>(width, {
    items, activeKey: tab === 'shift' ? undefined : tab, onSelect: next => { if (!shift.managing) select(next); },
  }) : { nav: null, tabs: null };
  const notices = (
    <>
      {payment.notice}
      {menu ? (
        <DemoMenu plan="service" guide={serviceGuide} close={() => showMenu(false)} restart={restart} exit={exit}
          shift={() => { client.dismiss(); showMenu(false); select('shift'); }}>
          <ServiceBills board={board} sales={register.sales} />
        </DemoMenu>
      ) : null}
    </>
  );
  const view: ShiftView = {
    client, state, station: tab === 'kueche' || tab === 'bar' ? tab : 'service',
    cafe: { profile: undefined, ...navigate, notices, roleName: 'Beispieldaten', checkout: payment.checkout, demoMenu: () => showMenu(true) },
  };
  if (tab === 'shift' || !control.open) return <ShiftControls view={view} board={board} control={control} {...shift} />;
  if (tab === 'tables') return <Service board={board} view={view} />;
  if (tab === 'service') return <CafeTasks board={board} view={view} />;
  return <StationView key={tab} board={board} station={tab} view={view} />;
}

function CounterDemo({ restart, exit }: Props) {
  const { register, client, state, shift, menu, showMenu } = useExercise('kasse');
  const { width } = useLayoutMetrics();
  const [sales] = useState(() => localSales(register));
  const [tab, select] = useState<'sale' | 'receipts' | 'shift'>('sale');
  const { board } = state;
  const online = state.status === 'online';
  const selling = useSales(sales, online, client.refresh);
  if (!board?.control || !selling) return null;
  const control = board.control;
  const navigate = navigation<'sale' | 'receipts'>(width, {
    items: [{ key: 'sale', label: 'Verkauf', icon: 'cash' }, { key: 'receipts', label: 'Belege', icon: 'receipt' }],
    activeKey: tab === 'shift' ? undefined : tab, onSelect: next => { if (!shift.managing) select(next); },
  });
  const notices = (
    <>
      <SaleNotice sales={sales} state={selling} online={online} card={board.card} venue={board.venue} />
      {menu ? (
        <DemoMenu plan="kasse" guide={counterGuide} close={() => showMenu(false)} restart={restart} exit={exit}
          shift={() => { client.dismiss(); showMenu(false); select('shift'); }} />
      ) : null}
    </>
  );
  const view: ShiftView = {
    client, state, station: 'service', cafe: { profile: undefined, ...navigate, notices, roleName: 'Beispieldaten', demoMenu: () => showMenu(true) },
  };
  if (tab === 'shift' || (!control.open && tab === 'sale' && !selling.done)) {
    return <ShiftControls view={view} board={board} control={control} {...shift} />;
  }
  return <Counter tab={tab} board={board} view={view} sales={sales} state={selling} />;
}
