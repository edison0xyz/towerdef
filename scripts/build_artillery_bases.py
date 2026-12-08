#!/usr/bin/env python3
"""
Creates clean turret-less Artillery tower base sprites (tower-artillery-base-1..4.png)
by removing the statically baked upper cannon/catapult while preserving the painted stone
fortress base & adding a 4x supersampled, beveled 3D swivel cupola collar on top.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "public" / "assets" / "sprites"


def clear_above(im: Image.Image, cutoff_y: int) -> Image.Image:
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(min(cutoff_y, h)):
        for x in range(w):
            px[x, y] = (0, 0, 0, 0)
    return out


def composite_cupola_ring(
    im: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    skirt_h: float,
    skirt_col: tuple[int, int, int, int],
    rim_outer: tuple[int, int, int, int],
    rim_hi: tuple[int, int, int, int],
    well_fill: tuple[int, int, int, int],
    rivet_col: tuple[int, int, int, int],
) -> None:
    """Renders an anti-aliased 3D swivel turret ring at 4x supersampling and composites cleanly."""
    ss = 4
    w, h = im.size
    layer = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    X, Y, RX, RY, SH = cx * ss, cy * ss, rx * ss, ry * ss, skirt_h * ss
    outline = (24, 22, 26, 255)
    ow = 1.6 * ss

    # 1. Cylindrical armored base skirt (gives real 3D height seated onto tower stonework)
    d.ellipse([X - RX - ow, Y + SH - RY - ow, X + RX + ow, Y + SH + RY + ow], fill=outline)
    d.rectangle([X - RX - ow, Y, X + RX + ow, Y + SH], fill=outline)
    d.ellipse([X - RX, Y + SH - RY, X + RX, Y + SH + RY], fill=skirt_col)
    d.rectangle([X - RX, Y, X + RX, Y + SH], fill=skirt_col)
    # Subtle vertical highlight on front-left of skirt
    d.rectangle([X - RX * 0.55, Y + 1, X - RX * 0.12, Y + SH + RY * 0.6], fill=rim_outer)

    # 2. Top beveled rim ring
    d.ellipse([X - RX - ow, Y - RY - ow, X + RX + ow, Y + RY + ow], fill=outline)
    d.ellipse([X - RX, Y - RY, X + RX, Y + RY], fill=rim_outer)
    d.ellipse([X - RX + 2.2 * ss, Y - RY + 1.4 * ss, X + RX - 2.2 * ss, Y + RY - 1.4 * ss], fill=rim_hi)

    # 3. Recessed pivot well with inner shadow
    d.ellipse([X - RX + 4.4 * ss, Y - RY + 2.6 * ss, X + RX - 4.4 * ss, Y + RY - 2.6 * ss], fill=well_fill)
    d.ellipse([X - 4.2 * ss, Y - 2.4 * ss, X + 4.2 * ss, Y + 2.4 * ss], fill=skirt_col)

    # 4. Corner brass/iron bolts
    for dx, dy in [(-RX + 3.2 * ss, 0), (RX - 3.2 * ss, 0), (0, -RY + 2.1 * ss), (0, RY - 2.1 * ss)]:
        r = 1.25 * ss
        d.ellipse([X + dx - r, Y + dy - r, X + dx + r, Y + dy + r], fill=rivet_col)

    down = layer.resize((w, h), Image.Resampling.LANCZOS)
    im.alpha_composite(down)


def build_base_1() -> None:
    hydra1 = Image.open(SPRITES / "tower-hydra-1.png").convert("RGBA")
    art1 = Image.open(SPRITES / "tower-artillery-1.png").convert("RGBA")
    out = clear_above(art1, 61)

    hp = hydra1.load()
    op = out.load()
    for y in range(48, 63):
        for x in range(46, 114):
            r, g, b, a = hp[x, y]
            if a > 20 and not (r > 175 and g > 100 and b < 85):
                nr = max(0, min(255, int(r * 0.94)))
                ng = max(0, min(255, int(g * 0.97)))
                nb = max(0, min(255, int(b * 1.05)))
                if y >= 55 or op[x, y][3] < 40:
                    op[x, y] = (nr, ng, nb, a)

    for y in range(44, 68):
        for x in range(0, 52):
            op[x, y] = (0, 0, 0, 0)

    composite_cupola_ring(
        out,
        cx=80,
        cy=55,
        rx=21,
        ry=9.5,
        skirt_h=4.0,
        skirt_col=(82, 54, 32, 255),
        rim_outer=(146, 98, 56, 255),
        rim_hi=(116, 76, 42, 255),
        well_fill=(52, 36, 24, 255),
        rivet_col=(236, 198, 108, 255),
    )
    out.save(SPRITES / "tower-artillery-base-1.png", "PNG", optimize=True)


def build_base_2_and_3() -> None:
    art3 = Image.open(SPRITES / "tower-artillery-3.png").convert("RGBA")

    def clean_keep() -> Image.Image:
        b = clear_above(art3, 63)
        px = b.load()
        # Trim any faint 1-2px horizontal carriage edge overhang at y=63..64
        for y in range(62, 66):
            for x in range(0, 52):
                px[x, y] = (0, 0, 0, 0)
            for x in range(96, 160):
                px[x, y] = (0, 0, 0, 0)
        return b

    # Center horizontally around x=80 so turret pivot is exact tower center (art3 base is shifted left by 7px!)
    def recenter_x(im: Image.Image, shift_x: int) -> Image.Image:
        canvas = Image.new("RGBA", im.size, (0, 0, 0, 0))
        canvas.paste(im, (shift_x, 0), im)
        return canvas

    base2 = recenter_x(clean_keep(), 7)
    composite_cupola_ring(
        base2,
        cx=80,
        cy=60,
        rx=18.5,
        ry=8.0,
        skirt_h=4.5,
        skirt_col=(92, 70, 44, 255),
        rim_outer=(196, 152, 66, 255),
        rim_hi=(132, 102, 58, 255),
        well_fill=(40, 38, 44, 255),
        rivet_col=(252, 218, 112, 255),
    )
    base2.save(SPRITES / "tower-artillery-base-2.png", "PNG", optimize=True)

    base3 = recenter_x(clean_keep(), 7)
    composite_cupola_ring(
        base3,
        cx=80,
        cy=60,
        rx=20.0,
        ry=8.5,
        skirt_h=5.0,
        skirt_col=(52, 62, 76, 255),
        rim_outer=(112, 128, 148, 255),
        rim_hi=(76, 88, 106, 255),
        well_fill=(28, 34, 44, 255),
        rivet_col=(248, 206, 92, 255),
    )
    base3.save(SPRITES / "tower-artillery-base-3.png", "PNG", optimize=True)


def build_base_4() -> None:
    art4 = Image.open(SPRITES / "tower-artillery-4.png").convert("RGBA")
    raw = clear_above(art4, 70)
    px = raw.load()
    for y in range(60, 80):
        for x in range(0, 49):
            px[x, y] = (0, 0, 0, 0)

    # Recenter obsidian base horizontally by +12px so spire axis sits cleanly at x=80
    base4 = Image.new("RGBA", raw.size, (0, 0, 0, 0))
    base4.paste(raw, (12, 0), raw)

    composite_cupola_ring(
        base4,
        cx=80,
        cy=66,
        rx=19.5,
        ry=8.2,
        skirt_h=5.5,
        skirt_col=(38, 44, 56, 255),
        rim_outer=(214, 162, 54, 255),
        rim_hi=(68, 76, 92, 255),
        well_fill=(22, 26, 34, 255),
        rivet_col=(255, 228, 126, 255),
    )
    base4.save(SPRITES / "tower-artillery-base-4.png", "PNG", optimize=True)


def main() -> None:
    build_base_1()
    build_base_2_and_3()
    build_base_4()
    print("Rebuilt supersampled centered tower-artillery-base-1..4.png")


if __name__ == "__main__":
    main()
