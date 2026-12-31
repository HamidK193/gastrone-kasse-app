// Route `/tasks`: open work grouped by activity, done work folded away, new manual task in a sheet.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { appProfiles, placeName, roomTables, visibleTasks } from './model';
import { allowedAssignee, openTasks } from './tasks-model';
import { TaskList } from './task-actions';
import { ProductionBoard } from './production-board-screen';
import { berlinClock } from './time';
import {
  Banner,
  Button,
  CheckboxMark,
  Chip,
  EmptyState,
  Field,
  Icon,
  ListGroup,
  ListRow,
  Radio,
  Segmented,
  Sheet,
  space,
  Txt,
  color,
  useToast,
} from './design/index';
import { toolRow } from './cafe-density';
import { Shell } from './ui';

export function TasksScreen() {
  const { session } = useDemo();
  const [creating, setCreating] = useState(false);
  const [section, setSection] = useState<'Service' | 'Küche' | 'Bar'>('Service');
  const [showDone, setShowDone] = useState(false);
  const open = openTasks(session!);
  const done = visibleTasks(session!).filter(t => t.status === 'done');

  return (
    <Shell
      dense
      title="Aufgaben"
      active="tasks"
      titleAside={
        section === 'Service' ? <Button title="Neue Aufgabe" icon="plus" variant="secondary" size="sm" onPress={() => setCreating(true)} /> : undefined
      }
    >
      <View style={styles.tools}>
        <Segmented size="sm" options={['Service', 'Küche', 'Bar']} value={section} onChange={setSection} accessibilityLabel="Aufgabenbereich" />
      </View>
      {section !== 'Service' ? (
        <ProductionBoard key={section} station={section} />
      ) : (
        <>
          <TaskList grouped />
          {open.length ? null : (
            <EmptyState
              icon="check-circle"
              title="Alles erledigt."
              message="Servieren, Abservieren und Reinigen erscheinen hier, sobald sie anfallen."
            />
          )}
          {done.length ? (
            <ListGroup>
              <ListRow
                dense
                title="Erledigt"
                value={String(done.length)}
                trailing={
                  <Icon name={showDone ? 'chevron-up' : 'chevron-down'} size={20} color={color.inkSecondary} />
                }
                accessibilityLabel={`Erledigt, ${done.length}, ${showDone ? 'ausgeklappt' : 'eingeklappt'}`}
                onPress={() => setShowDone(!showDone)}
              />
              {showDone
                ? done.map(t => (
                    <ListRow
                      dense
                      key={t.id}
                      title={t.title}
                      leading={<CheckboxMark checked />}
                      subtitle={[
                        `${t.completionDisposition === 'obsolete' ? 'Entfallen' : 'Erledigt'} von ${
                          t.completedBy?.name ?? 'unbekannt'
                        }`,
                        t.completionReason ? `Grund: ${t.completionReason}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      value={t.completedAt ? berlinClock(t.completedAt) : undefined}
                    />
                  ))
                : null}
            </ListGroup>
          ) : null}
          <NewTaskSheet visible={creating} onClose={() => setCreating(false)} />
        </>
      )}
    </Shell>
  );
}

function NewTaskSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { session, act } = useDemo();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [tableId, setTableId] = useState<number | null>(null);
  const [responsibleId, setResponsibleId] = useState('');
  const [error, setError] = useState('');
  const operator = session!.operator!;
  const others = appProfiles(session!).filter(
    p => allowedAssignee(session!, p.id) && p.id !== operator.staffProfileId,
  );

  const reset = () => {
    setTitle('');
    setTableId(null);
    setResponsibleId('');
    setError('');
  };
  const close = () => {
    reset();
    onClose();
  };
  const create = () => {
    const table = tableId !== null ? session!.tables.find(t => t.id === tableId) : undefined;
    try {
      act({
        type: 'createTask',
        title,
        ...(table
          ? {
              tableId: table.id,
              expectedTableVersion: table.version,
              expectedVisitId: table.status === 'free' ? undefined : table.visitId,
            }
          : {}),
        ...(responsibleId ? { responsibleId } : {}),
        key: `manual:${session!.id}:${session!.next}`,
      });
      close();
      toast.show({ tone: 'positive', title: 'Aufgabe angelegt' });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Neue Aufgabe"
      footer={<Button title="Aufgabe anlegen" icon="plus" onPress={create} />}
    >
      <View style={styles.form}>
        <Field
          label="Aufgabe"
          value={title}
          onChangeText={value => {
            setTitle(value);
            setError('');
          }}
          placeholder="Zum Beispiel Gläser polieren"
          hint="2 bis 80 Zeichen"
          maxLength={80}
        />
        <View style={styles.block}>
          <Txt variant="headline">Tisch</Txt>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityRole="radiogroup"
            accessibilityLabel="Tisch"
            style={styles.chipRow}
        contentContainerStyle={styles.chips}
          >
            <Chip label="Ohne Tisch" selected={tableId === null} onPress={() => setTableId(null)} />
            {roomTables(session!).map(t => (
              <Chip
                key={t.id}
                label={placeName(t)}
                selected={tableId === t.id}
                onPress={() => setTableId(t.id)}
              />
            ))}
          </ScrollView>
        </View>
        <View style={styles.block} accessibilityRole="radiogroup" accessibilityLabel="Zuständig">
          <Txt variant="headline">Zuständig</Txt>
          <Radio label={`${operator.name} (ich)`} selected={!responsibleId} onSelect={() => setResponsibleId('')} />
          {others.map(p => (
            <Radio
              key={p.id}
              label={p.displayName}
              selected={responsibleId === p.id}
              onSelect={() => setResponsibleId(p.id)}
            />
          ))}
        </View>
        {error ? <Banner tone="critical">{error}</Banner> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tools: { minHeight: toolRow, justifyContent: 'center' },
  form: { gap: space.xl },
  block: { gap: space.xs },
  chips: { gap: space.xs, paddingVertical: space.xxs },
  chipRow: { flexGrow: 0, flexShrink: 0 },
});
