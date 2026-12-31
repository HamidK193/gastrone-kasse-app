export type Voucher = { id: string; code: string; balanceCents: number; version: number; source: 'syntheticOpeningBalance' };
export type VoucherUse = { id: string; cents: number; expectedVersion: number };
export type PaymentPart = { method: 'cash' | 'card' | 'voucher'; amountCents: number; billAppliedCents: number; tipAppliedCents: number; voucherId?: string };
export const demoVouchers = (): Voucher[] => [
  { id: 'voucher-25', code: 'DEMO-GUT-25', balanceCents: 2500, version: 1, source: 'syntheticOpeningBalance' },
  { id: 'voucher-10', code: 'DEMO-GUT-10', balanceCents: 1000, version: 1, source: 'syntheticOpeningBalance' },
];
export function percentageTip(billed: number, percent: 0 | 10 | 15) {
  if (!Number.isSafeInteger(billed) || billed < 0 || ![0, 10, 15].includes(percent) || !Number.isSafeInteger(billed * percent + 50)) throw new Error('Ungültige Trinkgeldbasis.');
  return Math.floor((billed * percent + 50) / 100);
}
export function paymentPlan(billed: number, tip: number, method: 'cash' | 'card', received: number, vouchers: Voucher[], use?: VoucherUse) {
  const check = (ok: unknown, text: string) => { if (!ok) throw new Error(text); };
  check(Number.isSafeInteger(billed) && billed > 0 && Number.isSafeInteger(tip) && tip >= 0 && tip <= billed && Number.isSafeInteger(billed + tip), 'Ungültiger Rechnungs- oder Trinkgeldbetrag.');
  check(method === 'cash' || method === 'card', 'Ungültige Zahlart.');
  check(Number.isSafeInteger(received) && received >= 0, 'Ungültiger erhaltener Betrag.');
  const voucher = use && vouchers.find(v => v.id === use.id);
  if (use) {
    check(voucher, 'Demo-Gutschein nicht verfügbar.');
    check(voucher?.version === use.expectedVersion && Number.isSafeInteger(use.expectedVersion), 'Gutscheinguthaben inzwischen geändert. Bitte Vorschau erneuern.');
    check(Number.isSafeInteger(use.cents) && use.cents > 0 && use.cents <= billed && use.cents <= (voucher?.balanceCents ?? 0), 'Ungültiger Gutscheinanteil oder unzureichendes Guthaben.');
  }
  const voucherCents = use?.cents ?? 0, remainder = billed - voucherCents, external = remainder + tip;
  check(method !== 'cash' || received >= external, 'Der erhaltene Betrag reicht noch nicht aus.');
  const parts: PaymentPart[] = [];
  if (voucherCents) parts.push({ method: 'voucher', voucherId: use!.id, amountCents: voucherCents, billAppliedCents: voucherCents, tipAppliedCents: 0 });
  if (external) parts.push({ method, amountCents: external, billAppliedCents: remainder, tipAppliedCents: tip });
  return { parts, voucherCents, remainder, external, received: method === 'cash' ? received : external, change: method === 'cash' ? received - external : 0 };
}
