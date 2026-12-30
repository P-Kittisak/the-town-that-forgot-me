"""List every see-through patch inside a cut-out figure, so none is a hole in someone's clothes by mistake.

Usage: python art/tools/holes.py [name ...]     Prints position and size in the drawing's own coordinates and
saves art/output/holes-<name>.png with each patch ringed.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ART = Path(__file__).resolve().parent.parent
PEOPLE = ART.parent / "public" / "assets" / "portraits"
names = sys.argv[1:] or [p.stem for p in PEOPLE.glob("*.webp") if not p.stem.endswith("-dusk")]
for name in names:
    im = Image.open(PEOPLE / f"{name}.webp").convert("RGBA")
    alpha = np.asarray(im)[..., 3]
    clear = np.pad(alpha < 128, 1, constant_values=True)
    parts, n = nd.label(clear)
    sizes = nd.sum(clear, parts, np.arange(1, n + 1))
    ground = Image.new("RGBA", im.size, (230, 40, 200, 255))
    ground.alpha_composite(im)
    d = ImageDraw.Draw(ground)
    found = []
    for k in range(1, n + 1):
        if k == parts[0, 0] or sizes[k - 1] < 6:
            continue
        ys, xs = np.where(parts == k)
        x, y = int(np.median(xs)) - 1, int(np.median(ys)) - 1
        found.append((int(sizes[k - 1]), x, y))
        d.ellipse((x - 16, y - 16, x + 16, y + 16), outline=(255, 255, 0, 255), width=2)
    found.sort(reverse=True)
    print(name, im.size, "patches (size, x, y):", found[:30])
    ground.convert("RGB").save(ART / "output" / f"holes-{name}.png")
