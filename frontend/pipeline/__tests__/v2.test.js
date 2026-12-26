import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { findCornerMarkers, perspectiveCorrect } from "../straighten.js";
import { binarizeV2Sheet, cropV2Glyphs, decodeScriptId, getV2BaselineFraction, tryStraightenV2 } from "../v2.js";
import { checkSheetIsFilled, detectSheetScript } from "../segment.js";
import { buildFont } from "../compile.js";
import { traceGlyph } from "../vectorize.js";
import { SHEETS_V2_SPEC } from "../v2-spec.js";

function loadRawGray(rawDir, name) {
  const meta = JSON.parse(fs.readFileSync(path.join(rawDir, `${name}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(rawDir, `${name}.gray`));
  return { width: meta.width, height: meta.height, data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
}

test("v1 script detection floor prevents false switches on sparse noise", () => {
  const width = 1240;
  const height = 1754;
  const data = new Uint8Array(width * height).fill(255);
  for (let y = 100; y < 103; y++) {
    data[y * width + 200] = 0;
  }
  const res = detectSheetScript({ width, height, data }, "bn");
  assert.equal(res.script, "bn");
  assert.deepEqual(res.warnings, []);
});

test("6-bit v2 Script ID codes survive every single-bit flip with zero collisions", () => {
  const fid = SHEETS_V2_SPEC.fiducialsMm;
  const [ox, oy] = fid.scriptIdOrigin;
  const [bw, bh] = fid.scriptIdBitSize;
  const gap = fid.scriptIdBitGap;
  const sx = 1240 / SHEETS_V2_SPEC.pageMm[0];
  const sy = 1754 / SHEETS_V2_SPEC.pageMm[1];
  const entries = Object.entries(SHEETS_V2_SPEC.scripts);

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      let dist = 0;
      for (let k = 0; k < entries[i][1].scriptIdBits.length; k++) {
        if (entries[i][1].scriptIdBits[k] !== entries[j][1].scriptIdBits[k]) dist++;
      }
      assert.ok(dist >= 3, `${entries[i][0]}/${entries[j][0]} Hamming=${dist} < 3`);
    }
  }

  for (const [script, cfg] of entries) {
    const bits = cfg.scriptIdBits;
    for (let flip = 0; flip < bits.length; flip++) {
      const flipped = bits.map((b, k) => (k === flip ? 1 - b : b));
      const ones = flipped.reduce((a, b) => a + b, 0);
      if (ones === 0 || ones === flipped.length) continue;
      const data = new Uint8Array(1240 * 1754).fill(255);
      for (let k = 0; k < flipped.length; k++) {
        if (!flipped[k]) continue;
        const x0 = Math.round((ox + k * (bw + gap)) * sx);
        const x1 = Math.round((ox + k * (bw + gap) + bw) * sx);
        const y0 = Math.round(oy * sy);
        const y1 = Math.round((oy + bh) * sy);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[y * 1240 + x] = 0;
      }
      assert.equal(decodeScriptId({ width: 1240, height: 1754, data }), script, `${script} flip ${flip}`);
    }
  }
});

test("v2 turdSize=1 keeps 2px dot glyphs and Taubin smoothing preserves thin L-stroke", () => {
  const dot = new Uint8Array(16 * 16).fill(255);
  dot[8 * 16 + 8] = 0;
  dot[8 * 16 + 9] = 0; // 2x1 dot (area = 2)
  assert.equal(traceGlyph({ width: 16, height: 16, data: dot }, { turdSize: 1 }).length, 1);

  const lStroke = new Uint8Array(24 * 24).fill(255);
  for (let i = 4; i < 16; i++) {
    lStroke[i * 24 + 6] = 0;
    lStroke[15 * 24 + i] = 0;
  }
  const loops = traceGlyph({ width: 24, height: 24, data: lStroke }, { turdSize: 1 });
  assert.equal(loops.length, 1);
  assert.ok(loops[0].segments.length >= 4);
});

test("cropV2Glyphs rejects unknown script cleanly", () => {
  assert.throws(
    () => cropV2Glyphs({ width: 10, height: 10, data: new Uint8Array(100).fill(255) }, "xx"),
    /Unsupported v2 script/
  );
});

test("all 5 real v2 sheets run through pure-JS pipeline (when INKARI_V2_RAW_DIR is set)", { skip: !process.env.INKARI_V2_RAW_DIR }, () => {
  const rawDir = process.env.INKARI_V2_RAW_DIR;
  for (const script of ["en", "bn", "hi", "ta", "te"]) {
    const blankImg = loadRawGray(rawDir, `${script}_blank`);
    const bMarkers = findCornerMarkers(blankImg);
    const bRect = tryStraightenV2(blankImg, bMarkers, perspectiveCorrect);
    assert.ok(bRect, `${script}: blank v2 sheet should be recognized`);
    assert.equal(bRect.script, script);
    const bBin = binarizeV2Sheet(bRect.sheet);
    const bGlyphs = cropV2Glyphs(bBin, script);
    const leaked = bGlyphs.filter((g) => g.bbox !== null).map((g) => g.char);
    assert.deepEqual(leaked, [], `${script}: blank v2 sheet leaked guides into ${leaked.join(",")}`);

    const filledImg = loadRawGray(rawDir, `${script}_filled`);
    const fMarkers = findCornerMarkers(filledImg);
    const fRect = tryStraightenV2(filledImg, fMarkers, perspectiveCorrect);
    assert.ok(fRect, `${script}: filled v2 sheet should be recognized`);
    assert.equal(fRect.script, script);
    const fBin = binarizeV2Sheet(fRect.sheet);
    const fGlyphs = cropV2Glyphs(fBin, script);
    checkSheetIsFilled(fGlyphs);
    const font = buildFont(fGlyphs, {
      script: fRect.script,
      baselineFraction: getV2BaselineFraction(fRect.script),
      turdSize: 3,
    });
    const want = SHEETS_V2_SPEC.scripts[script].glyphCount;
    assert.equal(font.glyphCount, want, `${script}: expected ${want} glyphs, got ${font.glyphCount}`);
    assert.equal(font.format, "ttf");
    assert.ok(font.bytes.length > 1000);
  }
});
