import { ADAPTIVE_C, ADAPTIVE_WINDOW } from "./constants.js";

function gaussianKernel1D(size) {
  // Matches OpenCV getGaussianKernel(ksize, sigma=0) formula
  const sigma = 0.3 * ((size - 1) * 0.5 - 1) + 0.8;
  const half = (size - 1) >> 1;
  const kernel = new Float32Array(size);
  let sum = 0;
  const denom = 2 * sigma * sigma;
  for (let i = 0; i < size; i++) {
    const d = i - half;
    const v = Math.exp(-(d * d) / denom);
    kernel[i] = v;
    sum += v;
  }
  for (let i = 0; i < size; i++) kernel[i] /= sum;
  return kernel;
}

function reflect101(idx, len) {
  if (idx < 0) return Math.min(len - 1, -idx);
  if (idx >= len) return Math.max(0, 2 * len - 2 - idx);
  return idx;
}

function median9(a, b, c, d, e, f, g, h, i) {
  // Fixed sorting network returning the median without allocating arrays
  let t;
  if (a > b) { t = a; a = b; b = t; }
  if (d > e) { t = d; d = e; e = t; }
  if (g > h) { t = g; g = h; h = t; }
  if (b > c) { t = b; b = c; c = t; }
  if (e > f) { t = e; e = f; f = t; }
  if (h > i) { t = h; h = i; i = t; }
  if (a > b) { t = a; a = b; b = t; }
  if (d > e) { t = d; d = e; e = t; }
  if (g > h) { t = g; g = h; h = t; }
  if (a > d) { t = a; a = d; d = t; }
  if (d > g) { t = d; d = g; g = t; }
  if (b > e) { t = b; b = e; e = t; }
  if (e > h) { t = e; e = h; h = t; }
  if (b > e) { t = b; b = e; e = t; }
  if (c > f) { t = c; c = f; f = t; }
  if (f > i) { t = f; f = i; i = t; }
  if (c > f) { t = c; c = f; f = t; }
  if (e > g) { t = e; e = g; g = t; }
  if (c > e) { t = c; c = e; e = t; }
  if (e > g) { t = e; e = g; g = t; }
  return e;
}

export function binarizeSheet(sheet, windowSize = ADAPTIVE_WINDOW, cConst = ADAPTIVE_C) {
  const { width, height, data } = sheet;
  const kernel = gaussianKernel1D(windowSize);
  const half = (windowSize - 1) >> 1;

  const tmp = new Float32Array(width * height);
  // Horizontal Gaussian pass with BORDER_REFLECT_101
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        acc += data[row + reflect101(x + k, width)] * kernel[k + half];
      }
      tmp[row + x] = acc;
    }
  }

  const thresh = new Uint8Array(width * height);
  // Vertical Gaussian pass + adaptive threshold
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        acc += tmp[reflect101(y + k, height) * width + x] * kernel[k + half];
      }
      thresh[row + x] = data[row + x] > acc - cConst ? 255 : 0;
    }
  }

  // Exact 3x3 median blur matching cv2.medianBlur(clean, 3)
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1) * width;
    const y1 = y * width;
    const y2 = Math.min(height - 1, y + 1) * width;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 1);
      const x2 = Math.min(width - 1, x + 1);
      out[y1 + x] = median9(
        thresh[y0 + x0], thresh[y0 + x], thresh[y0 + x2],
        thresh[y1 + x0], thresh[y1 + x], thresh[y1 + x2],
        thresh[y2 + x0], thresh[y2 + x], thresh[y2 + x2]
      );
    }
  }

  return { width, height, data: out };
}
