# Security & Privacy Policy — INKARI

This document outlines the security architecture, threat model, privacy safeguards, and vulnerability reporting procedures for INKARI.

---

## 1. Vulnerability Reporting & Disclosure

We take the security and privacy of INKARI and its users seriously. If you identify a security vulnerability, we ask that you practice responsible disclosure.

- **Security & Privacy Contact:** `soumik.workmail@gmail.com`
- **Initial Response Time:** Within 48 hours of receipt.
- **Remediation SLA:** Critical vulnerabilities are patched within 7 business days.
- **Policy:** Please do not publicly disclose vulnerabilities before a fix has been committed and verified. We do not pursue legal action against security researchers acting in good faith.

---

## 2. Threat Model & Implemented Guardrails

INKARI operates without user accounts or persistent identity. Because of this architecture, security protections are enforced at the transport, ingest, pipeline, and storage levels.

### A. Denial of Service (DoS) & Memory Exhaustion
- **Attack Vector:** An attacker sends a continuous multi-gigabyte upload stream to exhaust server RAM and trigger an Out-Of-Memory (OOM) crash.
- **Implemented Mitigation:**
  - In `backend/app/main.py`, uploads are consumed as chunked streams (64KB chunks).
  - An absolute ceiling of 15MB (`MAX_FILE_SIZE_BYTES`) is enforced. If an incoming stream exceeds 15MB, the server terminates reading immediately and returns `HTTP 413 Payload Too Large`.
  - Unbounded `await file.read()` calls are strictly forbidden.

### B. Decompression Bombs (Zip / Pixel Bombs)
- **Attack Vector:** A small file (e.g. 500KB PNG) whose header specifies a dimension like 100,000 × 100,000 pixels, which expands into dozens of gigabytes of RAM upon decompression.
- **Implemented Mitigation:**
  - `Image.MAX_IMAGE_PIXELS = 36_000_000` is set in `backend/pipeline/ingest.py`. Pillow aborts during header inspection and raises `Image.DecompressionBombError` before raster memory allocation.
  - Hard cap of `MAX_PIXEL_DIMENSION = 6000` per side is verified on opened image headers.

### C. Edge Rate Limiting & Worker Protection (Cloudflare Production)
- **Attack Vector:** Scripted bots flooding `/api/fonts` or `/api/feedback` on the hosted Cloudflare Worker.
- **Implemented Mitigation:**
  - **On-Device Compilation:** Heavy image parsing and font compilation run inside the user's browser Web Worker, eliminating server CPU exhaustion and cold-start starvation completely.
  - **GA Workers Rate Limiting Bindings (`wrangler.toml`):** Edge-local, eventually consistent 60-second limiters (`FONT_PUBLISH_LIMITER`: 6 req/60s, `FEEDBACK_LIMITER`: 5 req/60s) return `HTTP 429 Too Many Requests` when exceeded.
  - **Font Binary Validation (`cloudflare/worker.js`):** `POST /api/fonts` accepts only `.ttf`/`.otf` binaries up to 500 KB matching `0x00010000`, `'true'`, or `'OTTO'` magic bytes.
  - **Isolated Feedback Objects:** `POST /api/feedback` writes per-record JSON objects (`feedback/{YYYY-MM-DD}/{uuid}.json`) with SHA-256 hashed IP prefixes, avoiding lock contention on a shared file.
- **Local Python Reference Server (`backend/app/main.py`):** Retains sliding-window per-IP limiters (15 req/min `/ingest`, 6 req/min `/generate`) and `_GENERATE_SEMAPHORE = AsyncBoundedSemaphore(2)` for local or CLI runs.

### D. Path Traversal & Injection
- **Attack Vector:** An attacker supplies `../../` or wildcard paths in request parameters to access or delete arbitrary filesystem files.
- **Implemented Mitigation:**
  - Route parameters such as `{upload_id}` in `/generate/{upload_id}` and `/download-font/{upload_id}` are strictly typed as standard library `uuid.UUID`. Non-UUID inputs fail with `HTTP 422 Unprocessable Entity` at the routing layer.
  - Font file downloads restrict the `format` parameter strictly to `"otf"` or `"ttf"`. No arbitrary extensions or path elements can be requested.

### E. Malicious Uploads & CSAM / Offensive Content
- **Attack Vector:** Uploading arbitrary files, malware, or offensive imagery disguised as handwriting.
- **Implemented Mitigation:**
  - **Content Sniffing:** Pillow inspects magic bytes; files must decode as real JPEG, PNG, or MPO.
  - **Structural Guideline Validation (`validate.py`):** The pipeline requires 4 black square fiducial markers at the page corners and minimum ink density across cell regions. Arbitrary images and junk photos fail registration and are rejected before vectorization.
  - **Abuse Hash Logging (local Python server only):** In `backend/app/main.py`, rejected uploads are hashed (SHA-256) and recorded into `rejected_hashes.log` to track repeated abuse patterns without storing malicious or illegal images. The hosted Cloudflare Worker never receives raw photos.

### F. Privacy Leakage & EXIF GPS Scrubbing
- **Attack Vector:** Phone camera captures containing embedded GPS coordinates, timestamps, and device serial numbers.
- **Implemented Mitigation:**
  - Orientation is normalized via `ImageOps.exif_transpose()`.
  - Only clean raw pixel data is re-saved to disk. EXIF, IPTC, and XMP metadata dictionaries are completely stripped on ingest.

### G. Browser Security Headers
- All HTTP responses include defense-in-depth headers:
  - `X-Content-Type-Options: nosniff` — Prevents MIME-type confusion attacks.
  - `X-Frame-Options: DENY` — Prevents clickjacking and unauthorized iframe framing.
  - `Referrer-Policy: strict-origin-when-cross-origin` — Protects referer leakage.
  - `Content-Security-Policy` — Restricts script, font, and style execution sources.
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()` — Disables browser sensor access.

---

## 3. Data Lifecycle & Retention Contract

| Data Category | Retention Limit | Storage Location | Purge Method |
| :--- | :--- | :--- | :--- |
| **Raw Uploaded Photo** | Never uploaded (hosted) / single run (local CLI) | Browser memory / local `uploads/{uuid}.img` | Discarded after local compile; local CLI unlinks immediately. |
| **Shared Font (.ttf/.otf)** | 30 days (only when user clicks Share link or Copy `@font-face`) | Cloudflare KV `fonts/{uuid}.{ext}` + edge cache | Auto-expired after 30 days via KV `expirationTtl` and `max-age`; early deletion from KV also requires purging the edge cache. |
| **Feedback Record** | Until cleared | Cloudflare KV `feedback/{date}/{uuid}.json` | Short SHA-256 IP prefix, optional contact, script, error details, and shared font ID if present; no photos. |

No tracking cookies, analytics scripts, or AI model training are used. Display fonts load from Google Fonts.

---

## 4. Legal Provenance & Signature Forgery Policy

1. **User Certification:** Users must check the legal consent checkbox prior to font compilation, certifying that the handwriting is their own or that they hold express legal authority to digitize it.
2. **Prohibited Use:** Using INKARI to digitize forged signatures, execute financial fraud, or copy proprietary font software is strictly prohibited.
3. **Expedited Takedown:** Anyone who believes their handwriting or signature has been converted without consent may contact `soumik.workmail@gmail.com` for immediate removal.

---

## 5. Production Deployment Hardening Checklist

When deploying INKARI in a production environment:

- [ ] **HTTPS / TLS Termination:** Serve only over HTTPS with HTTP/2 or HTTP/3 enabled via a reverse proxy (e.g., Caddy, Nginx, or Cloudflare).
- [ ] **Real IP Forwarding:** Ensure the reverse proxy passes `X-Forwarded-For` or `CF-Connecting-IP` so the built-in rate limiter identifies individual clients.
- [ ] **Data Directory Isolation:** Set `INKARI_DATA_DIR` to a dedicated volume or directory outside the application source tree with restrictive permissions (`chmod 700`).
- [ ] **Least Privilege:** Run the backend service under an unprivileged user (e.g., `inkari:inkari`), never as `root` or `Administrator`.
- [ ] **Storage Sweeps:** Keep the automated lifespan sweep enabled or run a daily cron executing `pipeline.cleanup.sweep()`.
