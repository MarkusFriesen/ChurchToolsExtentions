#!/bin/bash
# Builds "Songs Hub.app" and the .dmg from the folder that hub/build/assemble.mjs has put together, on a Mac with the
# processor the app is for.
#   hub/macos/build.sh <folder> <version> <output folder>
# With APPLE_SIGNING_IDENTITY (and its certificate in the keychain) it signs with it, and with APPLE_ID, APPLE_TEAM_ID and
# APPLE_APP_PASSWORD it has the .dmg notarised. Without them the app gets only a local (ad hoc) signature, without which
# Macs with Apple silicon run nothing.
set -euo pipefail

app_folder=$1
version=$2
output=$3
here=$(cd "$(dirname "$0")" && pwd)
arch=$(uname -m)
[ "$arch" = x86_64 ] && arch=x64
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

app="$work/dmg/Songs Hub.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$output"
cp -R "$app_folder/launcher" "$app_folder/eventsong" "$app/Contents/Resources/"
if [ -d "$app_folder/clicktrack" ]; then cp -R "$app_folder/clicktrack" "$app/Contents/Resources/"; fi
if [ -f "$app_folder/node/LICENSE" ]; then cp "$app_folder/node/LICENSE" "$app/Contents/Resources/node-LICENSE"; fi
cp "$app_folder/node/node" "$app/Contents/MacOS/node"
cp "$here/../assets/icon.icns" "$app/Contents/Resources/icon.icns"
# only the numbers: a version like 1.1.0-rc.1 is not allowed in this file
sed "s/@VERSION@/${version%%-*}/g" "$here/Info.plist" > "$app/Contents/Info.plist"
clang -O2 -Wall -mmacosx-version-min=13.5 -o "$app/Contents/MacOS/Songs Hub" "$here/SongsHub.c"
chmod 755 "$app/Contents/MacOS/node" "$app/Contents/MacOS/Songs Hub"

identity=${APPLE_SIGNING_IDENTITY:--}
sign() {
  if [ "$identity" = - ]; then
    codesign --force --sign - "$@"
  else
    codesign --force --timestamp --options runtime --entitlements "$here/entitlements.plist" --sign "$identity" "$@"
  fi
}
# from the inside to the outside: native modules, Node.js, the app
while IFS= read -r -d '' file; do sign "$file"; done \
  < <(find "$app/Contents/Resources" -type f \( -name '*.node' -o -name '*.dylib' \) -print0)
sign "$app/Contents/MacOS/node"
sign "$app"
codesign --verify --deep --strict "$app"

ln -s /Applications "$work/dmg/Applications"
dmg="$output/Songs-Hub-$version-macos-$arch.dmg"
hdiutil create -volname "Songs Hub" -srcfolder "$work/dmg" -format UDZO -ov "$dmg"

if [ "$identity" != - ]; then codesign --force --timestamp --sign "$identity" "$dmg"; fi
if [ "$identity" != - ] && [ -n "${APPLE_ID:-}" ]; then
  xcrun notarytool submit "$dmg" --apple-id "$APPLE_ID" --team-id "$APPLE_TEAM_ID" --password "$APPLE_APP_PASSWORD" --wait
  xcrun stapler staple "$dmg"
fi
