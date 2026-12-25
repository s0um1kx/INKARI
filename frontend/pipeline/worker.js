import { decodeToGrayscale, IngestError } from "./ingest.js";
import { straighten, BadSheetShape } from "./straighten.js";
import { binarizeSheet } from "./cleanup.js";
import { segmentSheet } from "./segment.js";
import { buildFont } from "./compile.js";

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
    const rect = straighten(gray);

    postProgress(jobId, 56, 3, 5, "Cleaning lighting and isolating letter boxes...");
    const binary = binarizeSheet(rect.sheet);
    const seg = segmentSheet(binary, script);

    postProgress(jobId, 78, 4, 5, "Tracing ink strokes into vector curves...");
    const font = buildFont(seg.glyphs, { script: seg.script });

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
        skippedBlank: seg.blank,
        warnings: [...rect.warnings, ...seg.warnings],
        script: seg.script,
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
