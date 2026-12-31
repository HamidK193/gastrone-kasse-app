// The bon of the ordering view: "Neu" (editable drafts) and "Gesendet". Shared by the permanent
// side panel on wide screens and the review sheet on phones. Pure presentation over the model's
// one-unit-per-entry drafts: identical own units appear as one line with a quantity stepper.
// Lines are grouped by course as soon as more than one course is involved; a sent line can be
// tapped to book one more portion ("nachbuchen", a new draft; the sent line stays untouched).
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Amount, Banner, Button, space, StatusBadge, Txt } from './design/index';
import { courseLabels } from './courses';
import type { Session, Unit } from './model';
import { total } from './model';
import {
  byCourse,
  DraftLine,
  draftLines,
  positions,
  SentLine,
  sentLines,
  spokenCents,
  unitOptions,
} from './order-units';
import { CourseSection, TicketGroup, TicketLine } from './ticket-line';
import { berlinClock } from './time';

export interface OrderPanelProps {
  session: Session;
  drafts: Unit[];
  sent: Unit[];
  /** Model message of the last rejected action (version conflict, foreign draft, …). */
  error: string;
  onDismissError: () => void;
  onIncrement: (line: DraftLine) => void;
  onDecrement: (line: DraftLine) => void;
  onEdit: (line: DraftLine) => void;
  /** Tap on a sent line: one more portion as a new draft. Omitted = sent lines are read-only. */
  onRebook?: (line: SentLine) => void;
  /** Shown when drafts of another person are part of this order. */
  returnLabel: string;
  onOpenTable: () => void;
}

/** Course sections only when they tell something: several courses, or one waiting for its call. */
function grouped<T extends { units: Unit[] }>(
  lines: T[],
  render: (line: T) => React.ReactElement,
  badge?: (lines: T[]) => React.ReactNode,
) {
  const groups = byCourse(lines);
  const waiting = badge ? groups.some(group => !!badge(group.lines)) : false;
  if (groups.length < 2 && !waiting) return lines.map(render);
  return groups.map(group => (
    <CourseSection key={group.course} label={courseLabels[group.course]} badge={badge?.(group.lines)}>
      {group.lines.map(render)}
    </CourseSection>
  ));
}

export function OrderPanel(props: OrderPanelProps) {
  const { session, drafts, sent, error, onDismissError, onOpenTable } = props;
  const { onIncrement, onDecrement, onEdit, onRebook } = props;
  const operatorId = session.operator!.staffProfileId;
  const lines = draftLines(drafts, operatorId);
  const foreignAuthors = [...new Set(lines.filter(l => !l.own).map(l => l.units[0].author?.name ?? 'Service'))];
  const sentGroups = sentLines(session, sent);

  const draftLine = (line: DraftLine) => {
    const unit = line.units[0];
    const editable = line.own && !!unit.productId;
    return (
      <TicketLine
        key={line.key}
        name={unit.name}
        detail={unitOptions(unit) || undefined}
        cents={total(line.units)}
        quantity={line.units.length}
        state="draft"
        meta={line.own ? undefined : `Von ${unit.author?.name ?? 'Service'}`}
        onIncrement={editable ? () => onIncrement(line) : undefined}
        onDecrement={editable ? () => onDecrement(line) : undefined}
        onPress={editable ? () => onEdit(line) : undefined}
      />
    );
  };
  const sentLine = (line: SentLine) => {
    const unit = line.units[0];
    const rebook = onRebook && unit.productId ? () => onRebook(line) : undefined;
    return (
      <TicketLine
        key={line.key}
        name={unit.name}
        detail={unitOptions(unit) || undefined}
        cents={total(line.units)}
        quantity={line.units.length}
        state="sent"
        waiting={line.held}
        meta={line.held ? 'Angekündigt' : line.at ? berlinClock(line.at) : undefined}
        onPress={rebook}
        accessibilityHint={rebook ? 'Bucht eine weitere Portion als neue Position nach.' : undefined}
      />
    );
  };
  const waitingBadge = (group: SentLine[]) =>
    group.some(line => line.held) ? <StatusBadge label="Wartet auf Abruf" tone="attention" size="sm" /> : null;

  return (
    <View style={styles.panel}>
      {error ? (
        <Banner tone="critical" title="Nicht ausgeführt" onDismiss={onDismissError}>{error}</Banner>
      ) : null}
      {foreignAuthors.length ? (
        <Banner tone="attention" title={`Entwurf von ${foreignAuthors.join(' und ')}`}
          action={{ label: props.returnLabel, onPress: onOpenTable }}>
          Übernimm den Entwurf. Danach sendest du alles zusammen.
        </Banner>
      ) : null}
      <TicketGroup title="Neu" amountCents={drafts.length ? total(drafts) : undefined}>
        {lines.length ? grouped(lines, draftLine) : (
          <View style={styles.empty}>
            <Txt variant="callout" tone="secondary">Noch nichts ausgewählt</Txt>
          </View>
        )}
      </TicketGroup>
      {sentGroups.length ? (
        <TicketGroup
          title="Gesendet"
          amountCents={total(sent)}
          footer={onRebook ? 'Tipp auf eine Position bucht sie nach.' : undefined}
        >
          {grouped(sentGroups, sentLine, waitingBadge)}
        </TicketGroup>
      ) : null}
    </View>
  );
}

/** Sum line plus the one primary action "Bestellung senden". */
export function SendOrderFooter({ count, cents, onSend, blocked, returnLabel, onOpenTable }: {
  count: number;
  cents: number;
  onSend: () => void;
  /** Drafts of another person: sending needs the takeover at the table. */
  blocked: boolean;
  returnLabel: string;
  onOpenTable: () => void;
}) {
  if (blocked) {
    return <Button title={returnLabel} icon="arrow-left" fullWidth onPress={onOpenTable} />;
  }
  return (
    <>
      <View style={styles.sum} accessible accessibilityLabel={`${positions(count)}, ${spokenCents(cents)}`}>
        <Txt variant="callout" tone="secondary" tabular>{positions(count)}</Txt>
        <Amount cents={cents} variant="title" rounded animate />
      </View>
      <Button
        title="Bestellung senden"
        size="md"
        icon="send"
        badge={count}
        haptic="none"
        fullWidth
        accessibilityLabel={`Bestellung senden, ${positions(count)}, ${spokenCents(cents)}`}
        onPress={onSend}
      />
    </>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.sm },
  empty: { paddingVertical: space.sm, paddingHorizontal: space.sm },
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
});
