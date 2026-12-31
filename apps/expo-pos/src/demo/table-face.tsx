import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Txt, color, space, tone as tones, type IconName, type Tint, type Tone } from './design/index';
import { tableSize, tabletWidth, type TableSize } from './cafe-density';
import { waitText } from './wait-text';
import type { Station } from '../../../../packages/shift/live';

const stationIcon: Record<Station, IconName> = { bar: 'coffee', kueche: 'utensils' };

export interface TableFaceProps {
  name: string;
  /** Das Statuswort erklärt die Farbe der Kachel. */
  status: string;
  tone: Tone;
  tint?: Tint;
  /** Offener Betrag, steht direkt nach dem Status. */
  amount?: string;
  /** Wartezeit in Minuten. Ab zehn Minuten hervorgehoben. */
  minutes?: number;
  /** Stationen, um die es beim Status geht. */
  stations?: Station[];
  /** Plätze oder Gäste, wenn weder Betrag noch Zeit wichtiger sind. */
  detail?: string;
  guests?: number;
  draft?: boolean;
  width?: number;
  /** Größere Tischnummer mit Gästezahl. Ohne Angabe entscheidet die Fensterbreite. */
  wide?: boolean;
  /** Maße der eingestellten Größe. Ohne Angabe gilt der Standard. */
  size?: TableSize;
  /** Vierte Zeile: zuständige Person oder nächster Schritt. */
  note?: { icon: IconName; text: string; strong?: boolean };
}

/** Inhalt einer Tischkachel in drei kurzen Zeilen: Tisch, Status, Zeit oder Betrag. */
export function TableFace({ name, status, tone, tint, amount, minutes, stations = [], detail, guests, draft, note, width = 390,
  wide = width >= tabletWidth, size = tableSize(wide ? tabletWidth : 0) }: TableFaceProps) {
  const solid = tint === 'solid';
  const quiet = solid ? color.onAccent : color.inkSecondary;
  const strong = solid ? color.onAccent : color.ink;
  const [, word, number] = /^(\D*)(\d.*)$/.exec(name) ?? [];
  const late = minutes !== undefined && minutes >= 10;
  const micro = [styles.micro, size.detail];
  // Große Ziffern stehen enger, wie in den Schriftstilen des Baukastens.
  const digits = [size.number, { letterSpacing: size.number.fontSize > 20 ? -size.number.fontSize / 50 : -0.2 }];
  const icon = (glyph: IconName, ink: string = quiet) => <Icon name={glyph} size={size.icon} color={ink} strokeWidth={2.25} />;
  return (
    <View style={styles.face}>
      <View style={styles.top}>
        <Txt variant="caption" weight="semibold" color={strong} tabular style={[styles.name, size.name]}>
          {number ? <Txt variant="caption" color={quiet} style={[styles.word, size.word]}>{word}</Txt> : null}
          {number ? <Txt variant="caption" weight="bold" color={strong} tabular style={digits}>{number}</Txt> : name}
        </Txt>
        {wide && guests ? (
          <View style={styles.meta}>
            {icon('users')}
            <Txt variant="caption" color={quiet} tabular style={micro}>{guests}</Txt>
          </View>
        ) : null}
      </View>
      <Txt variant="caption" weight="semibold" color={solid ? color.onAccent : tones[tone].text} style={[styles.status, size.status]}>{status}</Txt>
      <View style={styles.meta}>
        {amount ? <Txt variant="caption" weight="semibold" color={strong} tabular style={micro}>{amount}</Txt> : null}
        {stations.map(station => <React.Fragment key={station}>{icon(stationIcon[station])}</React.Fragment>)}
        {minutes !== undefined ? (
          <Txt variant="caption" weight={late ? 'bold' : 'regular'} color={late ? strong : quiet} tabular style={micro}>{waitText(minutes)}</Txt>
        ) : null}
        {draft ? icon('pencil', strong) : null}
        {draft && minutes === undefined && !amount ? (
          <Txt variant="caption" weight="semibold" color={strong} style={micro}>Entwurf</Txt>
        ) : detail && !amount && minutes === undefined ? (
          <Txt variant="caption" color={quiet} tabular style={micro}>{detail}</Txt>
        ) : null}
      </View>
      {note ? (
        <View style={styles.note}>
          {icon(note.icon, note.strong ? strong : quiet)}
          <Txt variant="caption" weight={note.strong ? 'semibold' : 'regular'} color={note.strong ? strong : quiet}
            style={[micro, styles.noteText]}>{note.text}</Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { flexGrow: 1, gap: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: space.xxs },
  name: { flexShrink: 1 },
  word: { letterSpacing: 0 },
  status: { letterSpacing: -0.1 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 3 },
  note: { flexDirection: 'row', alignItems: 'center', columnGap: 3 },
  noteText: { flexShrink: 1, minWidth: 0 },
  micro: { letterSpacing: 0 },
});
