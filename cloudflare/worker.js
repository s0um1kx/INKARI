// Unified Cloudflare Worker for INKARI.
// Static assets serve free and unmetered via env.ASSETS.
// Font generation runs in the browser Web Worker; this Worker stores only
// voluntarily shared compiled fonts (~16 KB) and feedback records in Workers KV (no card required).

const MAX_FONT_BYTES = 500 * 1024;
const MAX_FEEDBACK_BYTES = 16 * 1024;
const FONT_CACHE_SECONDS = 30 * 24 * 3600;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; " +
    "img-src 'self' data: blob:; " +
    "media-src 'self' data: blob:; " +
    "font-src 'self' data: blob: https://fonts.gstatic.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "script-src 'self'; " +
    "worker-src 'self'; " +
    "frame-ancestors 'none';",
};

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return withSecurityHeaders(
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...extraHeaders,
      },
    })
  );
}

function detectFontFormat(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return null;
  const tag = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, false);
  // TrueType sfnt (0x00010000 or 'true') or OpenType CFF ('OTTO')
  if (tag === 0x00010000 || tag === 0x74727565) return "ttf";
  if (tag === 0x4f54544f) return "otf";
  return null;
}

function clientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1"
  );
}

async function hashIpPrefix(ip) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  const hex = Array.from(new Uint8Array(digest).slice(0, 4))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `ip_${hex}`;
}

async function checkRateLimit(limiter, key) {
  if (!limiter || typeof limiter.limit !== "function") return true;
  const result = await limiter.limit({ key });
  return Boolean(result && result.success);
}

async function readBodyWithLimit(request, maxBytes) {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return null;
  }
  if (!request.body) {
    const buf = await request.arrayBuffer();
    return buf.byteLength > maxBytes ? null : new Uint8Array(buf);
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function handlePublishFont(request, env) {
  if (!env.INKARI_KV) {
    return jsonResponse({ detail: "Font sharing storage is not configured on this instance." }, 503);
  }
  const ip = clientIp(request);
  if (!(await checkRateLimit(env.FONT_PUBLISH_LIMITER, ip))) {
    return jsonResponse(
      { detail: "Share limit reached. Please wait a minute before publishing another font." },
      429
    );
  }

  const bytes = await readBodyWithLimit(request, MAX_FONT_BYTES);
  if (bytes === null) {
    return jsonResponse({ detail: "Font file exceeds the 500KB sharing limit." }, 413);
  }
  const format = detectFontFormat(bytes);
  if (!format) {
    return jsonResponse({ detail: "Invalid font binary. Only compiled .ttf or .otf fonts are accepted." }, 400);
  }

  const id = crypto.randomUUID();
  const key = `fonts/${id}.${format}`;
  const expiresAt = new Date(Date.now() + FONT_CACHE_SECONDS * 1000).toISOString();

  await env.INKARI_KV.put(key, bytes, {
    expirationTtl: FONT_CACHE_SECONDS,
    metadata: { format, expiresAt },
  });

  const origin = new URL(request.url).origin;
  return jsonResponse({
    id,
    format,
    url: `${origin}/download-font/${id}`,
    shareUrl: `${origin}/#font=${id}`,
    expiresAt,
  });
}

async function handleDownloadFont(request, env, ctx, id) {
  if (!UUID_RE.test(id)) {
    return jsonResponse({ detail: "Invalid font identifier." }, 400);
  }
  const normId = id.toLowerCase();
  if (!env.INKARI_KV) {
    return jsonResponse({ detail: "Font storage is unavailable." }, 503);
  }

  const url = new URL(request.url);
  const inline = url.searchParams.get("inline") === "true";
  const requestedFmt = (url.searchParams.get("format") || "").toLowerCase();
  const normalizedFmt = requestedFmt === "otf" || requestedFmt === "ttf" ? requestedFmt : "";
  const canonicalUrl = new URL(`${url.origin}/download-font/${normId}`);
  if (inline) canonicalUrl.searchParams.set("inline", "true");
  if (normalizedFmt) canonicalUrl.searchParams.set("format", normalizedFmt);
  const cache = caches.default;
  const cacheKey = new Request(canonicalUrl.toString(), { method: "GET" });

  const cached = await cache.match(cacheKey);
  if (cached) return withSecurityHeaders(cached);

  const candidates = normalizedFmt === "otf" ? ["otf", "ttf"] : ["ttf", "otf"];
  let body = null;
  let ext = "ttf";
  for (const candidate of candidates) {
    body = await env.INKARI_KV.get(`fonts/${normId}.${candidate}`, { type: "arrayBuffer" });
    if (body) { ext = candidate; break; }
  }
  if (!body) {
    return withSecurityHeaders(
      new Response("404 Not Found: No font for this id (or it passed the 30-day retention window).", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }

  const headers = new Headers({
    "Content-Type": ext === "otf" ? "font/otf" : "font/ttf",
    "Cache-Control": `public, max-age=${FONT_CACHE_SECONDS}, immutable`,
    "Access-Control-Allow-Origin": "*",
  });
  if (!inline) {
    headers.set("Content-Disposition", `attachment; filename="inkari-${normId}.${ext}"`);
  }

  const response = new Response(body, { status: 200, headers });
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return withSecurityHeaders(response);
}

async function handleFeedback(request, env) {
  const ip = clientIp(request);
  if (!(await checkRateLimit(env.FEEDBACK_LIMITER, ip))) {
    return jsonResponse(
      { detail: "Too many feedback submissions. Please wait a minute before sending another." },
      429
    );
  }

  const rawBody = await readBodyWithLimit(request, MAX_FEEDBACK_BYTES);
  if (rawBody === null) {
    return jsonResponse({ detail: "Feedback payload exceeds the 16KB limit." }, 413);
  }

  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return jsonResponse({ detail: "Invalid JSON payload." }, 400);
  }

  const category = typeof payload?.category === "string" ? payload.category.trim().slice(0, 50) : "";
  const message = typeof payload?.message === "string" ? payload.message.trim() : "";
  if (!category || message.length < 3 || message.length > 2000) {
    return jsonResponse({ detail: "Feedback requires a category and a message between 3 and 2000 characters." }, 400);
  }

  const record = {
    timestamp: new Date().toISOString(),
    client_id: await hashIpPrefix(ip),
    category,
    message,
    contact: typeof payload.contact === "string" ? payload.contact.trim().slice(0, 150) || null : null,
    script: typeof payload.script === "string" ? payload.script.trim().slice(0, 10) || null : null,
    upload_id: typeof payload.upload_id === "string" ? payload.upload_id.trim().slice(0, 50) || null : null,
    error_context:
      typeof payload.error_context === "string" ? payload.error_context.trim().slice(0, 1000) || null : null,
  };

  if (!env.INKARI_KV) {
    return jsonResponse({ detail: "Feedback storage is not configured on this instance." }, 503);
  }

  const day = record.timestamp.slice(0, 10);
  const key = `feedback/${day}/${crypto.randomUUID()}.json`;
  await env.INKARI_KV.put(key, JSON.stringify(record));

  return jsonResponse({ status: "ok", message: "Feedback submitted successfully. Thank you!" });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/health" && request.method === "GET") {
      return jsonResponse({ status: "ok", runtime: "cloudflare-worker" });
    }

    if (pathname === "/privacy" && request.method === "GET") {
      return jsonResponse({
        product: "INKARI",
        processing: "On-device in your browser. Raw photos never leave your device.",
        model_training: "Never. Your handwriting is not used to train AI models.",
        identity: "No accounts, tracking cookies, or analytics.",
        retention: {
          raw_photo: "Never uploaded to our servers.",
          shared_font: "Saved in Cloudflare Workers KV for 30 days only when you click Share link or Copy @font-face, then deleted automatically.",
          feedback: "Saved without photos or raw IP addresses (short IP hash only) until cleared.",
        },
        abuse_and_takedown_contact: "soumik.workmail@gmail.com",
      });
    }

    if (pathname === "/robots.txt" && request.method === "GET") {
      return withSecurityHeaders(
        new Response("User-agent: *\nAllow: /\n", {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      );
    }

    if (pathname === "/api/fonts" && request.method === "POST") {
      return handlePublishFont(request, env);
    }

    if (pathname.startsWith("/download-font/") && request.method === "GET") {
      const id = pathname.slice("/download-font/".length);
      return handleDownloadFont(request, env, ctx, id);
    }

    if (pathname.startsWith("/font/") && request.method === "GET") {
      const id = pathname.slice("/font/".length);
      if (!UUID_RE.test(id)) {
        return jsonResponse({ detail: "Invalid font identifier." }, 400);
      }
      return withSecurityHeaders(Response.redirect(`${url.origin}/#font=${id.toLowerCase()}`, 302));
    }

    if (pathname === "/api/feedback" && request.method === "POST") {
      return handleFeedback(request, env);
    }

    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes);
  },
};
