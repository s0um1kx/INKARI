"""INKARI v2 sheet detection, guide-aware cleanup, and exact box cropping.

Reads canonical millimeter geometry from frontend/sheets/sheets-v2-spec.json
so the SVG generator, Python engine, and browser JS engine share one spec.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

V2_SHEET_WIDTH = 1240
V2_SHEET_HEIGHT = 1754

V2_BAR_MIN_CONTRAST = 65.0
V2_BAR_MIN_MARGIN = 35.0
V2_BIT_CONTRAST = 55.0
V2_INK_THRESHOLD = 138  # normalized gray (paper=255): guides >=172 vanish, pen ink <=137 stays solid
V2_CROP_INSET_MM = 0.55

DOT_SENSITIVE_CHARS = frozenset(
    ".,:;!?ij"
    + "ংঃঁ"
    + "ंःँ्"
    + "்ஃ"
    + "ంఃఁ్"
)

_SPEC_PATH = Path(__file__).resolve().parent.parent.parent / "frontend" / "sheets" / "sheets-v2-spec.json"


@lru_cache(maxsize=1)
def load_v2_spec() -> dict:
    with _SPEC_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def _mm_to_px_x(mm: float, spec: dict, width: int = V2_SHEET_WIDTH) -> float:
    return mm * (width / spec["pageMm"][0])


def _mm_to_px_y(mm: float, spec: dict, height: int = V2_SHEET_HEIGHT) -> float:
    return mm * (height / spec["pageMm"][1])


def v2_corner_marker_boxes(width: int = V2_SHEET_WIDTH, height: int = V2_SHEET_HEIGHT) -> dict:
    spec = load_v2_spec()
    fid = spec["fiducialsMm"]
    s_x = _mm_to_px_x(fid["cornerSize"], spec, width)
    s_y = _mm_to_px_y(fid["cornerSize"], spec, height)
    m_x = _mm_to_px_x(fid["cornerInset"], spec, width)
    m_y = _mm_to_px_y(fid["cornerInset"], spec, height)
    return {
        "top_left": (m_x, m_y, m_x + s_x, m_y + s_y),
        "top_right": (width - m_x - s_x, m_y, width - m_x, m_y + s_y),
        "bottom_left": (m_x, height - m_y - s_y, m_x + s_x, height - m_y),
        "bottom_right": (width - m_x - s_x, height - m_y - s_y, width - m_x, height - m_y),
    }


def v2_orientation_bar_box(width: int = V2_SHEET_WIDTH, height: int = V2_SHEET_HEIGHT) -> tuple[int, int, int, int]:
    spec = load_v2_spec()
    x0, y0, x1, y1 = spec["fiducialsMm"]["orientationBar"]
    return (
        int(round(_mm_to_px_x(x0, spec, width))),
        int(round(_mm_to_px_y(y0, spec, height))),
        int(round(_mm_to_px_x(x1, spec, width))),
        int(round(_mm_to_px_y(y1, spec, height))),
    )


def _v2_bar_contrast(sheet: Image.Image) -> float:
    x0, y0, x1, y1 = v2_orientation_bar_box(sheet.width, sheet.height)
    a = np.asarray(sheet, dtype=np.float32)
    bar = a[y0 + 2 : max(y0 + 3, y1 - 2), x0 + 4 : x1 - 4].mean()
    top_strip = a[max(0, y0 - 24) : max(1, y0 - 8), x0 + 4 : x1 - 4]
    bot_strip = a[min(a.shape[0] - 1, y1 + 8) : min(a.shape[0], y1 + 24), x0 + 4 : x1 - 4]
    around = np.concatenate([top_strip.ravel(), bot_strip.ravel()]).mean()
    return float(around - bar)


def decode_script_id(sheet_gray: Image.Image) -> tuple[str | None, int]:
    """Decode the 5-bit v2 Script ID barcode in the top margin.

    Returns (script_code, hamming_distance), or (None, 99) if absent/ambiguous.
    Rejects uniform white/black strips (such as legacy v1 orientation bars).
    """
    spec = load_v2_spec()
    fid = spec["fiducialsMm"]
    ox, oy = fid["scriptIdOrigin"]
    bw, bh = fid["scriptIdBitSize"]
    gap = fid["scriptIdBitGap"]
    a = np.asarray(sheet_gray.convert("L"), dtype=np.float32)
    h, w = a.shape

    n_bits = len(next(iter(spec["scripts"].values()))["scriptIdBits"])

    # Paper reference above the barcode (strictly inside quiet zone)
    ref_x0 = max(0, int(round(_mm_to_px_x(ox, spec, w))))
    ref_x1 = min(w, int(round(_mm_to_px_x(ox + n_bits * bw + (n_bits - 1) * gap, spec, w))))
    ref_y0 = max(0, int(round(_mm_to_px_y(oy - 4.0, spec, h))))
    ref_y1 = max(ref_y0 + 1, int(round(_mm_to_px_y(oy - 1.5, spec, h))))
    paper = float(np.median(a[ref_y0:ref_y1, ref_x0:ref_x1]))

    diffs = []
    for i in range(n_bits):
        bx0 = ox + i * (bw + gap) + 0.55
        bx1 = ox + i * (bw + gap) + bw - 0.55
        by0 = oy + 0.45
        by1 = oy + bh - 0.45
        px0 = max(0, int(round(_mm_to_px_x(bx0, spec, w))))
        px1 = min(w, max(px0 + 1, int(round(_mm_to_px_x(bx1, spec, w)))))
        py0 = max(0, int(round(_mm_to_px_y(by0, spec, h))))
        py1 = min(h, max(py0 + 1, int(round(_mm_to_px_y(by1, spec, h)))))
        diffs.append(paper - float(a[py0:py1, px0:px1].mean()))

    # Require both a dark bit and a white bit so uniform v1 bars/paper never match
    if (max(diffs) - min(diffs)) < V2_BIT_CONTRAST:
        return None, 99

    observed = [1 if d >= V2_BIT_CONTRAST * 0.7 else 0 for d in diffs]
    scored = []
    for script, pattern in spec["scripts"].items():
        bits = pattern["scriptIdBits"]
        dist = sum(1 for x, y in zip(observed, bits) if x != y)
        scored.append((dist, script))
    scored.sort()
    best_dist, best_script = scored[0]
    runner_dist = scored[1][0] if len(scored) > 1 else 99
    if best_dist == 0 or (best_dist == 1 and runner_dist > 1):
        return best_script, best_dist
    return None, 99


def try_straighten_v2(
    img_gray: Image.Image,
    marker_centers: dict,
    warp_fn,
    rgb_img: Image.Image | None = None,
) -> tuple[Image.Image, Image.Image | None, str, int] | None:
    """Attempt v2 rectification + Script ID decode across all 4 rotations.

    Returns (rectified_gray, rectified_rgb_or_none, script, turns), or None if
    the photo does not carry a valid v2 orientation bar + Script ID barcode.
    """
    canonical_centers = {
        name: ((x0 + x1) / 2.0, (y0 + y1) / 2.0)
        for name, (x0, y0, x1, y1) in v2_corner_marker_boxes().items()
    }
    sheets = [warp_fn(img_gray, marker_centers, canonical_centers, turns) for turns in range(4)]
    scores = [_v2_bar_contrast(s) for s in sheets]
    best = int(np.argmax(scores))
    runner_up = max(sc for i, sc in enumerate(scores) if i != best)
    if scores[best] < V2_BAR_MIN_CONTRAST or (scores[best] - runner_up) < V2_BAR_MIN_MARGIN:
        return None
    script, _dist = decode_script_id(sheets[best])
    if script is None:
        return None
    rect_rgb = warp_fn(rgb_img, marker_centers, canonical_centers, best) if rgb_img is not None else None
    return sheets[best], rect_rgb, script, best


def binarize_v2_sheet(sheet_gray: Image.Image, sheet_rgb: Image.Image | None = None) -> Image.Image:
    """Normalize uneven lighting and cleanly drop light v2 guides while keeping pen ink."""
    arr = np.asarray(sheet_gray.convert("L"), dtype=np.float32)

    # Color pass: wipe out the soft vermilion baseline before grayscale normalization
    if sheet_rgb is not None and sheet_rgb.size == sheet_gray.size:
        rgb = np.asarray(sheet_rgb.convert("RGB"), dtype=np.int16)
        red_guide = (rgb[:, :, 0] - rgb[:, :, 2] > 24) & (rgb[:, :, 0] > 115) & (rgb[:, :, 1] > 95)
        arr = arr.copy()
        arr[red_guide] = 255.0

    h, w = arr.shape
    small_w = max(1, w // 4)
    small_h = max(1, h // 4)
    small = cv2.resize(arr, (small_w, small_h), interpolation=cv2.INTER_AREA)
    # Morphological close removes ink strokes and guides to estimate local paper brightness
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19))
    bg_small = cv2.dilate(small, k)
    bg_small = cv2.GaussianBlur(bg_small, (0, 0), sigmaX=7.0, sigmaY=7.0)
    bg = cv2.resize(bg_small, (w, h), interpolation=cv2.INTER_LINEAR)

    norm = np.clip((arr * 255.0) / np.maximum(bg, 24.0), 0.0, 255.0)
    binary = np.where(norm < V2_INK_THRESHOLD, 0, 255).astype(np.uint8)
    return Image.fromarray(binary, mode="L")


def _clean_cell_bitmap(crop_arr: np.ndarray, char: str) -> np.ndarray:
    """Remove thin edge remnants and tiny isolated camera specks inside one glyph cell."""
    ink = (crop_arr < 128).astype(np.uint8)
    if not ink.any():
        return crop_arr

    h, w = ink.shape
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    min_area = 2 if char in DOT_SENSITIVE_CHARS else 6
    keep = np.zeros_like(ink)

    for lbl in range(1, num_labels):
        x = stats[lbl, cv2.CC_STAT_LEFT]
        y = stats[lbl, cv2.CC_STAT_TOP]
        bw = stats[lbl, cv2.CC_STAT_WIDTH]
        bh = stats[lbl, cv2.CC_STAT_HEIGHT]
        area = stats[lbl, cv2.CC_STAT_AREA]
        if area < min_area:
            continue
        # Drop long ultra-thin cell-border remnants clipped onto the crop perimeter
        if (y <= 1 or y + bh >= h - 1) and bh <= 3 and bw > w * 0.55:
            continue
        if (x <= 1 or x + bw >= w - 1) and bw <= 3 and bh > h * 0.55:
            continue
        keep[labels == lbl] = 1

    out = np.where(keep > 0, 0, 255).astype(np.uint8)
    return out


def get_v2_baseline_fraction(script: str) -> float:
    spec = load_v2_spec()
    return float(spec["scripts"][script.lower()]["guideRatios"]["base"])


def v2_chars(script: str) -> list[str]:
    spec = load_v2_spec()
    return [c["char"] for c in spec["scripts"][script.lower()]["cells"]]


def crop_v2_glyphs(binary: Image.Image, script: str) -> dict[str, Image.Image]:
    """Crop every writing box strictly from sheets-v2-spec.json (no label strip included)."""
    spec = load_v2_spec()
    s = script.lower()
    cells = spec["scripts"][s]["cells"]
    arr = np.asarray(binary.convert("L"), dtype=np.uint8)
    h, w = arr.shape
    inset_x = _mm_to_px_x(V2_CROP_INSET_MM, spec, w)
    inset_y = _mm_to_px_y(V2_CROP_INSET_MM, spec, h)

    result = {}
    for cell in cells:
        x0_mm, y0_mm, x1_mm, y1_mm = cell["boxMm"]
        x0 = max(0, int(round(_mm_to_px_x(x0_mm, spec, w) + inset_x)))
        y0 = max(0, int(round(_mm_to_px_y(y0_mm, spec, h) + inset_y)))
        x1 = min(w, max(x0 + 1, int(round(_mm_to_px_x(x1_mm, spec, w) - inset_x))))
        y1 = min(h, max(y0 + 1, int(round(_mm_to_px_y(y1_mm, spec, h) - inset_y))))
        cleaned = _clean_cell_bitmap(arr[y0:y1, x0:x1], cell["char"])
        result[cell["char"]] = Image.fromarray(cleaned, mode="L")
    return result
