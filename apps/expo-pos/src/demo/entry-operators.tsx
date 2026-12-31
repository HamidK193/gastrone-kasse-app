// The terminal: what the Kasse shows when it is opened. The header says where and when (venue, day,
// live clock), the people of this venue stand as tiles with photo or initials, and "Heute" shows the
// shift, occupied tables and who is on duty. One tap on a person, then the PIN: on the iPhone in a
// sheet, on the iPad in the side panel next to the tiles (it replaces "Heute" while open). Only
// exceptions carry a badge (im Dienst, Pause, gesperrt, neue PIN). Profiles without PIN enter
// directly. Choosing a person or entering the PIN never starts working time.
import React, { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { berlinDay, LiveClock } from './live-clock';
import { appProfiles, entryRoute, identityFixture as f, pilot } from './model';
import { OperatorSheet } from './operator-sheet';
import { usePhotos } from './photo-store';
import { pinCredential } from './pin-verifier';
import { TableGrid } from './table-tile';
import { TerminalActions } from './terminal-actions';
import { todayFacts, TodayPanel } from './terminal-today';
import {
  Avatar,
  Banner,
  color,
  IconButton,
  Screen,
  space,
  StatusBadge,
  Tile,
  Txt,
  useLayoutMetrics,
} from './design/index';
import type { Tone } from './design/index';

/** Narrowest person tile on the iPad; below it the grid takes one column less. */
const TILE_MIN = 168;
/** Height above the grid on the iPad: header, heading and the note under the tiles. */
const CHROME = 230;

/** Side panel on the iPad: 38 % of the width, at least 380 pt so "Heute" never wraps its rows. */
export function sideWidth(width: number) {
  return Math.round(Math.min(420, Math.max(380, width * 0.38)));
}

/**
 * Columns of the people grid. iPhone: two (one at 320 pt with large text). iPad: as many tiles of at
 * least 168 pt as fit beside the side panel, but no wider than a calm block for the team size (five
 * people: three columns), two to five, without a single tile alone in the last row.
 */
export function gridColumns(width: number, wide: boolean, fontScale: number, edge: number, count: number) {
  if (!wide) return width < 360 && fontScale > 1.15 ? 1 : 2;
  const content = width - sideWidth(width) - 2 * edge;
  const fit = Math.floor((content + space.sm) / (TILE_MIN + space.sm)) - (fontScale > 1.3 ? 1 : 0);
  let columns = Math.max(2, Math.min(5, fit, Math.ceil(Math.sqrt(count * 1.5))));
  if (columns > 2 && count % columns === 1) columns -= 1;
  return columns;
}

/** iPad tiles grow into the free height (164 to 240 pt) instead of leaving an empty area below. */
export function tileHeight(height: number, wide: boolean, rows: number) {
  if (!wide) return 148;
  return Math.max(164, Math.min(240, Math.floor((height - CHROME) / Math.max(1, rows)) - space.sm));
}

export function OperatorsScreen() {
  const { session, act, now } = useDemo();
  const lockedOperator = session?.operator?.lockedAt ? session.operator : null;
  const [selected, setSelected] = useState(lockedOperator ? lockedOperator.staffProfileId : '');
  const [sheetOpen, setSheetOpen] = useState(
    !!lockedOperator && pinCredential(session!, lockedOperator.staffProfileId).state !== 'off',
  );
  const [error, setError] = useState('');
  const { wide, width, height, fontScale, edge } = useLayoutMetrics();
  const narrow = !wide && width < 360;
  const photos = usePhotos();
  const state = session!;
  const venueId = state.deviceAccess!.venueId;
  const venue = f.venues.find(v => v.id === venueId)?.name ?? '';
  const profiles = appProfiles(state).sort((a, b) => Number(b.pinState === 'off') - Number(a.pinState === 'off'));
  const columns = gridColumns(width, wide, fontScale, edge, profiles.length);
  const tileMin = tileHeight(height, wide, Math.ceil(profiles.length / columns));
  const shift = todayFacts(state).shift;
  const inline = wide && !!selected && sheetOpen;

  const stateOf = (id: string): { label: string; tone: Tone } => {
    const work = state.workSessions.findLast(w => w.staffProfileId === id && w.venueId === venueId);
    if (state.revokedProfiles.includes(id) || state.lockedProfiles.includes(id)) {
      return { label: 'Gesperrt', tone: 'critical' };
    }
    if (pinCredential(state, id).state === 'resetRequired') return { label: 'Neue PIN', tone: 'attention' };
    if (work?.status === 'working') return { label: 'Im Dienst', tone: 'positive' };
    if (work?.status === 'paused') return { label: 'Pause', tone: 'attention' };
    return { label: 'Bereit', tone: 'neutral' };
  };
  // Leaving a locked operator session means "another profile": it ends here, as before.
  const endLockedSession = () => {
    if (!session?.operator) return;
    try {
      act({ type: 'switchOperator' });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const choose = (id: string) => {
    setError('');
    if (inline && selected === id) return;
    if (lockedOperator && lockedOperator.staffProfileId !== id) endLockedSession();
    if (pinCredential(state, id).state === 'off' && !state.lockedProfiles.includes(id)) {
      try {
        const next = act({ type: 'unlock', staffProfileId: id });
        router.replace(entryRoute(next));
      } catch (e) {
        setError((e as Error).message);
      }
      return;
    }
    setSelected(id);
    setSheetOpen(true);
  };
  const closeSheet = () => {
    setSheetOpen(false);
    endLockedSession();
  };

  const header = (
    <View style={styles.heading}>
      <View style={styles.venueLine}>
        <Txt variant={wide ? 'largeTitle' : 'title'} tone="onAccent" accessibilityRole="header" style={styles.venue}>
          {venue}
        </Txt>
        {pilot ? null : <StatusBadge label="Demo" size="sm" style={styles.demoBadge} />}
      </View>
      <Txt variant="callout" color={color.onBrandSecondary}>
        {pilot ? pilot.city : berlinDay(now ? new Date(now()) : undefined, narrow)}
      </Txt>
    </View>
  );
  const headerRight = (
    <>
      <LiveClock large={wide} now={now} />
      <IconButton icon="help" variant="brand" accessibilityLabel="Hilfe öffnen" onPress={() => {
        setSheetOpen(false);
        router.push('/help');
      }} />
    </>
  );
  const side = inline ? (
    <OperatorSheet key={selected} profileId={selected} visible inline onClose={closeSheet} />
  ) : (
    <>
      <TodayPanel session={state} now={now?.()} />
      <View style={wide ? styles.sideEnd : null}>
        <TerminalActions />
      </View>
    </>
  );

  return (
    <Screen
      headerContent={header}
      headerRight={headerRight}
      side={side}
      sideWidth={wide ? sideWidth(width) : undefined}
    >
      {state.stripeSandbox ? (
        <Banner tone="info" title="GastrOne · Stripe-Sandbox">
          Fiktive Profile und Berliner Ortszeit. Mit Kim ohne PIN starten und mit einer simulierten Karte kassieren.
        </Banner>
      ) : pilot ? (
        <Banner tone="info" title="Training · Testschicht ab 11 Uhr">
          Fiktive Profile. Beim Neuladen gehen Bestellungen und Dienstzeiten verloren.
        </Banner>
      ) : null}
      {state.receptionOnly ? <Banner tone="info">Mit Empfang · Demozeit ab 18:10 Uhr</Banner> : null}
      {lockedOperator ? (
        <Banner tone="info">
          {`${lockedOperator.name} hat das Gerät gesperrt. ` +
            'Mit der PIN geht es weiter, oder wähl ein anderes Profil.'}
        </Banner>
      ) : null}
      {error ? <Banner tone="critical">{error}</Banner> : null}
      <View style={styles.headingRow}>
        <Txt variant="title" accessibilityRole="header">
          Profil wählen
        </Txt>
        {/* iPhone: "Heute" sits below the people, so the shift state stays visible up here. */}
        {wide ? null : (
          <StatusBadge label={`Schicht ${shift.label.toLowerCase()}`} tone={shift.tone} size="sm" />
        )}
      </View>
      <TableGrid columns={columns}>
        {profiles.map(p => {
          const badge = stateOf(p.id);
          const role = f.roles[p.role].label;
          const quiet = badge.label === 'Bereit';
          return (
            <Tile
              key={p.id}
              padding={narrow ? 'sm' : 'lg'}
              minHeight={tileMin}
              selected={inline ? selected === p.id : false}
              accessibilityLabel={`${p.displayName}, ${role}, ${badge.label}`}
              onPress={() => choose(p.id)}
              style={[styles.person, wide ? styles.personWide : null]}
            >
              <Avatar
                name={p.displayName}
                colorKey={p.id}
                size={wide ? 96 : narrow ? 48 : 56}
                photoUri={photos.person(p.id)}
                status={quiet || badge.tone === 'neutral' ? undefined : badge.tone}
              />
              <View style={[styles.name, wide ? styles.nameWide : null]}>
                <Txt variant="headline" numberOfLines={1} align={wide ? 'center' : undefined}>
                  {p.displayName}
                </Txt>
                <Txt variant="callout" tone="secondary" numberOfLines={1} align={wide ? 'center' : undefined}>
                  {role}
                </Txt>
              </View>
              {quiet ? null : <StatusBadge label={badge.label} tone={badge.tone} size="sm" />}
            </Tile>
          );
        })}
      </TableGrid>
      <Txt variant="caption" tone="secondary" style={styles.note}>
        Die Arbeitszeit beginnt erst mit „Dienst beginnen“.
      </Txt>
      {!wide && !!selected ? (
        <OperatorSheet key={selected} profileId={selected} visible={sheetOpen} onClose={closeSheet} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 2 },
  headingRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.sm, rowGap: 4 },
  venueLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs, rowGap: 2 },
  venue: { flexShrink: 1 },
  demoBadge: { alignSelf: 'center' },
  person: { flex: 1, gap: space.sm },
  name: { gap: 2 },
  // iPad: the person stands centred in the taller tile, like a sign-in picker.
  personWide: { alignItems: 'center', justifyContent: 'center', gap: space.md },
  nameWide: { alignItems: 'center' },
  note: { paddingHorizontal: space.xxs },
  sideEnd: { marginTop: 'auto' },
});
