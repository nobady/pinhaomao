#!/usr/bin/env python3
"""
Fetch and stylize 90 unique vertical (450x800) cat illustrations for levels 11-100,
and optimize existing levels 1-10, while keeping all 100 puzzles strictly <= 3.3 MB
to stay safely within Douyin mini-game's 4 MB main package budget.

Usage:
    python3 scripts/fetch-cat-puzzles.py
"""
from __future__ import annotations

import concurrent.futures
import hashlib
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
PUZZLES_DIR = ROOT / "public" / "puzzles"
TARGET_W, TARGET_H = 450, 800
TARGET_RATIO = TARGET_W / TARGET_H
MAX_TOTAL_BYTES = int(3.3 * 1024 * 1024)
USER_AGENT = "PinHaoMaoPuzzleBuilder/1.0 (+https://github.com/pinhaomao)"


def http_get(url: str, timeout: float = 15.0) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def compute_dhash(img: Image.Image, hash_size: int = 8) -> int:
    gray = img.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    arr = np.asarray(gray, dtype=np.int16)
    diff = arr[:, 1:] > arr[:, :-1]
    bits = 0
    for b in diff.flatten():
        bits = (bits << 1) | int(b)
    return bits


def hamming_distance(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def is_similar(h: int, seen_hashes: list[int], threshold: int = 8) -> bool:
    return any(hamming_distance(h, other) < threshold for other in seen_hashes)


def check_image_quality(img: Image.Image) -> tuple[bool, str]:
    w, h = img.size
    if min(w, h) < 360:
        return False, f"low-res {w}x{h}"
    if w / h > 2.6 or h / w > 2.6:
        return False, f"extreme-aspect {w}x{h}"
    small = img.convert("RGB").resize((160, 160), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32)
    mean_lum = float(arr.mean())
    std_lum = float(arr.std())
    if mean_lum < 22 or mean_lum > 240:
        return False, f"bad-brightness {mean_lum:.1f}"
    if std_lum < 24:
        return False, f"low-contrast {std_lum:.1f}"
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    gx = np.diff(gray, axis=1)
    gy = np.diff(gray, axis=0)
    sharpness = float(np.mean(gx * gx) + np.mean(gy * gy))
    if sharpness < 32.0:
        return False, f"blurry {sharpness:.1f}"
    return True, "ok"


def smart_vertical_crop(img: Image.Image) -> Image.Image:
    """Crop to 9:16 keeping the region with highest visual saliency (edges + center-upper bias)."""
    img = ImageOps.exif_transpose(img).convert("RGB")
    w, h = img.size
    cur_ratio = w / h

    if abs(cur_ratio - TARGET_RATIO) < 0.02:
        return img.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)

    # Build a small saliency map
    sw = 180
    sh = max(60, int(round(sw / cur_ratio)))
    small = np.asarray(img.resize((sw, sh), Image.Resampling.BILINEAR), dtype=np.float32)
    gray = 0.299 * small[:, :, 0] + 0.587 * small[:, :, 1] + 0.114 * small[:, :, 2]
    gx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
    gy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
    # Colorfulness / saturation cue
    sat = np.max(small, axis=2) - np.min(small, axis=2)
    sal = gx + gy + 0.35 * sat

    if cur_ratio > TARGET_RATIO:
        # Image is wider than 9:16 -> slide vertical window horizontally
        crop_w = int(round(h * TARGET_RATIO))
        win_w = max(8, int(round(sh * TARGET_RATIO)))
        col_scores = sal.mean(axis=0)
        best_x = (sw - win_w) // 2
        best_score = -1.0
        for x0 in range(0, max(1, sw - win_w + 1)):
            center_bias = 1.0 - 0.18 * abs((x0 + win_w / 2) / sw - 0.5)
            score = float(col_scores[x0 : x0 + win_w].mean()) * center_bias
            if score > best_score:
                best_score = score
                best_x = x0
        left = int(round(best_x / sw * w))
        left = max(0, min(w - crop_w, left))
        cropped = img.crop((left, 0, left + crop_w, h))
    else:
        # Image is taller than 9:16 -> slide horizontal window vertically (bias slightly upper for cat head)
        crop_h = int(round(w / TARGET_RATIO))
        win_h = max(8, int(round(sw / TARGET_RATIO)))
        row_scores = sal.mean(axis=1)
        best_y = max(0, int((sh - win_h) * 0.38))
        best_score = -1.0
        for y0 in range(0, max(1, sh - win_h + 1)):
            upper_bias = 1.0 - 0.22 * abs((y0 + win_h / 2) / sh - 0.42)
            score = float(row_scores[y0 : y0 + win_h].mean()) * upper_bias
            if score > best_score:
                best_score = score
                best_y = y0
        top = int(round(best_y / sh * h))
        top = max(0, min(h - crop_h, top))
        cropped = img.crop((0, top, w, top + crop_h))

    return cropped.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)


def stylize_storybook_watercolor(img: Image.Image, seed: int) -> Image.Image:
    """Apply subtle warm cream storybook watercolor finish while keeping fur & eyes sharp."""
    # 1. Edge-preserving painterly blend: median smoothing blended with mildly sharpened original
    smooth = img.filter(ImageFilter.MedianFilter(size=3))
    crisp = img.filter(ImageFilter.UnsharpMask(radius=1.3, percent=85, threshold=4))
    blended = Image.blend(crisp, smooth, alpha=0.26)

    # 2. Gentle warm saturation & contrast
    blended = ImageEnhance.Color(blended).enhance(1.10)
    blended = ImageEnhance.Contrast(blended).enhance(1.04)

    arr = np.asarray(blended, dtype=np.float32)

    # 3. Warm cream sunlight palette grading (harmonizes with levels 01-10)
    # Soft warm shadow lift + sunlit cream tint
    arr[:, :, 0] = arr[:, :, 0] * 1.035 + 6.0   # warm peach-red lift
    arr[:, :, 1] = arr[:, :, 1] * 1.015 + 3.5   # creamy midtone lift
    arr[:, :, 2] = arr[:, :, 2] * 0.945 + 2.0   # soften harsh cool blues

    # 4. Subtle sunlit glow from top-left + very gentle warm vignette
    yy, xx = np.mgrid[0:TARGET_H, 0:TARGET_W].astype(np.float32)
    nx = (xx - TARGET_W * 0.28) / TARGET_W
    ny = (yy - TARGET_H * 0.16) / TARGET_H
    sun = np.exp(-(nx * nx + ny * ny) * 2.2) * 10.0
    arr[:, :, 0] += sun * 1.05
    arr[:, :, 1] += sun * 0.90
    arr[:, :, 2] += sun * 0.55

    vx = (xx / TARGET_W - 0.5) * 2.0
    vy = (yy / TARGET_H - 0.5) * 2.0
    vig = 1.0 - 0.085 * np.clip(vx * vx + vy * vy - 0.45, 0.0, 1.5)
    arr *= vig[:, :, None]

    # 5. Subtle deterministic watercolor paper grain (soft enough to compress cleanly in JPEG)
    rng = np.random.default_rng(seed * 7919 + 42)
    grain = rng.normal(0.0, 1.1, size=(TARGET_H // 4, TARGET_W // 4)).astype(np.float32)
    grain_full = np.repeat(np.repeat(grain, 4, axis=0), 4, axis=1)
    arr += grain_full[:, :, None]

    out = np.clip(arr, 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode="RGB")


def encode_jpeg_target(
    img: Image.Image,
    target_max_bytes: int,
    qualities: tuple[int, ...] = (72, 68, 66, 64),
    allow_watercolor_smooth: bool = True,
) -> bytes:
    best = b""
    for q in qualities:
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=q, optimize=True, progressive=True, subsampling=2)
        data = buf.getvalue()
        best = data
        if len(data) <= target_max_bytes:
            return data
    if allow_watercolor_smooth:
        # Edge-preserving watercolor smoothing cuts noisy background bitrate while keeping cat eyes crisp
        med = img.filter(ImageFilter.MedianFilter(size=3))
        variants = [
            Image.blend(img, med, 0.55),
            med,
            med.filter(ImageFilter.SMOOTH_MORE),
        ]
        for variant in variants:
            for q in (66, 62, 58, 54):
                buf = io.BytesIO()
                variant.save(buf, format="JPEG", quality=q, optimize=True, progressive=True, subsampling=2)
                data = buf.getvalue()
                if len(data) < len(best):
                    best = data
                if len(data) <= target_max_bytes:
                    return data
    for q in (56, 52, 48, 44):
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=q, optimize=True, progressive=True, subsampling=2)
        data = buf.getvalue()
        if len(data) < len(best):
            best = data
        if len(data) <= target_max_bytes:
            return data
    return best


def optimize_existing_first_ten() -> tuple[set[str], list[int]]:
    seen_sha: set[str] = set()
    seen_dhash: list[int] = []
    for i in range(1, 11):
        path = PUZZLES_DIR / f"level-{i:02d}.jpg"
        if not path.exists():
            raise FileNotFoundError(f"Missing required base puzzle: {path}")
        raw = path.read_bytes()
        img = Image.open(io.BytesIO(raw)).convert("RGB")
        # Keep original aspect ratio, resize to 450px wide if larger, and compress cleanly to ~35-42KB
        if len(raw) > 42 * 1024:
            if img.width > TARGET_W:
                new_h = int(round(img.height * TARGET_W / img.width))
                img = img.resize((TARGET_W, new_h), Image.Resampling.LANCZOS)
            optimized = encode_jpeg_target(img, target_max_bytes=40 * 1024, qualities=(72, 68, 64, 60, 56, 52))
            path.write_bytes(optimized)
            raw = optimized
            img = Image.open(io.BytesIO(raw)).convert("RGB")
        seen_sha.add(hashlib.sha256(raw).hexdigest())
        seen_dhash.append(compute_dhash(img))
        print(f"[base] level-{i:02d}.jpg {img.size} {len(raw)/1024:.1f}KB", flush=True)
    return seen_sha, seen_dhash


def fetch_thecatapi_batch() -> list[tuple[str, str]]:
    url = "https://api.thecatapi.com/v1/images/search?limit=10&mime_types=jpg,png"
    data = json.loads(http_get(url, timeout=15.0).decode("utf-8"))
    out: list[tuple[str, str]] = []
    for item in data:
        img_id = str(item.get("id", ""))
        img_url = str(item.get("url", ""))
        w = int(item.get("width") or 0)
        h = int(item.get("height") or 0)
        if not img_id or not img_url or img_url.lower().endswith(".gif"):
            continue
        if w and h and min(w, h) < 360:
            continue
        out.append((f"catapi:{img_id}", img_url))
    return out


def fetch_wikimedia_candidates(limit: int = 120) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    categories = [
        "Category:Domestic_cats",
        "Category:Kittens",
        "Category:Tabby_cats",
        "Category:Orange_tabby_cats",
        "Category:Cats_sleeping",
        "Category:Cats_portraits",
    ]
    for cat in categories:
        if len(out) >= limit:
            break
        api = (
            "https://commons.wikimedia.org/w/api.php?action=query"
            f"&generator=categorymembers&gcmtitle={cat}&gcmtype=file&gcmlimit=40"
            "&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=700&format=json"
        )
        try:
            data = json.loads(http_get(api, timeout=15.0).decode("utf-8"))
        except Exception:
            continue
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            mime = info.get("mime", "")
            if mime not in ("image/jpeg", "image/png"):
                continue
            w = int(info.get("width") or 0)
            h = int(info.get("height") or 0)
            if min(w, h) < 400:
                continue
            thumb = info.get("thumburl") or info.get("url")
            if thumb:
                out.append((f"wiki:{page.get('pageid')}", thumb))
    return out


def download_and_validate(candidate: tuple[str, str]) -> Optional[tuple[str, str, Image.Image]]:
    cid, url = candidate
    try:
        raw = http_get(url, timeout=16.0)
        if len(raw) < 12_000:
            return None
        raw_sha = hashlib.sha256(raw).hexdigest()
        img = Image.open(io.BytesIO(raw))
        if getattr(img, "is_animated", False):
            return None
        img.load()
        ok, _ = check_image_quality(img)
        if not ok:
            return None
        return cid, raw_sha, img.convert("RGB")
    except Exception:
        return None


def main() -> int:
    PUZZLES_DIR.mkdir(parents=True, exist_ok=True)
    seen_output_sha, seen_dhash = optimize_existing_first_ten()
    seen_source_ids: set[str] = set()
    seen_raw_sha: set[str] = set()

    # Check if any levels 11..100 already exist & are valid so reruns are idempotent/fast
    needed_levels: list[int] = []
    for level_id in range(11, 101):
        p = PUZZLES_DIR / f"level-{level_id:02d}.jpg"
        if p.exists():
            raw = p.read_bytes()
            sha = hashlib.sha256(raw).hexdigest()
            if len(raw) >= 10_000 and raw[:2] == b"\xff\xd8" and raw[-2:] == b"\xff\xd9" and sha not in seen_output_sha:
                try:
                    im = Image.open(io.BytesIO(raw)).convert("RGB")
                    dh = compute_dhash(im)
                    if not is_similar(dh, seen_dhash, threshold=7):
                        seen_output_sha.add(sha)
                        seen_dhash.append(dh)
                        continue
                except Exception:
                    pass
        needed_levels.append(level_id)

    if not needed_levels:
        print("All 100 puzzles already valid and unique!")
    else:
        print(f"Need to generate {len(needed_levels)} unique cat puzzles (levels {needed_levels[0]}..{needed_levels[-1]})", flush=True)

    candidate_queue: list[tuple[str, str]] = []
    wiki_loaded = False
    rounds = 0

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        while needed_levels and rounds < 45:
            rounds += 1
            # Refill candidate queue
            if len(candidate_queue) < 20:
                new_batch: list[tuple[str, str]] = []
                for _ in range(3):
                    try:
                        new_batch.extend(fetch_thecatapi_batch())
                    except Exception as e:
                        print(f"[warn] thecatapi batch error: {e}", flush=True)
                        time.sleep(0.6)
                for cid, url in new_batch:
                    if cid not in seen_source_ids:
                        seen_source_ids.add(cid)
                        candidate_queue.append((cid, url))
                if len(candidate_queue) < 10 and not wiki_loaded:
                    wiki_loaded = True
                    for cid, url in fetch_wikimedia_candidates(120):
                        if cid not in seen_source_ids:
                            seen_source_ids.add(cid)
                            candidate_queue.append((cid, url))

            if not candidate_queue:
                time.sleep(1.0)
                continue

            batch_size = min(len(candidate_queue), max(12, len(needed_levels) + 6))
            batch = candidate_queue[:batch_size]
            candidate_queue = candidate_queue[batch_size:]

            results = list(pool.map(download_and_validate, batch))
            for res in results:
                if not needed_levels:
                    break
                if res is None:
                    continue
                cid, raw_sha, img = res
                if raw_sha in seen_raw_sha:
                    continue
                cropped = smart_vertical_crop(img)
                dh = compute_dhash(cropped)
                if is_similar(dh, seen_dhash, threshold=8):
                    continue

                level_id = needed_levels[0]
                stylized = stylize_storybook_watercolor(cropped, seed=level_id)
                jpg_bytes = encode_jpeg_target(stylized, target_max_bytes=32 * 1024)
                out_sha = hashlib.sha256(jpg_bytes).hexdigest()
                if out_sha in seen_output_sha:
                    continue

                out_path = PUZZLES_DIR / f"level-{level_id:02d}.jpg"
                out_path.write_bytes(jpg_bytes)
                seen_raw_sha.add(raw_sha)
                seen_output_sha.add(out_sha)
                seen_dhash.append(dh)
                needed_levels.pop(0)
                print(
                    f"[ok] level-{level_id:02d}.jpg <- {cid} ({len(jpg_bytes)/1024:.1f}KB, remaining {len(needed_levels)})",
                    flush=True,
                )

    if needed_levels:
        print(f"ERROR: Still missing {len(needed_levels)} levels: {needed_levels}", file=sys.stderr)
        return 1

    # Final strict verification across all 100 puzzles
    all_shas: set[str] = set()
    total_bytes = 0
    for i in range(1, 101):
        p = PUZZLES_DIR / f"level-{i:02d}.jpg"
        data = p.read_bytes()
        assert data[:2] == b"\xff\xd8" and data[-2:] == b"\xff\xd9", f"Invalid JPEG: {p}"
        all_shas.add(hashlib.sha256(data).hexdigest())
        total_bytes += len(data)

    # If over 3.15MB (or any new file > 34KB), optimize largest files cleanly to stay well under 3.3MB
    target_total = int(3.12 * 1024 * 1024)
    if total_bytes > target_total:
        print(f"Total {total_bytes/1024/1024:.2f}MB > 3.12MB, optimizing largest files...", flush=True)
        files = sorted(
            [(PUZZLES_DIR / f"level-{i:02d}.jpg").stat().st_size, i]
            for i in range(1, 101)
        )
        for _, i in reversed(files):
            if total_bytes <= target_total:
                break
            p = PUZZLES_DIR / f"level-{i:02d}.jpg"
            old_len = p.stat().st_size
            cap = 38 * 1024 if i <= 10 else 28 * 1024
            if old_len <= cap:
                continue
            im = Image.open(p).convert("RGB")
            new_data = encode_jpeg_target(im, target_max_bytes=cap, allow_watercolor_smooth=(i > 10))
            if len(new_data) < old_len:
                p.write_bytes(new_data)
                total_bytes -= old_len - len(new_data)

    all_shas = {hashlib.sha256((PUZZLES_DIR / f"level-{i:02d}.jpg").read_bytes()).hexdigest() for i in range(1, 101)}
    total_bytes = sum((PUZZLES_DIR / f"level-{i:02d}.jpg").stat().st_size for i in range(1, 101))
    print(f"\n=== SUMMARY ===")
    print(f"Files: 100 | Unique SHA-256: {len(all_shas)} | Total size: {total_bytes/1024/1024:.2f} MB ({total_bytes} bytes)")
    assert len(all_shas) == 100, "Duplicate SHA-256 found!"
    assert total_bytes <= MAX_TOTAL_BYTES, f"Exceeded 3.3 MB budget: {total_bytes}"
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
