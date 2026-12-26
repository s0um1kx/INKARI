// Isolated Web Worker client for on-device font compilation.
// Each compile call owns its own jobId and terminates cleanly on fatal worker errors.

let workerInstance = null;
let jobCounter = 0;

function getWorker() {
  if (!workerInstance) {
    workerInstance = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  }
  return workerInstance;
}

export function resetPipelineWorker() {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
}

export async function compileFontInBrowser(file, { script = "bn", consent = true, onProgress } = {}) {
  if (!file) throw new Error("Please upload a photo of your guideline sheet first.");
  if (!consent) throw new Error("Legal consent required: you must confirm you have the right to submit this handwriting.");

  const jobId = `job_${Date.now()}_${++jobCounter}`;
  const buffer = await file.arrayBuffer();
  const worker = getWorker();

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
    };

    const onMessage = (event) => {
      const msg = event.data;
      if (!msg || msg.jobId !== jobId) return;
      if (msg.type === "progress") {
        if (typeof onProgress === "function") onProgress(msg);
        return;
      }
      cleanup();
      if (msg.type === "done") {
        resolve({
          bytes: new Uint8Array(msg.fontBytes),
          format: msg.format,
          mimeType: msg.mimeType,
          glyphCount: msg.glyphCount,
          totalCells: msg.totalCells,
          skippedBlank: msg.skippedBlank,
          warnings: msg.warnings,
          script: msg.script,
          sheetVersion: msg.sheetVersion,
          familyName: msg.familyName,
        });
      } else {
        const err = new Error(msg.message || "Could not process this guideline sheet.");
        err.code = msg.code || "pipeline_error";
        reject(err);
      }
    };

    const onError = (errEvent) => {
      cleanup();
      resetPipelineWorker();
      reject(new Error(errEvent.message || "Font engine worker failed unexpectedly."));
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    try {
      worker.postMessage({ jobId, fileBuffer: buffer, script, consent }, [buffer]);
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}
