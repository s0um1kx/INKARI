import {
  BAR_MIN_CONTRAST,
  BAR_MIN_MARGIN,
  CORNER_ORDER,
  CORNER_SEARCH_FRACTION,
  CORNER_WORDS,
  MAX_MARKER_SIZE_RATIO,
  NO_BAR_WARNING,
  SHEET_HEIGHT,
  SHEET_WIDTH,
  THUMBNAIL_SIZE,
  cornerMarkerBoxes,
  orientationBarBox,
} from "./constants.js";

export class BadSheetShape extends Error {
  constructor(message) {
    super(message);
    this.name = "BadSheetShape";
  }
}

function cornerWords(names) {
  const words = names.map((n) => CORNER_WORDS[n]);
  if (words.length === 1) return words[0];
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function resizeBilinear(src, sx, sy, sw, sh, tw, th) {
  const out = new Uint8Array(tw * th);
  const scaleX = sw / tw;
  const scaleY = sh / th;
  for (let y = 0; y < th; y++) {
    const gy = sy + (y + 0.5) * scaleY - 0.5;
    const y0 = Math.max(sy, Math.min(sy + sh - 1, Math.floor(gy)));
    const y1 = Math.max(sy, Math.min(sy + sh - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, gy - y0));
    const row0 = y0 * src.width;
    const row1 = y1 * src.width;
    for (let x = 0; x < tw; x++) {
      const gx = sx + (x + 0.5) * scaleX - 0.5;
      const x0 = Math.max(sx, Math.min(sx + sw - 1, Math.floor(gx)));
      const x1 = Math.max(sx, Math.min(sx + sw - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, gx - x0));
      const v0 = src.data[row0 + x0] * (1 - fx) + src.data[row0 + x1] * fx;
      const v1 = src.data[row1 + x0] * (1 - fx) + src.data[row1 + x1] * fx;
      out[y * tw + x] = Math.round(v0 * (1 - fy) + v1 * fy);
    }
  }
  return out;
}

function erode3x3(mask, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (
        mask[idx - w - 1] && mask[idx - w] && mask[idx - w + 1] &&
        mask[idx - 1] && mask[idx] && mask[idx + 1] &&
        mask[idx + w - 1] && mask[idx + w] && mask[idx + w + 1]
      ) {
        out[idx] = 1;
      }
    }
  }
  return out;
}

function findBlobs(mask, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  const blobs = [];

  for (let sy = 0; sy < h; sy++) {
    for (let sx = 0; sx < w; sx++) {
      const start = sy * w + sx;
      if (!mask[start] || seen[start]) continue;
      seen[start] = 1;
      stack.push(start);
      let x0 = sx, x1 = sx, y0 = sy, y1 = sy, n = 0;

      while (stack.length > 0) {
        const cur = stack.pop();
        const y = (cur / w) | 0;
        const x = cur - y * w;
        n++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;

        if (y + 1 < h) {
          const ni = cur + w;
          if (mask[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
        }
        if (y - 1 >= 0) {
          const ni = cur - w;
          if (mask[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
        }
        if (x + 1 < w) {
          const ni = cur + 1;
          if (mask[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
        }
        if (x - 1 >= 0) {
          const ni = cur - 1;
          if (mask[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
        }
      }
      blobs.push([x0, y0, x1 + 1, y1 + 1, n]);
    }
  }
  return blobs;
}

function findMarker(img, box, corner) {
  const [bx0, by0, bx1, by1] = box;
  const rw = bx1 - bx0;
  const rh = by1 - by0;
  const scale = THUMBNAIL_SIZE / Math.max(rw, rh);
  const tw = Math.max(1, Math.round(rw * scale));
  const th = Math.max(1, Math.round(rh * scale));

  const thumb = resizeBilinear(img, bx0, by0, rw, rh, tw, th);
  const dark = new Uint8Array(tw * th);
  for (let i = 0; i < thumb.length; i++) {
    if (thumb[i] < 128) dark[i] = 1;
  }
  const eroded = erode3x3(dark, tw, th);
  const blobs = findBlobs(eroded, tw, th);

  const candidates = [];
  for (const [x0, y0, x1, y1, n] of blobs) {
    const bw = x1 - x0;
    const bh = y1 - y0;
    if (bw < 3 || bh < 3) continue;
    const aspect = bw / bh;
    if (aspect < 0.5 || aspect > 2.0) continue;
    const area = bw * bh;
    if (n / area < 0.7 || area > 0.1 * tw * th) continue;
    const cx = (x0 + x1) / 2 / scale;
    const cy = (y0 + y1) / 2 / scale;
    const size = Math.sqrt((bw + 2) * (bh + 2)) / scale;
    candidates.push([cx, cy, size]);
  }

  if (candidates.length === 0) return { status: "missing", value: null };
  if (candidates.length === 1) return { status: "ok", value: candidates[0] };

  const ox = corner.includes("left") ? 0 : rw;
  const oy = corner.includes("top") ? 0 : rh;
  candidates.sort((a, b) => (a[0] - ox) ** 2 + (a[1] - oy) ** 2 - ((b[0] - ox) ** 2 + (b[1] - oy) ** 2));

  if (candidates.length > 4) return { status: "crowded", value: null };
  const best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const other = candidates[i];
    const dist = Math.hypot(best[0] - other[0], best[1] - other[1]);
    if (dist < 2.5 * best[2]) return { status: "crowded", value: null };
  }
  return { status: "ok", value: best };
}

export function findCornerMarkers(img) {
  const { width, height } = img;
  const sw = Math.floor(width * CORNER_SEARCH_FRACTION);
  const sh = Math.floor(height * CORNER_SEARCH_FRACTION);
  const regions = {
    top_left: [0, 0, sw, sh],
    top_right: [width - sw, 0, width, sh],
    bottom_left: [0, height - sh, sw, height],
    bottom_right: [width - sw, height - sh, width, height],
  };

  const ok = {};
  const missing = [];
  const crowded = [];

  for (const name of Object.keys(regions)) {
    const res = findMarker(img, regions[name], name);
    if (res.status === "ok") ok[name] = res.value;
    else if (res.status === "missing") missing.push(name);
    else crowded.push(name);
  }

  const okNames = Object.keys(ok);
  if (okNames.length === 0) {
    throw new BadSheetShape(
      "No corner squares found, so this doesn't look like an INKARI guideline sheet. If it is one, move " +
      "closer so the sheet fills most of the photo, with all four black corner squares in view."
    );
  }
  if (missing.length > 0) {
    throw new BadSheetShape(
      `Couldn't find the ${cornerWords(missing)} corner square${missing.length > 1 ? "s" : ""}. ` +
      "Make sure all four black corner squares are fully in the photo, not covered, and that the sheet " +
      "fills most of the photo."
    );
  }
  if (crowded.length > 0) {
    throw new BadSheetShape(
      `Something else dark is touching or very near the ${cornerWords(crowded)} corner square` +
      `${crowded.length > 1 ? "s" : ""} (a finger, a shadow, the edge of the table). ` +
      "Move it out of the frame and try again."
    );
  }

  const sizes = okNames.map((n) => ok[n][2]);
  if (Math.max(...sizes) / Math.min(...sizes) > MAX_MARKER_SIZE_RATIO) {
    throw new BadSheetShape(
      "The four corner squares look very different in size. " +
      "Hold the camera straight above the sheet, not at a steep angle."
    );
  }

  const centers = {};
  for (const name of okNames) {
    centers[name] = [regions[name][0] + ok[name][0], regions[name][1] + ok[name][1]];
  }
  return centers;
}

function solveLinear8x8(matrix, rhs) {
  const n = 8;
  const aug = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(aug[r][col]);
      if (v > maxAbs) { maxAbs = v; pivot = r; }
    }
    if (maxAbs < 1e-12) {
      throw new BadSheetShape(
        "Could not align sheet perspective — make sure the sheet is flat, not folded, " +
        "and all four corner squares are clearly visible."
      );
    }
    if (pivot !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivot];
      aug[pivot] = tmp;
    }
    const diag = aug[col][col];
    for (let j = col; j <= n; j++) aug[col][j] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let j = col; j <= n; j++) aug[r][j] -= factor * aug[col][j];
    }
  }
  return aug.map((row) => row[n]);
}

function solvePerspectiveCoeffs(sourcePoints, targetPoints) {
  const mat = [];
  const rhs = [];
  for (let i = 0; i < 4; i++) {
    const [sx, sy] = sourcePoints[i];
    const [tx, ty] = targetPoints[i];
    mat.push([tx, ty, 1, 0, 0, 0, -sx * tx, -sx * ty]);
    rhs.push(sx);
    mat.push([0, 0, 0, tx, ty, 1, -sy * tx, -sy * ty]);
    rhs.push(sy);
  }
  return solveLinear8x8(mat, rhs);
}

function sampleBilinear(img, x, y) {
  if (x < 0 || y < 0 || x >= img.width - 1 || y >= img.height - 1) {
    const xi = Math.max(0, Math.min(img.width - 1, Math.round(x)));
    const yi = Math.max(0, Math.min(img.height - 1, Math.round(y)));
    return img.data[yi * img.width + xi];
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const r0 = y0 * img.width + x0;
  const r1 = r0 + img.width;
  const top = img.data[r0] * (1 - fx) + img.data[r0 + 1] * fx;
  const bot = img.data[r1] * (1 - fx) + img.data[r1 + 1] * fx;
  return top * (1 - fy) + bot * fy;
}

export function perspectiveCorrect(img, markerCenters, turns = 0, customBoxes = null) {
  const canonicalBoxes = customBoxes || cornerMarkerBoxes(SHEET_WIDTH, SHEET_HEIGHT);
  const canonicalCenters = {};
  for (const name of CORNER_ORDER) {
    const [x0, y0, x1, y1] = canonicalBoxes[name];
    canonicalCenters[name] = [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  const sourcePoints = CORNER_ORDER.map((name) => markerCenters[name]);
  const targetPoints = CORNER_ORDER.map((_, i) => canonicalCenters[CORNER_ORDER[(i + turns) % 4]]);
  const [a, b, c, d, e, f, g, h] = solvePerspectiveCoeffs(sourcePoints, targetPoints);

  const out = new Uint8Array(SHEET_WIDTH * SHEET_HEIGHT);
  for (let ty = 0; ty < SHEET_HEIGHT; ty++) {
    const row = ty * SHEET_WIDTH;
    for (let tx = 0; tx < SHEET_WIDTH; tx++) {
      const denom = g * tx + h * ty + 1;
      if (Math.abs(denom) < 1e-6) {
        out[row + tx] = 255;
        continue;
      }
      const sx = (a * tx + b * ty + c) / denom;
      const sy = (d * tx + e * ty + f) / denom;
      out[row + tx] = Number.isFinite(sx) && Number.isFinite(sy)
        ? Math.round(sampleBilinear(img, sx, sy))
        : 255;
    }
  }
  return { width: SHEET_WIDTH, height: SHEET_HEIGHT, data: out };
}

export function barContrast(sheet) {
  const [x0, y0, x1, y1] = orientationBarBox(SHEET_WIDTH);
  let barSum = 0;
  let barCount = 0;
  for (let y = y0 + 2; y < y1 - 1; y++) {
    const row = y * sheet.width;
    for (let x = x0; x < x1; x++) {
      barSum += sheet.data[row + x];
      barCount++;
    }
  }
  let aroundSum = 0;
  let aroundCount = 0;
  for (let y = y0 - 26; y < y0 - 8; y++) {
    const row = y * sheet.width;
    for (let x = x0; x < x1; x++) {
      aroundSum += sheet.data[row + x];
      aroundCount++;
    }
  }
  for (let y = y1 + 8; y < y1 + 26; y++) {
    const row = y * sheet.width;
    for (let x = x0; x < x1; x++) {
      aroundSum += sheet.data[row + x];
      aroundCount++;
    }
  }
  return aroundSum / aroundCount - barSum / barCount;
}

export function straighten(img, precomputedMarkers = null) {
  const markers = precomputedMarkers || findCornerMarkers(img);
  const sheets = [0, 1, 2, 3].map((turns) => perspectiveCorrect(img, markers, turns));
  const scores = sheets.map((s) => barContrast(s));
  let best = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > scores[best]) best = i;
  }
  let runnerUp = -Infinity;
  for (let i = 0; i < scores.length; i++) {
    if (i !== best && scores[i] > runnerUp) runnerUp = scores[i];
  }
  if (scores[best] >= BAR_MIN_CONTRAST && scores[best] - runnerUp >= BAR_MIN_MARGIN) {
    return { sheet: sheets[best], turns: best, barContrast: scores[best], corners: markers, warnings: [] };
  }
  return { sheet: sheets[0], turns: 0, barContrast: scores[0], corners: markers, warnings: [NO_BAR_WARNING] };
}
