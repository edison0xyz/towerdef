#!/usr/bin/env python3
"""
Deterministic Texture Atlas packer for Castle Rush (Phaser 4 JSON Hash format).
Reads SPRITE_KEYS from src/render/spriteManager.ts, packs every sprite with 2px edge
extrusion + 2px transparent gutter into a single power-of-two WebGL atlas (<= 2048x2048),
and emits public/assets/atlas/game-sprites.png + game-sprites.json.
"""
import json
import os
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPRITE_MANAGER = ROOT / "src" / "render" / "spriteManager.ts"
SPRITES_DIR = ROOT / "public" / "assets" / "sprites"
OUT_DIR = ROOT / "public" / "assets" / "atlas"
ATLAS_IMG = OUT_DIR / "game-sprites.png"
ATLAS_JSON = OUT_DIR / "game-sprites.json"

EXTRUDE = 2
PADDING = 2
MAX_DIM = 2048


def parse_sprite_keys() -> list[str]:
    text = SPRITE_MANAGER.read_text(encoding="utf-8")
    m = re.search(r"export const SPRITE_KEYS\s*=\s*\[(.*?)\]\s*as const", text, re.S)
    if not m:
        raise RuntimeError("Could not locate SPRITE_KEYS in spriteManager.ts")
    return re.findall(r"'([^']+)'", m.group(1))


def paste_extruded(canvas: Image.Image, im: Image.Image, x: int, y: int, extrude: int) -> None:
    w, h = im.size
    canvas.paste(im, (x, y))
    if extrude <= 0:
        return
    # Top & bottom edge extrusion
    top = im.crop((0, 0, w, 1))
    bot = im.crop((0, h - 1, w, h))
    for i in range(1, extrude + 1):
        canvas.paste(top, (x, y - i))
        canvas.paste(bot, (x, y + h - 1 + i))
    # Left & right edge extrusion (including corners)
    left = canvas.crop((x, y - extrude, x + 1, y + h + extrude))
    right = canvas.crop((x + w - 1, y - extrude, x + w, y + h + extrude))
    for i in range(1, extrude + 1):
        canvas.paste(left, (x - i, y - extrude))
        canvas.paste(right, (x + w - 1 + i, y - extrude))


def next_pow2(n: int) -> int:
    p = 1
    while p < n:
        p <<= 1
    return p


def main() -> None:
    keys = parse_sprite_keys()
    items: list[tuple[str, Image.Image]] = []
    for k in keys:
        p = SPRITES_DIR / f"{k}.png"
        if not p.exists():
            raise FileNotFoundError(f"Missing sprite file: {p}")
        im = Image.open(p).convert("RGBA")
        items.append((k, im))

    # Add a tiny 8x8 solid white pixel block for batched untextured UI/health-bar sprites
    items.append(("__white", Image.new("RGBA", (8, 8), (255, 255, 255, 255))))

    # Sort tallest first, then widest, then key name (deterministic)
    items.sort(key=lambda kv: (-kv[1].size[1], -kv[1].size[0], kv[0]))

    margin = EXTRUDE + PADDING
    placements: list[tuple[str, Image.Image, int, int]] = []
    cursor_x = margin
    cursor_y = margin
    shelf_h = 0
    used_w = 0
    used_h = 0

    for key, im in items:
        w, h = im.size
        cell_w = w + margin * 2
        cell_h = h + margin * 2
        if cursor_x + w + margin > MAX_DIM:
            cursor_x = margin
            cursor_y += shelf_h + margin
            shelf_h = 0
        if cursor_y + h + margin > MAX_DIM:
            raise RuntimeError(f"Atlas exceeded {MAX_DIM}x{MAX_DIM} while packing {key}")
        placements.append((key, im, cursor_x, cursor_y))
        used_w = max(used_w, cursor_x + w + margin)
        used_h = max(used_h, cursor_y + h + margin)
        shelf_h = max(shelf_h, h + margin)
        cursor_x += w + margin * 2

    atlas_w = min(MAX_DIM, next_pow2(used_w))
    atlas_h = min(MAX_DIM, next_pow2(used_h))

    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for key, im, x, y in placements:
        w, h = im.size
        paste_extruded(atlas, im, x, y, EXTRUDE)
        frames[key] = {
            "frame": {"x": x, "y": y, "w": w, "h": h},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
            "sourceSize": {"w": w, "h": h},
        }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    atlas.save(ATLAS_IMG, "PNG", optimize=True)

    meta = {
        "frames": frames,
        "meta": {
            "app": "Castle Rush Atlas Packer",
            "version": "1.0",
            "image": ATLAS_IMG.name,
            "format": "RGBA8888",
            "size": {"w": atlas_w, "h": atlas_h},
            "scale": "1",
        },
    }
    ATLAS_JSON.write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    print(
        f"Packed {len(frames)} frames into {ATLAS_IMG.relative_to(ROOT)} "
        f"({atlas_w}x{atlas_h}, {ATLAS_IMG.stat().st_size:,} bytes; "
        f"json {ATLAS_JSON.stat().st_size:,} bytes)"
    )


if __name__ == "__main__":
    main()
