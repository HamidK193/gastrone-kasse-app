// Läuft nur beim Bauen auf GitHub, im Ordner apps/expo-pos: setzt Build-Nummer, Update-Kanal und die Adresse des Kassendienstes.
import { readFileSync, writeFileSync } from 'node:fs';

const platform = process.argv[2];
const { NUMMER = '', KASSE_ORIGIN = '' } = process.env;
if (!/^[1-9]\d{0,5}$/.test(NUMMER)) throw new Error('Die Build-Nummer fehlt oder ist ungültig.');
if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(KASSE_ORIGIN)) throw new Error('KASSE_ORIGIN fehlt oder ist keine https-Adresse.');

const app = JSON.parse(readFileSync('app.json', 'utf8'));
if (platform === 'ios') app.expo.ios.buildNumber = NUMMER;
else if (platform === 'android') app.expo.android.versionCode = Number(NUMMER);
else throw new Error('Aufruf: vorbereiten.mjs ios|android');
// Den Kanal setzt sonst EAS beim Bauen. Ohne ihn bekäme die App keine Updates.
app.expo.updates.requestHeaders = { 'expo-channel-name': 'production' };
writeFileSync('app.json', JSON.stringify(app, null, 2) + '\n');

const file = 'src/demo/cafe-transport.ts';
const source = readFileSync(file, 'utf8');
if (source.split('https://kasse.invalid').length !== 2) throw new Error('Platzhalter für die Adresse fehlt.');
writeFileSync(file, source.replace('https://kasse.invalid', KASSE_ORIGIN));
console.log(`${platform}: Nummer ${NUMMER}, Kanal production`);
