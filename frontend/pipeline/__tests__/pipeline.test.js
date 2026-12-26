import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  BENGALI_CHARS,
  ENGLISH_CHARS,
  HINDI_CHARS,
  MAX_FILE_SIZE_BYTES,
  SHEET_HEIGHT,
  SHEET_WIDTH,
  cornerMarkerBoxes,
} from "../constants.js";
import { IngestError, decodeToGrayscale, detectImageKind, peekImageDimensions, rgbaToGrayscale, validateDimensions, validateUploadBytes } from "../ingest.js";
import { binarizeSheet } from "../cleanup.js";
import { segmentSheet } from "../segment.js";
import { BadSheetShape, straighten } from "../straighten.js";
import { buildFont } from "../compile.js";

test("character grid lengths match spec", () => {
  assert.equal(BENGALI_CHARS.length, 60);
  assert.equal(HINDI_CHARS.length, 60);
  assert.equal(ENGLISH_CHARS.length, 90);
});

test("ingest validates magic bytes, size limit, and dimensions", () => {
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpgHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const heicHeader = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);

  assert.equal(detectImageKind(pngHeader), "png");
  assert.equal(detectImageKind(jpgHeader), "jpeg");
  assert.equal(detectImageKind(heicHeader), "heif");
  assert.equal(validateUploadBytes(pngHeader), "png");

  assert.throws(() => validateUploadBytes(new Uint8Array(20)), IngestError);
  assert.throws(() => validateUploadBytes(new Uint8Array(MAX_FILE_SIZE_BYTES + 1)), /15MB/);
  assert.throws(() => validateDimensions(7000, 1000), /6000px/);
  assert.doesNotThrow(() => validateDimensions(6000, 6000));
  assert.throws(() => validateDimensions(6001, 6000), /6000px/);
});

test("rgbaToGrayscale composites alpha onto white paper", () => {
  const rgba = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 255]);
  const gray = rgbaToGrayscale(rgba, 2, 1);
  assert.equal(gray.data[0], 255);
  assert.equal(gray.data[1], 0);
});

test("synthetic sheet runs end to end through straighten, binarize, segment, and TTF compile", () => {
  const data = new Uint8Array(SHEET_WIDTH * SHEET_HEIGHT).fill(255);
  const drawRect = (x0, y0, x1, y1, val = 0) => {
    for (let y = Math.max(0, y0); y < Math.min(SHEET_HEIGHT, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(SHEET_WIDTH, x1); x++) {
        data[y * SHEET_WIDTH + x] = val;
      }
    }
  };
  for (const [x0, y0, x1, y1] of Object.values(cornerMarkerBoxes(SHEET_WIDTH, SHEET_HEIGHT))) {
    drawRect(x0, y0, x1, y1, 0);
  }
  drawRect(100, 36, SHEET_WIDTH - 100, 46, 0);
  // Draw 6-column cell frames plus bold strokes with interior holes across 20 cells
  const usableW = SHEET_WIDTH * 0.9;
  const usableH = SHEET_HEIGHT * 0.9;
  const mx = SHEET_WIDTH * 0.05;
  const my = SHEET_HEIGHT * 0.05;
  const gx = SHEET_WIDTH * 0.01;
  const gy = SHEET_HEIGHT * 0.01;
  const bw = (usableW - gx * 5) / 6;
  const bh = (usableH - gy * 9) / 10;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 6; col++) {
      const x0 = Math.round(mx + col * (bw + gx));
      const y0 = Math.round(my + row * (bh + gy));
      const x1 = Math.round(x0 + bw);
      const y1 = Math.round(y0 + bh);
      drawRect(x0, y0, x1, y0 + 2, 0);
      drawRect(x0, y1 - 2, x1, y1, 0);
      drawRect(x0, y0, x0 + 2, y1, 0);
      drawRect(x1 - 2, y0, x1, y1, 0);
      if (row < 4) {
        const cx = Math.round((x0 + x1) / 2);
        const cy = Math.round((y0 + y1) / 2);
        drawRect(cx - 25, cy - 25, cx + 25, cy + 25, 0);
        drawRect(cx - 12, cy - 12, cx + 12, cy + 12, 255);
      }
    }
  }

  const rect = straighten({ width: SHEET_WIDTH, height: SHEET_HEIGHT, data });
  assert.equal(rect.turns, 0);
  assert.deepEqual(rect.warnings, []);
  const bin = binarizeSheet(rect.sheet);
  const seg = segmentSheet(bin, "bn");
  assert.equal(seg.script, "bn");
  const font = buildFont(seg.glyphs, { script: seg.script });
  assert.equal(font.format, "ttf");
  assert.ok(font.glyphCount >= 12);
  assert.ok(font.bytes.length > 500);
  assert.equal(new DataView(font.bytes.buffer, font.bytes.byteOffset, 4).getUint32(0, false), 0x00010000);
});

test("missing corner square throws friendly BadSheetShape naming the corner", () => {
  const data = new Uint8Array(SHEET_WIDTH * SHEET_HEIGHT).fill(255);
  const boxes = cornerMarkerBoxes(SHEET_WIDTH, SHEET_HEIGHT);
  for (const [name, [x0, y0, x1, y1]] of Object.entries(boxes)) {
    if (name === "top_left") continue;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) data[y * SHEET_WIDTH + x] = 0;
    }
  }
  assert.throws(() => straighten({ width: SHEET_WIDTH, height: SHEET_HEIGHT, data }), (err) => {
    assert.ok(err instanceof BadSheetShape);
    assert.match(err.message, /top-left/);
    return true;
  });
});

test("peekImageDimensions reads PNG IHDR and JPEG SOF headers before decode", async () => {
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const dv = new DataView(png.buffer);
  dv.setUint32(12, 0x49484452, false); // IHDR
  dv.setUint32(16, 12000, false);
  dv.setUint32(20, 8000, false);
  assert.deepEqual(peekImageDimensions(png, "png"), { width: 12000, height: 8000 });
  await assert.rejects(() => decodeToGrayscale(png), /6000px/);

  const jpeg = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x11, 0x08,
    0x04, 0xb0, // height = 1200
    0x03, 0x20, // width = 800
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ]);
  assert.deepEqual(peekImageDimensions(jpeg, "jpeg"), { width: 800, height: 1200 });
});

test("optional parity mode runs against exported raw fixture directory", { skip: !process.env.INKARI_RAW_DIR }, () => {
  const rawDir = process.env.INKARI_RAW_DIR;
  assert.ok(fs.existsSync(path.join(rawDir, "bn_upright.json")));
});
