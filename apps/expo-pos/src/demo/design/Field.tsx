import React, { useEffect, useState } from 'react';
import {
  Platform,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { timing, useMotion } from './motion';
import { Txt } from './Text';
import { color, radius, space, typography } from './tokens';

export interface FieldProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  /** Visible label above the input; for `search` it is only the accessibility name. */
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  /** `search` has a magnifier, a clear button and no visible label. */
  variant?: 'default' | 'search';
  /** Error text below the input; turns the frame critical and is announced. */
  error?: string | null;
  /** Helper text below the input (hidden while an error is shown). */
  hint?: string;
  /** Tabular numerals (amounts, PINs, codes). */
  tabular?: boolean;
  /** Element at the end of the input, e.g. a reveal button or unit. */
  trailing?: React.ReactNode;
  disabled?: boolean;
  /** `sm`: a 32pt search frame inside a 44pt touch area, for one row with filters. */
  size?: 'md' | 'sm';
  inputStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
}

/** Text input with label, hint and error at the place of the cause. */
export function Field({
  label,
  value,
  onChangeText,
  variant = 'default',
  error,
  hint,
  tabular = false,
  trailing,
  disabled = false,
  size = 'md',
  inputStyle,
  style,
  inputRef,
  onFocus,
  onBlur,
  placeholder,
  ...rest
}: FieldProps) {
  const [focused, setFocused] = useState(false);
  const search = variant === 'search';
  const small = size === 'sm';
  const hasError = !!error;
  const { reduced } = useMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    ring.set(withTiming(focused ? 1 : 0, timing.focus));
  }, [focused, ring]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value,
    transform: reduced ? [] : [{ scale: 0.985 + 0.015 * ring.value }],
  }));

  const content = (
    <>
      {search ? <Icon name="search" size={small ? 16 : 20} color={color.inkSecondary} /> : null}
      <TextInput
        ref={inputRef}
        {...rest}
        value={value}
        onChangeText={onChangeText}
        editable={!disabled && rest.editable !== false}
        placeholder={placeholder ?? (search ? label : undefined)}
        placeholderTextColor={color.inkSecondary}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        accessibilityHint={hasError ? (error ?? undefined) : hint}
        accessibilityState={{ disabled }}
        aria-invalid={hasError}
        returnKeyType={rest.returnKeyType ?? (search ? 'search' : undefined)}
        onFocus={event => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={event => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          Platform.OS === 'web' ? styles.webInput : null,
          search ? styles.searchInput : null,
          small ? styles.smallInput : null,
          tabular ? styles.tabular : null,
          inputStyle,
        ]}
      />
      {search && value.length > 0 ? (
        <IconButton
          icon="x-circle"
          size="sm"
          accessibilityLabel="Suche leeren"
          iconColor={color.inkTertiary}
          onPress={() => onChangeText('')}
        />
      ) : null}
      {trailing}
    </>
  );

  return (
    <View style={[styles.wrap, style]}>
      {search ? null : (
        <Txt variant="callout" weight="semibold" tone="secondary">
          {label}
        </Txt>
      )}
      <View
        style={[
          styles.frame,
          search ? styles.searchFrame : null,
          small ? styles.smallFrame : null,
          focused && !small ? styles.focused : null,
          hasError ? styles.error : null,
          disabled ? styles.disabled : null,
        ]}
      >
        {small ? <View pointerEvents="none" style={[styles.smallBox, focused ? styles.focused : null]} /> : null}
        {/* Focus halo: a soft 3 pt ring that grows in around the frame (160 ms), red on error. */}
        <Animated.View
          pointerEvents="none"
          style={[styles.halo, small ? styles.smallHalo : null, hasError ? styles.haloError : null, ringStyle]}
        />
        {/* `sm` draws its box as a layer of its own. The content gets a layer after it: on web a bare
            input or icon has none and would disappear behind the box. */}
        {small ? <View style={styles.smallContent}>{content}</View> : content}
      </View>
      {hasError ? (
        <View style={styles.message} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <View style={styles.messageIcon}>
            <Icon name="alert-circle" size={16} color={color.critical} />
          </View>
          <Txt variant="callout" tone="critical" style={styles.messageText}>
            {error}
          </Txt>
        </View>
      ) : hint ? (
        <Txt variant="callout" tone="secondary">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs - 2 },
  frame: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 48,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.hairline,
    backgroundColor: color.surface,
    boxShadow: '0 1px 2px rgba(63,41,34,0.04)',
  },
  halo: {
    position: 'absolute',
    top: -4,
    left: -4,
    right: -4,
    bottom: -4,
    // Concentric: padding box radius (14 − 1 border) + 4 offset.
    borderRadius: radius.md + 3,
    borderCurve: 'continuous',
    borderWidth: 3,
    borderColor: 'rgba(173,66,32,0.22)',
  },
  haloError: { borderColor: 'rgba(178,34,69,0.22)' },
  searchFrame: {
    minHeight: 44,
    paddingHorizontal: space.sm,
  },
  // The frame itself is the 44pt touch area; the visible box is drawn 6pt inside it.
  smallFrame: {
    minHeight: 44,
    paddingHorizontal: 9,
    borderWidth: 0,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    boxShadow: 'none',
  },
  smallBox: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    bottom: 6,
    borderRadius: radius.sm + 2,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.hairlineStrong,
    backgroundColor: color.surface,
  },
  smallContent: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  smallHalo: { top: 3, left: -3, right: -3, bottom: 3, borderRadius: radius.sm + 5 },
  focused: { borderColor: color.accent, backgroundColor: color.surface },
  error: { borderColor: color.critical },
  disabled: { opacity: 0.5 },
  input: {
    ...typography.body,
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 0,
    color: color.ink,
  },
  // The frame shows focus; the browser outline of the inner input would double it.
  webInput: { outlineStyle: 'none' } as unknown as TextStyle,
  searchInput: { minHeight: 40, paddingVertical: 8 },
  // 16pt keeps mobile browsers from zooming into the field.
  smallInput: { minHeight: 44, fontSize: 16, lineHeight: 20, paddingVertical: 6 },
  tabular: { fontVariant: ['tabular-nums'] },
  message: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingTop: 1 },
  messageIcon: { paddingTop: 2 },
  messageText: { flex: 1 },
});
