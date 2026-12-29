#!/bin/bash
set -eu
cd "$(dirname "$0")"
mkdir -p build
node native-build.mjs
dst=dist/DocFlow.app/Contents
mkdir -p "$dst/MacOS" "$dst/Resources"
cp native/Info.plist "$dst/"
cp build/workspace.html "$dst/Resources/"
if [[ ! -d "$dst/Resources/docflow-engine" || "${1:-}" == full ]]; then
 ditto dist/docflow-engine "$dst/Resources/docflow-engine"
fi
if [[ ! -f "$dst/Resources/DocFlow.icns" ]]; then
 mkdir -p build/DocFlow.iconset
 for size in 16 32 128 256 512; do
  sips -z "$size" "$size" folder.png --out "build/DocFlow.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z $((size*2)) $((size*2)) folder.png --out "build/DocFlow.iconset/icon_${size}x${size}@2x.png" >/dev/null
 done
 iconutil -c icns build/DocFlow.iconset -o "$dst/Resources/DocFlow.icns"
fi
swiftc -swift-version 5 -target arm64-apple-macosx14.0 native/main.swift native/PdfPage.swift -o "$dst/MacOS/DocFlow"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ditto --norsrc --noextattr dist/DocFlow.app "$tmp/DocFlow.app"
xattr -cr "$tmp/DocFlow.app"
codesign --force --deep -s - "$tmp/DocFlow.app"
codesign --verify --deep --strict "$tmp/DocFlow.app"
ditto --norsrc --noextattr "$tmp/DocFlow.app" dist/DocFlow.app
if [[ -n "${DF_INSTALL:-}" ]]; then
  test ! -e "$DF_INSTALL"
  ditto --norsrc --noextattr "$tmp/DocFlow.app" "$DF_INSTALL"
  codesign --verify --deep --strict "$DF_INSTALL"
fi
