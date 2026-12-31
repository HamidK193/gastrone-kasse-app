import React from 'react';
import { Banner, Button, Sheet, Txt } from './design/index';
import type { Offer } from './reception-protocol';
import { guestCount } from './table-format';

export function ReceptionSheet({ offer, onDecision, error }: {
  offer: Offer;
  onDecision: (offer: Offer, accept: boolean) => void;
  error: string;
}) {
  const title = offer.tableIds.length > 1 ? 'Tische' : 'Tisch';
  return (
    <Sheet
      visible
      dismissible={false}
      onClose={() => {}}
      title="Übergabe vom Empfang"
      description={`${title} ${offer.tableIds.join(' + ')} · ${guestCount(offer.guests)} · ${offer.visitId}`}
      footer={
        <>
          <Button title="Gruppe übernehmen" onPress={() => onDecision(offer, true)} />
          <Button title="Ablehnen" variant="secondary" onPress={() => onDecision(offer, false)} />
        </>
      }
    >
      <Txt tone="secondary">Nach der Übernahme kannst du Artikel für die Gruppe erfassen.</Txt>
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}
