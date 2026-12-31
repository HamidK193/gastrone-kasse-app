// Antworten des Kassendienstes zu Kassenabschluss und Kassenbuch. Was nicht passt oder nicht aufgeht, wird nie angezeigt.
import type { ClosingState } from '../../../../packages/shift/types';
import { cashNames, payNames, type CashEntry, type Closing, type ClosingFigures } from './cafe-closing';

type Row = Record<string, unknown>;
const record = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const money = (value: unknown): value is number => Number.isSafeInteger(value);
const count = (value: unknown): value is number => money(value) && value >= 0;
const text = (value: unknown): value is string => typeof value === 'string' && value !== '';
const day = (value: unknown) => text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const moment = (value: unknown) => text(value) && Number.isFinite(Date.parse(value));
const maybe = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value);
const each = (value: unknown, check: (row: Row) => boolean): value is Row[] => Array.isArray(value) && value.every(row => record(row) && check(row));
const amounts = ['grossCents', 'otherTipCents', 'openingCents', 'cashCents', 'cashTipCents', 'depositCents', 'withdrawalCents', 'expectedCents'];

export function completeFigures(value: unknown): value is ClosingFigures {
  if (!record(value) || !count(value.receipts) || !count(value.stornos) || !amounts.every(field => money(value[field]))
    || ![value.firstReceipt, value.lastReceipt].every(number => number === null || text(number))
    || ![value.countedCents, value.differenceCents].every(amount => amount === null || money(amount))
    || !maybe(value.coins, coins => each(coins, row => count(row.valueCents) && count(row.count)))
    || !each(value.taxes, row => count(row.taxRateBp) && money(row.grossCents) && money(row.netCents) && money(row.taxCents))
    || !each(value.payments, row => typeof row.methodKind === 'string' && Object.hasOwn(payNames, row.methodKind) && money(row.amountCents) && money(row.tipCents))) return false;
  const { openingCents, cashCents, cashTipCents, depositCents, withdrawalCents, expectedCents, countedCents, differenceCents } = value as ClosingFigures;
  return openingCents + cashCents + cashTipCents + depositCents - withdrawalCents === expectedCents
    && differenceCents === (countedCents === null ? null : countedCents - expectedCents);
}
const completeHead = (row: Row) => text(row.id) && count(row.number) && row.test === true && day(row.businessDate) && moment(row.closedAt)
  && typeof row.staffName === 'string' && typeof row.counted === 'boolean';
export const completeClosing = (value: unknown): value is Closing => record(value) && completeHead(value) && completeFigures(value.figures)
  && count(value.remainingCents) && (value.withdrawnCents === null || money(value.withdrawnCents)) && maybe(value.reason, text);
export const completeEntry = (value: unknown): value is CashEntry => record(value) && text(value.id) && count(value.number) && day(value.businessDate) && moment(value.bookedAt)
  && typeof value.staffName === 'string' && typeof value.kind === 'string' && Object.hasOwn(cashNames, value.kind) && money(value.amountCents) && typeof value.text === 'string'
  && maybe(value.reversesId, text) && maybe(value.reversedById, text) && maybe(value.closing, count);

const completeLists = (value: Row) => each(value.closings, row => 'figures' in row ? completeClosing(row) : completeHead(row)) && each(value.entries, completeEntry);
const statuses = ['free', 'seated', 'open', 'cleaning'];
/** `month`: Der Monat wurde angefragt und muss in der Antwort stehen. */
export function completeState(value: unknown, month?: string): value is ClosingState {
  if (!record(value) || !day(value.businessDate) || !each(value.days, row => !!day(row.businessDate) && count(row.receipts) && count(row.entries))
    || (value.earlier !== null && !(record(value.earlier) && count(value.earlier.days) && day(value.earlier.from) && day(value.earlier.to)))
    || !each(value.openTables, row => count(row.id) && typeof row.name === 'string' && statuses.includes(row.status as string))
    || typeof value.openCard !== 'boolean' || !completeLists(value)) return false;
  if (!month) return true;
  const { month: asked } = value;
  return record(asked) && completeLists(asked) && [...asked.closings as Row[], ...asked.entries as Row[]].every(row => String(row.businessDate).startsWith(month + '-'));
}
