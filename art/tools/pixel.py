"""Turn a render or a drawing into pixel art in the game's one palette.

Usage: python art/tools/pixel.py <in.png> <out.png> [--height H | --scale S] [--allow red,purple,teal] [--dither D] [--view N]

  --height H   shrink so the picture is H pixels tall before snapping
  --scale S    or shrink by a factor, e.g. 0.25 (a render at 128 pixels per metre becomes 32 pixels per metre)
  --allow ...  let the picture use reserved colour groups. Red, purple and teal carry meaning (docs/DESIGN.md),
               so without this no pixel can land on them. The title needs --allow red for the umbrella.
  --dither D   strength of the ordered dither, 0 turns it off (default 0.045)
  --view N     also save <out>-x<N>.png enlarged N times with hard pixels, for looking at (keep these out of public/)

After snapping it prints how much of the picture each allowed reserved group took, so a lamp glow that turned
into "red" is seen at once. Save as PNG or WebP only; WebP is written lossless, or the palette would be lost.

The snapping is the method of LOST SIGNAL 07 (art/lib.py pixelate): nearest palette colour in Oklab with
colour weighted over lightness, and a light 4x4 Bayer offset. That file needs Blender; this one needs only
numpy and Pillow, so it also works on pictures from the image model. Colours come from art/palette.json.
Masks must not go through this tool: shrink them with a box filter and cut at half instead.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parent.parent
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32) / 16 - 0.47


def palette(allow):
    """Colours the picture may use, and for each one the reserved group it belongs to ('' for ordinary colours)."""
    groups = json.loads((ART / "palette.json").read_text(encoding="utf8"))["groups"]
    known = {g["reserved"] for g in groups if "reserved" in g}
    unknown = set(allow) - known
    if unknown:
        raise SystemExit(f"--allow: no reserved group called {sorted(unknown)}. Known: {sorted(known)}")
    colours, owner = [], []
    for g in groups:
        key = g.get("reserved", "")
        if key and key not in allow:
            continue
        for c in g["colors"]:
            c = c.lstrip("#")
            colours.append([int(c[i:i + 2], 16) for i in (0, 2, 4)])
            owner.append(key)
    return np.array(colours, dtype=np.float32) / 255, owner


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def oklab(rgb):
    """Oklab, so that 'nearest colour' matches what the eye sees."""
    m1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566],
                   [.0883024619, .2817188376, .6299787005]], dtype=np.float32)
    m2 = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099],
                   [.0259040371, .7827717662, -.8086757660]], dtype=np.float32)
    return np.cbrt(linear(np.clip(rgb, 0, 1)).astype(np.float32) @ m1.T) @ m2.T


def pixelate(px, dither, pal):
    """px is height x width x 4 in 0..1. Returns the picture in palette colours with hard alpha, and the colour index of every pixel."""
    h, w, _ = px.shape
    lab = oklab(px[..., :3])
    lab[..., 0] += np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w] * dither
    weight = np.array([1.0, 2.2, 2.2], dtype=np.float32)
    pal_lab = oklab(pal)
    nearest = np.empty((h, w), dtype=np.int64)
    for y in range(h):  # row by row keeps memory small on large pictures
        d = ((lab[y][:, None, :] - pal_lab[None]) ** 2 * weight).sum(-1)
        nearest[y] = d.argmin(-1)
    out = np.zeros_like(px)
    out[..., :3] = pal[nearest]
    out[..., 3] = (px[..., 3] > 0.5).astype(np.float32)
    out[out[..., 3] == 0] = 0
    return out, nearest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("out")
    ap.add_argument("--height", type=int)
    ap.add_argument("--scale", type=float)
    ap.add_argument("--allow", default="")
    ap.add_argument("--dither", type=float, default=0.045)
    ap.add_argument("--view", type=int)
    a = ap.parse_args()

    out = Path(a.out)
    if out.suffix.lower() not in (".png", ".webp"):
        raise SystemExit("Save as .png or .webp: other formats do not keep hard pixels and exact colours")
    allow = [k for k in a.allow.split(",") if k]
    pal, owner = palette(allow)

    im = Image.open(a.source).convert("RGBA")
    if a.height:
        im = im.resize((max(1, round(im.width * a.height / im.height)), a.height), Image.BOX)
    elif a.scale:
        im = im.resize((max(1, round(im.width * a.scale)), max(1, round(im.height * a.scale))), Image.BOX)
    px = np.asarray(im, dtype=np.float32) / 255
    snapped, nearest = pixelate(px, a.dither, pal)
    res = Image.fromarray((snapped * 255 + 0.5).astype(np.uint8), "RGBA")
    out.parent.mkdir(parents=True, exist_ok=True)
    res.save(out, lossless=True)  # WebP must stay lossless; the PNG writer ignores the argument

    solid = snapped[..., 3] > 0
    total = max(1, int(solid.sum()))
    owners = np.array(owner)
    shares = [f"{k} {100 * int((solid & (owners[nearest] == k)).sum()) / total:.1f}%" for k in allow]
    print(f"{out} {res.width}x{res.height}" + (f"  reserved: {', '.join(shares)}" if shares else "  reserved colours: none allowed"))
    if a.view:
        big = res.resize((res.width * a.view, res.height * a.view), Image.NEAREST)
        big.save(out.with_name(f"{out.stem}-x{a.view}.png"))


if __name__ == "__main__":
    main()
