import React, { useState } from 'react';
import { useDemo } from './context';
import { Banner, Button, EmptyState, ListGroup, ListRow, Sheet, useToast } from './design/index';
import type { ProductionBon } from './model';
import { placeName } from './model';
import { unitOptions, sentLines } from './order-units';
import { productionBoard } from './production-board';
import { taskScope } from './tasks-model';
import { berlinClock } from './time';

type Card = ReturnType<typeof productionBoard>[number];

export function ProductionBoard({ station }: { station: ProductionBon['station'] }) {
  const { session, act, now } = useDemo();
  const toast = useToast();
  const [pending, setPending] = useState<Card | null>(null);
  const [error, setError] = useState('');
  const cards = productionBoard(session!, station);
  const close = () => { setPending(null); setError(''); };
  const articles = (card: Card) => card.table.parties.flatMap(party =>
    sentLines(session!, card.units.filter(unit => unit.partyId === party.id)).map(line => {
      const unit = line.units[0];
      const detail = unitOptions(unit);
      return {
        key: line.key,
        title: `${line.units.length} × ${unit.name}${detail ? ` · ${detail}` : ''}`,
        party: party.name,
      };
    }),
  );
  const ready = () => {
    if (!pending) return;
    const { bon, table } = pending;
    const key = `ready-bon:${session!.id}:${table.visitId}:${bon.id}:${table.version}`;
    try {
      act({ type: 'markReady', ...taskScope(table, key), orderId: bon.orderId, bonId: bon.id });
      close();
      toast.show({ tone: 'positive', title: 'Servierbereit gemeldet', detail: placeName(table) });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      {cards.length ? cards.map(card => (
        <ListGroup dense key={`${card.bon.id}:${card.table.id}`}
          title={`${placeName(card.table)} · ${berlinClock(card.bon.at, now?.()).replace(/ Uhr$/, '').replaceAll(' ', '\u00a0')}`}
          aside={<Button title="Fertig melden" variant="quiet" size="sm"
            accessibilityLabel={`${placeName(card.table)} in ${station} fertig melden`}
            onPress={() => setPending(card)} />}>
          {articles(card).map(article => <ListRow dense key={article.key} title={article.title} subtitle={article.party} />)}
        </ListGroup>
      )) : <EmptyState icon="platter" title={station === 'Küche' ? 'Keine offenen Küchenbons' : 'Keine offenen Bar-Bons'} />}
      <Sheet visible={!!pending} title="Servierbereit melden?" description={pending ? placeName(pending.table) : undefined}
        onClose={close} footer={<Button title="Servierbereit melden" onPress={ready} />}>
        {pending ? <ListGroup dense>{articles(pending).map(article => <ListRow dense key={article.key} title={article.title} subtitle={article.party} />)}</ListGroup> : null}
        {error ? <Banner tone="attention">{error}</Banner> : null}
      </Sheet>
    </>
  );
}
