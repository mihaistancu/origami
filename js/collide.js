// Finds paper that passes through paper.
//
// stacking(): is a flat-folded state possible at all? (no layer may run through a crease)
// Crossings: at one moment in time, how deep does any panel poke through another?
import { ap, sdist, EPS } from './engine.js';

/* ---------- flat states ---------- */
const clipTo = (P, Q) => { // convex polygons, any orientation
  let s = 0; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; s += a[0] * b[1] - b[0] * a[1]; }
  let out = P; for (let i = 0; i < Q.length && out.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], R = []; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9) continue; const d = p => Math.sign(s) * sdist(a, b, p); out.forEach((p, j) => { const q = out[(j + 1) % out.length], x = d(p), y = d(q); if (x >= 0) R.push(p); if ((x > 0 && y < 0) || (x < 0 && y > 0)) { const t = x / (x - y); R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); out = R; }
  return out;
};
const inner = (P, p) => { let s = 0, m = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9) m = Math.min(m, Math.sign(s) * sdist(a, b, p)); } return m; };
const GRAIN = .003;   // a crossing between small triangles is known to about this length
export function stacking(M, k) {
  const F = M.faces, P = F.map(f => f.poly.map(p => ap(f.M[k], p))), z = F.map(f => f.z[k]), bad = [], E = [];
  // panels turned out of the plane by different hinges no longer lie in one stack
  const turned = M.steps.filter(s => s.kind === 'q' && s.k1 <= k).flatMap(s => s.l1.map(l => l.id)), part = F.map(f => turned.filter(id => f.tags.has(id)).join());
  const up = F.map(f => f.M[k][0] * f.M[k][3] - f.M[k][1] * f.M[k][2] > 0);
  for (const e of M.edges) if (e.b && part[e.a.face] === part[e.b.face]) {
    const A = e.a.face, B = e.b.face, a = ap(F[A].M[k], M.V[M.corners[e.a.c0][1]]), b = ap(F[A].M[k], M.V[M.corners[e.a.c1][1]]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3) continue;
    const n = [-(b[1] - a[1]), b[0] - a[0]], l = Math.hypot(...n); E.push({ A, B, a, b, n: [n[0] / l, n[1] / l], folded: up[A] !== up[B] });
  }
  for (const e of E) for (let g = 0; g < F.length; g++) if (g !== e.A && g !== e.B && part[g] === part[e.A]) for (const s of [.2, .5, .8]) {
    const p = [e.a[0] + (e.b[0] - e.a[0]) * s, e.a[1] + (e.b[1] - e.a[1]) * s], r = 2e-3; if (inner(P[g], p) < r) continue;
    const lo = Math.min(z[e.A], z[e.B]), hi = Math.max(z[e.A], z[e.B]);
    if (z[g] > lo && z[g] < hi) { bad.push({ type: e.folded ? 'layer through crease' : 'layer through sheet', f: [e.A, e.B, g], p }); break; }
  }
  // two creases on top of each other may be nested or side by side, not interleaved
  const side = (e, f, p) => inner(P[f], [p[0] + e.n[0] * 1e-3, p[1] + e.n[1] * 1e-3]) > 0;
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
    const e = E[i], h = E[j]; if (new Set([e.A, e.B, h.A, h.B]).size < 4 || Math.abs(sdist(e.a, e.b, h.a)) > 1e-4 || Math.abs(sdist(e.a, e.b, h.b)) > 1e-4) continue;
    const u = [e.n[1], -e.n[0]], T = p => (p[0] - e.a[0]) * u[0] + (p[1] - e.a[1]) * u[1], lo = Math.max(Math.min(T(e.a), T(e.b)), Math.min(T(h.a), T(h.b))), hi = Math.min(Math.max(T(e.a), T(e.b)), Math.max(T(h.a), T(h.b))); if (hi - lo < 4e-3) continue;
    const t = (lo + hi) / 2, p = [e.a[0] + u[0] * t, e.a[1] + u[1] * t], a = side(e, e.A, p), b = side(e, e.B, p), c = side(e, h.A, p), d = side(e, h.B, p), w = (x, y) => Math.sign(z[x] - z[y]);
    let ok = true;
    if (e.folded && h.folded) { if (a === c) { const In = x => z[x] > Math.min(z[e.A], z[e.B]) && z[x] < Math.max(z[e.A], z[e.B]); ok = In(h.A) === In(h.B); } }
    else if (!e.folded && !h.folded) ok = a === c ? w(e.A, h.A) === w(e.B, h.B) : w(e.A, h.B) === w(e.B, h.A);
    else { const [q, r] = e.folded ? [e, h] : [h, e], s = side(e, q.A, p), g = side(e, r.A, p) === s ? r.A : r.B; ok = !(z[g] > Math.min(z[q.A], z[q.B]) && z[g] < Math.max(z[q.A], z[q.B])); }
    if (!ok) bad.push({ type: 'interleaved creases', f: [e.A, e.B, h.A, h.B], p });
  }
  return bad;
}

/* ---------- moving paper ---------- */
const FINE = 0.09, FINEST = 0.04, CLOSE = 0.02, NEAR = 0.15, NEARLY = 0.005;
export class Crossings {
  // size: how finely curling paper is cut into triangles; 0 for the triangles of a stored motion
  constructor(M, size = FINE) {
    this.size = size; const FIT = size;
    this.M = M; const f = [], x = [], y = [], hubs = [], own = new Map(); this.facets = [];
    M.corners.forEach(([i, v]) => { f.push(i); x.push(M.V[v][0]); y.push(M.V[v][1]); });
    M.faces.forEach((F, i) => {
      const n = F.v.length, pts = F.v.map(v => M.V[v]), c = [0, 0]; let tris = []; own.clear(); pts.forEach((p, j) => { own.set(p[0].toFixed(6) + ',' + p[1].toFixed(6), F.start + j); c[0] += p[0] / n; c[1] += p[1] / n; });
      const id = p => { const k = p[0].toFixed(6) + ',' + p[1].toFixed(6); if (!own.has(k)) { own.set(k, f.length); f.push(i); x.push(p[0]); y.push(p[1]); } return own.get(k); };
      const cut = (A, B, C) => { const l = [[A, B], [B, C], [C, A]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1])), m = Math.max(...l); if (m <= FIT) { tris.push([id(A), id(B), id(C)]); return; } const j = l.indexOf(m), [P, Q, R] = j === 0 ? [A, B, C] : j === 1 ? [B, C, A] : [C, A, B], H = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2]; cut(P, H, R); cut(H, Q, R); };
      pts.forEach((p, j) => cut(p, pts[(j + 1) % n], c));
      if (!size) { // stored motions are exact on the fan of triangles around each panel's centre
        const h = f.length; f.push(i); x.push(c[0]); y.push(c[1]); hubs.push(h, F.start); tris = pts.map((_, j) => [F.start + j, F.start + (j + 1) % n, h]);
      }
      const seen = new Map(); for (const t of tris) for (let j = 0; j < 3; j++) { const k = [t[j], t[(j + 1) % 3]].sort((p, q) => p - q).join(); seen.set(k, (seen.get(k) || 0) + 1); }
      const all = [...new Set(tris.flat())]; for (const t of tris) { const r = [0, 1, 2].map(j => seen.get([t[j], t[(j + 1) % 3]].sort((p, q) => p - q).join()) === 1); t.push(...r); } // which sides are on the rim
      this.facets.push({ ring: F.v.map((_, j) => F.start + j), tris, pts: all });
    });
    this.rim = new Uint8Array(f.length); for (const Q of this.facets) for (const t of Q.tris) for (let j = 0; j < 3; j++) if (t[3 + j]) this.rim[t[j]] = this.rim[t[(j + 1) % 3]] = 1;
    const N = f.length, fan = new Array(N * 5).fill(0); for (let j = 0; j < hubs.length; j += 2) { const o = hubs[j] * 5; fan[o] = hubs[j + 1]; fan[o + 1] = hubs[j + 1] + 1; fan[o + 4] = 1; }
    this.set = { n: N, f: Int32Array.from(f), x: Float64Array.from(x), y: Float64Array.from(y), fan };
    this.P = new Float32Array(N * 3); this.L = new Float32Array(N * 3);
  }
  // deepest crossing at time t of step i: { depth, f, g, at } (depth 0 when there is none)
  at(i, t, tol = 0) {
    this.M.eval(i, t, this.set, this.P, this.L); const r = this.scan(tol);
    // in a tight bend, coarse triangles of neighbouring layers cut each other's corners: measure such a contact on a fine mesh
    if (r.depth < NEARLY || this.size !== FINE) return r;
    this.fine = this.fine || new Crossings(this.M, FINEST); return this.fine.at(i, t, tol);
  }
  scan(tol = 0, all = null) {
    const P = this.P, S = this.facets, n = S.length; let best = { depth: 0 };
    for (const Q of S) { // bounding box, plane, flatness
      const b = Q.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const k of Q.pts) for (let d = 0; d < 3; d++) { const v = P[k * 3 + d]; if (v < b[d]) b[d] = v; if (v > b[d + 3]) b[d + 3] = v; }
      const N = [0, 0, 0], r = Q.ring; for (let j = 0; j < r.length; j++) { const a = r[j] * 3, c = r[(j + 1) % r.length] * 3; N[0] += P[a + 1] * P[c + 2] - P[a + 2] * P[c + 1]; N[1] += P[a + 2] * P[c] - P[a] * P[c + 2]; N[2] += P[a] * P[c + 1] - P[a + 1] * P[c]; }
      const l = Math.hypot(...N) || 1; Q.N = N.map(v => v / l); Q.o = [P[r[0] * 3], P[r[0] * 3 + 1], P[r[0] * 3 + 2]]; let off = 0; for (const k of Q.pts) off = Math.max(off, Math.abs(this._side(Q, k))); Q.flat = off < 1e-3; Q.tb = null;
    }
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const A = S[a], B = S[b]; let no = false; for (let d = 0; d < 3; d++) if (A.box[d] > B.box[d + 3] - 1e-5 || B.box[d] > A.box[d + 3] - 1e-5) no = true; if (no) continue;
      const r = A.flat && B.flat ? this._flat(A, B) : this._curved(A, B);
      if (r && r.depth > tol) { if (all) all.push({ ...r, f: a, g: b }); if (r.depth > best.depth) best = { ...r, f: a, g: b }; }
    }
    return best;
  }
  _side(Q, k) { const P = this.P; k *= 3; return (P[k] - Q.o[0]) * Q.N[0] + (P[k + 1] - Q.o[1]) * Q.N[1] + (P[k + 2] - Q.o[2]) * Q.N[2]; }
  _flat(A, B) {
    const P = this.P, sa = A.ring.map(k => this._side(B, k)), sb = B.ring.map(k => this._side(A, k)), T = 1e-4;
    if (!(Math.min(...sa) < -T && Math.max(...sa) > T && Math.min(...sb) < -T && Math.max(...sb) > T)) return null;
    const u = [A.N[1] * B.N[2] - A.N[2] * B.N[1], A.N[2] * B.N[0] - A.N[0] * B.N[2], A.N[0] * B.N[1] - A.N[1] * B.N[0]], l = Math.hypot(...u); if (l < 1e-4) return null;
    const cut = (R, s) => { let lo = 1e9, hi = -1e9, at = null; R.forEach((k, j) => { const m = R[(j + 1) % R.length], x = s[j], y = s[(j + 1) % R.length]; if ((x > 0) !== (y > 0)) { const w = x / (x - y), q = [0, 1, 2].map(d => P[k * 3 + d] + (P[m * 3 + d] - P[k * 3 + d]) * w), t = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / l; if (t < lo) { lo = t; at = q; } hi = Math.max(hi, t); } }); return [lo, hi, at]; };
    const x = cut(A.ring, sa), y = cut(B.ring, sb), lo = Math.max(x[0], y[0]), hi = Math.min(x[1], y[1]); if (hi - lo < 2e-3) return null;
    const pos = x[2].map((v, d) => v + u[d] / l * ((lo + hi) / 2 - x[0]));
    const over = (A, B) => { // the part of A straight above and below B
      const m = Math.abs(B.N[0]) > 0.7 ? 1 : 0, e = [0, 0, 0]; e[m] = 1; const d0 = B.N[m], U = e.map((v, d) => v - B.N[d] * d0), ul = Math.hypot(...U), W = U.map(v => v / ul), V = [B.N[1] * W[2] - B.N[2] * W[1], B.N[2] * W[0] - B.N[0] * W[2], B.N[0] * W[1] - B.N[1] * W[0]];
      const f2 = k => { const r = [P[k * 3] - B.o[0], P[k * 3 + 1] - B.o[1], P[k * 3 + 2] - B.o[2]]; return [r[0] * W[0] + r[1] * W[1] + r[2] * W[2], r[0] * V[0] + r[1] * V[1] + r[2] * V[2]]; };
      const nz = A.N[0] * B.N[0] + A.N[1] * B.N[1] + A.N[2] * B.N[2]; if (Math.abs(nz) < 0.05) return Math.min(Math.max(...A.ring.map(k => this._side(B, k))), -Math.min(...A.ring.map(k => this._side(B, k))));
      const c = clipTo(A.ring.map(f2), B.ring.map(f2)); if (c.length < 3) return 0;
      const a0 = f2(A.ring[0]), h0 = this._side(B, A.ring[0]), gx = -(A.N[0] * W[0] + A.N[1] * W[1] + A.N[2] * W[2]) / nz, gy = -(A.N[0] * V[0] + A.N[1] * V[1] + A.N[2] * V[2]) / nz; let up = 0, dn = 0;
      for (const p of c) { const h = h0 + (p[0] - a0[0]) * gx + (p[1] - a0[1]) * gy; up = Math.max(up, h); dn = Math.max(dn, -h); } return Math.min(up, dn);
    };
    return { depth: Math.min(over(A, B), over(B, A), hi - lo), at: pos };   // the smallest shift that would free them: away from either panel, or along the line where they cross
  }
  _boxes(Q) { if (Q.tb) return Q.tb; const P = this.P, T = Q.tb = new Float32Array(Q.tris.length * 6); Q.tris.forEach((t, j) => { for (let d = 0; d < 3; d++) { const a = P[t[0] * 3 + d], b = P[t[1] * 3 + d], c = P[t[2] * 3 + d]; T[j * 6 + d] = Math.min(a, b, c); T[j * 6 + d + 3] = Math.max(a, b, c); } }); return T; }
  _curved(A, B) {
    const X = this._boxes(A), Y = this._boxes(B), bb = B.box, hits = [], P = this.P; let near = null;
    for (let i = 0; i < A.tris.length; i++) {
      const p = i * 6; if (X[p] > bb[3] || X[p + 1] > bb[4] || X[p + 2] > bb[5] || X[p + 3] < bb[0] || X[p + 4] < bb[1] || X[p + 5] < bb[2]) continue;
      for (let j = 0; j < B.tris.length; j++) { const q = j * 6; if (X[p] > Y[q + 3] || X[p + 3] < Y[q] || X[p + 1] > Y[q + 4] || X[p + 4] < Y[q + 1] || X[p + 2] > Y[q + 5] || X[p + 5] < Y[q + 2]) continue; const c = this._tri(A.tris[i], B.tris[j]); if (c && !this._joint(A, B, c)) hits.push(c); }
    }
    if (!hits.length) return null;
    // around the crossing, how far does each side reach beyond the other?
    let depth = 0, at = hits[0]; const groups = []; for (const h of hits) if (!groups.some(g => Math.hypot(g[0] - h[0], g[1] - h[1], g[2] - h[2]) < NEAR / 2)) groups.push(h);
    for (const g of groups) { let least = Math.max(...hits.filter(h => Math.hypot(g[0] - h[0], g[1] - h[1], g[2] - h[2]) < NEAR * 2).map((h, _, L) => Math.max(...L.map(m => Math.hypot(m[0] - h[0], m[1] - h[1], m[2] - h[2]))))) + GRAIN; for (const [U, V] of [[A, B], [B, A]]) {
      const bx = this._boxes(V), nb = V.tris.filter((t, j) => { for (let d = 0; d < 3; d++) if (bx[j * 6 + d] > g[d] + NEAR * 2 || bx[j * 6 + d + 3] < g[d] - NEAR * 2) return false; return true; }); let up = 0, dn = 0;
      for (const k of U.pts) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; if (Math.hypot(x - g[0], y - g[1], z - g[2]) > NEAR) continue; const s = this._signed(x, y, z, nb); if (s > up) up = s; if (-s > dn) dn = -s; }
      least = Math.min(least, up, dn);
    } if (least > depth) { depth = least; at = g; } }
    return depth ? { depth, at } : null;
  }
  // Signed distance to the nearest point of the patch; 0 where that is the patch's own rim, which has no sides.
  _signed(x, y, z, T) {
    const P = this.P; let best = 1e9, s = 0;
    for (const t of T) {
      const a = t[0] * 3, b = t[1] * 3, c = t[2] * 3, e0 = P[b] - P[a], e1 = P[b + 1] - P[a + 1], e2 = P[b + 2] - P[a + 2], f0 = P[c] - P[a], f1 = P[c + 1] - P[a + 1], f2 = P[c + 2] - P[a + 2], n0 = e1 * f2 - e2 * f1, n1 = e2 * f0 - e0 * f2, n2 = e0 * f1 - e1 * f0, l = Math.hypot(n0, n1, n2); if (l < 1e-9) continue;
      const r0 = x - P[a], r1 = y - P[a + 1], r2 = z - P[a + 2], h = (r0 * n0 + r1 * n1 + r2 * n2) / l; if (Math.abs(h) >= best) continue;
      const ll = l * l, v = ((r1 * f2 - r2 * f1) * n0 + (r2 * f0 - r0 * f2) * n1 + (r0 * f1 - r1 * f0) * n2) / ll, w = ((e1 * r2 - e2 * r1) * n0 + (e2 * r0 - e0 * r2) * n1 + (e0 * r1 - e1 * r0) * n2) / ll;
      if (v >= 0 && w >= 0 && v + w <= 1) { best = Math.abs(h); s = h; continue; }
      for (let j = 0; j < 3; j++) {
        const p = t[j] * 3, q = t[(j + 1) % 3] * 3, d0 = P[q] - P[p], d1 = P[q + 1] - P[p + 1], d2 = P[q + 2] - P[p + 2], o0 = x - P[p], o1 = y - P[p + 1], o2 = z - P[p + 2], m = Math.max(0, Math.min(1, (o0 * d0 + o1 * d1 + o2 * d2) / (d0 * d0 + d1 * d1 + d2 * d2 || 1))), D = Math.hypot(o0 - d0 * m, o1 - d1 * m, o2 - d2 * m);
        if (D < best + 1e-6) { const rim = t[3 + j] || (m === 0 && this.rim[t[j]]) || (m === 1 && this.rim[t[(j + 1) % 3]]); if (rim) { s = 0; best = Math.min(best, D); } else if (D < best - 1e-6) { best = D; s = Math.sign(h) * D; } }
      }
    }
    return s;
  }
  // neighbours on the sheet always meet at the corners they share; that is not a crossing
  _joint(A, B, h) {
    const P = this.P, C = this.M.corners;
    for (const k of A.ring) for (const m of B.ring) if (C[k][1] === C[m][1] && Math.hypot(P[k * 3] - h[0], P[k * 3 + 1] - h[1], P[k * 3 + 2] - h[2]) < 4e-3) return true;
    return false;
  }
  _tri(S, T) { // do two triangles cross? returns a point of the crossing
    const P = this.P, seg = (p, q, T) => {
      p *= 3; q *= 3; const a = T[0] * 3, b = T[1] * 3, c = T[2] * 3, d0 = P[q] - P[p], d1 = P[q + 1] - P[p + 1], d2 = P[q + 2] - P[p + 2], e0 = P[b] - P[a], e1 = P[b + 1] - P[a + 1], e2 = P[b + 2] - P[a + 2], f0 = P[c] - P[a], f1 = P[c + 1] - P[a + 1], f2 = P[c + 2] - P[a + 2];
      const h0 = d1 * f2 - d2 * f1, h1 = d2 * f0 - d0 * f2, h2 = d0 * f1 - d1 * f0, D = e0 * h0 + e1 * h1 + e2 * h2; if (Math.abs(D) < 1e-12) return null;
      const r0 = P[p] - P[a], r1 = P[p + 1] - P[a + 1], r2 = P[p + 2] - P[a + 2], u = (r0 * h0 + r1 * h1 + r2 * h2) / D; if (u < 0 || u > 1) return null;
      const k0 = r1 * e2 - r2 * e1, k1 = r2 * e0 - r0 * e2, k2 = r0 * e1 - r1 * e0, v = (d0 * k0 + d1 * k1 + d2 * k2) / D; if (v < 0 || u + v > 1) return null;
      const t = (f0 * k0 + f1 * k1 + f2 * k2) / D; return t < 0 || t > 1 ? null : [P[p] + d0 * t, P[p + 1] + d1 * t, P[p + 2] + d2 * t];
    };
    for (let j = 0; j < 3; j++) { const r = seg(S[j], S[(j + 1) % 3], T) || seg(T[j], T[(j + 1) % 3], S); if (r) return r; } return null;
  }
}

/* ---------- layers that change places ---------- */
// Two layers close together never cross deeply, not even when one passes right through the other. So every spot of a panel also
// remembers on which side of it each other panel lies: without first moving away from that spot, a panel may never turn up on the other side.
export class Sides {
  constructor(M, size = FINE, least = 2 * EPS, near = .06) {
    this.X = new Crossings(M, size); this.near = near; this.least = least; const set = this.X.set; this.spots = this.X.facets.map((Q, f) => { // a few spots well inside each panel
      const L = Q.tris.map(t => t.slice(0, 3)).sort((a, b) => area(set, b) - area(set, a)), out = []; for (const t of L) { const c = [0, 1].map(d => t.reduce((w, k) => w + (d ? set.y : set.x)[k], 0) / 3); if (out.every(o => Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) > .13)) out.push({ t, c }); if (out.length > 7) break; } return out; });
  }
  start() { this.seen = new Map(); this.frame = 0; }
  // the worst change of places in step i, seen in K + 1 pictures; what a coarse grid shows in a bend is measured again on finer ones
  step(i, K) {
    let worst = null; this.start(); for (let k = 0; k <= K; k++) for (const r of this.next(i, k / K)) if (!worst || r.depth > worst.depth) worst = { ...r, t: k / K };
    const next = { [FINE]: FINEST, [FINEST]: CLOSE }[this.X.size]; if (!worst || !next) return worst; this.fine = this.fine || new Sides(this.X.M, next, this.least, this.near); return this.fine.step(i, K);
  }
  // the next moment of a step: lists panels that came out on the other side of a spot since the last one, with the layers they passed over
  next(i, t) {
    const X = this.X, P = X.P, S = X.facets, n = S.length, R = this.near, out = []; X.M.eval(i, t, X.set, P, X.L); this.frame++;
    for (const Q of S) { const b = Q.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const k of Q.pts) for (let d = 0; d < 3; d++) { const v = P[k * 3 + d]; if (v < b[d]) b[d] = v; if (v > b[d + 3]) b[d + 3] = v; } Q.tb = null; }
    for (let f = 0; f < n; f++) for (let j = 0; j < this.spots[f].length; j++) {
      const [a, b, c] = this.spots[f][j].t.map(k => k * 3), p = [0, 1, 2].map(d => (P[a + d] + P[b + d] + P[c + d]) / 3), e = [0, 1, 2].map(d => P[b + d] - P[a + d]), h = [0, 1, 2].map(d => P[c + d] - P[a + d]); let N = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]]; const l = Math.hypot(...N); if (l < 1e-9) continue; N = N.map(v => v / l);
      for (let g = 0; g < n; g++) { if (g === f) continue; const B = S[g].box; let no = false; for (let d = 0; d < 3; d++) if (p[d] < B[d] - R || p[d] > B[d + 3] + R) no = true; if (no) continue;
        const bx = X._boxes(S[g]), T = S[g].tris; let best = 1e9; for (let q = 0; q < T.length; q++) { const o = q * 6; if (p[0] < bx[o] - R || p[0] > bx[o + 3] + R || p[1] < bx[o + 1] - R || p[1] > bx[o + 4] + R || p[2] < bx[o + 2] - R || p[2] > bx[o + 5] + R) continue; const d = ray(P, T[q], p, N); if (Math.abs(d) < Math.abs(best)) best = d; }
        if (Math.abs(best) > R) continue; const key = (f * 8 + j) * n + g, side = Math.sign(best), far = Math.abs(best); let s = this.seen.get(key); if (!s || this.frame - s.frame > 2) this.seen.set(key, s = { side, far, was: 0 });
        // how far apart the two have been on this side, and on the other side before
        if (s.side !== side) { s.side = side; s.was = s.far; s.far = 0; } s.far = Math.max(s.far, far); s.frame = this.frame;
        if (Math.min(s.was, s.far) > this.least) { out.push({ f, g, at: p, depth: Math.min(s.was, s.far), from: s.was, to: s.far }); } } }
    return out;
  }
}
const area = (s, t) => Math.abs((s.x[t[1]] - s.x[t[0]]) * (s.y[t[2]] - s.y[t[0]]) - (s.y[t[1]] - s.y[t[0]]) * (s.x[t[2]] - s.x[t[0]]));
// how far along the direction N the triangle lies from p; 1e9 if the line misses it or only grazes it
function ray(P, t, p, N) {
  const a = t[0] * 3, b = t[1] * 3, c = t[2] * 3, e0 = P[b] - P[a], e1 = P[b + 1] - P[a + 1], e2 = P[b + 2] - P[a + 2], f0 = P[c] - P[a], f1 = P[c + 1] - P[a + 1], f2 = P[c + 2] - P[a + 2], h0 = N[1] * f2 - N[2] * f1, h1 = N[2] * f0 - N[0] * f2, h2 = N[0] * f1 - N[1] * f0, D = e0 * h0 + e1 * h1 + e2 * h2, l = Math.hypot(e1 * f2 - e2 * f1, e2 * f0 - e0 * f2, e0 * f1 - e1 * f0); if (Math.abs(D) < .5 * l || l < 1e-12) return 1e9;
  const r0 = p[0] - P[a], r1 = p[1] - P[a + 1], r2 = p[2] - P[a + 2], u = (r0 * h0 + r1 * h1 + r2 * h2) / D; if (u < 0 || u > 1) return 1e9; const k0 = r1 * e2 - r2 * e1, k1 = r2 * e0 - r0 * e2, k2 = r0 * e1 - r1 * e0, v = (N[0] * k0 + N[1] * k1 + N[2] * k2) / D; if (v < 0 || u + v > 1) return 1e9; return (f0 * k0 + f1 * k1 + f2 * k2) / D;
}
