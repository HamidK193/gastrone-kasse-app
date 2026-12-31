import { Action, applyAction, createSession, initialReceptionTables, ReceptionTable, Session, syncReceptionTables } from './model';
import { stripeDemoId } from './stripe-sandbox';

// The private Stripe demo restores its fictional orders and pending payment in the same tab.
const storageKey = 'gastrone.stripe-demo.session';

export class DemoSessionStore {
  private current: Session | null = null;
  private generation = 0;
  private receptionLayout = initialReceptionTables;
  syncReceptionLayout(layout: readonly ReceptionTable[]) {
    if (this.scope !== 'reception') return;
    this.receptionLayout = layout;
    if (this.current) this.current = syncReceptionTables(this.current, layout);
  }
  constructor(private readonly now = () => new Date().toISOString(), private readonly scope: 'model' | 'service' | 'reception' | 'stripe' = 'model') {
    if (scope !== 'stripe') return;
    const stored = sessionStorage.getItem(storageKey);
    if (stored) {
      this.current = JSON.parse(stored) as Session;
      this.generation = this.current.id;
    }
  }
  private update(session: Session | null) {
    if (this.scope === 'stripe') {
      if (session) sessionStorage.setItem(storageKey, JSON.stringify(session));
      else sessionStorage.removeItem(storageKey);
    }
    this.current = session;
  }
  get session() { return this.current; }
  login(email: string, password: string) {
    if (this.current) throw new Error('Bitte zuerst die aktuelle Demo abmelden.');
    const at = this.now();
    const initial = createSession(++this.generation, at);
    if (this.scope !== 'model') initial.serviceOnly = true;
    if (this.scope === 'reception') initial.receptionOnly = true;
    if (this.scope === 'stripe') initial.stripeSandbox = { run: stripeDemoId() };
    const session = syncReceptionTables(applyAction(initial, { type: 'login', email, password }, at), this.receptionLayout);
    this.update(session);
    return session;
  }
  discard() {
    if (this.current?.stripeSandbox?.pending) throw new Error('Bitte zuerst die Stripe-Testzahlung prüfen.');
    this.update(null);
  }
  act(action: Action, expectedId: number | undefined) {
    if (!this.current || this.current.id !== expectedId) throw new Error('Diese Demo-Sitzung ist beendet. Bitte erneut anmelden.');
    const at = this.now();
    if (this.current.deviceAccess) {
      const advanced = applyAction(this.current, { type: 'tick' }, at);
      if (JSON.stringify(advanced.servicePeriods) !== JSON.stringify(this.current.servicePeriods) || advanced.audit.length !== this.current.audit.length) this.current = advanced;
    }
    const next = applyAction(this.current, action, at);
    this.update(next);
    return next;
  }
}
