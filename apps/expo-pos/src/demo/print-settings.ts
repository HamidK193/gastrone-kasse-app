import type { PrintSettings } from './printing';
export const initialPrinter = (): PrintSettings => ({ name: 'GastrOne Demo-Drucker', width: 80, stations: ['Küche', 'Bar'], fail: false, version: 1 });
