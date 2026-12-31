import { create } from 'qrcode/lib/core/qrcode';
export const receiptQrPayload = (receiptId: string) => `GASTRONE-DEMO-BELEG:${receiptId}`;
export const receiptQrMatrix = (receiptId: string) => create(receiptQrPayload(receiptId), { errorCorrectionLevel: 'M' }).modules;
