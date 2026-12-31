#!/usr/bin/env bash
# Läuft nur beim Bauen auf GitHub: prüft das fertige Paket und legt es verschlüsselt ab.
set -euo pipefail
paket=$(ls "$RUNNER_TEMP"/paket/*.ipa)
rm -rf "$RUNNER_TEMP/inhalt"; mkdir "$RUNNER_TEMP/inhalt"
unzip -q "$paket" -d "$RUNNER_TEMP/inhalt"
app=$(ls -d "$RUNNER_TEMP"/inhalt/Payload/*.app)
soll() { [ "$2" = "$3" ] || { echo "::error::$1 ist „$2“ statt „$3“."; exit 1; }; }
lies() { /usr/libexec/PlistBuddy -c "Print :$2" "$app/$1"; }
soll 'Build-Nummer' "$(lies Info.plist CFBundleVersion)" "$NUMMER"
soll 'Version' "$(lies Info.plist CFBundleShortVersionString)" "$(node -p 'require("./app.json").expo.version')"
soll 'Kennung' "$(lies Info.plist CFBundleIdentifier)" "$(node -p 'require("./app.json").expo.ios.bundleIdentifier')"
soll 'Laufzeit' "$(lies Expo.plist EXUpdatesRuntimeVersion)" "$(node -p 'require("./app.json").expo.runtimeVersion')"
soll 'Update-Adresse' "$(lies Expo.plist EXUpdatesURL)" "$(node -p 'require("./app.json").expo.updates.url')"
soll 'Update-Kanal' "$(lies Expo.plist EXUpdatesRequestHeaders:expo-channel-name)" production
LC_ALL=C grep -aqF "$KASSE_ORIGIN" "$app/main.jsbundle" || { echo '::error::Die Adresse des Kassendienstes fehlt im Paket.'; exit 1; }
! LC_ALL=C grep -aqF 'kasse.invalid' "$app/main.jsbundle" || { echo '::error::Der Platzhalter steht noch im Paket.'; exit 1; }
codesign --verify --deep --strict "$app"
openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:PAKET_PASSWORT -in "$paket" -out "$RUNNER_TEMP/kasse.ipa.enc"
rm -rf "$RUNNER_TEMP/inhalt"
echo "Geprüft: Build $NUMMER, $(du -h "$paket" | cut -f1)"
