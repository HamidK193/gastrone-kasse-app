// Design kit gallery for visual QA at phone and tablet width. Not linked from the app and
// independent of the demo session. Open the route /kit directly.
import React, { useState } from 'react';
import { Redirect } from 'expo-router';
import { pilot } from '../demo/pilot';
import { StyleSheet, View } from 'react-native';
import {
  Amount,
  AnimatedNumber,
  Avatar,
  Banner,
  Button,
  Card,
  category,
  categoryHue,
  categoryHues,
  Checkbox,
  Chip,
  color,
  Divider,
  elevation,
  EmptyState,
  EnterItem,
  Field,
  Icon,
  IconButton,
  iconPaths,
  innerRadius,
  ListGroup,
  ListRow,
  PinPad,
  radius,
  Radio,
  Screen,
  Segmented,
  Sheet,
  Shimmer,
  space,
  Stagger,
  StatusBadge,
  Stepper,
  SuccessCheck,
  SuccessMoment,
  TabBar,
  Tile,
  Txt,
  useLayoutMetrics,
  useToast,
} from '../demo/design/index';
import type { IconName, Tint } from '../demo/design/index';
import { TicketGroup, TicketLine } from '../demo/ticket-line';

// WCAG contrast of two opaque hex colours, for the palette table.
function luminance(hex: string) {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return ((x + 0.05) / (y + 0.05)).toFixed(1).replace('.', ',');
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.block}>
      <Txt variant="title" accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </View>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return <View style={styles.wrap}>{children}</View>;
}

function Pair({ name, fg, bg }: { name: string; fg: string; bg: string }) {
  return (
    <View style={[styles.pair, { backgroundColor: bg }]}>
      <Txt variant="headline" color={fg}>
        {name}
      </Txt>
      <Txt variant="caption" color={fg} tabular>
        {`${fg} auf ${bg}, ${contrast(fg, bg)} : 1`}
      </Txt>
    </View>
  );
}

const products: { name: string; group: string; cents: number }[] = [
  { name: 'Hauslimonade', group: 'Getränke', cents: 490 },
  { name: 'Cappuccino', group: 'Kaffee', cents: 390 },
  { name: 'Pasta al Limone', group: 'Küche', cents: 1690 },
  { name: 'Burrata', group: 'Vorspeisen', cents: 1150 },
  { name: 'Zitronenkuchen', group: 'Desserts', cents: 450 },
  { name: 'Grauburgunder', group: 'Wein', cents: 690 },
];

const tables: { number: number; state: string; tint?: Tint; cents?: number; muted?: boolean }[] = [
  { number: 1, state: 'Bestellt', tint: 'accent', cents: 2180 },
  { number: 2, state: 'Frei', muted: true },
  { number: 4, state: 'Servierbereit', tint: 'positive', cents: 1810 },
  { number: 8, state: 'Wartet', tint: 'attention', cents: 3990 },
  { number: 12, state: 'Rechnung', tint: 'critical', cents: 5420 },
  { number: 15, state: 'Belegt', tint: 'neutral', cents: 0 },
];

export default function KitGallery() {
  return pilot ? <Redirect href="/" /> : <Gallery />;
}

function Gallery() {
  const toast = useToast();
  const { wide } = useLayoutMetrics();
  const [area, setArea] = useState('Restaurant');
  const [chip, setChip] = useState('Alle');
  const [quantity, setQuantity] = useState(2);
  const [lineQuantity, setLineQuantity] = useState(1);
  const [total, setTotal] = useState(2370);
  const [checked, setChecked] = useState(true);
  const [radio, setRadio] = useState('bar');
  const [name, setName] = useState('');
  const [search, setSearch] = useState('Lim');
  const [sheet, setSheet] = useState(false);
  const [doneSheet, setDoneSheet] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [checkKey, setCheckKey] = useState(0);
  const [staggerKey, setStaggerKey] = useState(0);
  const [selectedTable, setSelectedTable] = useState(8);
  const [tab, setTab] = useState<'tables' | 'tasks' | 'profile'>('tables');

  const icons = Object.keys(iconPaths) as IconName[];
  const columns = wide ? 3 : 2;
  const cell = { width: `${100 / columns}%` as const, padding: space.xs / 2 };

  return (
    <Screen
      title="Baukasten"
      subtitle="Fassung 2, alle Bausteine in ihren Zuständen"
      badge={<StatusBadge label="Demo" />}
      headerRight={<IconButton icon="settings" accessibilityLabel="Einstellungen" variant="secondary" />}
      headerAccessory={
        <Segmented options={['Restaurant', 'Terrasse', 'Theke']} value={area} onChange={setArea} />
      }
      footer={
        <Button
          title="Bestellung senden"
          icon="send"
          badge={3}
          onPress={() => toast.show({ title: 'Gesendet', detail: 'An Küche und Bar' })}
        />
      }
      side={
        <View style={styles.block}>
          <View style={styles.totalRow}>
            <Txt variant="headline" tone="secondary">
              Summe
            </Txt>
            <Amount cents={total} variant="figure" rounded animate />
          </View>
          <TicketGroup title="Neu" amountCents={1180 * lineQuantity + 700}>
            <TicketLine
              name="Hauslimonade"
              detail="Groß, Ingwer"
              cents={590 * 2 * lineQuantity}
              quantity={2 * lineQuantity}
              state="draft"
              onIncrement={() => setLineQuantity(q => q + 1)}
              onDecrement={() => setLineQuantity(q => Math.max(1, q - 1))}
              onPress={() => setSheet(true)}
            />
            <TicketLine name="Pasta al Limone" cents={700} quantity={1} state="draft" />
          </TicketGroup>
          <TicketGroup title="Gesendet" amountCents={990}>
            <TicketLine name="Espresso" cents={290} quantity={1} state="sent" meta="18:42" />
            <TicketLine name="Garten-Bowl" detail="Ohne Hummus" cents={700} quantity={1} state="sent" />
          </TicketGroup>
        </View>
      }
      tabBar={
        <TabBar
          activeKey={tab}
          onSelect={setTab}
          items={[
            { key: 'tables', label: 'Tische', icon: 'tables' },
            { key: 'tasks', label: 'Aufgaben', icon: 'tasks', badge: 2 },
            { key: 'profile', label: 'Profil', icon: 'user' },
          ]}
        />
      }
    >
      <Block title="Farben">
        <View style={styles.swatches}>
          {(
            [
              ['canvas', color.canvas],
              ['surface', color.surface],
              ['sunken', color.surfaceSunken],
              ['brand', color.brand],
              ['accent', color.accent],
              ['accentSoft', color.accentSoft],
            ] as const
          ).map(([label, value]) => (
            <View key={label} style={styles.swatchCell}>
              <View style={[styles.swatch, { backgroundColor: value }]} />
              <Txt variant="caption" weight="semibold">
                {label}
              </Txt>
              <Txt variant="caption" tone="secondary" tabular>
                {value}
              </Txt>
            </View>
          ))}
        </View>
        <View style={styles.pairs}>
          <Pair name="Text" fg={color.ink} bg={color.canvas} />
          <Pair name="Nebentext" fg={color.inkSecondary} bg={color.canvas} />
          <Pair name="Nebentext eingelassen" fg={color.inkSecondary} bg={color.surfaceSunken} />
          <Pair name="Tertiär, nur groß" fg={color.inkTertiary} bg={color.surface} />
          <Pair name="Hauptaktion" fg={color.onAccent} bg={color.accent} />
          <Pair name="Auswahl" fg={color.accentText} bg={color.accentSoft} />
          <Pair name="Marke" fg={color.onAccent} bg={color.brand} />
          <Pair name="Positiv" fg={color.positiveText} bg={color.positiveSoft} />
          <Pair name="Achtung" fg={color.attentionText} bg={color.attentionSoft} />
          <Pair name="Kritisch" fg={color.criticalText} bg={color.criticalSoft} />
        </View>
      </Block>

      <Block title="Kategorien">
        <Txt variant="callout" tone="secondary">
          {`Küche → ${categoryHue('Küche')}, Bar → ${categoryHue('Bar')}, Service → ${categoryHue('Service')}`}
        </Txt>
        <View style={styles.grid}>
          {categoryHues.map(hue => (
            <View key={hue} style={cell}>
              <Tile tint={hue} padding="sm" minHeight={88}>
                <View style={styles.hueHead}>
                  <View style={[styles.hueDot, { backgroundColor: category[hue].strong }]} />
                  <Txt variant="headline" color={category[hue].text}>
                    {hue}
                  </Txt>
                </View>
                <Txt variant="caption" color={category[hue].text} tabular>
                  {`Text ${contrast(category[hue].text, category[hue].fill)} : 1`}
                </Txt>
                <Txt variant="caption" color={category[hue].text} tabular>
                  {`Marke ${contrast(category[hue].strong, category[hue].fill)} : 1`}
                </Txt>
              </Tile>
            </View>
          ))}
        </View>
      </Block>

      <Block title="Tiefe und Radien">
        <View style={styles.levels}>
          {(['flat', 'resting', 'raised', 'floating', 'pressed'] as const).map(level => (
            <View
              key={level}
              style={[
                styles.level,
                level === 'flat' ? styles.levelFlat : null,
                elevation[level],
              ]}
            >
              <Txt variant="callout" weight="semibold">
                {level}
              </Txt>
            </View>
          ))}
        </View>
        <View style={styles.nestOuter}>
          <View style={styles.nestInner}>
            <Txt variant="callout" weight="semibold" color={color.accentText}>
              {`Außen ${radius.lg}, Abstand 12, innen ${innerRadius(radius.lg, 12)}`}
            </Txt>
          </View>
        </View>
      </Block>

      <Block title="Schrift">
        <Txt variant="display" tabular rounded>
          18:42
        </Txt>
        <Txt variant="largeTitle">Große Überschrift</Txt>
        <Txt variant="title">Abschnitt</Txt>
        <Txt variant="figure" tabular rounded>
          12
        </Txt>
        <Txt variant="headline">Zeilentitel</Txt>
        <Txt variant="body">Fließtext für Eingaben und Beschreibungen.</Txt>
        <Txt variant="callout" tone="secondary">
          Nebenangabe in Sekundärfarbe
        </Txt>
        <Txt variant="caption" tone="secondary">
          Fußnote, Zeitstempel
        </Txt>
        <Wrap>
          <Amount cents={2370} variant="title" />
          <Amount cents={123456} />
          <Amount cents={-250} tone="critical" />
          <Amount cents={0} tone="secondary" />
        </Wrap>
      </Block>

      <Block title="Rollende Zahlen">
        <Card>
          <View style={styles.totalRow}>
            <Txt variant="headline" tone="secondary">
              Offen
            </Txt>
            <Amount cents={total} variant="largeTitle" rounded animate />
          </View>
          <Wrap>
            <Button title="+ 4,90 €" size="sm" variant="secondary" onPress={() => setTotal(t => t + 490)} />
            <Button title="− 2,90 €" size="sm" variant="secondary" onPress={() => setTotal(t => t - 290)} />
            <Button title="+ 100 €" size="sm" variant="secondary" onPress={() => setTotal(t => t + 10000)} />
            <AnimatedNumber value={quantity} variant="figure" rounded format={v => `${v}×`} />
          </Wrap>
        </Card>
      </Block>

      <Block title="Knöpfe">
        <Wrap>
          <Button title="Hauptaktion" onPress={() => undefined} />
          <Button title="Zweitaktion" variant="secondary" onPress={() => undefined} />
          <Button title="Leise" variant="quiet" onPress={() => undefined} />
          <Button title="Löschen" variant="danger" icon="trash" onPress={() => undefined} />
        </Wrap>
        <Wrap>
          <Button title="Mittel" size="md" icon="plus" onPress={() => undefined} />
          <Button title="Klein" size="sm" variant="secondary" onPress={() => undefined} />
          <Button title="Verwerfen" size="sm" variant="secondary" destructive onPress={() => undefined} />
          <Button title="Weiter" size="md" variant="quiet" icon="chevron-right" iconPosition="trailing" />
        </Wrap>
        <Wrap>
          <Button
            title={loading ? 'Speichert' : 'Laden auslösen'}
            loading={loading}
            onPress={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1600);
            }}
          />
          <Button title="Deaktiviert" disabled />
          <Button title="Senden" badge={12} size="md" />
        </Wrap>
        <Wrap>
          <IconButton icon="plus" variant="primary" accessibilityLabel="Hinzufügen" />
          <IconButton icon="pencil" variant="secondary" accessibilityLabel="Bearbeiten" />
          <IconButton icon="more" accessibilityLabel="Mehr" />
          <IconButton icon="bell" accessibilityLabel="Hinweise" badge={4} variant="secondary" />
          <IconButton icon="filter" accessibilityLabel="Filter" selected />
          <IconButton icon="trash" variant="danger" size="lg" accessibilityLabel="Löschen" />
          <IconButton icon="x" size="sm" accessibilityLabel="Schließen" />
          <IconButton icon="lock" accessibilityLabel="Gesperrt" disabled />
        </Wrap>
      </Block>

      <Block title="Kacheln">
        <View style={styles.grid}>
          {products.map(product => {
            const hue = categoryHue(product.group);
            return (
              <View key={product.name} style={cell}>
                <Tile
                  tint={hue}
                  minHeight={104}
                  onPress={() => setQuantity(q => q + 1)}
                  accessibilityLabel={`${product.name}, ${product.group}`}
                >
                  {({ colors }) => (
                    <View style={styles.tileBody}>
                      <Txt variant="headline" color={colors.text} numberOfLines={2}>
                        {product.name}
                      </Txt>
                      <View style={styles.tileFoot}>
                        <Txt variant="caption" color={colors.text}>
                          {product.group}
                        </Txt>
                        <Amount cents={product.cents} variant="callout" color={colors.text} />
                      </View>
                    </View>
                  )}
                </Tile>
              </View>
            );
          })}
        </View>
        <View style={styles.grid}>
          {tables.map(table => (
            <View key={table.number} style={cell}>
              <Tile
                tint={table.tint}
                muted={table.muted}
                selected={selectedTable === table.number}
                minHeight={116}
                onPress={() => setSelectedTable(table.number)}
                accessibilityLabel={`Tisch ${table.number}, ${table.state}`}
              >
                {({ colors }) => (
                  <View style={styles.tileBody}>
                    <View style={styles.tableHead}>
                      <Txt
                        variant="figure"
                        tabular
                        rounded
                        color={table.muted ? color.inkSecondary : colors.text}
                      >
                        {table.number}
                      </Txt>
                      {table.cents ? (
                        <Amount cents={table.cents} variant="callout" color={colors.text} />
                      ) : null}
                    </View>
                    <StatusBadge
                      label={table.state}
                      size="sm"
                      tone={table.tint && !(table.tint in category) ? (table.tint as never) : 'neutral'}
                      onTint={!table.muted}
                    />
                  </View>
                )}
              </Tile>
            </View>
          ))}
        </View>
        <Wrap>
          <Card style={styles.card} onPress={() => undefined} accessibilityLabel="Karte drückbar">
            <Txt variant="headline">Karte</Txt>
            <Txt variant="callout" tone="secondary">
              Drückbar, ruhend.
            </Txt>
          </Card>
          <Card style={styles.card} selected onPress={() => undefined} accessibilityLabel="Karte gewählt">
            <Txt variant="headline">Gewählt</Txt>
            <Txt variant="callout" tone="secondary">
              Ring außen.
            </Txt>
          </Card>
        </Wrap>
      </Block>

      <Block title="Auswahl">
        <View style={styles.chipRow}>
          {['Alle', 'Getränke', 'Kaffee', 'Küche', 'Desserts'].map(value => (
            <Chip
              key={value}
              label={value}
              hue={value === 'Alle' ? undefined : categoryHue(value)}
              selected={chip === value}
              count={value === 'Alle' ? 7 : undefined}
              onPress={() => setChip(value)}
            />
          ))}
          <Chip label="Inaktiv" disabled />
        </View>
        <Wrap>
          <Stepper
            value={quantity}
            min={0}
            max={99}
            onIncrement={() => setQuantity(q => q + 1)}
            onDecrement={() => setQuantity(q => q - 1)}
            accessibilityLabel="Menge"
          />
          <Stepper
            size="sm"
            value={lineQuantity}
            min={1}
            removeAtMin
            onIncrement={() => setLineQuantity(q => q + 1)}
            onDecrement={() => setLineQuantity(q => Math.max(1, q - 1))}
            accessibilityLabel="Menge klein"
          />
        </Wrap>
        <Checkbox
          checked={checked}
          onChange={setChecked}
          label="Rechnung getrennt"
          description="Je Gast ein Beleg"
        />
        <Checkbox checked={false} onChange={() => undefined} label="Deaktiviert" disabled />
        <Radio selected={radio === 'bar'} onSelect={() => setRadio('bar')} label="Bar" />
        <Radio selected={radio === 'kitchen'} onSelect={() => setRadio('kitchen')} label="Küche" />
      </Block>

      <Block title="Eingaben">
        <Field
          label="Name der Aufgabe"
          value={name}
          onChangeText={setName}
          placeholder="Zum Beispiel Gläser polieren"
        />
        <Field
          label="Notiz"
          value="Ohne Nüsse"
          onChangeText={() => undefined}
          hint="Erscheint auf dem Küchenbon."
        />
        <Field
          label="Betrag"
          value="12,5"
          onChangeText={() => undefined}
          error="Betrag mit zwei Nachkommastellen eingeben, z. B. 12,50."
          tabular
        />
        <Field label="Artikel suchen" variant="search" value={search} onChangeText={setSearch} />
      </Block>

      <Block title="Listen">
        <ListGroup title="Heute" aside="3 offen" footer="Fußnote nur, wenn die Zeilen es nicht zeigen.">
          <ListRow
            title="Kim Becker"
            subtitle="Service, 17:00 bis 23:00"
            leading={<Avatar name="Kim Becker" />}
            onPress={() => undefined}
          />
          <ListRow
            title="Tisch 8 abräumen"
            icon="tasks"
            trailing={<StatusBadge label="Offen" tone="attention" />}
          />
          <ListRow title="Bar" value="14,20 €" icon="wine" onPress={() => undefined} />
          <ListRow
            title="Druck testen"
            control="checkbox"
            checked={checked}
            onPress={() => setChecked(!checked)}
          />
          <ListRow title="Tisch freigeben" icon="log-out" destructive onPress={() => undefined} />
          <ListRow title="Deaktiviert" disabled onPress={() => undefined} />
        </ListGroup>
      </Block>

      <Block title="Zustände">
        <Wrap>
          <StatusBadge label="Frei" />
          <StatusBadge label="Bestellt" tone="accent" />
          <StatusBadge label="Servierbereit" tone="positive" />
          <StatusBadge label="Entwurf" tone="attention" />
          <StatusBadge label="Fehlt" tone="critical" />
          <StatusBadge label="Gesendet" tone="positive" icon="check" />
          <StatusBadge label="Pause" tone="attention" size="sm" />
        </Wrap>
        <Wrap>
          {['Kim Becker', 'Alex', 'Sam Roth', 'Mira Yilmaz', 'Dana Ost', 'Jo'].map(person => (
            <Avatar key={person} name={person} />
          ))}
          <Avatar name="Kim Becker" size={56} status="positive" />
          <Avatar name="Sam Roth" size={32} />
        </Wrap>
        <Banner>Neue Startbestellungen sind Beispiele.</Banner>
        <Banner tone="positive" title="Plan veröffentlicht">
          Das Team sieht die Woche ab jetzt.
        </Banner>
        <Banner tone="attention" action={{ label: 'Schicht prüfen', onPress: () => undefined }}>
          Sollende erreicht. Offene Tische und Aufräumaufgaben prüfen.
        </Banner>
        <Banner tone="critical" onDismiss={() => undefined}>
          Drucker antwortet nicht. Papier prüfen und erneut senden.
        </Banner>
        <Divider />
        <EmptyState
          icon="tasks"
          title="Keine offenen Aufgaben."
          message="Neue Aufgaben erscheinen hier, sobald sie angelegt werden."
          action={{ label: 'Aufgabe anlegen', icon: 'plus', onPress: () => undefined }}
        />
        <Card>
          <View style={styles.skeleton}>
            <Shimmer width={44} height={44} cornerRadius={radius.full} />
            <View style={styles.skeletonText}>
              <Shimmer width="60%" />
              <Shimmer width="35%" height={12} />
            </View>
          </View>
        </Card>
      </Block>

      <Block title="Rückmeldung">
        <Wrap>
          <Button title="Blatt öffnen" variant="secondary" onPress={() => setSheet(true)} />
          <Button title="Erfolg im Blatt" variant="secondary" onPress={() => setDoneSheet(true)} />
          <Button
            title="Toast Erfolg"
            variant="secondary"
            onPress={() => toast.show({ title: 'Gesendet', detail: 'An Küche und Bar' })}
          />
          <Button
            title="Toast Hinweis"
            variant="secondary"
            onPress={() => toast.show({ tone: 'attention', title: 'Pause beginnt' })}
          />
          <Button
            title="Toast Fehler"
            variant="secondary"
            onPress={() =>
              toast.show({
                tone: 'critical',
                title: 'Nicht gesendet',
                detail: 'Verbindung prüfen und erneut senden.',
              })
            }
          />
        </Wrap>
        <Card>
          <SuccessMoment
            title="Bestellung gesendet"
            detail="3 Positionen an Küche und Bar"
            playKey={checkKey}
          />
        </Card>
        <Wrap>
          <SuccessCheck playKey={checkKey} size={48} appearance="soft" accessibilityLabel="Gesendet" />
          <Button
            title="Erfolg erneut"
            size="sm"
            variant="quiet"
            onPress={() => setCheckKey(key => key + 1)}
          />
          <Button
            title="Einstieg erneut"
            size="sm"
            variant="quiet"
            onPress={() => setStaggerKey(key => key + 1)}
          />
        </Wrap>
        <Stagger key={staggerKey} style={styles.staggerList}>
          {['Gläser polieren', 'Tisch 8 abräumen', 'Kasse zählen', 'Terrasse eindecken'].map(task => (
            <Card key={task} padding="sm">
              <Txt variant="headline">{task}</Txt>
            </Card>
          ))}
        </Stagger>
        <EnterItem index={0}>
          <Txt variant="caption" tone="secondary">
            Einzelnes EnterItem
          </Txt>
        </EnterItem>
      </Block>

      <Block title="PIN">
        <Card padding="lg">
          <PinPad
            value={pin}
            onChange={next => {
              setPin(next);
              if (pinError) setPinError(null);
            }}
            onComplete={entered => {
              if (entered === '1111') {
                toast.show({ title: 'Angemeldet' });
              } else {
                setAttempt(count => count + 1);
                setPinError('PIN falsch. Noch 4 Versuche.');
              }
              setPin('');
            }}
            error={pinError}
            errorKey={attempt}
            hint="PIN für Kim (Demo: 1111)"
          />
        </Card>
        <Button
          title="Fehler auslösen"
          variant="quiet"
          size="sm"
          onPress={() => {
            setAttempt(count => count + 1);
            setPinError('PIN falsch. Noch 3 Versuche.');
          }}
        />
      </Block>

      <Block title="Symbole">
        <View style={styles.icons}>
          {icons.map(icon => (
            <View key={icon} style={styles.iconCell}>
              <Icon name={icon} color={color.ink} />
              <Txt variant="caption" tone="secondary" numberOfLines={1}>
                {icon}
              </Txt>
            </View>
          ))}
        </View>
      </Block>

      <Txt variant="caption" tone="secondary">
        {wide ? 'Breites Layout' : 'Schmales Layout'}
      </Txt>

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Position bearbeiten"
        description="Extras, Notiz und Menge."
        footer={
          <>
            <Button title="Änderung übernehmen" onPress={() => setSheet(false)} />
            <Button title="Abbrechen" variant="secondary" onPress={() => setSheet(false)} />
          </>
        }
      >
        <Field label="Notiz" value={name} onChangeText={setName} placeholder="Zum Beispiel ohne Eis" />
        <ListGroup>
          <ListRow title="Groß" control="radio" checked onPress={() => undefined} />
          <ListRow title="Klein" control="radio" checked={false} onPress={() => undefined} />
        </ListGroup>
        <Stepper
          value={quantity}
          min={1}
          onIncrement={() => setQuantity(q => q + 1)}
          onDecrement={() => setQuantity(q => q - 1)}
          accessibilityLabel="Menge"
        />
      </Sheet>
      <Sheet
        visible={doneSheet}
        onClose={() => setDoneSheet(false)}
        footer={<Button title="Zum Tisch" onPress={() => setDoneSheet(false)} />}
      >
        <SuccessMoment title="Bestellung gesendet" detail="3 Positionen an Küche und Bar" />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm, paddingBottom: space.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingVertical: 2 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatchCell: { width: 96, gap: 2 },
  swatch: { height: 56, borderRadius: radius.md, borderCurve: 'continuous', ...elevation.resting },
  pairs: { gap: space.xs },
  pair: {
    gap: 2,
    padding: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    boxShadow: 'inset 0 0 0 1px rgba(63,41,34,0.06)',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs / 2 },
  hueHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  hueDot: { width: 10, height: 10, borderRadius: 5 },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingVertical: space.xs },
  level: {
    width: 104,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
  },
  levelFlat: { backgroundColor: color.surfaceSunken },
  nestOuter: {
    padding: 12,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
    ...elevation.resting,
  },
  nestInner: {
    padding: space.md,
    borderRadius: innerRadius(radius.lg, 12),
    borderCurve: 'continuous',
    backgroundColor: color.accentSoft,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingBottom: space.sm,
  },
  tileBody: { flex: 1, justifyContent: 'space-between', gap: space.xs },
  tileFoot: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.xs },
  tableHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.xs },
  card: { width: 160, gap: space.xxs },
  skeleton: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  skeletonText: { flex: 1, gap: space.xs },
  staggerList: { gap: space.xs },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  iconCell: { width: 96, alignItems: 'center', gap: space.xxs, paddingVertical: space.xs },
});
