#!/usr/bin/env bash
# Regenerates the Android launcher icons and splash images from the brand files.
# Needs ImageMagick (convert). Run from web/: ./scripts/brand-assets.sh
set -euo pipefail
cd "$(dirname "$0")/.."
INK="#041814"
GLYPH=public/brand/rayfolio-glyph.png
MARK=public/brand/rayfolio-mark.png
RES=android/app/src/main/res

# glyph centred on a canvas: place <out> <canvas WxH> <glyph box px> <background>
place() { convert -background none "$GLYPH" -resize "$3x$3" -background "$4" -gravity center -extent "$2" "$1"; }

declare -A LAUNCH=([mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192)
for d in "${!LAUNCH[@]}"; do
  s=${LAUNCH[$d]}; fg=$((s * 108 / 48))
  convert "$MARK" -resize "${s}x${s}" "$RES/mipmap-$d/ic_launcher.png"
  # Round legacy icon: ink circle with the glyph.
  convert -size "${s}x${s}" xc:none -fill "$INK" -draw "circle $((s/2)),$((s/2)) $((s/2)),0" \
    \( "$GLYPH" -resize "$((s*55/100))x$((s*55/100))" \) -gravity center -composite "$RES/mipmap-$d/ic_launcher_round.png"
  # Adaptive foreground: 108dp canvas, glyph inside the 66dp safe zone.
  place "$RES/mipmap-$d/ic_launcher_foreground.png" "${fg}x${fg}" $((fg * 54 / 100)) none
  # Android 12+ splash icon: 288dp canvas, masked to a 192dp circle.
  sp=$((s * 288 / 48))
  mkdir -p "$RES/drawable-$d"
  place "$RES/drawable-$d/splash_icon.png" "${sp}x${sp}" $((sp * 44 / 100)) none
done

# Legacy full-screen splash (Android 11 and older, and the window background).
for f in "$RES"/drawable*/splash.png; do
  wh=$(identify -format '%wx%h' "$f"); w=${wh%x*}; h=${wh#*x}; m=$(( w < h ? w : h ))
  place "$f" "$wh" $((m * 34 / 100)) "$INK"
done
echo "Brand assets written to $RES"
