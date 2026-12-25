"""Compare a candidate font binary (.ttf/.otf) against a Phase 1 reference snapshot."""

import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont


def compare(ref_json: Path, candidate_font: Path, width_tol: int = 2) -> list[str]:
    ref = json.loads(ref_json.read_text(encoding="utf-8"))
    font = TTFont(candidate_font)
    errors = []

    if font["head"].unitsPerEm != ref["unitsPerEm"]:
        errors.append(f"unitsPerEm: got {font['head'].unitsPerEm}, want {ref['unitsPerEm']}")
    if font["hhea"].ascent != ref["ascent"]:
        errors.append(f"ascent: got {font['hhea'].ascent}, want {ref['ascent']}")
    if font["hhea"].descent != ref["descent"]:
        errors.append(f"descent: got {font['hhea'].descent}, want {ref['descent']}")

    cmap = font.getBestCmap() or {}
    got_cps = sorted(int(cp) for cp in cmap.keys())
    want_cps = sorted(int(cp) for cp in ref["cmapCodepoints"])
    if got_cps != want_cps:
        missing = sorted(set(want_cps) - set(got_cps))
        extra = sorted(set(got_cps) - set(want_cps))
        errors.append(f"cmap mismatch: missing={missing[:10]} extra={extra[:10]}")
        return errors

    hmtx = font["hmtx"].metrics
    for cp in want_cps:
        got_w = int(hmtx[cmap[cp]][0])
        want_w = int(ref["advanceWidths"][str(cp)])
        if abs(got_w - want_w) > width_tol:
            errors.append(f"U+{cp:04X} advanceWidth: got {got_w}, want {want_w} (tol={width_tol})")
            if len(errors) >= 15:
                break
    return errors


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: compare_font_metrics.py <ref.json> <candidate.ttf|otf> [width_tol]")
        return 2
    ref_json = Path(sys.argv[1])
    candidate = Path(sys.argv[2])
    tol = int(sys.argv[3]) if len(sys.argv) >= 4 else 2
    errors = compare(ref_json, candidate, width_tol=tol)
    if errors:
        print("FAIL:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print(f"PASS: {candidate.name} matches {ref_json.name} within +/-{tol} width units")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
