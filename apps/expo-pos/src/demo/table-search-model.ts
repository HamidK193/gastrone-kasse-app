import type { Table } from './model';

export const compactAreaLabels: Readonly<Record<string, string>> = { Restaurant: 'Saal', Wintergarten: 'Garten' };

function normalise(text: string) {
  return text.toLocaleLowerCase('de-DE').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').trim();
}

function searchTerms(query: string) {
  return normalise(query).split(/\s+/).filter(Boolean).filter(term => term !== 'tisch');
}

function normaliseNumber(term: string) {
  return term.replace(/^0+(?=\d)/, '');
}

function exactTable(table: Table, terms: string[]) {
  const number = terms.find(term => /^\d+$/.test(term));
  if (number && table.id === Number(number)) return true;
  return !!table.label && searchTerms(table.label).join(' ') === terms.join(' ');
}

export function searchTables(tables: readonly Table[], query: string): Table[] {
  const terms = searchTerms(query);

  return tables.filter(table => {
    if (table.counter) return false;
    const words = normalise([table.label, table.area, compactAreaLabels[table.area], table.responsible?.name].filter(Boolean).join(' '));
    return terms.every(term => /^\d+$/.test(term)
      ? String(table.id).startsWith(normaliseNumber(term)) ||
        !!table.label && searchTerms(table.label).some(word => word.startsWith(normaliseNumber(term)))
      : words.includes(term));
  }).sort((a, b) => Number(exactTable(b, terms)) - Number(exactTable(a, terms))
    || Number(a.status === 'free') - Number(b.status === 'free') || a.id - b.id);
}

export function hasPendingHandover(table: Table, receptionOnly: boolean) {
  return receptionOnly && table.status === 'free' && !table.receptionPrimary;
}

export function submittedTable(matches: readonly Table[], query: string, receptionOnly: boolean): Table | undefined {
  const terms = searchTerms(query);
  if (!terms.length) return undefined;
  const target = matches.find(table => exactTable(table, terms));
  const table = target ?? (matches.length === 1 ? matches[0] : undefined);
  return table && !hasPendingHandover(table, receptionOnly) ? table : undefined;
}
