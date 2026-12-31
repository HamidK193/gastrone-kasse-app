import React from 'react';
import { color } from './design/tokens';
import { Icon as KitIcon, IconName as KitIconName } from './design/Icon';

/** Names used by the screens before the kit existed. They map onto kit icons. */
type LegacyIconName = 'back' | 'chevron' | 'close' | 'cup' | 'exit' | 'reset' | 'guests';

export type IconName = KitIconName | LegacyIconName;

const legacy: Record<LegacyIconName, KitIconName> = {
  back: 'chevron-left',
  chevron: 'chevron-right',
  close: 'x',
  cup: 'coffee',
  exit: 'log-out',
  reset: 'undo',
  guests: 'users',
};

/** Kit icon name for a legacy or kit name. */
export function toKitIcon(name: IconName): KitIconName {
  return name in legacy ? legacy[name as LegacyIconName] : (name as KitIconName);
}

/** Kit line icon that also accepts the legacy names. */
export function Icon({
  name,
  color: tint = color.ink,
  size = 24,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  return <KitIcon name={toKitIcon(name)} color={tint} size={size} />;
}
