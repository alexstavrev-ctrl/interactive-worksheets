#!/usr/bin/env python3
"""Prepare an N2Y chapter's pictures for the web, from the copy list that tools/n2y_to_wordbank.mjs writes.

    python3 tools/n2y_pictures.py --list /tmp/n2y-pictures-hpp3.json --out /tmp/hpp3-pictures [--tiles hpp3-word-grasslands,hpp3-row-p1-dit-grasslands]

Every picture is kept as printed (no new art, nothing drawn), only made the right size for the screen, sharp at 2x:
  word  the color word pictures (N2Y / SymbolStix): at most 640 px, PNG, colors kept
  sym   the small symbols under the words of a line: at most 320 px (they show at about 60 px)
  row   the row drawings of the sentence frames, black and white as printed: grey, at most 800 px, 16 grey levels,
        the near-white of a scanned or generated page made white (every row drawing comes out in one form, under 150 KB)
  tiles the home tile copies of the pictures named with --tiles: white margins trimmed, at most 320 px (as
        images/tiles in the art library)
It writes <out>/<name>.png and <out>/tiles/<name>.png, and prints each file's size. The pictures then go into the
shared art library (classroom-assets, assets.py add) and from there into assets/pictures/ (docs/CONTENT.md, "N2Y
packets"). Needs Pillow."""
import argparse, json, os
from PIL import Image, ImageChops

MAX = {'word': 640, 'sym': 320, 'row': 800}

def flat(im):
    """a picture on white: transparency is laid on white"""
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, (255, 255, 255, 255))
        return Image.alpha_composite(bg, im).convert('RGB')
    return im.convert('RGB') if im.mode not in ('RGB', 'L') else im

def fit(im, side):
    w, h = im.size
    k = min(1.0, side / max(w, h))
    return im if k == 1.0 else im.resize((round(w * k), round(h * k)), Image.LANCZOS)

def prep(src, kind):
    im = flat(Image.open(src))
    if kind == 'row':
        im = fit(im.convert('L'), MAX['row']).point(lambda v: 255 if v > 240 else v)    # the paper's near-white specks are white
        return im.quantize(16, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) if hasattr(Image, 'Quantize') else im
    return fit(im.convert('RGB'), MAX[kind])

def trim(im):
    rgb = im.convert('RGB')
    box = ImageChops.difference(rgb, Image.new('RGB', rgb.size, (255, 255, 255))).point(lambda v: 255 if v > 12 else 0).getbbox()
    if box:
        pad = 6
        box = (max(0, box[0] - pad), max(0, box[1] - pad), min(rgb.width, box[2] + pad), min(rgb.height, box[3] + pad))
        rgb = rgb.crop(box)
    return fit(rgb, 320)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--list', required=True); ap.add_argument('--out', required=True); ap.add_argument('--tiles', default='')
    a = ap.parse_args()
    items = json.load(open(a.list))
    os.makedirs(os.path.join(a.out, 'tiles'), exist_ok=True)
    tiles = [t for t in a.tiles.split(',') if t]
    for it in items:
        dst = os.path.join(a.out, it['name'] + '.png')
        prep(it['from'], it['kind']).save(dst, optimize=True)
        print('%-34s %-4s %7d bytes  %s' % (it['name'], it['kind'], os.path.getsize(dst), 'x'.join(map(str, Image.open(dst).size))))
        if it['name'] in tiles:
            tdst = os.path.join(a.out, 'tiles', it['name'] + '.png')
            trim(Image.open(dst)).save(tdst, optimize=True)
            print('%-34s tile %7d bytes' % (it['name'], os.path.getsize(tdst)))
    missing = [t for t in tiles if not any(i['name'] == t for i in items)]
    if missing: raise SystemExit('no such picture for a tile: ' + ', '.join(missing))

if __name__ == '__main__':
    main()
