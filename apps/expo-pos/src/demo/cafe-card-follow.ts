// Hält eine offene Kartenzahlung im Blick, im Direktverkauf und am Tisch gleich.
import { useEffect } from 'react';
import { cardPace } from './cafe-card';
import type { CardRunner, OtherCard } from './cafe-card-run';

/** Fragt sofort und danach immer wieder, nie zweimal zugleich. Liefert das Ende. */
function repeat(ask: () => Promise<void>, pace: () => number) {
  let ended = false;
  let timer: ReturnType<typeof setTimeout>;
  const next = (wait: number) => { timer = setTimeout(() => { void ask().then(() => { if (!ended) next(pace()); }); }, wait); };
  next(0);
  return () => {
    ended = true;
    clearTimeout(timer);
  };
}

type Runner = Pick<CardRunner<never, never>, 'follow' | 'check' | 'pace'>;
/** Fragt einen Versuch am Kartengerät etwa jede Sekunde nach, auch gleich nach einem Neustart. `key`: der eigene offene Versuch. */
export function useCardFollow(cards: Runner | undefined, online: boolean, key: string | undefined, other: OtherCard | null | undefined) {
  const charging = online && !!key;
  useEffect(() => cards && charging ? repeat(cards.follow, () => cards.pace) : undefined, [cards, charging, key]);
  const watched = online && !other?.result ? other?.key : undefined;
  useEffect(() => cards && watched ? repeat(cards.check, () => cardPace.unclear) : undefined, [cards, watched]);
}
