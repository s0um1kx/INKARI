"""Generate deterministic guideline sheet fixtures and Python reference snapshots."""

import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from pipeline.cleanup import binarize_sheet
from pipeline.compile import build_font
from pipeline.metrics import glyph_ink_bbox
from pipeline.segment import char_grid, compute_grid_boxes, crop_glyphs, detect_sheet_script
from pipeline.sheet import (
    SHEET_HEIGHT,
    SHEET_WIDTH,
    corner_marker_boxes,
    draw_corner_markers,
    draw_orientation_bar,
)
from pipeline.validate import _bar_contrast, check_sheet_is_filled, find_corner_markers, straighten
from pipeline.vectorize import trace_glyph

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def render_sheet(script: str = "bn", fill_count: int | None = None, bar: bool = True, shadow: bool = False, clutter: bool = False) -> Image.Image:
    img = Image.new("L", (SHEET_WIDTH, SHEET_HEIGHT), 255)
    draw = ImageDraw.Draw(img)
    chars = char_grid(script=script)
    boxes = compute_grid_boxes(SHEET_WIDTH, SHEET_HEIGHT, chars=chars)
    limit = len(chars) if fill_count is None else fill_count

    for idx, entry in enumerate(boxes):
        x0, y0, x1, y1 = entry["box"]
        draw.rectangle([x0, y0, x1, y1], outline=0, width=2)
        if idx >= limit:
            continue
        cx = (x0 + x1) / 2
        cy = (y0 + y1) / 2
        rx = (x1 - x0) * (0.14 + (idx % 3) * 0.03)
        ry = (y1 - y0) * (0.16 + (idx % 3) * 0.04)
        w = 5 + (idx % 2)
        if idx % 3 == 0:
            draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=0, width=w)
        elif idx % 3 == 1:
            draw.line([cx - rx, cy + ry, cx, cy - ry, cx + rx, cy + ry], fill=0, width=w)
        else:
            draw.rectangle([cx - rx * 0.8, cy - ry * 0.8, cx + rx * 0.8, cy + ry * 0.8], outline=0, width=w)

    draw_corner_markers(draw, SHEET_WIDTH, SHEET_HEIGHT)
    if bar:
        draw_orientation_bar(draw, SHEET_WIDTH, SHEET_HEIGHT)
    if clutter:
        # Small dark mark safely away from the top-left corner marker
        draw.rectangle([220, 220, 250, 250], fill=0)
    if shadow:
        arr = np.asarray(img, dtype=np.float32)
        yy, xx = np.mgrid[0:SHEET_HEIGHT, 0:SHEET_WIDTH]
        gradient = 1.0 - 0.22 * (xx / SHEET_WIDTH) - 0.08 * (yy / SHEET_HEIGHT)
        arr = np.clip(arr * gradient, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr, mode="L")
    return img


def snapshot_fixture(name: str, img: Image.Image, requested_script: str) -> dict:
    png_path = FIXTURES_DIR / f"{name}.png"
    img.save(png_path, format="PNG")

    corners = find_corner_markers(img)
    rectified, warnings = straighten(img)
    bar_score = float(_bar_contrast(rectified))
    binary = binarize_sheet(rectified)
    detected_script, detect_warnings = detect_sheet_script(binary, requested_script=requested_script)
    warnings.extend(detect_warnings)

    chars = char_grid(script=detected_script)
    glyphs = crop_glyphs(binary, chars=chars)
    check_sheet_is_filled(glyphs)

    bboxes = {}
    entries = {}
    blank = []
    for ch in chars:
        g = glyphs[ch]
        bb = glyph_ink_bbox(g)
        if bb is None:
            blank.append(ch)
            continue
        bboxes[ch] = list(bb)
        entries[ch] = {
            "path": trace_glyph(g),
            "crop_height": g.height,
            "crop_width": g.width,
            "bbox": bb,
        }

    fam = "INKARI Bangla" if detected_script == "bn" else ("INKARI Hindi" if detected_script == "hi" else "INKARI Latin")
    ttf_path = FIXTURES_DIR / f"{name}.ref.ttf"
    build_font(entries, units_per_em=1000, is_ttf=True, family_name=fam).save(str(ttf_path))

    font = TTFont(ttf_path)
    cmap = font.getBestCmap() or {}
    hmtx = font["hmtx"].metrics
    advance_widths = {str(cp): int(hmtx[gname][0]) for cp, gname in sorted(cmap.items())}

    binary_path = FIXTURES_DIR / f"{name}.ref.bin.png"
    binary.save(binary_path, format="PNG")

    snap = {
        "fixture": name,
        "requestedScript": requested_script,
        "script": detected_script,
        "imageSize": [img.width, img.height],
        "corners": {k: [round(float(v[0]), 2), round(float(v[1]), 2)] for k, v in sorted(corners.items())},
        "barContrast": round(bar_score, 2),
        "warnings": warnings,
        "glyphCount": len(entries),
        "skippedBlank": blank,
        "glyphBboxes": bboxes,
        "unitsPerEm": int(font["head"].unitsPerEm),
        "ascent": int(font["hhea"].ascent),
        "descent": int(font["hhea"].descent),
        "cmapCodepoints": sorted(int(cp) for cp in cmap.keys()),
        "advanceWidths": advance_widths,
        "binarySha256": hashlib.sha256(np.asarray(binary).tobytes()).hexdigest(),
    }
    return snap


def main() -> None:
    FIXTURES_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("bn_upright", render_sheet("bn"), "bn"),
        ("hi_upright", render_sheet("hi"), "hi"),
        ("en_upright", render_sheet("en"), "en"),
        ("bn_rot90", render_sheet("bn").rotate(90, expand=True), "bn"),
        ("bn_rot180", render_sheet("bn").rotate(180, expand=True), "bn"),
        ("bn_rot270", render_sheet("bn").rotate(270, expand=True), "bn"),
        ("bn_shadow", render_sheet("bn", shadow=True), "bn"),
        ("bn_clutter", render_sheet("bn", clutter=True), "bn"),
        ("bn_nobar", render_sheet("bn", bar=False), "bn"),
        ("bn_mismatch_on_en", render_sheet("en"), "bn"),
        ("en_mismatch_on_bn", render_sheet("bn"), "en"),
    ]

    manifest = {}
    for name, img, req_script in specs:
        snap = snapshot_fixture(name, img, req_script)
        snap_path = FIXTURES_DIR / f"{name}.ref.json"
        snap_path.write_text(json.dumps(snap, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        manifest[name] = hashlib.sha256(snap_path.read_bytes()).hexdigest()

    # Error fixtures without font snapshots
    render_sheet("bn", fill_count=2).save(FIXTURES_DIR / "err_blank.png", format="PNG")
    missing_tl = render_sheet("bn")
    tl = corner_marker_boxes(SHEET_WIDTH, SHEET_HEIGHT)["top_left"]
    ImageDraw.Draw(missing_tl).rectangle(tl, fill=255)
    missing_tl.save(FIXTURES_DIR / "err_missing_tl.png", format="PNG")

    (FIXTURES_DIR / "manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    print(f"Generated {len(specs)} reference fixtures and 2 error fixtures in {FIXTURES_DIR}")


if __name__ == "__main__":
    main()
