"""Drive the browser ES module pipeline via Node against Phase 1 Python reference fixtures."""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path(__file__).resolve().parent / "fixtures"
sys.path.insert(0, str(Path(__file__).resolve().parent))

from compare_font_metrics import compare

RUNNER_JS = r"""
import fs from "node:fs";
import path from "node:path";
import { straighten } from "./frontend/pipeline/straighten.js";
import { binarizeSheet } from "./frontend/pipeline/cleanup.js";
import { segmentSheet } from "./frontend/pipeline/segment.js";
import { buildFont } from "./frontend/pipeline/compile.js";

const [rawDir, metaPath] = process.argv.slice(1);
const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
const results = {};

for (const item of meta) {
  const buf = fs.readFileSync(path.join(rawDir, item.raw));
  const img = { width: item.width, height: item.height, data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
  try {
    const t0 = performance.now();
    const rect = straighten(img);
    const t1 = performance.now();
    const bin = binarizeSheet(rect.sheet);
    const t2 = performance.now();
    const seg = segmentSheet(bin, item.requestedScript);
    const t3 = performance.now();
    const font = buildFont(seg.glyphs, { script: seg.script });
    const t4 = performance.now();

    fs.writeFileSync(path.join(rawDir, `${item.name}.js.bin`), bin.data);
    fs.writeFileSync(path.join(rawDir, `${item.name}.js.ttf`), font.bytes);

    const bboxes = {};
    for (const g of seg.glyphs) {
      if (g.bbox) bboxes[g.char] = g.bbox;
    }
    results[item.name] = {
      ok: true,
      corners: rect.corners,
      turns: rect.turns,
      barContrast: rect.barContrast,
      warnings: [...rect.warnings, ...seg.warnings],
      script: seg.script,
      glyphCount: font.glyphCount,
      skippedBlank: seg.blank,
      glyphBboxes: bboxes,
      ms: {
        straighten: Math.round(t1 - t0),
        binarize: Math.round(t2 - t1),
        segment: Math.round(t3 - t2),
        compile: Math.round(t4 - t3),
      },
    };
  } catch (err) {
    results[item.name] = { ok: false, errorName: err.name, message: err.message };
  }
}

fs.writeFileSync(path.join(rawDir, "results.json"), JSON.stringify(results, null, 2));
"""


def main() -> int:
    ref_files = sorted(FIXTURES.glob("*.ref.json"))
    if not ref_files:
        print("No fixtures found. Run generate_fixtures.py first.")
        return 2

    failures = []
    with tempfile.TemporaryDirectory() as tmp:
        raw_dir = Path(tmp)
        meta = []
        for ref_path in ref_files:
            ref = json.loads(ref_path.read_text(encoding="utf-8"))
            name = ref["fixture"]
            with Image.open(FIXTURES / f"{name}.png") as im:
                gray = im.convert("L")
                raw_name = f"{name}.raw"
                (raw_dir / raw_name).write_bytes(np.asarray(gray, dtype=np.uint8).tobytes())
                meta.append({"name": name, "raw": raw_name, "width": gray.width, "height": gray.height, "requestedScript": ref["requestedScript"]})

        for err_name in ("err_blank", "err_missing_tl"):
            with Image.open(FIXTURES / f"{err_name}.png") as im:
                gray = im.convert("L")
                raw_name = f"{err_name}.raw"
                (raw_dir / raw_name).write_bytes(np.asarray(gray, dtype=np.uint8).tobytes())
                meta.append({"name": err_name, "raw": raw_name, "width": gray.width, "height": gray.height, "requestedScript": "bn"})

        runner_path = raw_dir / "runner.mjs"
        meta_path = raw_dir / "meta.json"
        runner_path.write_text(RUNNER_JS, encoding="utf-8")
        meta_path.write_text(json.dumps(meta), encoding="utf-8")

        # Resolve ES module imports relative to repo root
        proc = subprocess.run(
            ["node", "--input-type=module", "-e", RUNNER_JS, str(raw_dir), str(meta_path)],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            print("NODE RUNNER FAILED:")
            print(proc.stdout)
            print(proc.stderr)
            return 1

        results = json.loads((raw_dir / "results.json").read_text(encoding="utf-8"))

        for ref_path in ref_files:
            ref = json.loads(ref_path.read_text(encoding="utf-8"))
            name = ref["fixture"]
            got = results[name]
            if not got["ok"]:
                failures.append(f"{name}: failed with {got['errorName']}: {got['message']}")
                continue

            # Corners within 2 px
            for k, want_xy in ref["corners"].items():
                got_xy = got["corners"][k]
                dist = ((got_xy[0] - want_xy[0]) ** 2 + (got_xy[1] - want_xy[1]) ** 2) ** 0.5
                if dist > 2.0:
                    failures.append(f"{name}: corner {k} drifted by {dist:.2f}px")

            if got["script"] != ref["script"]:
                failures.append(f"{name}: script got {got['script']}, want {ref['script']}")

            if got["warnings"] != ref["warnings"]:
                failures.append(f"{name}: warnings got {got['warnings']}, want {ref['warnings']}")

            # Binary pixel agreement >= 99.0% upright / >= 96.5% rotated (bilinear vs bicubic resampling)
            ref_bin = np.asarray(Image.open(FIXTURES / f"{name}.ref.bin.png").convert("L"), dtype=np.uint8).ravel()
            got_bin = np.frombuffer((raw_dir / f"{name}.js.bin").read_bytes(), dtype=np.uint8)
            match_pct = float((ref_bin == got_bin).mean() * 100.0)
            min_match = 96.5 if "rot" in name else 99.0
            if match_pct < min_match:
                failures.append(f"{name}: binary match {match_pct:.3f}% < {min_match}%")

            # Glyph bbox tolerance <= 2 px (bilinear vs bicubic warp can shift 1px on edges)
            bbox_drifts = 0
            for ch, want_bb in ref["glyphBboxes"].items():
                got_bb = got["glyphBboxes"].get(ch)
                if not got_bb or any(abs(got_bb[i] - want_bb[i]) > 2 for i in range(4)):
                    bbox_drifts += 1
            if bbox_drifts > 0:
                failures.append(f"{name}: {bbox_drifts} glyph bboxes drifted > 2px")

            # Full fontTools binary integrity & metric parity check (1px bbox shift = ~8 units at 1000 UPM)
            ttf_path = raw_dir / f"{name}.js.ttf"
            font = TTFont(ttf_path)
            hmtx = font["hmtx"].metrics
            glyf = font["glyf"]
            for gname in font.getGlyphOrder():
                g = glyf[gname]
                if g.numberOfContours > 0 and hmtx[gname][1] != g.xMin:
                    failures.append(f"{name}: hmtx lsb != glyf xMin for {gname}")
                    break

            metric_errs = compare(ref_path, ttf_path, width_tol=8)
            if metric_errs:
                failures.append(f"{name}: font metrics mismatch: {metric_errs[:3]}")

            ms = got["ms"]
            print(
                f"OK  {name:18s} bin={match_pct:.2f}% script={got['script']} glyphs={got['glyphCount']} "
                f"ms=(str={ms['straighten']} bin={ms['binarize']} seg={ms['segment']} cmp={ms['compile']})"
            )

        # Error fixtures must fail with clear BadSheetShape messages
        if results["err_blank"]["ok"] or "empty" not in results["err_blank"]["message"]:
            failures.append(f"err_blank: unexpected {results['err_blank']}")
        else:
            print(f"OK  err_blank          rejected: {results['err_blank']['errorName']}")

        if results["err_missing_tl"]["ok"] or "top-left" not in results["err_missing_tl"]["message"]:
            failures.append(f"err_missing_tl: unexpected {results['err_missing_tl']}")
        else:
            print(f"OK  err_missing_tl     rejected: {results['err_missing_tl']['errorName']}")

    if failures:
        print("\nFAILURES:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("\nALL PARITY CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
