#!/usr/bin/env bash
# Läuft nur beim Bauen auf GitHub, im Ordner apps/expo-pos nach „expo prebuild“: eigener Schlüsselbund, Profil, feste Signierung.
set -euo pipefail
[ "${CI:-}" = true ] || { echo 'Nur für GitHub gedacht.' >&2; exit 1; }
umask 077
bund="$RUNNER_TEMP/kasse.keychain-db"
bundpass=$(openssl rand -hex 24)
printf '%s' "$P12" | base64 --decode > "$RUNNER_TEMP/kasse.p12"
printf '%s' "$PROFIL" | base64 --decode > "$RUNNER_TEMP/kasse.mobileprovision"
security create-keychain -p "$bundpass" "$bund"
security set-keychain-settings -lut 7200 "$bund"
security unlock-keychain -p "$bundpass" "$bund"
security import "$RUNNER_TEMP/kasse.p12" -k "$bund" -P "$P12_PASSWORT" -T /usr/bin/codesign -T /usr/bin/security >/dev/null
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$bundpass" "$bund" >/dev/null
security list-keychains -d user -s "$bund" $(security list-keychains -d user | tr -d '"')
identitaet=$(security find-identity -v -p codesigning "$bund" | sed -nE 's/.*"(.+)"$/\1/p' | head -1)
[ -n "$identitaet" ] || { echo '::error::Das Zertifikat ist nicht nutzbar.'; exit 1; }

security cms -D -i "$RUNNER_TEMP/kasse.mobileprovision" > "$RUNNER_TEMP/profil.plist"
lies() { /usr/libexec/PlistBuddy -c "Print :$1" "$RUNNER_TEMP/profil.plist"; }
uuid=$(lies UUID); team=$(lies TeamIdentifier:0); name=$(lies Name)
for ordner in "$HOME/Library/MobileDevice/Provisioning Profiles" "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"; do
  mkdir -p "$ordner"; cp "$RUNNER_TEMP/kasse.mobileprovision" "$ordner/$uuid.mobileprovision"
done

projekt=$(ls -d ios/*.xcodeproj | grep -v Pods | head -1)
schema=$(basename "$projekt" .xcodeproj)
echo "SCHEMA=$schema" >> "$GITHUB_ENV"
kennung=$(node -p 'require("./app.json").expo.ios.bundleIdentifier')
# Nur das App-Ziel bekommt Profil und Zertifikat. Bausteine werden beim Einbetten signiert, Ressourcenpakete gar nicht.
cat > "$RUNNER_TEMP/signatur.rb" <<'R'
require 'xcodeproj'
projekt, identitaet, team, profil = ARGV
app = Xcodeproj::Project.open(projekt)
app.targets.select { |t| t.product_type == 'com.apple.product-type.application' }.each do |t|
  t.build_configurations.each do |c|
    c.build_settings.merge!('CODE_SIGN_STYLE' => 'Manual', 'DEVELOPMENT_TEAM' => team, 'CODE_SIGN_IDENTITY' => identitaet,
      'CODE_SIGN_IDENTITY[sdk=iphoneos*]' => identitaet, 'PROVISIONING_PROFILE_SPECIFIER' => profil)
  end
end
app.save
pods = Xcodeproj::Project.open('ios/Pods/Pods.xcodeproj')
pods.targets.each do |t|
  next unless t.respond_to?(:product_type) && t.product_type == 'com.apple.product-type.bundle'
  t.build_configurations.each { |c| c.build_settings['CODE_SIGNING_ALLOWED'] = 'NO' }
end
pods.save
R
ruby -e 'require "xcodeproj"' 2>/dev/null && ruby "$RUNNER_TEMP/signatur.rb" "$projekt" "$identitaet" "$team" "$name" || {
  gem install --user-install xcodeproj --no-document >/dev/null
  ruby "$RUNNER_TEMP/signatur.rb" "$projekt" "$identitaet" "$team" "$name"
}

python3 - "$RUNNER_TEMP/export.plist" "$team" "$kennung" "$name" <<'Y'
import plistlib, sys
ziel, team, kennung, profil = sys.argv[1:]
with open(ziel, 'wb') as f:
    plistlib.dump({'method': 'app-store-connect', 'destination': 'export', 'signingStyle': 'manual', 'teamID': team,
                   'signingCertificate': 'Apple Distribution', 'provisioningProfiles': {kennung: profil},
                   'manageAppVersionAndBuildNumber': False, 'uploadSymbols': True}, f)
Y
echo "Signatur eingerichtet, Schema $schema"
