// Paket „Nur Kasse“: verbindet den Verkauf am Gerät mit den Ansichten. Dieselben Teile laufen am Standort und in der Demo.
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cardPace } from './cafe-card';
import { findReceipt, ReceiptDetail, Receipts } from './cafe-receipts';
import { cardSale, receiptNumber, type SaleClient, type SaleSnapshot } from './cafe-sale';
import { SaleDone } from './cafe-sale-pay';
import { SaleView, type SaleProps } from './cafe-sale-view';
import { ScanStop } from './cafe-scan-view';
import { haptic } from './design/index';
import { SharedFrame } from './shared-frame';

const never = () => () => {};
const nothing = () => undefined;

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

/**
 * Stand des Verkaufs. Ein offener Vorgang geht von selbst mit demselben Schlüssel erneut hinaus: nach einem Neustart sofort,
 * danach mit wachsendem Abstand bis zehn Sekunden. Einen Versuch am Kartengerät fragt sie etwa jede Sekunde nach. `refresh` holt nach
 * jedem Ergebnis den neuen Schichtstand.
 */
export function useSales(sales: SaleClient | undefined, online: boolean, refresh: () => void): SaleSnapshot | undefined {
  const state = useSyncExternalStore<SaleSnapshot | undefined>(sales?.subscribe ?? never, sales?.getSnapshot ?? nothing, sales?.getSnapshot ?? nothing);
  const waiting = online && !!state?.unclear && !state.sending;
  const key = state?.pending?.command.key;
  const attempt = useRef({ key, count: 0 });
  useEffect(() => {
    if (!sales || !waiting) return undefined;
    if (attempt.current.key !== key) attempt.current = { key, count: 0 };
    const timer = setTimeout(sales.retry, Math.min(attempt.current.count++ * 2000, 10000));
    return () => clearTimeout(timer);
  }, [sales, waiting, key]);
  const charging = online && !!cardSale(state?.pending);
  useEffect(() => sales && charging ? repeat(sales.follow, () => sales.pace) : undefined, [sales, charging, key]);
  const watched = online && !state?.other?.result ? state?.other?.key : undefined;
  useEffect(() => sales && watched ? repeat(sales.check, () => cardPace.unclear) : undefined, [sales, watched]);
  const previous = useRef(key);
  useEffect(() => {
    if (previous.current && !key) {
      if (sales?.getSnapshot().failure) haptic.error();
      else haptic.success();
      refresh();
    }
    previous.current = key;
  }, [sales, key, refresh]);
  return state;
}

type Props = SaleProps & { tab: 'sale' | 'receipts' };
export function Counter({ tab, ...props }: Props) {
  if (tab === 'receipts') return <Receipts {...props} />;
  return props.state.done ? <Finish {...props} /> : <SaleView {...props} />;
}

function Finish({ board, view, sales, state }: SaleProps) {
  const [viewing, setViewing] = useState<string | null>(null);
  const receipt = viewing ? state.reversed ?? findReceipt(state, viewing) : undefined;
  const show = (id: string | null) => { sales.forgetReversal(); setViewing(id); };
  if (!receipt) return <SaleDone view={view} sales={sales} state={state} showReceipt={() => show(state.done?.receipt.id ?? null)} />;
  return (
    <SharedFrame key="receipt" {...view} title={`Beleg ${receiptNumber(receipt)}`} scrollKey={receipt.id}
      onBack={() => show(null)}>
      <ScanStop>Tippe zuerst auf „Nächster Verkauf“.</ScanStop>
      <ReceiptDetail key={receipt.id} receipt={receipt} {...{ board, sales, state }} online={view.state.status === 'online'} show={next => show(next.id)} />
    </SharedFrame>
  );
}
