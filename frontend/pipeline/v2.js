// Pure-JS INKARI v2 sheet detector, guide-aware binarizer, and exact box cropper.
// Reads canonical mm geometry from generated v2-spec.js (single source of truth).

import { SHEETS_V2_SPEC } from "./v2-spec.js";
import { glyphInkBbox } from "./segment.js";

export const V2_SHEET_WIDTH = 1240;
export const V2_SHEET_HEIGHT = 1754;

const V2_BAR_MIN_CONTRAST = 65;
const V2_BAR_MIN_MARGIN = 35;
const V2_BIT_CONTRAST = 55;
const V2_INK_THRESHOLD = 138;
const V2_CROP_INSET_MM = 0.55;

const DOT_SENSITIVE_CHARS = new Set(
  Array.from(".,:;!?ij" + "ংঃঁ" + "ंःँ्" + "்ஃ" + "ంఃఁ్")
);

function mmToPxX(mm, width = V2_SHEET_WIDTH) {
  return mm * (width / SHEETS_V2_SPEC.pageMm[0]);
}

function mmToPxY(mm, height = V2_SHEET_HEIGHT) {
  return mm * (height / SHEETS_V2_SPEC.pageMm[1]);
}

export function v2CornerMarkerBoxes(width = V2_SHEET_WIDTH, height = V2_SHEET_HEIGHT) {
  const fid = SHEETS_V2_SPEC.fiducialsMm;
  const sx = mmToPxX(fid.cornerSize, width);
  const sy = mmToPxY(fid.cornerSize, height);
  const mx = mmToPxX(fid.cornerInset, width);
  const my = mmToPxY(fid.cornerInset, height);
  return {
    top_left: [mx, my, mx + sx, my + sy],
    top_right: [width - mx - sx, my, width - mx, my + sy],
    bottom_left: [mx, height - my - sy, mx + sx, height - my],
    bottom_right: [width - mx - sx, height - my - sy, width - mx, height - my],
  };
}

function v2BarContrast(sheet) {
  const { width: w, height: h, data } = sheet;
  const [bx0, by0, bx1, by1] = SHEETS_V2_SPEC.fiducialsMm.orientationBar;
  const x0 = Math.round(mmToPxX(bx0, w)) + 4;
  const x1 = Math.round(mmToPxX(bx1, w)) - 4;
  const y0 = Math.round(mmToPxY(by0, h));
  const y1 = Math.round(mmToPxY(by1, h));

  let barSum = 0, barCnt = 0;
  for (let y = y0 + 2; y < Math.max(y0 + 3, y1 - 2); y++) {
    const row = y * w;
    for (let x = x0; x < x1; x++) { barSum += data[row + x]; barCnt++; }
  }
  let aroundSum = 0, aroundCnt = 0;
  for (let y = Math.max(0, y0 - 24); y < Math.max(1, y0 - 8); y++) {
    const row = y * w;
    for (let x = x0; x < x1; x++) { aroundSum += data[row + x]; aroundCnt++; }
  }
  for (let y = Math.min(h - 1, y1 + 8); y < Math.min(h, y1 + 24); y++) {
    const row = y * w;
    for (let x = x0; x < x1; x++) { aroundSum += data[row + x]; aroundCnt++; }
  }
  return aroundSum / Math.max(1, aroundCnt) - barSum / Math.max(1, barCnt);
}

export function decodeScriptId(sheet) {
  const { width: w, height: h, data } = sheet;
  const fid = SHEETS_V2_SPEC.fiducialsMm;
  const [ox, oy] = fid.scriptIdOrigin;
  const [bw, bh] = fid.scriptIdBitSize;
  const gap = fid.scriptIdBitGap;

  const nBits = Object.values(SHEETS_V2_SPEC.scripts)[0].scriptIdBits.length;

  // Paper reference median just above barcode inside top quiet zone
  const rx0 = Math.max(0, Math.round(mmToPxX(ox, w)));
  const rx1 = Math.min(w, Math.round(mmToPxX(ox + nBits * bw + (nBits - 1) * gap, w)));
  const ry0 = Math.max(0, Math.round(mmToPxY(oy - 4.0, h)));
  const ry1 = Math.max(ry0 + 1, Math.round(mmToPxY(oy - 1.5, h)));
  const samples = [];
  for (let y = ry0; y < ry1; y++) {
    const row = y * w;
    for (let x = rx0; x < rx1; x++) samples.push(data[row + x]);
  }
  samples.sort((a, b) => a - b);
  const paper = samples.length ? samples[samples.length >> 1] : 255;

  const diffs = [];
  for (let i = 0; i < nBits; i++) {
    const px0 = Math.max(0, Math.round(mmToPxX(ox + i * (bw + gap) + 0.55, w)));
    const px1 = Math.min(w, Math.max(px0 + 1, Math.round(mmToPxX(ox + i * (bw + gap) + bw - 0.55, w))));
    const py0 = Math.max(0, Math.round(mmToPxY(oy + 0.45, h)));
    const py1 = Math.min(h, Math.max(py0 + 1, Math.round(mmToPxY(oy + bh - 0.45, h))));
    let sum = 0, cnt = 0;
    for (let y = py0; y < py1; y++) {
      const row = y * w;
      for (let x = px0; x < px1; x++) { sum += data[row + x]; cnt++; }
    }
    diffs.push(paper - sum / Math.max(1, cnt));
  }

  const maxD = Math.max(...diffs);
  const minD = Math.min(...diffs);
  if (maxD - minD < V2_BIT_CONTRAST) return null;

  const observed = diffs.map((d) => (d >= V2_BIT_CONTRAST * 0.7 ? 1 : 0));
  const scored = [];
  for (const [script, cfg] of Object.entries(SHEETS_V2_SPEC.scripts)) {
    const bits = cfg.scriptIdBits;
    let dist = 0;
    for (let i = 0; i < nBits; i++) if (observed[i] !== bits[i]) dist++;
    scored.push([dist, script]);
  }
  scored.sort((a, b) => a[0] - b[0]);
  const bestDist = scored[0][0];
  const runnerDist = scored.length > 1 ? scored[1][0] : 99;
  if (bestDist === 0 || (bestDist === 1 && runnerDist > 1)) {
    return scored[0][1];
  }
  return null;
}

export function tryStraightenV2(img, markers, warpFn) {
  const canonical = v2CornerMarkerBoxes();
  const sheets = [0, 1, 2, 3].map((turns) => warpFn(img, markers, turns, canonical));
  const scores = sheets.map((s) => v2BarContrast(s));
  let best = 0;
  for (let i = 1; i < 4; i++) if (scores[i] > scores[best]) best = i;
  let runnerUp = -Infinity;
  for (let i = 0; i < 4; i++) if (i !== best && scores[i] > runnerUp) runnerUp = scores[i];
  if (scores[best] < V2_BAR_MIN_CONTRAST || scores[best] - runnerUp < V2_BAR_MIN_MARGIN) {
    return null;
  }
  const script = decodeScriptId(sheets[best]);
  if (!script) return null;
  return { sheet: sheets[best], turns: best, script, barContrast: scores[best], corners: markers, warnings: [], isV2: true };
}

function dilateDisk(src, w, h, radius) {
  // Separable max-filter box approximation for fast local paper brightness estimation
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let mx = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let xx = x0; xx <= x1; xx++) {
        const v = src[row + xx];
        if (v > mx) mx = v;
      }
      tmp[row + x] = mx;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    const drow = y * w;
    for (let x = 0; x < w; x++) {
      let mx = 0;
      for (let yy = y0; yy <= y1; yy++) {
        const v = tmp[yy * w + x];
        if (v > mx) mx = v;
      }
      out[drow + x] = mx;
    }
  }
  return out;
}

function blurSeparable(src, w, h, sigma = 7) {
  const half = Math.ceil(sigma * 2);
  const ksize = half * 2 + 1;
  const kernel = new Float32Array(ksize);
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + half] = v;
    sum += v;
  }
  for (let i = 0; i < ksize; i++) kernel[i] /= sum;

  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        const xx = Math.max(0, Math.min(w - 1, x + k));
        acc += src[row + xx] * kernel[k + half];
      }
      tmp[row + x] = acc;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const drow = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        const yy = Math.max(0, Math.min(h - 1, y + k));
        acc += tmp[yy * w + x] * kernel[k + half];
      }
      out[drow + x] = acc;
    }
  }
  return out;
}

export function binarizeV2Sheet(sheet) {
  const { width: w, height: h, data } = sheet;
  const sw = Math.max(1, Math.floor(w / 4));
  const sh = Math.max(1, Math.floor(h / 4));
  const small = new Float32Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) {
    const y0 = sy * 4;
    const y1 = Math.min(h, y0 + 4);
    for (let sx = 0; sx < sw; sx++) {
      const x0 = sx * 4;
      const x1 = Math.min(w, x0 + 4);
      let acc = 0, cnt = 0;
      for (let y = y0; y < y1; y++) {
        const row = y * w;
        for (let x = x0; x < x1; x++) { acc += data[row + x]; cnt++; }
      }
      small[sy * sw + sx] = acc / Math.max(1, cnt);
    }
  }

  const dilated = dilateDisk(small, sw, sh, 9);
  const bgSmall = blurSeparable(dilated, sw, sh, 7);

  const out = new Uint8Array(w * h);
  const scaleX = sw / w;
  const scaleY = sh / h;
  for (let y = 0; y < h; y++) {
    const gy = (y + 0.5) * scaleY - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(gy)));
    const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, gy - y0));
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const gx = (x + 0.5) * scaleX - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(gx)));
      const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, gx - x0));
      const top = bgSmall[y0 * sw + x0] * (1 - fx) + bgSmall[y0 * sw + x1] * fx;
      const bot = bgSmall[y1 * sw + x0] * (1 - fx) + bgSmall[y1 * sw + x1] * fx;
      const bg = Math.max(24, top * (1 - fy) + bot * fy);
      const norm = Math.min(255, (data[row + x] * 255) / bg);
      out[row + x] = norm < V2_INK_THRESHOLD ? 0 : 255;
    }
  }
  return { width: w, height: h, data: out };
}

function cleanCellBitmap(data, w, h, char) {
  const minArea = DOT_SENSITIVE_CHARS.has(char) ? 2 : 6;
  const labels = new Int32Array(w * h);
  const keep = new Uint8Array(w * h);
  const stack = [];
  let nextLabel = 1;

  for (let sy = 0; sy < h; sy++) {
    for (let sx = 0; sx < w; sx++) {
      const start = sy * w + sx;
      if (data[start] >= 128 || labels[start] !== 0) continue;
      const lbl = nextLabel++;
      labels[start] = lbl;
      stack.push(start);
      let x0 = sx, x1 = sx, y0 = sy, y1 = sy, area = 0;
      const pixels = [];
      while (stack.length > 0) {
        const cur = stack.pop();
        const cy = (cur / w) | 0;
        const cx = cur - cy * w;
        pixels.push(cur);
        area++;
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          const nrow = ny * w;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = nrow + nx;
            if (data[ni] < 128 && labels[ni] === 0) {
              labels[ni] = lbl;
              stack.push(ni);
            }
          }
        }
      }
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      if (area < minArea) continue;
      if ((y0 <= 1 || y1 >= h - 2) && bh <= 3 && bw > w * 0.55) continue;
      if ((x0 <= 1 || x1 >= w - 2) && bw <= 3 && bh > h * 0.55) continue;
      for (let i = 0; i < pixels.length; i++) keep[pixels[i]] = 1;
    }
  }

  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = keep[i] ? 0 : 255;
  return out;
}

export function getV2BaselineFraction(script) {
  const cfg = SHEETS_V2_SPEC.scripts[String(script || "bn").toLowerCase()];
  return cfg ? cfg.guideRatios.base : 0.78;
}

export function cropV2Glyphs(binary, script) {
  const s = String(script || "bn").toLowerCase();
  const cfg = SHEETS_V2_SPEC.scripts[s];
  if (!cfg) {
    throw new Error(`Unsupported v2 script: ${s}`);
  }
  const { width: w, height: h, data } = binary;
  const insetX = mmToPxX(V2_CROP_INSET_MM, w);
  const insetY = mmToPxY(V2_CROP_INSET_MM, h);
  const glyphs = [];

  for (const [char, isMark, x0Mm, y0Mm, x1Mm, y1Mm] of cfg.cells) {
    const cx0 = Math.max(0, Math.round(mmToPxX(x0Mm, w) + insetX));
    const cy0 = Math.max(0, Math.round(mmToPxY(y0Mm, h) + insetY));
    const cx1 = Math.min(w, Math.max(cx0 + 1, Math.round(mmToPxX(x1Mm, w) - insetX)));
    const cy1 = Math.min(h, Math.max(cy0 + 1, Math.round(mmToPxY(y1Mm, h) - insetY)));
    const cw = cx1 - cx0;
    const ch = cy1 - cy0;
    const raw = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      const srow = (cy0 + y) * w;
      const drow = y * cw;
      for (let x = 0; x < cw; x++) raw[drow + x] = data[srow + cx0 + x];
    }
    const cleaned = cleanCellBitmap(raw, cw, ch, char);
    const image = { width: cw, height: ch, data: cleaned };
    glyphs.push({ char, isMark, image, bbox: glyphInkBbox(image) });
  }
  return glyphs;
}
