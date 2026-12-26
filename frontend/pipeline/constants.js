export const SHEET_WIDTH = 1240;
export const SHEET_HEIGHT = 1754;

export const CORNER_MARKER_SIZE = 40;
export const CORNER_MARKER_INSET = 20;

export const GRID_ROWS = 10;
export const GRID_COLS = 6;
export const MARGIN_FRAC = 0.05;
export const GUTTER_FRAC = 0.01;
export const CROP_INSET_FRACTION = 0.06;

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
export const MAX_PIXEL_DIMENSION = 6000;
export const MAX_IMAGE_PIXELS = 36_000_000;

export const MIN_FILLED_BOX_FRACTION = 0.15;
export const CORNER_SEARCH_FRACTION = 0.3;
export const THUMBNAIL_SIZE = 128;
export const MAX_MARKER_SIZE_RATIO = 2.5;
export const BAR_MIN_CONTRAST = 70;
export const BAR_MIN_MARGIN = 40;

export const ADAPTIVE_WINDOW = 35;
export const ADAPTIVE_C = 12;
export const SCRIPT_DETECT_RATIO = 1.3;
export const SCRIPT_DETECT_MIN_SCORE = 0.0012;
export const SCRIPT_DETECT_MIN_REF_SCORE = 0.0004;

export const UNITS_PER_EM = 1000;
export const ASCENT = 800;
export const DESCENT = -200;
export const BOX_TO_EM_FRACTION = 0.85;
export const BASELINE_FRACTION = 0.78;
export const LSB_FRACTION = 0.12;
export const MIN_LSB = 30.0;
export const MAX_LSB = 80.0;

export const NO_BAR_WARNING =
  "No orientation bar found, so the sheet was assumed to be upright. If it was photographed " +
  "sideways or upside-down, letters will land in the wrong boxes.";

export const CORNER_ORDER = ["top_left", "top_right", "bottom_right", "bottom_left"];

export const CORNER_WORDS = {
  top_left: "top-left",
  top_right: "top-right",
  bottom_left: "bottom-left",
  bottom_right: "bottom-right",
};

export const BENGALI_VOWELS = ["অ", "আ", "ই", "ঈ", "উ", "ঊ", "ঋ", "এ", "ঐ", "ও", "ঔ"];
export const BENGALI_CONSONANTS = [
  "ক", "খ", "গ", "ঘ", "ঙ",
  "চ", "ছ", "জ", "ঝ", "ঞ",
  "ট", "ঠ", "ড", "ঢ", "ণ",
  "ত", "থ", "দ", "ধ", "ন",
  "প", "ফ", "ব", "ভ", "ম",
  "য", "র", "ল", "শ", "ষ", "স", "হ",
  "ড়", "ঢ়", "য়", "ৎ",
  "ং", "ঃ", "ঁ",
];
export const BENGALI_MATRAS = ["া", "ি", "ী", "ু", "ূ", "ৃ", "ে", "ৈ", "ো", "ৌ"];
export const BENGALI_CHARS = [...BENGALI_VOWELS, ...BENGALI_CONSONANTS, ...BENGALI_MATRAS];

export const HINDI_VOWELS = ["अ", "आ", "इ", "ई", "उ", "ऊ", "ऋ", "ए", "ऐ", "ओ", "औ"];
export const HINDI_CONSONANTS = [
  "क", "ख", "ग", "घ", "ङ",
  "च", "छ", "ज", "झ", "ञ",
  "ट", "ठ", "ड", "ढ", "ण",
  "त", "थ", "द", "ध", "न",
  "प", "फ", "ब", "भ", "म",
  "य", "र", "ल", "व", "श", "ष", "स", "ह",
  "\u095C", "\u095D",
  "ं", "ः", "ँ", "्",
];
export const HINDI_MATRAS = ["ा", "ि", "ी", "ु", "ू", "ृ", "े", "ै", "ो", "ौ"];
export const HINDI_CHARS = [...HINDI_VOWELS, ...HINDI_CONSONANTS, ...HINDI_MATRAS];

const ASCII_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ASCII_LOWER = "abcdefghijklmnopqrstuvwxyz";
const ASCII_DIGITS = "0123456789";
const ENGLISH_SYMBOLS = ".,!?'\"()-:;@#$%&*+=/\\_[]{}<>";
export const ENGLISH_CHARS = Array.from(ASCII_UPPER + ASCII_LOWER + ASCII_DIGITS + ENGLISH_SYMBOLS);

export function charGrid(script = "bn") {
  const s = String(script || "bn").toLowerCase();
  if (s === "en") return [...ENGLISH_CHARS];
  if (s === "hi") return [...HINDI_CHARS];
  return [...BENGALI_CHARS];
}

export function cornerMarkerBoxes(width = SHEET_WIDTH, height = SHEET_HEIGHT) {
  const s = CORNER_MARKER_SIZE;
  const m = CORNER_MARKER_INSET;
  return {
    top_left: [m, m, m + s, m + s],
    top_right: [width - m - s, m, width - m, m + s],
    bottom_left: [m, height - m - s, m + s, height - m],
    bottom_right: [width - m - s, height - m - s, width - m, height - m],
  };
}

export function orientationBarBox(width = SHEET_WIDTH) {
  return [100, 36, width - 100, 46];
}
