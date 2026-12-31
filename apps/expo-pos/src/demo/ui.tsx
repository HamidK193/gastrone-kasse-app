// Compatibility layer: the screens' original UI API, rebuilt on the design kit in ./design.
// Export names and prop signatures are unchanged; new screens should use ./design/index directly.
import React, { useState } from 'react';
import { Href, router } from 'expo-router';
import {
  KeyboardAvoidingView,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDemo } from './context';
import { canServe, currentWork, periodReminder, activePeriod, operatorValid, pilot } from './model';
import { Icon, IconName, toKitIcon } from './icons';
import { GastrOneBrand, GastrOneMark } from './media';
import { usePhotos } from './photo-store';
import { serviceLayout } from './service-layout';
import {
  Avatar,
  Banner,
  Button as KitButton,
  Chip,
  color,
  elevation,
  Field as KitField,
  focusRing,
  hairlineWidth,
  IconButton,
  ListRow,
  PressableScale,
  pressScale,
  radius,
  Segmented as KitSegmented,
  Sheet,
  space,
  StatusBadge,
  TabBar,
  Tone,
  Txt,
  typography,
  useToastInset,
} from './design/index';
import type { PressableScaleProps } from './design/index';

/** Legacy color names mapped onto the guideline tokens. Prefer `color` from ./design/index. */
export const c = {
  petrol: color.brand,
  teal: color.accent,
  bg: color.canvas,
  white: color.surface,
  text: color.ink,
  muted: color.inkSecondary,
  line: color.hairline,
  light: color.accentSoft,
  amber: color.attention,
  amberBg: color.attentionSoft,
  red: color.critical,
  redBg: color.criticalSoft,
};

/** Legacy pressable: now with press scale (0.98, tiles), focus ring and accessibility defaults. */
export function FocusPressable(props: PressableScaleProps) {
  return <PressableScale scaleTo={pressScale.tile} {...props} />;
}

export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  small = false,
  icon,
  danger = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  small?: boolean;
  icon?: IconName;
  danger?: boolean;
}) {
  const variant = secondary ? 'secondary' : danger ? 'danger' : 'primary';
  return (
    <KitButton
      title={title}
      onPress={onPress}
      variant={variant}
      destructive={secondary ? danger : false}
      disabled={disabled}
      size={small ? 'md' : 'lg'}
      icon={icon ? toKitIcon(icon) : undefined}
    />
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder = '',
  money = false,
  password = false,
  revealPassword = false,
  pin = false,
  email = false,
  search = false,
  onSubmitEditing,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  money?: boolean;
  password?: boolean;
  revealPassword?: boolean;
  pin?: boolean;
  email?: boolean;
  search?: boolean;
  onSubmitEditing?: () => void;
}) {
  return (
    <KitField
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder || undefined}
      variant={search ? 'search' : 'default'}
      keyboardType={pin ? 'number-pad' : money ? 'decimal-pad' : email ? 'email-address' : 'default'}
      secureTextEntry={(password && !revealPassword) || pin}
      autoCapitalize={email || password ? 'none' : 'sentences'}
      autoCorrect={!email && !password && !pin}
      autoComplete="off"
      maxLength={pin ? 4 : money ? 9 : 120}
      tabular={money || pin}
      inputStyle={money ? legacy.moneyInput : undefined}
      onSubmitEditing={onSubmitEditing}
    />
  );
}

export function Notice({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <Banner tone={error ? 'critical' : 'info'}>{children}</Banner>;
}

export function Segmented({
  values,
  selected,
  onSelect,
}: {
  values: string[];
  selected: string;
  onSelect: (v: string) => void;
}) {
  return <KitSegmented options={values} value={selected} onChange={onSelect} />;
}

export function Chips({
  values,
  selected,
  onSelect,
}: {
  values: string[];
  selected: string;
  onSelect: (v: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      contentContainerStyle={legacy.chips}
      style={legacy.chipScroller}
    >
      {values.map(value => (
        <Chip key={value} label={value} selected={selected === value} onPress={() => onSelect(value)} />
      ))}
    </ScrollView>
  );
}

export function Row({
  title,
  subtitle,
  value,
  onPress,
  selected,
  icon,
  leading,
  danger = false,
  radio = false,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  selected?: boolean;
  icon?: IconName;
  leading?: React.ReactNode;
  danger?: boolean;
  radio?: boolean;
}) {
  const control =
    selected !== undefined && leading === undefined ? (radio ? 'radio' : 'checkbox') : undefined;
  const lead =
    leading ??
    (control || !icon ? undefined : <Icon name={icon} size={22} color={danger ? c.red : c.muted} />);
  return (
    <View>
      {/* Separator sits one hairline above the row: the first row's line is clipped by the card. */}
      <View pointerEvents="none" style={legacy.rowSeparator} />
      <ListRow
        title={title}
        subtitle={subtitle}
        value={value}
        onPress={onPress}
        leading={lead}
        control={control}
        checked={!!selected}
        destructive={danger}
        chevron={!!onPress && selected === undefined}
      />
    </View>
  );
}

export function Section({ title, aside }: { title: string; aside?: string }) {
  return (
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>
        {title}
      </Text>
      {aside ? <Text style={[s.caption, legacy.tabular]}>{aside}</Text> : null}
    </View>
  );
}

const statusTones: Record<string, Tone> = {
  [color.accent]: 'accent',
  [color.attention]: 'attention',
  [color.critical]: 'critical',
  [color.positive]: 'positive',
  [color.inkSecondary]: 'neutral',
  [color.brand]: 'neutral',
  [color.ink]: 'neutral',
};

export function Status({
  label,
  color: tint = c.teal,
  bg = c.light,
}: {
  label: string;
  color?: string;
  bg?: string;
}) {
  const tone = statusTones[tint];
  if (tone) return <StatusBadge label={label} tone={tone} />;
  // Colors outside the token set keep their look until the screen moves to StatusBadge tones.
  return (
    <View accessible accessibilityLabel={label} style={[legacy.status, { backgroundColor: bg }]}>
      <View style={[legacy.statusDot, { backgroundColor: tint }]} />
      <Text numberOfLines={1} style={[legacy.statusText, { color: tint }]}>
        {label}
      </Text>
    </View>
  );
}

export function ConfirmSheet({
  visible,
  title,
  children,
  confirmTitle,
  onConfirm,
  onCancel,
  danger = false,
  confirmDisabled = false,
}: {
  visible: boolean;
  title: string;
  children: React.ReactNode;
  confirmTitle: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  confirmDisabled?: boolean;
}) {
  const wide = useWindowDimensions().width >= 700;
  const confirm = (
    <KitButton
      title={confirmTitle}
      variant={danger ? 'danger' : 'primary'}
      disabled={confirmDisabled}
      onPress={onConfirm}
      style={wide ? legacy.flexButton : undefined}
    />
  );
  const cancel = (
    <KitButton
      title="Abbrechen"
      variant="secondary"
      onPress={onCancel}
      style={wide ? legacy.flexButton : undefined}
    />
  );
  return (
    <Sheet
      visible={visible}
      onClose={onCancel}
      title={title}
      footer={
        wide ? (
          <View style={legacy.sheetActionsRow}>
            {cancel}
            {confirm}
          </View>
        ) : (
          <>
            {confirm}
            {cancel}
          </>
        )
      }
    >
      {children}
    </Sheet>
  );
}

export function useServiceLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  return { ...serviceLayout(width, height, fontScale), narrow: width < 360 * Math.max(1, fontScale) };
}

/** Calm brand header for the start view. No photos, no all-caps kicker. */
export function WelcomeBanner() {
  return (
    <View style={legacy.welcome}>
      <GastrOneBrand size={32} />
      <View style={legacy.welcomeText}>
        <Txt variant="largeTitle" accessibilityRole="header">
          Bereit für den Service?
        </Txt>
        <Txt variant="body" tone="secondary">
          Tische öffnen, Bestellungen aufnehmen und an Küche und Bar senden.
        </Txt>
      </View>
    </View>
  );
}

type ShellProps = {
  title: string;
  eyebrow?: string;
  back?: Href;
  /** Spoken name of the back button, e.g. "Zurück zu Tische". */
  backLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  active?: string;
  navigation?: boolean;
  titleAside?: React.ReactNode;
  wide?: boolean;
  side?: React.ReactNode;
  sideFooter?: React.ReactNode;
  hideTitle?: boolean;
  /** Optional second row in the terracotta header, also shown on short screens. */
  brandDetail?: React.ReactNode;
  /** Stays fixed under the title while the content scrolls (search, filters). */
  pinned?: React.ReactNode;
  /** Small title and tight spacing for working views (tables, tasks, one table). */
  dense?: boolean;
};

export function Shell({
  title,
  eyebrow,
  back,
  backLabel = 'Zurück',
  children,
  footer,
  active = 'tables',
  navigation = true,
  titleAside,
  wide,
  side,
  sideFooter,
  hideTitle,
  brandDetail,
  pinned,
  dense = false,
}: ShellProps) {
  const { session, now } = useDemo(),
    ready = !!session && operatorValid(session);
  const status = session ? currentWork(session)?.status : undefined;
  const photos = usePhotos();
  const layout = useServiceLayout();
  const narrowPilot = !!pilot && layout.narrow;
  const split = layout.expanded && !!side;
  const compact = layout.short;
  const container = {
    width: '100%' as const,
    alignSelf: 'center' as const,
    maxWidth: wide || split ? layout.maxWidth : 660,
  };
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);
  const [sideFooterHeight, setSideFooterHeight] = useState(0);
  const [navHeight, setNavHeight] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > 2;
    if (next !== scrolled) setScrolled(next);
  };
  const measure = (set: (value: number) => void) => (event: LayoutChangeEvent) =>
    set(event.nativeEvent.layout.height);

  const showNav = !!navigation && !!ready;
  const showFooter = !!footer && !split;
  const showSideFooter = !!split && !!sideFooter;
  // Bottom safe area: the nav pads it; without nav the lowest bar or the scroll content does.
  const bottomSafe = showNav ? 0 : insets.bottom;
  useToastInset(
    Math.max(showFooter ? footerHeight : 0, showSideFooter ? sideFooterHeight : 0) +
      (showNav ? navHeight : 0),
  );

  // The same three areas for everyone, the owner included. Shift and administration have no tab of
  // their own: both are opened from the profile, so "Profil" stays highlighted there.
  const navItems = !showNav
    ? []
    : ([
        { id: 'tables', title: 'Tische', href: '/tables', icon: 'tables', service: true },
        { id: 'tasks', title: 'Aufgaben', href: '/tasks', icon: 'tasks', service: true },
        { id: 'profile', title: 'Profil', href: '/profile', icon: 'user', service: false },
      ] as const);

  const titleRow = hideTitle ? null : (
    <View style={[s.totalRow, legacy.titleRow]}>
      {!!back && (
        <IconButton
          icon="chevron-left"
          accessibilityLabel={backLabel}
          iconColor={c.teal}
          onPress={() => router.replace(back)}
          style={legacy.backButton}
        />
      )}
      <View style={[s.pageHeading, legacy.flex]}>
        {!!eyebrow && <Text style={s.caption}>{eyebrow}</Text>}
        <Text accessibilityRole="header" style={back || dense ? legacy.titleSmall : s.title}>
          {title}
        </Text>
      </View>
      {titleAside}
    </View>
  );

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right']}>
      <View style={[legacy.header, { paddingTop: insets.top }]}>
        {!compact && (
          <View
            style={[
              s.brandbar,
              { paddingHorizontal: layout.edge, maxWidth: layout.maxWidth },
              scrolled && !pinned ? legacy.brandbarScrolled : null,
            ]}
          >
            {ready ? (
              // Keep room for the venue name and training status on small phones.
              <View style={legacy.brandRow}>
                {narrowPilot ? null : <GastrOneMark size={28} inverse />}
                <Txt variant="headline" tone="onAccent" numberOfLines={narrowPilot ? 2 : 1} style={legacy.shrink}>
                  {pilot?.name ?? 'Ufer & Tisch'}
                </Txt>
                {/* Only the exception is shown: being on duty is the normal state here. */}
                {status === 'paused' ? (
                  <StatusBadge size="sm" tone="attention" label="Pause" style={legacy.noShrink} />
                ) : null}
              </View>
            ) : (
              <View style={legacy.brandRow}>
                <GastrOneBrand inverse />
              </View>
            )}
            <StatusBadge label={pilot ? 'Training' : 'Demo'} size={narrowPilot ? 'sm' : 'md'}
              style={narrowPilot ? legacy.noShrink : undefined} />
            {ready ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`Profil von ${session!.operator!.name} öffnen`}
                onPress={() => router.push('/profile')}
                style={legacy.avatarButton}
                focusStyle={legacy.headerFocus}
              >
                <Avatar
                  name={session!.operator!.name}
                  size={36}
                  colorKey={session!.operator!.staffProfileId}
                  photoUri={photos.person(session!.operator!.staffProfileId)}
                  style={legacy.headerAvatar}
                />
              </PressableScale>
            ) : (
              <IconButton
                icon="help"
                accessibilityLabel="Hilfe öffnen"
                variant="brand"
                onPress={() => router.push('/help')}
              />
            )}
          </View>
        )}
        {brandDetail ? (
          <View style={[legacy.brandDetail, { paddingHorizontal: layout.edge, maxWidth: layout.maxWidth }]}>
            {brandDetail}
          </View>
        ) : null}
      </View>
      <KeyboardAvoidingView
        style={[s.app, { maxWidth: layout.maxWidth }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={legacy.columns}>
          <View style={legacy.mainColumn}>
            {pinned ? (
              <View style={legacy.pinnedBar}>
                <View style={[container, legacy.pinnedInner, { paddingHorizontal: layout.edge }]}>
                  {titleRow}
                  {pinned}
                </View>
              </View>
            ) : null}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              onScroll={onScroll}
              scrollEventThrottle={32}
              contentContainerStyle={[
                s.scroll,
                dense ? legacy.denseScroll : null,
                container,
                { paddingHorizontal: layout.edge, paddingBottom: space.xxl + (showFooter ? 0 : bottomSafe) },
              ]}
            >
              {pinned ? null : titleRow}
              {!!ready && !!session && active !== 'shift' && activePeriod(session)?.status === 'ended' && (
                <Notice>Betriebliche Schicht beendet. Arbeitsende und offene Aufgaben prüfen.</Notice>
              )}
              {!!ready && !!session && active !== 'shift' && periodReminder(session, now?.() ?? new Date().toISOString()) && (
                <View style={legacy.reminder}>
                  <Notice>Sollende erreicht. Offene Tische und Aufräumaufgaben prüfen.</Notice>
                  <Button
                    secondary
                    title="Schicht und Aufgaben prüfen"
                    onPress={() => router.replace('/shift')}
                  />
                </View>
              )}
              {children}
            </ScrollView>
            {showFooter ? (
              <View
                onLayout={measure(setFooterHeight)}
                style={[
                  s.footer,
                  compact && legacy.footerCompact,
                  { paddingBottom: (compact ? 6 : space.sm) + bottomSafe },
                ]}
              >
                <View style={[container, legacy.footerInner]}>{footer}</View>
              </View>
            ) : null}
          </View>
          {!!split && (
            <View style={[s.sidebar, { width: layout.sidebar }]}>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[
                  s.sidebarBody,
                  dense ? legacy.denseSide : null,
                  { paddingBottom: space.xl + (showSideFooter ? 0 : bottomSafe) },
                ]}
              >
                {side}
              </ScrollView>
              {!!sideFooter && (
                <View
                  onLayout={measure(setSideFooterHeight)}
                  style={[s.footer, { paddingBottom: space.sm + bottomSafe }]}
                >
                  {sideFooter}
                </View>
              )}
            </View>
          )}
        </View>
        {showNav ? (
          <TabBar
            onLayout={measure(setNavHeight)}
            safeArea
            activeKey={active === 'shift' || active === 'administration' ? 'profile' : active}
            onSelect={key => {
              const item = navItems.find(entry => entry.id === key);
              if (item) router.replace(item.href);
            }}
            items={navItems.map(item => {
              const disabled = item.service && !canServe(session);
              return {
                key: item.id,
                label: item.title,
                icon: item.icon,
                disabled,
                accessibilityLabel: disabled ? `${item.title}, aktive Schicht erforderlich` : item.title,
              };
            })}
          />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Legacy style names, now pointing at the guideline tokens and type scale. */
export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.canvas },
  app: { flex: 1, width: '100%', alignSelf: 'center', backgroundColor: color.canvas },
  sidebar: {
    backgroundColor: color.surface,
    borderLeftWidth: hairlineWidth,
    borderLeftColor: color.hairline,
    boxShadow: '-12px 0 32px -24px rgba(63,41,34,0.18)',
  },
  sidebarBody: { flexGrow: 1, padding: space.lg, gap: space.md },
  welcome: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: hairlineWidth,
    borderColor: color.hairline,
    padding: space.lg,
    gap: space.xs,
  },
  welcomeLabel: { ...typography.callout, fontWeight: '600', color: color.inkSecondary },
  welcomeTitle: { ...typography.title, color: color.ink },
  welcomeCopy: { ...typography.callout, color: color.inkSecondary },
  brandbar: {
    width: '100%',
    alignSelf: 'center',
    minHeight: 52,
    paddingVertical: space.xs,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: hairlineWidth,
    borderBottomColor: 'transparent',
  },
  brand: { fontSize: 19, lineHeight: 24, fontWeight: '700', color: color.ink, letterSpacing: -0.3 },
  headerCaption: { ...typography.caption, color: color.inkSecondary },
  demoBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.inkSecondary },
  demoText: { ...typography.caption, fontWeight: '600', color: color.inkSecondary },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  scroll: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
    gap: space.md,
    flexGrow: 1,
  },
  pageHeading: { gap: space.xxs },
  title: { ...typography.largeTitle, color: color.ink },
  body: { ...typography.body, color: color.ink },
  caption: { ...typography.callout, color: color.inkSecondary },
  label: { ...typography.callout, fontWeight: '600', color: color.inkSecondary },
  section: {
    paddingTop: space.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    columnGap: space.sm,
    rowGap: space.xxs,
  },
  sectionTitle: { ...typography.title, flexShrink: 1, color: color.ink },
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
    ...elevation.resting,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    minHeight: 52,
    backgroundColor: color.surface,
  },
  rowIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...typography.headline, color: color.ink },
  value: { ...typography.headline, color: color.ink, fontVariant: ['tabular-nums'] },
  button: {
    minWidth: 44,
    minHeight: 56,
    flexDirection: 'row',
    gap: space.xs,
    backgroundColor: color.accent,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  secondary: { backgroundColor: color.accentSoft },
  buttonText: { ...typography.headline, color: color.onAccent, textAlign: 'center', flexShrink: 1 },
  focus: focusRing,
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.sm + 2,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairlineStrong,
    borderRadius: radius.md,
  },
  input: { ...typography.body, flex: 1, minWidth: 0, minHeight: 48, color: color.ink, paddingHorizontal: 0 },
  chip: {
    minWidth: 44,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md - 2,
    borderRadius: radius.full,
    borderWidth: hairlineWidth,
    borderColor: color.hairlineStrong,
    backgroundColor: color.surface,
  },
  chipActive: { backgroundColor: color.accentSoft, borderColor: color.accent },
  chipText: { ...typography.callout, fontWeight: '600', color: color.ink },
  segment: {
    padding: 3,
    borderRadius: radius.md,
    flexDirection: 'row',
    backgroundColor: color.surfaceSunken,
  },
  segmentItem: {
    flex: 1,
    minWidth: 44,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: radius.md - 3,
  },
  segmentActive: { backgroundColor: color.surface },
  segmentText: { ...typography.callout, color: color.inkSecondary },
  notice: {
    flexDirection: 'row',
    gap: space.sm,
    backgroundColor: color.accentSoft,
    borderRadius: radius.md,
    padding: space.sm,
  },
  noticeText: { ...typography.callout, flex: 1, color: color.accentPressed },
  check: {
    width: 24,
    height: 24,
    borderRadius: radius.sm - 1,
    borderWidth: 1.5,
    borderColor: color.inkTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    flexDirection: 'row',
    flexShrink: 1,
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.sm,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  footer: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    backgroundColor: color.surface,
    gap: space.xs,
    ...elevation.bar,
  },
  nav: {
    flexDirection: 'row',
    backgroundColor: color.surface,
    borderTopWidth: hairlineWidth,
    borderTopColor: color.hairline,
    paddingHorizontal: space.xs,
    paddingTop: space.xxs,
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, gap: 2 },
  navIcon: { width: 44, height: 28, alignItems: 'center', justifyContent: 'center' },
  navText: { ...typography.caption, color: color.inkSecondary },
  back: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { ...typography.body, color: color.accent },
  amount: { ...typography.largeTitle, color: color.ink, fontVariant: ['tabular-nums'] },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: color.scrim },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '90%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    backgroundColor: color.surface,
  },
  sheetHandle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.hairline,
    alignSelf: 'center',
    marginBottom: space.md,
  },
  sheetTitle: { ...typography.title, color: color.ink },
});

const legacy = StyleSheet.create({
  header: { backgroundColor: color.brand },
  headerFocus: { outlineColor: color.highlight },
  headerAvatar: { backgroundColor: color.highlight },
  brandDetail: { width: '100%', alignSelf: 'center', paddingBottom: space.sm, paddingTop: space.xxs },
  pinnedBar: {
    backgroundColor: color.canvas,
    borderBottomWidth: hairlineWidth,
    borderBottomColor: color.hairline,
  },
  brandbarScrolled: { borderBottomColor: color.hairline },
  pinnedInner: { paddingTop: space.md, paddingBottom: space.sm, gap: space.sm },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  noShrink: { flexShrink: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  moneyInput: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  // Room for the chips' resting shadow inside the horizontal scroller (which clips).
  chips: { gap: space.xs, paddingVertical: 6, paddingHorizontal: 2 },
  chipScroller: { flexGrow: 0, marginVertical: -4, marginHorizontal: -2 },
  rowSeparator: {
    position: 'absolute',
    top: -hairlineWidth,
    left: space.md,
    right: 0,
    height: hairlineWidth,
    backgroundColor: color.hairline,
    zIndex: 1,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 1,
    gap: 6,
    minHeight: 24,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { ...typography.caption, fontWeight: '600', flexShrink: 1 },
  flexButton: { flex: 1 },
  sheetActionsRow: { flexDirection: 'row', gap: space.sm },
  welcome: { gap: space.lg, paddingVertical: space.xs },
  welcomeText: { gap: space.xs },
  brandRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  avatarButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  columns: { flex: 1, minHeight: 0, flexDirection: 'row' },
  mainColumn: { flex: 1, minWidth: 0 },
  titleRow: { alignItems: 'center', gap: space.xs },
  backButton: { marginLeft: -10 },
  titleSmall: { ...typography.title, color: color.ink },
  reminder: { gap: space.xs },
  denseScroll: { paddingTop: space.xxs, gap: space.xs },
  denseSide: { padding: space.sm, gap: space.xs },
  footerCompact: { paddingTop: 6 },
  footerInner: { gap: space.xs },
});

/** Fill the last row with empty cells so filtered results retain their original width. */
export function ServiceGrid({ columns, children }: { columns: number; children: React.ReactNode }) {
  const tiles = React.Children.toArray(children);
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: Math.ceil(tiles.length / columns) }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row', gap: 12 }}>
          {Array.from({ length: columns }, (_, column) => (
            <View key={column} style={{ flex: 1, minWidth: 0 }}>
              {tiles[row * columns + column]}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
