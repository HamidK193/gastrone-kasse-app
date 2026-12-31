const german = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
/** Deutsche Reihenfolge für Namenslisten: Äpfel bei A, „Tisch 2“ vor „Tisch 10“. */
export const byName = (a: { name: string }, b: { name: string }) => german.compare(a.name, b.name);
