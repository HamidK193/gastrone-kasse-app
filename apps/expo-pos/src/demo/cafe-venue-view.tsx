// Einstellungen „Betrieb“: Logo, Name, Firma und Steuern, Kontakt und Öffnungszeiten.
import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { VenueSettings } from '../../../../packages/owner/settings';
import { VenueLogo } from './cafe-layout';
import {
  countries, currentDetails, detailLimits, detailNames, detailsDraft, draftOf, fullTime, hoursLabel, sameHours, weekDays,
  type DetailKey, type DetailsDraft, type VenueDraft,
} from './cafe-venue';
import { useWay, type WayClient } from './cafe-way';
import { SplitPage, TimeInput, WayBar, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import { Button, Checkbox, Field, ListGroup, ListRow, Segmented, Txt, color, radius, space } from './design/index';
import { pickLogo } from './logo-image';

export type VenueWay = WayClient<'betrieb', VenueDraft>;
export type DetailsWay = WayClient<'angaben', DetailsDraft>;
type Kind<K extends VenueDraft['kind']> = Extract<VenueDraft, { kind: K }>;
type Form<K extends VenueDraft['kind']> = { draft: Kind<K>; change: (patch: Partial<Kind<K>>) => void; disabled: boolean };
const titles = { logo: 'Logo', name: 'Name', contact: 'Kontakt', hours: 'Öffnungszeiten' } as const;
type VenueForm = keyof typeof titles;
const company = 'Firma und Steuern';

/** Vorschau in voller Form auf weißem Grund, so steht das Logo auch in der Anmeldung und auf dem Beleg. */
function LogoForm({ state, draft, change, disabled }: Form<'logo'> & { state: VenueSettings }) {
  const [picking, setPicking] = useState(false);
  const [failure, setFailure] = useState('');
  async function pick() {
    if (picking) return;
    setPicking(true);
    setFailure('');
    const result = await pickLogo();
    setPicking(false);
    if (result.status === 'picked') change({ image: result.image });
    else if (result.status === 'failed') setFailure(result.message);
  }
  const { image } = draft;
  const shown = image ?? (image === undefined && state.logo);
  const action = (title: string, onPress: () => void, destructive = false) => (
    <Button title={title} size="sm" variant="secondary" destructive={destructive} disabled={disabled || picking} onPress={onPress} />
  );
  return (
    <>
      <View style={styles.frame}>
        {image ? <Image testID="new-logo" source={{ uri: image }} accessible={false} resizeMode="contain" style={styles.logo} />
          : shown ? <VenueLogo logo={shown} width={logoSize.width} height={logoSize.height} fallback={<Txt variant="caption" tone="secondary">Nicht geladen</Txt>} />
          : <Txt variant="caption" tone="secondary">Kein Logo</Txt>}
      </View>
      <View style={styles.actions}>
        {action(shown ? 'Anderes Logo wählen' : 'Logo auswählen', () => void pick())}
        {shown ? action('Logo entfernen', () => { setFailure(''); change({ image: state.logo ? null : undefined }); }, true) : null}
        {state.logo && image !== undefined ? action('Bisheriges Logo behalten', () => change({ image: undefined })) : null}
      </View>
      {failure ? <Txt variant="callout" tone="critical" accessibilityRole="alert">{failure}</Txt> : null}
    </>
  );
}

function ContactForm({ draft, change, disabled }: Form<'contact'>) {
  const plain = { autoCorrect: false, autoCapitalize: 'none', disabled } as const;
  return (
    <>
      <Field {...plain} label="Telefon" value={draft.phone} maxLength={40} keyboardType="phone-pad" autoComplete="off" onChangeText={phone => change({ phone })} />
      <Field {...plain} label="E-Mail" value={draft.email} maxLength={120} keyboardType="email-address" autoComplete="off" onChangeText={email => change({ email })} />
      <Field {...plain} label="Webseite" value={draft.website} maxLength={160} keyboardType="url" autoComplete="off" placeholder="www.mein-cafe.de"
        onChangeText={website => change({ website })} />
    </>
  );
}

/** Eine Zeile je Wochentag. Ohne Haken ist geschlossen. */
function HoursForm({ draft: { days, kitchen }, change, disabled }: Form<'hours'>) {
  const first = weekDays.find(({ day }) => days[day].open);
  const same = sameHours(days);
  return (
    <>
      <View style={styles.week}>
        {weekDays.map(({ day, name }) => {
          const { open, from, to } = days[day];
          const set = (patch: Partial<typeof days[typeof day]>) => change({ days: { ...days, [day]: { ...days[day], ...patch } } });
          return (
            <View key={day} testID="opening-day" style={styles.day}>
              <View style={styles.name}><Checkbox label={name} checked={open} disabled={disabled} onChange={next => set({ open: next })} /></View>
              {open ? (
                <View style={styles.times}>
                  <TimeInput label={`${name} von`} value={from} disabled={disabled} change={next => set({ from: next })} />
                  <Txt tone="secondary">–</Txt>
                  <TimeInput label={`${name} bis`} value={to} disabled={disabled} change={next => set({ to: next })} />
                </View>
              ) : <Txt variant="callout" tone="secondary">Geschlossen</Txt>}
            </View>
          );
        })}
      </View>
      {first && same ? (
        <View style={styles.actions}>
          <Button title={`Alle offenen Tage wie ${first.name}`} size="sm" variant="secondary" disabled={disabled} onPress={() => change({ days: same })} />
        </View>
      ) : null}
      <View style={styles.day}>
        <Txt variant="callout" weight="semibold" style={styles.fill}>Warme Küche bis</Txt>
        <TimeInput label="Warme Küche bis" value={kitchen} disabled={disabled} change={next => change({ kitchen: next })} />
      </View>
    </>
  );
}

function DetailsForm({ draft, change, disabled }: { draft: DetailsDraft; change: (patch: Partial<DetailsDraft>) => void; disabled: boolean }) {
  const field = (key: Exclude<DetailKey, 'country'>, props?: Partial<React.ComponentProps<typeof Field>>) => (
    <Field label={detailNames[key]} value={draft[key]} maxLength={detailLimits[key]} disabled={disabled} autoCorrect={false} autoComplete="off" {...props}
      onChangeText={text => change({ [key]: text })} />
  );
  const land = Object.entries({ ...countries, ...(countries[draft.country] ? null : { [draft.country]: draft.country }) }).map(([value, label]) => ({ value, label }));
  return (
    <>
      {field('name')}
      {draft.proposed ? <Txt variant="caption" tone="secondary">Die Adresse ist ein Vorschlag aus deinem Standort. Bitte prüfen und speichern.</Txt> : null}
      {field('street')}
      <View style={styles.pair}>
        {field('postalCode', { style: styles.code, tabular: true, keyboardType: draft.country === 'DEU' ? 'number-pad' : 'default' })}
        {field('city', { style: styles.fill })}
      </View>
      <View style={styles.label}>
        <Txt variant="callout" weight="semibold" tone="secondary">{detailNames.country}</Txt>
        <Segmented accessibilityLabel={detailNames.country} options={land} value={draft.country} disabled={disabled} onChange={country => change({ country })} />
      </View>
      {field('taxNumber', { tabular: true })}
      {field('vatId', { tabular: true, autoCapitalize: 'characters', placeholder: 'DE123456789' })}
    </>
  );
}

/** `address`: Anschrift aus dem Standortprofil, der Vorschlag für „Firma und Steuern“. */
export function VenuePage({ page, venue, details, address }: { page: PageProps; venue: VenueWay; details: DetailsWay; address: string }) {
  const { online, leave, finish } = page;
  const shown = useWay(venue);
  const taxes = useWay(details);
  const { state } = shown;
  const draft = shown.draft && shown.draft.kind in titles ? shown.draft : undefined;
  const now = taxes.state && currentDetails(taxes.state);
  const open = (kind: VenueForm) => { if (state && draft?.kind !== kind) leave(() => venue.edit(draftOf(state, kind))); };
  const locked = !venue.free || !details.free;
  const close = () => leave(() => {});

  function form() {
    if (taxes.draft) return {
      key: 'angaben', title: company, close, saving: taxes.saving, bar: <WayBar client={details} online={online} finish={finish} />,
      body: (
        <>
          <WayNotes client={details} online={online} finish={finish} />
          <DetailsForm draft={taxes.draft} disabled={!details.free} change={patch => details.change(patch)} />
        </>
      ),
    };
    if (!state || !draft) return undefined;
    const rest = { disabled: !venue.free, change: (patch: Partial<VenueDraft>) => venue.change(patch) };
    return {
      key: draft.kind, title: titles[draft.kind as VenueForm], close, saving: shown.saving, bar: <WayBar client={venue} online={online} finish={finish} />,
      body: (
        <>
          <WayNotes client={venue} online={online} finish={finish} />
          {draft.kind === 'logo' ? <LogoForm {...rest} state={state} draft={draft} /> : null}
          {draft.kind === 'name' ? <Field label="Name" value={draft.name} maxLength={60} disabled={rest.disabled} autoCorrect={false} onChangeText={name => rest.change({ name })} /> : null}
          {draft.kind === 'contact' ? <ContactForm {...rest} draft={draft} /> : null}
          {draft.kind === 'hours' ? <HoursForm {...rest} draft={draft} /> : null}
        </>
      ),
    };
  }
  const row = (kind: VenueForm, subtitle: string, trailing?: React.ReactNode) => (
    <ListRow dense title={titles[kind]} subtitle={subtitle} trailing={trailing} disabled={locked} onPress={() => open(kind)} />
  );
  return (
    <SplitPage page={page} title="Betrieb" form={form()}>
      {draft ? null : <WayNotes client={venue} online={online} finish={finish} />}
      {taxes.draft ? null : <WayNotes client={details} online={online} finish={finish} />}
      {state ? (
        <ListGroup dense>
          {row('logo', state.logo ? 'In der Anmeldung und oben links' : 'Kein Logo', state.logo ? <VenueLogo logo={state.logo} width={56} height={32} /> : undefined)}
          {row('name', state.name)}
          {details.offered ? (
            <ListRow dense title={company} subtitle={now ? `${now.name}, ${now.city}` : 'Noch nicht eingetragen'} disabled={locked || !taxes.state}
              onPress={() => { const { state: known } = taxes; if (known && !taxes.draft) leave(() => details.edit(detailsDraft(known, address))); }} />
          ) : null}
          {row('contact', [state.phone, state.email, state.website].filter(Boolean).join(' · ') || 'Noch nichts eingetragen')}
          {row('hours', hoursLabel(state.hours) + (state.kitchenUntil ? ` · Küche bis ${fullTime(state.kitchenUntil)}` : ''))}
        </ListGroup>
      ) : <WayLoading failed={!!shown.failure} />}
    </SplitPage>
  );
}

const logoSize = { width: 200, height: 96 };
const styles = StyleSheet.create({
  frame: { minHeight: 128, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1, borderColor: color.hairline, backgroundColor: color.surface },
  logo: logoSize,
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  week: { gap: space.xxs },
  // Bei großer Schrift rutschen die Uhrzeiten unter den Wochentag.
  day: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xs, minHeight: 48 },
  name: { flexGrow: 1, flexShrink: 0 },
  times: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fill: { flex: 1, minWidth: 0 },
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  code: { width: 104 },
  label: { gap: 6 },
});
