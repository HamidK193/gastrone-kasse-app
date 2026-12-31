// "Verwaltung" for profiles with catalog rights: products (with their photo), product groups, the
// "Favoriten" of the order screen (pin, unpin, manual order), and PINs and photos of other profiles. Editors open as sheets; results are confirmed with a toast. Opening it never starts
// work time; the back button leads to the tables when on duty, otherwise to the Dienst screen.
import React, { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { MAX_FAVORITES, ProductGroup } from './catalog-admin';
import { GroupEditor, groupsLabel, ProductEditor } from './catalog-editors';
import { countLabel } from './duty';
import {
  appProfiles,
  canServe,
  canManageDevices,
  canManageLeadership,
  favoriteProducts,
  hasGrant,
  identityFixture as f,
  isSoldOut,
  pilot,
  Product,
} from './model';
import { pinCredential, pinRequired } from './pin-verifier';
import { ArticlePhoto } from './article-photo';
import { PersonPhotoSheet, PhotoButton } from './photo-picker';
import { usePhotos } from './photo-store';
import { Shell } from './ui';
import { TablePlanAdministration } from './table-plan-admin';
import { LeadershipAdministration } from './leadership-ui';
import {
  Amount,
  Avatar,
  Banner,
  Button,
  categoryColors,
  Chip,
  EmptyState,
  Field,
  haptic,
  IconButton,
  ListGroup,
  ListRow,
  Sheet,
  radius,
  space,
  StatusBadge,
  Txt,
  useToast,
} from './design/index';

type Section = 'products' | 'groups' | 'favorites' | 'pins' | 'tables' | 'leadership';
type PinOperation = 'reset' | 'require' | 'remove';
type PinTarget = { id: string; version: number; key: string; operations: PinOperation[] };

const sections: { value: Section; label: string }[] = [
  { value: 'products', label: 'Produkte' },
  { value: 'groups', label: 'Warengruppen' },
  { value: 'favorites', label: 'Favoriten' },
  { value: 'pins', label: 'PINs' },
];
const pinAction: Record<PinOperation, { title: string; detail: string }> = {
  reset: {
    title: 'PIN zurücksetzen',
    detail: 'Die Person legt danach in der Profilwahl eine eigene neue PIN fest.',
  },
  require: { title: 'PIN-Pflicht aktivieren', detail: 'Die Person legt danach eine eigene neue PIN fest.' },
  remove: {
    title: 'PIN entfernen',
    detail: 'Künftig ohne PIN wählbar: Jede Person am Gerät könnte dieses Profil verwenden.',
  },
};
const saved = 'Historische Positionen bleiben unverändert.';

/** The category colour of the order screen, so a group looks the same in both places. */
function HueDot({ group, wide = false }: { group: string; wide?: boolean }) {
  return (
    <View style={[styles.dotBox, wide ? styles.thumbBox : null]}>
      <View style={[styles.dot, { backgroundColor: categoryColors(group).strong }]} />
    </View>
  );
}

/** The article photo as a small thumbnail, in place of the colour dot. */
function Thumb({ uri }: { uri: string }) {
  return (
    <View style={styles.thumbBox}>
      <ArticlePhoto uri={uri} style={styles.thumb} />
    </View>
  );
}

function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button title="Anlegen" icon="plus" variant="quiet" size="sm" accessibilityLabel={label} onPress={onPress} />
  );
}

export function AdministrationScreen() {
  const { session, now } = useDemo();
  const toast = useToast();
  const [section, setSection] = useState<Section>('products');
  const [product, setProduct] = useState<Product | 'new' | null>(null);
  const [group, setGroup] = useState<ProductGroup | 'new' | null>(null);
  const [pinTarget, setPinTarget] = useState<PinTarget | null>(null);
  const [photoPerson, setPhotoPerson] = useState<{ id: string; name: string; key: number } | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const photos = usePhotos();
  const state = session!;
  if (!hasGrant(state, 'catalog.manage')) {
    return (
      <Shell title="Verwaltung">
        <Banner tone="critical">
          Keine Verwaltungsberechtigung. Wechsle im Profil zu einem berechtigten Profil.
        </Banner>
      </Shell>
    );
  }
  const done = (title: string, detail?: string) => {
    haptic.success();
    toast.show({ title, detail });
  };
  const others = appProfiles(state).filter(p => p.id !== state.operator!.staffProfileId);
  const onDuty = canServe(state);
  const anyArticlePhoto = state.catalog.some(p => !!photos.article(p.id));
  const options: typeof sections = [
    ...sections,
    ...(state.operator?.role === 'owner' ? [{ value: 'tables' as const, label: 'Tische' }] : []),
    ...(canManageLeadership(state) ? [{ value: 'leadership' as const, label: 'Schichtleitung' }] : []),
  ];

  return (
    <Shell
      title="Verwaltung"
      active="administration"
      back={onDuty ? '/tables' : '/shift'}
      backLabel={onDuty ? 'Zurück zu den Tischen' : 'Zurück zum Dienst'}
    >
      {pilot ? <Banner tone="info">Änderungen in der Testkasse gelten nur in diesem Tab.</Banner> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Verwaltungsbereich" style={styles.sectionChips}>
        {options.map(option => (
          <Chip key={option.value} label={option.label} selected={section === option.value}
            onPress={() => setSection(option.value)} />
        ))}
      </View>
      {canManageDevices(state) ? (
        <Button title="Drucker & Belege" icon="receipt" variant="quiet" size="sm"
          style={styles.deviceLink} onPress={() => router.push('/devices')} />
      ) : null}
      {section === 'leadership' && canManageLeadership(state) ? <LeadershipAdministration /> : null}
      {section === 'tables' && state.operator?.role === 'owner' ? <TablePlanAdministration /> : null}

      {section === 'products' ? (
        <ListGroup
          separatorInset={anyArticlePhoto ? 60 : 52}
          title="Produkte"
          aside={<AddButton label="Produkt anlegen" onPress={() => setProduct('new')} />}
        >
          {state.catalog.map(p => (
            <ListRow
              key={p.id}
              title={p.name}
              leading={(() => {
                const uri = photos.article(p.id);
                return uri ? <Thumb uri={uri} /> : <HueDot group={p.group} wide={anyArticlePhoto} />;
              })()}
              subtitle={
                p.modifierGroups?.length
                  ? `${p.group}, ${countLabel(p.modifierGroups.length, 'Extragruppe', 'Extragruppen')}`
                  : p.group
              }
              trailing={isSoldOut(state, p.id, now?.())
                ? <StatusBadge label="Ausverkauft" tone="critical" size="sm" />
                : <Amount cents={p.cents} weight="regular" />}
              onPress={() => setProduct(p)}
            />
          ))}
        </ListGroup>
      ) : null}

      {section === 'groups' ? (
        <ListGroup
          separatorInset={52}
          title="Warengruppen"
          aside={<AddButton label="Warengruppe anlegen" onPress={() => setGroup('new')} />}
          footer="Die Umsatzgruppe gilt für künftige Positionen. Historische Bestellungen behalten ihre Zuordnung."
        >
          {state.productGroups.map(g => (
            <ListRow
              key={g.id}
              title={g.name}
              leading={<HueDot group={g.name} />}
              subtitle={g.superGroup}
              value={groupsLabel[g.revenueGroup]}
              onPress={() => setGroup(g)}
            />
          ))}
        </ListGroup>
      ) : null}

      {section === 'favorites' ? <FavoritesSection /> : null}

      {section === 'pins' ? (
        others.length ? (
          <ListGroup
            title="Andere Profile"
            separatorInset={68}
            footer="Ein Zurücksetzen hebt keine Sperre nach Fehlversuchen auf. Dafür braucht es eine eigene Freigabe."
          >
            {others.map(p => {
              const credential = pinCredential(state, p.id);
              const operations: PinOperation[] = [
                'reset',
                ...(credential.state === 'off' ? (['require'] as const) : []),
                ...(!pinRequired(p.id) && credential.state !== 'off' ? (['remove'] as const) : []),
              ];
              return (
                <ListRow
                  key={p.id}
                  title={p.displayName}
                  subtitle={
                    f.states.pinState[credential.state] + (pinRequired(p.id) ? ', Pflicht für Freigaben' : '')
                  }
                  leading={<Avatar name={p.displayName} colorKey={p.id} photoUri={photos.person(p.id)} />}
                  trailing={
                    <PhotoButton
                      accessibilityLabel={`Foto von ${p.displayName} ändern`}
                      onPress={() => {
                        setPhotoPerson({ id: p.id, name: p.displayName, key: (photoPerson?.key ?? 0) + 1 });
                        setPhotoOpen(true);
                      }}
                    />
                  }
                  chevron
                  onPress={() =>
                    setPinTarget({
                      id: p.id,
                      version: credential.version,
                      key: `pin:${p.id}:${credential.version}:${state.next}`,
                      operations,
                    })
                  }
                />
              );
            })}
          </ListGroup>
        ) : (
          <EmptyState title="Keine anderen Profile an diesem Standort." icon="users" />
        )
      ) : null}

      {product !== null ? (
        <ProductEditor
          key={product === 'new' ? 'new' : product.id}
          product={product === 'new' ? undefined : product}
          onCancel={() => setProduct(null)}
          onSaved={() => {
            setProduct(null);
            done('Produkt gespeichert', saved);
          }}
        />
      ) : null}
      {group !== null ? (
        <GroupEditor
          key={group === 'new' ? 'new' : group.id}
          group={group === 'new' ? undefined : group}
          onCancel={() => setGroup(null)}
          onSaved={() => {
            setGroup(null);
            done('Warengruppe gespeichert', saved);
          }}
        />
      ) : null}
      {photoPerson ? (
        <PersonPhotoSheet
          key={photoPerson.key}
          staffProfileId={photoPerson.id}
          name={photoPerson.name}
          visible={photoOpen}
          onClose={() => setPhotoOpen(false)}
        />
      ) : null}
      {pinTarget ? (
        <PinSettingSheet
          key={pinTarget.key}
          target={pinTarget}
          onClose={() => setPinTarget(null)}
          onDone={() => {
            setPinTarget(null);
            done('PIN-Einstellung geändert', 'Die PIN wird niemals angezeigt.');
          }}
        />
      ) : null}
    </Shell>
  );
}

/**
 * Favourites appear first when ordering, exactly in this order; nothing reorders them automatically.
 * Each change is its own audited command (no reason needed, no tax effect).
 */
function FavoritesSection() {
  const { session, act } = useDemo();
  const [error, setError] = useState('');
  const state = session!;
  const favorites = favoriteProducts(state);
  const others = state.catalog.filter(p => !favorites.includes(p));
  const full = favorites.length >= MAX_FAVORITES;
  const change = (product: Product, operation: 'pin' | 'unpin' | 'up' | 'down') => {
    const version = state.favoritesVersion ?? 0;
    try {
      act({
        type: 'favorite',
        productId: product.id,
        operation,
        expectedVersion: version,
        key: ['favorite', state.id, version, product.id, operation].join(':'),
      });
      setError('');
      haptic.select();
    } catch (e) {
      setError((e as Error).message);
      haptic.error();
    }
  };
  return (
    <>
      {error ? <Banner tone="critical" onDismiss={() => setError('')}>{error}</Banner> : null}
      <ListGroup
        title="Favoriten"
        separatorInset={52}
        footer="Stehen beim Bestellen zuerst, genau in dieser Reihenfolge."
      >
        {favorites.length ? favorites.map((p, index) => (
          <ListRow
            key={p.id}
            title={p.name}
            numberOfLines={2}
            leading={<HueDot group={p.group} />}
            trailing={
              <View style={styles.order}>
                <IconButton icon="chevron-up" size="sm" accessibilityLabel={`${p.name} nach vorn`}
                  disabled={index === 0} onPress={() => change(p, 'up')} />
                <IconButton icon="chevron-down" size="sm" accessibilityLabel={`${p.name} nach hinten`}
                  disabled={index === favorites.length - 1} onPress={() => change(p, 'down')} />
                <IconButton icon="x" size="sm" accessibilityLabel={`${p.name} aus Favoriten entfernen`}
                  onPress={() => change(p, 'unpin')} />
              </View>
            }
          />
        )) : (
          <ListRow title="Noch keine Favoriten" subtitle="Füge unten Produkte hinzu." />
        )}
      </ListGroup>
      {others.length ? (
        <ListGroup
          title="Weitere Produkte"
          separatorInset={52}
          footer={full ? `Höchstens ${MAX_FAVORITES} Favoriten. Entferne zuerst einen.` : undefined}
        >
          {others.map(p => (
            <ListRow
              key={p.id}
              title={p.name}
              subtitle={p.group}
              leading={<HueDot group={p.group} />}
              trailing={
                <IconButton icon="plus" size="sm" accessibilityLabel={`${p.name} zu Favoriten hinzufügen`}
                  disabled={full} onPress={() => change(p, 'pin')} />
              }
            />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}

function PinSettingSheet({ target, onClose, onDone }: { target: PinTarget; onClose: () => void; onDone: () => void }) {
  const { act } = useDemo();
  const [operation, setOperation] = useState<PinOperation>(target.operations[0]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const name = f.staffProfiles.find(p => p.id === target.id)?.displayName ?? '';
  const confirm = () => {
    try {
      act({
        type: 'managePin',
        staffProfileId: target.id,
        operation,
        expectedVersion: target.version,
        key: target.key,
        reason,
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={`PIN von ${name}`}
      footer={
        <>
          <Button
            title={pinAction[operation].title}
            variant={operation === 'remove' ? 'danger' : 'primary'}
            onPress={confirm}
          />
          <Button title="Abbrechen" variant="secondary" onPress={onClose} />
        </>
      }
    >
      {target.operations.length > 1 ? (
        <ListGroup>
          {target.operations.map(op => (
            <ListRow
              key={op}
              title={pinAction[op].title}
              control="radio"
              checked={op === operation}
              onPress={() => setOperation(op)}
            />
          ))}
        </ListGroup>
      ) : null}
      <Txt tone="secondary">{pinAction[operation].detail}</Txt>
      <Field label="Grund der Änderung" value={reason} onChangeText={setReason} />
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  deviceLink: { alignSelf: 'flex-start' },
  dotBox: { width: 24, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  thumbBox: { width: 32, alignItems: 'center', justifyContent: 'center' },
  order: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  thumb: { width: 32, height: 32, borderRadius: radius.sm, borderCurve: 'continuous' },
});
