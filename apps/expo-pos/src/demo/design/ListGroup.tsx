import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Divider } from './Divider';
import { useOnSurface } from './surface';
import { Txt } from './Text';
import { color, elevation, radius, space } from './tokens';

export interface ListGroupProps {
  /** Section title above the block (title style, no caps). */
  title?: string;
  /** Element at the end of the title line: a short text, an Amount or a quiet Button. */
  aside?: React.ReactNode;
  /** Note below the block. Only for what the rows cannot show. */
  footer?: string;
  /** Rows. Hairline separators are inserted between children automatically. */
  children: React.ReactNode;
  /** Separator left inset. Default 16 (aligned with row text). Use 60 for rows with a leading icon. */
  separatorInset?: number;
  /** Smaller title (17pt) and spacing, for sheets with several short groups. */
  dense?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Block of rows on a white surface with resting elevation and calm inset separators. */
export function ListGroup({
  title,
  aside,
  footer,
  children,
  separatorInset = space.md,
  dense = false,
  style,
}: ListGroupProps) {
  // toArray drops null, undefined and booleans, so conditional rows need no separator handling.
  const flat = useOnSurface();
  const rows = React.Children.toArray(children);
  return (
    <View style={[styles.wrap, style]}>
      {title || aside ? (
        <View style={[styles.header, dense ? styles.denseHeader : null]}>
          {title ? (
            <Txt variant={dense ? 'headline' : 'title'} accessibilityRole="header" style={styles.title}>
              {title}
            </Txt>
          ) : (
            <View style={styles.title} />
          )}
          {typeof aside === 'string' ? (
            <Txt variant="callout" tone="secondary">
              {aside}
            </Txt>
          ) : (
            aside
          )}
        </View>
      ) : null}
      {/* Shadow on the outer layer, clipping on the inner one: pressed rows keep the round corners
          and the shadow is never clipped. */}
      <View style={[styles.block, flat ? styles.flat : null]}>
        <View style={[styles.clip, flat ? styles.flatClip : null]}>
          {rows.map((row, index) => (
            <React.Fragment key={React.isValidElement(row) && row.key !== null ? row.key : index}>
              {index > 0 ? <Divider inset={separatorInset} subtle /> : null}
              {row}
            </React.Fragment>
          ))}
        </View>
      </View>
      {footer ? (
        <Txt variant="caption" tone="secondary" style={styles.footer}>
          {footer}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingTop: space.sm,
    paddingHorizontal: 4,
  },
  denseHeader: { paddingTop: 0 },
  title: { flexShrink: 1 },
  block: {
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
    ...elevation.resting,
  },
  flat: { borderRadius: radius.md, backgroundColor: color.canvas, boxShadow: 'none' },
  flatClip: { borderRadius: radius.md },
  clip: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden' },
  footer: { paddingHorizontal: space.md, paddingTop: 2 },
});
