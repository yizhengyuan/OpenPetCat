#!/usr/bin/env python3
"""
OpenPetCat Asset Pipeline:
1. Uses macOS Apple Vision (scripts/matte) for fur-hair-level foreground alpha matting.
2. Cleanly splits each top-down cat into canonical `body.webp` + `tail.webp` + `swatch.webp`
   with a feathered root overlap so the tail never detaches while wagging.
3. Automatically traces the 9-node rest centerline of each tail via geodesic BFS from the root
   and generates `src/data/catRigs.generated.ts` with pixel-accurate anchors.
4. Optimizes room backdrops and hands into crisp WebP assets under `public/assets/`.
"""

import json
import math
import subprocess
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path("/Users/yzy/Desktop/2026.12/OpenPetCat")
BRAIN = Path("/Users/yzy/.gemini/antigravity/brain/069d3386-238a-490c-9bd8-b0a7cdb12c3e")
MATTE_BIN = ROOT / "scripts" / "matte"
RAW_TMP = ROOT / "scripts" / "raw-assets"
RAW_TMP.mkdir(parents=True, exist_ok=True)

CATS = [
    ("kuro", BRAIN / "black_cat_top_down_v3_1796998373203.jpg"),
    ("ginger", None),  # filled dynamically by glob
    ("ragdoll", BRAIN / "ragdoll_cat_top_down_1796998627351.jpg"),
]

ROOMS = [
    ("sunlit-cushion", BRAIN / "cozy_beige_linen_cushion_overhead_1796998311847.jpg"),
    ("tatami-sunroom", BRAIN / "tatami_sunroom_floor_1796998333281.jpg"),
    ("oak-desk", BRAIN / "cozy_oak_desk_topdown_1796998332637.jpg"),
    ("moon-surface", BRAIN / "lunar_regolith_topdown_1796998542775.jpg"),
]

HANDS = [
    ("hand-open", BRAIN / "masculine_right_hand_overhead_shadowless_1797001120330.jpg"),
    ("hand-grip", BRAIN / "masculine_right_hand_cupped_overhead_shadowless_v2_1797001211128.jpg"),
    ("hand-woman-open", BRAIN / "feminine_hand_topdown_shadowless_1797001142246.jpg"),
    ("hand-woman-grip", BRAIN / "feminine_hand_cupped_stroking_v3_1797001323135.jpg"),
]


def run_matte(src: Path, out_png: Path) -> Image.Image:
    subprocess.run([str(MATTE_BIN), str(src), str(out_png)], check=True)
    return Image.open(out_png).convert("RGBA")


def find_tail_split_x(alpha: np.ndarray) -> tuple[int, float]:
    """
    Finds the rump-to-tail narrowing column x in [0.68W .. 0.80W] by scanning column thickness
    (number of opaque pixels per column) and finding where the broad rump narrows sharply into the tail.
    """
    h, w = alpha.shape
    col_thick = (alpha > 96).sum(axis=0).astype(np.float32)
    # Find peak rump thickness between 55% and 70% width
    rump_slice = col_thick[int(w * 0.55):int(w * 0.70)]
    peak_thick = float(rump_slice.max()) if rump_slice.size else h * 0.35

    # Scan rightward from 64% to 82% for where thickness drops below 32% of rump peak
    split_x = int(w * 0.745)
    for x in range(int(w * 0.64), int(w * 0.82)):
        if col_thick[x] < peak_thick * 0.32 and col_thick[x] > 18:
            split_x = x
            break

    # Vertical center of the tail root at split_x
    ys = np.where(alpha[:, split_x] > 96)[0]
    root_y = float(ys.mean()) if ys.size else h * 0.50
    return split_x, root_y


def trace_tail_centerline(tail_alpha: np.ndarray, root_xy: tuple[float, float], num_nodes: int = 9):
    """
    Computes geodesic BFS distance inside the tail mask starting from the root pixel,
    then splits distance into `num_nodes` slices to trace the exact curved centerline
    from base to tip + estimates average tail half-width.
    """
    h, w = tail_alpha.shape
    # Downsample ~2x for fast clean BFS
    scale = 2
    sw, sh = max(16, w // scale), max(16, h // scale)
    small = np.array(
        Image.fromarray(tail_alpha).resize((sw, sh), Image.Resampling.BILINEAR)
    )
    mask = small > 80

    rx = int(np.clip(round(root_xy[0] / scale), 0, sw - 1))
    ry = int(np.clip(round(root_xy[1] / scale), 0, sh - 1))

    # Snap seed to nearest foreground pixel
    if not mask[ry, rx]:
        ys, xs = np.where(mask)
        if xs.size == 0:
            return [{"u": i / (num_nodes - 1), "v": 0.5} for i in range(num_nodes)], 0.12
        d2 = (xs - rx) ** 2 + (ys - ry) ** 2
        idx = int(np.argmin(d2))
        rx, ry = int(xs[idx]), int(ys[idx])

    dist = np.full((sh, sw), -1, dtype=np.int32)
    q = deque([(rx, ry)])
    dist[ry, rx] = 0
    while q:
        cx, cy = q.popleft()
        nd = dist[cy, cx] + 1
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < sw and 0 <= ny < sh and mask[ny, nx] and dist[ny, nx] == -1:
                dist[ny, nx] = nd
                q.append((nx, ny))

    valid = dist >= 0
    max_d = int(dist[valid].max()) if valid.any() else 1
    nodes = []
    half_widths = []

    for i in range(num_nodes):
        if i == 0:
            nodes.append({"u": round(rx / sw, 4), "v": round(ry / sh, 4)})
            continue
        target = (i / (num_nodes - 1)) * max_d
        band = max(2.0, max_d / (num_nodes * 1.6))
        sel = valid & (np.abs(dist - target) <= band)
        ys, xs = np.where(sel)
        if xs.size == 0:
            nodes.append(nodes[-1])
            continue
        mx = float(xs.mean())
        my = float(ys.mean())
        nodes.append({"u": round(mx / sw, 4), "v": round(my / sh, 4)})
        # Estimate radial spread perpendicular to centerline
        spread = float(np.sqrt(np.mean((xs - mx) ** 2 + (ys - my) ** 2))) * 1.45
        half_widths.append(spread / sh)

    avg_hw = float(np.clip(np.median(half_widths) if half_widths else 0.14, 0.08, 0.26))
    return nodes, round(avg_hw, 4)


def decontaminate_edges(raw_rgb: np.ndarray, alpha_u8: np.ndarray) -> np.ndarray:
    """
    Removes studio-backdrop color bleed from semi-transparent fur edge pixels:
      I_obs = a * F + (1 - a) * B  =>  F = (I_obs - (1 - a) * B) / a
    Samples exact backdrop color B from the four clean image corners so whiskers
    and fine outer fur strands melt seamlessly into any room or moonlight background.
    """
    h, w, _ = raw_rgb.shape
    corners = np.concatenate([
        raw_rgb[:24, :24].reshape(-1, 3),
        raw_rgb[:24, w - 24:].reshape(-1, 3),
        raw_rgb[h - 24:, :24].reshape(-1, 3),
        raw_rgb[h - 24:, w - 24:].reshape(-1, 3),
    ], axis=0)
    bg = np.median(corners, axis=0).astype(np.float32)

    a = alpha_u8.astype(np.float32) / 255.0
    rgb = raw_rgb.astype(np.float32)

    # Decontaminate semi-transparent fringe (0.04 < a < 0.96) smoothly
    fringe = (a > 0.04) & (a < 0.96)
    out = rgb.copy()
    a3 = a[fringe, None]
    # Use a soft denominator floor so very wispy hairs never blow out to noisy extremes
    denom = np.maximum(a3, 0.26)
    recovered = (rgb[fringe] - (1.0 - a3) * bg[None, :]) / denom
    # Blend stronger near inner fringe, gently at outermost wisps
    strength = np.clip((a3 - 0.04) / 0.35, 0.0, 1.0)
    out[fringe] = rgb[fringe] * (1.0 - strength) + np.clip(recovered, 0.0, 255.0) * strength

    # Softly deepen outermost 1px alpha slightly to remove any residual matte rim
    alpha_clean = np.where(a < 0.08, 0.0, np.clip((a - 0.06) / 0.92, 0.0, 1.0))
    rgba = np.dstack([np.clip(out, 0, 255).astype(np.uint8), np.round(alpha_clean * 255).astype(np.uint8)])
    return rgba


def enhance_fur_microdetail(rgba: np.ndarray) -> np.ndarray:
    """Subtle DSLR macro-lens micro-contrast on fur interior without adding edge halos."""
    pil_rgb = Image.fromarray(rgba[:, :, :3])
    sharp = pil_rgb.filter(ImageFilter.UnsharpMask(radius=1.35, percent=48, threshold=3))
    sharp_arr = np.array(sharp, dtype=np.float32)
    orig_arr = rgba[:, :, :3].astype(np.float32)
    interior = np.clip((rgba[:, :, 3].astype(np.float32) - 180.0) / 70.0, 0.0, 1.0)[:, :, None]
    blended = orig_arr * (1.0 - interior) + sharp_arr * interior
    out = rgba.copy()
    out[:, :, :3] = np.clip(blended, 0, 255).astype(np.uint8)
    return out


def process_cat(cat_id: str, src_path: Path):
    print(f"\n=== Processing cat: {cat_id} ({src_path.name}) ===")
    matted_png = RAW_TMP / f"{cat_id}_matted.png"
    img = run_matte(src_path, matted_png)
    raw_src = Image.open(src_path).convert("RGB")

    # Normalize both matte & raw RGB to canonical 1440 x 810 (16:9)
    cw, ch = 1440, 810
    img = img.resize((cw, ch), Image.Resampling.LANCZOS)
    raw_src = raw_src.resize((cw, ch), Image.Resampling.LANCZOS)

    matted_arr = np.array(img, dtype=np.uint8)
    raw_rgb = np.array(raw_src, dtype=np.uint8)

    # Decontaminate studio gray halo + enhance tactile micro-fur clarity
    arr = decontaminate_edges(raw_rgb, matted_arr[:, :, 3])
    arr = enhance_fur_microdetail(arr)
    alpha = arr[:, :, 3]

    split_x, root_y = find_tail_split_x(alpha)
    print(f"  Detected tail split at x={split_x} ({split_x/cw:.3f}), root_y={root_y:.1f} ({root_y/ch:.3f})")

    # Smooth wide feather across the rump-tail seam so body & tail overlap seamlessly
    feather = 44
    xs = np.arange(cw, dtype=np.float32)[None, :]
    body_mask = np.clip((split_x + feather * 0.45 - xs) / feather, 0.0, 1.0)
    tail_mask = np.clip((xs - (split_x - feather * 0.95)) / feather, 0.0, 1.0)

    body_arr = arr.copy()
    body_arr[:, :, 3] = np.round(alpha * body_mask).astype(np.uint8)

    tail_full = arr.copy()
    tail_full[:, :, 3] = np.round(alpha * tail_mask).astype(np.uint8)

    # Crop tail tightly with comfortable padding
    ty, tx = np.where(tail_full[:, :, 3] > 8)
    pad = 28
    x0 = max(0, int(tx.min()) - pad)
    y0 = max(0, int(ty.min()) - pad)
    x1 = min(cw, int(tx.max()) + pad)
    y1 = min(ch, int(ty.max()) + pad)
    tail_crop = tail_full[y0:y1, x0:x1]

    # Trace 13 rest-pose centerline nodes inside tail_crop for ultra-smooth curved flexing
    root_in_tail = (split_x - x0, root_y - y0)
    tail_nodes, tail_hw = trace_tail_centerline(tail_crop[:, :, 3], root_in_tail, 13)

    # Detect cat head / ears / neck / rump bounding coordinates on body_arr
    by, bx = np.where(body_arr[:, :, 3] > 120)
    min_x, max_x = int(bx.min()), int(bx.max())
    min_y, max_y = int(by.min()), int(by.max())
    body_span_x = max_x - min_x

    # Head center ~ 15% right of nose tip; ears sit around 12%-20% right of nose tip
    head_u = round((min_x + body_span_x * 0.15) / cw, 4)
    head_slice = np.where(body_arr[:, min_x:int(min_x + body_span_x * 0.24), 3] > 120)[0]
    head_v = round(float(head_slice.mean()) / ch, 4) if head_slice.size else 0.47

    # Locate top ear peak; lower ear sits symmetrically below the head crown (avoiding tucked front paws)
    ear_x0 = int(min_x + body_span_x * 0.07)
    ear_x1 = int(min_x + body_span_x * 0.24)
    ear_band = body_arr[:, ear_x0:ear_x1, 3] > 120
    ey, ex = np.where(ear_band)
    top_idx = int(np.argmin(ey))
    ear_top_u = round((ear_x0 + ex[top_idx]) / cw, 4)
    ear_top_v = round(float(ey[top_idx] + 18) / ch, 4)
    ear_bot_u = round(ear_top_u + 0.022, 4)
    ear_bot_v = round(min(0.62, ear_top_v + 0.245), 4)

    neck_u = round((min_x + body_span_x * 0.29) / cw, 4)
    neck_slice = np.where(body_arr[:, int(neck_u * cw), 3] > 120)[0]
    neck_v = round(float(neck_slice.mean()) / ch, 4) if neck_slice.size else head_v

    rump_u = round((min_x + body_span_x * 0.80) / cw, 4)
    rump_slice = np.where(body_arr[:, int(rump_u * cw), 3] > 120)[0]
    rump_v = round(float(rump_slice.mean()) / ch, 4) if rump_slice.size else 0.50

    out_dir = ROOT / "public" / "assets" / "cats" / cat_id
    out_dir.mkdir(parents=True, exist_ok=True)

    Image.fromarray(body_arr).resize((1080, 608), Image.Resampling.LANCZOS).save(out_dir / "body.webp", format="WEBP", quality=68, method=6)
    t_img = Image.fromarray(tail_crop)
    if t_img.width > 360:
        t_img = t_img.resize((360, int(round(t_img.height * 360 / t_img.width))), Image.Resampling.LANCZOS)
    t_img.save(out_dir / "tail.webp", format="WEBP", quality=68, method=6)

    # Create clean square swatch centered on the head/shoulders (warm ivory backdrop)
    sq = int(body_span_x * 0.34)
    sx0 = max(0, int(head_u * cw - sq * 0.48))
    sy0 = max(0, int(head_v * ch - sq * 0.50))
    swatch_crop = Image.fromarray(body_arr).crop((sx0, sy0, sx0 + sq, sy0 + sq)).resize((112, 112), Image.Resampling.LANCZOS)
    bg = Image.new("RGBA", (112, 112), (247, 240, 230, 255))
    bg.alpha_composite(swatch_crop)
    bg.convert("RGB").save(out_dir / "swatch.webp", format="WEBP", quality=68, method=6)

    rig = {
        "canvasWidth": cw,
        "canvasHeight": ch,
        "headU": head_u,
        "headV": head_v,
        "earTopU": ear_top_u,
        "earTopV": ear_top_v,
        "earBottomU": ear_bot_u,
        "earBottomV": ear_bot_v,
        "neckU": neck_u,
        "neckV": neck_v,
        "rumpU": rump_u,
        "rumpV": rump_v,
        "tailRootU": round(split_x / cw, 4),
        "tailRootV": round(root_y / ch, 4),
        "tailBox": {
            "u": round(x0 / cw, 4),
            "v": round(y0 / ch, 4),
            "w": round((x1 - x0) / cw, 4),
            "h": round((y1 - y0) / ch, 4),
        },
        "tailRestNodes": tail_nodes,
        "tailHalfWidth": tail_hw,
    }
    print(f"  Saved body/tail/swatch -> {out_dir}")
    print(f"  Anchors: head=({head_u},{head_v}), neck=({neck_u},{neck_v}), rump=({rump_u},{rump_v}), tailNodes={len(tail_nodes)}")
    return rig


def process_hands():
    out_dir = ROOT / "public" / "assets" / "hands"
    out_dir.mkdir(parents=True, exist_ok=True)
    for hid, src in HANDS:
        print(f"\n=== Processing hand: {hid} ===")
        matted_png = RAW_TMP / f"{hid}_matted.png"
        img = run_matte(src, matted_png)
        raw_src = Image.open(src).convert("RGB")
        target_w = 420
        target_h = int(round(img.height * target_w / img.width))
        img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
        raw_src = raw_src.resize((target_w, target_h), Image.Resampling.LANCZOS)
        arr = decontaminate_edges(np.array(raw_src, dtype=np.uint8), np.array(img, dtype=np.uint8)[:, :, 3])
        Image.fromarray(arr).save(out_dir / f"{hid}.webp", format="WEBP", quality=68, method=6)
        print(f"  Saved {out_dir / (hid + '.webp')} ({target_w}x{target_h})")


def process_rooms():
    out_dir = ROOT / "public" / "assets" / "rooms"
    out_dir.mkdir(parents=True, exist_ok=True)
    for rid, src in ROOMS:
        print(f"\n=== Processing room: {rid} ===")
        img = Image.open(src).convert("RGB").resize((1040, 585), Image.Resampling.LANCZOS)
        img = img.filter(ImageFilter.GaussianBlur(radius=0.35))
        img.save(out_dir / f"{rid}.webp", format="WEBP", quality=56, method=6)
        print(f"  Saved {out_dir / (rid + '.webp')}")


def main():
    # Auto-locate generated ginger tabby file
    ginger_candidates = sorted(BRAIN.glob("*tabby*.jpg")) + sorted(BRAIN.glob("*ginger*.jpg")) + sorted(BRAIN.glob("*orange*.jpg"))
    rigs = {}
    for cid, path in CATS:
        if cid == "ginger":
            if not ginger_candidates:
                raise FileNotFoundError("Orange Tabby image not found yet in brain dir!")
            path = ginger_candidates[-1]
        rigs[cid] = process_cat(cid, path)

    process_hands()
    process_rooms()

    gen_ts = ROOT / "src" / "data" / "catRigs.generated.ts"
    gen_ts.parent.mkdir(parents=True, exist_ok=True)
    gen_ts.write_text(
        "// Auto-generated by scripts/build_assets.py — do not hand-edit\n"
        'import type { CatRigAnchors } from "../engine/types";\n\n'
        f"export const CAT_RIGS: Record<string, CatRigAnchors> = {json.dumps(rigs, indent=2)};\n",
        encoding="utf-8",
    )
    print(f"\nWrote {gen_ts}")


if __name__ == "__main__":
    main()
