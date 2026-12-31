// Einstellungen „Belegvorlage“: Aussehen neuer Testbelege mit einem Muster, das jede Änderung sofort zeigt.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { ReceiptLook, VenueSettings } from '../../../../packages/owner/settings';
import { VenueLogo } from './cafe-layout';
import { countries, currentDetails, draftOf } from './cafe-venue';
import type { DetailsWay, VenueWay } from './cafe-venue-view';
import { useWay } from './cafe-way';
import { WayBar, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import { Checkbox, Field, ListGroup, ListRow, Segmented, Txt, color, elevation, formatCents, space } from './design/index';
import { SharedFrame } from './shared-frame';

/** Erfundener Verkauf, dessen Beträge in sich aufgehen: 19 % auf den Kaffee, 7 % auf den Kuchen. */
const sample = {
  lines: [{ name: '2 × Cappuccino', cents: 760 }, { name: '1 × Käsekuchen', cents: 420 }],
  total: 1180, taxes: [{ rate: '7 %', net: 393, tax: 27 }, { rate: '19 %', net: 639, tax: 121 }],
};
const paper = { 58: 208, 80: 280 } as const;

function Pair({ left, right, strong }: { left: string; right: string; strong?: boolean }) {
  return (
    <View style={styles.pair}>
      <Txt variant="caption" weight={strong ? 'bold' : undefined} tabular style={styles.fill}>{left}</Txt>
      <Txt variant="caption" weight={strong ? 'bold' : undefined} tabular align="right">{right}</Txt>
    </View>
  );
}
/** Was fehlt, steht im Muster an seinem Platz. `details` ist `undefined`, solange der Stand nicht bekannt ist. */
export function ReceiptPaper({ look, venue, details, counter }: { look: ReceiptLook; venue: VenueSettings; details?: ReturnType<typeof currentDetails> | null; counter: boolean }) {
  const logo = look.showLogo ? venue.logo : null;
  const centre = (text: string, bold = false) => <Txt variant="caption" align="center" weight={bold ? 'bold' : undefined}>{text}</Txt>;
  return (
    <View testID="receipt-paper" accessible accessibilityLabel={`Muster auf ${look.width} Millimetern`} style={[styles.paper, { width: paper[look.width] }]}>
      <Txt variant="caption" tone="secondary" align="center">Muster, kein Zahlungsbeleg</Txt>
      <View style={styles.centre}>
        {logo ? <VenueLogo logo={logo} width={paper[look.width] - 80} height={56} /> : null}
        {!logo || look.showName ? <Txt variant="headline" align="center">{venue.name}</Txt> : null}
        {details ? (
          <>
            {details.name !== venue.name ? centre(details.name) : null}
            {centre(details.street)}
            {centre(`${details.postalCode} ${details.city}`)}
            {details.country !== 'DEU' ? centre(countries[details.country] ?? details.country) : null}
            {centre(details.vatId ? `USt-IdNr. ${details.vatId}` : details.taxNumber ? `Steuernr. ${details.taxNumber}` : 'Steuernummer fehlt')}
          </>
        ) : details === null ? centre('Anschrift und Steuernummer fehlen') : null}
        {look.header.trim() ? centre(look.header.trim()) : null}
      </View>
      <View style={styles.block}>
        <Pair left="Beleg T-1" right="12:30 Uhr" />
        {look.showTable && !counter ? <Txt variant="caption">Tisch 4</Txt> : null}
        {look.showStaff ? <Txt variant="caption">Es bediente dich Kim</Txt> : null}
      </View>
      <View style={styles.block}>{sample.lines.map(({ name, cents }) => <Pair key={name} left={name} right={formatCents(cents)} />)}</View>
      <View style={styles.block}>
        <Pair strong left="Summe" right={formatCents(sample.total)} />
        {sample.taxes.map(({ rate, net, tax }) => <Pair key={rate} left={`${rate} USt auf ${formatCents(net)}`} right={formatCents(tax)} />)}
      </View>
      {look.hospitality ? (
        <View style={styles.block}>
          <Txt variant="caption" weight="bold">Angaben zur Bewirtung</Txt>
          {['Anlass', 'Bewirtete Personen', 'Ort', 'Datum, Unterschrift'].map(label => (
            <View key={label} style={styles.blank}><Txt variant="caption">{label}</Txt></View>
          ))}
        </View>
      ) : null}
      {look.footer.trim() ? centre(look.footer.trim()) : null}
    </View>
  );
}

export function ReceiptPage({ page: { frame, done, online, beside, up, back, finish }, venue, details, counter, openDetails }: {
  page: PageProps; venue: VenueWay; details: DetailsWay; counter: boolean; openDetails: () => void;
}) {
  const { state, draft, failure } = useWay(venue);
  const taxes = useWay(details);
  const own = draft?.kind === 'receipt' ? draft : undefined;
  const frameProps = { ...frame, done, title: 'Belegvorlage', onBack: up };
  const notes = <WayNotes client={venue} online={online} finish={finish} />;
  if (!state) return <SharedFrame {...frameProps} footer={back}>{notes}<WayLoading failed={!!failure} /></SharedFrame>;
  const look = own?.receipt ?? state.receipt;
  const disabled = !venue.free;
  // Die Eingabe beginnt mit der ersten Änderung. So fragt die Seite beim Verlassen nur nach, wenn es etwas zu verlieren gibt.
  const set = (patch: Partial<ReceiptLook>) => {
    if (!own) venue.edit(draftOf(state, 'receipt'));
    venue.change({ receipt: { ...look, ...patch } });
  };
  const known = taxes.state ? currentDetails(taxes.state) ?? null : undefined;
  const missing = details.offered && known !== undefined && (!known || (!known.taxNumber && !known.vatId));
  const mark = (label: string, key: 'showLogo' | 'showName' | 'showTable' | 'showStaff' | 'hospitality', description?: string, off = false) => (
    <Checkbox label={label} description={description} checked={look[key]} disabled={disabled || off} onChange={next => set({ [key]: next })} />
  );
  const text = (label: string, key: 'header' | 'footer', placeholder: string) => (
    <Field label={label} value={look[key]} placeholder={placeholder} multiline maxLength={300} disabled={disabled} inputStyle={styles.text} onChangeText={next => set({ [key]: next })} />
  );
  const preview = <View style={styles.centre}><ReceiptPaper look={look} venue={state} details={known} counter={counter} /></View>;
  return (
    <SharedFrame {...frameProps} side={beside ? preview : undefined}
      footer={own ? <WayBar client={venue} online={online} finish={finish} /> : back}>
      {notes}
      <Segmented accessibilityLabel="Papierbreite" options={[{ value: '58', label: '58 mm' }, { value: '80', label: '80 mm' }]} value={String(look.width)} disabled={disabled}
        onChange={next => set({ width: next === '58' ? 58 : 80 })} />
      <View>
        {mark('Logo', 'showLogo', state.logo ? undefined : 'Noch kein Logo gespeichert')}
        {mark('Name zusätzlich zum Logo', 'showName', undefined, !look.showLogo || !state.logo)}
        {counter ? null : mark('Tisch', 'showTable')}
        {mark('Bedienung', 'showStaff')}
        {mark('Bewirtungsangaben', 'hospitality', 'Anlass, Personen, Ort und Unterschrift')}
      </View>
      {missing ? (
        <ListGroup dense><ListRow dense icon="alert" title="Firma und Steuern" subtitle={known ? 'Steuernummer oder USt-IdNr. fehlt' : 'Noch nicht eingetragen'} onPress={openDetails} /></ListGroup>
      ) : null}
      {text('Kopftext', 'header', 'Willkommen bei uns')}
      {text('Fußtext', 'footer', 'Danke für deinen Besuch!')}
      {beside ? null : preview}
    </SharedFrame>
  );
}

const styles = StyleSheet.create({
  paper: { padding: space.sm, gap: space.sm, backgroundColor: '#FFFFFF', ...elevation.raised },
  centre: { alignItems: 'center', gap: 2 },
  block: { gap: 2, borderTopWidth: 1, borderTopColor: color.hairline, paddingTop: space.xs },
  pair: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  fill: { flex: 1, minWidth: 0 },
  blank: { minHeight: 30, justifyContent: 'flex-end', borderBottomWidth: 1, borderBottomColor: color.hairlineStrong },
  text: { minHeight: 72, textAlignVertical: 'top' },
});
