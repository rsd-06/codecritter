"""CodeCritter brand: the deadpan black cat head (our own Cat, characters/cat.ts) + the two-tone pixel wordmark.

    .venv\\Scripts\\python.exe tools\\logo.py            # writes every site / README asset below
    .venv\\Scripts\\python.exe tools\\logo.py --sheet X  # (dev) preview sheet (mark, small sizes, tiles, lockup) to X.png

Outputs:
    site/public/logo-mark.svg  logo.svg (mark + wordmark)
    site/public/favicon-16.png favicon-32.png apple-touch-icon.png icon-192.png icon-512.png
    site/public/media/og.png + og-download.png (1200x630: logo + the Cat and Dog rendered by the engine)
    docs/media/logo-cat.png + logo-cat-dark.png (README, light / dark)
tools/make_icons.py imports the same mark for the app icon (build/) and the tray icons (resources/tray/).

The mark is drawn as pixels, not traced: HEAD32 is the hand-tuned 32x32 head and HEAD16 a separately hand-tuned
16x16 one (a 32 -> 16 downscale turns the half-lidded eyes into mush). Upscale with NEAREST only.
A one-pixel cream rim around the brown line art keeps the black cat readable on dark backgrounds.
"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "site" / "public"
MEDIA = ROOT / "docs" / "media"
OUT = ROOT / "tools" / "out"

# Cat palette (src/shared/defaults.ts `cat`) plus a few logo-only tones.
PAL = {
    "O": (106, 68, 52, 255),  # warm brown line art (outline)
    "b": (23, 22, 28, 255),  # black coat
    "s": (12, 11, 16, 255),  # coat shade
    "h": (46, 43, 56, 255),  # coat sheen (light from the top left)
    "m": (33, 31, 40, 255),  # muzzle (belly key)
    "w": (255, 246, 222, 255),  # eye white
    "k": (22, 18, 26, 255),  # pupil
    "p": (240, 140, 168, 255),  # pink inner ear / nose
    "P": (196, 96, 126, 255),  # deeper pink
}
RIM = (255, 244, 224, 255)  # cream sticker rim
INK = (38, 32, 46)  # brand ink (site cat theme)
ACCENT = (168, 54, 95)  # brand rose
INK_DARK = (241, 234, 244)
ACCENT_DARK = (240, 140, 168)
TILE = (240, 140, 168, 255)  # app-icon tile (rose, from the pink ear)
TILE_EDGE = (196, 96, 126, 255)
PAGE = (250, 246, 248, 255)  # light page (site cat theme --bg)
PAGE_DOTS = (238, 222, 230, 255)

# ------------------------------------------------------------------------------ the head

# 32x32, hand-tuned. Left ear upright with a dark inner, right ear tilted out with the pink inner (as in cat.ts);
# heavy flat lids over two rows of white with the pupils peeking out under them; tiny pink nose, flat mouth.
HEAD32 = [
    "................................",
    "................................",
    "......O.........................",
    ".....ObO....................OO..",
    ".....ObbO..................ObbO.",
    ".....ObsbO...............OObpbO.",
    ".....ObssbO............OObbppbO.",
    ".....ObsssbO..........ObbbpppbO.",
    "....ObbbssbbO.......OObbbPpppbO.",
    "....ObbbbbbbbOOOOOOObbbbbbPPbO..",
    "....ObbbbbbbbbbbbbbbbbbbbbbbO...",
    "....ObbbbbhhhbbbbbbbbbbbbbbbO...",
    "....ObbbhhbbbbbbbbbbbbbbbbbbO...",
    "...ObbbbbbbbbbbbbbbbbbbbbbbbO...",
    "...ObbbbbbbbbbbbbbbbbbbbbbbbO...",
    "...ObbbbbbbbbbbbbbbbbbbbbbbbO...",
    "...ObbbbbbbbbbbbbbbbbbbbbbbbO...",
    "...ObOOOOOOOOObbbbOOOOOOOOObO...",
    "..ObbbwwwwkkwwbbbbwwkkwwwwbbbO..",
    "..ObbbbwwwwwwwbbbbwwwwwwwbbbbO..",
    "..ObbbbOOOOOObbbbbbOOOOOObbbbO..",
    "...ObbbbbbbbbmmppmmbbbbbbbbbO...",
    "...ObbbbbbbbmmmPPmmmbbbbbbbbO...",
    "...ObbbbbbbbmmOOOOmmbbbbbbbbO...",
    "....ObbbbbbbbmmmmmmbbbbbbbbO....",
    "....OsbbbbbbbbbbbbbbbbbbbbsO....",
    ".....OsbbbbbbbbbbbbbbbbbbsO.....",
    "......OssbbbbbbbbbbbbbbssO......",
    ".......OOssbbbbbbbbbbssOO.......",
    ".........OOssssssssssOO.........",
    "...........OOOOOOOOOO...........",
    "................................",
]

# 16x16, hand-tuned (not a downscale): one-pixel pupils under the lids, two-row eyes, pink ear + nose.
HEAD16 = [
    "................",
    "................",
    "..O.........OO..",
    ".ObO.......ObbO.",
    ".ObsOOOOOOObpbO.",
    ".ObbbbbbbbbppbO.",
    ".ObbhhbbbbbbbbO.",
    ".ObOOOObbOOOObO.",
    ".ObwwkwbbwkwwbO.",
    ".ObbwwwbbwwwbbO.",
    ".ObbbbbppbbbbbO.",
    ".ObbbbmOOmbbbbO.",
    "..OsbbbbbbbbsO..",
    "...OssbbbbssO...",
    "....OOOOOOOO....",
    "................",
]


def grid_image(rows: list[str], pal: dict[str, tuple[int, int, int, int]] = PAL) -> Image.Image:
    im = Image.new("RGBA", (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c in pal:
                im.putpixel((x, y), pal[c])
    return im


def with_rim(im: Image.Image, color=RIM, diag: bool = True) -> Image.Image:
    """One-pixel rim around every opaque pixel (needs a transparent margin in `im`)."""
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    src = im.load()
    dst = out.load()
    nb = [(-1, 0), (1, 0), (0, -1), (0, 1)] + ([(-1, -1), (1, -1), (-1, 1), (1, 1)] if diag else [])
    for y in range(im.height):
        for x in range(im.width):
            if src[x, y][3]:
                continue
            if any(0 <= x + dx < im.width and 0 <= y + dy < im.height and src[x + dx, y + dy][3] for dx, dy in nb):
                dst[x, y] = color
    out.alpha_composite(im)
    return out


def head32(rim: bool = True) -> Image.Image:
    im = grid_image(HEAD32)
    return with_rim(im) if rim else im


def head16(rim: bool = True) -> Image.Image:
    im = grid_image(HEAD16)
    return with_rim(im, diag=False) if rim else im


def template(rows: list[str]) -> Image.Image:
    """macOS menu-bar template: solid black head, eyes / pink ear / nose cut out (alpha carries the shape)."""
    pal = {c: (0, 0, 0, 255) for c in "Obshmk"}
    return grid_image(rows, pal)


# ------------------------------------------------------------------------------ mark + tiles
# Explored: bare head, head on a rose badge, head + raised paw. The bare head with the cream rim won (cleanest at
# 16 px, reads on light and dark); the rose badge survives only as the app-icon / PWA tile below.


def mark() -> Image.Image:
    return head32()


def pixel_rounded(n: int, fill, edge=None, cut=(3, 1, 1)) -> Image.Image:
    """n x n square with stepped pixel corners; optional 1 px edge colour."""
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    px = im.load()
    for y in range(n):
        for x in range(n):
            ey, ex = min(y, n - 1 - y), min(x, n - 1 - x)
            if not (ey < len(cut) and ex < cut[ey]):
                px[x, y] = fill
    if edge:
        out = im.copy()
        po = out.load()
        for y in range(n):
            for x in range(n):
                if px[x, y][3] and any(
                    not (0 <= x + dx < n and 0 <= y + dy < n) or not px[x + dx, y + dy][3]
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                ):
                    po[x, y] = edge
        im = out
    return im


def rounded_bg(px: int, color, radius: float = 0.22) -> Image.Image:
    ss = 4  # supersample the mask for clean corners
    mask = Image.new("L", (px * ss, px * ss), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, px * ss - 1, px * ss - 1), radius=int(px * ss * radius), fill=255)
    bg = Image.new("RGBA", (px, px), color)
    bg.putalpha(mask.resize((px, px), Image.LANCZOS))
    return bg


def tile_icon(px: int) -> Image.Image:
    """App / PWA icon: rose rounded square with the head. <= 48 px: the hand-tuned 16 grid on a pixel tile
    (scaled by an integer); larger: a smooth tile with a darker ring and the 32 grid scaled by an integer."""
    if px <= 48:
        g, k = (16, px // 16) if px % 16 == 0 else (px, 1)
        base = pixel_rounded(g, TILE, TILE_EDGE, (2, 1) if g >= 24 else (1,))
        base.alpha_composite(head16(rim=False), ((g - 16) // 2, (g - 16) // 2))
        return up(base, k)
    edge = max(1, px // 64)
    tile = rounded_bg(px, TILE_EDGE)
    tile.alpha_composite(rounded_bg(px - 2 * edge, TILE), (edge, edge))
    k = max(1, round(px * 0.80 / 32))
    h = up(head32(), k)
    tile.alpha_composite(h, ((px - h.width) // 2, (px - h.height) // 2))
    return tile


# ------------------------------------------------------------------------------ wordmark

GL = {
    "C": [".####.", "#....#", "#.....", "#.....", "#.....", "#....#", ".####."],
    "o": [None, None, ".###.", "#...#", "#...#", "#...#", ".###."],
    "d": ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
    "e": [None, None, ".###.", "#...#", "#####", "#....", ".####"],
    "r": [None, None, "#.##.", "##..#", "#....", "#....", "#...."],
    "i": ["#", None, "#", "#", "#", "#", "#"],
    "t": [None, ".#..", "####", ".#..", ".#..", ".#..", "..##"],
}


def wordmark(text: str = "CodeCritter", bold_from: int = 4) -> tuple[dict[tuple[int, int], str], int]:
    """{(x,y): 'a'|'b'} font pixels (7 rows) and width. Letters from bold_from on are emboldened."""
    out: dict[tuple[int, int], str] = {}
    x = 0
    for i, ch in enumerate(text):
        bold = i >= bold_from
        rows = GL[ch]
        w = max(len(r) for r in rows if r)
        for y, r in enumerate(rows):
            for dx, c in enumerate(r or ""):
                if c == "#":
                    out[(x + dx, y)] = "b" if bold else "a"
                    if bold:
                        out[(x + dx + 1, y)] = "b"
        x += w + (1 if bold else 0) + 1
    return out, x - 1


# ------------------------------------------------------------------------------ rasters


def up(im: Image.Image, k: int) -> Image.Image:
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


FP = 2  # wordmark font pixel = 2 mark pixels
GAP = 4


def _word_top(n: int) -> int:
    return (n - 7 * FP) // 2


def lockup(k: int, ink=INK, accent=ACCENT) -> Image.Image:
    """Mark (n x n grid) + wordmark (font pixel = 2 grid px) on one grid, upscaled by k."""
    m = mark()
    n = m.height
    px, w = wordmark()
    cv = Image.new("RGBA", (m.width + GAP + w * FP, n), (0, 0, 0, 0))
    cv.alpha_composite(m, (0, 0))
    d = ImageDraw.Draw(cv)
    top = _word_top(n)
    for (x, y), kind in px.items():
        c = ink if kind == "a" else accent
        x0, y0 = m.width + GAP + x * FP, top + y * FP
        d.rectangle([x0, y0, x0 + FP - 1, y0 + FP - 1], fill=c + (255,))
    return up(cv, k)


def svg_paths(pixels: dict[tuple[int, int], str], colors: dict[str, str]) -> str:
    """Merge horizontal runs per colour key into one <path> each."""
    by: dict[str, list[tuple[int, int, int]]] = {}
    for y in sorted({y for _, y in pixels}):
        run = None
        for x in sorted(x for (x, yy) in pixels if yy == y):
            k = pixels[(x, y)]
            if run and run[0] == k and run[2] + 1 == x:
                run[2] = x
            else:
                if run:
                    by.setdefault(run[0], []).append((run[1], y, run[2] - run[1] + 1))
                run = [k, x, x]
        if run:
            by.setdefault(run[0], []).append((run[1], y, run[2] - run[1] + 1))
    return "".join(
        f'<path fill="{colors[k]}" d="' + "".join(f"M{x} {y}h{w}v1h-{w}z" for x, y, w in rs) + '"/>' for k, rs in by.items()
    )


def mark_pixels(im: Image.Image) -> tuple[dict[tuple[int, int], str], dict[str, str]]:
    pix, cols = {}, {}
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = im.getpixel((x, y))
            if a:
                hx = f"#{r:02x}{g:02x}{b:02x}"
                cols[hx] = hx
                pix[(x, y)] = hx
    return pix, cols


def _hex(c) -> str:
    return "#%02x%02x%02x" % tuple(c[:3])


def svg_mark() -> str:
    m = mark()
    pix, cols = mark_pixels(m)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {m.width} {m.height}" shape-rendering="crispEdges" '
        f'role="img" aria-label="CodeCritter">' + svg_paths(pix, cols) + "</svg>"
    )


def svg_word() -> tuple[str, int]:
    px, w = wordmark()
    return svg_paths(px, {"a": f"var(--ink,{_hex(INK)})", "b": f"var(--accent,{_hex(ACCENT)})"}), w


def svg_lockup() -> str:
    m = mark()
    n = m.height
    pix, cols = mark_pixels(m)
    wm, w = svg_word()
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {m.width + GAP + w * FP} {n}" shape-rendering="crispEdges" '
        f'role="img" aria-label="CodeCritter"><style>:root{{--ink:{_hex(INK)};--accent:{_hex(ACCENT)}}}'
        f"@media (prefers-color-scheme:dark){{:root{{--ink:{_hex(INK_DARK)};--accent:{_hex(ACCENT_DARK)}}}}}</style>"
        + svg_paths(pix, cols)
        + f'<g transform="translate({m.width + GAP} {_word_top(n)}) scale({FP})">{wm}</g></svg>'
    )


def svg_header() -> str:
    """The inline header logo for site/*.html (wordmark colours follow the page's --ink / --accent)."""
    m = mark()
    n = m.height
    pix, cols = mark_pixels(m)
    wm, w = svg_word()
    W = m.width + GAP + w * FP
    return (
        f'<svg class="brand-logo" width="{W}" height="{n}" aria-hidden="true" focusable="false" viewBox="0 0 {W} {n}" '
        f'shape-rendering="crispEdges">' + svg_paths(pix, cols)
        + f'<g transform="translate({m.width + GAP} {_word_top(n)}) scale({FP})">{wm}</g></svg>'
    )


def sheet(out: Path) -> None:
    """Dev preview: mark, 32 and 16 px heads, tiles and the lockup on light and dark."""
    light, dark = PAGE, (20, 17, 26, 255)
    sh = Image.new("RGBA", (1100, 640), light)
    sh.alpha_composite(Image.new("RGBA", (1100, 320), dark), (0, 320))
    for row, (ink, acc) in enumerate(((INK, ACCENT), (INK_DARK, ACCENT_DARK))):
        y0 = row * 320
        sh.alpha_composite(up(mark(), 6), (20, y0 + 10))
        sh.alpha_composite(lockup(2, ink, acc), (240, y0 + 230))
        x = 240
        for im in (head32(), head16(), tile_icon(16), tile_icon(32)):
            sh.alpha_composite(im, (x, y0 + 20))
            x += im.width + 16
        sh.alpha_composite(tile_icon(256), (820, y0 + 32))
    sh.save(out.with_suffix(".png"))


# ------------------------------------------------------------------------------ OG images + asset writer

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
OG_CHARS = (("cat", 96), ("dog", 276))  # (character, x centre relative to the plate)


def font(size: int, bold: bool = True):
    from PIL import ImageFont

    for name in ("segoeuib.ttf" if bold else "segoeui.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def dusk_plate(w: int, h: int, px: int) -> Image.Image:
    """Dithered dusk sky with hills, drawn on a px-sized pixel grid (matches the site clips)."""
    import math
    import random

    stops = [(12, 18, 48), (28, 32, 96), (59, 42, 128), (122, 61, 150), (201, 90, 154), (242, 160, 123)]
    gw, gh = w // px, h // px
    im = Image.new("RGB", (gw, gh))
    for y in range(gh):
        pos = (y / gh) * (len(stops) - 1)
        i = min(len(stops) - 2, int(pos))
        f = pos - i
        for x in range(gw):
            thr = (BAYER[y & 3][x & 3] + 0.5) / 16
            im.putpixel((x, y), stops[i + 1] if f > thr else stops[i])
    rnd = random.Random(7)
    for _ in range(40):
        im.putpixel((rnd.randrange(gw), rnd.randrange(int(gh * 0.5))), (255, 255, 255) if rnd.random() < 0.3 else (154, 164, 232))
    for x in range(gw):
        hy = round(gh * 0.80 + math.sin(x / 11) * 3 + math.sin(x / 4.3) * 1.2)
        for y in range(hy, gh):
            im.putpixel((x, y), (20, 26, 74))
    return im.resize((w, h), Image.NEAREST).convert("RGBA")


def _og_base() -> tuple[Image.Image, ImageDraw.ImageDraw, Image.Image]:
    W, H = 1200, 630
    im = Image.new("RGBA", (W, H), PAGE)
    d = ImageDraw.Draw(im)
    for y in range(8, H, 24):
        for x in range(8, W, 24):
            d.rectangle([x, y, x + 1, y + 1], fill=PAGE_DOTS)
    lk = lockup(4)
    im.alpha_composite(lk, (50, 70))
    return im, d, lk


def _og_plate(im: Image.Image, d: ImageDraw.ImageDraw) -> None:
    """Dusk plate with the Cat and Dog (rendered by the real engine via `npm run sprites:export`)."""
    ink = INK + (255,)
    px0, py0, pw, ph = 770, 55, 382, 520
    d.rectangle([px0 + 10, py0 + 10, px0 + pw + 10, py0 + ph + 10], fill=TILE)
    im.alpha_composite(dusk_plate(pw, ph, 3), (px0, py0))
    d.rectangle([px0, py0, px0 + pw, py0 + ph], outline=ink, width=3)
    for c, cx in OG_CHARS:
        spr = Image.open(OUT / c / "expr" / "happy.png").convert("RGBA")
        x0, y0, x1, y1 = spr.getbbox()
        # same cream rim as the logo so the black cat holds up against the night-blue hills
        spr = up(with_rim(spr.crop((x0 - 1, y0 - 1, x1 + 1, y1 + 1))), 3)
        im.alpha_composite(spr, (px0 + cx - spr.width // 2, py0 + ph - 30 - spr.height + 9))


def og_image() -> Image.Image:
    im, d, lk = _og_base()
    ink = INK + (255,)
    f = font(40)
    y = 70 + lk.height + 40
    for line in ("A pixel desktop companion that", "reacts to your typing, your cursor", "and your AI coding agents."):
        d.text((74, y), line, font=f, fill=ink)
        y += 54
    bx, by = 74, 470
    d.rectangle([bx + 6, by + 6, bx + 330 + 6, by + 62 + 6], fill=ink)
    d.rectangle([bx, by, bx + 330, by + 62], fill=ACCENT + (255,), outline=ink, width=3)
    d.text((bx + 24, by + 10), "Free and open source", font=font(27, False), fill=(255, 255, 255, 255))
    d.text((74, 565), "MIT  |  Windows  |  macOS and Linux (beta)", font=font(24, False), fill=(93, 80, 105, 255))
    _og_plate(im, d)
    return im


def og_download_image() -> Image.Image:
    im, d, lk = _og_base()
    ink = INK + (255,)
    muted = (93, 80, 105, 255)
    d.text((74, 70 + lk.height + 36), "Download CodeCritter", font=font(54), fill=ink)
    d.text((74, 70 + lk.height + 108), "Free pixel desktop companion", font=font(34, False), fill=muted)
    d.text((74, 70 + lk.height + 152), "for developers and AI coding agents.", font=font(34, False), fill=muted)
    x = 74
    for label in ("Windows", "macOS", "Linux"):
        f = font(28)
        w = int(d.textlength(label, font=f)) + 44
        d.rectangle([x + 5, 470 + 5, x + w + 5, 470 + 56 + 5], fill=ink)
        d.rectangle([x, 470, x + w, 470 + 56], fill=ACCENT + (255,), outline=ink, width=3)
        d.text((x + 22, 470 + 9), label, font=f, fill=(255, 255, 255, 255))
        x += w + 28
    d.text((74, 565), "Free and open source  |  MIT", font=font(24, False), fill=muted)
    _og_plate(im, d)
    return im


def write_all() -> None:
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / "logo-mark.svg").write_text(svg_mark(), encoding="utf8")
    (PUB / "logo.svg").write_text(svg_lockup(), encoding="utf8")
    head16().save(PUB / "favicon-16.png", optimize=True)
    head32().save(PUB / "favicon-32.png", optimize=True)
    # apple touch: full-bleed rose (iOS rounds the corners itself), head 5x
    at = Image.new("RGBA", (180, 180), TILE)
    h = up(head32(), 5)
    at.alpha_composite(h, ((180 - h.width) // 2, (180 - h.height) // 2 + 5))
    at.save(PUB / "apple-touch-icon.png", optimize=True)
    tile_icon(512).save(PUB / "icon-512.png", optimize=True)
    tile_icon(192).save(PUB / "icon-192.png", optimize=True)
    og_image().convert("RGB").save(PUB / "media" / "og.png", optimize=True)
    og_download_image().convert("RGB").save(PUB / "media" / "og-download.png", optimize=True)
    lockup(8).save(MEDIA / "logo-cat.png", optimize=True)
    # README <picture> dark variant: "Code" in the cat's cream rim colour so it reads on dark pages
    lockup(8, RIM[:3], ACCENT).save(MEDIA / "logo-cat-dark.png", optimize=True)
    (OUT / "header-logo.svg").parent.mkdir(parents=True, exist_ok=True)
    (OUT / "header-logo.svg").write_text(svg_header(), encoding="utf8")


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--sheet":
        sheet(Path(sys.argv[2]))
    else:
        write_all()
