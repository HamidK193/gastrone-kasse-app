// "Theke": orders for walk-in guests at the counter, without a table. The tile at the start of the
// Theke area opens this sheet; a name is optional, without it the order is numbered ("Theke 3").
// Ordering, sending to kitchen and bar and courses then work exactly like at a table.
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDemo } from './context';
import { nextCounterNumber } from './model';
import { Banner, Button, color, Field, Icon, radius, Sheet, space, Tile, Txt } from './design/index';
import { microText, serviceTile } from './cafe-density';

export function NewCounterTile({ onPress }: { onPress: () => void }) {
  return (
    <Tile
      muted
      cornerRadius={radius.sm + 2}
      minHeight={serviceTile.height}
      onPress={onPress}
      accessibilityLabel="Neue Thekenbestellung"
      accessibilityHint="Bestellung ohne Tisch beginnen"
      style={styles.tile}
    >
      <Icon name="plus" size={18} color={color.accent} />
      <View>
        <Txt variant="caption" weight="semibold" style={styles.tileTitle}>Neue Bestellung</Txt>
        <Txt variant="caption" tone="secondary" style={microText}>Ohne Tisch</Txt>
      </View>
    </Tile>
  );
}

export function OpenCounterSheet({
  visible,
  onClose,
  onOpened,
}: {
  visible: boolean;
  onClose: () => void;
  /** Called with the new counter order and its party. */
  onOpened: (tableId: number, partyId: string) => void;
}) {
  const { session, act } = useDemo();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  // One sheet opening creates at most one counter order, even on a double tap.
  const busy = useRef(false);
  useEffect(() => {
    if (visible) busy.current = false;
  }, [visible]);
  const number = nextCounterNumber(session!);
  const close = () => {
    setName('');
    setError('');
    busy.current = false;
    onClose();
  };
  const start = () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = act({
        type: 'openCounter',
        name: name.trim() || undefined,
        key: `counter:${session!.id}:${number}`,
      });
      const created = result.tables.find(t => t.counter?.number === number);
      setName('');
      setError('');
      if (created) onOpened(created.id, created.parties[0].id);
    } catch (e) {
      busy.current = false;
      setError((e as Error).message);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Thekenbestellung"
      description={`Für Gäste an der Theke. Ohne Namen heißt sie Theke ${number}.`}
      footer={<Button title="Bestellung beginnen" icon="plus" onPress={start} />}
    >
      <Field
        label="Name (optional)"
        value={name}
        onChangeText={value => {
          setName(value);
          setError('');
        }}
        placeholder={`Theke ${number}`}
        maxLength={24}
        autoCapitalize="words"
        returnKeyType="go"
        onSubmitEditing={start}
      />
      {error ? <Banner tone="critical">{error}</Banner> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, justifyContent: 'space-between', gap: 2, paddingVertical: 6, paddingHorizontal: space.xs },
  tileTitle: { lineHeight: 16, letterSpacing: -0.1 },
});
