import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CountBadge, Icon, PressableScale, TabBar, Txt, color, radius, space, type TabBarProps } from './design/index';
import { microText, navRail } from './cafe-density';
import { CafeBrand } from './cafe-layout';

/** Navigation links über die ganze Höhe: Symbol mit Wort wie in der Leiste unten, das Profil steht am unteren Rand. */
export function NavRail<K extends string>({ items, activeKey, onSelect }: TabBarProps<K>) {
  const safe = useSafeAreaInsets();
  return (
    <View testID="cafe-nav" style={[styles.rail, { width: safe.left + navRail.width, paddingLeft: safe.left + space.xxs, paddingTop: safe.top + space.xs,
      paddingBottom: Math.max(safe.bottom, space.xs) }]}>
      <View style={styles.brand}><CafeBrand compact /></View>
      <View accessibilityRole="tablist" style={styles.items}>
        {items.map(({ key, label, icon, badge, accessibilityLabel }) => {
          const active = key === activeKey;
          const ink = active ? color.accentText : color.inkSecondary;
          return (
            <PressableScale key={key} accessibilityRole="tab" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ selected: active }}
              style={({ pressed }) => [styles.item, key === 'profile' ? styles.last : null, active ? styles.active : pressed ? styles.pressed : null]}
              onPress={() => onSelect(key)}>
              <View>
                <Icon name={icon} size={24} color={ink} strokeWidth={active ? 2.25 : 1.75} />
                {badge !== undefined ? <View style={styles.badge} pointerEvents="none"><CountBadge value={badge} /></View> : null}
              </View>
              <Txt variant="caption" weight="semibold" color={ink} numberOfLines={1} maxFontSizeMultiplier={1.1} style={microText}>{label}</Txt>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** Dieselbe Navigation je nach Breite links oder unten. Hinweise gehören nicht hierher, sie stehen in `notices`. */
export const navigation = <K extends string>(width: number, props: TabBarProps<K>) =>
  width >= navRail.from ? { nav: <NavRail {...props} />, tabs: null } : { nav: null, tabs: <TabBar {...props} /> };

const styles = StyleSheet.create({
  rail: { paddingRight: space.xxs, gap: space.xs, backgroundColor: color.surface, borderRightWidth: 1, borderRightColor: color.hairline },
  brand: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  items: { flex: 1, gap: 2 },
  item: { minHeight: navRail.item, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.sm + 2, borderCurve: 'continuous' },
  active: { backgroundColor: color.accentSoft },
  pressed: { backgroundColor: color.surfacePressed },
  last: { marginTop: 'auto' },
  badge: { position: 'absolute', top: -6, left: 14 },
});
