"""Segment step: slice the cleaned guideline sheet into individual glyph boxes.

Phase 2 (The Indic Extension): Bengali primary alphabet (60 glyphs):
- 11 Vowels (স্বরবর্ণ): অ, আ, ই, ঈ, উ, ঊ, ঋ, এ, ঐ, ও, ঔ
- 39 Consonants (ব্যঞ্জনবর্ণ): ক to ঁ
- 10 Vowel signs/matras (কারচিহ্ন): া to ৌ
Arranged in 10 rows x 6 columns on A4 paper.
"""

from PIL import Image

GRID_ROWS = 10
GRID_COLS = 6  # 10x6 = 60 Bengali characters

# Margin around the whole grid, and gutter between boxes, as a fraction
# of image width/height.
MARGIN_FRAC = 0.05
GUTTER_FRAC = 0.01

BENGALI_VOWELS = [
    "অ", "আ", "ই", "ঈ", "উ", "ঊ", "ঋ", "এ", "ঐ", "ও", "ঔ"
]

BENGALI_CONSONANTS = [
    "ক", "খ", "গ", "ঘ", "ঙ",
    "চ", "ছ", "জ", "ঝ", "ঞ",
    "ট", "ঠ", "ড", "ঢ", "ণ",
    "ত", "থ", "দ", "ধ", "ন",
    "প", "ফ", "ব", "ভ", "ম",
    "য", "র", "ল", "শ", "ষ", "স", "হ",
    "ড়", "ঢ়", "য়", "ৎ",
    "ং", "ঃ", "ঁ"
]

BENGALI_MATRAS = [
    "া", "ি", "ী", "ু", "ূ", "ৃ", "ে", "ৈ", "ো", "ৌ"
]

BENGALI_CHARS = BENGALI_VOWELS + BENGALI_CONSONANTS + BENGALI_MATRAS

HINDI_VOWELS = [
    "अ", "आ", "इ", "ई", "उ", "ऊ", "ऋ", "ए", "ऐ", "ओ", "औ"
]

HINDI_CONSONANTS = [
    "क", "ख", "ग", "घ", "ङ",
    "च", "छ", "ज", "झ", "ञ",
    "ट", "ठ", "ड", "ढ", "ण",
    "त", "थ", "द", "ध", "न",
    "प", "फ", "ब", "भ", "म",
    "य", "र", "ल", "व", "श", "ष", "स", "ह",
    "\u095C", "\u095D",  # ड़, ढ़
    "ं", "ः", "ँ", "्"
]

HINDI_MATRAS = [
    "ा", "ि", "ी", "ु", "ू", "ृ", "े", "ै", "ो", "ौ"
]

HINDI_CHARS = HINDI_VOWELS + HINDI_CONSONANTS + HINDI_MATRAS


def char_grid(script: str = "bn") -> list[str]:
    """Ordered list of glyphs, reading left-to-right, top-to-bottom. Supports 'bn', 'hi', and 'en'."""
    s = script.lower()
    if s == "en":
        import string
        symbols = list(".,!?'\"()-:;@#$%&*+=/\\_[]{}<>")
        return list(string.ascii_uppercase + string.ascii_lowercase + string.digits) + symbols
    if s == "hi":
        return list(HINDI_CHARS)
    return list(BENGALI_CHARS)


SCRIPT_DETECT_MIN_SCORE = 0.0012
SCRIPT_DETECT_MIN_REF_SCORE = 0.0004


def detect_sheet_script(sheet_img: Image.Image, requested_script: str = "bn") -> tuple[str, list[str]]:
    """Detect whether sheet grid is 9 columns (English 90 cells) or 6 columns (Bengali/Hindi 60 cells)."""
    import numpy as np

    arr = np.array(sheet_img.convert("L")) < 128
    w, h = sheet_img.size
    b6 = compute_grid_boxes(w, h, chars=char_grid("bn"))[:6]
    b9 = compute_grid_boxes(w, h, chars=char_grid("en"))[:9]

    def score_grid(boxes):
        scores = []
        for b in boxes:
            x0, y0, x1, y1 = [int(v) for v in b["box"]]
            l = np.mean(arr[y0:y1, max(0, x0 - 3):min(w, x0 + 4)])
            r = np.mean(arr[y0:y1, max(0, x1 - 3):min(w, x1 + 4)])
            scores.append((l + r) / 2)
        return float(np.mean(scores))

    score6 = score_grid(b6)
    score9 = score_grid(b9)
    req = requested_script.lower()
    warnings = []
    actual_script = req

    if (
        score9 >= SCRIPT_DETECT_MIN_SCORE
        and score6 >= SCRIPT_DETECT_MIN_REF_SCORE
        and score9 > score6 * 1.3
        and req in ("bn", "hi")
    ):
        actual_script = "en"
        warnings.append("Detected an English (90-cell) guideline sheet. Automatically processed as English.")
    elif (
        score6 >= SCRIPT_DETECT_MIN_SCORE
        and score9 >= SCRIPT_DETECT_MIN_REF_SCORE
        and score6 > score9 * 1.3
        and req == "en"
    ):
        actual_script = "bn"
        warnings.append("Detected a 60-cell guideline sheet. Automatically processed as Bengali/Hindi.")

    return actual_script, warnings


def compute_grid_boxes(img_width: int, img_height: int, chars: list[str] | None = None) -> list[dict]:
    """Return [{char, box: (x0, y0, x1, y1)}, ...] in pixel coordinates.

    Assumes the preprocessed image is the guideline sheet cropped
    reasonably tight to its edges (deskew handles rotation, not
    cropping) — box positions are simple fractions of the full image.
    """
    if chars is None:
        chars = char_grid()

    cols = 6 if len(chars) == 60 else (9 if len(chars) == 90 else GRID_COLS)
    rows = len(chars) // cols

    usable_width = img_width * (1 - 2 * MARGIN_FRAC)
    usable_height = img_height * (1 - 2 * MARGIN_FRAC)
    margin_x = img_width * MARGIN_FRAC
    margin_y = img_height * MARGIN_FRAC

    gutter_x = img_width * GUTTER_FRAC
    gutter_y = img_height * GUTTER_FRAC

    box_width = (usable_width - gutter_x * (cols - 1)) / cols
    box_height = (usable_height - gutter_y * (rows - 1)) / rows

    boxes = []
    for i, char in enumerate(chars):
        row = i // cols
        col = i % cols

        x0 = margin_x + col * (box_width + gutter_x)
        y0 = margin_y + row * (box_height + gutter_y)
        x1 = x0 + box_width
        y1 = y0 + box_height

        boxes.append({"char": char, "box": (x0, y0, x1, y1)})

    return boxes


# How much to shrink each box, on every side, before actually cropping
# a glyph out of it — as a fraction of the box's own width/height.
CROP_INSET_FRACTION = 0.06


def crop_glyphs(img: Image.Image, chars: list[str] | None = None) -> dict[str, Image.Image]:
    """Slice each glyph box out of the preprocessed sheet image.

    Returns a dict keyed by character, e.g. {"অ": <Image>, "ক": <Image>, ...}.
    """
    boxes = compute_grid_boxes(img.width, img.height, chars=chars)
    result = {}
    for entry in boxes:
        x0, y0, x1, y1 = entry["box"]
        inset_x = (x1 - x0) * CROP_INSET_FRACTION
        inset_y = (y1 - y0) * CROP_INSET_FRACTION
        result[entry["char"]] = img.crop((x0 + inset_x, y0 + inset_y, x1 - inset_x, y1 - inset_y))
    return result
