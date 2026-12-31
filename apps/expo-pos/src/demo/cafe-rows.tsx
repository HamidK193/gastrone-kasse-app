import React from 'react';
import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native';
import { Button, Icon, PressableScale, Txt, actionShadow, color, elevation, radius, space, type ButtonProps, type IconName } from './design/index';
import { microText, payKey, taskSize, toolRow, type ActionSize, type TaskSize } from './cafe-density';
import { articleSummary } from './shared-order';
import { waitText } from './wait-text';
import type { Product, TicketLine } from '../../../../packages/shift/live';

/** Maße der heutigen Zeile, solange niemand die Größe ändert. */
const standard = taskSize({ width: 390 });

/** Für eine Spalte, in der ein langer Knopf nicht mehr neben den Text passt. */
export const stackedRow = { ...standard, stacked: true, inset: 8 } as TaskSize;

/** Maß eines Knopfs in `rows.keys`. `group`: Er nennt auch die Gruppe. */
export const payKeyStyle = (fontScale = 1, group = false): ViewStyle =>
  ({ width: (group ? payKey.group : payKey.width) * Math.max(1, fontScale), flexGrow: 1, flexShrink: 1, paddingHorizontal: space.xxs });

/** Kompakte Zeile: links Tisch, Inhalt und Wartezeit, rechts oder darunter die Bestätigung. Im Standard höchstens 56 hoch. */
export function CompactRow({ children, below, testID, size = standard, flat = false, keys = false }: {
  children: React.ReactNode; below?: React.ReactNode; testID?: string; size?: TaskSize;
  /** Flach auf getöntem Grund, wenn die Zeile schon auf einer weißen Fläche liegt. */
  flat?: boolean;
  /** Der Betrag über die ganze Breite, darunter zwei Knöpfe nebeneinander. So hoch wie der Inhalt. */
  keys?: boolean;
}) {
  const sides = { paddingLeft: size.left, paddingRight: size.right };
  return (
    <View style={[rows.box, flat ? rows.flat : null]} testID={testID}>
      <View style={keys ? rows.overKeys : [rows.row, { minHeight: size.height }, sides, size.stacked ? [rows.stacked, { paddingBottom: size.inset }] : null]}>{children}</View>
      {below ? <View style={[rows.below, sides]}>{below}</View> : null}
    </View>
  );
}

/** Inhalt neben oder über dem Knopf. */
export const rowBody = (size: TaskSize = standard) => [size.stacked ? rows.tall : rows.body, { paddingVertical: size.inset }];
export const microOf = (size: TaskSize = standard) => [rows.micro, size.micro];

export function PlaceLine({ name, detail, minutes, icon, size = standard }: {
  name: string; detail?: string; minutes?: number; icon?: IconName; size?: TaskSize;
}) {
  const late = minutes !== undefined && minutes >= 10;
  return (
    <View style={rows.place}>
      <Txt variant="callout" weight="semibold" tabular style={[rows.name, size.place]}>{name}
        {detail ? <Txt variant="caption" tone="secondary" tabular style={size.detail}>{` · ${detail}`}</Txt> : null}
      </Txt>
      {minutes !== undefined ? (
        <Txt variant="caption" weight={late ? 'bold' : 'medium'} color={late ? color.attentionText : color.inkSecondary} tabular style={size.detail}>
          {waitText(minutes)}
        </Txt>
      ) : null}
      {icon ? <Icon name={icon} size={16} color={color.inkSecondary} /> : null}
    </View>
  );
}

/**
 * Artikel eines Bons als Text, mit Auswahl in Klammern. Was über `limit` Zeichen hinausgeht, steht als „+3“ am Ende.
 * Ohne Grenze steht jeder Artikel in einer eigenen Zeile, das liest sich aus Abstand leichter.
 */
export function Articles({ lines, products, limit, lead, tone = 'primary', numberOfLines, size = standard }: {
  lines: TicketLine[]; products: Product[]; limit: number; lead?: string; tone?: 'primary' | 'secondary'; numberOfLines?: number; size?: TaskSize;
}) {
  return (
    <Txt variant="caption" tone={tone} tabular numberOfLines={numberOfLines} style={size.articles}>
      {lead ? <Txt variant="caption" weight="semibold" tone={tone} style={size.articles}>{lead + ': '}</Txt> : null}
      {limit === Infinity ? lines.map(line => articleSummary([line], products)).join('\n')
        : articleSummary(lines, products, limit - (lead ? lead.length + 2 : 0))}
    </Txt>
  );
}

/** Knopf einer Zeile oder Karte. Der Baukasten endet bei Schrift 17, darüber wächst die Beschriftung hier mit. */
export function ActionButton({ action, title, icon, variant = 'primary', disabled = false, loading = false, fullWidth, accessibilityLabel, onPress }: {
  action: ActionSize; variant?: 'primary' | 'secondary';
} & Pick<ButtonProps, 'title' | 'icon' | 'disabled' | 'loading' | 'fullWidth' | 'accessibilityLabel' | 'onPress'>) {
  const { label } = action;
  if (!label) return <Button {...{ title, icon, variant, disabled, loading, fullWidth, accessibilityLabel, onPress }} size={action.size} />;
  const blocked = disabled && !loading;
  const primary = variant === 'primary';
  const ink = blocked ? color.inkTertiary : primary ? color.onAccent : color.ink;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} disabled={disabled || loading}
      accessibilityState={{ disabled: disabled || loading, busy: loading }} haptic={primary ? 'tap' : 'none'} onPress={onPress}
      style={({ pressed }) => [rows.action, { minHeight: action.height }, fullWidth ? rows.full : null,
        blocked ? rows.blocked : primary ? [rows.primary, pressed ? rows.primaryPressed : null] : [rows.secondary, pressed ? rows.secondaryPressed : null]]}>
      {loading ? <ActivityIndicator color={ink} /> : icon ? <Icon name={icon} size={label.fontSize} color={ink} /> : null}
      <Txt variant="headline" align="center" color={ink} style={[rows.label, label]}>{title}</Txt>
    </PressableScale>
  );
}

export const rows = StyleSheet.create({
  box: { flexGrow: 1, borderRadius: radius.sm + 2, borderCurve: 'continuous', backgroundColor: color.surface, ...elevation.resting },
  flat: { borderRadius: radius.md, backgroundColor: color.canvas, boxShadow: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: space.xxs },
  below: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, minHeight: toolRow },
  body: { flex: 1, minWidth: 0, minHeight: toolRow, justifyContent: 'center', paddingVertical: 2, borderRadius: radius.sm },
  tall: { flexGrow: 1, minHeight: toolRow, borderRadius: radius.sm },
  place: { flexDirection: 'row', alignItems: 'center', columnGap: space.xs },
  name: { flex: 1, minWidth: 0 },
  overKeys: { gap: space.xs, padding: space.xs },
  // Bündig mit dem Text der Karten darunter.
  sum: { paddingHorizontal: space.xxs },
  keys: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: payKey.gap, rowGap: space.xs },
  // Am Handy neben dem Betrag. Passt das nicht, stehen beide Knöpfe darunter und füllen die Zeile.
  keysBeside: { flexGrow: 1, flexShrink: 1, paddingVertical: space.xxs, paddingLeft: space.xxs },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.xs },
  micro: microText,
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.lg, borderRadius: radius.md, borderCurve: 'continuous' },
  full: { alignSelf: 'stretch' },
  label: { flexShrink: 1 },
  primary: { backgroundColor: color.accent, ...actionShadow.accent },
  primaryPressed: { backgroundColor: color.accentPressed, ...actionShadow.pressed },
  secondary: { backgroundColor: color.surface, ...elevation.resting },
  secondaryPressed: { backgroundColor: color.surfacePressed, ...elevation.pressed },
  blocked: { backgroundColor: color.surfaceSunken },
});
