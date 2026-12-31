import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
import { SuccessCheck } from './SuccessCheck';
import { timing, useMotion } from './motion';
import { Txt } from './Text';
import { color, duration, elevation, radius, space } from './tokens';

export type ToastTone = 'positive' | 'neutral' | 'attention' | 'critical';

export interface ToastOptions {
  /** Result in the button's words: "Senden" -> "Gesendet". */
  title: string;
  detail?: string;
  /** Default `positive`. */
  tone?: ToastTone;
  /** Visible time in ms. Default 2400. */
  duration?: number;
}

interface ToastContextValue {
  show: (options: ToastOptions) => void;
  hide: () => void;
  /** Internal: Screen registers the height of its bottom bars so toasts sit above them. */
  registerInset: (id: string, inset: number) => void;
  removeInset: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const onBrandIcon: Record<ToastTone, string> = {
  positive: color.positiveOnBrand,
  neutral: color.onBrandSecondary,
  attention: color.attentionOnBrand,
  critical: color.criticalOnBrand,
};

const icons: Record<ToastTone, IconName> = {
  positive: 'check-circle',
  neutral: 'info',
  attention: 'alert',
  critical: 'alert-circle',
};

/** Mount once near the root, inside SafeAreaProvider. Shows one toast at a time. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const [insets, setInsets] = useState<{ id: string; inset: number }[]>([]);
  const counter = useRef(0);

  const show = useCallback((options: ToastOptions) => {
    counter.current += 1;
    setToast({ ...options, id: counter.current });
  }, []);
  const hide = useCallback(() => setToast(null), []);
  const finish = useCallback((id: number) => setToast(current => (current?.id === id ? null : current)), []);
  const registerInset = useCallback((id: string, inset: number) => {
    setInsets(current => {
      const existing = current.find(entry => entry.id === id);
      if (!existing) return [...current, { id, inset }];
      if (existing.inset === inset) return current;
      // Keep the stack position: a background screen re-measuring must not take over.
      return current.map(entry => (entry.id === id ? { id, inset } : entry));
    });
  }, []);
  const removeInset = useCallback((id: string) => {
    setInsets(current => current.filter(entry => entry.id !== id));
  }, []);

  const value = useMemo(
    () => ({ show, hide, registerInset, removeInset }),
    [show, hide, registerInset, removeInset],
  );
  const anchor = insets.length > 0 ? insets[insets.length - 1].inset : 0;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} anchor={anchor} onDone={finish} /> : null}
    </ToastContext.Provider>
  );
}

/** `const toast = useToast(); toast.show({ title: 'Gesendet', detail: 'An Küche und Bar' })` */
export function useToast(): Pick<ToastContextValue, 'show' | 'hide'> {
  const context = useContext(ToastContext);
  return context ?? fallback;
}

const fallback = { show: () => undefined, hide: () => undefined };

/**
 * Registers the height (pt from the window bottom) of a bottom bar so toasts appear above it.
 * The most recently mounted registration wins; unmounting restores the previous one.
 */
export function useToastInset(inset: number) {
  const context = useContext(ToastContext);
  const id = useId();
  useEffect(() => {
    if (!context) return;
    context.registerInset(id, inset);
  }, [context, id, inset]);
  useEffect(() => {
    if (!context) return;
    return () => context.removeInset(id);
  }, [context, id]);
}

interface ToastViewProps {
  toast: ToastOptions & { id: number };
  anchor: number;
  onDone: (id: number) => void;
}

function ToastView({ toast, anchor, onDone }: ToastViewProps) {
  const safe = useSafeAreaInsets();
  const { reduced } = useMotion();
  const progress = useSharedValue(0);
  const tone: ToastTone = toast.tone ?? 'positive';

  useEffect(() => {
    progress.set(withTiming(1, timing.toastIn));
    const message = toast.detail ? `${toast.title}. ${toast.detail}` : toast.title;
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(message);
    const hold = toast.duration ?? duration.toastHold;
    const leave = setTimeout(() => {
      progress.set(withTiming(0, timing.toastOut));
    }, duration.toastIn + hold);
    const done = setTimeout(() => onDone(toast.id), duration.toastIn + hold + duration.toastOut);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [toast, progress, onDone]);

  const dismiss = () => {
    progress.set(withTiming(0, timing.toastOut));
    setTimeout(() => onDone(toast.id), duration.toastOut);
  };

  const style = useAnimatedStyle(() =>
    reduced
      ? { opacity: progress.value }
      : {
          opacity: progress.value,
          transform: [{ translateY: (1 - progress.value) * 16 }, { scale: 0.97 + 0.03 * progress.value }],
        },
  );

  const bottom = Math.max(anchor, safe.bottom) + space.sm;
  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom }]}>
      <Animated.View style={[styles.toast, style]}>
        <Pressable
          onPress={dismiss}
          accessibilityRole={tone === 'critical' ? 'alert' : 'text'}
          accessibilityLiveRegion="polite"
          accessibilityLabel={toast.detail ? `${toast.title}. ${toast.detail}` : toast.title}
          accessibilityHint="Tippen zum Schließen"
          style={styles.content}
        >
          {tone === 'positive' ? (
            // The success accent: a small check that draws in as the toast arrives.
            <SuccessCheck
              size={24}
              ring={false}
              colors={{ fill: color.positiveOnBrand, mark: color.brand }}
            />
          ) : (
            <Icon name={icons[tone]} size={22} color={onBrandIcon[tone]} strokeWidth={2} />
          )}
          <View style={styles.text}>
            <Txt variant="callout" weight="semibold" color={color.onAccent}>
              {toast.title}
            </Txt>
            {toast.detail ? (
              <Txt variant="callout" color={color.onBrandSecondary}>
                {toast.detail}
              </Txt>
            ) : null}
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: space.md,
  },
  toast: {
    width: '100%',
    maxWidth: 480,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    // Terracotta capsule: clearly above the page, readable in daylight, never mistaken for content.
    backgroundColor: color.brand,
    ...elevation.floating,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingVertical: space.sm,
    paddingLeft: space.md - 2,
    paddingRight: space.md,
  },
  text: { flex: 1, minWidth: 0, gap: 1 },
});
