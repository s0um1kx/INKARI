import {
  CROP_INSET_FRACTION,
  GRID_COLS,
  GUTTER_FRAC,
  MARGIN_FRAC,
  MIN_FILLED_BOX_FRACTION,
  SCRIPT_DETECT_MIN_REF_SCORE,
  SCRIPT_DETECT_MIN_SCORE,
  SCRIPT_DETECT_RATIO,
  charGrid,
} from "./constants.js";
import { BadSheetShape } from "./straighten.js";

export function computeGridBoxes(imgWidth, imgHeight, chars = null) {
  const list = chars || charGrid("bn");
  const cols = list.length === 60 ? 6 : list.length === 90 ? 9 : GRID_COLS;
  const rows = Math.floor(list.length / cols);

  const usableW = imgWidth * (1 - 2 * MARGIN_FRAC);
  const usableH = imgHeight * (1 - 2 * MARGIN_FRAC);
  const marginX = imgWidth * MARGIN_FRAC;
  const marginY = imgHeight * MARGIN_FRAC;
  const gutterX = imgWidth * GUTTER_FRAC;
  const gutterY = imgHeight * GUTTER_FRAC;

  const boxW = (usableW - gutterX * (cols - 1)) / cols;
  const boxH = (usableH - gutterY * (rows - 1)) / rows;

  const boxes = [];
  for (let i = 0; i < list.length; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x0 = marginX + col * (boxW + gutterX);
    const y0 = marginY + row * (boxH + gutterY);
    boxes.push({ char: list[i], box: [x0, y0, x0 + boxW, y0 + boxH] });
  }
  return boxes;
}

export function detectSheetScript(sheet, requestedScript = "bn") {
  const { width, height, data } = sheet;
  const b6 = computeGridBoxes(width, height, charGrid("bn")).slice(0, 6);
  const b9 = computeGridBoxes(width, height, charGrid("en")).slice(0, 9);

  function scoreGrid(boxes) {
    let total = 0;
    for (const b of boxes) {
      const x0 = Math.floor(b.box[0]);
      const y0 = Math.floor(b.box[1]);
      const x1 = Math.floor(b.box[2]);
      const y1 = Math.floor(b.box[3]);
      let lSum = 0, lCnt = 0;
      const lx0 = Math.max(0, x0 - 3);
      const lx1 = Math.min(width, x0 + 4);
      let rSum = 0, rCnt = 0;
      const rx0 = Math.max(0, x1 - 3);
      const rx1 = Math.min(width, x1 + 4);
      for (let y = y0; y < y1; y++) {
        const row = y * width;
        for (let x = lx0; x < lx1; x++) {
          if (data[row + x] < 128) lSum++;
          lCnt++;
        }
        for (let x = rx0; x < rx1; x++) {
          if (data[row + x] < 128) rSum++;
          rCnt++;
        }
      }
      total += (lSum / Math.max(1, lCnt) + rSum / Math.max(1, rCnt)) / 2;
    }
    return total / boxes.length;
  }

  const score6 = scoreGrid(b6);
  const score9 = scoreGrid(b9);
  const req = String(requestedScript || "bn").toLowerCase();
  const warnings = [];
  let actual = req;

  if (
    score9 >= SCRIPT_DETECT_MIN_SCORE &&
    score6 >= SCRIPT_DETECT_MIN_REF_SCORE &&
    score9 > score6 * SCRIPT_DETECT_RATIO &&
    (req === "bn" || req === "hi")
  ) {
    actual = "en";
    warnings.push("Detected an English (90-cell) guideline sheet. Automatically processed as English.");
  } else if (
    score6 >= SCRIPT_DETECT_MIN_SCORE &&
    score9 >= SCRIPT_DETECT_MIN_REF_SCORE &&
    score6 > score9 * SCRIPT_DETECT_RATIO &&
    req === "en"
  ) {
    actual = "bn";
    warnings.push("Detected a 60-cell guideline sheet. Automatically processed as Bengali/Hindi.");
  }
  return { script: actual, warnings };
}

export function glyphHasInk(crop) {
  for (let i = 0; i < crop.data.length; i++) {
    if (crop.data[i] < 128) return true;
  }
  return false;
}

export function glyphInkBbox(crop) {
  const { width, height, data } = crop;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (data[row + x] < 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return [minX, minY, maxX + 1, maxY + 1];
}

export function cropGlyphs(sheet, chars = null) {
  const boxes = computeGridBoxes(sheet.width, sheet.height, chars);
  const glyphs = [];
  for (const entry of boxes) {
    const [x0, y0, x1, y1] = entry.box;
    const insetX = (x1 - x0) * CROP_INSET_FRACTION;
    const insetY = (y1 - y0) * CROP_INSET_FRACTION;
    // Match Pillow crop() float-to-int rounding behavior (round half-to-even/nearest)
    const cx0 = Math.round(x0 + insetX);
    const cy0 = Math.round(y0 + insetY);
    const cx1 = Math.round(x1 - insetX);
    const cy1 = Math.round(y1 - insetY);
    const cw = Math.max(1, cx1 - cx0);
    const ch = Math.max(1, cy1 - cy0);
    const data = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      const sy = Math.min(sheet.height - 1, Math.max(0, cy0 + y));
      const srow = sy * sheet.width;
      const drow = y * cw;
      for (let x = 0; x < cw; x++) {
        const sx = Math.min(sheet.width - 1, Math.max(0, cx0 + x));
        data[drow + x] = sheet.data[srow + sx];
      }
    }
    const image = { width: cw, height: ch, data };
    glyphs.push({ char: entry.char, image, bbox: glyphInkBbox(image) });
  }
  return glyphs;
}

export function checkSheetIsFilled(glyphs) {
  const filled = glyphs.reduce((acc, g) => acc + (g.bbox !== null ? 1 : 0), 0);
  if (filled / Math.max(1, glyphs.length) < MIN_FILLED_BOX_FRACTION) {
    throw new BadSheetShape(
      "Most of this sheet's boxes look empty — make sure you've " +
      "written in them before photographing and uploading it."
    );
  }
}

export function segmentSheet(sheet, requestedScript = "bn") {
  const { script, warnings } = detectSheetScript(sheet, requestedScript);
  const chars = charGrid(script);
  const glyphs = cropGlyphs(sheet, chars);
  checkSheetIsFilled(glyphs);
  const blank = glyphs.filter((g) => g.bbox === null).map((g) => g.char);
  return { script, glyphs, blank, warnings };
}
