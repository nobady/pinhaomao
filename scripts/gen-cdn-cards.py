import hashlib
import json
import os
import re
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / 'public' / 'puzzles'
OUT_DIR = ROOT / 'dist-cdn' / 'cards'
MANIFEST = OUT_DIR / '.manifest.json'

CARD_W, CARD_H = 405, 720
CARD_QUALITY = 84
LEVEL_RE = re.compile(r'^level-(\d+)\.jpg$')

def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    prev = {}
    if MANIFEST.exists():
        try:
            prev = json.loads(MANIFEST.read_text('utf-8'))
        except Exception:
            prev = {}

    wanted = {}
    for p in sorted(SRC_DIR.iterdir()):
        m = LEVEL_RE.match(p.name)
        if not m:
            continue
        if int(m.group(1)) <= 10:
            continue
        wanted[p.name] = p

    # Remove stale card files
    for existing in list(OUT_DIR.iterdir()):
        if existing.name == '.manifest.json':
            continue
        if existing.name not in wanted:
            existing.unlink(missing_ok=True)

    next_manifest = {}
    generated = 0
    for name, src_path in wanted.items():
        h = sha256_file(src_path)
        dst_path = OUT_DIR / name
        if prev.get(name) == h and dst_path.exists():
            next_manifest[name] = h
            continue
        with Image.open(src_path) as im:
            card = im.convert('RGB').resize((CARD_W, CARD_H), Image.Resampling.LANCZOS)
            card = card.filter(ImageFilter.UnsharpMask(radius=0.8, percent=30, threshold=2))
            card.save(dst_path, format='JPEG', quality=CARD_QUALITY, subsampling='4:2:0', optimize=True)
        next_manifest[name] = h
        generated += 1

    MANIFEST.write_text(json.dumps(next_manifest, sort_keys=True) + '\n', 'utf-8')
    total_bytes = sum((OUT_DIR / n).stat().st_size for n in wanted)
    print(f'[gen-cdn-cards] {len(wanted)} cards ready ({generated} regenerated), {total_bytes/1048576:.2f} MiB (avg {total_bytes/max(1,len(wanted))/1024:.1f} KB)')

if __name__ == '__main__':
    main()
