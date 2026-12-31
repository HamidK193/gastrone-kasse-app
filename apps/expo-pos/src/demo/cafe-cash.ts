// Beträge an der Theke, nur ganze Cent. Ohne React, damit die Tests nachrechnen können.
import { priceCents } from './cafe-menu';
import type { Completed, Method, Receipt } from './cafe-sale';

/** Beträge, mit denen jemand üblicherweise bezahlt: voller Euro, runde Summen und Scheine über dem fälligen Betrag, höchstens fünf. */
export function cashOptions(due: number) {
  const above = (step: number) => due - due % step + step;
  const amounts = [...due % 100 ? [above(100)] : [], ...[500, 1000, 2000, 5000].map(above), ...[1000, 2000, 5000, 10000, 20000].filter(note => note > due)];
  return [...new Set(amounts)].sort((a, b) => a - b).slice(0, 5);
}

/** Steuer im Bruttobetrag, kaufmännisch gerundet. Ein Storno rechnet mit umgekehrtem Vorzeichen auf denselben Cent. */
export function includedTax(grossCents: number, rateBp: number) {
  const divisor = 2 * (10000 + rateBp);
  const doubled = 2 * Math.abs(grossCents) * rateBp + 10000 + rateBp;
  const tax = (doubled - doubled % divisor) / divisor;
  return tax && grossCents < 0 ? -tax : tax;
}

/** Je Steuersatz Brutto und enthaltene Steuer, der höchste Satz zuerst. */
export function taxesOf(lines: Receipt['lines']) {
  const gross = new Map<number, number>();
  for (const line of lines) gross.set(line.taxRateBp, (gross.get(line.taxRateBp) ?? 0) + line.grossCents);
  return [...gross].sort(([a], [b]) => b - a).map(([rateBp, grossCents]) => ({ rateBp, grossCents, taxCents: includedTax(grossCents, rateBp) }));
}
/** „19 %“ oder „10,7 %“. */
export function rateName(rateBp: number) {
  const rest = String(rateBp % 100).padStart(2, '0').replace(/0+$/, '');
  return `${(rateBp - rateBp % 100) / 100}${rest ? ',' + rest : ''} %`;
}

/** Trinkgeld in Prozent zum Antippen, 0 heißt „Ohne“. */
export const tipSteps = [0, 5, 10, 15] as const;
/** Gewählte Stufe oder ein eingetippter Betrag wie „1,50“. Die Stufe rechnet bei jedem Betrag neu, der Text bleibt stehen. */
export type Tip = typeof tipSteps[number] | string;
/** Mehr nimmt der Kassendienst nicht an. */
const maxTip = 999999;
/** Trinkgeld in ganzen Cent, Prozente kaufmännisch gerundet. `undefined` bei einer Eingabe, die kein Betrag ist, oder einem zu hohen Betrag. */
export function tipOf(total: number, tip: Tip) {
  if (typeof tip === 'string') return priceCents(tip);
  const scaled = total * tip + 50;
  const cents = (scaled - scaled % 100) / 100;
  return cents <= maxTip ? cents : undefined;
}

/** Eingaben im Zahlungsblatt. Ohne Betrag gilt „passend“, ein eigener Betrag geht vor. `manual`: Karte von Hand statt über das angebundene Gerät. */
export type Payment = { method: Method; given: number | null; custom: string; tip: Tip; manual?: boolean };
export const startPayment: Payment = { method: 'bar', given: null, custom: '', tip: 0 };

/** Was zu zahlen ist, was gegeben wurde und was zurückgeht. `undefined` steht für eine Eingabe, die kein Betrag ist. */
export function tender(total: number, { method, given, custom, tip }: Payment) {
  const tipCents = tipOf(total, tip);
  const due = total + (tipCents ?? 0);
  const paid = method === 'karte' ? due : custom.trim() ? priceCents(custom) : given ?? due;
  const change = paid === undefined ? undefined : paid - due;
  return { tipCents, due, paid, change, ready: tipCents !== undefined && change !== undefined && change >= 0 };
}
/** Rückgeld zu einem bestätigten Barverkauf, bei Karte ohne Wert. */
export const changeOf = ({ receipt, givenCents }: Completed) => givenCents === null ? undefined : givenCents - receipt.totalCents - receipt.tipCents;
