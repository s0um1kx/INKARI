![INKARI banner](docs/assets/banner.png)

# INKARI

INKARI turns a photo of a handwritten A4 guideline sheet into an installable font. It runs in the browser for English, Bengali, Hindi, Tamil, and Telugu with no account, tracking cookies, analytics, or AI training.

![INKARI landing page](docs/assets/landing.png)

## Supported scripts

| Script | Code | Cells | Studio download path | v2 sheet |
| --- | --- | --- | --- | --- |
| English | `en` | 90 | `frontend/guideline-sheet-english.png` | `frontend/sheets/inkari-sheet-en-v2.png` |
| Bengali | `bn` | 60 | `frontend/guideline-sheet-bengali.png` | `frontend/sheets/inkari-sheet-bn-v2.png` |
| Hindi | `hi` | 60 | `frontend/guideline-sheet-hindi.png` | `frontend/sheets/inkari-sheet-hi-v2.png` |
| Tamil | `ta` | 58 | `frontend/sheets/inkari-sheet-ta-v2.png` | `frontend/sheets/inkari-sheet-ta-v2.png` |
| Telugu | `te` | 66 | `frontend/sheets/inkari-sheet-te-v2.png` | `frontend/sheets/inkari-sheet-te-v2.png` |

All five scripts in Studio serve v2 sheets (the English, Bengali, and Hindi files under `frontend/` are identical copies of their `frontend/sheets/inkari-sheet-*-v2.png` counterparts). Both pipelines auto-detect v2 sheets from their top orientation bar and 6-bit script ID barcode, then fall back to v1 geometry if no barcode is found. The English sheet covers uppercase, lowercase, digits, and 28 punctuation symbols. Bengali and Hindi cover 11 vowels, 39 consonants or special marks, and 10 vowel signs.

## How it works

1. Open Studio, pick a script, and download the A4 guideline sheet. Print it at 100% scale so the grid and four black corner squares stay true to size.

   ![Studio stage 1 showing the Bengali A4 guideline sheet preview](docs/assets/studio-sheet.png)

2. Fill the cells with a black or dark blue pen.
3. Switch to Upload & preview, drop a flat photo of the sheet with all four corner squares visible, check the ownership box, and generate your font.
4. Type in the live preview canvas, adjust the size slider, inspect the extracted glyph matrix, download the font file, or copy a temporary share link and `@font-face` snippet.

   ![Studio stage 2 showing the upload form, live handwriting preview, and 90-glyph matrix](docs/assets/studio-preview.png)

Inside the pipeline, INKARI locates the four corner fiducials, corrects perspective tilt, removes uneven lighting and guide hairlines, isolates each glyph cell, traces ink strokes into vector contours, and builds a font file directly from those strokes. The hosted app compiles TrueType (`.ttf`) fonts inside a browser Web Worker, so raw photos never leave your device. The bundled sample fonts in Studio are `.otf` files, and the local Python engine can write `.ttf` or `.otf`.

## Architecture

- `cloudflare/worker.js` and `wrangler.toml`: unified Cloudflare Worker that serves `frontend/` via Workers Static Assets and handles optional shared fonts and feedback in Workers KV (`INKARI_KV`).
- `frontend/`: plain HTML, CSS, and ES modules with no frontend framework. The on-device pipeline lives in `frontend/pipeline/`, including `ingest.js`, `straighten.js`, `cleanup.js`, `segment.js`, `vectorize.js`, `compile.js`, `v2.js`, `v2-spec.js`, and `worker.js`.
- `backend/`: Python reference engine with a FastAPI server (`backend/app/main.py`) and CLI (`backend/app/cli.py`). It uses Pillow, OpenCV, NumPy, Potracer, FontTools, and `pillow-heif`.
- `tools/`: sheet generation (`tools/generate_sheets_v2.py`), which outputs the v2 SVG sheets, `frontend/sheets/sheets-v2-spec.json`, and `frontend/pipeline/v2-spec.js` from one geometry definition, and `tools/parity/run_js_parity.py`, which checks the browser pipeline against Python reference fixtures.

Display fonts on the site load from Google Fonts.

## Local development

### Hosted runtime (Cloudflare Worker)

The Worker serves `frontend/` and exposes the sharing and feedback routes defined in `wrangler.toml`:

```powershell
npx wrangler dev
```

Font sharing and feedback endpoints require the `INKARI_KV` binding and the `FONT_PUBLISH_LIMITER` / `FEEDBACK_LIMITER` rate limiters declared in `wrangler.toml`.

### Python CLI

Install the backend dependencies from `backend/`:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Compile a single sheet photo into `output/<id>.otf` (the temporary upload copy is deleted after compilation):

```powershell
python -m app.cli path\to\sheet.jpg
```

### Python API server

From `backend/`, start the FastAPI server to serve both the local endpoints and `frontend/` from one origin:

```powershell
uvicorn app.main:app --reload
```

### Regenerating v2 guideline sheets

```powershell
python tools/generate_sheets_v2.py
```

This writes the v2 SVG files (`frontend/sheets/inkari-sheet-*-v2.svg`, not currently committed), `frontend/sheets/sheets-v2-spec.json`, and `frontend/pipeline/v2-spec.js`. The served PNG sheets (and the duplicate English, Bengali, and Hindi PNG copies under `frontend/`) must be rasterized and synced separately.

## Tests

Run the browser pipeline and Cloudflare Worker tests with Node's built-in test runner:

```powershell
node --test frontend/pipeline/__tests__/pipeline.test.js frontend/pipeline/__tests__/v2.test.js
node --test cloudflare/__tests__/worker.test.js
```

Run the Python pipeline tests from the repository root:

```powershell
pytest backend/tests
```

The end-to-end v2 test in `frontend/pipeline/__tests__/v2.test.js` runs when `INKARI_V2_RAW_DIR` is set. To compare the pure-JS pipeline against the Python reference fixtures:

```powershell
python tools/parity/run_js_parity.py
```

## Privacy, limits, and routes

Raw handwriting photos stay in browser memory on the hosted site. Data is sent to the Worker only when you click Share link, copy `@font-face`, or submit feedback.

| Route | Method | Behavior |
| --- | --- | --- |
| `/health` | `GET` | Returns runtime status JSON. |
| `/privacy` | `GET` | Returns a summary of processing and retention rules. |
| `/api/fonts` | `POST` | Validates `.ttf`/`.otf` magic bytes (max 500 KB), saves to KV for 30 days, limited to 6 requests per 60s per IP. |
| `/download-font/{id}` | `GET` | Serves a shared font from KV and edge cache (`?inline=true`, `?format=ttf|otf`). |
| `/font/{id}` | `GET` | Redirects to `/#font={id}`. |
| `/api/feedback` | `POST` | Saves feedback JSON (max 16 KB) with a short SHA-256 IP prefix, limited to 5 requests per 60s per IP. |

The local Python server (`backend/app/main.py`) adds chunked ingest capped at 15 MB, a 36 MP / 6,000 px image ceiling, EXIF/IPTC/XMP stripping, sliding-window rate limits (15/60s `/ingest`, 6/60s `/generate`, 5/60s `/api/feedback`), and a cap of 2 concurrent compilations.

For early deletion of a shared font, feedback removal, takedowns, or security reports, email `soumik.workmail@gmail.com`. Only digitize handwriting you wrote or have permission to use.

## Documentation

- [docs/PRD.md](docs/PRD.md): product requirements, script scope, and studio specifications.
- [docs/AGENTS.md](docs/AGENTS.md): contributor and agent instructions for this repository.
- [docs/BRAND.md](docs/BRAND.md): positioning, audience, and editorial tone.
- [docs/inkari-brand-colors.md](docs/inkari-brand-colors.md): color tokens and typography stack.
- [docs/inkari-logo-guidelines.md](docs/inkari-logo-guidelines.md): logo assets, clear space, and favicons.
- [docs/inkari-layout-grid.md](docs/inkari-layout-grid.md): layout grid and modal structure.
- [docs/privacy-policy.md](docs/privacy-policy.md): retention rules and deletion process.
- [docs/SECURITY.md](docs/SECURITY.md): threat model, mitigations, and disclosure policy.

## License

[MIT License](LICENSE).
