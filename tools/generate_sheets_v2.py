"""Generate INKARI minimalist A4 vector guideline sheets (SVG + spec JSON + JS spec).

Clean paper-and-ink stationery layout:
- Light hairline box for each writing slot (separates cleanly below pen ink)
- Clean X (center vertical) and Y (x-height/matra/top + vermilion baseline) guides inside every box
- Small muted reference glyph floating cleanly above each box (zero border collision)
- New Inkari logo lockup embedded directly from frontend/logo/logo.svg
- Clean fiducial corner squares, top orientation bar, and 6-bit Script ID barcode (30 mm quiet zone)

Supported scripts: en (90), bn (60), hi (60), ta (58), te (66).
"""

from __future__ import annotations

import html
import json
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "frontend" / "sheets"

# A4 dimensions in millimeters
PAGE_W = 210.0
PAGE_H = 297.0

# Vision fiducials (pure black #000000, guaranteed >= 30 mm quiet zone to TR)
CORNER_SIZE = 7.5
CORNER_INSET = 7.5
ORIENT_BAR = (28.0, 9.8, 134.0, 12.2)
SCRIPT_ID_ORIGIN = (138.0, 9.8)
SCRIPT_ID_BIT_W = 3.8
SCRIPT_ID_BIT_GAP = 0.9
SCRIPT_ID_BIT_H = 2.4

# 6-bit codes with minimum pairwise Hamming distance = 3 (1-bit error correction, zero collisions)
# and weight in 2..3 (distance >= 2 from uniform all-0 / all-1 legacy bars).
SCRIPT_BITS = {
    "en": [0, 0, 0, 0, 1, 1],
    "bn": [0, 0, 1, 1, 0, 0],
    "hi": [0, 1, 0, 1, 0, 1],
    "ta": [0, 1, 1, 0, 1, 0],
    "te": [1, 0, 0, 1, 1, 0],
}

# Minimal Paper + Charcoal + Soft Vermilion palette
C_INK = "#141414"
C_DARK = "#000000"
C_LABEL = "#4F4F4F"
C_MUTED = "#787878"
C_FAINT = "#9A9A9A"
C_TICK = "#C8C8C8"
C_RULE = "#EAEAEA"
C_GUIDE_MID = "#D0D0D0"
C_GUIDE_MATRA = "#C2C2C2"
C_GUIDE_BASE = "#E4A9A4"  # soft vermilion hairline (luminance ~183, drops cleanly below ink)
C_GUIDE_BASE_TXT = "#B65C55"
C_GUIDE_X = "#DFDFDF"
C_GHOST = "#DCDCDC"

FONT_SERIF = "Georgia, 'Times New Roman', serif"
FONT_SANS = "'Segoe UI', -apple-system, Helvetica, Arial, sans-serif"
FONT_MONO = "'Consolas', 'Courier New', monospace"
FONT_GLYPH_LATIN = "'Segoe UI', Arial, sans-serif"
FONT_GLYPH_INDIC = "'Nirmala UI', 'Noto Sans Bengali', 'Noto Sans Devanagari', 'Noto Sans Tamil', 'Noto Sans Telugu', sans-serif"

LOGO_SVG_PATH = ROOT / "frontend" / "logo" / "logo.svg"


def load_inkari_wordmark_path() -> tuple[str, float, float, float, float]:
    """Extract only the big full Inkari wordmark path from frontend/logo/logo.svg and its tight bounds."""
    import re
    raw = LOGO_SVG_PATH.read_text(encoding="utf-8")
    groups = re.findall(r"<g[^>]*>.*?</g>", raw, re.S)
    wordmark_group = groups[-1]
    path_tag = re.search(r"<path[^>]+/>", wordmark_group).group(0).replace("#0D0D0D", C_INK)
    d = re.search(r'd="([^"]+)"', path_tag).group(1)
    nums = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+", d)]
    xs = nums[0::2]
    ys = nums[1::2]
    return path_tag, min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)


def matra_placement(char: str) -> str | None:
    """Return relative placement role for combining marks/matras, or None for base glyphs."""
    pre_base = {"ি", "ে", "ৈ", "ि", "ெ", "ே", "ை"}
    post_base = {"া", "ী", "ং", "ঃ", "ा", "ी", "ः", "ா", "ீ", "ా", "ం", "ః"}
    circumflex = {"ো", "ৌ", "ो", "ौ", "ொ", "ோ", "ௌ"}
    lower = {"ু", "ূ", "ৃ", "ु", "ू", "ृ", "्", "ு", "ூ", "ు", "ూ", "ృ", "ౄ", "్"}
    upper = {"ঁ", "ं", "ँ", "े", "ै", "ி", "்", "ఁ", "ి", "ీ", "ె", "ే", "ై", "ొ", "ో", "ౌ"}
    if char in pre_base:
        return "pre"
    if char in post_base:
        return "post"
    if char in circumflex:
        return "circum"
    if char in lower:
        return "lower"
    if char in upper:
        return "upper"
    return None


SCRIPTS: dict[str, dict] = {
    "en": {
        "code": "EN-01",
        "name": "English",
        "native": None,
        "native_x": None,
        "glyph_font": FONT_GLYPH_LATIN,
        "font_size_label": 2.9,
        "cell_w": 16.0,
        "cell_gap_x": 2.2,
        "label_h": 4.4,
        "band_hdr_h": 4.0,
        "band_gap": 4.0,
        "row_gap": 2.3,
        "grid_top": 34.0,
        "grid_bottom": 274.5,
        "grid_center_x": 105.0,
        "max_cols": 10,
        "guides": {"asc": 0.14, "mid": 0.36, "base": 0.74, "desc": 0.91},
        "mid_label": "x",
        "mid_is_strong": False,
        "groups": [
            {"title": "Uppercase", "rows": [list("ABCDEFGHIJ"), list("KLMNOPQRST"), list("UVWXYZ")]},
            {"title": "Lowercase", "rows": [list("abcdefghij"), list("klmnopqrst"), list("uvwxyz")]},
            {"title": "Digits", "rows": [list("0123456789")]},
            {"title": "Symbols", "rows": [list(".,!?'\"()-:"), list(";@#$%&*+=/"), list("\\_[]{}<>")]},
        ],
    },
    "bn": {
        "code": "BN-01",
        "name": "Bengali",
        "native": "বাংলা",
        "native_x": 62.5,
        "glyph_font": FONT_GLYPH_INDIC,
        "font_size_label": 3.15,
        "cell_w": 22.4,
        "cell_gap_x": 2.6,
        "label_h": 4.8,
        "band_hdr_h": 4.4,
        "band_gap": 4.4,
        "row_gap": 2.0,
        "grid_top": 34.5,
        "grid_bottom": 274.5,
        "grid_center_x": 105.0,
        "max_cols": 7,
        "guides": {"asc": 0.14, "mid": 0.30, "base": 0.72, "desc": 0.90},
        "mid_label": "matra",
        "mid_is_strong": True,
        "groups": [
            {"title": "স্বরবর্ণ · Vowels", "rows": [["অ", "আ", "ই", "ঈ", "উ", "ঊ"], ["ঋ", "এ", "ঐ", "ও", "ঔ"]]},
            {
                "title": "ব্যঞ্জনবর্ণ · Consonants",
                "rows": [
                    ["ক", "খ", "গ", "ঘ", "ঙ"],
                    ["চ", "ছ", "জ", "ঝ", "ঞ"],
                    ["ট", "ঠ", "ড", "ঢ", "ণ"],
                    ["ত", "থ", "দ", "ধ", "ন"],
                    ["প", "ফ", "ব", "ভ", "ম"],
                    ["য", "র", "ল", "শ", "ষ", "স", "হ"],
                    ["ড়", "ঢ়", "য়", "ৎ", "ং", "ঃ", "ঁ"],
                ],
            },
            {"title": "কারচিহ্ন · Vowel signs", "rows": [["া", "ি", "ী", "ু", "ূ"], ["ৃ", "ে", "ৈ", "ো", "ৌ"]]},
        ],
    },
    "hi": {
        "code": "HI-01",
        "name": "Hindi",
        "native": "हिन्दी",
        "native_x": 58.0,
        "glyph_font": FONT_GLYPH_INDIC,
        "font_size_label": 3.15,
        "cell_w": 22.4,
        "cell_gap_x": 2.6,
        "label_h": 4.8,
        "band_hdr_h": 4.4,
        "band_gap": 4.4,
        "row_gap": 2.0,
        "grid_top": 34.5,
        "grid_bottom": 274.5,
        "grid_center_x": 105.0,
        "max_cols": 7,
        "guides": {"asc": 0.14, "mid": 0.30, "base": 0.72, "desc": 0.90},
        "mid_label": "shiro",
        "mid_is_strong": True,
        "groups": [
            {"title": "स्वर · Vowels", "rows": [["अ", "आ", "इ", "ई", "उ", "ऊ"], ["ऋ", "ए", "ऐ", "ओ", "औ"]]},
            {
                "title": "व्यंजन · Consonants",
                "rows": [
                    ["क", "ख", "ग", "घ", "ङ"],
                    ["च", "छ", "ज", "झ", "ञ"],
                    ["ट", "ठ", "ड", "ढ", "ण"],
                    ["त", "थ", "द", "ध", "न"],
                    ["प", "फ", "ब", "भ", "म"],
                    ["य", "र", "ल", "व", "श", "ष", "स"],
                    ["ह", "\u095C", "\u095D", "ं", "ः", "ँ", "्"],
                ],
            },
            {"title": "मात्राएँ · Vowel signs", "rows": [["ा", "ि", "ी", "ु", "ू"], ["ृ", "े", "ै", "ो", "ौ"]]},
        ],
    },
    "ta": {
        "code": "TA-01",
        "name": "Tamil",
        "native": "தமிழ்",
        "native_x": 58.5,
        "glyph_font": FONT_GLYPH_INDIC,
        "font_size_label": 3.0,
        "cell_w": 22.4,
        "cell_gap_x": 2.6,
        "label_h": 4.6,
        "band_hdr_h": 4.0,
        "band_gap": 3.6,
        "row_gap": 1.9,
        "grid_top": 34.5,
        "grid_bottom": 274.5,
        "grid_center_x": 105.0,
        "max_cols": 7,
        "guides": {"asc": 0.14, "mid": 0.34, "base": 0.72, "desc": 0.90},
        "mid_label": "top",
        "mid_is_strong": False,
        "groups": [
            {"title": "உயிர் · Vowels", "rows": [["அ", "ஆ", "இ", "ஈ", "உ", "ஊ"], ["எ", "ஏ", "ஐ", "ஒ", "ஓ", "ஔ", "ஃ"]]},
            {
                "title": "மெய் · Consonants",
                "rows": [
                    ["க", "ங", "ச", "ஞ", "ட", "ண"],
                    ["த", "ந", "ப", "ம", "ய", "ர"],
                    ["ல", "வ", "ழ", "ள", "ற", "ன"],
                ],
            },
            {"title": "கிரந்தம் · Grantha", "rows": [["ஜ", "ஶ", "ஷ", "ஸ", "ஹ"]]},
            {"title": "உயிர்மெய் · Signs", "rows": [["ா", "ி", "ீ", "ு", "ூ", "ெ"], ["ே", "ை", "ொ", "ோ", "ௌ", "்"]]},
            {"title": "எண்கள் · Numerals", "rows": [["௦", "௧", "௨", "௩", "௪"], ["௫", "௬", "௭", "௮", "௯"]]},
        ],
    },
    "te": {
        "code": "TE-01",
        "name": "Telugu",
        "native": "తెలుగు",
        "native_x": 60.5,
        "glyph_font": FONT_GLYPH_INDIC,
        "font_size_label": 3.05,
        "cell_w": 22.4,
        "cell_gap_x": 2.6,
        "label_h": 4.4,
        "band_hdr_h": 3.8,
        "band_gap": 3.2,
        "row_gap": 1.5,
        "grid_top": 34.0,
        "grid_bottom": 274.5,
        "grid_center_x": 105.0,
        "max_cols": 7,
        "guides": {"asc": 0.14, "mid": 0.32, "base": 0.72, "desc": 0.90},
        "mid_label": "top",
        "mid_is_strong": False,
        "groups": [
            {
                "title": "అచ్చులు · Vowels",
                "rows": [
                    ["అ", "ఆ", "ఇ", "ఈ", "ఉ", "ఊ"],
                    ["ఋ", "ౠ", "ఎ", "ఏ", "ఐ", "ఒ"],
                    ["ఓ", "ఔ", "ం", "ః", "ఁ"],
                ],
            },
            {
                "title": "హల్లులు · Consonants",
                "rows": [
                    ["క", "ఖ", "గ", "ఘ", "ఙ"],
                    ["చ", "ఛ", "జ", "ఝ", "ఞ"],
                    ["ట", "ఠ", "డ", "ఢ", "ణ"],
                    ["త", "థ", "ద", "ధ", "న"],
                    ["ప", "ఫ", "బ", "భ", "మ"],
                    ["య", "ర", "ల", "వ", "శ"],
                    ["ష", "స", "హ", "ళ", "ఱ"],
                ],
            },
            {
                "title": "గుణింతాలు · Signs",
                "rows": [
                    ["ా", "ి", "ీ", "ు", "ూ", "ృ", "ౄ"],
                    ["ె", "ే", "ై", "ొ", "ో", "ౌ", "్"],
                ],
            },
        ],
    },
}


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def render_fiducials(script: str) -> list[str]:
    out = ['  <g id="fiducials">']
    s = CORNER_SIZE
    m = CORNER_INSET
    corners = {
        "top_left": (m, m),
        "top_right": (PAGE_W - m - s, m),
        "bottom_left": (m, PAGE_H - m - s),
        "bottom_right": (PAGE_W - m - s, PAGE_H - m - s),
    }
    for name, (cx, cy) in corners.items():
        out.append(
            f'    <rect data-fiducial="{name}" x="{cx:.2f}" y="{cy:.2f}" width="{s:.2f}" height="{s:.2f}" fill="{C_DARK}"/>'
        )
    ox0, oy0, ox1, oy1 = ORIENT_BAR
    out.append(
        f'    <rect data-fiducial="orientation_bar" x="{ox0:.2f}" y="{oy0:.2f}" width="{ox1 - ox0:.2f}" height="{oy1 - oy0:.2f}" fill="{C_DARK}"/>'
    )
    bx, by = SCRIPT_ID_ORIGIN
    for i, bit in enumerate(SCRIPT_BITS[script]):
        if bit:
            px = bx + i * (SCRIPT_ID_BIT_W + SCRIPT_ID_BIT_GAP)
            out.append(
                f'    <rect data-script-bit="{i}" x="{px:.2f}" y="{by:.2f}" '
                f'width="{SCRIPT_ID_BIT_W:.2f}" height="{SCRIPT_ID_BIT_H:.2f}" fill="{C_DARK}"/>'
            )
    out.append("  </g>")
    return out


def render_header(cfg: dict) -> list[str]:
    left_x = 15.0
    right_x = 195.0
    # Use only the big full Inkari wordmark from frontend/logo/logo.svg (no separate icon)
    path_tag, min_x, min_y, raw_w, raw_h = load_inkari_wordmark_path()
    logo_h = 6.2
    logo_scale = logo_h / raw_h
    logo_w = raw_w * logo_scale
    logo_y = 18.8
    div_x = left_x + logo_w + 3.4
    name_x = div_x + 3.4
    out = [
        '  <g id="header">',
        f'    <g transform="translate({left_x:.2f}, {logo_y:.2f}) scale({logo_scale:.6f}) translate({-min_x:.2f}, {-min_y:.2f})">'
        f'{path_tag}</g>',
        f'    <line x1="{div_x:.2f}" y1="19.6" x2="{div_x:.2f}" y2="24.6" '
        f'stroke="{C_TICK}" stroke-width="0.22"/>',
        f'    <text x="{name_x:.2f}" y="23.6" font-family="{FONT_SERIF}" font-size="4.05" fill="{C_INK}">'
        f'{esc(cfg["name"])}</text>',
    ]
    if cfg["native"]:
        out.append(
            f'    <text x="{cfg["native_x"]:.2f}" y="23.5" font-family="{esc(cfg["glyph_font"])}" '
            f'font-size="3.35" fill="{C_MUTED}">{esc(cfg["native"])}</text>'
        )
    out.append(
        f'    <text x="{right_x:.2f}" y="23.5" text-anchor="end" font-family="{FONT_SANS}" font-size="2.0" '
        f'fill="{C_MUTED}">Black pen · write inside each box · keep 4 black corners in frame</text>'
    )
    out.append(
        f'    <line x1="{left_x:.2f}" y1="27.8" x2="{right_x:.2f}" y2="27.8" stroke="{C_RULE}" stroke-width="0.24"/>'
    )
    out.append("  </g>")
    return out


def render_writing_box(x: float, y: float, w: float, h: float) -> str:
    """Clean light hairline rectangle separating letters while staying well below pen ink."""
    return (
        f'    <rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" '
        f'rx="0.55" fill="#FFFFFF" stroke="{C_TICK}" stroke-width="0.22"/>'
    )


def render_ghost_circle(role: str, x: float, y: float, w: float, h: float, g: dict) -> str:
    base_y = y + h * g["base"]
    mid_y = y + h * g["mid"]
    r = min(w, h) * 0.16
    cx = x + w * 0.5
    cy = (mid_y + base_y) * 0.5
    if role == "pre":
        cx = x + w * 0.60
    elif role == "post":
        cx = x + w * 0.39
    elif role == "lower":
        cy = mid_y + (base_y - mid_y) * 0.40
        r *= 0.88
    elif role == "upper":
        cy = mid_y + (base_y - mid_y) * 0.58
    return (
        f'    <circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" '
        f'fill="none" stroke="{C_GHOST}" stroke-width="0.2" stroke-dasharray="0.5,0.65"/>'
    )


def render_sheet(script: str) -> tuple[str, dict]:
    cfg = SCRIPTS[script]
    groups = cfg["groups"]
    total_rows = sum(len(grp["rows"]) for grp in groups)
    n_groups = len(groups)

    usable_h = cfg["grid_bottom"] - cfg["grid_top"]
    overhead = (
        n_groups * cfg["band_hdr_h"]
        + (n_groups - 1) * cfg["band_gap"]
        + sum(max(0, len(grp["rows"]) - 1) for grp in groups) * cfg["row_gap"]
    )
    cell_h = (usable_h - overhead) / total_rows
    label_h = cfg["label_h"]
    box_h = cell_h - label_h
    cell_w = cfg["cell_w"]
    gap_x = cfg["cell_gap_x"]
    g = cfg["guides"]

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{PAGE_W:.0f}mm" height="{PAGE_H:.0f}mm" '
        f'viewBox="0 0 {PAGE_W:.0f} {PAGE_H:.0f}" shape-rendering="geometricPrecision">',
        f'  <title>INKARI {esc(cfg["name"])} Handwriting Guideline Sheet ({cfg["code"]})</title>',
        f'  <rect x="0" y="0" width="{PAGE_W:.0f}" height="{PAGE_H:.0f}" fill="#FFFFFF"/>',
    ]
    lines.extend(render_fiducials(script))
    lines.extend(render_header(cfg))
    lines.append('  <g id="glyph-grid">')

    spec_cells = []
    cur_y = cfg["grid_top"]
    max_row_w = cfg["max_cols"] * cell_w + (cfg["max_cols"] - 1) * gap_x
    band_x0 = cfg["grid_center_x"] - max_row_w / 2
    labeled_axes = False

    for gi, grp in enumerate(groups):
        if gi > 0:
            cur_y += cfg["band_gap"]

        hdr_y = cur_y + cfg["band_hdr_h"] - 1.25
        lines.append(
            f'    <text x="{band_x0:.2f}" y="{hdr_y:.2f}" font-family="{esc(cfg["glyph_font"])}" '
            f'font-size="1.95" letter-spacing="0.14" fill="{C_FAINT}">{esc(grp["title"])}</text>'
        )
        cur_y += cfg["band_hdr_h"]

        for ri, row in enumerate(grp["rows"]):
            if ri > 0:
                cur_y += cfg["row_gap"]

            if script == "en":
                row_x0 = band_x0
            else:
                row_w = len(row) * cell_w + (len(row) - 1) * gap_x
                row_x0 = cfg["grid_center_x"] - row_w / 2

            by = cur_y + label_h
            y_mid = by + box_h * g["mid"]
            y_base = by + box_h * g["base"]

            # Quiet guide labels shown ONCE on Row 1 only
            if not labeled_axes:
                ax = row_x0 - 1.5
                lines.append(
                    f'    <text x="{ax:.2f}" y="{y_mid + 0.42:.2f}" text-anchor="end" '
                    f'font-family="{FONT_MONO}" font-size="1.3" fill="{C_FAINT}">{cfg["mid_label"]}</text>'
                )
                lines.append(
                    f'    <text x="{ax:.2f}" y="{y_base + 0.42:.2f}" text-anchor="end" '
                    f'font-family="{FONT_MONO}" font-size="1.3" fill="{C_GUIDE_BASE_TXT}">base</text>'
                )
                labeled_axes = True

            for ci, char in enumerate(row):
                cx = row_x0 + ci * (cell_w + gap_x)
                role = matra_placement(char)
                label_text = f"\u25CC{char}" if role is not None else char

                # Reference glyph floating cleanly above the writing space (zero tick contact)
                label_y = cur_y + label_h * 0.34
                lines.append(
                    f'    <text x="{cx + 0.55:.2f}" y="{label_y:.2f}" dominant-baseline="central" '
                    f'font-family="{esc(cfg["glyph_font"])}" font-size="{cfg["font_size_label"]:.2f}" '
                    f'font-weight="500" fill="{C_LABEL}">{esc(label_text)}</text>'
                )

                # Clean hairline writing box for each letter
                lines.append(render_writing_box(cx, by, cell_w, box_h))

                # Real X (vertical center) and Y (mid/matra + vermilion baseline) guide lines
                pad_x = 0.65
                pad_y = 0.55
                mid_x = cx + cell_w / 2
                lines.append(
                    f'    <line x1="{mid_x:.2f}" y1="{by + pad_y:.2f}" x2="{mid_x:.2f}" y2="{by + box_h - pad_y:.2f}" '
                    f'stroke="{C_GUIDE_X}" stroke-width="0.16" stroke-dasharray="0.6,0.9"/>'
                )
                if cfg["mid_is_strong"]:
                    lines.append(
                        f'    <line x1="{cx + pad_x:.2f}" y1="{y_mid:.2f}" x2="{cx + cell_w - pad_x:.2f}" y2="{y_mid:.2f}" '
                        f'stroke="{C_GUIDE_MATRA}" stroke-width="0.20"/>'
                    )
                else:
                    lines.append(
                        f'    <line x1="{cx + pad_x:.2f}" y1="{y_mid:.2f}" x2="{cx + cell_w - pad_x:.2f}" y2="{y_mid:.2f}" '
                        f'stroke="{C_GUIDE_MID}" stroke-width="0.16" stroke-dasharray="0.65,0.75"/>'
                    )
                lines.append(
                    f'    <line x1="{cx + pad_x:.2f}" y1="{y_base:.2f}" x2="{cx + cell_w - pad_x:.2f}" y2="{y_base:.2f}" '
                    f'stroke="{C_GUIDE_BASE}" stroke-width="0.25"/>'
                )
                if ri == 0 and gi == 0 and ci == 0:
                    lines.append(
                        f'    <text x="{mid_x:.2f}" y="{by + box_h + 1.55:.2f}" text-anchor="middle" '
                        f'font-family="{FONT_MONO}" font-size="1.15" fill="{C_FAINT}">x</text>'
                    )

                if role is not None:
                    lines.append(render_ghost_circle(role, cx, by, cell_w, box_h, g))

                spec_cells.append(
                    {
                        "char": char,
                        "codepoint": f"U+{ord(char):04X}",
                        "group": grp["title"],
                        "isMark": role is not None,
                        "markRole": role,
                        "boxMm": [round(cx, 3), round(by, 3), round(cx + cell_w, 3), round(by + box_h, 3)],
                        "cellMm": [round(cx, 3), round(cur_y, 3), round(cx + cell_w, 3), round(cur_y + cell_h, 3)],
                    }
                )

            cur_y += cell_h

    lines.append("  </g>")
    lines.append('  <g id="footer">')
    lines.append(f'    <line x1="22.0" y1="281.8" x2="188.0" y2="281.8" stroke="{C_RULE}" stroke-width="0.2"/>')
    lines.append(
        f'    <text x="22.0" y="286.0" font-family="{FONT_SANS}" font-size="1.8" fill="{C_FAINT}">'
        f'inkari · free &amp; open source · no ai training</text>'
    )
    lines.append(
        f'    <text x="188.0" y="286.0" text-anchor="end" font-family="{FONT_MONO}" font-size="1.7" fill="{C_FAINT}">'
        f'{esc(cfg["code"])} · {len(spec_cells)} glyphs</text>'
    )
    lines.append("  </g>")
    lines.append("</svg>")

    spec = {
        "code": cfg["code"],
        "name": cfg["name"],
        "native": cfg["native"],
        "glyphCount": len(spec_cells),
        "scriptIdBits": SCRIPT_BITS[script],
        "pageMm": [PAGE_W, PAGE_H],
        "writingBoxSizeMm": [round(cell_w, 3), round(box_h, 3)],
        "labelHeightMm": round(label_h, 3),
        "guideRatios": g,
        "cells": spec_cells,
    }
    return "\n".join(lines) + "\n", spec


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    full_spec = {
        "version": "2.1",
        "pageMm": [PAGE_W, PAGE_H],
        "fiducialsMm": {
            "cornerSize": CORNER_SIZE,
            "cornerInset": CORNER_INSET,
            "orientationBar": list(ORIENT_BAR),
            "scriptIdOrigin": list(SCRIPT_ID_ORIGIN),
            "scriptIdBitSize": [SCRIPT_ID_BIT_W, SCRIPT_ID_BIT_H],
            "scriptIdBitGap": SCRIPT_ID_BIT_GAP,
        },
        "scripts": {},
    }
    for script in ("en", "bn", "hi", "ta", "te"):
        svg, spec = render_sheet(script)
        ET.fromstring(svg)
        svg_path = OUT_DIR / f"inkari-sheet-{script}-v2.svg"
        svg_path.write_text(svg, encoding="utf-8")
        full_spec["scripts"][script] = spec
        print(
            f"{script.upper()} ({spec['code']}): {spec['glyphCount']} glyphs | "
            f"writing box {spec['writingBoxSizeMm'][0]:.1f} x {spec['writingBoxSizeMm'][1]:.1f} mm"
        )

    spec_path = OUT_DIR / "sheets-v2-spec.json"
    spec_path.write_text(json.dumps(full_spec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    js_spec = {
        "version": full_spec["version"],
        "pageMm": full_spec["pageMm"],
        "fiducialsMm": full_spec["fiducialsMm"],
        "scripts": {
            s: {
                "code": d["code"],
                "glyphCount": d["glyphCount"],
                "scriptIdBits": d["scriptIdBits"],
                "guideRatios": d["guideRatios"],
                "cells": [[c["char"], c["isMark"], *c["boxMm"]] for c in d["cells"]],
            }
            for s, d in full_spec["scripts"].items()
        },
    }
    js_path = ROOT / "frontend" / "pipeline" / "v2-spec.js"
    js_path.write_text(
        "// Auto-generated by tools/generate_sheets_v2.py. Do not edit manually.\n"
        "// Each cell tuple: [char, isMark, x0Mm, y0Mm, x1Mm, y1Mm]\n"
        f"export const SHEETS_V2_SPEC = {json.dumps(js_spec, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    print(f"Wrote {spec_path} and {js_path}")


if __name__ == "__main__":
    main()
