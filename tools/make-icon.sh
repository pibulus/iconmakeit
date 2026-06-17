#!/usr/bin/env bash
# =============================================================================
# make-icon.sh — hand it a PNG you drew, get a gold-class mascot icon.
# =============================================================================
#
# The machine. iconmakeit is the center of truth: the EYES, the gradient engine,
# the blink/eye-tracking/animation all live here and get REUSED. The only thing
# that changes per icon is the body silhouette — so that's the only thing we
# trace. The eyes are COPIED verbatim from tools/eyes.svg (the gold-class ghost
# eyes), never redrawn. That is the whole lesson: copy the parts that don't
# change, trace the one part that does.
#
# USAGE
#   tools/make-icon.sh ICON.png --name gravestone \
#       --grad '#fcd9a8,#e8b9c8@0.5,#bca7e0' [--ink '#1a1730'] \
#       [--thickness 22] [--scale 940] [--fuzz 20] [--bg 252,254,243] \
#       [--out src/lib/components/mascot/art]
#
# OUTPUT (into --out, default = the mascot art dir):
#   <name>.svg          family-contract library (background + body + THE eyes),
#                       ready to drop in as a character. Eyes pasted from eyes.svg.
#   <name>.render.svg   standalone gradient preview
#   <name>.png          1024px render of the preview (so you can eyeball it)
#
# Requires: magick (imagemagick), potrace, rsvg-convert, node.
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="${1:?usage: make-icon.sh ICON.png --name NAME --grad '...'}"; shift

# --- defaults ---------------------------------------------------------------
NAME="icon"
GRAD='#fcd9a8,#e8b9c8@0.5,#bca7e0'   # cryptkeep sandstone->amethyst as a sane default
INK='#1a1730'
THICK=22        # Erode Disk radius = outline chunkiness
SCALE=940       # subject size inside the 1024 canvas
FUZZ=20         # floodfill bg separation %
BG='252,254,243'
OUTDIR="$HERE/../src/lib/components/mascot/art"

while [ $# -gt 0 ]; do
  case "$1" in
    --name)      NAME="$2"; shift 2;;
    --grad)      GRAD="$2"; shift 2;;
    --ink)       INK="$2"; shift 2;;
    --thickness) THICK="$2"; shift 2;;
    --scale)     SCALE="$2"; shift 2;;
    --fuzz)      FUZZ="$2"; shift 2;;
    --bg)        BG="$2"; shift 2;;
    --out)       OUTDIR="$2"; shift 2;;
    *) echo "unknown flag: $1" >&2; exit 1;;
  esac
done

for bin in magick potrace rsvg-convert node; do
  command -v "$bin" >/dev/null || { echo "missing: $bin" >&2; exit 1; }
done

T="$(mktemp -d /tmp/make-icon.XXXXXX)"
trap 'rm -rf "$T"' EXIT
mkdir -p "$OUTDIR"
IFS=, read -r BR BG_ BB <<< "$BG"

echo "→ tracing silhouette from $(basename "$SRC")"

# 1. plain bg -> white, subject -> solid black (floodfill from the border)
magick "$SRC" \
  -bordercolor "srgb($BR,$BG_,$BB)" -border 2 \
  -fuzz ${FUZZ}% -fill magenta -draw "color 0,0 floodfill" \
  -shave 2x2 \
  -fuzz 5% -fill white -opaque magenta \
  -fill black +opaque white \
  "$T/mask.png"

# 2. crop to subject, scale into a centered 1024 canvas
magick "$T/mask.png" -alpha off \
  -crop "$(magick "$T/mask.png" -negate -format "%@" info:)" +repage \
  -resize ${SCALE}x${SCALE} -background white -gravity center -extent 1024x1024 \
  -threshold 50% "$T/outer.pbm"

# 3. eroded copy -> inner contour -> chunky even-odd outline ring
magick "$T/outer.pbm" -negate -morphology Erode Disk:${THICK} -negate "$T/inner.pbm"

# 4. trace both
potrace "$T/outer.pbm" -s -o "$T/outer.svg" --turdsize 150 --alphamax 1 --opttolerance 0.4
potrace "$T/inner.pbm" -s -o "$T/inner.svg" --turdsize 150 --alphamax 1 --opttolerance 0.4

echo "→ assembling (pasting canonical eyes from eyes.svg)"

# 5. assemble: body ring + background silhouette + THE canonical eyes (pasted)
node "$HERE/flatten-v2.mjs" \
  --outer "$T/outer.svg" --inner "$T/inner.svg" \
  --eyes-svg "$HERE/eyes.svg" \
  --grad "$GRAD" --ink "$INK" \
  --name "$NAME" --out "$OUTDIR/$NAME"

# 6. render preview PNG so you can eyeball it
rsvg-convert -w 1024 -h 1024 "$OUTDIR/$NAME.render.svg" -o "$OUTDIR/$NAME.png"

echo "✓ $OUTDIR/$NAME.svg  (+ .render.svg + .png preview)"
echo "  eyes: canonical (copied from eyes.svg) — never redrawn"
