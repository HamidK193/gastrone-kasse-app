/** Mehr Barcodes nimmt der Server je Artikel nicht an. */
export const gtinLimit = 8;

/**
 * Vergleichsform eines Barcodes: auf 14 Stellen mit führenden Nullen aufgefüllt. `null`, wenn er nicht 8, 12, 13 oder 14
 * Ziffern hat oder die Prüfziffer nicht stimmt. Zwei Codes meinen denselben Artikel, wenn ihre Vergleichsform gleich ist.
 */
export function gtinKey(code: string): string | null {
  if (!/^(?:\d{8}|\d{12,14})$/.test(code) || !/[1-9]/.test(code)) return null;
  const key = code.padStart(14, '0');
  const sum = [...key].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 1 : 3), 0);
  return sum % 10 ? null : key;
}
