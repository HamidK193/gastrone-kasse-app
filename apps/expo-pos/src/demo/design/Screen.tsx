import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './IconButton';
import { avoidKeyboard, useLayoutMetrics } from './layout';
import { Txt } from './Text';
import { useToastInset } from './Toast';
import { color, elevation, hairlineWidth, space } from './tokens';

export interface ScreenProps {
  /** Screen title. Large (30pt) on root screens, 22pt when `onBack` is set. */
  title?: string;
  /** One line under the title (e.g. the person or table state). */
  subtitle?: string;
  /** Shows a back button (chevron) and calls this; the Screen knows no routes. */
  onBack?: () => void;
  /** Spoken name of the back button. Default "Zurück". */
  backLabel?: string;
  /** Small element next to the title, typically `<StatusBadge label="Demo" />` (once per app header). */
  badge?: React.ReactNode;
  /** Right side of the header: IconButtons, Avatar button, quiet Button. */
  headerRight?: React.ReactNode;
  /** Fixed row under the title that does not scroll, e.g. a Segmented area picker or search Field. */
  headerAccessory?: React.ReactNode;
  /** Replace the title block entirely (e.g. a brand header). Back button and right side remain. */
  headerContent?: React.ReactNode;
  /** Hide the whole header. */
  hideHeader?: boolean;
  children?: React.ReactNode;
  /** Sticky action bar under the body (main column). Holds the one main action. */
  footer?: React.ReactNode;
  /** Side panel next to the body from 700pt width (iPad). */
  side?: React.ReactNode;
  /** Sticky action bar under the side panel (wide layouts only). */
  sideFooter?: React.ReactNode;
  /** Side panel width in pt. Default: 38% of the window, clamped to 320–420. */
  sideWidth?: number;
  /** Narrow screens: render `side` below the body (`below`, default) or not at all (`hide`). */
  sideOnNarrow?: 'below' | 'hide';
  /** Bottom navigation, usually a `<TabBar />`. Handles the bottom safe area itself. */
  tabBar?: React.ReactNode;
  /** Default true. False renders children in a flex view (for screens with their own list). */
  scroll?: boolean;
  /** `full` (default) uses the whole width; `readable` caps body content at 720pt for forms. */
  contentWidth?: 'full' | 'readable';
  /** Background of the view. Default `canvas`. */
  background?: 'canvas' | 'surface';
  /** Extra style for the body content container. */
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Screen frame: safe areas, header with title and back, scrolling body, sticky footer, optional
 * side panel on wide screens and keyboard avoidance. Registers its bottom bars with the toast layer.
 */
export function Screen({
  title,
  subtitle,
  onBack,
  backLabel = 'Zurück',
  badge,
  headerRight,
  headerAccessory,
  headerContent,
  hideHeader = false,
  children,
  footer,
  side,
  sideFooter,
  sideWidth,
  sideOnNarrow = 'below',
  tabBar,
  scroll = true,
  contentWidth = 'full',
  background = 'canvas',
  contentStyle,
  testID,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { wide, width, edge } = useLayoutMetrics();
  const [scrolled, setScrolled] = useState(false);
  const [bottomHeight, setBottomHeight] = useState(0);
  const [tabHeight, setTabHeight] = useState(0);

  const split = wide && side !== undefined && side !== null;
  const panelWidth = sideWidth ?? Math.round(Math.min(420, Math.max(320, width * 0.38)));
  const left = edge + insets.left;
  const right = edge + (split ? 0 : insets.right);
  const hasTabBar = tabBar !== undefined && tabBar !== null;
  const bottomSafe = hasTabBar ? 0 : insets.bottom;
  const backgroundColor = background === 'surface' ? color.surface : color.canvas;
  // Stale measurements must not lift toasts once a bar is gone.
  useToastInset((footer ? bottomHeight : 0) + (hasTabBar ? tabHeight : 0));

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > 2;
    if (next !== scrolled) setScrolled(next);
  };
  const measureBottom = (event: LayoutChangeEvent) => setBottomHeight(event.nativeEvent.layout.height);
  const measureTabs = (event: LayoutChangeEvent) => setTabHeight(event.nativeEvent.layout.height);

  const readable: ViewStyle | null =
    contentWidth === 'readable' ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : null;

  const body = (
    <>
      {children}
      {!split && sideOnNarrow === 'below' ? side : null}
    </>
  );
  const bodyPadding: ViewStyle = {
    paddingLeft: left,
    paddingRight: right,
    paddingTop: hideHeader ? insets.top + space.md : space.xs,
    paddingBottom: footer ? space.xl : space.xl + bottomSafe,
  };

  const header = hideHeader ? null : (
    <View style={[styles.header, scrolled ? styles.headerScrolled : null]}>
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: insets.top + space.xs,
            paddingLeft: left - (onBack ? 10 : 0),
            paddingRight: edge + insets.right,
          },
        ]}
      >
        {onBack ? (
          <IconButton
            icon="chevron-left"
            accessibilityLabel={backLabel}
            onPress={onBack}
            variant="brand"
          />
        ) : null}
        <View style={styles.titleBlock}>
          {headerContent ?? (
            <>
              <View style={styles.titleLine}>
                {title ? (
                  <Txt
                    variant={onBack ? 'title' : 'largeTitle'}
                    tone="onAccent"
                    accessibilityRole="header"
                    style={styles.title}
                  >
                    {title}
                  </Txt>
                ) : null}
                {badge}
              </View>
              {subtitle ? (
                <Txt variant="callout" color={color.onBrandSecondary}>
                  {subtitle}
                </Txt>
              ) : null}
            </>
          )}
        </View>
        {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
      </View>
      {headerAccessory ? (
        <View style={{ paddingLeft: left, paddingRight: edge + insets.right, paddingBottom: space.sm }}>
          {headerAccessory}
        </View>
      ) : null}
    </View>
  );

  return (
    <View testID={testID} style={[styles.root, { backgroundColor }]}>
      <KeyboardAvoidingView style={styles.root} behavior={avoidKeyboard}>
        {header}
        <View style={styles.columns}>
          <View style={styles.main}>
            {scroll ? (
              <ScrollView
                style={styles.root}
                contentContainerStyle={[styles.body, bodyPadding]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                onScroll={onScroll}
                scrollEventThrottle={32}
              >
                <View style={[styles.bodyInner, readable, contentStyle]}>{body}</View>
              </ScrollView>
            ) : (
              <View style={[styles.root, readable, contentStyle]}>{body}</View>
            )}
            {footer ? (
              <View
                onLayout={measureBottom}
                style={[
                  styles.footer,
                  { paddingLeft: left, paddingRight: right, paddingBottom: space.sm + bottomSafe },
                ]}
              >
                <View style={[styles.footerInner, readable]}>{footer}</View>
              </View>
            ) : null}
          </View>
          {split ? (
            <View style={[styles.side, { width: panelWidth + insets.right }]}>
              <ScrollView
                style={styles.root}
                contentContainerStyle={[
                  styles.sideBody,
                  {
                    paddingRight: space.lg + insets.right,
                    paddingBottom: space.xl + (sideFooter ? 0 : bottomSafe),
                  },
                ]}
                keyboardShouldPersistTaps="handled"
              >
                {side}
              </ScrollView>
              {sideFooter ? (
                <View
                  style={[
                    styles.footer,
                    {
                      paddingLeft: space.lg,
                      paddingRight: space.lg + insets.right,
                      paddingBottom: space.sm + bottomSafe,
                    },
                  ]}
                >
                  {sideFooter}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        {hasTabBar ? <View onLayout={measureTabs}>{tabBar}</View> : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    gap: space.sm,
    borderBottomWidth: hairlineWidth,
    borderBottomColor: 'transparent',
  },
  headerScrolled: { borderBottomColor: color.hairline },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 44 + space.xs + space.sm,
    paddingBottom: space.sm,
    backgroundColor: color.brand,
  },
  titleBlock: { flex: 1, minWidth: 0, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs, rowGap: 2 },
  title: { flexShrink: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  columns: { flex: 1, minHeight: 0, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  body: { flexGrow: 1 },
  bodyInner: { gap: space.md },
  // Sticky action bar: lifted above the content by an upward shadow instead of a hard line.
  footer: {
    paddingTop: space.sm,
    backgroundColor: color.surface,
    ...elevation.bar,
  },
  footerInner: { gap: space.xs },
  side: {
    backgroundColor: color.surface,
    borderLeftWidth: hairlineWidth,
    borderLeftColor: color.hairline,
    boxShadow: '-12px 0 32px -24px rgba(63,41,34,0.18)',
  },
  sideBody: { flexGrow: 1, paddingTop: space.md, paddingLeft: space.lg, gap: space.md },
});
