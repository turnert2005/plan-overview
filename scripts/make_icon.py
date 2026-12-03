"""Generate images/icon.png, the 128px Marketplace icon.

Rendered at 8x and downscaled with Lanczos so edges stay crisp.
Motif: the page's outcome bar across the top in its outcome colors, three rows of what is needed,
and a check for the go verdict. Flat dark background, the branding color of the manifest.
"""
from pathlib import Path

from PIL import Image, ImageDraw

S = 8  # supersample factor
W = 128 * S

BG = (31, 41, 51)
PASSED = (37, 125, 224)
FAILED = (220, 60, 61)
BLOCKED = (242, 166, 0)
NOT_RUN = (138, 138, 138)
ROW = (96, 116, 134)
CHECK = (255, 255, 255)

img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, W - 1, W - 1], radius=24 * S, fill=BG)

# The outcome bar: passed, failed, blocked and not run, with a gap between each.
segments = [(18, 70, PASSED), (74, 88, FAILED), (92, 101, BLOCKED), (105, 110, NOT_RUN)]
for x0, x1, color in segments:
    d.rounded_rectangle([x0 * S, 22 * S, x1 * S, 36 * S], radius=3 * S, fill=color)

# Three rows of what is needed, each with a dot for its owner.
for y in (54, 72, 90):
    d.ellipse([18 * S, y * S, 28 * S, (y + 10) * S], fill=ROW)
    d.rounded_rectangle([34 * S, (y + 2) * S, 58 * S, (y + 8) * S], radius=3 * S, fill=ROW)

# The go verdict: a check in a circle.
cx, cy, r = 89, 80, 23
d.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], fill=PASSED)
d.line([((cx - 11) * S, (cy + 1) * S), ((cx - 3) * S, (cy + 9) * S), ((cx + 12) * S, (cy - 8) * S)],
       fill=CHECK, width=6 * S, joint="curve")
for x, y in (((cx - 11), (cy + 1)), ((cx + 12), (cy - 8))):
    d.ellipse([(x - 3) * S, (y - 3) * S, (x + 3) * S, (y + 3) * S], fill=CHECK)

img = img.resize((128, 128), Image.LANCZOS)
out = Path(__file__).resolve().parents[1] / "images" / "icon.png"
out.parent.mkdir(exist_ok=True)
img.save(out)
print(f"wrote {out}", img.size)
