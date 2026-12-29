"""Build the generated image assets.

    .venv\\Scripts\\python.exe tools\\make_icons.py          # (or .venv/bin/python) brand icons; no sprite export needed
    npm run sprites:export                             # renders tools/out/ with the real engine (Node), then
    .venv\\Scripts\\python.exe tools\\make_icons.py media    # README expression galleries + GIFs

Outputs (all committed):
    icons: build/icon.png (1024) build/icon-512.png build/icon.ico (16-256) build/icon.icns  (rose tile + cat head)
           resources/tray/cat-{16,32}.png + @2x, catTemplate[@2x].png (macOS template)   (one brand set for all characters)
    media: docs/media/gallery-<char>.png and docs/media/<char>-{idle,knead,hop,sleep}.gif

The brand mark itself (hand-tuned 16 / 32 px cat heads) lives in tools/logo.py.
Scaling policy: upscale with NEAREST only (crisp pixels); downscale with BOX (area average).
"""

from __future__ import annotations

import json
import struct
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from logo import HEAD16, HEAD32, head16, head32, template, tile_icon, up

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tools" / "out"
BUILD = ROOT / "build"
TRAY = ROOT / "resources" / "tray"
MEDIA = ROOT / "docs" / "media"
for d in (BUILD, TRAY, MEDIA):
    d.mkdir(parents=True, exist_ok=True)

# README media shows only the original characters (Stitch / Yoda are fan art: text-only in the README)
CHARS = ("cat", "dog", "owl", "frog", "count")
PAGE_BG = (38, 42, 56, 255)


def manifest() -> dict:
    return json.loads((OUT / "manifest.json").read_text())


def frame(char: str, group: str, name: str) -> Image.Image:
    return Image.open(OUT / char / group / f"{name}.png").convert("RGBA")


def png_bytes(im: Image.Image) -> bytes:
    b = BytesIO()
    im.save(b, "PNG", optimize=True)
    return b.getvalue()


def write_ico(path: Path, images: dict[int, Image.Image]) -> None:
    """ICO with PNG-compressed entries (so each size is rendered crisply instead of resampled by Pillow)."""
    entries = [(s, png_bytes(im)) for s, im in sorted(images.items())]
    out = bytearray(struct.pack("<HHH", 0, 1, len(entries)))
    offset = 6 + 16 * len(entries)
    for size, data in entries:
        out += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    for _, data in entries:
        out += data
    path.write_bytes(bytes(out))


def write_icns(path: Path, images: dict[str, Image.Image]) -> None:
    body = b""
    for kind, im in images.items():
        data = png_bytes(im)
        body += kind.encode("ascii") + struct.pack(">I", len(data) + 8) + data
    path.write_bytes(b"icns" + struct.pack(">I", len(body) + 8) + body)


def build_icons() -> None:
    tile_icon(1024).save(BUILD / "icon.png", optimize=True)
    tile_icon(512).save(BUILD / "icon-512.png", optimize=True)
    write_ico(BUILD / "icon.ico", {s: tile_icon(s) for s in (16, 24, 32, 48, 64, 128, 256)})
    write_icns(
        BUILD / "icon.icns",
        {"icp4": tile_icon(16), "icp5": tile_icon(32), "icp6": tile_icon(64), "ic07": tile_icon(128),
         "ic08": tile_icon(256), "ic09": tile_icon(512), "ic10": tile_icon(1024)},
    )
    # `npx tauri icon build/icon.png` resamples the 1024 master for every size; put the pixel-exact small sizes back
    tauri = ROOT / "src-tauri" / "icons"
    if tauri.is_dir():
        (tauri / "icon.ico").write_bytes((BUILD / "icon.ico").read_bytes())
        (tauri / "icon.icns").write_bytes((BUILD / "icon.icns").read_bytes())
        tile_icon(32).save(tauri / "32x32.png", optimize=True)
        tile_icon(64).save(tauri / "64x64.png", optimize=True)
    # Windows / Linux: coloured heads with the cream rim (reads on light and dark taskbars); the 32 px head is the
    # hand-tuned grid, not an upscale of the 16.
    h16, h32 = head16(), head32()
    h16.save(TRAY / "cat-16.png", optimize=True)
    h32.save(TRAY / "cat-16@2x.png", optimize=True)
    h32.save(TRAY / "cat-32.png", optimize=True)
    up(h32, 2).save(TRAY / "cat-32@2x.png", optimize=True)
    # macOS: template images (black + alpha; the menu bar tints them for light / dark)
    template(HEAD16).save(TRAY / "catTemplate.png", optimize=True)
    template(HEAD32).save(TRAY / "catTemplate@2x.png", optimize=True)


# ----------------------------------------------------------------------------- README media


def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for name in ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def on_bg(im: Image.Image, scale: int, bg=PAGE_BG) -> Image.Image:
    big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    base = Image.new("RGBA", big.size, bg)
    base.alpha_composite(big)
    return base


def gallery(char: str) -> None:
    m = manifest()
    names = [e["name"] for e in m["entries"] if e["character"] == char and e["group"] == "expr"]
    cols, scale = 6, 3
    w, h = m["frame"]["w"] * scale, m["frame"]["h"] * scale
    label_h, pad = 26, 10
    rows = -(-len(names) // cols)
    sheet = Image.new("RGBA", (cols * (w + pad) + pad, rows * (h + label_h + pad) + pad), PAGE_BG)
    d = ImageDraw.Draw(sheet)
    f = font(15)
    for i, n in enumerate(names):
        x = pad + (i % cols) * (w + pad)
        y = pad + (i // cols) * (h + label_h + pad)
        sheet.alpha_composite(frame(char, "expr", n).resize((w, h), Image.NEAREST), (x, y))
        tw = d.textlength(n, font=f)
        d.text((x + (w - tw) / 2, y + h + 4), n, fill=(220, 224, 235, 255), font=f)
    sheet.save(MEDIA / f"gallery-{char}.png", optimize=True)


def anim_frames(char: str, prefix: str) -> list[tuple[Image.Image, int]]:
    es = [e for e in manifest()["entries"] if e["character"] == char and e["group"] == "anim" and e["name"].startswith(prefix + "_")]
    return [(frame(char, "anim", e["name"]), e.get("ms", 100)) for e in es]


def draw_zzz(im: Image.Image, step: int) -> Image.Image:
    """Pixel 'z' glyphs floating up from the head (sleep animation); drawn on the 64x72 frame."""
    im = im.copy()
    px = im.load()
    z = ["#####", "   # ", "  #  ", " #   ", "#####"]
    small = ["###", " # ", "###"]
    for n, (glyph, x, y) in enumerate(((small, 44, 38), (z, 49, 30), (small, 56, 22))):
        age = (step - n) % 6
        if age > 3:
            continue
        for j, row in enumerate(glyph):
            for i, ch in enumerate(row):
                xx, yy = x + i - age // 2, y + j - age
                if ch == "#" and 0 <= xx < im.width and 0 <= yy < im.height:
                    px[xx, yy] = (235, 240, 255, 255)
    return im


def gifs() -> None:
    for c in CHARS:
        for name in ("idle", "knead", "hop"):
            fr = anim_frames(c, name)
            # variable durations: write each frame with its own duration
            rgb = [on_bg(im, 4).convert("RGB").convert("P", palette=Image.ADAPTIVE, colors=64) for im, _ in fr]
            rgb[0].save(MEDIA / f"{c}-{name}.gif", save_all=True, append_images=rgb[1:],
                        duration=[ms for _, ms in fr], loop=0, disposal=1)
        sl = anim_frames(c, "sleep")
        rgb = [on_bg(draw_zzz(im, i), 4).convert("RGB").convert("P", palette=Image.ADAPTIVE, colors=64)
               for i, (im, _) in enumerate(sl)]
        rgb[0].save(MEDIA / f"{c}-sleep.gif", save_all=True, append_images=rgb[1:],
                    duration=[ms for _, ms in sl], loop=0, disposal=1)


def expand(frames: list[tuple[Image.Image, int]], step: int = 20) -> list[Image.Image]:
    """Time-expand variable-duration frames to a fixed step (so two timelines can be combined)."""
    out: list[Image.Image] = []
    for im, ms in frames:
        out += [im] * max(1, round(ms / step))
    return out


def hero() -> None:
    """docs/media/hero.gif: the Cat and the Dog side by side, idling twice then hopping (offset so they alternate)."""
    step = 20
    a = expand(anim_frames("cat", "idle") * 2 + anim_frames("cat", "hop"), step)
    b = expand(anim_frames("dog", "hop") + anim_frames("dog", "idle") * 2, step)
    n = max(len(a), len(b))
    a += [a[-1]] * (n - len(a))
    b += [b[-1]] * (n - len(b))
    m = manifest()
    w, h = m["frame"]["w"], m["frame"]["h"]
    frames = []
    for x, y in zip(a, b):
        im = Image.new("RGBA", (w * 2 + 8, h), (0, 0, 0, 0))
        im.alpha_composite(x, (0, 0))
        im.alpha_composite(y, (w + 8, 0))
        frames.append(im)
    # merge consecutive identical frames into longer durations (smaller GIF)
    seq: list[tuple[Image.Image, int]] = []
    for f in frames:
        if seq and seq[-1][0].tobytes() == f.tobytes():
            seq[-1] = (seq[-1][0], seq[-1][1] + step)
        else:
            seq.append((f, step))
    rgb = [on_bg(f, 4).convert("RGB").convert("P", palette=Image.ADAPTIVE, colors=64) for f, _ in seq]
    rgb[0].save(MEDIA / "hero.gif", save_all=True, append_images=rgb[1:], duration=[d for _, d in seq], loop=0, disposal=1)


if __name__ == "__main__":
    if sys.argv[1:] == ["media"]:
        for c in CHARS:
            gallery(c)
        gifs()
        hero()
        print("galleries + GIFs written to docs/media/")
    else:
        build_icons()
        print("icons written to build/ and resources/tray/")
