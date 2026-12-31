import type { Line, OrderOption, Product, TicketLine } from './types';
import type { PilotProfile } from './pilot';

export type OrderItem = { id: string; name: string; products: Product[] };

const volumePairs = [
  ['mc-sprudel25', 'mc-sprudel5'],
  ['mc-still25', 'mc-still5'],
  ['mc-fresh25', 'mc-fresh5'],
] as const;

const sizeEnding = / (klein|groß|0,25 l|0,5 l)$/i;

export function orderCatalog(products: Product[], profile?: PilotProfile): OrderItem[] {
  const available = new Map(products.map(product => [product.id, product]));
  const groups = new Map(profile?.items.map(item => [item.id, item.groupId]));
  const groupOf = (product: Product) => product.groupId ?? groups.get(product.id);
  const family = new Map<string, { name: string; products: Product[] }>();
  if (profile || products.some(product => product.groupId)) {
    const pairs = [
      ...products.filter(product => product.id.endsWith('-klein'))
        .map(product => [product.id, product.id.slice(0, -6) + '-gross'] as const),
      ...volumePairs,
    ];
    for (const [smallId, largeId] of pairs) {
      const small = available.get(smallId);
      const large = available.get(largeId);
      if (!small || !large) continue;
      const group = groupOf(small);
      if (!group || groupOf(large) !== group || small.station !== large.station) continue;
      const name = small.name.replace(sizeEnding, '');
      if (name === small.name || name === large.name || large.name.replace(sizeEnding, '') !== name) continue;
      const entry = { name, products: [small, large] };
      family.set(smallId, entry);
      family.set(largeId, entry);
    }
  }
  const shown = new Set<Product>();
  const entries: OrderItem[] = [];
  for (const product of products) {
    if (shown.has(product)) continue;
    const entry = family.get(product.id) ?? { name: product.name, products: [product] };
    entries.push({ id: product.id, ...entry });
    for (const variant of entry.products) shown.add(variant);
  }
  return entries;
}

export function variantLabel(item: OrderItem, product: Product) {
  const label = product.name.slice(item.name.length).trim();
  return label ? label[0].toLocaleUpperCase('de-DE') + label.slice(1) : product.name;
}

export function lineKey(line: Pick<Line, 'productId' | 'options' | 'note'>) {
  return JSON.stringify([line.productId, (line.options ?? []).map(({ groupId, optionId }) =>
    JSON.stringify([groupId, optionId])).sort(), line.note ?? '']);
}

/** Vorgewählte Optionen eines neuen Artikels. Eine Vorauswahl, die es nicht mehr gibt, zählt nicht. */
export function defaultOptions(product: Product): OrderOption[] {
  return (product.modifierGroups ?? []).flatMap(({ id, options, defaultOptionId }) =>
    options.some(option => option.id === defaultOptionId) ? [{ groupId: id, optionId: defaultOptionId! }] : []);
}

/** Price per piece in cents. Empty or invalid required groups have no quote. */
export function optionQuote(product: Product, options: OrderOption[] = []) {
  let cents = product.cents;
  let found = 0;
  const labels: string[] = [];
  for (const group of product.modifierGroups ?? []) {
    const selected = options.filter(option => option.groupId === group.id);
    if (selected.length < Math.max(group.min, Number(group.required)) || selected.length > group.max) return null;
    const ids = new Set(selected.map(option => option.optionId));
    if (ids.size !== selected.length) return null;
    for (const option of group.options) {
      if (!ids.has(option.id)) continue;
      labels.push(option.name);
      cents += option.priceCents;
      found++;
    }
  }
  return found === options.length && Number.isSafeInteger(cents) && cents >= 0 ? { cents, labels } : null;
}

export function linePrice(line: TicketLine, products: Product[]) {
  if (line.snapshot) return line.snapshot.cents;
  const product = products.find(item => item.id === line.productId);
  if (!product) return null;
  return line.options?.length ? optionQuote(product, line.options)?.cents ?? null : product.cents;
}

export function lineName(line: TicketLine, products: Product[]) {
  return line.snapshot?.name ?? products.find(item => item.id === line.productId)?.name ?? line.productId;
}

export function lineOptions(line: TicketLine, products: Product[]) {
  if (line.snapshot) return line.snapshot.labels;
  const product = products.find(item => item.id === line.productId);
  const labels = product ? optionQuote(product, line.options)?.labels ?? [] : [];
  return line.note ? [...labels, line.note] : labels;
}
