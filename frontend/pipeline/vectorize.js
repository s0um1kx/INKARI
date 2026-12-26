// Pure-JS MIT boundary contour tracer for binary ink glyphs (0 = ink, 255 = paper).
// Produces closed loops with consistent winding so TrueType outer shapes and holes fill cleanly.

function signedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area * 0.5;
}

function pointToSegmentDistSq(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  const px = a[0] + t * dx;
  const py = a[1] + t * dy;
  return (p[0] - px) ** 2 + (p[1] - py) ** 2;
}

function simplifyClosedLoop(pts, tol = 0.65) {
  if (pts.length <= 4) return pts;
  const tolSq = tol * tol;

  // Split closed polygon at the two farthest vertices for stable simplification
  let iA = 0;
  let iB = 0;
  let maxD = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > maxD) { maxD = d; iB = i; }
  }

  function rdp(slice) {
    if (slice.length <= 2) return slice;
    const stack = [[0, slice.length - 1]];
    const keep = new Uint8Array(slice.length);
    keep[0] = 1;
    keep[slice.length - 1] = 1;
    while (stack.length > 0) {
      const [s, e] = stack.pop();
      let worst = -1;
      let idx = -1;
      for (let i = s + 1; i < e; i++) {
        const d = pointToSegmentDistSq(slice[i], slice[s], slice[e]);
        if (d > worst) { worst = d; idx = i; }
      }
      if (worst > tolSq && idx !== -1) {
        keep[idx] = 1;
        stack.push([s, idx], [idx, e]);
      }
    }
    const out = [];
    for (let i = 0; i < slice.length; i++) {
      if (keep[i]) out.push(slice[i]);
    }
    return out;
  }

  const firstHalf = pts.slice(iA, iB + 1);
  const secondHalf = [...pts.slice(iB), pts[0]];
  const s1 = rdp(firstHalf);
  const s2 = rdp(secondHalf);
  const merged = [...s1.slice(0, -1), ...s2.slice(0, -1)];
  return merged.length >= 3 ? merged : pts.slice(0, 3);
}

function smoothClosedLoop(pts, cornerCos = -0.35, passes = 2) {
  // Alternating Taubin smoothing (+lambda / -mu) removes staircase wobble while preserving area and corners.
  const weights = [0.5, -0.53];
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    for (const w of weights) {
      const n = cur.length;
      if (n < 5) return cur;
      const next = new Array(n);
      for (let i = 0; i < n; i++) {
        const prev = cur[(i - 1 + n) % n];
        const curr = cur[i];
        const nxt = cur[(i + 1) % n];
        const v1x = curr[0] - prev[0];
        const v1y = curr[1] - prev[1];
        const v2x = nxt[0] - curr[0];
        const v2y = nxt[1] - curr[1];
        const l1 = Math.hypot(v1x, v1y);
        const l2 = Math.hypot(v2x, v2y);
        if (l1 < 1e-6 || l2 < 1e-6 || (v1x * v2x + v1y * v2y) / (l1 * l2) < cornerCos) {
          next[i] = curr;
        } else {
          const avgX = (prev[0] + nxt[0]) * 0.5;
          const avgY = (prev[1] + nxt[1]) * 0.5;
          next[i] = [curr[0] + w * (avgX - curr[0]), curr[1] + w * (avgY - curr[1])];
        }
      }
      cur = next;
    }
  }
  return cur;
}

function polygonToQuadraticContour(pts, cornerCos = -0.38) {
  // Emit smooth quadratic Beziers while preserving sharp corners (ink strokes & serifs)
  const n = pts.length;
  if (n < 3) return null;

  const isCorner = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-6 || l2 < 1e-6) {
      isCorner[i] = 1;
    } else {
      const cosAngle = (v1x * v2x + v1y * v2y) / (l1 * l2);
      if (cosAngle < cornerCos) isCorner[i] = 1;
    }
  }

  const startMid = isCorner[0]
    ? pts[0]
    : [(pts[n - 1][0] + pts[0][0]) * 0.5, (pts[n - 1][1] + pts[0][1]) * 0.5];
  const segments = [];
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const mid = [(curr[0] + next[0]) * 0.5, (curr[1] + next[1]) * 0.5];
    if (isCorner[i]) {
      segments.push({ type: "line", x: curr[0], y: curr[1] });
      if (!isCorner[(i + 1) % n]) {
        segments.push({ type: "line", x: mid[0], y: mid[1] });
      }
    } else {
      const end = isCorner[(i + 1) % n] ? next : mid;
      segments.push({ type: "quad", cx: curr[0], cy: curr[1], x: end[0], y: end[1] });
    }
  }
  return { start: startMid, segments };
}

export function traceGlyph(crop, { turdSize = 2, simplifyTol = 0.65 } = {}) {
  const { width: w, height: h, data } = crop;
  const isInk = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[y * w + x] < 128;

  // Directed boundary edges around ink pixels so ink always sits on the RIGHT side in image Y-down coords.
  // Outer ink contours trace clockwise in Y-down (positive signed area) -> CCW in font Y-up.
  // Holes trace counter-clockwise in Y-down (negative signed area) -> CW in font Y-up.
  const stride = w + 1;
  const adj = new Map();
  const addEdge = (x0, y0, x1, y1) => {
    const k0 = y0 * stride + x0;
    const k1 = y1 * stride + x1;
    let list = adj.get(k0);
    if (!list) { list = []; adj.set(k0, list); }
    list.push({ to: k1, x0, y0, x1, y1, used: false });
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isInk(x, y)) continue;
      if (!isInk(x, y - 1)) addEdge(x, y, x + 1, y);         // top
      if (!isInk(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1); // right
      if (!isInk(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1); // bottom
      if (!isInk(x - 1, y)) addEdge(x, y + 1, x, y);         // left
    }
  }

  const loops = [];
  for (const edges of adj.values()) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;
      const pts = [];
      let cur = startEdge;
      let safety = w * h * 4 + 16;
      while (cur && !cur.used && safety-- > 0) {
        cur.used = true;
        pts.push([cur.x0, cur.y0]);
        const nextList = adj.get(cur.to);
        if (!nextList) break;
        const dx = cur.x1 - cur.x0;
        const dy = cur.y1 - cur.y0;
        // Prefer turning right at saddle vertices to keep diagonal strokes separated consistently
        const rx = -dy;
        const ry = dx;
        let pick = null;
        let bestRank = 99;
        for (const cand of nextList) {
          if (cand.used) continue;
          const cdx = cand.x1 - cand.x0;
          const cdy = cand.y1 - cand.y0;
          let rank = 2;
          if (cdx === rx && cdy === ry) rank = 0;        // right turn
          else if (cdx === dx && cdy === dy) rank = 1;   // straight
          else if (cdx === -rx && cdy === -ry) rank = 2; // left turn
          else rank = 3;
          if (rank < bestRank) { bestRank = rank; pick = cand; }
        }
        cur = pick;
      }

      if (pts.length < 4) continue;
      const area = Math.abs(signedArea(pts));
      if (area <= turdSize) continue;

      // Remove collinear staircase pixels before Douglas-Peucker simplification
      const compact = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[(i - 1 + pts.length) % pts.length];
        const c = pts[i];
        const n = pts[(i + 1) % pts.length];
        if ((c[0] - p[0]) * (n[1] - c[1]) !== (c[1] - p[1]) * (n[0] - c[0])) {
          compact.push(c);
        }
      }
      if (compact.length < 3) continue;
      const smoothed = smoothClosedLoop(compact, -0.35, 2);
      const simplified = simplifyClosedLoop(smoothed, simplifyTol);
      const contour = polygonToQuadraticContour(simplified);
      if (contour) loops.push(contour);
    }
  }

  return loops;
}
