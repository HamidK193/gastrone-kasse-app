/** Only deliberate single key presses belong to the PIN. Never intercept form input or shortcuts. */
export type PinKeyEvent = {
  key: string;
  repeat?: boolean;
  isComposing?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  defaultPrevented?: boolean;
  target?: { tagName?: string; isContentEditable?: boolean } | null;
};

function deliberate(event: PinKeyEvent) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  const element = event.target;
  return !element?.isContentEditable && !/^(INPUT|TEXTAREA|SELECT)$/i.test(element?.tagName ?? '');
}

/** The same rule for an amount, with one decimal separator: a comma or the point of a number block. */
export function amountKey(event: PinKeyEvent) {
  return /^[.,]$/.test(event.key) ? (deliberate(event) ? ',' : null) : pinKey(event);
}

export function pinKey(event: PinKeyEvent) {
  if (!deliberate(event)) return null;
  if (event.key === 'Backspace') return 'back';
  return /^[0-9]$/.test(event.key) ? event.key : null;
}
