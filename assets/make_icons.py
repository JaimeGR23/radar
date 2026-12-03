"""Draws the icon once per size, on whole pixels, so it stays sharp when small. Needs Pillow: python assets/make_icons.py"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
BLUE, WHITE, HIT = (37, 99, 235, 255), (255, 255, 255, 255), (255, 212, 59, 255)


def draw(n: int, margin: float = 0.0) -> Image.Image:
    k = 8 if n >= 256 else 32
    S = n * k
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    m = round(n * margin) * k
    box = S - 2 * m
    d.rounded_rectangle((m, m, S - m - 1, S - m - 1), box * 0.23, fill=BLUE)
    px = lambda f, least=1: max(least, round(f * box / k)) * k  # whole pixels
    c = S / 2
    r, w = px(0.33), px(0.115, 2)
    d.ellipse((c - r, c - r, c + r, c + r), fill=WHITE)
    d.ellipse((c - r + w, c - r + w, c + r - w, c + r - w), fill=BLUE)
    a, hit = math.radians(45), px(0.145, 2)
    x, y = c + (r - w / 2) * math.cos(a), c - (r - w / 2) * math.sin(a)
    gap = hit + px(0.06)
    d.ellipse((x - gap, y - gap, x + gap, y + gap), fill=BLUE)
    d.ellipse((x - hit, y - hit, x + hit, y + hit), fill=HIT)
    dot = px(0.085) if n >= 24 else k * 1.0
    d.ellipse((c - dot, c - dot, c + dot, c + dot), fill=WHITE)
    return im.resize((n, n), Image.BOX if n < 256 else Image.LANCZOS)


if __name__ == "__main__":
    sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
    imgs = [draw(n) for n in sizes]
    imgs[-1].save(HERE / "radar.ico", sizes=[(n, n) for n in sizes], append_images=imgs[:-1])
    draw(1024, 0.098).save(HERE / "radar.icns", append_images=[draw(n, 0.098) for n in (32, 64, 128, 256, 512)])
