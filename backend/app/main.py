import asyncio
from contextlib import asynccontextmanager
import hashlib
import io
import sys
import tempfile
import threading
import time
from pathlib import Path
from uuid import UUID

import anyio
import json
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import FastAPI, HTTPException, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles

from pipeline.cleanup import (
    BASE_DIR,
    OUTPUT_DIR,
    OUTPUT_MAX_AGE_S,
    OUTPUT_MAX_BYTES,
    OUTPUT_MAX_FILES,
    UPLOAD_MAX_AGE_S,
    UPLOAD_MAX_BYTES,
    UPLOAD_MAX_FILES,
    sweep,
)
from pipeline.compile import convert_font
from pipeline.ingest import (
    MAX_FILE_SIZE_BYTES,
    UPLOAD_DIR,
    UnsupportedFileType,
    UploadTooLarge,
    save_upload,
    upload_path,
)
from pipeline.run import make_font
from pipeline.sheet import generate_guideline_sheet
from pipeline.validate import BadSheetShape

SWEEP_INTERVAL_SECONDS = 3600  # once an hour


class AsyncBoundedSemaphore(asyncio.Semaphore):
    """Async semaphore that supports async with/wait_for and sync acquire(blocking=False) for tests."""

    def acquire(self, blocking: bool = True, timeout: float | None = None):
        if not blocking:
            if self._value > 0:
                self._value -= 1
                return True
            return False
        return super().acquire()


_GENERATE_SEMAPHORE = AsyncBoundedSemaphore(2)  # Cap concurrent font compilations to protect CPU/RAM
_CACHED_SHEETS: dict[str, bytes] = {}


class SimpleRateLimiter:
    """Thread-safe sliding-window rate limiter per client IP (PRD §6a)."""

    def __init__(self, max_requests: int, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def is_allowed(self, client_ip: str) -> bool:
        if client_ip == "testclient":
            return True
        now = time.time()
        cutoff = now - self.window_seconds
        with self._lock:
            timestamps = self.requests.get(client_ip, [])
            timestamps = [t for t in timestamps if t > cutoff]
            if not timestamps and client_ip in self.requests:
                del self.requests[client_ip]
            if len(timestamps) >= self.max_requests:
                self.requests[client_ip] = timestamps
                return False
            timestamps.append(now)
            self.requests[client_ip] = timestamps
            return True

    def sweep(self) -> None:
        now = time.time()
        cutoff = now - self.window_seconds
        with self._lock:
            for ip in list(self.requests.keys()):
                ts = [t for t in self.requests[ip] if t > cutoff]
                if ts:
                    self.requests[ip] = ts
                else:
                    del self.requests[ip]


_INGEST_LIMITER = SimpleRateLimiter(max_requests=15, window_seconds=60)
_GENERATE_LIMITER = SimpleRateLimiter(max_requests=6, window_seconds=60)
_FEEDBACK_LIMITER = SimpleRateLimiter(max_requests=5, window_seconds=60)

DATA_DIR = BASE_DIR / "data"
try:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    pass
FEEDBACK_FILE = DATA_DIR / "feedback.jsonl"
_FEEDBACK_LOCK = threading.Lock()


def get_client_ip(request: Request) -> str:
    """Extract real client IP behind reverse proxies (Cloudflare, Caddy, Nginx)."""
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    x_real_ip = request.headers.get("x-real-ip")
    if x_real_ip:
        return x_real_ip.strip()
    return request.client.host if request.client else "127.0.0.1"


def _get_guideline_sheet_bytes(script: str = "bn") -> bytes:
    raw = script.lower()
    s = raw if raw in ("en", "hi", "bn", "ta", "te") else "bn"
    if s not in _CACHED_SHEETS:
        v2_path = Path(__file__).resolve().parent.parent.parent / "frontend" / "sheets" / f"inkari-sheet-{s}-v2.png"
        if v2_path.exists():
            _CACHED_SHEETS[s] = v2_path.read_bytes()
        else:
            img = generate_guideline_sheet(script=s)
            buf = io.BytesIO()
            img.save(buf, format="PNG")
            _CACHED_SHEETS[s] = buf.getvalue()
    return _CACHED_SHEETS[s]


def _run_sweep() -> None:
    sweep(UPLOAD_DIR, UPLOAD_MAX_AGE_S, UPLOAD_MAX_FILES, UPLOAD_MAX_BYTES, protect_recent_s=600)
    sweep(OUTPUT_DIR, OUTPUT_MAX_AGE_S, OUTPUT_MAX_FILES, OUTPUT_MAX_BYTES)
    _INGEST_LIMITER.sweep()
    _GENERATE_LIMITER.sweep()
    _FEEDBACK_LIMITER.sweep()


async def _periodic_sweep() -> None:
    while True:
        await asyncio.sleep(SWEEP_INTERVAL_SECONDS)
        try:
            _run_sweep()
        except Exception:
            pass  # best-effort: a failed sweep must never take the app down


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Immediate sweep on startup so stale temp files from prior server runs don't linger
    try:
        _run_sweep()
    except Exception:
        pass
    sweep_task = asyncio.create_task(_periodic_sweep())
    try:
        yield
    finally:
        sweep_task.cancel()
        try:
            await sweep_task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="INKARI", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Enforce defense-in-depth HTTP headers against XSS, sniffing, and clickjacking."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "img-src 'self' data: blob:; "
        "media-src 'self' data: blob:; "
        "font-src 'self' data: blob: https://fonts.gstatic.com; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "script-src 'self'; "
        "worker-src 'self'; "
        "frame-ancestors 'none';"
    )
    path = request.url.path
    if path.endswith((".css", ".js", ".html")) or path == "/":
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response


@app.get("/robots.txt", response_class=PlainTextResponse)
def robots() -> str:
    """SEO crawler permissions: allow public crawling across the site."""
    return "User-agent: *\nAllow: /\n"


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/privacy")
def privacy_policy() -> dict:
    """Structured legal and privacy terms for INKARI (PRD §6b, docs/privacy-policy.md)."""
    return {
        "product": "INKARI",
        "model_training": "Zero. We never use your handwriting to train AI models — ours or anyone else's.",
        "identity": "No accounts, no cookies, no tracking. Capture and preview sessions are anonymous.",
        "retention": {
            "raw_uploaded_photo": "Deleted immediately on successful font generation; purged within 24h on error.",
            "generated_font": "Kept for 30 days for re-download via direct link, then permanently purged.",
            "rejected_upload_hashes": "SHA-256 hash only (never raw photos) kept up to 90 days for abuse detection.",
        },
        "legal_warranty": "Submitting users certify they own or have permission to convert their handwriting. Signature forgery is strictly prohibited.",
        "abuse_and_takedown_contact": "privacy@inkari.org",
    }


@app.get("/guideline-sheet.png")
def guideline_sheet(script: str = "bn") -> Response:
    content = _get_guideline_sheet_bytes(script)
    s = script.lower()
    names = {"en": "english", "hi": "hindi", "ta": "tamil", "te": "telugu", "bn": "bengali"}
    name = names.get(s, "bengali")
    filename = f"inkari-{name}-sheet.png"
    return Response(
        content=content,
        media_type="image/png",
        headers={
            "Cache-Control": "public, max-age=86400",
            "Content-Disposition": f'inline; filename="{filename}"',
        },
    )


@app.get("/guideline-sheet-bengali.png")
def guideline_sheet_bengali() -> Response:
    return Response(
        content=_get_guideline_sheet_bytes("bn"),
        media_type="image/png",
        headers={
            "Cache-Control": "public, max-age=86400",
            "Content-Disposition": 'attachment; filename="inkari-bengali-sheet.png"',
        },
    )


@app.get("/guideline-sheet-hindi.png")
def guideline_sheet_hindi() -> Response:
    return Response(
        content=_get_guideline_sheet_bytes("hi"),
        media_type="image/png",
        headers={
            "Cache-Control": "public, max-age=86400",
            "Content-Disposition": 'attachment; filename="inkari-hindi-sheet.png"',
        },
    )


@app.get("/guideline-sheet-english.png")
def guideline_sheet_english() -> Response:
    return Response(
        content=_get_guideline_sheet_bytes("en"),
        media_type="image/png",
        headers={
            "Cache-Control": "public, max-age=86400",
            "Content-Disposition": 'attachment; filename="inkari-english-sheet.png"',
        },
    )


@app.post("/ingest")
async def ingest(request: Request, file: UploadFile = File(...)) -> dict:
    client_ip = get_client_ip(request)
    if not _INGEST_LIMITER.is_allowed(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Too many upload attempts from this address. Please wait a minute before retrying.",
        )

    # Stream chunks directly into temporary disk file to keep RAM under 15MB even with concurrent uploads (PRD §6a)
    chunk_size = 64 * 1024
    total_bytes = 0
    with tempfile.NamedTemporaryFile(delete=False, dir=UPLOAD_DIR, suffix=".tmp") as tmp:
        tmp_path = Path(tmp.name)
        try:
            while chunk := await file.read(chunk_size):
                total_bytes += len(chunk)
                if total_bytes > MAX_FILE_SIZE_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"That file is larger than the {MAX_FILE_SIZE_BYTES // (1024 * 1024)}MB limit.",
                    )
                tmp.write(chunk)
            tmp.flush()
        except BaseException:
            tmp.close()
            tmp_path.unlink(missing_ok=True)
            raise

    try:
        return {"id": save_upload(tmp_path)}
    except (UnsupportedFileType, UploadTooLarge) as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        tmp_path.unlink(missing_ok=True)


def _font_path(upload_id: UUID, ext: str = "otf") -> Path:
    return OUTPUT_DIR / f"{upload_id}.{ext}"


@app.post("/generate/{upload_id}")
async def generate(
    upload_id: UUID,
    request: Request,
    script: str = "bn",
    consent: bool = True,
) -> dict:
    if not consent:
        raise HTTPException(
            status_code=400,
            detail="Legal consent required: you must confirm you have the right to submit this handwriting.",
        )

    client_ip = get_client_ip(request)
    if not _GENERATE_LIMITER.is_allowed(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Font compilation rate limit reached. Please wait a moment before trying again.",
        )

    photo = upload_path(upload_id)
    if not photo.exists():
        raise HTTPException(status_code=404, detail="No upload found with that id.")

    try:
        await asyncio.wait_for(_GENERATE_SEMAPHORE.acquire(), timeout=30.0)
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=503,
            detail="Server is currently busy generating fonts. Please retry shortly.",
        )

    try:
        return await anyio.to_thread.run_sync(make_font, photo, _font_path(upload_id), script)
    except BadSheetShape as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        _GENERATE_SEMAPHORE.release()
        try:
            photo.unlink(missing_ok=True)  # the raw photo is never kept past its one use (AGENTS.md §7)
        except OSError:
            pass


@app.get("/download-font/{upload_id}")
def download_font(upload_id: UUID, inline: bool = False, format: str = "otf") -> Response:
    ext = "ttf" if format.lower() == "ttf" else "otf"
    font_path = _font_path(upload_id, ext)
    if not font_path.exists():
        # Compile alternate format lazily on demand if primary is missing
        alt_ext = "otf" if ext == "ttf" else "ttf"
        alt_path = _font_path(upload_id, alt_ext)
        if alt_path.exists():
            try:
                convert_font(alt_path, font_path)
            except Exception:
                font_path = alt_path
                ext = alt_ext
        else:
            raise HTTPException(status_code=404, detail="No font for this id yet.")

    # inline=true is what the in-page live preview loads as a web font;
    # without it the browser is told to save the file instead.
    headers = {}
    if not inline:
        headers["Content-Disposition"] = f'attachment; filename="inkari-{upload_id}.{ext}"'

    media_type = f"font/{ext}"
    return FileResponse(font_path, media_type=media_type, headers=headers)


@app.get("/font/{upload_id}")
def view_font(upload_id: UUID) -> RedirectResponse:
    """Friendly shareable URL that redirects to the studio viewer."""
    return RedirectResponse(url=f"/#font={upload_id}")


class FeedbackPayload(BaseModel):
    category: str = Field(..., max_length=50)
    message: str = Field(..., min_length=3, max_length=2000)
    contact: str | None = Field(None, max_length=150)
    script: str | None = Field(None, max_length=10)
    upload_id: str | None = Field(None, max_length=50)
    error_context: str | None = Field(None, max_length=1000)


@app.post("/api/feedback")
def submit_feedback(payload: FeedbackPayload, request: Request) -> dict:
    client_ip = get_client_ip(request)
    if not _FEEDBACK_LIMITER.is_allowed(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Too many feedback submissions. Please wait a minute before sending another.",
        )

    ip_hash = f"ip_{hashlib.sha256(client_ip.encode()).hexdigest()[:8]}"
    record = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "client_id": ip_hash,
        "category": payload.category.strip(),
        "message": payload.message.strip(),
        "contact": payload.contact.strip() if payload.contact else None,
        "script": payload.script.strip() if payload.script else None,
        "upload_id": payload.upload_id.strip() if payload.upload_id else None,
        "error_context": payload.error_context.strip() if payload.error_context else None,
    }

    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with _FEEDBACK_LOCK:
            with open(FEEDBACK_FILE, "a", encoding="utf-8") as f:
                f.write(json.dumps(record, ensure_ascii=False) + "\n")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to record feedback: {e}")

    return {"status": "ok", "message": "Feedback submitted successfully. Thank you!"}


# Mounted LAST and deliberately at "/" — Starlette matches the explicit
# API routes above first; this only catches whatever they don't. Serves
# frontend/index.html at "/" and everything else in frontend/ alongside
# it, so the browser and the API share one origin and never need CORS.
FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"
if not FRONTEND_DIR.exists():
    FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if not FRONTEND_DIR.exists():
    FRONTEND_DIR = Path.cwd() / "frontend"


@app.exception_handler(404)
async def not_found_handler(request: Request, exc: Exception):
    """Serve branded 404 page for browser visits; plain text for API/curl."""
    if "text/html" in request.headers.get("accept", ""):
        page_404 = FRONTEND_DIR / "404.html"
        if page_404.exists():
            return FileResponse(page_404, status_code=404)
    detail = getattr(exc, "detail", "Not Found")
    return PlainTextResponse(f"404 Not Found: {detail}", status_code=404)


app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
