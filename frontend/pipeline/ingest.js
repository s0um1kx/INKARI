import { MAX_FILE_SIZE_BYTES, MAX_IMAGE_PIXELS, MAX_PIXEL_DIMENSION } from "./constants.js";

export class IngestError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "IngestError";
    this.code = code;
  }
}

export function detectImageKind(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "png";
  }
  const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (ftyp === "ftyp") {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heif"].includes(brand)) {
      return "heif";
    }
  }
  return null;
}

export function validateUploadBytes(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new IngestError("bad_type", "Could not read image bytes. Please select a JPG, PNG, or HEIC photo.");
  }
  if (bytes.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new IngestError(
      "too_large",
      `That file is larger than the ${Math.floor(MAX_FILE_SIZE_BYTES / (1024 * 1024))}MB limit.`
    );
  }
  const kind = detectImageKind(bytes);
  if (!kind) {
    throw new IngestError(
      "bad_type",
      "That file doesn't look like a JPG, PNG, or HEIC image — please upload a photo of your guideline sheet."
    );
  }
  return kind;
}

export function validateDimensions(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new IngestError("bad_type", "Image dimensions could not be read.");
  }
  if (Math.max(width, height) > MAX_PIXEL_DIMENSION) {
    throw new IngestError(
      "bad_dimensions",
      `That image is larger than the ${MAX_PIXEL_DIMENSION}px-per-side limit.`
    );
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new IngestError(
      "bad_dimensions",
      "That image has more than 36 megapixels. Please resize or use a standard photo."
    );
  }
}

export function rgbaToGrayscale(rgba, width, height) {
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    // Composite transparency onto white paper just like Pillow's to_grayscale_sheet
    const r = rgba[p] * a + 255 * (1 - a);
    const g = rgba[p + 1] * a + 255 * (1 - a);
    const b = rgba[p + 2] * a + 255 * (1 - a);
    out[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return { width, height, data: out };
}

export function peekImageDimensions(bytes, kind) {
  if (!(bytes instanceof Uint8Array)) return null;
  if (kind === "png" && bytes.length >= 24) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // PNG IHDR chunk starts at byte 8 (4 len + 4 'IHDR' + 4 width + 4 height)
    if (dv.getUint32(12, false) === 0x49484452) {
      return { width: dv.getUint32(16, false), height: dv.getUint32(20, false) };
    }
  }
  if (kind === "jpeg") {
    let i = 2;
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      while (i < bytes.length && bytes[i] === 0xff) i++;
      if (i >= bytes.length) break;
      const marker = bytes[i++];
      if (marker === 0xda) break; // Start of scan; no SOF header follows
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (i + 1 >= bytes.length) break;
      const segLen = (bytes[i] << 8) | bytes[i + 1];
      if (segLen < 2 || i + segLen > bytes.length) break;
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
        if (i + 6 < bytes.length) {
          return {
            height: (bytes[i + 3] << 8) | bytes[i + 4],
            width: (bytes[i + 5] << 8) | bytes[i + 6],
          };
        }
        break;
      }
      i += segLen;
    }
  }
  return null;
}

export async function decodeToGrayscale(bytes, heicDecoder = null) {
  const kind = validateUploadBytes(bytes);
  const headerDims = peekImageDimensions(bytes, kind);
  if (headerDims) validateDimensions(headerDims.width, headerDims.height);
  const mime = kind === "png" ? "image/png" : kind === "heif" ? "image/heif" : "image/jpeg";
  const blob = new Blob([bytes], { type: mime });

  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas !== "function") {
    throw new IngestError("unsupported_env", "This browser does not support OffscreenCanvas image decoding.");
  }

  let bitmap = null;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch (err) {
    if (kind === "heif" && typeof heicDecoder === "function") {
      const decoded = await heicDecoder(bytes);
      validateDimensions(decoded.width, decoded.height);
      return rgbaToGrayscale(decoded.data, decoded.width, decoded.height);
    }
    if (kind === "heif") {
      throw new IngestError(
        "heic_needed",
        "Your browser cannot decode HEIC photos natively. Please convert to JPG or PNG, or try again with HEIC support enabled."
      );
    }
    throw new IngestError(
      "bad_type",
      "That file doesn't look like a JPG, PNG, or HEIC image — please upload a photo of your guideline sheet."
    );
  }

  try {
    validateDimensions(bitmap.width, bitmap.height);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new IngestError("unsupported_env", "This browser could not initialize a 2D canvas context.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    return rgbaToGrayscale(imageData.data, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}
