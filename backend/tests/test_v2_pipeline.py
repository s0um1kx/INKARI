"""End-to-end tests for INKARI v2 sheets (EN, BN, HI, TA, TE) and script-detection floor fix."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from pipeline.run import make_font
from pipeline.segment import detect_sheet_script
from pipeline.v2 import (
    binarize_v2_sheet,
    crop_v2_glyphs,
    load_v2_spec,
    try_straighten_v2,
)
from pipeline.validate import (
    BadSheetShape,
    find_corner_markers,
    to_grayscale_sheet,
    warp_to_centers,
)

SHEETS_DIR = ROOT / "frontend" / "sheets"
FONT_PATH = ROOT / "backend" / "pipeline" / "fonts" / "nirmala.ttf"

EXPECTED_COUNTS = {
    "en": 90,
    "bn": 60,
    "hi": 60,
    "ta": 58,
    "te": 66,
}


def make_filled_v2_sheet(script: str, add_shadow: bool = False, pen_rgb=(28, 28, 32)) -> Image.Image:
    """Load the real rendered v2 sheet PNG and write every single character onto its baseline."""
    img = Image.open(SHEETS_DIR / f"inkari-sheet-{script}-v2.png").convert("RGB")
    draw = ImageDraw.Draw(img)
    spec = load_v2_spec()
    pw, ph = spec["pageMm"]
    sx = img.width / pw
    sy = img.height / ph
    base_ratio = spec["scripts"][script]["guideRatios"]["base"]

    font_size = int(round(44 * (img.width / 1588.0)))
    font = ImageFont.truetype(str(FONT_PATH), size=font_size)

    for cell in spec["scripts"][script]["cells"]:
        x0, y0, x1, y1 = cell["boxMm"]
        cx = ((x0 + x1) * 0.5) * sx
        by = (y0 + (y1 - y0) * base_ratio) * sy
        char = cell["char"]
        text = f"\u25CC{char}" if cell["isMark"] else char
        # Center ink horizontally inside writing box and anchor near the real baseline
        bb = draw.textbbox((0, 0), text, font=font)
        tw = bb[2] - bb[0]
        th = bb[3] - bb[1]
        tx = cx - tw * 0.5 - bb[0]
        # Keep short marks and tall glyphs comfortably inside the writing box
        box_top = y0 * sy + 8
        box_bot = y1 * sy - 8
        ty = min(max(by - bb[3], box_top - bb[1]), box_bot - bb[3])
        if cell["char"] in (".", ",", ":", ";", "_"):
            ty = by - th - bb[1] + 2
        draw.text((tx, ty), text, fill=pen_rgb, font=font)

    if add_shadow:
        arr = np.asarray(img, dtype=np.float32)
        h, w, _ = arr.shape
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        # Diagonal lighting drop down to 62% brightness in the bottom-right corner
        shade = 1.0 - 0.38 * ((xx / w) * 0.6 + (yy / h) * 0.4)
        arr = np.clip(arr * shade[:, :, None], 0, 255).astype(np.uint8)
        img = Image.fromarray(arr, mode="RGB")
    return img


@pytest.mark.parametrize("script", ["en", "bn", "hi", "ta", "te"])
def test_v2_blank_sheet_has_zero_false_ink(script: str, tmp_path: Path):
    sheet_path = SHEETS_DIR / f"inkari-sheet-{script}-v2.png"
    assert sheet_path.exists(), f"Missing rendered v2 sheet: {sheet_path}"

    with Image.open(sheet_path) as img:
        gray = to_grayscale_sheet(img)
        rgb = img.convert("RGB")
        markers = find_corner_markers(gray)
        v2_res = try_straighten_v2(gray, markers, warp_to_centers, rgb_img=rgb)
        assert v2_res is not None, f"{script}: v2 barcode + orientation bar must be detected"
        rect_gray, rect_rgb, detected, turns = v2_res
        assert detected == script
        assert turns == 0

        binary = binarize_v2_sheet(rect_gray, sheet_rgb=rect_rgb)
        glyphs = crop_v2_glyphs(binary, script)
        non_empty = [ch for ch, g in glyphs.items() if g.getextrema()[0] < 128]
        assert non_empty == [], f"{script}: light guides leaked into blank cells: {non_empty}"

    with pytest.raises(BadSheetShape):
        make_font(sheet_path, tmp_path / f"{script}-blank.otf", script=script)


@pytest.mark.parametrize("script", ["en", "bn", "hi", "ta", "te"])
def test_v2_filled_sheet_extracts_every_glyph(script: str, tmp_path: Path):
    filled = make_filled_v2_sheet(script, add_shadow=True)
    photo = tmp_path / f"{script}-filled.png"
    filled.save(photo)

    # Deliberately pass the wrong requested script to verify 5-bit barcode auto-correction
    wrong_req = "hi" if script != "hi" else "en"
    out_ttf = tmp_path / f"{script}.ttf"
    res = make_font(photo, out_ttf, script=wrong_req)

    assert res["sheet_version"] == "v2"
    assert res["script"] == script
    assert res["glyph_count"] == EXPECTED_COUNTS[script], f"{script} missing: {res['skipped_blank']}"
    assert res["skipped_blank"] == []

    font = TTFont(out_ttf)
    cmap = font.getBestCmap()
    for cell in load_v2_spec()["scripts"][script]["cells"]:
        assert ord(cell["char"]) in cmap, f"{script}: {cell['char']} missing from compiled cmap"


def test_v2_rotated_sheet_straightens(tmp_path: Path):
    filled = make_filled_v2_sheet("bn")
    for deg in (90, 180, 270):
        rot = filled.rotate(deg, expand=True, fillcolor=(255, 255, 255))
        photo = tmp_path / f"bn-rot-{deg}.png"
        rot.save(photo)
        res = make_font(photo, tmp_path / f"bn-rot-{deg}.ttf", script="en")
        assert res["sheet_version"] == "v2"
        assert res["script"] == "bn"
        assert res["glyph_count"] == 60


def test_v1_script_detection_floor_prevents_false_switch():
    # Faint sparse noise where score9 > score6 * 1.3 could previously trigger falsely
    arr = np.full((1754, 1240), 255, dtype=np.uint8)
    arr[100:103, 200] = 0  # tiny speck on 9-col edge, far below real grid score (~0.002)
    img = Image.fromarray(arr, mode="L")
    detected, warnings = detect_sheet_script(img, requested_script="bn")
    assert detected == "bn"
    assert warnings == []


def test_v2_script_id_codes_correct_every_single_bit_flip():
    from pipeline.v2 import decode_script_id
    spec = load_v2_spec()
    fid = spec["fiducialsMm"]
    ox, oy = fid["scriptIdOrigin"]
    bw, bh = fid["scriptIdBitSize"]
    gap = fid["scriptIdBitGap"]
    sx, sy = 1240 / spec["pageMm"][0], 1754 / spec["pageMm"][1]

    # Pairwise Hamming distance must be >= 3 across all 5 scripts
    names = list(spec["scripts"].keys())
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            b1 = spec["scripts"][names[i]]["scriptIdBits"]
            b2 = spec["scripts"][names[j]]["scriptIdBits"]
            assert sum(a != b for a, b in zip(b1, b2)) >= 3

    # Every single 1-bit flip must still uniquely decode to the true script
    for script, cfg in spec["scripts"].items():
        bits = cfg["scriptIdBits"]
        for flip in range(len(bits)):
            flipped = [1 - b if k == flip else b for k, b in enumerate(bits)]
            arr = np.full((1754, 1240), 255, dtype=np.uint8)
            for k, val in enumerate(flipped):
                if val:
                    x0 = int(round((ox + k * (bw + gap)) * sx))
                    x1 = int(round((ox + k * (bw + gap) + bw) * sx))
                    y0 = int(round(oy * sy))
                    y1 = int(round((oy + bh) * sy))
                    arr[y0:y1, x0:x1] = 0
            # Ensure at least one dark and one light bit remain after flip
            if 0 < sum(flipped) < len(flipped):
                det, dist = decode_script_id(Image.fromarray(arr, mode="L"))
                assert det == script and dist == 1, f"{script} flip {flip} -> {(det, dist)}"


def test_v2_dot_glyph_survives_python_trace():
    from pipeline.vectorize import trace_glyph
    arr = np.full((24, 24), 255, dtype=np.uint8)
    arr[10:12, 10:11] = 0  # 2px dot (area = 2)
    path = trace_glyph(Image.fromarray(arr, mode="L"), turdsize=1)
    assert len(list(path)) >= 1

