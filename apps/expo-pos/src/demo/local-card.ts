// Simuliertes Kartengerät der Demo ohne Anmeldung. Es folgt den Regeln des Kassendienstes (AUSBAU-22-12, Abschnitt 14): prüfen, bevor
// das Gerät etwas annimmt, ein Schlüssel ergibt höchstens einen Beleg, und unklar bleibt es, bis das Gerät antwortet.
import type { Board, CardPayment, CardState } from '../../../../packages/shift/live';
import type { AnyPayment, CardLink } from './cafe-card';

export const demoCard: NonNullable<Board['card']> = { name: 'Testgerät', simulated: true, unresolved: [] };

type Attempt<Command, Result> = { command: Command; state: CardState; amountCents: number; reason?: CardPayment['reason']; result: Result | null };
export function localCard<Command extends { key: string }, Payment extends AnyPayment>({ check, book, changed = () => {} }: {
  /** Betrag samt Trinkgeld oder der Grund, warum nichts an das Gerät geht. */
  check(command: Command): number | string;
  book(command: Command): Promise<NonNullable<Payment['result']>>;
  /** Neuer Stand eines Versuchs. */
  changed?(command: Command, attempt: { state: CardState; amountCents: number }): void;
}): CardLink<Command, Payment> {
  const attempts = new Map<string, Attempt<Command, NonNullable<Payment['result']>>>();
  const answer = (key: string) => {
    const attempt = attempts.get(key);
    if (!attempt) return null;
    const { state, amountCents, reason, result } = attempt;
    return { key, state, amountCents, ...(reason ? { reason } : {}), result } as unknown as Payment;
  };
  function move(key: string, change: Partial<Attempt<Command, NonNullable<Payment['result']>>>) {
    const attempt = attempts.get(key)!;
    Object.assign(attempt, change);
    changed(attempt.command, attempt);
  }
  return {
    async start(command) {
      const { key } = command;
      if (!attempts.has(key)) {
        const amount = check(command);
        const refused = typeof amount === 'string';
        attempts.set(key, { command, amountCents: refused ? 0 : amount, state: refused ? 'abgelehnt' : 'am-geraet', ...(refused ? { reason: 'verkauf' as const } : {}),
          result: (refused ? { key, ok: false, message: amount } : null) as NonNullable<Payment['result']> | null });
        if (!refused) move(key, {});
      }
      return answer(key)!;
    },
    state: async key => answer(key),
    async cancel(key) {
      if (attempts.get(key)?.state === 'am-geraet') move(key, { state: 'abgelehnt', reason: 'abbruch' });
      return answer(key);
    },
    async simulate(key, outcome) {
      const state = attempts.get(key)?.state;
      if (state === 'am-geraet' || state === 'unklar') {
        if (outcome === 'schweigen') move(key, { state: 'unklar' });
        else if (outcome === 'ablehnen') move(key, { state: 'abgelehnt', reason: 'karte' });
        else {
          // Erst genehmigt, dann gebucht: Der Tisch ist für die Buchung wieder frei.
          move(key, { state: 'genehmigt' });
          attempts.get(key)!.result = await book(attempts.get(key)!.command);
        }
      }
      return answer(key);
    },
  };
}
