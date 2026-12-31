// Ports deliberately contain no SDK/vendor objects. Only demo adapters are shipped.
export interface PaymentProvider { status(idempotencyKey: string, demoResult: 'confirmed' | 'declined' | 'unknown'): Promise<'confirmed' | 'declined' | 'unknown'> }
export interface FiscalizationProvider { issue(paymentIds: string[]): Promise<{ label: string; fiscal: false }> }
export interface ReceiptPrinter { print(receipt: string): Promise<{ status: 'simulated'; label: string }> }
export interface OrderProvider { status(idempotencyKey: string): Promise<'confirmed'> }
export const demoPaymentProvider: PaymentProvider = { async status(_key, result) { return result; } };
export const demoOrderProvider: OrderProvider = { async status(_key) { return 'confirmed'; } };
export const demoFiscalization: FiscalizationProvider = { async issue(_ids) { return { label: 'Testbeleg · nicht fiskalisiert', fiscal: false }; } };
export const demoPrinter: ReceiptPrinter = { async print(_receipt) { return { status: 'simulated', label: 'Druck simuliert · kein Drucker verbunden' }; } };
