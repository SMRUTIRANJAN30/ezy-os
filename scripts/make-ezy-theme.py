#!/usr/bin/env python3
"""Make the eZy-Dark desktop theme from an unpacked Arc-Dark theme.

usage: make-ezy-theme.py FLAT_ARC_DARK_DIR OUT_DIR
(FLAT_ARC_DARK_DIR comes from scripts/flatten-arc-theme.sh)

Arc-Dark is a well-tested GTK 2/3/4 + xfwm4 theme, but it is built from
blue-grey surfaces and a blue highlight. This script keeps Arc's layout and
recolours every colour, in the CSS/rc files and in the PNG images alike, with
one rule:
  * blue highlight  -> eZy jade
  * blue-grey       -> neutral graphite
  * everything else (white, black, orange, red) stays as it is.
Only the Python standard library is used (its own small PNG reader/writer).
"""
import colorsys
import os
import re
import shutil
import struct
import sys
import zlib

THEME_NAME = "eZy-Dark"


# ---------------------------------------------------------------- colour rule
def recolour(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    deg = h * 360
    if s < 0.03 or not 190 <= deg <= 250:
        return r, g, b
    if s >= 0.35 or (s >= 0.22 and v > 0.7):        # the blue highlight family
        h, s, v = 156 / 360, min(1.0, s * 1.25), v * 0.70
    else:                                           # blue-grey surfaces and text
        h, s, v = 40 / 360, s * 0.2, (v * 0.75 if v < 0.55 else v * 0.97)
    nr, ng, nb = colorsys.hsv_to_rgb(h, s, v)
    return round(nr * 255), round(ng * 255), round(nb * 255)


def _hex6(m):
    x = m.group(1)
    r, g, b = recolour(int(x[0:2], 16), int(x[2:4], 16), int(x[4:6], 16))
    return "#%02x%02x%02x" % (r, g, b)


def _hex3(m):
    x = m.group(1)
    r, g, b = recolour(*(int(c * 2, 16) for c in x))
    return "#%02x%02x%02x" % (r, g, b)


def _rgb(m):
    r, g, b = recolour(int(m.group(2)), int(m.group(3)), int(m.group(4)))
    return "%s(%d, %d, %d%s" % (m.group(1), r, g, b, m.group(5))


HEX6 = re.compile(r"#([0-9a-fA-F]{6})(?![0-9a-fA-F])")
HEX3 = re.compile(r"#([0-9a-fA-F]{3})(?![0-9a-fA-F])")
RGB = re.compile(r"(rgba?)\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*([,)])")


def recolour_text(text):
    text = HEX6.sub(_hex6, text)
    text = HEX3.sub(_hex3, text)
    return RGB.sub(_rgb, text)


# ---------------------------------------------------------------- PNG codec
def _paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def recolour_png(path):
    """Recolour an 8-bit RGB/RGBA non-interlaced PNG in place. Other PNGs are left alone."""
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return False
    pos, idat, ihdr = 8, b"", None
    while pos < len(data):
        length, kind = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            ihdr = body
        elif kind == b"IDAT":
            idat += body
        pos += 12 + length
    w, h, depth, ctype, _comp, _filt, interlace = struct.unpack(">IIBBBBB", ihdr)
    if depth != 8 or ctype not in (2, 6) or interlace:
        return False
    bpp = 4 if ctype == 6 else 3
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev, i = [], bytearray(stride), 0
    for _ in range(h):
        ftype, line = raw[i], bytearray(raw[i + 1:i + 1 + stride])
        i += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if ftype == 1:
                line[x] = (line[x] + a) & 255
            elif ftype == 2:
                line[x] = (line[x] + b) & 255
            elif ftype == 3:
                line[x] = (line[x] + ((a + b) >> 1)) & 255
            elif ftype == 4:
                line[x] = (line[x] + _paeth(a, b, c)) & 255
        rows.append(line)
        prev = line
    out = bytearray()
    for line in rows:
        for x in range(0, stride, bpp):
            line[x], line[x + 1], line[x + 2] = recolour(line[x], line[x + 1], line[x + 2])
        out += b"\x00" + line

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(out), 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(png)
    return True


# ---------------------------------------------------------------- main
TEXT_EXT = {".css", ".rc", ".svg", ".theme"}


def main(src, out):
    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(src, out, symlinks=False)
    pngs = texts = 0
    for root, _dirs, files in os.walk(out):
        for name in files:
            p = os.path.join(root, name)
            ext = os.path.splitext(name)[1].lower()
            if ext == ".png":
                pngs += recolour_png(p)
            elif ext in TEXT_EXT or name in ("gtkrc", "themerc"):
                t = open(p, encoding="utf-8").read()
                open(p, "w", encoding="utf-8").write(recolour_text(t).replace("Arc-Dark", THEME_NAME))
                texts += 1
    with open(os.path.join(out, "index.theme"), "w", encoding="utf-8") as f:
        f.write("[Desktop Entry]\nType=X-GNOME-Metatheme\nName=%s\n"
                "Comment=eZy OS dark theme (graphite and jade, based on Arc-Dark)\nEncoding=UTF-8\n\n"
                "[X-GNOME-Metatheme]\nGtkTheme=%s\nMetacityTheme=%s\nIconTheme=Papirus-Dark\n"
                "ButtonLayout=menu:minimize,maximize,close\n" % (THEME_NAME, THEME_NAME, THEME_NAME))
    print("%s: %d images, %d text files recoloured" % (THEME_NAME, pngs, texts))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
