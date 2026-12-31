// Route `/product/<id>`: the options as a full screen. Used for links that edit an existing draft
// (`edit=<unitId>`, `origin=table` from the table view). Adding from the catalog uses the sheet.
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { placeName } from './model';
import { useDemo } from './context';
import { EmptyState } from './design/index';
import { partyContext, partyTableRoute, PartyUnavailable } from './party-context';
import { usePhotos } from './photo-store';
import { useProductOptions } from './product-options';
import { Shell } from './ui';

type ProductParams = {
  id: string;
  table: string;
  party?: string;
  edit?: string;
  origin?: string;
  q?: string;
  category?: string;
};

export function ProductScreen() {
  const params = useLocalSearchParams<ProductParams>();
  const { session, act, now } = useDemo();
  const photos = usePhotos();
  const product = session!.catalog.find(p => p.id === params.id);
  const { table, party } = partyContext(session!, params.table, params.party);
  const editing = table?.units.find(u => u.id === params.edit && u.status === 'draft' &&
    u.partyId === party?.id && u.productId === params.id && u.authorId === session!.operator?.staffProfileId);
  const back = table && party
    ? params.origin === 'table'
      ? partyTableRoute(table.id, party.id)
      : { pathname: '/catalog' as const, params: {
        table: table.id, party: party.id, q: params.q ?? '', category: params.category ?? 'Alle',
      } }
    : undefined;
  const available = !!product && !!table && !!party && !['free', 'clean'].includes(table.status) &&
    (!params.edit || !!editing);
  const { body, footer } = useProductOptions(available ? {
    session: session!,
    act,
    at: now?.(),
    table: table!,
    party: party!,
    product: product!,
    photoUri: photos.article(product!.id),
    editing,
    token: [params.id, params.edit ?? 'new'].join(':'),
    onDone: () => router.replace(back!),
  } : null);

  if (!product || !table) {
    return (
      <Shell title="Auswahl nicht gefunden" back="/tables" navigation={false}>
        <EmptyState title="Wähle einen Tisch und danach einen Artikel."
          action={{ label: 'Zur Tischübersicht', onPress: () => router.replace('/tables') }} />
      </Shell>
    );
  }
  if (!party) {
    return <PartyUnavailable session={session!} tableParam={params.table} partyParam={params.party} />;
  }
  if (!available) {
    return (
      <Shell title="Auswahl nicht verfügbar" back={partyTableRoute(table.id, party.id)} navigation={false}>
        <EmptyState title="Nur eigene, ungesendete Positionen an einem geöffneten Tisch lassen sich ändern."
          action={{
            label: `Zu ${placeName(table)}`,
            onPress: () => router.replace(partyTableRoute(table.id, party.id)),
          }} />
      </Shell>
    );
  }
  return (
    <Shell title={product.name} back={back} navigation={false} footer={footer}>
      {body}
    </Shell>
  );
}
