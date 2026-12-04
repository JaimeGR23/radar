"""Draws the icon once per size, so it stays sharp when small. Needs Pillow: python assets/make_icons.py"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
TOP, BOTTOM, EDGE, WHITE, HIT = (42, 45, 53), (11, 12, 15), (74, 79, 91), (255, 255, 255), (143, 227, 192)


def draw(n: int, margin: float = 0.0) -> Image.Image:
    S = n * (4 if n >= 512 else 8 if n >= 128 else 32)
    m = round(n * margin) * S // n
    box = S - 2 * m
    shape = Image.new("L", (S, S), 0)
    ImageDraw.Draw(shape).rounded_rectangle((m, m, S - m - 1, S - m - 1), box * 0.23, fill=255)
    im = Image.new("RGB", (1, 256))
    im.putdata([tuple(round(a + (b - a) * y / 255) for a, b in zip(TOP, BOTTOM)) for y in range(256)])
    im = im.resize((S, box)).crop((0, -m, S, S - m)).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((m, m, S - m - 1, S - m - 1), box * 0.23, outline=EDGE, width=max(round(box * 0.014), S // n if n < 64 else 1))  # visible on dark bars
    grow = 1.16 if n < 32 else 1.06 if n < 64 else 1  # the letter fills more of the small ones
    at = lambda x, y: (m + box * (0.5 + (x - 50.5) / 100 * grow), m + box * (0.5 + (y - 50.5) / 100 * grow))
    def dot(x, y, r, c):
        (x, y), r = at(x, y), r / 100 * grow * box
        d.ellipse((x - r, y - r, x + r, y + r), fill=c)
    arc = [(51.5 + 16.5 * math.cos(math.radians(a)), 42.5 + 16.5 * math.sin(math.radians(a))) for a in range(-90, 91, 2)]
    for path in ([(33, 75), (33, 26), *arc, (46, 59)], [(53, 60), (68, 75)]):
        for (x1, y1), (x2, y2) in zip(path, path[1:]):
            steps = max(1, int(math.hypot(x2 - x1, y2 - y1) * box / 100 / 2))
            for i in range(steps + 1):
                dot(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, 5.25, WHITE)
    if n >= 24:
        dot(50.5, 42.5, 5.6, HIT)
    im.putalpha(shape)
    return im.resize((n, n), Image.BOX if n < 256 else Image.LANCZOS)


if __name__ == "__main__":
    sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
    imgs = [draw(n) for n in sizes]
    imgs[-1].save(HERE / "radar.ico", sizes=[(n, n) for n in sizes], append_images=imgs[:-1])
    draw(1024, 0.098).save(HERE / "radar.icns", append_images=[draw(n, 0.098) for n in (32, 64, 128, 256, 512)])
