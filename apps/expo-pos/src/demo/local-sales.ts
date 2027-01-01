// Direktverkauf der Demo ohne Anmeldung. Belegbuch, Steuersätze und Antworten liegen nur im Arbeitsspeicher und folgen den Regeln
// des Kassendienstes: gleicher Schlüssel, gleiche Antwort, und ein Storno ist ein eigener Gegenbeleg.
import type { CardPayment, OrderOption, Product, ReversalCommand, SaleCommand, SaleResult } from '../../../../packages/shift/live';
import { optionQuote } from '../../../../packages/shift/order-options';
import { groupTax, ratesOn } from '../../../../packages/shift/tax';
import { maxSaleQuantity, receiptNumber, SaleClient, validReason, type Receipt } from './cafe-sale';
import { markOf, suggestedMarks } from './cafe-tax';
import { localCard } from './local-card';
import type { localRegister } from './local-register';

/** Milchgetränke der Beispielkarte. Mit Hafermilch gilt wie am Standort der Satz für Getränke. */
const milkDrinks = ['latte-macchiato'];
function taxKind({ id, station, modifierGroups = [] }: Product, options: OrderOption[] = []) {
  const without = suggestedMarks({ modifierGroups });
  return milkDrinks.includes(id) && !options.some(({ groupId, optionId }) => without.includes(markOf({ id: groupId }, { id: optionId })))
    ? 'milchgetraenk' : groupTax({ station: station === 'bar' ? 'Bar' : 'Küche' });
}

export function localSales(register: ReturnType<typeof localRegister>) {
  const { transport, now } = register;
  /** Neueste zuerst. */
  let receipts: Receipt[] = [];
  const answers = new Map<string, SaleResult>();

  function write(entry: Pick<Receipt, 'kind' | 'totalCents' | 'tipCents' | 'reversesReceiptId' | 'lines' | 'payments' | 'reversalReason'>) {
    const { businessDate } = register.board();
    const number = receipts.length + 1;
    const receipt: Receipt = {
      ...entry, id: 'demo-beleg-' + number, venueId: 'demo', origin: 'kasse', test: true, series: 'T', number, businessDate, closedAt: now(),
      tableLabel: null, guests: null, staffName: 'Demo', reversedByReceiptId: null, externalRef: null, fiscalState: 'nicht-eingerichtet',
    };
    receipts = [receipt, ...receipts.map(other => other.id === entry.reversesReceiptId ? { ...other, reversedByReceiptId: receipt.id } : other)];
    register.board({ businessTotals: {
      date: businessDate, orderCount: 0, orderCents: 0, receiptCount: receipts.filter(({ kind }) => kind === 'beleg').length,
      testRevenueCents: receipts.reduce((sum, { totalCents }) => sum + totalCents, 0),
    } });
    return receipt;
  }
  /** Positionen eines Verkaufs oder der Grund, warum er nicht geht. Vor dem Kartengerät gilt dieselbe Prüfung wie vor dem Beleg. */
  function positionsOf({ lines, serviceMode, tipCents, totalCents, catalogRevision }: SaleCommand): Receipt['lines'] | string {
    const { control, products, catalogGroups = [], catalogRevision: revision, businessDate } = register.board();
    if (!control?.open) return 'Schicht geschlossen.';
    if (catalogRevision !== revision) return 'Das Sortiment wurde geändert. Bitte Artikel und Preise erneut prüfen.';
    const positions: Receipt['lines'] = [];
    for (const [index, { productId, quantity, options, note }] of lines.entries()) {
      const product = products.find(({ id }) => id === productId);
      const quote = product && optionQuote(product, options);
      if (!product || !quote || !Number.isInteger(quantity) || quantity < 1 || quantity > maxSaleQuantity) return 'Bitte die Auswahl prüfen.';
      const rates = ratesOn(taxKind(product, options), businessDate);
      if (!rates) return 'Für diesen Tag ist kein Steuersatz hinterlegt.';
      positions.push({
        position: index + 1, articleRef: productId, name: product.name, superGroup: null,
        groupName: catalogGroups.find(({ id }) => id === product.groupId)?.name ?? 'Weitere', revenueGroup: product.station === 'bar' ? 'getraenke' : 'essen',
        labels: note ? [...quote.labels, note] : quote.labels, quantity, unitCents: quote.cents, discountCents: 0,
        grossCents: quantity * quote.cents, taxRateBp: rates[serviceMode], serviceMode,
      });
    }
    const total = positions.reduce((sum, { grossCents }) => sum + grossCents, 0);
    if (total < 1 || total !== totalCents || !Number.isSafeInteger(tipCents) || tipCents < 0) return 'Der Betrag weicht ab. Bitte erneut prüfen.';
    return positions;
  }
  function sale(command: SaleCommand): Receipt | string {
    const { method, tipCents, totalCents } = command;
    const positions = positionsOf(command);
    return typeof positions === 'string' ? positions : write({
      kind: 'beleg', totalCents, tipCents, reversesReceiptId: null, lines: positions,
      payments: [{ methodKind: method, methodName: method === 'bar' ? 'Bar' : 'Karte', amountCents: totalCents, tipCents, tipRecipient: tipCents ? 'personal' : null }],
    });
  }
  function reversal({ receiptId, reason }: ReversalCommand): Receipt | string {
    const original = receipts.find(({ id }) => id === receiptId);
    if (!register.board().control?.open) return 'Schicht geschlossen.';
    if (original?.kind !== 'beleg' || !validReason(reason)) return 'Bitte Beleg und Grund prüfen.';
    if (original.reversedByReceiptId) return `Beleg ${receiptNumber(original)} ist bereits storniert.`;
    return write({
      kind: 'storno', totalCents: 0 - original.totalCents, tipCents: 0 - original.tipCents, reversesReceiptId: original.id, reversalReason: reason,
      lines: original.lines.map(line => ({ ...line, quantity: 0 - line.quantity, discountCents: 0 - line.discountCents, grossCents: 0 - line.grossCents })),
      payments: original.payments.map(payment => ({ ...payment, amountCents: 0 - payment.amountCents, tipCents: 0 - payment.tipCents })),
    });
  }
  async function once(key: string, work: () => Receipt | string) {
    const known = answers.get(key);
    if (known) return known;
    const result = work();
    const answer: SaleResult = typeof result === 'string' ? { key, ok: false, message: result } : { key, ok: true, receipt: result };
    answers.set(key, answer);
    return answer;
  }
  const sell = (command: SaleCommand) => once(command.key, () => sale(command));
  let stored: string | null = null;
  return new SaleClient({
    card: localCard<SaleCommand, CardPayment>({
      check: command => {
        const positions = positionsOf(command);
        return typeof positions === 'string' ? positions : command.totalCents + command.tipCents;
      },
      book: sell,
    }),
    store: { read: () => stored, write: value => { stored = value; }, flush: async () => {} }, id: transport.id,
    sell, reverse: command => once(command.key, () => reversal(command)),
    receipts: async () => ({ businessDate: register.board().businessDate, receipts }),
  });
}
