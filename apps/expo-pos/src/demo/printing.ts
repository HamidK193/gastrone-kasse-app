import type { Cashier, Session } from './model';
import { actorFor, addAudit, hasGrant, operatorValid, ownReceipts, requireAccess } from './access';

export type PrintSettings = { name: string; width: 58 | 80; stations: ('Küche' | 'Bar')[]; fail: boolean; version: number };
export type PrintJob = { id: string; kind: 'productionBon' | 'receipt' | 'hospitality'; sourceId: string; copy: number; reprint: boolean; status: 'queued' | 'printing' | 'printed' | 'failed'; attempts: number; createdBy: Cashier; at: string; payload: string; error?: string; attemptRecords: { at: string; by: Cashier; printerVersion: number; printerName: string; width: number; status: 'printed' | 'failed'; error?: string }[] };
export interface PrintPort { execute(job: Readonly<PrintJob>, settings: Readonly<PrintSettings>): { status: 'printed' | 'failed'; error?: string } }
export class SimulatedPrinter implements PrintPort {
  execute(job: Readonly<PrintJob>, settings: Readonly<PrintSettings>) {
    if (settings.fail) return { status: 'failed' as const, error: 'SIMULATED_PRINTER_UNAVAILABLE' };
    if (job.kind === 'productionBon') {
      const station = JSON.parse(job.payload).station as 'Küche' | 'Bar';
      if (!settings.stations.includes(station)) return { status: 'failed' as const, error: 'SIMULATED_ROUTE_UNASSIGNED' };
    }
    return { status: 'printed' as const };
  }
}
export type HospitalityFields = { occasion: string; guests: string; place: string; date: string; host: string };
export type HospitalitySupplement = { receiptId: string; fields: HospitalityFields; version: number; by: Cashier; at: string };
export type PrintAction =
  | { type: 'releasePrint'; receiptId: string; kind: 'receipt' | 'hospitality'; copy: number }
  | { type: 'retryPrint'; jobId: string; expectedAttempts: number }
  | { type: 'printerSettings'; settings: Omit<PrintSettings, 'version'>; expectedVersion: number }
  | { type: 'saveHospitality'; receiptId: string; fields: HospitalityFields; expectedVersion: number; key: string };
export const printTypes = new Set(['releasePrint', 'retryPrint', 'printerSettings', 'saveHospitality']);
export { initialPrinter } from './print-settings';
export function executePrint(s: Session, job: PrintJob, at: string, port: PrintPort = new SimulatedPrinter()) {
  job.status = 'printing'; job.attempts++;
  addAudit(s, 'print.attempted', at, `${job.id} · Versuch ${job.attempts}`);
  let result: ReturnType<PrintPort['execute']>;
  try { result = port.execute(job, s.printer!); }
  catch { result = { status: 'failed', error: 'SIMULATED_ADAPTER_ERROR' }; }
  if (!['printed', 'failed'].includes(result?.status)) result = { status: 'failed', error: 'INVALID_PRINT_PORT_STATUS' };
  job.status = result.status; job.error = result.error;
  job.attemptRecords.push({ at, by: actorFor(s)!, printerVersion: s.printer!.version, printerName: s.printer!.name, width: s.printer!.width, status: result.status, ...(result.error ? { error: result.error } : {}) });
  addAudit(s, result.status === 'printed' ? 'print.confirmed' : 'print.failed', at, `${job.id} · ${result.status === 'printed' ? 'Nur simuliert gedruckt' : result.error}`);
}
export function queuePrint(s: Session, input: Omit<PrintJob, 'status' | 'attempts' | 'attemptRecords'>, at: string, port?: PrintPort) {
  const existing = s.printJobs.find(j => j.id === input.id);
  if (existing) { requireAccess(existing.payload === input.payload, 'Druckquelle geändert. Bewussten Nachdruck mit neuer Kopie anlegen.'); return existing; }
  const job: PrintJob = { ...input, status: 'queued', attempts: 0, attemptRecords: [] }; s.printJobs.push(job);
  addAudit(s, 'print.released', at, `${job.id} · ${job.reprint ? 'Nachdruck' : 'Erstausgabe'} · Simulation`);
  executePrint(s, job, at, port); return job;
}
export function applyPrint(s: Session, a: PrintAction, at: string, port?: PrintPort) {
  requireAccess(operatorValid(s), 'Bitte Profil entsperren.');
  if (a.type === 'printerSettings') {
    requireAccess(hasGrant(s, 'register.open') || hasGrant(s, 'catalog.manage'), 'Druckereinstellungen nur für berechtigte Verwaltung/Leitung.');
    requireAccess(s.printer!.version === a.expectedVersion, 'Druckereinstellungen inzwischen geändert.');
    requireAccess(a.settings.name.trim().length >= 2 && a.settings.name.length <= 80 && !/[\p{Cc}\p{Cf}]/u.test(a.settings.name) && [58, 80].includes(a.settings.width) && typeof a.settings.fail === 'boolean' && a.settings.stations.length > 0 && new Set(a.settings.stations).size === a.settings.stations.length && a.settings.stations.every(station => ['Küche', 'Bar'].includes(station)), 'Ungültige Druckereinstellung.');
    s.printer = { ...a.settings, name: a.settings.name.trim(), version: s.printer!.version + 1 }; addAudit(s, a.type, at, 'Simulierte Druckereinstellungen geändert'); return;
  }
  if (a.type === 'retryPrint') {
    const job = s.printJobs.find(j => j.id === a.jobId); requireAccess(job, 'Druckauftrag nicht vorhanden.');
    if (job.kind !== 'productionBon') requireAccess(ownReceipts(s).some(r => r.id === job.sourceId), 'Beleg nicht verfügbar.');
    else requireAccess(hasGrant(s, 'service.order'), 'Keine Berechtigung.');
    if (job.status === 'printed') return;
    requireAccess(job.status === 'failed' && job.attempts === a.expectedAttempts, 'Druckversuch inzwischen geändert. Status prüfen.');
    executePrint(s, job, at, port); return;
  }
  const receipt = ownReceipts(s).find(r => r.id === a.receiptId); requireAccess(receipt, 'Beleg nicht verfügbar.');
  if (a.type === 'saveHospitality') {
    const current = s.hospitality.findLast(h => h.receiptId === receipt.id);
    requireAccess((current?.version ?? 0) === a.expectedVersion, 'Bewirtungsvorlage inzwischen geändert.');
    requireAccess(Object.values(a.fields).every(v => typeof v === 'string' && v.length <= 120 && !/[\p{Cc}\p{Cf}]/u.test(v)), 'Ungültige Bewirtungsangaben.');
    const supplement = { receiptId: receipt.id, fields: a.fields, version: (current?.version ?? 0) + 1, by: actorFor(s)!, at };
    s.hospitality.push(supplement); addAudit(s, a.type, at, `${receipt.id} · Bewirtungsvorlage v${supplement.version} · fachlich zu prüfen`); return;
  }
  requireAccess(Number.isSafeInteger(a.copy) && a.copy >= 1 && a.copy <= 100, 'Ungültige Belegkopie.');
  if (a.copy > 1) requireAccess(s.printJobs.some(j => j.id === `${a.kind}:${receipt.id}:${a.copy - 1}` && j.status === 'printed'), 'Zuerst vorherige Kopie klären; bei Fehler denselben Auftrag erneut versuchen.');
  const supplement = s.hospitality.findLast(h => h.receiptId === receipt.id);
  requireAccess(a.kind !== 'hospitality' || supplement, 'Bitte Bewirtungsvorlage zuerst bewusst speichern.');
  const payload = JSON.stringify({ receipt, ...(a.kind === 'hospitality' ? { supplement, signature: '________________ (nicht unterschrieben)', notice: 'Bewirtungsvorlage – fachlich zu prüfen' } : {}) });
  queuePrint(s, { id: `${a.kind}:${receipt.id}:${a.copy}`, kind: a.kind, sourceId: receipt.id, copy: a.copy, reprint: a.copy > 1, createdBy: actorFor(s)!, at, payload }, at, port);
}
