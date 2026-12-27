#!/bin/bash
# The picture beside the store's headline, from nothing: its textures, the
# shop's truck, and one shot for each shape the page gives it.
#   scripts/store-hero.sh [folder for the set]   (about four minutes)
# Needs Blender, python3 with numpy, opencv and pillow (PYTHON=…), and `pnpm dev`.
set -euo pipefail
cd "$(dirname "$0")/.."
set_="${1:-$(mktemp -d)}"; mkdir -p "$set_"
for map in Diffuse nor_gl Rough; do
  file="$set_/concrete_floor_02-$map.jpg"
  [ -f "$file" ] || curl -sf -o "$file" "$(curl -sf https://api.polyhaven.com/files/concrete_floor_02 | python3 -c "import sys, json; print(json.load(sys.stdin)['$map']['4k']['jpg']['url'])")"
done
"${PYTHON:-python3}" scripts/store_hero_set.py "$set_"
node scripts/store-hero-truck.mjs "$set_"
for shot in wide:2706 mid:2208 near:1760 tall:1470; do
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/blender/store_hero.py -- "$set_" "$set_/${shot%:*}.png" --shape "${shot%:*}" --width "${shot#*:}" --samples 140 | grep -E "Saved|Error"
done
node scripts/optimize-hero.mjs "$set_"
