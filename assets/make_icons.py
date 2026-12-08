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
    if n >= 128:
        d.rounded_rectangle((m, m, S - m - 1, S - m - 1), box * 0.23, outline=EDGE, width=round(box * 0.014))
    small = n < 32  # fewer and thicker lines
    grow, w = (1.12 if small else 1.05 if n < 64 else 1) * box / 100, 8 if small else 6 if n < 64 else 4.5
    c = S / 2
    P = S / n  # drawing pixels per icon pixel
    hint = n <= 48  # small: every edge on a whole pixel, or the taskbar shows a soft, grey ring
    def px(v):  # a length in icon pixels, whole
        return max(1, round(v * grow / P)) * P
    def ring(d, r, w, fill):
        if hint:
            o = round((r + w / 2) * grow / P) * P
            for x, f in ((o, fill), (o - px(w), 0)):
                d.ellipse((c - x, c - x, c + x, c + x), fill=f)
            return
        for x in (r + w / 2, r - w / 2):
            d.ellipse((c - x * grow, c - x * grow, c + x * grow, c + x * grow), fill=fill if x > r else 0)
    def paint(mask, color):
        im.paste(Image.new("RGB", (S, S), color), (0, 0), mask)
    sweep = Image.new("L", (S, S), 0)
    e = ImageDraw.Draw(sweep)
    for a in range(180):  # it fades away behind the needle
        e.pieslice((c - 34 * grow, c - 34 * grow, c + 34 * grow, c + 34 * grow), -135 + a / 2, -134.4 + a / 2, fill=round(230 * a / 180))
    paint(sweep, HIT)
    if not small:
        inner = Image.new("L", (S, S), 0)
        ring(ImageDraw.Draw(inner), 18, 3, 128)
        paint(inner, HIT)
    lines = Image.new("L", (S, S), 0)
    e = ImageDraw.Draw(lines)
    ring(e, 34, w, 255)
    end = c + 33 * grow * math.cos(math.radians(45)), c - 33 * grow * math.sin(math.radians(45))
    lw = px(w) if hint else round(w * grow)
    e.line((c, c, *end), fill=255, width=round(lw))
    e.ellipse((c - lw / 2, c - lw / 2, c + lw / 2, c + lw / 2), fill=255)
    paint(lines, HIT)
    x, y, q = c - 14 * grow, c + 10 * grow, (8 if small else 6) * grow
    if hint:  # the dot: a whole number of pixels across, on the pixel grid
        q2 = max(2, round(2 * q / P)); x = round(x / P - q2 / 2) * P + q2 * P / 2; y = round(y / P - q2 / 2) * P + q2 * P / 2; q = q2 * P / 2
    d.ellipse((x - q, y - q, x + q, y + q), fill=WHITE)
    im.putalpha(shape)
    return im.resize((n, n), Image.BOX if n < 256 else Image.LANCZOS)


if __name__ == "__main__":
    sizes = [16, 20, 24, 30, 32, 36, 40, 42, 48, 60, 64, 128, 256]
    imgs = [draw(n) for n in sizes]
    imgs[-1].save(HERE / "radar.ico", sizes=[(n, n) for n in sizes], append_images=imgs[:-1])
    draw(1024, 0.098).save(HERE / "radar.icns", append_images=[draw(n, 0.098) for n in (32, 64, 128, 256, 512)])
