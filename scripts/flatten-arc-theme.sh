#!/bin/bash
# Copy the Arc-Dark theme into $2 with its compiled GTK resources unpacked into
# plain files, so scripts/make-ezy-theme.py can recolour it.
# usage: flatten-arc-theme.sh /usr/share/themes/Arc-Dark OUTDIR   (needs gresource)
set -euo pipefail
SRC="$1"; OUT="$2"
rm -rf "$OUT"; mkdir -p "$OUT"
cp -a "$SRC/index.theme" "$OUT/"
for d in gtk-2.0 xfwm4; do [ -d "$SRC/$d" ] && cp -a "$SRC/$d" "$OUT/"; done
for v in gtk-3.0 gtk-4.0; do
    [ -d "$SRC/$v" ] || continue
    mkdir -p "$OUT/$v"
    res="$SRC/$v/gtk.gresource"
    if [ -f "$res" ]; then
        gresource list "$res" | while IFS= read -r r; do
            rel="${r#/org/gnome/arc-theme/}"
            mkdir -p "$OUT/$v/$(dirname "$rel")"
            gresource extract "$res" "$r" > "$OUT/$v/$rel"
        done
    fi
    for css in gtk.css gtk-dark.css; do
        [ -f "$SRC/$v/$css" ] && sed 's|resource:///org/gnome/arc-theme/||g' "$SRC/$v/$css" > "$OUT/$v/$css"
    done
done
