"""Photo of a filled sheet -> font file. The whole pipeline, in memory; the API and the CLI both call this."""

from pathlib import Path
import time

from PIL import Image

from pipeline.cleanup import binarize_sheet
from pipeline.compile import build_font
from pipeline.metrics import glyph_ink_bbox
from pipeline.segment import char_grid, crop_glyphs, detect_sheet_script
from pipeline.v2 import (
    binarize_v2_sheet,
    crop_v2_glyphs,
    get_v2_baseline_fraction,
    try_straighten_v2,
    v2_chars,
)
from pipeline.validate import (
    check_sheet_is_filled,
    find_corner_markers,
    straighten,
    to_grayscale_sheet,
    warp_to_centers,
)
from pipeline.vectorize import trace_glyph

_FAMILY_NAMES = {
    "bn": "INKARI Bangla",
    "hi": "INKARI Hindi",
    "ta": "INKARI Tamil",
    "te": "INKARI Telugu",
    "en": "INKARI Latin",
}


def make_font(photo: Path, out: Path, script: str = "bn") -> dict:
    """Write the font to `out` (.otf or .ttf). Auto-detects v2 sheets (EN/BN/HI/TA/TE) with v1 fallback."""
    warnings: list[str] = []
    with Image.open(photo) as img:
        gray = to_grayscale_sheet(img)
        rgb = img.convert("RGB") if img.mode in ("RGB", "RGBA") else None
        markers = find_corner_markers(gray)
        v2_res = try_straighten_v2(gray, markers, warp_to_centers, rgb_img=rgb)
        if v2_res is not None:
            sheet_gray, sheet_rgb, detected_script, _turns = v2_res
            sheet = binarize_v2_sheet(sheet_gray, sheet_rgb=sheet_rgb)
            is_v2 = True
            if script and script.lower() != detected_script:
                warnings.append(
                    f"Detected {detected_script.upper()} v2 guideline sheet barcode. Processed as {detected_script.upper()}."
                )
            script = detected_script
        else:
            sheet_gray, warnings = straighten(gray, markers=markers)
            sheet = binarize_sheet(sheet_gray)
            is_v2 = False

    if is_v2:
        chars = v2_chars(script)
        glyphs = crop_v2_glyphs(sheet, script)
        baseline_fraction = get_v2_baseline_fraction(script)
    else:
        script, detect_warnings = detect_sheet_script(sheet, requested_script=script)
        warnings.extend(detect_warnings)
        chars = char_grid(script=script)
        glyphs = crop_glyphs(sheet, chars=chars)
        baseline_fraction = 0.78

    check_sheet_is_filled(glyphs)

    entries, blank = {}, []
    for char in chars:
        glyph = glyphs[char]
        bbox = glyph_ink_bbox(glyph)
        if bbox is None:
            blank.append(char)  # never written: leave it out instead of shipping an empty glyph
            continue
        entries[char] = {
            "path": trace_glyph(glyph, turdsize=1 if is_v2 else 2),
            "crop_height": glyph.height,
            "crop_width": glyph.width,
            "bbox": bbox,
        }

    s = script.lower()
    family_name = _FAMILY_NAMES.get(s, "INKARI Latin")
    is_ttf = out.suffix.lower() == ".ttf"
    tmp_out = out.with_name(f"{out.name}.{time.time_ns()}.tmp")
    try:
        build_font(
            entries,
            units_per_em=1000,
            is_ttf=is_ttf,
            family_name=family_name,
            baseline_fraction=baseline_fraction,
        ).save(str(tmp_out))
        tmp_out.replace(out)
    finally:
        tmp_out.unlink(missing_ok=True)
    return {
        "glyph_count": len(entries),
        "skipped_blank": blank,
        "warnings": warnings,
        "script": script,
        "sheet_version": "v2" if is_v2 else "v1",
    }
