// Holt eine Zeile in ihrem Rollbereich ins Bild, gleich auf Gerät und im Browser.
import type { ScrollView, View } from 'react-native';

export type Scroller = React.ComponentRef<typeof ScrollView>;
export type RowView = React.ComponentRef<typeof View>;

const measure = (view: Pick<RowView, 'measure'>) => new Promise<{ y: number; height: number }>(done => {
  view.measure((_x, _y, _width, height, _pageX, y) => done({ y, height }));
});

/** Neuer Stand des Rollbereichs: unverändert, wenn die Zeile ganz zu sehen ist, sonst steht sie in der Mitte. */
export function revealOffset(row: { y: number; height: number }, view: { offset: number; height: number }) {
  if (row.y >= view.offset && row.y + row.height <= view.offset + view.height) return view.offset;
  return Math.max(0, Math.round(row.y - (view.height - row.height) / 2));
}

/** Wie `revealOffset`, aber nur so weit, bis die Zeile gerade ganz zu sehen ist. Bruchteile eines Punkts zählen nicht als abgeschnitten. */
export function nearestOffset(row: { y: number; height: number }, view: { offset: number; height: number }) {
  const below = row.y + row.height - view.offset - view.height;
  if (row.y >= view.offset - 1 && below <= 1) return view.offset;
  return Math.max(0, row.y < view.offset || row.height > view.height ? Math.floor(row.y) : Math.ceil(view.offset + below));
}

/** Wie `nearestOffset`, aber nur, wenn die Zeile unten abgeschnitten ist. */
export function unfoldedOffset(row: { y: number; height: number }, view: { offset: number; height: number }) {
  return row.y + row.height > view.offset + view.height + 1 ? Math.max(view.offset, nearestOffset(row, view)) : view.offset;
}

export async function reveal(row: RowView | null, scroller: Scroller | null | undefined, animated: boolean, target = revealOffset) {
  const frame = scroller?.getNativeScrollRef(), content = scroller?.getInnerViewRef();
  if (!row || !frame || !content) return;
  const [line, view, body] = await Promise.all([row, frame, content].map(measure));
  if (!view.height || !line.height) return;
  const offset = view.y - body.y;
  const next = target({ y: line.y - body.y, height: line.height }, { offset, height: view.height });
  if (next !== offset) scroller?.scrollTo({ y: next, animated });
}
