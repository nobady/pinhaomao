"""Clean tiny magenta edge residues on master 512x512 cat sprite sheets and
compile compact quantized runtime atlases for Web & Douyin Mini-Game:
  1. public/cats/sub/{breed}-anim.png  (8x7 = 56 cells @ 160x160 = 1280x1120, all 12 actions)
  2. public/cats/{breed}.png           (4x3 = 12 cells @ 160x160 = 640x480, compact preview/portraits)
"""

from collections import deque
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MASTER_ROOT = ROOT / "assets" / "cats"
PUBLIC_CATS = ROOT / "public" / "cats"
PUBLIC_SUB = PUBLIC_CATS / "sub"

BREED_MAP = [
    ("daju", "orange"),
    ("buou", "ragdoll"),
    ("sanhua", "calico"),
    ("nainiu", "tuxedo"),
    ("xianluo", "siamese"),
    ("yinjiancheng", "silver"),
]

# Exact 56-slot layout (8 cols x 7 rows, zero wasted cells) matching src/render/catArt.ts
ANIM_LAYOUT = [
    ("idle", 4),   # slots 0..3
    ("sit", 4),    # slots 4..7
    ("sleep", 4),  # slots 8..11
    ("eat", 4),    # slots 12..15
    ("happy", 4),  # slots 16..19
    ("drink", 4),  # slots 20..23
    ("meow", 4),   # slots 24..27
    ("purr", 4),   # slots 28..31
    ("walk", 6),   # slots 32..37
    ("play", 6),   # slots 38..43
    ("climb", 6),  # slots 44..49
    ("roll", 6),   # slots 50..55
]

CELL = 160
COLS = 8
ROWS = 7


def clean_magenta_residue(im: Image.Image) -> tuple[Image.Image, int]:
    """Iteratively remove tiny edge-touching magenta/purple shadow residues (min(r,b)-g >= 35)
    without ever touching warm peach-pink noses/tongues/ears (where b <= g + 15).
    """
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    # Seed from pixels bordering transparent background that have strong magenta excess
    removed = 0
    for _pass in range(6):
        to_clear = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                ms = min(r, b) - g
                if ms < 34 or b < g + 34:
                    continue
                # Check if touching transparent pixel (or strong enclosed magenta pocket)
                touches_bg = (
                    x == 0 or y == 0 or x == w - 1 or y == h - 1 or
                    px[x - 1, y][3] < 40 or px[x + 1, y][3] < 40 or
                    px[x, y - 1][3] < 40 or px[x, y + 1][3] < 40
                )
                if touches_bg or ms >= 60:
                    to_clear.append((x, y))
        if not to_clear:
            break
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        removed += len(to_clear)

    # Gentle despill on newly exposed 1-px border
    if removed:
        updates = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                ms = min(r, b) - g
                if ms > 16 and (
                    px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or
                    px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0
                ):
                    nr = max(0, min(255, int(r - ms * 0.55)))
                    nb = max(0, min(255, int(b - ms * 0.85)))
                    updates.append((x, y, (nr, g, nb, a)))
        for x, y, rgba in updates:
            px[x, y] = rgba

    return im, removed


def slice_frames(sheet: Image.Image, expected_frames: int) -> list[Image.Image]:
    assert sheet.height == 512 and sheet.width == 512 * expected_frames, (
        f"Unexpected sheet size {sheet.size}, expected {(512 * expected_frames, 512)}"
    )
    return [sheet.crop((i * 512, 0, (i + 1) * 512, 512)) for i in range(expected_frames)]


def make_sticker_cell(frame: Image.Image, size: int = CELL) -> Image.Image:
    """Fit complete unclipped cat tightly into a centered square cell for unclipped badges/modals."""
    bb = frame.getchannel("A").getbbox()
    if not bb:
        return frame.resize((size, size), Image.Resampling.LANCZOS)
    sub = frame.crop(bb)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sub.thumbnail((int(size * 0.94), int(size * 0.94)), Image.Resampling.LANCZOS)
    ox = (size - sub.width) // 2
    oy = (size - sub.height) // 2
    out.paste(sub, (ox, oy), sub)
    return out


def quantize_rgba(im: Image.Image, colors: int = 256) -> Image.Image:
    """Quantize RGBA image to compact 8-bit palette PNG while preserving clean alpha edges."""
    # Pre-clear RGB of fully transparent pixels to maximize palette budget & compression
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            if px[x, y][3] < 8:
                px[x, y] = (0, 0, 0, 0)
    return im.quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)


def main():
    PUBLIC_CATS.mkdir(parents=True, exist_ok=True)
    PUBLIC_SUB.mkdir(parents=True, exist_ok=True)

    total_cleaned = 0
    manifest_entries = []

    for master_breed, game_breed in BREED_MAP:
        frames_by_action: dict[str, list[Image.Image]] = {}
        for action, count in ANIM_LAYOUT:
            p = MASTER_ROOT / master_breed / f"{action}.png"
            if not p.exists():
                raise FileNotFoundError(f"Missing master sheet: {p}")
            im = Image.open(p)
            cleaned, removed = clean_magenta_residue(im)
            if removed > 0:
                cleaned.save(p, "PNG", optimize=True)
                total_cleaned += removed
            frames_by_action[action] = slice_frames(cleaned, count)
            manifest_entries.append({
                "breed": master_breed,
                "gameBreed": game_breed,
                "action": action,
                "path": f"assets/cats/{master_breed}/{action}.png",
                "frames": count,
                "frameWidth": 512,
                "frameHeight": 512,
                "sheetWidth": cleaned.width,
                "sheetHeight": cleaned.height,
                "footBaseline": 0.9,
            })

        # 1) Compile full 8x7 = 56-frame runtime atlas into public/cats/sub/{game_breed}-anim.png
        anim_atlas = Image.new("RGBA", (COLS * CELL, ROWS * CELL), (0, 0, 0, 0))
        slot = 0
        for action, count in ANIM_LAYOUT:
            for fr in frames_by_action[action]:
                col = slot % COLS
                row = slot // COLS
                cell_im = fr.resize((CELL, CELL), Image.Resampling.LANCZOS)
                anim_atlas.paste(cell_im, (col * CELL, row * CELL), cell_im)
                slot += 1
        assert slot == 56

        anim_dst = PUBLIC_SUB / f"{game_breed}-anim.png"
        quantize_rgba(anim_atlas, 256).save(anim_dst, "PNG", optimize=True)

        # 2) Compile compact 4x3 = 12-cell main-package preview/portrait sheet public/cats/{game_breed}.png
        # Row 0: [sit[0], idle[0], sit[1], climb[2]]
        # Row 1: [walk[0], walk[1], walk[3], walk[4]]
        # Row 2: [happy face, sleep face, idle face, sit[2]]
        preview = Image.new("RGBA", (4 * CELL, 3 * CELL), (0, 0, 0, 0))
        cells_4x3 = [
            (0, 0, frames_by_action["sit"][0].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (1, 0, frames_by_action["idle"][0].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (2, 0, frames_by_action["sit"][1].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (3, 0, frames_by_action["climb"][2].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (0, 1, frames_by_action["walk"][0].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (1, 1, frames_by_action["walk"][1].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (2, 1, frames_by_action["walk"][3].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (3, 1, frames_by_action["walk"][4].resize((CELL, CELL), Image.Resampling.LANCZOS)),
            (0, 2, make_sticker_cell(frames_by_action["happy"][2], CELL)),
            (1, 2, make_sticker_cell(frames_by_action["sleep"][0], CELL)),
            (2, 2, make_sticker_cell(frames_by_action["sit"][0], CELL)),
            (3, 2, frames_by_action["sit"][2].resize((CELL, CELL), Image.Resampling.LANCZOS)),
        ]
        for col, row, cell_im in cells_4x3:
            preview.paste(cell_im, (col * CELL, row * CELL), cell_im)

        prev_dst = PUBLIC_CATS / f"{game_breed}.png"
        quantize_rgba(preview, 256).save(prev_dst, "PNG", optimize=True)

        print(
            f"PACKED {master_breed:12s} -> {prev_dst.name} ({prev_dst.stat().st_size/1024:.1f}KB), "
            f"sub/{anim_dst.name} ({anim_dst.stat().st_size/1024:.1f}KB)"
        )

    manifest = {
        "frameWidth": 512,
        "frameHeight": 512,
        "footBaseline": 0.9,
        "totalSheets": len(manifest_entries),
        "runtimeAtlas": {
            "cellSize": CELL,
            "cols": COLS,
            "rows": ROWS,
            "sheetWidth": COLS * CELL,
            "sheetHeight": ROWS * CELL,
            "layout": [
                {"action": act, "frames": cnt, "startSlot": sum(c for _, c in ANIM_LAYOUT[:i])}
                for i, (act, cnt) in enumerate(ANIM_LAYOUT)
            ],
        },
        "sprites": manifest_entries,
    }
    (MASTER_ROOT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"\nDONE! Master sheets: {len(manifest_entries)}, edge pixels cleaned: {total_cleaned}")


if __name__ == "__main__":
    main()
