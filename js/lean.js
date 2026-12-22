// Segments that lean on each other like roof tiles.
//
// In a stack that lies level, a panel is as high as the panels below it are thick, counted along every chain of panels that lie on each
// other. A point that has been crimped twenty times makes a very long chain, though only a few layers of paper lie at any one spot. Real
// paper does not climb like stairs there: each segment rests on the one before with one end and comes down again with the other. So after a
// crimp every segment is a stiff tile, free to lean a little. All tiles are pressed towards the middle of the stack at once, and none
// may pass into another: what comes out is where they lie, just as for real tiles.
import { ap, polysOverlap } from './engine.js';

const crs = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const WIDE = .1, ROUNDS = 4000, NEAR = .02;   // a tile smaller than WIDE leans no more easily than one of this size; NEAR: how exact, in layers

// The part that two convex pieces share: its corners
function shared(P, Q) {
  const s = Math.sign(Q.reduce((a, p, i) => { const q = Q[(i + 1) % Q.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)); let R = P;
  for (let i = 0; i < Q.length && R.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], out = []; let p = R[R.length - 1], u = crs(a, b, p) * s; for (const q of R) { const v = crs(a, b, q) * s; if (u >= 0 !== v >= 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } if (v >= 0) out.push(q); p = q; u = v; } R = out; }
  return R;
}
const invert = ([a, b, c, d, e, f]) => { // of the symmetric matrix [[a, b, c], [b, d, e], [c, e, f]]
  const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, D = a * A + b * B + c * C; return [A / D, B / D, C / D, (a * f - c * c) / D, (b * c - a * e) / D, (a * d - b * b) / D]; };

// Works out how the tiles lean in all states from the first crimp on, if only crimps and turns of the whole piece follow.
export function lean(M) {
  const F = M.faces, last = M.steps.length - 1, crimped = s => !!s.motion && s.motion.type === 'crimp', fits = s => crimped(s) || s.kind === 'flat' && s.whole || s.kind === 'q' || s.kind === 'hold';
  let from = last + 1; while (from > 0 && fits(M.steps[from - 1])) from--; while (from <= last && !crimped(M.steps[from])) from++; if (from > last) return;
  for (const f of F) f.lean = [];
  const ids = [], known = new Map(); M.leaning = [];
  for (let i = from; i <= last; i++) {
    const s = M.steps[i], { k0, k1 } = s; if (k1 === k0) continue;
    if (s.kind === 'q') { for (const f of F) f.lean[k1] = f.lean[k0]; continue; }   // a wing is raised: every tile rests as before
    if (s.kind !== 'rigid') { // turned as one piece: every tile turns along
      const { d, ang, spin } = s.moves[0], c = Math.cos(ang), n = Math.sin(ang); for (const f of F) { const [a, b, h] = f.lean[k0]; f.lean[k1] = spin ? [a * c - b * n, a * n + b * c, h] : Math.abs(d[1]) > .5 ? [a, -b, -h] : [-a, b, -h]; } continue; }
    const { id, half, of, under, ends } = s.motion, k = k1, P = F.map(f => f.poly.map(p => ap(f.M[k], p))), top = F.map(f => (f.tags.has(half) ? 1 : 0) !== under); ends.forEach((_, q) => ids.push(`${id}T${q}`, `${id}W${q}`));
    // what was folded over before the first crimp lies above or below the middle as it lies now, whichever half it came from; paper beside the bent point (of) has no say
    { const S = F.map((_, j) => j).filter(j => !ids.some(t => F[j].tags.has(t))).sort((a, b) => F[a].z[k] - F[b].z[k]); let at = 0, score = 0, best = -1; const strip = j => !of || F[j].tags.has(of), all = S.filter(j => strip(j) && top[j]).length; let low = 0, high = all; for (let q = 0; q <= S.length; q++) { score = low + high; if (score > best) { best = score; at = q; } if (q < S.length && strip(S[q])) { if (top[S[q]]) high--; else low++; } } S.forEach((j, q) => { top[j] = q >= at; }); }
    const name = F.map((f, j) => (top[j] ? '+' : '-') + ids.filter(t => f.tags.has(t)).join());
    for (const up of [true, false]) {
      // the tiles, and how the layers lie in each, counted from its inner side
      const g = up ? 1 : -1, tiles = new Map(), n = new Map(), on = F.map((_, j) => j).filter(j => top[j] === up).sort((a, b) => (F[a].z[k] - F[b].z[k]) * g); for (const j of on) { if (!tiles.has(name[j])) tiles.set(name[j], []); tiles.get(name[j]).push(j); }
      for (const L of tiles.values()) { let start = 0; while (start < L.length) { let end = start; while (end < L.length && F[L[end]].z[k] === F[L[start]].z[k]) end++; let h = 0; for (let a = start; a < end; a++) for (let b = 0; b < start; b++) if (n.get(L[b]) >= h && polysOverlap(P[L[a]], P[L[b]])) h = n.get(L[b]) + 1; for (let a = start; a < end; a++) n.set(L[a], h); start = end; } }
      const T = [...tiles.entries()].map(([name, L]) => {
        const all = L.flatMap(j => P[j]), c = [0, 1].map(d => all.reduce((s, p) => s + p[d], 0) / all.length), size = Math.max(...all.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))), wide = Math.max(1, WIDE / size), Q = [0, 0, 0, 0, 0, 1e-9];
        for (const p of all) { const x = (p[0] - c[0]) * wide, y = (p[1] - c[1]) * wide; Q[0] += x * x; Q[1] += x * y; Q[2] += x; Q[3] += y * y; Q[4] += y; Q[5]++; } const w = all.length / 1; return { name, L, c, x: [0, 0, 0], I: invert(Q.map(v => v / w)) }; }), C = [];
      const need = (A, B, p, d) => { const row = t => { if (!t) return null; const x = p[0] - t.c[0], y = p[1] - t.c[1], I = t.I; return { t, j: [x, y, 1], v: [I[0] * x + I[1] * y + I[2], I[1] * x + I[3] * y + I[4], I[2] * x + I[4] * y + I[5]] }; }, a = row(A), b = row(B), w = r => r ? r.j[0] * r.v[0] + r.j[1] * r.v[1] + r.v[2] : 0; C.push({ a, b, d, w: w(a) + w(b), l: 0, p }); };
      for (const t of T) { const seen = new Set(); for (const j of t.L) for (const p of P[j]) { const key = p.map(x => x.toFixed(4)).join(); if (!seen.has(key)) { seen.add(key); need(t, null, p, .5); } } }
      for (let a = 0; a < T.length; a++) for (let b = a + 1; b < T.length; b++) { const most = new Map(); for (const i of T[a].L) for (const j of T[b].L) if (polysOverlap(P[i], P[j])) { const out = (F[i].z[k] - F[j].z[k]) * g > 0 ? 1 : -1, d = 1 + (n.get(j) - n.get(i)) * out; for (const p of shared(P[i], P[j])) { const key = out + p.map(x => x.toFixed(3)).join(); if (!most.has(key) || most.get(key)[3] < d) most.set(key, [out, p, 0, d]); } } for (const [out, p, , d] of most.values()) out > 0 ? need(T[a], T[b], p, d) : need(T[b], T[a], p, d); }
      let far = 0, round = 0; for (; round < ROUNDS; round++) { far = 0;
        for (const c of C) { const { a, b } = c, X = a.t.x, Y = b && b.t.x, h = X[0] * a.j[0] + X[1] * a.j[1] + X[2] - (Y ? Y[0] * b.j[0] + Y[1] * b.j[1] + Y[2] : 0), e = c.d - h; if (e > far) far = e; const l = Math.max(0, c.l + 1.4 * e / c.w), q = l - c.l; if (!q) continue; c.l = l; for (let d = 0; d < 3; d++) { X[d] += a.v[d] * q; if (Y) Y[d] -= b.v[d] * q; } }
        if (far < NEAR) break; }
      M.leaning.push({ k, up, tiles: T.length, rules: C.length, round, far });
      for (const t of T) for (const j of t.L) F[j].lean[k] = [t.x[0] * g, t.x[1] * g, (t.x[2] - t.x[0] * t.c[0] - t.x[1] * t.c[1] + n.get(j)) * g];
    }
  }
}
