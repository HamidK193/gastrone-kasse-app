import React from 'react';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';
import { iconPaths, IconName, IconShape } from './icon-paths';
import { color as palette } from './tokens';

export type { IconName } from './icon-paths';

export interface IconProps {
  name: IconName;
  /** Rendered size in pt. Default 24. The stroke scales with it (1.75 at 24). */
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Only for icons that carry meaning on their own. Icons are decorative by default. */
  accessibilityLabel?: string;
}

type ShapeComponent = React.ComponentType<Record<string, string>>;

const shapes = {
  path: Path,
  circle: Circle,
  rect: Rect,
  line: Line,
  polyline: Polyline,
  polygon: Polygon,
  ellipse: Ellipse,
} as unknown as Record<IconShape, ShapeComponent>;

/** Line icon drawn with react-native-svg on a 24 viewBox. */
export function Icon({
  name,
  size = 24,
  color = palette.ink,
  strokeWidth = 1.75,
  accessibilityLabel,
}: IconProps) {
  const nodes = iconPaths[name];
  const label = accessibilityLabel
    ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel }
    : {
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants' as const,
      };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      pointerEvents="none"
      // On web a bare svg has no layer of its own and disappears behind an absolute fill drawn before it.
      style={{ flexShrink: 0, position: 'relative' }}
      {...label}
    >
      {nodes.map(([shape, attributes], index) => {
        const Shape = shapes[shape];
        return <Shape key={String(index)} {...attributes} />;
      })}
    </Svg>
  );
}
