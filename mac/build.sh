#!/bin/bash
# Builds dist/Radar-Mac.zip (works on Apple Silicon and Intel). Run on a Mac with Xcode tools and Bun.
set -euo pipefail
cd "$(dirname "$0")/.."
APP=dist/Radar.app
rm -rf "$APP" dist/mac && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" dist/mac
for a in arm64 x64; do
  bun build src/main.ts --compile --minify --target=bun-darwin-$a$([ $a = x64 ] && echo -baseline) --outfile dist/mac/engine-$a
done
swiftc -O -target arm64-apple-macos12 mac/main.swift -o dist/mac/app-arm64
swiftc -O -target x86_64-apple-macos12 mac/main.swift -o dist/mac/app-x64
lipo -create dist/mac/app-arm64 dist/mac/app-x64 -output "$APP/Contents/MacOS/Radar"
lipo -create dist/mac/engine-arm64 dist/mac/engine-x64 -output "$APP/Contents/MacOS/radar-engine"
cp assets/radar.icns "$APP/Contents/Resources/"
cp mac/Info.plist "$APP/Contents/"
codesign --force --sign - --entitlements mac/engine.entitlements "$APP/Contents/MacOS/radar-engine"
codesign --force --sign - "$APP"
codesign --verify --deep --strict "$APP"
ditto -c -k --keepParent "$APP" dist/Radar-Mac.zip
