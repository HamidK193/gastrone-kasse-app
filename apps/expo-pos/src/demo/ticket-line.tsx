// Presentational bon lines shared by the table view and the ordering view. No model access:
// callers pass names, cents and callbacks. Money stays integer cents end to end.
// Set like a printed bill: a fixed quantity column, the name, options below it in a quieter line,
// the amount right-aligned in tabular figures; time and author stay small.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Amount,
  color,
  Divider,
  formatCents,
  Icon,
  ListGroup,
  PressableScale,
  pressScale,
  space,
  Stepper,
  Txt,
} from './design/index';
import { orderRow } from './cafe-density';

export interface TicketGroupProps {
  /** "Neu", "Gesendet", "Küche" … */
  title: string;
  /** Sum shown at the end of the title line (cents). Rolls when it changes. */
  amountCents?: number;
  /** Alternative trailing element or text (used when `amountCents` is not set). */
  aside?: React.ReactNode;
  /** One sentence for the bottom of the group (only for what the lines cannot show). */
  footer?: string;
  children: React.ReactNode;
}

/** A titled block of TicketLines with subtle separators. */
export function TicketGroup({ title, amountCents, aside, footer, children }: TicketGroupProps) {
  const trailing =
    amountCents !== undefined ? (
      <Amount cents={amountCents} variant="callout" weight="semibold" tone="secondary" animate />
    ) : (
      aside
    );
  return (
    <ListGroup dense title={title} aside={trailing} footer={footer} separatorInset={QUANTITY_INSET}>
      {children}
    </ListGroup>
  );
}

export interface TicketLineProps {
  name: string;
  /** Options, extras and note in one readable line ("Groß, ohne Eis"). */
  detail?: string;
  /** Line total in cents (integer). */
  cents: number;
  /** Quantity. Shown as "2×" or, for drafts with callbacks, as a stepper. */
  quantity?: number;
  /** Draft only: with both callbacks the line shows a stepper (trash at 1 removes via onDecrement). */
  onIncrement?: () => void;
  onDecrement?: () => void;
  /** Opens the line for editing (options, note). Whole line is tappable when there is no stepper. */
  onPress?: () => void;
  /** `draft` = not yet sent ("Neu"), `sent` = sent to kitchen/bar. */
  state: 'draft' | 'sent';
  /** Short extra info, e.g. the sent time "18:42" or "Küche". */
  meta?: string;
  /** Sent but announced only (later course waiting for its call): meta in attention, no check. */
  waiting?: boolean;
  accessibilityLabel?: string;
  /** Overrides the default hint of a tappable line (sent lines: "nachbuchen"). */
  accessibilityHint?: string;
}

/** Width of the quantity column plus its gap: all names of a block start on one vertical. */
const QUANTITY_WIDTH = 26;
const QUANTITY_INSET = space.sm + QUANTITY_WIDTH + space.xs;

/** One bon line: quantity, name, detail, amount; stepper and edit for drafts. */
export function TicketLine({
  name,
  detail,
  cents,
  quantity,
  onIncrement,
  onDecrement,
  onPress,
  state,
  meta,
  waiting = false,
  accessibilityLabel,
  accessibilityHint,
}: TicketLineProps) {
  const sent = state === 'sent';
  const stepper = !sent && !!onIncrement && !!onDecrement && quantity !== undefined;
  const spoken =
    accessibilityLabel ??
    [
      quantity !== undefined ? `${quantity} mal ${name}` : name,
      detail,
      formatCents(cents).replace('€', 'Euro'),
      sent ? `gesendet${meta ? ` ${meta}` : ''}` : `neu${meta ? `, ${meta}` : ''}`,
    ]
      .filter(Boolean)
      .join(', ');

  const summary = (
    <>
      {stepper ? null : (
        <View style={styles.quantity}>
          {quantity !== undefined ? (
            <Txt variant="callout" weight="semibold" tone="secondary" tabular style={styles.name}>{`${quantity}×`}</Txt>
          ) : null}
        </View>
      )}
      <View style={styles.text}>
        <Txt variant="callout" weight="semibold" style={styles.name}>
          {name}
        </Txt>
        {detail || meta ? (
          <View style={styles.below}>
            {detail ? <Txt variant="caption" tone="secondary" style={styles.small}>{detail}</Txt> : null}
            {meta ? (
              <View style={styles.meta}>
                {sent && !waiting ? <Icon name="check" size={12} color={color.positive} strokeWidth={2.25} /> : null}
                {waiting ? <Icon name="clock" size={12} color={color.attention} strokeWidth={2.25} /> : null}
                <Txt variant="caption" tone={sent && !waiting ? 'secondary' : 'attention'} tabular style={styles.small}>
                  {meta}
                </Txt>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <Amount cents={cents} variant="callout" weight="semibold" animate={stepper} style={styles.amount} />
    </>
  );

  if (stepper) {
    return (
      <View style={[styles.line, styles.editing]}>
        {onPress ? (
          <PressableScale onPress={onPress} scaleTo={pressScale.tile} accessibilityRole="button"
            accessibilityLabel={`${spoken}, bearbeiten`} style={styles.edit}>
            {summary}
          </PressableScale>
        ) : (
          <View accessible accessibilityLabel={spoken} style={styles.edit}>{summary}</View>
        )}
        <Stepper
          size="xs"
          value={quantity}
          min={1}
          removeAtMin
          onIncrement={onIncrement}
          onDecrement={onDecrement}
          accessibilityLabel={`Menge ${name}`}
        />
      </View>
    );
  }

  if (onPress) {
    return (
      <PressableScale
        onPress={onPress}
        scaleTo={pressScale.tile}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={accessibilityHint ?? (sent ? undefined : 'Position bearbeiten')}
        style={({ pressed }) => [styles.line, styles.tappable, pressed ? styles.pressed : null]}
      >
        {summary}
      </PressableScale>
    );
  }

  return (
    <View style={styles.line} accessible accessibilityLabel={spoken}>
      {summary}
    </View>
  );
}

/**
 * Course heading inside a bon block ("Vorspeise", "Hauptgang"), with an optional state badge such as
 * "Wartet auf Abruf". Only used when a block holds more than one course or a course is waiting.
 */
export function CourseHeader({ label, badge }: { label: string; badge?: React.ReactNode }) {
  return (
    <View style={styles.course} accessibilityRole="header">
      <Txt variant="caption" weight="semibold" tone="secondary" style={styles.courseLabel}>
        {label}
      </Txt>
      {badge}
    </View>
  );
}

/**
 * One course of a bon block: heading plus its lines as a single row of the surrounding TicketGroup,
 * so the group's separators fall between courses and the lines keep their own quiet dividers.
 */
export function CourseSection({ label, badge, children }: {
  label: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const rows = React.Children.toArray(children);
  return (
    <View>
      <CourseHeader label={label} badge={badge} />
      {rows.map((row, index) => (
        <React.Fragment key={React.isValidElement(row) && row.key !== null ? row.key : index}>
          {index > 0 ? <Divider inset={QUANTITY_INSET} subtle /> : null}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  course: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.xs,
    paddingTop: 6,
    paddingHorizontal: space.sm,
  },
  courseLabel: { flexShrink: 1, lineHeight: 16 },
  // One line of 28 to 44 pt: options, station and time sit in one small line under the name.
  line: {
    minHeight: orderRow.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: 4,
    paddingHorizontal: space.sm,
  },
  tappable: { minHeight: orderRow.maxHeight },
  // The keys of the stepper are 44 pt each; the tappable text ends before them.
  editing: { minHeight: orderRow.maxHeight, paddingVertical: 0, paddingRight: 2 },
  edit: { flex: 1, minWidth: 0, minHeight: orderRow.maxHeight, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 4 },
  pressed: { backgroundColor: color.surfacePressed },
  quantity: { width: QUANTITY_WIDTH, flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  name: { lineHeight: 18 },
  small: { lineHeight: 16 },
  below: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  amount: { flexShrink: 0, textAlign: 'right' },
});
