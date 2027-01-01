import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './IconButton';
import { avoidKeyboard, useLayoutMetrics } from './layout';
import { enterScale, spring, timing, useMotion } from './motion';
import { OnSurface } from './surface';
import { Txt } from './Text';
import { color, duration, elevation, hairlineWidth, radius, space } from './tokens';

/** Part that every open sheet carries below its header, e.g. the field of a barcode scanner. On Android a sheet is a window of its own. */
let guest: React.ReactElement | undefined;
const watchers = new Set<() => void>();
export function setSheetGuest(next: React.ReactElement | undefined) {
  guest = next;
  watchers.forEach(watcher => watcher());
}
function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
}
const currentGuest = () => guest;
/** The same part for another window that covers the screen. */
export const useSheetGuest = () => useSyncExternalStore(watch, currentGuest, currentGuest);

/** When the last sheet left. A screen whose main action lies under the sheet's buttons ignores the second tap of a double tap. */
export const sheetGuard = { closed: 0 };

export interface SheetProps {
  visible: boolean;
  /** Called on scrim tap, close button, Escape (web) and hardware back. */
  onClose: () => void;
  title?: string;
  /** Picture to the left of the title. */
  lead?: React.ReactNode;
  /** One sentence under the title. */
  description?: string;
  children?: React.ReactNode;
  /** Pinned action area, e.g. confirm + cancel buttons. Stays visible while content scrolls. */
  footer?: React.ReactNode;
  /** When false, scrim tap, back and the close button are disabled (e.g. while saving). Default true. */
  dismissible?: boolean;
  /** Dialog width from 700pt. Default 560. */
  maxWidth?: number;
  testID?: string;
}

/**
 * Bottom sheet on narrow screens, centered dialog from 700pt. Scrim fades, the sheet springs in
 * (320 ms) and leaves faster (220 ms). Built on Modal so it works on web, iOS and Android.
 */
export function Sheet({
  visible,
  onClose,
  title,
  lead,
  description,
  children,
  footer,
  dismissible = true,
  maxWidth = 560,
  testID,
}: SheetProps) {
  const { wide, height } = useLayoutMetrics();
  const insets = useSafeAreaInsets();
  const { reduced } = useMotion();
  const shared = useSheetGuest();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);
  // Mount as soon as it becomes visible; unmount only after the exit animation.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible || !mounted) return;
    progress.set(withTiming(0, timing.sheetOut));
    const timer = setTimeout(() => setMounted(false), duration.sheetOut);
    return () => clearTimeout(timer);
  }, [visible, mounted, progress]);

  useEffect(() => {
    if (!mounted || !visible) return;
    progress.set(reduced ? withTiming(1, timing.fade) : withSpring(1, spring.sheetIn));
  }, [mounted, visible, reduced, progress]);

  useEffect(() => {
    if (!visible) return undefined;
    return () => { sheetGuard.closed = Date.now(); };
  }, [visible]);

  const travel = Math.min(height, 800);
  const scrimStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, progress.value)) }));
  const panelStyle = useAnimatedStyle(() => {
    if (reduced) return { opacity: Math.min(1, progress.value) };
    if (wide) {
      return {
        opacity: Math.min(1, progress.value),
        transform: [{ scale: enterScale + (1 - enterScale) * progress.value }],
      };
    }
    return { transform: [{ translateY: (1 - progress.value) * travel }] };
  });

  if (!mounted) return null;
  const close = () => {
    if (dismissible) onClose();
  };

  return (
    <OnSurface as={false}>
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={avoidKeyboard}
        style={[styles.root, wide ? styles.rootWide : styles.rootNarrow]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            // The scrim is no PressableScale: with a scanner it must not take key focus, its Enter would close the sheet.
            focusable={shared ? false : undefined}
            accessibilityRole="button"
            accessibilityLabel="Schließen"
            importantForAccessibility="no"
            accessibilityElementsHidden
          />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          aria-modal
          role="dialog"
          aria-label={title}
          style={[
            styles.panel,
            wide
              ? [styles.panelWide, { maxWidth, maxHeight: height * 0.86 }]
              : [styles.panelNarrow, { maxHeight: height - insets.top - space.xl }],
            panelStyle,
          ]}
        >
          {wide ? null : <View style={styles.grabber} accessibilityElementsHidden />}
          {title || dismissible ? (
            <View style={[styles.header, wide ? styles.headerWide : null]}>
              {lead}
              <View style={styles.headerText}>
                {title ? (
                  <Txt variant="title" accessibilityRole="header">
                    {title}
                  </Txt>
                ) : null}
                {description ? (
                  <Txt variant="callout" tone="secondary">
                    {description}
                  </Txt>
                ) : null}
              </View>
              {dismissible ? (
                <IconButton
                  icon="x"
                  size="sm"
                  variant="quiet"
                  accessibilityLabel="Schließen"
                  iconColor={color.inkSecondary}
                  onPress={close}
                  style={styles.closeButton}
                />
              ) : null}
            </View>
          ) : null}
          {shared}
          {children !== undefined && children !== null ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              alwaysBounceVertical={false}
            >
              {children}
            </ScrollView>
          ) : null}
          {footer ? (
            <View
              style={[
                styles.footer,
                { paddingBottom: wide ? space.xl : Math.max(insets.bottom, space.md) + space.xs },
              ]}
            >
              {footer}
            </View>
          ) : (
            <View style={{ height: wide ? space.xl : Math.max(insets.bottom, space.md) }} />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
    </OnSurface>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  rootNarrow: { justifyContent: 'flex-end' },
  rootWide: { justifyContent: 'center', alignItems: 'center', padding: space.xl },
  scrim: { backgroundColor: color.scrim },
  panel: {
    width: '100%',
    backgroundColor: color.surface,
    overflow: 'hidden',
    ...elevation.floating,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    marginTop: space.xs,
    borderRadius: 3,
    backgroundColor: 'rgba(63,41,34,0.16)',
  },
  panelNarrow: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderCurve: 'continuous',
  },
  panelWide: {
    borderRadius: radius.xl,
    borderCurve: 'continuous',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingTop: space.sm,
    paddingHorizontal: space.xl,
    paddingBottom: space.xs,
  },
  headerWide: { paddingTop: space.xl },
  headerText: { flex: 1, minWidth: 0, gap: space.xxs, paddingTop: 2 },
  closeButton: { borderRadius: radius.full, backgroundColor: color.surfaceSunken },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: space.xl, paddingTop: space.xs, paddingBottom: space.md, gap: space.md },
  footer: {
    gap: space.xs,
    paddingTop: space.sm,
    paddingHorizontal: space.xl,
    borderTopWidth: hairlineWidth,
    borderTopColor: 'rgba(63,41,34,0.07)',
  },
});
