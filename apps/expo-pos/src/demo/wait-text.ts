/** „12 Min.“, ab einer Stunde „1:05 Std.“. */
export function waitText(minutes: number) {
  return minutes < 60 ? `${minutes} Min.` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} Std.`;
}
