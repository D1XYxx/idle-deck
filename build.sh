#!/bin/bash
set -eu
cd "$(dirname "$0")"
dir="$PWD"
tmp="${BUILD_DIR:-$dir/build}"
app="${DEST:-$dir/build/Idle Deck.app}"
runtime="node-v24.24.0-darwin-arm64"
mkdir -p "$tmp/runtime" "$tmp/stage"
if [ ! -x "$tmp/runtime/$runtime/bin/node" ]; then
  (cd "$tmp/runtime"
  curl -fSL -O "https://nodejs.org/dist/v24.24.0/$runtime.tar.gz"
  echo "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14  $runtime.tar.gz" | shasum -a 256 -c -
  tar -xzf "$runtime.tar.gz" "$runtime/bin/node" "$runtime/LICENSE")
fi
out="$(mktemp -d "$tmp/stage/compile.XXXXXX")/Idle Deck.app"
c="$out/Contents"
mkdir -p "$c/MacOS" "$c/Helpers" "$c/Resources/engine"
cp mac/Info.plist "$c"
cp mac/Deck.icns "$c/Resources/"
cp "$tmp/runtime/$runtime/bin/node" "$c/Helpers/"
cp "$tmp/runtime/$runtime/LICENSE" "$c/Resources/Node-LICENSE"
cp engine/*.{cjs,json} "$c/Resources/engine/"
if [ "${REUSE_MODULES:-0}" = 1 ]; then
  cp -R engine/node_modules "$c/Resources/engine/"
else
  (cd "$c/Resources/engine" && npm ci --no-fund --ignore-scripts --omit=dev)
fi
swiftc -target arm64-apple-macosx14.0 -O mac/*.swift -o "$c/MacOS/IdleDeck"
codesign --force --sign - "$c/Helpers/node"
codesign --force --sign - "$out"
codesign --verify --strict --deep "$out"
mkdir -p "$(dirname "$app")"
if [ -e "$app" ]; then mv "$app" "$(dirname "$out")/previous.app"; fi
mv "$out" "$app"
echo "$app"
