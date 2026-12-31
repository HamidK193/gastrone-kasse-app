// Layout uses the available window, not a device label. Keep service data out of this function.
// `expanded` follows the guideline breakpoint (700 pt): from there overview and detail sit side by side.
import { serviceTile } from './cafe-density';

const WIDE = 700;

export function serviceLayout(width: number, height: number, fontScale: number) {
  const scale = Math.max(1, fontScale);
  const expanded = width >= WIDE * scale && height >= 500 * scale;
  const edge = width < 375 ? 12 : expanded ? 24 : 16;
  const maxWidth = 1360;
  const windowWidth = Math.min(maxWidth, width);
  const sidebar = expanded ? Math.round(Math.min(420, Math.max(320, windowWidth * 0.38))) : 0;
  const mainWidth = windowWidth - sidebar - edge * 2;
  const productColumns = Math.max(1, Math.min(4, Math.floor((mainWidth + 12) / (158 * scale + 12))));
  // Tables: three columns at 390 pt, never less than two at 320 pt, more where the main column allows it.
  const tableFit = Math.floor((mainWidth + serviceTile.gap) / ((serviceTile.min + serviceTile.gap) * scale));
  const tableColumns = Math.max(scale > 1.3 ? 1 : 2, Math.min(serviceTile.maxColumns, tableFit));
  const compactAreas = mainWidth < 440 * scale;
  return { expanded, edge, maxWidth, sidebar, productColumns, tableColumns, compactAreas, short: height < 540 * scale };
}
