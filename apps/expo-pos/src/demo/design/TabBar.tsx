import React from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CountBadge } from './CountBadge';
import { Icon, IconName } from './Icon';
import { useLayoutMetrics } from './layout';
import { PressableScale } from './PressableScale';
import { Txt } from './Text';
import { color, elevation, innerRadius, radius, space } from './tokens';

export interface TabBarItem<K extends string = string> {
  key: K;
  label: string;
  icon: IconName;
  badge?: number | string;
  disabled?: boolean;
  /** Overrides the spoken name, e.g. to explain why a tab is disabled. */
  accessibilityLabel?: string;
}

export interface TabBarProps<K extends string = string> {
  /** At most four entries. */
  items: readonly TabBarItem<K>[];
  activeKey: K | undefined;
  /** Called for every press, also on the active tab (e.g. to scroll to top or reset). */
  onSelect: (key: K) => void;
  /** Pad for the bottom safe area. Default true; false when a parent already does. */
  safeArea?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
}

const BAR_RADIUS = radius.xl;
const BAR_PAD = 5;

/**
 * Bottom navigation as a floating capsule (floating elevation, radius 28, max 560 pt wide). The
 * active tab sits on a soft accent indicator (concentric radius 23) with a heavier icon stroke.
 * Tab changes are instant (no animation); only the press feedback moves.
 */
export function TabBar<K extends string>({
  items,
  activeKey,
  onSelect,
  safeArea = true,
  onLayout,
}: TabBarProps<K>) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayoutMetrics();
  const bottom = safeArea ? Math.max(insets.bottom, space.xs) : space.xs;
  // Phones keep the capsule close to the edges so four labels ("Verfügbarkeit") fit at 390 pt.
  const side = wide ? space.xl : space.xs;
  return (
    <View
      onLayout={onLayout}
      style={[
        styles.dock,
        { paddingBottom: bottom, paddingLeft: side + insets.left, paddingRight: side + insets.right },
      ]}
    >
      <View accessibilityRole="tablist" style={styles.bar}>
        {items.map(item => {
          const active = item.key === activeKey;
          const disabled = !!item.disabled;
          const tint = active ? color.accentText : color.inkSecondary;
          return (
            <PressableScale
              key={item.key}
              disabled={disabled}
              onPress={() => onSelect(item.key)}
              accessibilityRole="tab"
              accessibilityLabel={item.accessibilityLabel ?? item.label}
              accessibilityState={{ selected: active, disabled }}
              style={({ pressed }) => [
                styles.item,
                active ? styles.itemActive : pressed ? styles.itemPressed : null,
                disabled ? styles.disabled : null,
              ]}
            >
              <View>
                <Icon name={item.icon} size={24} color={tint} strokeWidth={active ? 2.25 : 1.75} />
                {item.badge !== undefined ? (
                  <View style={styles.badge} pointerEvents="none">
                    <CountBadge value={item.badge} />
                  </View>
                ) : null}
              </View>
              {/* One weight for both states: a weight change would resize the label and truncate long
                  names ("Verfügbarkeit") exactly when they are selected. Colour and fill carry it. */}
              <Txt
                variant="caption"
                weight="semibold"
                color={tint}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={styles.label}
              >
                {item.label}
              </Txt>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { paddingTop: space.xs },
  bar: {
    flexDirection: 'row',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    padding: BAR_PAD,
    gap: 2,
    borderRadius: BAR_RADIUS,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
    ...elevation.floating,
  },
  item: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.xxs,
    paddingHorizontal: 2,
    borderRadius: innerRadius(BAR_RADIUS, BAR_PAD),
    borderCurve: 'continuous',
  },
  itemActive: { backgroundColor: color.accentSoft },
  itemPressed: { backgroundColor: color.surfacePressed },
  label: { fontSize: 11, lineHeight: 14 },
  disabled: { opacity: 0.38 },
  badge: { position: 'absolute', top: -6, left: 14 },
});
