import { previewMode } from './preview';
import type { Reply, Request, Role, StockPage } from './types';

export type Transport = {
  read(key: string): string | null;
  write(key: string, value: string): void;
  flush?(): Promise<void>;
  id(): string;
  sync(role: Role, token: string, request?: Request): Promise<Reply>;
};

export const shiftTransport: Transport = {
  read: key => window.sessionStorage.getItem(key),
  write: (key, value) => window.sessionStorage.setItem(key, value),
  id: () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join(''),
  async sync(role, token, request) {
    return post<Reply>(token, { role, request });
  },
};

export function readConsumption(token:string, after:number|null) {
  return post<StockPage>(token, { role:'leitung', after });
}

async function post<T>(token:string, payload:unknown):Promise<T> {
  const url = new URL(window.location.origin);
  const partner = previewMode();
  if (!partner) url.port = '5187';
  url.pathname = '/v1/shift';
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 5000);
  try {
    const response = await fetch(url, {
      method: 'POST', credentials: partner ? 'same-origin' : 'omit', cache: 'no-store', redirect: 'error',
      signal: abort.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error('Die Station ist nicht erreichbar.');
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}
