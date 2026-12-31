export type FreeCompletionCommand = { schemaVersion: 1; type: 'completeFree'; key: string; tableId: number; partyId: string; unitIds: string[]; expectedTableVersion: number; reason: 'zeroPricedItems' };
export function validateFreeCommand(a: FreeCompletionCommand) {
  const allowed = ['schemaVersion', 'type', 'key', 'tableId', 'partyId', 'unitIds', 'expectedTableVersion', 'reason'];
  if (Object.keys(a).some(k => !allowed.includes(k))) throw new Error('Kostenloser Abschluss erlaubt keine Zahlungsfelder oder zusätzlichen Angaben.');
  if (a.schemaVersion !== 1 || a.reason !== 'zeroPricedItems' || typeof a.key !== 'string' || !Number.isSafeInteger(a.tableId) || a.tableId < 1 || typeof a.partyId !== 'string' || !a.partyId.trim() || !Number.isSafeInteger(a.expectedTableVersion) || a.expectedTableVersion < 0) throw new Error('Ungültiger kostenloser Abschlussauftrag.');
  if (!Array.isArray(a.unitIds) || !a.unitIds.length || a.unitIds.some(id => typeof id !== 'string' || !id.trim()) || new Set(a.unitIds).size !== a.unitIds.length) throw new Error('Bitte eindeutige offene Positionen auswählen.');
}
