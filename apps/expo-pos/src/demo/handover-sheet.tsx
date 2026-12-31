import React from 'react';
import { type Href, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { Session } from './model';
import { courseLabels } from './model';
import { serviceHandover } from './handover-model';
import { guestCount, positionCount } from './table-format';
import { berlinClock } from './time';
import { Banner, ListGroup, ListRow, Sheet, space, StatusBadge } from './design/index';

export function HandoverSheet({ session, at, onClose }: { session: Session; at: string; onClose: () => void }) {
  const overview = serviceHandover(session, at);
  if (!overview) return null;
  const catalogTarget = overview.catalogTarget;
  const open = (path: Href) => {
    onClose();
    router.push(path);
  };
  function openTable(tableId: number) {
    return overview?.canAct ? () => open({ pathname: '/table/[id]', params: { id: tableId } }) : undefined;
  }
  return (
    <Sheet visible onClose={onClose} title="Schichtübergabe">
      <View style={styles.stack}>
        {overview.delegation ? (
          <Banner tone={overview.delegation.endingSoon ? 'attention' : 'info'}
            title={overview.delegation.endingSoon ? 'Deine Vertretung endet bald' : 'Deine Vertretung'}>
            Ende um {berlinClock(overview.delegation.endsAt, at)} (Berlin).
          </Banner>
        ) : null}
        <ListGroup title="Offene Arbeit">
          {overview.tasks.map(task => (
            <ListRow key={task.id} title={task.title} icon="tasks" subtitle={task.label}
              onPress={overview.canAct ? () => open('/tasks') : undefined} />
          ))}
          {overview.orders.map(order => (
            <ListRow key={order.id} title={order.title} icon="tables"
              subtitle={[
                order.draftCount ? `${positionCount(order.draftCount)} im Entwurf` : undefined,
                order.course ? `${courseLabels[order.course]} wartet auf Abruf` : undefined,
                order.needsOrder ? 'Bestellung aufnehmen' : undefined,
              ].filter(Boolean).join('\n')} onPress={openTable(order.id)} />
          ))}
          {!overview.tasks.length && !overview.orders.length ? <ListRow title="Keine eigenen Schritte offen" /> : null}
        </ListGroup>
        <ListGroup title="Offene Tische">
          {overview.tableRows.length ? overview.tableRows.map(table => (
            <ListRow key={table.id} title={table.title} subtitle={table.followUp ? 'Folgearbeit offen' : table.area}
              value={table.guests ? guestCount(table.guests) : undefined} onPress={openTable(table.id)} />
          )) : <ListRow title="Keine offenen Tische für deine Ansicht" />}
        </ListGroup>
        <ListGroup title="Ausverkauft">
          {overview.soldOut.map(product => (
            <ListRow key={product.id} title={product.name} subtitle={`Seit ${berlinClock(product.at, at)}`}
              onPress={!catalogTarget ? undefined : () => open({
                pathname: '/catalog', params: { ...catalogTarget, q: product.name, category: 'Alle' },
              })} />
          ))}
          {overview.blockedMilk.map(ingredient => (
            <ListRow key={ingredient.id} title={ingredient.name}
              subtitle={`Gesperrt in ${ingredient.count} ${ingredient.count === 1 ? 'Getränk' : 'Getränken'}`} />
          ))}
          {!overview.soldOut.length && !overview.blockedMilk.length ? <ListRow title="Keine Artikel oder Zutaten gesperrt" /> : null}
        </ListGroup>
        {overview.deviceName ? (
          <ListGroup title="Dieses Gerät">
            <ListRow title={overview.deviceName} subtitle={overview.periodStartedAt
              ? `Betriebliche Schicht seit ${berlinClock(overview.periodStartedAt, at)}`
              : 'Gebundenes Demo-Gerät'} />
          </ListGroup>
        ) : null}
        {overview.print.length ? (
          <ListGroup title="Druckergebnisse" footer="Ergebnisse aus dieser Schicht. Die Druckausgabe wird simuliert.">
            {[...overview.print].sort((a, b) => Number(b.result?.status === 'failed') - Number(a.result?.status === 'failed')).map(item => (
              <ListRow key={item.station} title={item.label}
                subtitle={item.result ? `${item.result.kind}, ${berlinClock(item.result.at, at)}` : 'Noch kein Prüfergebnis'}
                trailing={item.result ? <StatusBadge size="sm"
                  label={item.result.status === 'ok' ? 'Simuliert' : 'Fehler'} tone={item.result.status === 'ok' ? 'positive' : 'critical'} /> : undefined}
                onPress={overview.managePrint ? () => open('/devices') : undefined} />
            ))}
          </ListGroup>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.md } });
