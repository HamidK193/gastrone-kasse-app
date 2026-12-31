// Einstellungen „Mitarbeiter“: Personen, Rollen, PINs und das Passwort für die Anmeldung am Gerät.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StaffRole } from '../../../../packages/owner/settings';
import { byName } from '../../../../packages/shift/sort';
import { berlinMoment, editDraft, findPerson, fixed, leads, needsConfirm, pinName, roleOptions, type PersonDraft } from './cafe-people';
import { roles } from './cafe-protocol';
import { PasswordField, PinField } from './cafe-secret';
import { useWay, type WayClient } from './cafe-way';
import { SplitPage, WayBar, WayButtons, WayLoading, WayNotes, type PageProps } from './cafe-way-view';
import { Button, Field, ListGroup, ListRow, Sheet, Txt, space } from './design/index';

export type PeopleWay = WayClient<'mitarbeiter', PersonDraft>;
const count = (people: number) => people === 1 ? '1 Person' : `${people} Personen`;

function RoleList({ role, disabled, choose }: { role: StaffRole; disabled: boolean; choose: (role: StaffRole) => void }) {
  return (
    <ListGroup dense title="Rolle">
      {roleOptions.map(option => (
        <ListRow key={option.role} dense control="radio" title={roles[option.role]} subtitle={option.can} checked={option.role === role} disabled={disabled}
          onPress={() => choose(option.role)} />
      ))}
    </ListGroup>
  );
}

/** `self`: Kennung der angemeldeten Person. */
export function PeoplePage({ page, client, self }: { page: PageProps; client: PeopleWay; self?: string }) {
  const { online, leave, finish } = page;
  const { state, draft, saving, failure, doubt } = useWay(client);
  const disabled = !client.free || !!doubt;
  const change = (patch: Partial<PersonDraft>) => client.change(patch);
  const close = () => leave(() => {});
  const person = draft ? findPerson(state, draft) : undefined;
  /** PIN und Entfernen fragt ein Blatt über der Person ab. Schließt es, steht sie wieder da. */
  const asking = draft && (draft.kind === 'pin' || draft.kind === 'unpin' || draft.kind === 'remove') ? draft : undefined;
  const back = () => client.edit(person ? editDraft(person) : null);
  const begin = (next: PersonDraft) => leave(() => client.edit(next));
  const notes = <WayNotes client={client} online={online} finish={finish} />;
  const confirm = draft && needsConfirm(state, draft) ? (
    <PinField label="Deine PIN zur Bestätigung" value={draft.confirm} disabled={disabled} change={text => change({ confirm: text })} />
  ) : null;

  function form() {
    if (!state || !draft) return undefined;
    const bar = asking ? undefined : <WayBar client={client} online={online} finish={finish} />;
    if (draft.kind === 'password') return {
      key: 'passwort', title: 'Passwort des Betriebs', close, saving, bar,
      body: (
        <>
          {notes}
          <PasswordField label="Neues Passwort" value={draft.password} hint="Mindestens 12 Zeichen. Angemeldete Geräte bleiben angemeldet." disabled={disabled}
            change={password => change({ password })} />
          <PasswordField label="Neues Passwort wiederholen" value={draft.again} disabled={disabled} change={again => change({ again })} />
          {confirm}
        </>
      ),
    };
    if (draft.kind === 'create') return {
      key: 'neu', title: 'Neue Person', close, saving, bar,
      body: (
        <>
          {notes}
          <Field label="Name" value={draft.name} maxLength={48} autoFocus autoCorrect={false} autoComplete="off" disabled={disabled} onChangeText={name => change({ name })} />
          <RoleList role={draft.role} disabled={disabled} choose={role => change({ role })} />
          <PinField label={leads(draft.role) ? 'PIN' : 'PIN, wenn gewünscht'} value={draft.pin} disabled={disabled} change={pin => change({ pin })} />
          {confirm}
        </>
      ),
    };
    const shown = draft.kind === 'edit' ? draft : person;
    const bound = person && fixed(state, person, self);
    return {
      key: draft.id, title: person?.name ?? 'Entfernte Person', close, saving, bar,
      body: (
        <>
          {asking ? null : notes}
          {shown ? (
            <>
              <Field label="Name" value={shown.name} maxLength={48} autoCorrect={false} autoComplete="off" disabled={disabled} onChangeText={name => change({ name })} />
              {bound ? <ListGroup dense><ListRow dense title="Rolle" subtitle={bound} value={roles[shown.role]} /></ListGroup>
                : <RoleList role={shown.role} disabled={disabled} choose={role => change({ role })} />}
            </>
          ) : null}
          {asking ? null : client.changes.length ? confirm : null}
          {person ? (
            <ListGroup dense>
              <ListRow dense icon="key" title={person.pin === 'eigene' ? 'Neue PIN setzen' : 'PIN setzen'} value={pinName[person.pin]} disabled={disabled}
                onPress={() => begin({ kind: 'pin', id: person.id, pin: '', confirm: '' })} />
              {person.pin === 'eigene' && !leads(person.role) ? (
                <ListRow dense icon="unlock" title="PIN entfernen" chevron={false} disabled={disabled} onPress={() => begin({ kind: 'unpin', id: person.id, confirm: '' })} />
              ) : null}
              {bound ? null : (
                <ListRow dense icon="trash" destructive title="Person entfernen" chevron={false} disabled={disabled}
                  onPress={() => begin({ kind: 'remove', id: person.id, confirm: '' })} />
              )}
            </ListGroup>
          ) : null}
        </>
      ),
    };
  }

  const people = [...state?.people ?? []].sort(byName);
  const login = state?.login;
  return (
    <>
      <SplitPage page={page} title="Mitarbeiter" form={form()} tools={state ? (
        <View style={styles.tools}>
          <Txt variant="caption" tone="secondary" tabular style={styles.fill}>{count(people.length)}</Txt>
          <Button title="Neue Person" icon="plus" size="xs" disabled={disabled} onPress={() => begin({ kind: 'create', name: '', role: 'service', pin: '', confirm: '' })} />
        </View>
      ) : undefined}>
        {draft ? null : notes}
        {state ? (
          <>
            <ListGroup dense>
              {people.map(row => (
                <ListRow key={row.id} dense title={row.id === self ? `${row.name} (du)` : row.name} subtitle={roles[row.role]} value={pinName[row.pin]} disabled={doubt ? false : disabled}
                  onPress={() => { if (!draft || !('id' in draft) || draft.id !== row.id) begin(editDraft(row)); }} />
              ))}
            </ListGroup>
            <ListGroup dense title="Anmeldung am Gerät">
              <ListRow dense title="Benutzername" value={login!.username} />
              <ListRow dense icon="lock" title="Passwort ändern" subtitle={login!.passwordChangedAt ? `Zuletzt am ${berlinMoment(login!.passwordChangedAt)}` : 'Seit der Einrichtung unverändert'}
                disabled={disabled} onPress={() => begin({ kind: 'password', password: '', again: '', confirm: '' })} />
            </ListGroup>
          </>
        ) : <WayLoading failed={!!failure} />}
      </SplitPage>
      {asking && person ? (
        <Sheet visible dismissible={!saving} onClose={back}
          title={asking.kind === 'pin' ? `Neue PIN für ${person.name}` : asking.kind === 'unpin' ? `PIN von ${person.name} entfernen?` : `${person.name} entfernen?`}
          description={asking.kind === 'pin' ? undefined : asking.kind === 'unpin' ? 'Die Anmeldung fragt danach keine PIN mehr ab.' : 'Alte Bestellungen und Belege behalten den Namen.'}
          footer={doubt ? undefined : (
            <WayButtons client={client} online={online} finish={finish} cancel={back} destructive={asking.kind !== 'pin'}
              title={asking.kind === 'pin' ? 'PIN speichern' : asking.kind === 'unpin' ? 'PIN entfernen' : 'Entfernen'} />
          )}>
          {notes}
          {asking.kind === 'pin' ? <PinField label="Neue PIN" value={asking.pin} disabled={disabled} change={pin => change({ pin })} /> : null}
          {confirm}
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  fill: { flex: 1, minWidth: 0 },
});
