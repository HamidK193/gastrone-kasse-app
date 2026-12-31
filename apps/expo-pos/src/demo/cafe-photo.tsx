// Fotos in der Bestellung (AUSBAU-22-12, Abschnitte 16 und 18): Artikelfeld, Ordner, Auswahlblatt und Entwurf, klein auch in „Getrennt
// zahlen“ und „Bestellte Artikel“. Nicht auf Belegen und nicht in Küche und Bar, dort zählen Text und Menge.
import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { OrderItem } from '../../../../packages/shift/order-options';
import { linePhoto, photoLine, photoZoom, reviewRow, type PhotoSize } from './cafe-density';
import { photoUrl } from './cafe-transport';
import { look } from './cafe-layout';
import { Icon, color, innerRadius, radius } from './design/index';

/** Bei zwei Größen das erste Foto, das es gibt. */
export const photoOf = ({ products }: Pick<OrderItem, 'products'>) => products.find(product => product.photo)?.photo;

type FrameProps = { photo: string; side: number; testID: string; failed: () => void;
  /** Radius des Rahmens. */
  corner?: number };
/** Der Platz steht sofort fest, das Bild kommt nach. Der Name daneben sagt schon alles, deshalb wird es nicht vorgelesen. */
function Frame({ photo, side, testID, failed, corner = reviewRow.radius }: FrameProps) {
  const full = Math.round(side * photoZoom);
  const edge = (side - full) / 2;
  return (
    <View testID={testID} aria-hidden style={[styles.frame, { width: side, height: side, borderRadius: corner }]}>
      <Image source={{ uri: photoUrl(photo), cache: 'force-cache' }} accessible={false} resizeMode="cover" resizeMethod="resize" fadeDuration={0}
        onError={failed} style={{ width: full, height: full, marginLeft: edge, marginTop: edge }} />
      <View style={[styles.line, { borderRadius: corner }]} />
    </View>
  );
}

/** Ein einzelnes Foto. Lädt es nicht, bleibt nichts zurück. */
export function Photo({ photo, ...frame }: Omit<FrameProps, 'failed'>) {
  const [failed, fail] = useState<string>();
  return failed === photo ? null : <Frame {...frame} photo={photo} failed={() => fail(photo)} />;
}

/** Foto einer Zeile, im Entwurf am größten. Fehlt es oder lädt es nicht, hält ein ruhiges Feld gleicher Größe die Namen in einer Flucht. */
export function DraftPhoto({ photo, station, place = 'draft' }: { photo?: string; station?: 'bar' | 'kueche'; place?: keyof typeof linePhoto }) {
  const [failed, fail] = useState<string>();
  const { side, radius: corner, icon } = linePhoto[place];
  return photo && photo !== failed ? <Frame photo={photo} side={side} corner={corner} testID="draft-photo" failed={() => fail(photo)} /> : (
    <View testID="draft-photo-empty" aria-hidden style={[styles.frame, styles.empty, { width: side, height: side, borderRadius: corner }]}>
      <Icon name={station === 'kueche' ? 'utensils' : 'coffee'} size={icon} color={color.inkTertiary} />
    </View>
  );
}

/** Inhalt eines Felds: Foto links, der Text daneben. Ohne Foto oder wenn es nicht lädt, steht der Text allein im gleich hohen Feld. */
export function PhotoField({ photo, size: { side, edge, gap }, inset, testID, children }: {
  photo?: string; size: PhotoSize; testID: string; children: React.ReactNode;
  /** Rand links vom Text, wenn kein Foto da ist. */
  inset: number;
}) {
  const [failed, fail] = useState<string>();
  const shown = photo && photo !== failed ? photo : undefined;
  return (
    <View style={[styles.field, { paddingLeft: shown ? edge : inset, paddingRight: gap, gap }]}>
      {shown ? <Frame photo={shown} side={side} corner={innerRadius(radius.md, edge)} testID={testID} failed={() => fail(shown)} /> : null}
      <View style={[look.flex, styles.text]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderCurve: 'continuous', pointerEvents: 'none' },
  line: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1, borderColor: photoLine, borderCurve: 'continuous' },
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.neutralSoft },
  field: { flexGrow: 1, flexDirection: 'row', alignItems: 'center' },
  text: { justifyContent: 'center', gap: 2 },
});
