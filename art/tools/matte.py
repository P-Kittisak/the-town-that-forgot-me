"""Cut a drawing out of its flat backdrop, keeping hair strands whole and leaving no pale fringe.

The generated pictures have a perfectly even backdrop, so how far a pixel is from it says how much of the pixel is drawing.
Outside: everything joined to the frame. Inside: closed gaps (between strands, arm and body, legs) that are exactly the backdrop colour.

Usage: python matte.py <in.png> <out.webp>     (compose.py calls matte() with the settings of each outfit)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

LINE = 150  # how far a full-strength line usually is from the backdrop


def backdrop(a):
    """The even colour along the frame."""
    edge = np.concatenate([a[:6].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    return np.median(edge, axis=0)


def distance(a, colours):
    """Largest channel difference to the backdrop, or to any blend of two backdrops, and that blend."""
    p = colours[0]
    if len(colours) == 1:
        return np.abs(a - p).max(-1), np.broadcast_to(p, a.shape)
    d = colours[1] - p
    t = np.clip(((a - p) @ d) / max(d @ d, 1e-6), 0, 1)[..., None]
    near = p + t * d
    return np.abs(a - near).max(-1), near


def openings(a, far, back, gaps, solid, pale=(), closed=True, exact=4.5, loose=15, peel=4):
    """True where the backdrop shows."""
    maybe = far < loose
    labels, n = nd.label(maybe)
    index = np.arange(1, n + 1)
    area = nd.sum(maybe, labels, index)
    pure = nd.sum(far < exact, labels, index)
    hole = np.zeros(n + 1, bool)
    # A closed gap is mostly pure backdrop; white clothes only come close to it.
    if closed:
        hole[1:] = (area >= 30) & (pure >= 0.35 * area)
    for x, y in gaps:
        found = np.unique(labels[max(0, y - 3):y + 4, max(0, x - 3):x + 4])
        hole[found[(found > 0) & (area[found - 1] < 2500)]] = True
    for x, y in solid:
        spot = labels[max(0, y - 4):y + 5, max(0, x - 4):x + 5]
        hole[np.unique(spot[spot > 0])] = False
    hole[np.unique(np.concatenate([labels[0], labels[:, 0], labels[:, -1]]))] = True
    hole[0] = False
    out = hole[labels]
    for x, y in gaps:
        # Small gaps are often a little brighter than the backdrop, so follow the colour found there.
        near = far[y - 5:y + 6, x - 5:x + 6]
        dy, dx = np.unravel_index(near.argmin(), near.shape)
        v, u = y - 5 + dy, x - 5 + dx
        like, _ = nd.label(np.abs(a - a[v, u]).max(-1) < 16)
        area = like == like[v, u]
        if a[v, u].min() < 190:
            raise SystemExit(f"gap {x},{y} is not a pale area")
        if area.sum() < 2000:
            out |= area
    for x0, y0, x1, y1 in pale:  # small boxes where everything pale is backdrop, such as between the ends of a bob
        spot = a[y0:y1, x0:x1]
        out[y0:y1, x0:x1] |= (spot.min(-1) > 150) & (spot.max(-1) - spot.min(-1) < 44)
    # Beside dark lines, and where a repair met the hair, the paint runs to white. Peel that rim off layer by layer.
    for _ in range(peel):
        near = local(a, out, back)
        out |= nd.binary_dilation(out) & (np.sqrt(((a - near) ** 2).sum(-1)) < 48) & (a.min(-1) > 190)
    return out


def local(a, out, back):
    """The backdrop as it looks right beside each pixel."""
    w = nd.gaussian_filter(out.astype(np.float32), 1.2)
    seen = np.stack([nd.gaussian_filter(np.where(out, a[..., c], 0), 1.2) for c in range(3)], -1)
    return np.where(w[..., None] > .04, seen / np.maximum(w, .04)[..., None], back)


def loose_bits(out):
    """Dots, scraps and strands that float beside the figure without touching it."""
    parts, k = nd.label(~out, structure=np.ones((3, 3)))
    size = nd.sum(~out, parts, np.arange(1, k + 1))
    drop = np.ones(k + 1, bool)
    drop[1 + int(np.argmax(size))] = False
    drop[0] = False
    return drop[parts]


def matte(rgb, colours=None, gaps=(), solid=(), pale=(), closed=True, loose=15, peel=4):
    """Returns the picture with the backdrop unmixed from its edges, and its alpha.

    Set closed to False for white clothes on a white backdrop: then only the listed gaps are cut inside the figure.
    A smaller loose and no peel protect clothes that are nearly the colour of the backdrop."""
    a = np.asarray(rgb.convert("RGB")).astype(np.float32)
    colours = [np.asarray(c, np.float32) for c in (colours or [backdrop(a)])]
    far, back = distance(a, colours)
    out = openings(a, far, back, gaps, solid, pale, closed, loose=loose, peel=peel)
    out |= loose_bits(out)
    back = local(a, out, back).astype(np.float32)
    depth = nd.distance_transform_edt(~out)
    diff = a - back
    weight = (diff ** 2).sum(-1)
    weight[out] = 0
    # The strongest pixel close by stands for the pure drawing colour.
    r = 2
    best, bestd, colour = np.full(far.shape, -1.0, np.float32), np.zeros(far.shape, np.float32), np.zeros_like(a)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            w = np.roll(weight, (dy, dx), (0, 1))
            hit = w > best
            best = np.where(hit, w, best)
            bestd = np.where(hit, np.roll(depth, (dy, dx), (0, 1)), bestd)
            colour = np.where(hit[..., None], np.roll(diff, (dy, dx), (0, 1)), colour)
    share = np.clip((diff * colour).sum(-1) / np.maximum(best, 1), 0, 1)
    # Only a real blend of line and backdrop may turn see-through; cloth beside a line has a colour of its own.
    blend = np.sqrt(((diff - share[..., None] * colour) ** 2).sum(-1)) < 26 + 0.1 * np.sqrt(np.maximum(best, 0))
    # A faint line is a dark line that covers little of the pixel, not a pale one.
    thin = nd.grey_dilation(depth, size=(7, 7)) < 2.4
    strength = np.sqrt(np.maximum(best, 1))
    boost = np.where(thin & (strength < LINE), LINE / strength, 1)
    boost = np.minimum(boost, np.where(colour < 0, back / np.maximum(-colour, 1e-3), 1e6).min(-1))  # stay above black
    boost = np.maximum(boost, 1)
    colour = colour * boost[..., None]
    share = share / boost
    rim = (depth > 0) & blend & (((depth < 2.6) & (depth < bestd)) | ((depth < 1.5) & (depth <= bestd)) | thin)
    halo = out & nd.binary_dilation(~out) & (far > 3)
    alpha = np.where(out, 0, 1).astype(np.float32)
    alpha[rim | halo] = share[rim | halo]
    # A strand whose root turned out to be clear is now loose as well.
    parts, k = nd.label(alpha > .2, structure=np.ones((3, 3)))
    main = 1 + int(np.argmax(nd.sum(alpha > .2, parts, np.arange(1, k + 1))))
    alpha[nd.binary_dilation((parts > 0) & (parts != main), iterations=2) & (parts != main)] = 0
    mixed = (alpha > 0) & (alpha < 1)
    done = a.copy()
    done[mixed] = (back + colour)[mixed]
    # Clear pixels take the colour of the nearest line, or scaling the sprite would bring the pale edge back.
    clear = alpha <= 0.02
    idx = nd.distance_transform_edt(clear, return_distances=False, return_indices=True)
    done = np.where(clear[..., None], done[tuple(idx)], done)
    return Image.fromarray(np.clip(done, 0, 255).round().astype("uint8")), Image.fromarray((alpha * 255).round().astype("uint8"))


def main():
    rgb, alpha = matte(Image.open(sys.argv[1]).convert("RGB"))
    rgb.putalpha(alpha)
    rgb.save(Path(sys.argv[2]), quality=90)


if __name__ == "__main__":
    main()
