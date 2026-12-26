import { decodeToGrayscale, IngestError } from "./ingest.js";
import { findCornerMarkers, perspectiveCorrect, straighten, BadSheetShape } from "./straighten.js";
import { binarizeSheet } from "./cleanup.js";
import { checkSheetIsFilled, segmentSheet } from "./segment.js";
import { buildFont } from "./compile.js";
import { binarizeV2Sheet, cropV2Glyphs, getV2BaselineFraction, tryStraightenV2 } from "./v2.js";

function postProgress(jobId, percent, step, total, message) {
  self.postMessage({ jobId, type: "progress", percent, step, total, message });
}

async function lazyDecodeHeic(bytes) {
  // Loaded only on browsers without native HEIC decoding when a user drops a .heic file.
  const mod = await import("../vendor/heif/libheif-bundle.mjs").catch(() => null);
  if (!mod || typeof mod.decodeHeicToRgba !== "function") {
    throw new IngestError(
      "heic_needed",
      "Your browser cannot decode HEIC photos natively. Please export as JPG or PNG and try again."
    );
  }
  return mod.decodeHeicToRgba(bytes);
}

self.addEventListener("message", async (event) => {
  const { jobId, fileBuffer, script = "bn", consent = false } = event.data || {};
  if (!consent) {
    self.postMessage({
      jobId,
      type: "error",
      code: "consent_required",
      message: "Legal consent required: you must confirm you have the right to submit this handwriting.",
    });
    return;
  }

  try {
    const bytes = new Uint8Array(fileBuffer);

    postProgress(jobId, 12, 1, 5, "Reading sheet and keeping photo on your device...");
    const gray = await decodeToGrayscale(bytes, lazyDecodeHeic);

    postProgress(jobId, 34, 2, 5, "Finding corner squares and straightening page...");
    const markers = findCornerMarkers(gray);
    const v2Rect = tryStraightenV2(gray, markers, perspectiveCorrect);
    const rect = v2Rect || straighten(gray, markers);

    postProgress(jobId, 56, 3, 5, "Cleaning lighting and isolating letter boxes...");
    let seg;
    let warnings = [...rect.warnings];
    let baselineFraction;
    if (v2Rect) {
      const binary = binarizeV2Sheet(v2Rect.sheet);
      const glyphs = cropV2Glyphs(binary, v2Rect.script);
      checkSheetIsFilled(glyphs);
      const blank = glyphs.filter((g) => g.bbox === null).map((g) => g.char);
      if (script && String(script).toLowerCase() !== v2Rect.script) {
        warnings.push(`Detected ${v2Rect.script.toUpperCase()} v2 guideline sheet barcode. Processed as ${v2Rect.script.toUpperCase()}.`);
      }
      seg = { script: v2Rect.script, glyphs, blank, warnings: [] };
      baselineFraction = getV2BaselineFraction(v2Rect.script);
    } else {
      const binary = binarizeSheet(rect.sheet);
      seg = segmentSheet(binary, script);
      warnings.push(...seg.warnings);
    }

    postProgress(jobId, 78, 4, 5, "Tracing ink strokes into vector curves...");
    const font = buildFont(seg.glyphs, {
      script: seg.script,
      baselineFraction,
      turdSize: v2Rect ? 1 : 2,
    });

    postProgress(jobId, 96, 5, 5, "Finalizing installable font...");
    const outBuffer = font.bytes.buffer.slice(
      font.bytes.byteOffset,
      font.bytes.byteOffset + font.bytes.byteLength
    );

    self.postMessage(
      {
        jobId,
        type: "done",
        fontBytes: outBuffer,
        format: font.format,
        mimeType: font.mimeType,
        glyphCount: font.glyphCount,
        totalCells: seg.glyphs.length,
        skippedBlank: font.skippedBlank,
        warnings,
        script: seg.script,
        sheetVersion: v2Rect ? "v2" : "v1",
        familyName: font.familyName,
      },
      [outBuffer]
    );
  } catch (err) {
    const code =
      err instanceof IngestError ? err.code :
      err instanceof BadSheetShape ? "bad_sheet" : "pipeline_error";
    self.postMessage({
      jobId,
      type: "error",
      code,
      message: err && err.message ? err.message : "Could not process this guideline sheet.",
    });
  }
});
