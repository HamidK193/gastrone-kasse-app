export const stripeSandboxEnabled = typeof document !== 'undefined' &&
  document.documentElement?.dataset?.gastroneStripeSandbox === 'true';

export type StripePending = {
  attempt: string;
  tableId: number;
  partyId: string;
  units: { id: string; cents: number }[];
};

export function stripeDemoId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function payStripeSandbox(run: string, pending: StripePending) {
  const response = await fetch('/api/stripe-demo/pay', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ run, ...pending }), signal: AbortSignal.timeout(28000),
  });
  const data = await response.json();
  if (response.status === 409 && typeof data.error === 'string') return { status: 'failed' as const, error: data.error };
  if (!response.ok || !['paid', 'failed', 'unknown'].includes(data.status) ||
      data.amountCents !== pending.units.reduce((sum, unit) => sum + unit.cents, 0) ||
      (data.status === 'paid' && (typeof data.reference !== 'string' || !/^pi_[a-zA-Z0-9]+$/.test(data.reference)))) {
    throw new Error('Stripe-Status unklar. Prüfe denselben Zahlungsversuch.');
  }
  return data as { status: 'paid' | 'failed' | 'unknown'; reference: string | null; error?: string };
}
