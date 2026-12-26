import assert from "node:assert/strict";
import test from "node:test";

import worker from "../worker.js";

function makeMockEnv({ allowRate = true } = {}) {
  const store = new Map();
  return {
    store,
    ASSETS: {
      fetch: async () => new Response("<html>ok</html>", { status: 200, headers: { "Content-Type": "text/html" } }),
    },
    INKARI_KV: {
      put: async (key, body, opts) => {
        const bytes = body instanceof Uint8Array ? body : new TextEncoder().encode(String(body));
        store.set(key, { bytes, opts });
      },
      get: async (key) => {
        const entry = store.get(key);
        if (!entry) return null;
        return entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength);
      },
    },
    FONT_PUBLISH_LIMITER: { limit: async () => ({ success: allowRate }) },
    FEEDBACK_LIMITER: { limit: async () => ({ success: allowRate }) },
  };
}

function makeFakeTtf(size = 64) {
  const bytes = new Uint8Array(size);
  // TrueType sfnt magic tag 0x00010000
  bytes[0] = 0x00; bytes[1] = 0x01; bytes[2] = 0x00; bytes[3] = 0x00;
  return bytes;
}

const originalCaches = globalThis.caches;
test.beforeEach(() => {
  const cacheMap = new Map();
  globalThis.caches = {
    default: {
      match: async (req) => cacheMap.get(req.url)?.clone(),
      put: async (req, res) => { cacheMap.set(req.url, res.clone()); },
    },
  };
});
test.afterEach(() => {
  globalThis.caches = originalCaches;
});

test("health and privacy endpoints include security headers", async () => {
  const env = makeMockEnv();
  const h = await worker.fetch(new Request("https://inkari.org/health"), env, { waitUntil() {} });
  assert.equal(h.status, 200);
  assert.equal(h.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(h.headers.get("X-Frame-Options"), "DENY");
  assert.match(h.headers.get("Content-Security-Policy"), /worker-src 'self'/);

  const p = await worker.fetch(new Request("https://inkari.org/privacy"), env, { waitUntil() {} });
  const body = await p.json();
  assert.equal(body.abuse_and_takedown_contact, "soumik.workmail@gmail.com");
});

test("publish font validates magic bytes and size cap, stores in KV, and serves cached download", async () => {
  const env = makeMockEnv();
  const pending = [];
  const ctx = { waitUntil: (pr) => pending.push(pr) };

  const bad = await worker.fetch(
    new Request("https://inkari.org/api/fonts", { method: "POST", body: new TextEncoder().encode("not a font data!") }),
    env,
    ctx
  );
  assert.equal(bad.status, 400);

  const big = await worker.fetch(
    new Request("https://inkari.org/api/fonts", { method: "POST", body: makeFakeTtf(500 * 1024 + 1) }),
    env,
    ctx
  );
  assert.equal(big.status, 413);

  const ok = await worker.fetch(
    new Request("https://inkari.org/api/fonts", { method: "POST", body: makeFakeTtf(128) }),
    env,
    ctx
  );
  assert.equal(ok.status, 200);
  const { id, format } = await ok.json();
  assert.equal(format, "ttf");
  assert.ok(env.store.has(`fonts/${id}.ttf`));
  assert.equal(env.store.get(`fonts/${id}.ttf`).opts.expirationTtl, 30 * 24 * 3600);

  const badId = await worker.fetch(new Request("https://inkari.org/download-font/not-a-uuid"), env, ctx);
  assert.equal(badId.status, 400);

  const traversalId = await worker.fetch(new Request("https://inkari.org/download-font/%2e%2e%2fpasswd"), env, ctx);
  assert.equal(traversalId.status, 400);

  const dl1 = await worker.fetch(new Request(`https://inkari.org/download-font/${id}?inline=true`), env, ctx);
  assert.equal(dl1.status, 200);
  assert.equal(dl1.headers.get("Content-Type"), "font/ttf");
  await Promise.all(pending);

  // Drop R2 object to verify second read is served from edge Cache API
  env.store.clear();
  const dl2 = await worker.fetch(new Request(`https://inkari.org/download-font/${id}?inline=true`), env, ctx);
  assert.equal(dl2.status, 200);

  const redir = await worker.fetch(new Request(`https://inkari.org/font/${id}`), env, ctx);
  assert.equal(redir.status, 302);
  assert.equal(redir.headers.get("Location"), `https://inkari.org/#font=${id}`);
});

test("feedback writes isolated per-record JSON object and respects rate limit", async () => {
  const env = makeMockEnv({ allowRate: true });
  const res = await worker.fetch(
    new Request("https://inkari.org/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "203.0.113.7" },
      body: JSON.stringify({ category: "bug", message: "Great tool, testing edge storage." }),
    }),
    env,
    { waitUntil() {} }
  );
  assert.equal(res.status, 200);
  const keys = [...env.store.keys()];
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^feedback\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]+\.json$/);
  const saved = JSON.parse(new TextDecoder().decode(env.store.get(keys[0]).bytes));
  assert.match(saved.client_id, /^ip_[0-9a-f]{8}$/);

  const limitedEnv = makeMockEnv({ allowRate: false });
  const blocked = await worker.fetch(
    new Request("https://inkari.org/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "bug", message: "Should be rate limited." }),
    }),
    limitedEnv,
    { waitUntil() {} }
  );
  assert.equal(blocked.status, 429);
});

test("streamed bodies exceeding byte limits are rejected without full buffering", async () => {
  const env = makeMockEnv();
  const oversizedFontStream = new ReadableStream({
    start(controller) {
      controller.enqueue(makeFakeTtf(300 * 1024));
      controller.enqueue(new Uint8Array(250 * 1024));
      controller.close();
    },
  });
  const fontRes = await worker.fetch(
    new Request("https://inkari.org/api/fonts", {
      method: "POST",
      headers: { "Content-Length": "100" }, // spoofed smaller header
      body: oversizedFontStream,
      duplex: "half",
    }),
    env,
    { waitUntil() {} }
  );
  assert.equal(fontRes.status, 413);

  const oversizedFeedback = new Uint8Array(16 * 1024 + 10).fill(0x61);
  const fbRes = await worker.fetch(
    new Request("https://inkari.org/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: oversizedFeedback,
    }),
    env,
    { waitUntil() {} }
  );
  assert.equal(fbRes.status, 413);
});

test("uppercase UUIDs normalize, cache key ignores unknown query params, and redirect sets security headers", async () => {
  const env = makeMockEnv();
  const pending = [];
  const ctx = { waitUntil: (pr) => pending.push(pr) };

  const ok = await worker.fetch(
    new Request("https://inkari.org/api/fonts", { method: "POST", body: makeFakeTtf(128) }),
    env,
    ctx
  );
  const { id } = await ok.json();
  const upper = id.toUpperCase();

  const dl1 = await worker.fetch(
    new Request(`https://inkari.org/download-font/${upper}?inline=true&cb=1`),
    env,
    ctx
  );
  assert.equal(dl1.status, 200);
  await Promise.all(pending);

  // Drop KV to verify second request with a different unknown query param hits the canonical cache key
  env.store.clear();
  const dl2 = await worker.fetch(
    new Request(`https://inkari.org/download-font/${id}?inline=true&cb=2`),
    env,
    ctx
  );
  assert.equal(dl2.status, 200);

  const redir = await worker.fetch(new Request(`https://inkari.org/font/${upper}`), env, ctx);
  assert.equal(redir.status, 302);
  assert.equal(redir.headers.get("Location"), `https://inkari.org/#font=${id}`);
  assert.equal(redir.headers.get("X-Content-Type-Options"), "nosniff");
});
