// Pure-JS MIT TrueType (.ttf) SFNT compiler matching backend/pipeline/compile.py optical metrics.
// Produces BMP cmap format 4 covering English, Bengali, and Hindi, with hmtx lsb matching glyf xMin.

import {
  ASCENT,
  BASELINE_FRACTION,
  BOX_TO_EM_FRACTION,
  DESCENT,
  LSB_FRACTION,
  MAX_LSB,
  MIN_LSB,
  UNITS_PER_EM,
} from "./constants.js";
import { traceGlyph } from "./vectorize.js";

class BinWriter {
  constructor(initialSize = 1024) {
    this.buf = new ArrayBuffer(initialSize);
    this.view = new DataView(this.buf);
    this.bytes = new Uint8Array(this.buf);
    this.pos = 0;
  }
  ensure(extra) {
    const need = this.pos + extra;
    if (need <= this.buf.byteLength) return;
    let next = this.buf.byteLength * 2;
    while (next < need) next *= 2;
    const grown = new ArrayBuffer(next);
    new Uint8Array(grown).set(this.bytes.subarray(0, this.pos));
    this.buf = grown;
    this.view = new DataView(this.buf);
    this.bytes = new Uint8Array(this.buf);
  }
  u8(v) { this.ensure(1); this.view.setUint8(this.pos, v & 0xff); this.pos += 1; }
  i8(v) { this.ensure(1); this.view.setInt8(this.pos, v); this.pos += 1; }
  u16(v) { this.ensure(2); this.view.setUint16(this.pos, v & 0xffff, false); this.pos += 2; }
  i16(v) { this.ensure(2); this.view.setInt16(this.pos, v, false); this.pos += 2; }
  u32(v) { this.ensure(4); this.view.setUint32(this.pos, v >>> 0, false); this.pos += 4; }
  i32(v) { this.ensure(4); this.view.setInt32(this.pos, v | 0, false); this.pos += 4; }
  tag(str) {
    for (let i = 0; i < 4; i++) this.u8(str.charCodeAt(i));
  }
  raw(arr) {
    this.ensure(arr.length);
    this.bytes.set(arr, this.pos);
    this.pos += arr.length;
  }
  zeros(count) {
    this.ensure(count);
    this.bytes.fill(0, this.pos, this.pos + count);
    this.pos += count;
  }
  pad4() {
    const rem = this.pos & 3;
    if (rem) this.zeros(4 - rem);
  }
  result() {
    return this.bytes.slice(0, this.pos);
  }
}

function tableChecksum(data) {
  const paddedLen = (data.length + 3) & ~3;
  let sum = 0;
  for (let i = 0; i < paddedLen; i += 4) {
    const v =
      ((data[i] || 0) << 24) |
      ((data[i + 1] || 0) << 16) |
      ((data[i + 2] || 0) << 8) |
      (data[i + 3] || 0);
    sum = (sum + (v >>> 0)) >>> 0;
  }
  return sum >>> 0;
}

function contourSignedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

function contoursToTTPoints(loops, { baselineY, minX, lsb, scale }) {
  const contours = [];
  let minGX = Infinity, minGY = Infinity, maxGX = -Infinity, maxGY = -Infinity;

  const tx = (x) => Math.round((x - minX) * scale + lsb);
  const ty = (y) => Math.round((baselineY - y) * scale);

  for (const loop of loops) {
    const pts = [{ x: tx(loop.start[0]), y: ty(loop.start[1]), onCurve: true }];
    for (const seg of loop.segments) {
      if (seg.type === "line") {
        const px = tx(seg.x);
        const py = ty(seg.y);
        const last = pts[pts.length - 1];
        if (!last.onCurve || last.x !== px || last.y !== py) {
          pts.push({ x: px, y: py, onCurve: true });
        }
      } else {
        const cx = tx(seg.cx);
        const cy = ty(seg.cy);
        const px = tx(seg.x);
        const py = ty(seg.y);
        pts.push({ x: cx, y: cy, onCurve: false });
        pts.push({ x: px, y: py, onCurve: true });
      }
    }
    if (pts.length > 1) {
      const f = pts[0];
      const l = pts[pts.length - 1];
      if (f.onCurve && l.onCurve && f.x === l.x && f.y === l.y) pts.pop();
    }
    if (pts.length < 3 || Math.abs(contourSignedArea(pts)) < 1) continue;

    for (const p of pts) {
      if (p.x < minGX) minGX = p.x;
      if (p.x > maxGX) maxGX = p.x;
      if (p.y < minGY) minGY = p.y;
      if (p.y > maxGY) maxGY = p.y;
    }
    contours.push(pts);
  }

  if (contours.length === 0) {
    return { contours: [], xMin: 0, yMin: 0, xMax: 0, yMax: 0 };
  }
  return { contours, xMin: minGX, yMin: minGY, xMax: maxGX, yMax: maxGY };
}

function encodeSimpleGlyph(geom) {
  if (geom.contours.length === 0) return new Uint8Array(0);
  const w = new BinWriter(256);
  w.i16(geom.contours.length);
  w.i16(geom.xMin);
  w.i16(geom.yMin);
  w.i16(geom.xMax);
  w.i16(geom.yMax);

  let endIdx = -1;
  const allPts = [];
  for (const c of geom.contours) {
    endIdx += c.length;
    w.u16(endIdx);
    for (const p of c) allPts.push(p);
  }
  w.u16(0); // instructionLength

  const flags = [];
  const xs = [];
  const ys = [];
  let prevX = 0;
  let prevY = 0;
  for (const p of allPts) {
    const dx = p.x - prevX;
    const dy = p.y - prevY;
    prevX = p.x;
    prevY = p.y;
    let flag = p.onCurve ? 0x01 : 0x00;
    if (dx === 0) {
      flag |= 0x10;
    } else if (dx >= -255 && dx <= 255) {
      flag |= 0x02 | (dx > 0 ? 0x10 : 0x00);
      xs.push({ short: true, val: Math.abs(dx) });
    } else {
      xs.push({ short: false, val: dx });
    }
    if (dy === 0) {
      flag |= 0x20;
    } else if (dy >= -255 && dy <= 255) {
      flag |= 0x04 | (dy > 0 ? 0x20 : 0x00);
      ys.push({ short: true, val: Math.abs(dy) });
    } else {
      ys.push({ short: false, val: dy });
    }
    flags.push(flag);
  }

  for (const f of flags) w.u8(f);
  for (const x of xs) { if (x.short) w.u8(x.val); else w.i16(x.val); }
  for (const y of ys) { if (y.short) w.u8(y.val); else w.i16(y.val); }
  w.pad4();
  return w.result();
}

function buildCmapFormat4(cpToGid) {
  const entries = [...cpToGid.entries()]
    .filter(([cp]) => cp >= 0 && cp <= 0xfffe)
    .sort((a, b) => a[0] - b[0]);
  const segments = [];
  for (const [cp, gid] of entries) {
    const last = segments[segments.length - 1];
    if (last && cp === last.end + 1 && gid === last.endGid + 1) {
      last.end = cp;
      last.endGid = gid;
    } else {
      segments.push({ start: cp, end: cp, startGid: gid, endGid: gid });
    }
  }
  segments.push({ start: 0xffff, end: 0xffff, startGid: 0, endGid: 0 });

  const segCount = segments.length;
  const segCountX2 = segCount * 2;
  const searchRange = 2 * (1 << Math.floor(Math.log2(segCount)));
  const entrySelector = Math.floor(Math.log2(segCount));
  const rangeShift = segCountX2 - searchRange;

  const w = new BinWriter(512);
  w.u16(0); // version
  w.u16(2); // numTables (Unicode BMP + Windows BMP)
  const subOffset = 4 + 2 * 8;
  w.u16(0); w.u16(3); w.u32(subOffset); // platform 0, encoding 3 (Unicode BMP)
  w.u16(3); w.u16(1); w.u32(subOffset); // platform 3, encoding 1 (Windows BMP)

  const subLen = 16 + segCount * 8;
  w.u16(4); // format
  w.u16(subLen);
  w.u16(0); // language
  w.u16(segCountX2);
  w.u16(searchRange);
  w.u16(entrySelector);
  w.u16(rangeShift);

  for (const s of segments) w.u16(s.end);
  w.u16(0); // reservedPad
  for (const s of segments) w.u16(s.start);
  for (const s of segments) {
    const delta = s.start === 0xffff ? 1 : (s.startGid - s.start) & 0xffff;
    w.u16(delta);
  }
  for (let i = 0; i < segCount; i++) w.u16(0); // idRangeOffset
  return w.result();
}

function encodeUtf16BE(str) {
  const out = new Uint8Array(str.length * 2);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out[i * 2] = (code >> 8) & 0xff;
    out[i * 2 + 1] = code & 0xff;
  }
  return out;
}

function buildNameTable(familyName) {
  const psName = familyName.replace(/\s+/g, "");
  const records = [
    [1, familyName],
    [2, "Regular"],
    [3, `INKARI:${psName}:1.0`],
    [4, familyName],
    [5, "Version 1.0"],
    [6, psName],
    [10, `Handwriting font generated by INKARI (${familyName}).`],
  ];
  const encoded = records.map(([id, text]) => ({ id, data: encodeUtf16BE(text) }));
  const storageOffset = 6 + encoded.length * 12;
  const w = new BinWriter(512);
  w.u16(0);
  w.u16(encoded.length);
  w.u16(storageOffset);
  let cur = 0;
  for (const r of encoded) {
    w.u16(3); // Windows
    w.u16(1); // Unicode BMP
    w.u16(0x0409); // en-US
    w.u16(r.id);
    w.u16(r.data.length);
    w.u16(cur);
    cur += r.data.length;
  }
  for (const r of encoded) w.raw(r.data);
  return w.result();
}

const FAMILY_NAMES = {
  bn: "INKARI Bangla",
  hi: "INKARI Hindi",
  ta: "INKARI Tamil",
  te: "INKARI Telugu",
  en: "INKARI Latin",
};

export function buildFont(glyphs, { script = "bn", familyName = null, baselineFraction = BASELINE_FRACTION, turdSize = 2 } = {}) {
  const s = String(script || "bn").toLowerCase();
  const family = familyName || FAMILY_NAMES[s] || "INKARI Latin";

  const glyphRecords = [];
  const cpToGid = new Map();
  const skippedBlank = [];

  // gid 0: .notdef
  glyphRecords.push({
    bytes: new Uint8Array(0),
    advanceWidth: Math.floor(UNITS_PER_EM / 2),
    lsb: 0,
    xMin: 0, yMin: 0, xMax: 0, yMax: 0,
    maxPoints: 0, maxContours: 0,
  });

  for (const g of glyphs) {
    if (!g.bbox) {
      skippedBlank.push(g.char);
      continue;
    }
    const loops = traceGlyph(g.image, { turdSize });
    if (loops.length === 0) {
      skippedBlank.push(g.char);
      continue;
    }
    const cropH = g.image.height;
    const scale = (UNITS_PER_EM * BOX_TO_EM_FRACTION) / cropH;
    const baselineY = cropH * baselineFraction;
    const [minX, , maxX] = g.bbox;
    const inkW = maxX - minX;
    const lsbTarget = Math.max(MIN_LSB, Math.min(MAX_LSB, inkW * scale * LSB_FRACTION));
    const advanceWidth = Math.round(inkW * scale + 2 * lsbTarget);

    const geom = contoursToTTPoints(loops, { baselineY, minX, lsb: lsbTarget, scale });
    if (geom.contours.length === 0) {
      skippedBlank.push(g.char);
      continue;
    }
    const encoded = encodeSimpleGlyph(geom);
    const gid = glyphRecords.length;
    const totalPts = geom.contours.reduce((acc, c) => acc + c.length, 0);
    // Keep hmtx lsb strictly aligned with glyf xMin
    glyphRecords.push({
      bytes: encoded,
      advanceWidth,
      lsb: geom.xMin,
      xMin: geom.xMin,
      yMin: geom.yMin,
      xMax: geom.xMax,
      yMax: geom.yMax,
      maxPoints: totalPts,
      maxContours: geom.contours.length,
    });
    cpToGid.set(g.char.codePointAt(0), gid);
  }

  const spaceGid = glyphRecords.length;
  glyphRecords.push({
    bytes: new Uint8Array(0),
    advanceWidth: Math.floor(UNITS_PER_EM / 3),
    lsb: 0,
    xMin: 0, yMin: 0, xMax: 0, yMax: 0,
    maxPoints: 0, maxContours: 0,
  });
  cpToGid.set(0x20, spaceGid);

  const numGlyphs = glyphRecords.length;
  const maxPoints = Math.max(0, ...glyphRecords.map((g) => g.maxPoints));
  const maxContours = Math.max(0, ...glyphRecords.map((g) => g.maxContours));
  const maxAdv = Math.max(0, ...glyphRecords.map((g) => g.advanceWidth));
  const nonEmpty = glyphRecords.filter((g) => g.bytes.length > 0);
  const globalXMin = nonEmpty.length ? Math.min(...nonEmpty.map((g) => g.xMin)) : 0;
  const globalYMin = nonEmpty.length ? Math.min(...nonEmpty.map((g) => g.yMin)) : 0;
  const globalXMax = nonEmpty.length ? Math.max(...nonEmpty.map((g) => g.xMax)) : 0;
  const globalYMax = nonEmpty.length ? Math.max(...nonEmpty.map((g) => g.yMax)) : 0;
  const minLsb = nonEmpty.length ? Math.min(...nonEmpty.map((g) => g.lsb)) : 0;
  const minRsb = nonEmpty.length ? Math.min(...nonEmpty.map((g) => g.advanceWidth - g.xMax)) : 0;
  const xMaxExtent = nonEmpty.length ? Math.max(...nonEmpty.map((g) => g.xMax)) : 0;

  // Assemble glyf + long loca (indexToLocFormat = 1)
  const glyfWriter = new BinWriter(4096);
  const locaOffsets = [];
  for (const g of glyphRecords) {
    locaOffsets.push(glyfWriter.pos);
    if (g.bytes.length) glyfWriter.raw(g.bytes);
  }
  locaOffsets.push(glyfWriter.pos);
  const glyfTable = glyfWriter.result();

  const locaW = new BinWriter(locaOffsets.length * 4);
  for (const off of locaOffsets) locaW.u32(off);
  const locaTable = locaW.result();

  const hmtxW = new BinWriter(numGlyphs * 4);
  for (const g of glyphRecords) {
    hmtxW.u16(g.advanceWidth);
    hmtxW.i16(g.lsb);
  }
  const hmtxTable = hmtxW.result();

  const hheaW = new BinWriter(36);
  hheaW.u32(0x00010000);
  hheaW.i16(ASCENT);
  hheaW.i16(DESCENT);
  hheaW.i16(0); // lineGap
  hheaW.u16(maxAdv);
  hheaW.i16(minLsb);
  hheaW.i16(minRsb);
  hheaW.i16(xMaxExtent);
  hheaW.i16(1); hheaW.i16(0); hheaW.i16(0);
  hheaW.i16(0); hheaW.i16(0); hheaW.i16(0); hheaW.i16(0);
  hheaW.i16(0); // metricDataFormat
  hheaW.u16(numGlyphs);
  const hheaTable = hheaW.result();

  const maxpW = new BinWriter(32);
  maxpW.u32(0x00010000);
  maxpW.u16(numGlyphs);
  maxpW.u16(maxPoints);
  maxpW.u16(maxContours);
  maxpW.u16(0); // maxCompositePoints
  maxpW.u16(0); // maxCompositeContours
  maxpW.u16(1); // maxZones
  maxpW.u16(0); // maxTwilightPoints
  maxpW.u16(0); // maxStorage
  maxpW.u16(0); // maxFunctionDefs
  maxpW.u16(0); // maxInstructionDefs
  maxpW.u16(0); // maxStackElements
  maxpW.u16(0); // maxSizeOfInstructions
  maxpW.u16(0); // maxComponentElements
  maxpW.u16(0); // maxComponentDepth
  const maxpTable = maxpW.result();

  const headW = new BinWriter(54);
  headW.u32(0x00010000);
  headW.u32(0x00010000); // fontRevision 1.0
  headW.u32(0);          // checkSumAdjustment patched after table assembly
  headW.u32(0x5f0f3cf5); // magicNumber
  headW.u16(0x000b);
  headW.u16(UNITS_PER_EM);
  headW.u32(0); headW.u32(3800000000); // created
  headW.u32(0); headW.u32(3800000000); // modified
  headW.i16(globalXMin);
  headW.i16(globalYMin);
  headW.i16(globalXMax);
  headW.i16(globalYMax);
  headW.u16(0); // macStyle
  headW.u16(8); // lowestRecPPEM
  headW.i16(2); // fontDirectionHint
  headW.i16(1); // indexToLocFormat (long)
  headW.i16(0); // glyphDataFormat
  const headTable = headW.result();

  const cps = [...cpToGid.keys()];
  const firstChar = cps.length ? Math.min(...cps) : 0x20;
  const lastChar = cps.length ? Math.max(...cps) : 0x20;
  const avgAdv = Math.round(glyphRecords.reduce((a, g) => a + g.advanceWidth, 0) / numGlyphs);

  const os2W = new BinWriter(96);
  os2W.u16(4); // version 4
  os2W.i16(avgAdv);
  os2W.u16(400); // usWeightClass Regular
  os2W.u16(5);   // usWidthClass Medium
  os2W.u16(0);   // fsType installable
  os2W.i16(650); os2W.i16(600); os2W.i16(0); os2W.i16(75);
  os2W.i16(650); os2W.i16(600); os2W.i16(0); os2W.i16(350);
  os2W.i16(50); os2W.i16(250); os2W.i16(0);
  os2W.zeros(10); // panose
  os2W.u32(0); os2W.u32(0); os2W.u32(0); os2W.u32(0);
  os2W.tag("INKR");
  os2W.u16(0x0040); // REGULAR
  os2W.u16(Math.min(0xffff, firstChar));
  os2W.u16(Math.min(0xffff, lastChar));
  os2W.i16(ASCENT);
  os2W.i16(DESCENT);
  os2W.i16(0);
  os2W.u16(ASCENT);
  os2W.u16(Math.abs(DESCENT));
  os2W.u32(1); os2W.u32(0);
  os2W.i16(Math.round(ASCENT * 0.6)); // sxHeight
  os2W.i16(Math.round(ASCENT * 0.85)); // sCapHeight
  os2W.u16(0); os2W.u16(0x20); os2W.u16(1);
  const os2Table = os2W.result();

  const postW = new BinWriter(32);
  postW.u32(0x00030000); // format 3.0 (no glyph name strings)
  postW.i32(0); // italicAngle
  postW.i16(-100);
  postW.i16(50);
  postW.u32(0);
  postW.u32(0); postW.u32(0); postW.u32(0); postW.u32(0);
  const postTable = postW.result();

  const tables = [
    ["OS/2", os2Table],
    ["cmap", buildCmapFormat4(cpToGid)],
    ["glyf", glyfTable],
    ["head", headTable],
    ["hhea", hheaTable],
    ["hmtx", hmtxTable],
    ["loca", locaTable],
    ["maxp", maxpTable],
    ["name", buildNameTable(family)],
    ["post", postTable],
  ].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const numTables = tables.length;
  const maxPow2 = 1 << Math.floor(Math.log2(numTables));
  const searchRange = maxPow2 * 16;
  const entrySelector = Math.floor(Math.log2(numTables));
  const rangeShift = numTables * 16 - searchRange;

  const out = new BinWriter(8192);
  out.u32(0x00010000); // sfntVersion TrueType
  out.u16(numTables);
  out.u16(searchRange);
  out.u16(entrySelector);
  out.u16(rangeShift);

  let offset = 12 + numTables * 16;
  let headOffset = 0;
  for (const [tag, data] of tables) {
    if (tag === "head") headOffset = offset;
    out.tag(tag);
    out.u32(tableChecksum(data));
    out.u32(offset);
    out.u32(data.length);
    offset += (data.length + 3) & ~3;
  }
  for (const [, data] of tables) {
    out.raw(data);
    out.pad4();
  }

  const bytes = out.result();
  const wholeSum = tableChecksum(bytes);
  const adj = (0xb1b0afba - wholeSum) >>> 0;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  dv.setUint32(headOffset + 8, adj, false);

  return {
    bytes,
    format: "ttf",
    mimeType: "font/ttf",
    glyphCount: cpToGid.size - 1, // exclude space to match Python make_font()
    skippedBlank,
    script: s,
    familyName: family,
  };
}
