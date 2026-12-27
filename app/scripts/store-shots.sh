#!/bin/bash
# The photos of the products that had no original at retina size, shot in the
# hero's room: scripts/store-shots.sh SET   (the folder scripts/store-hero.sh filled)
# Then node scripts/optimize-shop.mjs cuts them for the site.
set -euo pipefail
cd "$(dirname "$0")/.."
SHOP=../Images/Shop
for shot in cartridge:25-night-shift-cartridge complete:26-rectangles-complete; do
  mkdir -p "$SHOP/${shot#*:}"
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/blender/store_hero.py -- "$1" "$1/${shot%:*}.png" --shape "${shot%:*}" --width 2400 --samples 160 | grep -E "Saved|Error"
  node -e 'require("sharp")(process.argv[1]).resize(1706, 1026, { fit: "cover", kernel: "lanczos3" }).toColourspace("srgb").png().toFile(process.argv[2])' "$1/${shot%:*}.png" "$SHOP/${shot#*:}/main.png"
done
