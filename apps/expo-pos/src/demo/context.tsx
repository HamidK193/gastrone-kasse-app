import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { router, usePathname } from 'expo-router';
import { AppState, Platform } from 'react-native';
import { Action, pilot, Session } from './model';
import { photoStore } from './photo-store';
import { nextLeadershipBoundary } from './leadership-policy';
import { DemoSessionStore } from './session-store';
import { canReviewReception, Offer, posOrigin, readReceptionMessage, receptionOrigin, ReceptionTransfer } from './reception-protocol';
import { ReceptionSheet } from './reception-sheet';
import { stripeSandboxEnabled } from './stripe-sandbox';
import { berlinInstant, berlinParts } from './time';

const systemTime = () => new Date().toISOString();
type DemoContext = { session: Session | null; now: () => string; login: (email: string, password: string) => void; reset: () => void; logout: () => void; act: (action: Action) => Session };
const Context = createContext<DemoContext | null>(null);
export function DemoProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [{ store, reception, now, opener }] = useState(() => {
    if (stripeSandboxEnabled) return { store: new DemoSessionStore(undefined, 'stripe'), now: systemTime };
    const launch = Platform.OS === 'web' && typeof window !== 'undefined' && window.location.origin === posOrigin &&
      window.location.pathname === '/' && new URLSearchParams(window.location.search).get('empfang') === '1';
    if (!launch && !pilot) return { store: new DemoSessionStore(undefined, 'service'), now: systemTime };
    const elapsedFrom = Date.now();
    const start = Date.parse(berlinInstant(berlinParts(systemTime()).date, pilot ? '11:00' : '18:10'));
    const now = () => new Date(start + Date.now() - elapsedFrom).toISOString();
    if (pilot) return { store: new DemoSessionStore(now, 'service'), now };
    const store = new DemoSessionStore(now, 'reception');
    return { store, now, opener: window.opener as Window | null,
      reception: new ReceptionTransfer(window.crypto.randomUUID(), store, now) };
  });
  const [session, setSession] = useState<Session | null>(store.session);
  const bridge = useRef(reception);
  const [offer, setOffer] = useState<Offer | undefined>();
  const [error, setError] = useState('');
  // Photos and reception transfers belong to the current RAM session.
  const discard = () => {
    if (reception) {
      bridge.current = new ReceptionTransfer(window.crypto.randomUUID(), store, now);
      setOffer(undefined);
      setError('');
    }
    store.discard(); photoStore.clear(); setSession(null);
  };
  const leadershipBoundary = nextLeadershipBoundary(session);
  useEffect(() => {
    const tick = () => { const id = store.session?.id; if (id !== undefined && store.session?.deviceAccess) setSession(store.act({ type: 'tick' }, id)); };
    const timer = setInterval(tick, 15000);
    const boundaryTimer = leadershipBoundary === undefined ? undefined : setTimeout(
      tick, Math.min(2147483647, Math.max(0, leadershipBoundary - Date.parse(now()))),
    );
    const listener = AppState.addEventListener('change', state => { if (state === 'active') tick(); });
    return () => { clearInterval(timer); clearTimeout(boundaryTimer); listener.remove(); };
  }, [store, now, leadershipBoundary]);
  useEffect(() => {
    if (!pilot) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!store.session?.workSessions.length) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [store]);
  useEffect(() => {
    if (!opener || !reception) return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== receptionOrigin || event.source !== opener || window.opener !== opener) return;
      const active = bridge.current!;
      const reply = active.receive(readReceptionMessage(event.data));
      if (reply) opener.postMessage(reply, receptionOrigin);
      setOffer(active.pending);
      setSession(store.session);
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!bridge.current?.shouldWarnBeforeUnload) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('message', receive);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('message', receive);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [opener, reception, store]);
  const decide = (selected: Offer, accept: boolean) => {
    if (!canReviewReception(pathname, store.session)) return;
    const active = bridge.current!;
    if (accept && (!opener || opener.closed || window.opener !== opener)) {
      setError('Das Empfangsfenster ist geschlossen. Du kannst diese Übergabe ablehnen.');
      return;
    }
    try {
      const result = active.decide(selected, accept);
      if (!result) return;
      if (opener && !opener.closed && window.opener === opener) opener.postMessage(result, receptionOrigin);
      setOffer(active.pending);
      setError('');
      if (result.status === 'accepted' && 'partyId' in result) {
        router.push({ pathname: '/catalog', params: { table: selected.tableIds[0], party: result.partyId } });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSession(store.session);
    }
  };
  const renderedSessionId = session?.id;
  const value: DemoContext = { session, now, login: (email, password) => {
    photoStore.clear();
    setSession(store.login(email, password));
  }, reset: discard, logout: discard, act: action => {
    try {
      const next = store.act(action, renderedSessionId);
      if (next.accessError) throw new Error(next.accessError);
      return next;
    } finally { setSession(store.session); }
  } };
  return (
    <Context.Provider value={value}>
      {children}
      {offer && canReviewReception(pathname, session)
        ? <ReceptionSheet offer={offer} onDecision={decide} error={error} /> : null}
    </Context.Provider>
  );
}
export function useDemo() {
  const value = useContext(Context);
  if (!value) throw new Error('DemoProvider fehlt.');
  return value;
}
