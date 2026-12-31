// Direktverkauf der Demo ohne Anmeldung. Belegbuch, Steuersätze und Antworten liegen nur im Arbeitsspeicher und folgen den Regeln
// des Kassendienstes: gleicher Schlüssel, gleiche Antwort, und ein Storno ist ein eigener Gegenbeleg.
import type { ReversalCommand, SaleCommand, SaleResult } from '../../../../packages/shift/live';
import { optionQuote } from '../../../../packages/shift/order-options';
import { maxSaleQuantity, receiptNumber, SaleClient, validReason, type Receipt } from './cafe-sale';
import type { localRegister } from './local-register';

/** Beispielsätze wie am Teststandort: Speisen 7 %, Getränke 19 %, hier und zum Mitnehmen. */
const rates = { kueche: 700, bar: 1900 } as const;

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
  function sale({ lines, serviceMode, method, tipCents, totalCents, catalogRevision }: SaleCommand): Receipt | string {
    const { control, products, catalogGroups = [], catalogRevision: revision } = register.board();
    if (!control?.open) return 'Schicht geschlossen.';
    if (catalogRevision !== revision) return 'Das Sortiment wurde geändert. Bitte Artikel und Preise erneut prüfen.';
    const positions: Receipt['lines'] = [];
    for (const [index, { productId, quantity, options, note }] of lines.entries()) {
      const product = products.find(({ id }) => id === productId);
      const quote = product && optionQuote(product, options);
      if (!product || !quote || !Number.isInteger(quantity) || quantity < 1 || quantity > maxSaleQuantity) return 'Bitte die Auswahl prüfen.';
      positions.push({
        position: index + 1, articleRef: productId, name: product.name, superGroup: null,
        groupName: catalogGroups.find(({ id }) => id === product.groupId)?.name ?? 'Weitere', revenueGroup: product.station === 'bar' ? 'getraenke' : 'essen',
        labels: note ? [...quote.labels, note] : quote.labels, quantity, unitCents: quote.cents, discountCents: 0,
        grossCents: quantity * quote.cents, taxRateBp: rates[product.station], serviceMode,
      });
    }
    const total = positions.reduce((sum, { grossCents }) => sum + grossCents, 0);
    if (total < 1 || total !== totalCents || !Number.isSafeInteger(tipCents) || tipCents < 0) return 'Der Betrag weicht ab. Bitte erneut prüfen.';
    return write({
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
  let stored: string | null = null;
  return new SaleClient({
    store: { read: () => stored, write: value => { stored = value; }, flush: async () => {} }, id: transport.id,
    sell: command => once(command.key, () => sale(command)), reverse: command => once(command.key, () => reversal(command)),
    receipts: async () => ({ businessDate: register.board().businessDate, receipts }),
  });
}
