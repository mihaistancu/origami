// Paper-folding engine.
//
// The sheet is a set of convex facets in flat "paper" coordinates. A flat-folded
// state gives every facet a 2D isometry (M) plus a layer height (z). This file keeps
// track of those states; motion.js decides how the paper travels between them and
// sheet.js simulates the paper itself.

import { buildActs } from './motion.js';
import { Press, pinch, thick } from './press.js';
import { lean } from './lean.js';
const PAPER = 0.0004;                        // thickness of one layer (paper is ~2 units wide)
// The thickness of the paper of the figure that is being worked on. Copy paper is right for most; one with very many layers is folded from
// thinner paper, as people do: its `paper` says how thin. Every figure picks up its own paper before it does anything with it.
export let EPS = PAPER;
export const take = M => { EPS = M.eps; };
// how many layers above the middle of the stack panel f lies at the spot q of the flat state k. Most panels lie level; those of a long chain
// of small folds lean on each other like roof tiles (lean.js)
export const high = (f, k, q) => { const L = f.lean && f.lean[k]; return L ? L[0] * q[0] + L[1] * q[1] + L[2] : f.z[k]; };
export const tall = (f, k) => high(f, k, ap(f.M[k], cen(f.poly)));   // the same in the middle of the panel
const TOL = 1e-6;
const DEG = Math.PI / 180;

/* ---------- small maths ---------- */
export const ap = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[4], m[2] * p[0] + m[3] * p[1] + m[5]];
export const inv = (m, q) => { const x = q[0] - m[4], y = q[1] - m[5]; return [m[0] * x + m[2] * y, m[1] * x + m[3] * y]; };
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[0] * b[4] + a[1] * b[5] + a[4], a[2] * b[4] + a[3] * b[5] + a[5]];
export function reflection(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const c = (dx * dx - dy * dy) / l, s = 2 * dx * dy / l;
  return [c, s, s, -c, a[0] - c * a[0] - s * a[1], a[1] - s * a[0] + c * a[1]];
}
function spin(deg) { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [c, -s, s, c, 0, 0]; }
const ID = [1, 0, 0, 1, 0, 0];
// signed distance; positive on the left of a->b
export function sdist(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / Math.hypot(dx, dy);
}
const smooth = x => x * x * (3 - 2 * x);
export const close = t => 1 - (1 - t) ** 3;   // the hands press a thick stack together a little ahead of bending it
const MANY = 4;                              // from this half thickness on (in layers) a stack draws together where it bends
// A thick stack bent up by hand does not kink at one line: beyond the line it curves evenly over the length L, and runs on straight.
// The same turn as rotAbout(v, o, d, ang) for a point on the line; every layer keeps its distance from the middle of the curve.
function bendAbout(v, o, d, ang, L) {
  if (Math.abs(ang) < 1e-9) return v.slice();
  const x = v[0] - o[0], y = v[1] - o[1], w = -d[1] * x + d[0] * y, s = w < 0 ? -1 : 1, e = [-d[1] * s, d[0] * s, 0], far = Math.abs(w), r = L / Math.abs(ang);
  const up = Math.sign(ang) * (d[0] * e[1] - d[1] * e[0]), c = [o[0], o[1], o[2] + up * r], base = [v[0] - e[0] * far, v[1] - e[1] * far, v[2]];
  if (far <= L) return rotAbout(base, c, d, ang * far / L);
  const p = rotAbout(base, c, d, ang), q = rotAbout([o[0] + e[0], o[1] + e[1], o[2]], o, d, ang), m = far - L;
  return [p[0] + (q[0] - o[0]) * m, p[1] + (q[1] - o[1]) * m, p[2] + (q[2] - o[2]) * m];
}
function rotAbout(v, o, d, ang) { // Rodrigues
  const c = Math.cos(ang), s = Math.sin(ang), x = v[0] - o[0], y = v[1] - o[1], z = v[2] - o[2];
  const k = (d[0] * x + d[1] * y + d[2] * z) * (1 - c);
  return [
    o[0] + x * c + (d[1] * z - d[2] * y) * s + d[0] * k,
    o[1] + y * c + (d[2] * x - d[0] * z) * s + d[1] * k,
    o[2] + z * c + (d[0] * y - d[1] * x) * s + d[2] * k];
}
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qaxis = (x, y, z, deg) => { const h = deg * DEG / 2, s = Math.sin(h); return [x * s, y * s, z * s, Math.cos(h)]; };
export function qslerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  if (d > 0.9999) return b;
  const h = Math.acos(d), k = Math.sin(h), u = Math.sin((1 - t) * h) / k, v = s * Math.sin(t * h) / k;
  return a.map((x, i) => x * u + b[i] * v);
}
export function qrot(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
const t2 = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const cen = P => { let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } return [x / P.length, y / P.length]; };
export const inside = (P, p, tol = 1e-7) => { for (let i = 0; i < P.length; i++) if (sdist(P[i], P[(i + 1) % P.length], p) < -tol) return false; return true; };
function clip(P, a, b) { // keep the left side of a->b
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], dp = sdist(a, b, p), dq = sdist(a, b, q);
    if (dp >= -TOL) out.push(p);
    if ((dp > TOL && dq < -TOL) || (dp < -TOL && dq > TOL)) { const t = dp / (dp - dq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
  }
  return out;
}
function overlapSeg(a, b, c, d) { // shared part of two collinear segments
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (Math.abs(sdist(a, b, c)) > 2e-5 || Math.abs(sdist(a, b, d)) > 2e-5) return null;
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  const t1 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, t2 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy;
  const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(L, Math.max(t1, t2));
  return hi - lo < 1e-4 ? null : [[a[0] + ux * lo, a[1] + uy * lo], [a[0] + ux * hi, a[1] + uy * hi]];
}
export function polysOverlap(P, Q) { // convex, separating axis, with a margin
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  for (const p of Q) { if (p[0] < u0) u0 = p[0]; if (p[0] > u1) u1 = p[0]; if (p[1] < v0) v0 = p[1]; if (p[1] > v1) v1 = p[1]; }
  if (x1 <= u0 || u1 <= x0 || y1 <= v0 || v1 <= y0) return false;   // most pairs lie well apart
  return !apart(P, Q) && !apart(Q, P);
}
function apart(A, B) { // is there an edge of A with all of B on its outside?
  const s = Math.sign(area(A));
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = A[(i + 1) % A.length], ux = b[0] - a[0], uy = b[1] - a[1], l = Math.sqrt(ux * ux + uy * uy); if (l < 1e-7) continue;
    const most = 1e-4 * l; let sep = true; for (const q of B) if (s * (ux * (q[1] - a[1]) - uy * (q[0] - a[0])) > most) { sep = false; break; }
    if (sep) return true;
  }
  return false;
}
const PAPERS = {
  square: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
  diamond: [[0, -1], [1, 0], [0, 1], [-1, 0]],
};
export const rect = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];

/* ---------- builder: the vocabulary models are written in ---------- */
export class Paper {
  constructor() { this.before = []; this.start(PAPERS.square); }   // before: the sheets this one was cut from
  start(poly) {
    if (typeof poly === 'string') poly = PAPERS[poly];
    if (area(poly) < 0) poly = poly.slice().reverse();
    this.sheet = poly; this.old = []; this.faces = [{ poly, M: [ID], z: [0], tags: new Set() }];
    this.order = [this.faces[0]];
    this.k = 0; this.stack = {}; this.steps = []; this.nid = 0; this.lifts = []; this.pose_ = [0, 0, 0, 1]; this.marks = []; this.flatUp = false; this.bent_ = this.crimps_ = null;
    return this;
  }
  /* -- internals -- */
  _M(f) { return f.M[this.k]; }
  _split(f, a, b) { // returns [left, right] (either may be null)
    const A = inv(this._M(f), a), B = inv(this._M(f), b), flip = this._M(f)[0] * this._M(f)[3] - this._M(f)[1] * this._M(f)[2] < 0;
    let pos = 0, neg = 0;
    for (const p of f.poly) { const d = sdist(a, b, ap(this._M(f), p)); if (d > 1e-5) pos++; else if (d < -1e-5) neg++; }
    if (!neg) return [f, null];
    if (!pos) return [null, f];
    const l = clip(f.poly, flip ? B : A, flip ? A : B), r = clip(f.poly, flip ? A : B, flip ? B : A);
    const g = { poly: r, M: f.M.slice(), z: f.z.slice(), tags: new Set(f.tags) };
    f.poly = l;
    this.faces.push(g);
    this.order.splice(this.order.indexOf(f), 0, g);
    if (this.bent_ && this.bent_.has(f)) this.bent_.set(g, this.bent_.get(f));
    for (const S of Object.values(this.stack)) { const i = S.order.indexOf(f); if (i >= 0) S.order.splice(i, 0, g); for (const c of S.split) if (c.has(f)) c.set(g, c.get(f)); }
    for (const s of this.steps) for (const r of s.parts || []) if (r.side && r.side.has(f)) r.side.set(g, r.side.get(f));
    return [f, g];
  }
  // facets under point m, top first; a point that sits right on a crease is nudged off it
  _at(m, ok = () => true) {
    for (const [x, y] of [[0, 0], [.004, .001], [-.004, -.001], [.001, .004], [-.001, -.004]]) {
      const q = [m[0] + x, m[1] + y], s = ok(q) ? this.order.filter(f => inside(f.poly, inv(this._M(f), q), -1e-6)) : [];
      if (s.length) return s.reverse();
    }
    return [];
  }
  // Everything that has to move with the picked layers: spread over every edge
  // that does not lie on the fold line.
  _select(a, b, m, n, o = {}) {
    if (sdist(a, b, m) < 0) [a, b] = [b, a];
    let seeds;
    if (o.paper) seeds = this.faces.filter(f => inside(f.poly, o.paper, -1e-6));
    else if (n) { const s = this._at(m, q => sdist(a, b, q) > 0); seeds = o.back ? s.slice(-n) : s.slice(0, n); if (!seeds.length) throw Error('no paper at ' + m); }
    else seeds = this.faces.slice();
    const set = new Set(), done = new Set(), q = seeds.slice(), contact = new Set();
    while (q.length) {
      const f = q.pop(); if (done.has(f)) continue;
      const [l, r] = this._split(f, a, b);
      if (r) done.add(r);
      if (!l) continue;
      done.add(l); set.add(l);
      const P = l.poly, M = this._M(l);
      for (const g of this.faces) {
        if (g === l || set.has(g)) continue;
        for (let i = 0; i < P.length; i++) for (let j = 0; j < g.poly.length; j++) {
          const s = overlapSeg(P[i], P[(i + 1) % P.length], g.poly[j], g.poly[(j + 1) % g.poly.length]);
          if (!s) continue;
          if (s.every(p => Math.abs(sdist(a, b, ap(M, p))) < 3e-5)) contact.add(g); else q.push(g);
        }
      }
    }
    if (!set.size) throw Error('fold moves nothing');
    return { set, a, b, contact: [...contact].filter(g => !set.has(g)) };
  }
  // Lowest free height for every facet, respecting the stacking order. A split keeps groups of
  // layers apart everywhere, so that a hand can open the stack between them.
  _layers(k = this.k, split = null) {
    const S = this.stack[k] ||= { split: [] }; S.order = (split ? split.order : this.order).slice(); if (split) S.split.push(split.side);
    const order = S.order, pts = order.map(f => f.poly.map(p => ap(f.M[k], p))), z = [], apart = (i, j) => S.split.some(c => (c.get(order[j]) || 0) < (c.get(order[i]) || 0));
    for (let i = 0; i < pts.length; i++) {
      let h = 0;
      for (let j = 0; j < i; j++) if (z[j] >= h && (apart(i, j) || polysOverlap(pts[i], pts[j]))) h = z[j] + 1;
      z[i] = h;
    }
    const mid = (Math.max(...z)) / 2;
    order.forEach((f, i) => { f.z[k] = z[i] - mid; });
  }
  _push(fn) { // new state; fn gives each facet's next isometry
    if (this.flatUp) throw Error('flat folds are not possible once the model is 3D');
    for (const f of this.faces) { f.M[this.k + 1] = fn(f); f.z[this.k + 1] = 0; }
    this.k++;
  }
  _place(set, mv, o) {
    const stay = this.order.filter(f => !set.has(f));
    let i = o.back ? 0 : stay.length;
    if (o.under) { // slide in beneath the top `under` layers found at point o.under
      const top = [...stay].reverse().find(f => inside(f.poly, inv(this._M(f), o.under), -1e-6));
      i = stay.indexOf(top) + (o.back ? 1 : 0);
    }
    stay.splice(i, 0, ...mv); this.order = stay;
  }
  _fold1(a, b, m, n, o = {}) {
    const s = this._select(a, b, m, n, o), id = ++this.nid, R = reflection(a, b);
    for (const f of s.set) f.tags.add(id);
    const mv = this.order.filter(f => s.set.has(f)).reverse();
    this._push(f => s.set.has(f) ? mul(R, f.M[this.k]) : f.M[this.k]);
    this._place(s.set, mv, o);
    this._layers();
    const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    // the moving side is left of a->b, so a positive turn lifts it towards the viewer
    return { id, o: [s.a[0], s.a[1], 0], d: [(s.b[0] - s.a[0]) / L, (s.b[1] - s.a[1]) / L, 0], ang: (o.back ? -1 : 1) * Math.PI };
  }
  // the point furthest to the side of a->b, nudged into the paper
  extreme(a, b) {
    let best = 0, m = null;
    for (const f of this.faces) { const P = f.poly.map(p => ap(this._M(f), p)), c = cen(P); for (const q of P) { const d = sdist(a, b, q); if (d > best + 1e-9) { best = d; m = [q[0] + (c[0] - q[0]) * 0.03, q[1] + (c[1] - q[1]) * 0.03]; } } }
    return m;
  }
  _step(text, s) { this.steps.push({ text, ...s }); return this; }

  /* -- vocabulary -- */
  // Fold the side containing m over the line a-b. n = how many layers (from the top) at m; omit for all.
  fold(text, a, b, m, n, o = {}) { return this.folds(text, [[a, b, m, n, o]]); }
  back(text, a, b, m, n, o = {}) { return this.folds(text, [[a, b, m, n, { ...o, back: true }]]); }
  // Several folds in one step; simultaneous when they touch different facets.
  folds(text, list, seq = false) {
    const k0 = this.k;
    const moves = list.map(l => this._fold1(...l));
    return this._step(text, { kind: 'flat', k0, k1: this.k, moves, seq });
  }
  // The same fold mirrored left/right.
  sym(text, a, b, m, n, o = {}) {
    const f = p => [-p[0], p[1]], o2 = { ...o }; if (o.under) o2.under = f(o.under);
    return this.folds(text, [[a, b, m, n, o], [f(a), f(b), f(m), n, o2]]);
  }
  symBack(text, a, b, m, n, o = {}) { return this.sym(text, a, b, m, n, { ...o, back: true }); }
  // Fold so that point p lands on point q.
  to(text, p, q, n, o = {}) { return this.folds(text, [Paper.onto(p, q, n, o)]); }
  static onto(p, q, n, o = {}) {
    const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = [q[1] - p[1], p[0] - q[0]];
    const m = o.m || [p[0] + (c[0] - p[0]) * 0.04, p[1] + (c[1] - p[1]) * 0.04];
    return [c, [c[0] + d[0], c[1] + d[1]], m, n, o];
  }
  // Crease and unfold again.
  pre(text, list) {
    const k0 = this.k, ord = [];
    const inner = [];
    for (const l of list) {
      const ks = this.k, before = this.order.slice();
      const mv = this._fold1(...l), ke = this.k;
      // facets may have been cut; rebuild the old order including the new pieces
      const pos = new Map(before.map((f, i) => [f, i]));
      this._push(f => f.M[ks]);
      this.order = this.faces.slice().sort((p, q) => p.z[ks] - q.z[ks] || (pos.get(p) ?? 1e9) - (pos.get(q) ?? 1e9));
      this._layers();
      inner.push({ k0: ks, k1: ke, move: mv });
    }
    return this._step(text, { kind: 'pre', k0, k1: this.k, inner });
  }
  // Undo the last n steps.
  unfold(text, n = 1) {
    const from = this.steps.length - n, ks = this.steps[from].k0, k0 = this.k;
    this._push(f => f.M[ks]);
    this.order = this.faces.slice().sort((p, q) => p.z[ks] - q.z[ks]);
    this._layers();
    return this._step(text, { kind: 'unfold', k0, k1: this.k, from, to: this.steps.length - 1 });
  }
  // Cut the flat sheet along creases and go on with the piece that holds the point keep. lines: where the scissors go, each from where they
  // start; dir: which way they move altogether; old: creases that run through the piece.
  cut(text, lines, keep, { dir, old = [] } = {}) {
    const n = this.steps.length, k0 = this.k; if (n) this.before.push({ paper: this._copy(), from: 0, to: n });
    this._push(f => f.M[k0]); this._layers(); this._step(text, { kind: 'rigid', k0, k1: this.k, motion: { type: 'cut', lines, keep, dir } });
    this.before.push({ paper: this._copy(), from: n, to: n + 1, cuts: lines });
    this.start(lines.reduce((P, [a, b]) => sdist(a, b, keep) > 0 ? clip(P, a, b) : clip(P, b, a), this.sheet)); for (const [a, b] of old) for (const f of this.faces.slice()) this._split(f, a, b); this.old = old; return this;
  }
  _copy() {
    const at = new Map(this.faces.map(f => [f, { poly: f.poly, M: f.M.slice(), z: f.z.slice(), tags: new Set(f.tags) }]));
    return { faces: [...at.values()], steps: this.steps.map(s => ({ ...s })), stack: Object.fromEntries(Object.entries(this.stack).map(([k, S]) => [k, { order: S.order.map(f => at.get(f)) }])), marks: [], old: this.old };
  }
  turn(text = 'Turn the model over.', axis = 'v') {
    const k0 = this.k, id = ++this.nid, R = axis === 'v' ? [-1, 0, 0, 1, 0, 0] : [1, 0, 0, -1, 0, 0];
    for (const f of this.faces) f.tags.add(id);
    this._push(f => mul(R, f.M[this.k])); this.order.reverse(); this._layers();
    return this._step(text, { kind: 'flat', k0, k1: this.k, whole: true, moves: [{ id, o: [0, 0, 0], d: axis === 'v' ? [0, 1, 0] : [1, 0, 0], ang: Math.PI }] });
  }
  rot(text, deg) {
    const k0 = this.k, id = ++this.nid, R = spin(deg);
    for (const f of this.faces) f.tags.add(id);
    this._push(f => mul(R, f.M[this.k])); this._layers();
    return this._step(text, { kind: 'flat', k0, k1: this.k, whole: true, moves: [{ id, o: [0, 0, 0], d: [0, 0, 1], ang: deg * DEG, spin: true }] });
  }
  // Lists the panels layer by layer, from the bottom up. Panels with a flat crease between them form one layer.
  _sheets(list) {
    const at = new Map(list.map((f, i) => [f, i])), L = [], next = (f, g) => f.poly.some((p, i) => g.poly.some((q, j) => overlapSeg(p, f.poly[(i + 1) % f.poly.length], q, g.poly[(j + 1) % g.poly.length])));
    for (const f of list) { const M = this._M(f), own = L.filter(l => l.M.every((x, j) => Math.abs(x - M[j]) < 1e-5) && l.f.some(g => next(f, g))), l = own[0] || { M, f: [] }; if (!own.length) L.push(l); l.f.push(f); for (const o of own.slice(1)) { l.f.push(...o.f); L.splice(L.indexOf(o), 1); } }
    const P = new Map(list.map(f => [f, f.poly.map(p => ap(this._M(f), p))])), under = (A, B) => A.f.some(f => B.f.some(g => at.get(f) < at.get(g) && polysOverlap(P.get(f), P.get(g)))), out = [];
    while (L.length) { const i = Math.max(0, L.findIndex(B => !L.some(A => A !== B && under(A, B)))); out.push(L.splice(i, 1)[0].f); } list.splice(0, list.length, ...out.flat()); return out;
  }
  // Inside (or outside) reverse fold: the tip keeps its stacking but its two halves
  // turn inside out, landing between (or around) the layers they hang from.
  rev(text, list, out = false) {
    if (!Array.isArray(list[0][0])) list = [list];
    const k0 = this.k, parts = [];
    for (const [a, b, m, n = 1, o = {}] of list) {
      const s = this._select(a, b, m, n, o), id = ++this.nid, R = reflection(a, b);
      const tip = this.order.filter(f => s.set.has(f)); let best, cut, tot;
      const halve = () => { const A = tip.map(f => Math.abs(area(f.poly))); tot = A.reduce((x, y) => x + y, 0); best = 1e9; cut = 1; let acc = 0; A.forEach((x, i) => { acc += x; if (Math.abs(acc - tot / 2) < best) { best = Math.abs(acc - tot / 2); cut = i + 1; } }); };
      const sheets = this._sheets(tip); halve();   // panels side by side may be listed in any order
      if (best > tot * .02 && sheets.length === 2) { cut = sheets[0].length; best = 0; }   // two layers of different width
      if (best > tot * 0.02) throw Error('reverse fold tip is not balanced');
      const low = tip.slice(0, cut), high = tip.slice(cut);
      const touch = (g, side) => side.some(f => f.poly.some((p, i) => g.poly.some((q, j) => {
        const e = overlapSeg(p, f.poly[(i + 1) % f.poly.length], q, g.poly[(j + 1) % g.poly.length]);
        return e && e.every(v => Math.abs(sdist(a, b, ap(this._M(f), v))) < 3e-5);
      })));
      const hiP = s.contact.filter(g => touch(g, high)), loP = s.contact.filter(g => touch(g, low));
      for (const f of s.set) f.tags.add(id);
      for (const f of high) f.tags.add('h' + id); for (const f of low) f.tags.add('l' + id);
      this._push(f => s.set.has(f) ? mul(R, f.M[this.k]) : f.M[this.k]);
      const stay = this.order.filter(f => !s.set.has(f)), ix = L => L.map(g => stay.indexOf(g));
      high.reverse(); low.reverse();
      if (!hiP.length || !loP.length) throw Error('reverse fold needs two attached halves');
      if (!out && this._part(stay, tip, hiP, loP, high, low)) { // the paper itself decides which layers lie above and below the point
        const c = this.side_; for (const f of stay) if (c.get(f) > 0) f.tags.add('H' + id); else if (c.get(f) < 0) f.tags.add('L' + id);
        const size = Math.max(...tip.flatMap(f => f.poly.map(p => Math.abs(sdist(a, b, ap(f.M[this.k - 1], p)))))), pick = s => stay.filter(f => (c.get(f) || 0) === s);
        const cls = f => c.get(f) || (low.includes(f) ? -1 : high.includes(f) ? 1 : 0), old = this.stack[this.k - 1].order, side = new Map(this.faces.map(f => [f, cls(f)]));
        this._layers(this.k - 1, { order: [-1, 0, 1].flatMap(s => old.filter(f => cls(f) === s)), side });
        this.order = [...pick(-1), ...low, ...pick(0), ...high, ...pick(1)];
        this._layers(this.k, { order: this.order, side: new Map([[pick(-1), -2], [low, -1], [pick(0), 0], [high, 1], [pick(1), 2]].flatMap(([L, s]) => L.map(f => [f, s]))) });
        parts.push({ id, a: s.a, b: s.b, size, side: new Map(side), touching: new Set([...hiP, ...loP]) }); continue;
      }
      const iH = out ? Math.max(...ix(hiP)) + 1 : Math.min(...ix(hiP));
      const iL = out ? Math.min(...ix(loP)) : Math.max(...ix(loP)) + 1;
      if (iH < iL) throw Error('reverse fold halves are interleaved');
      // everything stacked outside the opening is pushed outwards with it
      const top = Math.min(...ix(hiP)), bot = Math.max(...ix(loP));
      stay.forEach((f, i) => { if (i >= top) f.tags.add('H' + id); else if (i <= bot) f.tags.add('L' + id); });
      const size = Math.max(...tip.flatMap(f => f.poly.map(p => Math.abs(sdist(a, b, ap(f.M[this.k - 1], p))))));
      stay.splice(iH, 0, ...high); stay.splice(iL, 0, ...low);
      this.order = stay; this._layers();
      const half = new Map(this.faces.map(f => [f, high.includes(f) || f.tags.has('H' + id) ? 1 : low.includes(f) || f.tags.has('L' + id) ? -1 : 0]));
      parts.push({ id, a: s.a, b: s.b, size, out, side: half, touching: new Set([...hiP, ...loP]) });
    }
    return this._step(text, { kind: 'keys', k0, k1: this.k, parts });
  }
  // Sort the layers around a point that is pushed in between hi and lo. Layers joined by paper
  // that runs through the point's place, and layers stacked behind one another, stay together.
  _part(stay, tip, hi, lo, high, low) {
    const k = this.k, P = new Map(this.faces.map(f => [f, f.poly.map(p => ap(f.M[k], p))])), c = this.side_ = new Map(), q = [], set = (f, s) => { if (!c.has(f)) { c.set(f, s); q.push(f); } else if (c.get(f) !== s) ok = false; }; let ok = true;
    const at = new Map(stay.map((f, i) => [f, i])), T = tip.map(f => P.get(f)); hi.forEach(f => set(f, 1)); lo.forEach(f => set(f, -1));
    // what lies under the point before the fold belongs below the opening, what lies over it above
    const ix = new Map(this.order.map((f, i) => [f, i])), Q = new Map(tip.map(f => [f, f.poly.map(p => ap(f.M[k - 1], p))])); for (const [L, s] of [[high, 1], [low, -1]]) for (const g of stay) if (!c.has(g) && L.some(f => (ix.get(g) - ix.get(f)) * s > 0 && polysOverlap(Q.get(f), P.get(g)))) set(g, s);
    const joins = (f, g) => f.poly.some((p, i) => g.poly.some((r, j) => { const e = overlapSeg(p, f.poly[(i + 1) % f.poly.length], r, g.poly[(j + 1) % g.poly.length]); if (!e) return false; const [u, v] = e.map(x => ap(f.M[k], x)); return [.1, .3, .5, .7, .9].some(t => { const m = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]; return T.some(O => inside(O, m, -1e-3) || inside(O.slice().reverse(), m, -1e-3)); }); }));
    while (q.length) { const f = q.pop(), s = c.get(f); for (const g of stay) if (g !== f && c.get(g) !== s && ((at.get(g) - at.get(f)) * s > 0 && polysOverlap(P.get(f), P.get(g)) || joins(f, g))) set(g, s); }
    return ok;
  }
  // Several recorded steps shown as the single movement a folder makes.
  _merge(text, n, motion) {
    const S = this.steps.splice(-n);
    return this._step(text, { kind: 'rigid', k0: S[0].k0, k1: S[S.length - 1].k1, motion });
  }
  // Creased sheet gathered into a square or waterbomb base: apex at the origin, corners drawn together.
  collapse(text, m) {
    this.back('', [-1, 0], [1, 0], [0, .5]).rev('', [[[0, 0], [-1, -1], [-m[0], m[1]]], [[0, 0], [1, -1], m]]);
    return this._merge(text, 2, { type: 'collapse' });
  }
  // One end of a long sheet gathered into a point: the end swings over the middle line at o and comes to lie on the rest of the sheet
  // while both sides sink in between, in n pleats each. d: the direction in which the end points. The edges of the new point run
  // at an angle of 90 / (n + 1) to the middle line. All creases run through o, that angle apart.
  gather(text, o, d, n = 1) {
    const a = 90 / (n + 1), id = ++this.nid, k0 = this.k, at = w => [o[0] + Math.cos((d + w) * Math.PI / 180), o[1] + Math.sin((d + w) * Math.PI / 180)], on = this._M(this._at([o[0] + (at(0)[0] - o[0]) * .02, o[1] + (at(0)[1] - o[1]) * .02])[0]);
    const one = () => this.faces.filter(f => this._M(f).every((x, i) => Math.abs(x - on[i]) < 1e-6)), last = 2 * n + 1, kind = new Map(), map = {};
    for (let j = 1; j <= last; j++) for (const f of one()) this._split(f, o, at(j * a));
    for (const f of one()) { const c = cen(f.poly.map(p => ap(on, p))), w = ((Math.atan2(c[1] - o[1], c[0] - o[0]) * 180 / Math.PI - d) % 360 + 540) % 360 - 180, j = Math.floor(Math.abs(w) / a); if (j < last) kind.set(f, [j, w < 0 ? -1 : 1]); }
    for (const g of [1, -1]) { let R = null; for (let j = last - 1; j >= 0; j--) { const r = reflection(o, at(g * (j + 1) * a)); R = R ? mul(R, r) : r; map[j + ',' + g] = R; } }
    for (const [f, [j, g]] of kind) f.tags.add(`${id}g${j ? j * g : 0}`);
    this._push(f => kind.has(f) ? mul(map[kind.get(f).join()], f.M[this.k]) : f.M[this.k]);
    const old = this.order; this.order = old.filter(f => !kind.has(f)); for (let j = last - 1; j >= 0; j--) this.order.push(...old.filter(f => kind.has(f) && kind.get(f)[0] === j)); this._layers();
    return this._step(text, { kind: 'rigid', k0, k1: this.k, motion: { type: 'gather', id, o, d, n } });
  }
  // Crimps: short double folds that bend a strip folded in half towards its open edges. Each has two creases that meet in one point of
  // the folded edge, and both close in a single movement. half: the fold that made the strip. Each end: { key: its name, at: that point,
  // a: the direction of the strip there, s: 1 if its open edges lie to the left, else -1, th: the angle }. Inside crimps are made from
  // the tip towards the middle: the strip opens and takes in all that is bent already. Outside crimps (out) are made from the middle
  // towards the tip: the straight rest opens and closes around the strip.
  // of: a point that was tucked up by a reverse fold can be bent as well; this is the id of that fold, and its upper half takes the place of half.
  crimp(text, half, ends, out = false, of = null) {
    if (of) half = 'h' + of; const strip = f => !of || f.tags.has(of);
    if (ends.some(e => e.th !== ends[0].th)) throw Error('crimps made together need the same angle');
    const id = ++this.nid, k0 = this.k, map = new Map(), low = new Set(), bent = this.bent_ ||= new Map(), list = [];
    const side = f => f.tags.has(half) ? 1 : 0, first = [0, 1].map(h => this.order.findIndex(f => strip(f) && side(f) === h)), under = first[0] < first[1] ? 0 : 1;
    for (const [i, { key, at, a, s, th }] of ends.entries()) {
      const r = w => [at, [at[0] + t2(a + s * w)[0], at[1] + t2(a + s * w)[1]]], f2 = r(90), f1 = r(90 + th / 2), along = t2(a), u = f => { const c = cen(f.poly.map(p => ap(this._M(f), p))); return [(c[0] - at[0]) * along[0] + (c[1] - at[1]) * along[1], c]; }, near = [at[0] + along[0], at[1] + along[1]], before = out && this.crimps_ && this.crimps_[key], part = before && before.out ? `${before.id}T${before.i}` : null, own = f => strip(f) && (!part || f.tags.has(part)), free = () => this.faces.filter(f => !bent.has(f) && own(f));   // part: what the bend before this one has turned, the only paper that a further bend outwards can turn
      for (const f of free()) for (const g of this._split(f, ...f2)) if (g && u(g)[0] < 0) this._split(g, ...f1);
      const R1 = reflection(...f1), T = mul(R1, reflection(...f2));
      for (const f of this.faces) { if (!own(f)) continue; const done = bent.has(f), [x, c] = u(f); if (done ? !out && bent.get(f) === key : x > 0) map.set(f, [i, 'T', T]); else if (!done && sdist(...f1, c) * sdist(...f1, near) > 0) map.set(f, [i, 'W', R1]); }
      list.push({ key, at: at.slice(), a, s, th, i });
    }
    for (const [f, [i, what]] of map) f.tags.add(`${id}${what}${i}`);
    for (const f of this.faces) if (side(f) === under) low.add(f);
    this._push(f => map.has(f) ? mul(map.get(f)[2], f.M[this.k]) : f.M[this.k]);
    const pick = (lo, what) => this.order.filter(f => low.has(f) === lo && (map.has(f) ? map.get(f)[1] : 'S') === what);
    this.order = out ? [...pick(true, 'T'), ...pick(true, 'W').reverse(), ...this.order.filter(f => !map.has(f)), ...pick(false, 'W').reverse(), ...pick(false, 'T')] : [...pick(true, 'S'), ...pick(true, 'W').reverse(), ...pick(true, 'T'), ...pick(false, 'T'), ...pick(false, 'W').reverse(), ...pick(false, 'S')];
    this._layers(this.k, { order: this.order, side: new Map(this.order.map(f => [f, !strip(f) ? 0 : low.has(f) ? -1 : 1])) });
    for (const f of this.faces) { const m = map.get(f); if (m && (!out || m[1] === 'W') && !bent.has(f)) bent.set(f, ends[m[0]].key); }
    const last = this.crimps_ ||= {}, held = out ? [] : Object.entries(last).filter(([key, c]) => !c.out && !ends.some(e => e.key === key)).map(([, c]) => c); for (const e of list) last[e.key] = { ...e, id, out };   // bends at the other end give way a little while the strip opens
    return this._step(text, { kind: 'rigid', k0, k1: this.k, motion: { type: 'crimp', id, out, half, of, under, ends: list, held } });
  }
  // Petal fold: the front point p swings up over the line through v, drawing both sides in.
  petal(text, p, v, c, m) {
    const f = q => [-q[0], q[1]], a = this.nid;
    this.rev('', [[p, v, m], [p, f(v), f(m)]]).fold('', v, f(v), [p[0], p[1] + .1], 1);
    return this._merge(text, 2, { type: 'petal', p, v, c, left: a + 1, right: a + 2, up: a + 3 });
  }
  // Squash fold: the topmost flap, which hangs on the line a-b and ends in the folded edge a-c, is raised, opened and pressed flat
  // so that its folded edge comes to lie on that line.
  squash(text, a, b, c) {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], w = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], at = (x, y, d) => { const q = [u[0] * x + w[0] * y, u[1] * x + w[1] * y], n = Math.hypot(...q); return [a[0] + q[0] / n * d, a[1] + q[1] / n * d]; };
    const flap = ++this.nid; for (const f of this._select(a, b, at(.1, .9, L * .8), 1).set) f.tags.add(flap);
    this.rev('', [[a, at(1, 1, 1), at(.15, .85, L * .8)]]).fold('', a, b, at(.75, .25, L * .5), 1);
    return this._merge(text, 2, { type: 'squash', a, u, w, flap, tip: flap + 1, up: flap + 2 });
  }
  // The petal fold of the frog base, on the flap squashed last: the middle of its lower edge, s, swings up over the line through the
  // corners v while the corners c come together on the centre line. b: the point below in which both edges meet. All left of the centre.
  frog(text, s, v, c, b) {
    const { flap, tip } = [...this.steps].reverse().find(q => q.motion && q.motion.type === 'squash').motion, id = ++this.nid, k0 = this.k, f = q => [-q[0], q[1]], x = g => cen(g.poly.map(p => ap(this._M(g), p))), all = (L, a, b) => L.flatMap(g => this._split(g, a, b)).filter(Boolean);
    const own = this.faces.filter(g => g.tags.has(flap)), low = all(own.filter(g => g.tags.has(tip)), v, f(v)).filter(g => x(g)[1] < v[1]), kind = new Map(), R = reflection(v, f(v));
    for (const g of all(all(low, v, s), f(v), s)) { const q = x(g), d = Math.abs(sdist(v, f(v), q)), side = q[0] < 0 ? 0 : 1, e = side ? f(v) : v; kind.set(g, sdist(e, s, q) * sdist(e, s, [0, v[1]]) > 0 ? 'up' : 'f' + side); }
    own.filter(g => !g.tags.has(tip)).forEach(g => { for (const h of this._split(g, ...(x(g)[0] < 0 ? [v, b] : [f(v), b])).filter(Boolean)) { const q = x(h), side = q[0] < 0 ? 0 : 1, e = side ? f(v) : v; if (sdist(e, b, q) * sdist(e, b, side ? f(c) : c) > 0 && q[1] < v[1] + 1e-6) kind.set(h, 'b' + side); } });
    for (const [g, n] of kind) g.tags.add(id + n);
    const map = { up: R, f0: mul(R, reflection(v, s)), f1: mul(R, reflection(f(v), s)), b0: reflection(v, b), b1: reflection(f(v), b) };
    this._push(g => kind.has(g) ? mul(map[kind.get(g)], g.M[this.k]) : g.M[this.k]);
    const pick = t => this.order.filter(g => kind.has(g) && kind.get(g)[0] === t); this.order = [...this.order.filter(g => !kind.has(g)), ...pick('b'), ...pick('u'), ...pick('f')]; this._layers();
    return this._step(text, { kind: 'rigid', k0, k1: this.k, motion: { type: 'frog', id, s, v, c, b } });
  }
  // Rabbit ear: a corner c of the open sheet stands up and is laid down as a small loose flap, while the edges on both sides of it come to
  // lie on the line from a to b. Four creases meet in v: to a, to b, to the corner, and to the foot f on the edge from b to c. The ear
  // points towards b. list: one { v, a, b, c, f } for each corner; they move together.
  rabbit(text, list) {
    const id = ++this.nid, k0 = this.k, M0 = this._M(this.faces[0]), x = g => cen(g.poly.map(p => ap(this._M(g), p))), same = (p, q, r, s) => sdist(p, q, r) * sdist(p, q, s) > 0, kind = new Map(), map = {};
    if (this.faces.some(g => this._M(g).some((n, i) => Math.abs(n - M0[i]) > 1e-9))) throw Error('a rabbit ear is made from the open sheet');
    list.forEach(({ v, a, b, c, f }, j) => {
      const all = (L, p, q) => L.flatMap(g => this._split(g, p, q)).filter(Boolean), tri = this.faces.filter(g => same(a, b, x(g), c)), out = all(all(tri, a, v), b, v).filter(g => !(same(a, v, x(g), b) && same(b, v, x(g), a)));
      for (const g of all(all(out, v, c), v, f)) { const q = x(g); kind.set(g, (same(v, c, q, a) ? 'a' : same(v, f, q, b) ? 'b' : 'e') + j); }
      const A = reflection(a, v); map['a' + j] = A; map['b' + j] = reflection(b, v); map['e' + j] = mul(A, reflection(v, c)); });
    for (const [g, n] of kind) g.tags.add(id + n);
    this._push(g => kind.has(g) ? mul(map[kind.get(g)], g.M[this.k]) : g.M[this.k]);
    const pick = t => this.order.filter(g => kind.has(g) && kind.get(g)[0] === t); this.order = [...this.order.filter(g => !kind.has(g)), ...pick('b'), ...pick('e'), ...pick('a')]; this._layers();
    return this._step(text, { kind: 'rigid', k0, k1: this.k, motion: { type: 'rabbit', id, list } });
  }
  // Rotate flaps out of the plane. Items: {a,b,m,n,back,deg} or {a,b,where(x,y),deg}; outermost first.
  // Positive degrees swing the flap away from the stack it lies on.
  lift(text, items, solve = false) {
    const l0 = this.lifts.map(l => ({ ...l })), k0 = this.k;
    for (const f of this.faces) { f.M.push(f.M[k0]); f.z.push(f.z[k0]); }
    this.k++;
    for (const it of items) {
      let s, sg = it.back ? -1 : 1, { a, b } = it;
      if (it.where) {
        const set = new Set(this.faces.filter(f => it.where(...cen(f.poly))));
        const f0 = [...set][0]; if (!f0) throw Error('lift selects nothing');
        if (sdist(a, b, ap(this._M(f0), cen(f0.poly))) < 0) [a, b] = [b, a];
        s = { set, a, b };
        if (it.layer) for (const f of set) f.z[this.k] += it.layer;
      } else s = this._select(a, b, it.m, it.n, it);
      const id = ++this.nid, L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      for (const f of s.set) f.tags.add(id);
      const pivot = 0;
      this.lifts.push({ id, sg, k0, own: !it.where, o: [s.a[0], s.a[1], pivot], d: [(s.b[0] - s.a[0]) / L, (s.b[1] - s.a[1]) / L, 0], ang: sg * it.deg * DEG, bend: it.bend || 0 });
    }
    this.flatUp = true;
    return this._step(text, { kind: 'q', k0, k1: this.k, l0, l1: this.lifts.map(l => ({ ...l })), p0: this.pose_, p1: this.pose_, solve });
  }
  // Stand the finished model up (degrees about x, then y, then z).
  pose(text, rx = 0, ry = 0, rz = 0) {
    const p0 = this.pose_;
    this.pose_ = qmul(qaxis(0, 0, 1, rz), qmul(qaxis(0, 1, 0, ry), qmul(qaxis(1, 0, 0, rx), p0)));
    this.flatUp = true;
    return this._step(text, { kind: 'q', k0: this.k, k1: this.k, l0: this.lifts.map(l => ({ ...l })), l1: this.lifts.map(l => ({ ...l })), p0, p1: this.pose_ });
  }
  // Eyes and noses: [x, y, rx, ry?, colour?, back?] on the top layer at that point.
  draw(text, list) {
    const i = this.steps.length;
    for (const [x, y, rx, ry = rx, color = '#1d2430', back = false] of list) {
      const st = this._at([x, y]), f = back ? st[st.length - 1] : st[0]; if (!f) throw Error('nothing to draw on at ' + [x, y]);
      const M = this._M(f), p = inv(M, [x, y]), up = M[0] * M[3] - M[1] * M[2] > 0;
      this.marks.push({ face: f, p, ux: [M[0], M[1]], uy: [M[2], M[3]], rx, ry, color, step: i, side: (up ? 1 : -1) * (back ? -1 : 1) });
    }
    return this._step(text, { kind: 'hold', k0: this.k, k1: this.k });
  }
}

/* ---------- compiled model ---------- */
export function compile(def) {
  const p = new Paper(); def.build(p);
  const M = new Model(p, def); M.before = p.before.map(b => Object.assign(new Model(b.paper, def, b.cuts), { from: b.from, to: b.to })); return M;
}

// The whole story of a figure: the square it starts from, every cut, and the folding of the piece that is left, one step after the other.
export class Story {
  constructor(def) {
    const M = this.figure = compile(def); this.def = def; this.parts = [...M.before, Object.assign(M, { from: 0, to: M.n })]; this.steps = []; this.where = []; this.box = [];
    this.parts.forEach((P, p) => { for (let i = P.from; i < P.to; i++) { this.where.push([p, i]); this.steps.push(P.steps[i]); this.box.push(P.box[i]); } }); this.n = this.steps.length; this.box.push(M.box[M.n]);
    this.folds = this.parts.reduce((n, P) => n + P.folds, 0); this.cuts = M.before.filter(P => P.from).length;
  }
  // which sheet is seen at a moment, and how far it has got. A sheet that is about to be cut is still the whole one.
  find(pos) { const i = Math.floor(pos), w = this.where[i]; if (pos > i || i === 0 || w && this.parts[w[0]].from === 0) return [w[0], w[1] + pos - i]; const [p, j] = this.where[i - 1]; return [p, j + 1]; }
  acts(i) { const [p, j] = this.where[i]; return this.parts[p].acts(j); }
  seconds(i) { const [p, j] = this.where[i]; return this.parts[p].seconds(j); }
  prepare(i, ms) { const [p, j] = this.where[i]; return this.parts[p].prepare(j, ms); }
}

class Model {
  constructor(p, def, cuts = []) {                // cuts: along these lines the sheet is no longer in one piece
    Object.assign(this, { def, faces: p.faces, steps: p.steps, old: p.old, eps: PAPER * (def.paper || 1) }); take(this);
    // weld vertices and split edges where a neighbour has a corner
    const V = [], grid = new Map();
    const vid = q => {
      const gx = Math.round(q[0] / 1e-3), gy = Math.round(q[1] / 1e-3);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of grid.get((gx + i) + ',' + (gy + j)) || [])
        if (Math.hypot(V[k][0] - q[0], V[k][1] - q[1]) < 5e-5) return k;
      const key = gx + ',' + gy; if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(V.length); V.push(q); return V.length - 1;
    };
    for (const f of this.faces) f.v = f.poly.map(vid).filter((x, i, a) => x !== a[(i + 1) % a.length]);
    for (const f of this.faces) {
      const out = [];
      for (let i = 0; i < f.v.length; i++) {
        const a = V[f.v[i]], b = V[f.v[(i + 1) % f.v.length]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), on = [];
        V.forEach((q, k) => {
          const t = ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L;
          if (t > 1e-4 && t < L - 1e-4 && Math.abs(sdist(a, b, q)) < 5e-5) on.push([t, k]);
        });
        out.push(f.v[i], ...on.sort((x, y) => x[0] - y[0]).map(x => x[1]));
      }
      f.v = out;
    }
    this.V = V;
    this.corners = [];                           // [facet, vertex]
    this.faces.forEach((f, i) => { f.start = this.corners.length; for (const v of f.v) this.corners.push([i, v]); });
    // edges
    const em = new Map(); this.edges = [];
    this.faces.forEach((f, i) => f.v.forEach((v, j) => {
      const w = f.v[(j + 1) % f.v.length], key = Math.min(v, w) + '_' + Math.max(v, w);
      const here = { face: i, c0: f.start + j, c1: f.start + (j + 1) % f.v.length };
      if (em.has(key)) { if (em.get(key).b) this.tangled = (this.tangled || 0) + 1; em.get(key).b = here; } else { const e = { a: here, b: null }; em.set(key, e); this.edges.push(e); }
    }));
    for (const e of this.edges.slice()) if (e.b && cuts.some(l => this._on(e, l))) { this.edges.push({ a: e.b, b: null }); e.b = null; }
    this.n = this.steps.length;
    this._level(p.stack);
    for (const e of this.edges) this._activity(e);
    this.marks = p.marks.map(m => ({ ...m, face: this.faces.indexOf(this.faces.find(f => inside(f.poly, m.p, 1e-6) && (f === m.face || f.M.every((M, k) => M === m.face.M[k])))) }));
    this.a_ = new Float64Array(this.corners.length * 3);
    const C = this.corners; this.cset = { n: C.length, f: C.map(c => c[0]), x: C.map(c => V[c[1]][0]), y: C.map(c => V[c[1]][1]) }; this.clay = new Float32Array(C.length * 3);
    this._bounds();
  }
  // Settle the stack in every state: each layer rests on the ones below it, and panels that lie
  // flat side by side as one piece of paper rest at one height.
  _level(stack) {
    const F = this.faces, n = F.length, old = F.map(f => f.z.slice()), at = new Map(F.map((f, i) => [f, i]));
    for (let k = 0; k < F[0].z.length; k++) {
      const S = stack[k]; if (!S) { if (k) F.forEach((f, i) => { f.z[k] = f.z[k - 1] + old[i][k] - old[i][k - 1]; }); continue; }
      const ord = S.order.map(f => at.get(f)), pts = F.map(f => f.poly.map(p => ap(f.M[k], p))), below = ord.map((i, x) => ord.slice(0, x).filter(j => polysOverlap(pts[i], pts[j])));
      const root = F.map((_, i) => i), find = i => root[i] === i ? i : (root[i] = find(root[i]));
      for (const e of this.edges) if (e.b && F[e.a.face].M[k].every((x, j) => Math.abs(x - F[e.b.face].M[k][j]) < 1e-6)) root[find(e.a.face)] = find(e.b.face);
      const plate = F.map((_, i) => find(i)); let z;
      for (;;) {
        z = new Array(n).fill(0); let more = true, big = 0;
        while (more && big <= n) {
          more = false; const top = new Map();
          ord.forEach((i, x) => { for (const j of below[x]) if (z[i] < z[j] + 1) { z[i] = z[j] + 1; more = true; } top.set(plate[i], Math.max(top.get(plate[i]) || 0, z[i])); });
          z.forEach((h, i) => { const t = top.get(plate[i]); if (h < t) { z[i] = t; more = true; } big = Math.max(big, t); });
        }
        if (big <= n) break;                     // otherwise a panel lies over its neighbour here and under it there
        const i = z.indexOf(Math.max(...z)), g = plate[i]; let cut = 0; plate.forEach((q, j) => { if (q === g) { plate[j] = n + j; cut++; } }); if (cut < 2) { const c = plate.filter(q => q < n && plate.indexOf(q) !== plate.lastIndexOf(q))[0]; plate.forEach((q, j) => { if (c === undefined || q === c) plate[j] = n + j; }); }
      }
      const mid = Math.max(...z) / 2; F.forEach((f, i) => { f.z[k] = z[i] - mid; });
    }
    lean(this); for (const s of this.steps) if (s.kind === 'q') this._hinges(s);
  }
  // Flaps that stand out of the model. One flap can lie at different depths in the stack: deep on one side of the body, further out
  // on the other. Each part turns on its own outermost layer, where its crease is; away from the crease the parts come level, as they are one sheet.
  _hinges(s) {
    const F = this.faces, mid0 = (m, lo, hi) => m < lo ? lo - m : m > hi ? hi - m : 0; s.flap = new Map(); s.pinch = []; if (!s.l1.length || !s.l1.every(l => l.own)) return;
    const inside = (p, Q) => { let s = 0; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); if (Math.abs(c) < 1e-7 || (s && Math.sign(c) !== s)) return false; s = Math.sign(c); } return true; };
    const spots = Q => { const c = [0, 1].map(d => Q.reduce((x, p) => x + p[d], 0) / Q.length); return [c, ...Q.map(p => [c[0] + (p[0] - c[0]) * .9, c[1] + (p[1] - c[1]) * .9])]; }, meet = (A, B) => spots(A).some(p => inside(p, B)) || spots(B).some(p => inside(p, A));
    s.l1.forEach((l, r) => {
      const on = F.map((_, i) => i).filter(i => s.l1.findIndex(q => F[i].tags.has(q.id)) === r); if (!on.length) return;
      const sg = Math.sign(l.ang), k = l.k0, has = new Set(on), at = k => new Map(on.map(i => [i, F[i].poly.map(p => ap(F[i].M[k], p))]));
      const P0 = at(k), most = Math.max(...on.map(i => tall(F[i], k) * sg)) + .5, out = p => (p[1] - l.o[1]) * l.d[0] - (p[0] - l.o[0]) * l.d[1];
      // height in the flap alone, with nothing between its layers
      // panels that lie flat side by side are one piece of paper and share one height
      const same = (a, b) => [s.k0, s.k1].every(k => a.M[k].every((x, q) => Math.abs(x - b.M[k][q]) < 1e-6)), piece = new Map(on.map(i => [i, [i]]));
      for (const e of this.edges) if (e.b && has.has(e.a.face) && has.has(e.b.face) && same(F[e.a.face], F[e.b.face])) { const A = piece.get(e.a.face), B = piece.get(e.b.face); if (A !== B) { A.push(...B); for (const i of B) piece.set(i, A); } }
      const level = k => { const P = at(k), z = new Map(); for (const L of [...new Set(piece.values())].sort((a, b) => (tall(F[b[0]], k) - tall(F[a[0]], k)) * sg)) { const h = Math.min(most - .5, ...L.flatMap(i => [...z].filter(([j]) => meet(P.get(i), P.get(j))).map(([, h]) => h - 1))); for (const i of L) z.set(i, h); } return z; };
      const za = level(s.k0), zb = level(s.k1);
      // the depth of each part at the crease, carried on to the panels beyond it
      const root = new Set(); for (const e of this.edges) if (e.b && has.has(e.a.face) !== has.has(e.b.face)) root.add(has.has(e.a.face) ? e.a.face : e.b.face);
      const top = new Map([...root].map(i => [i, Math.max(...[...root].filter(j => j === i || meet(P0.get(i), P0.get(j))).map(j => tall(F[j], k) * sg)) + .5]));
      const along = i => P0.get(i).map(p => (p[0] - l.o[0]) * l.d[0] + (p[1] - l.o[1]) * l.d[1]), base = [...top].map(([i, h]) => [Math.min(...along(i)), Math.max(...along(i)), h]);
      for (const i of on) if (!top.has(i)) { const a = along(i), m = a.reduce((x, y) => x + y, 0) / a.length; let best = 1e9; for (const [lo, hi, h] of base) { const q = Math.max(lo - m, m - hi); if (q < best) { best = q; top.set(i, h); } } }
      l.o[2] = most * sg * EPS; const len = Math.max(...[...P0.values()].flat().map(out));
      // a thick stack bends around the middle of all the layers that run over the line, and draws together there like a pressed fold
      const g = this._pinch(s, l); if (g) { const [lo, hi] = [Math.min, Math.max].map(m => m(...on.map(i => tall(F[i], k)))), at = Math.max(0, Math.min(1, (g.mid - lo) / (hi - lo || 1))); for (const z of [za, zb]) { const h = [...z.values()].map(v => v * sg), a = Math.min(...h), b = Math.max(...h), by = g.mid + (mid0(g.mid, lo, hi)) - (a + (b - a) * at); for (const [i, v] of z) z.set(i, v + by * sg); } for (const i of on) top.set(i, g.mid * sg); l.o = [l.o[0], l.o[1], g.mid * EPS]; g.range.set(r, [Math.min(...on.flatMap(i => [za.get(i), zb.get(i)]).map(v => v * sg)), Math.max(...on.flatMap(i => [za.get(i), zb.get(i)]).map(v => v * sg))]); }
      for (const i of on) s.flap.set(F[i], { l, j: r, za: za.get(i) * sg, zb: zb.get(i) * sg, own: (top.get(i) ?? most) * sg * EPS, len });
      s.l1.forEach((q, j) => { if (j === r) return; const b = on.filter(i => F[i].tags.has(q.id)); if (b.length) { const g = Math.sign(q.ang); q.o[2] = (Math.max(...b.map(i => za.get(i) * sg * g)) + .5) * g * EPS; } });
    });
  }
  // The line of a lift over which many layers run, with all the flaps that share it: its middle height, and which layers of the body (-1) take part
  _pinch(s, l) {
    const F = this.faces, k = l.k0, line = q => q.k0 === k && Math.abs(q.d[0] * l.d[1] - q.d[1] * l.d[0]) < 1e-5 && Math.abs((q.o[1] - l.o[1]) * l.d[0] - (q.o[0] - l.o[0]) * l.d[1]) < 1e-4, flap = i => s.l1.findIndex(q => F[i].tags.has(q.id)), own = s.l1.map((q, j) => line(q) ? j : -1).filter(j => j >= 0), me = s.l1.indexOf(l), E = [], rest = [];
    for (const e of this.edges) { if (!e.b) continue; const a = e.a.face, b = e.b.face, x = flap(a), y = flap(b); if (x === y ? x >= 0 : !own.includes(x) && !own.includes(y)) continue; const P = [e.a.c0, e.a.c1].map(c => ap(F[a].M[k], this.V[this.corners[c][1]])), t = P.map(p => (p[0] - l.o[0]) * l.d[0] + (p[1] - l.o[1]) * l.d[1]); const on = P.map(p => Math.abs((p[1] - l.o[1]) * l.d[0] - (p[0] - l.o[0]) * l.d[1]) < 1e-4); if (x === y) { if (on[0] || on[1]) rest.push({ za: tall(F[a], k), zb: tall(F[b], k), t: t.filter((_, j) => on[j]) }); } else if (on[0] && on[1]) E.push({ x, y, za: tall(F[a], k), zb: tall(F[b], k), t }); }
    // flaps joined to each other belong together
    const set = new Set([me]); for (let more = true; more;) { more = false; for (const e of E) if (e.x >= 0 && e.y >= 0 && set.has(e.x) !== set.has(e.y)) { set.add(e.x); set.add(e.y); more = true; } }
    const on = E.filter(e => set.has(e.x) || set.has(e.y)); if (!on.length) return null; const all = on.flatMap(e => [e.za, e.zb]), lo = Math.min(...all), hi = Math.max(...all), a = (hi - lo + 1) / 2; if (a < MANY) return null;
    const id = [...set].map(j => s.l1[j].id).sort((p, q) => p - q).join(), old = (s.pinch ||= []).find(g => g.id === id); if (old) return old;
    // it goes on as far as the flaps reach along the line, also where they only lie beside each other there
    F.forEach((f, i) => { if (set.has(flap(i))) for (const p of f.poly) { const q = ap(f.M[k], p), x = q[0] - l.o[0], y = q[1] - l.o[1]; if (Math.abs(y * l.d[0] - x * l.d[1]) < a * EPS * 1.25) on.push({ x: 0, y: 0, t: [x * l.d[0] + y * l.d[1]] }); } });
    const t = on.flatMap(e => e.t), t0 = Math.min(...t), z = on.flatMap(e => [[e.x, e.za], [e.y, e.zb]]).filter(q => q[0] < 0).map(q => q[1]), g = { id, p: [l.o[0] + l.d[0] * t0, l.o[1] + l.d[1] * t0], d: [l.d[0], l.d[1]], n: [-l.d[1], l.d[0]], l: Math.max(...t) - t0, mid: (lo + hi) / 2, a, range: new Map(), fresh: [...set].every(j => !s.l0.some(q => q.id === s.l1[j].id && q.ang)) };
    // layers of the body that are joined to one of those on the same line are drawn along with it
    if (z.length) { const R = [Math.min(...z), Math.max(...z)], t1 = t0 + g.l, near = rest.filter(e => e.za !== e.zb && Math.max(...e.t) > t0 - 1e-4 && Math.min(...e.t) < t1 + 1e-4), into = q => q > R[0] - .01 && q < R[1] + .01; for (let more = true; more;) { more = false; for (const e of near) if (into(e.za) !== into(e.zb)) { R[0] = Math.min(R[0], e.za, e.zb); R[1] = Math.max(R[1], e.za, e.zb); more = true; } } g.range.set(-1, R); }
    s.pinch.push(g); return g;
  }
  _on(e, [a, b]) { return [e.a.c0, e.a.c1].every(c => { const p = this.V[this.corners[c][1]], L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L; return Math.abs(sdist(a, b, p)) < 1e-4 && t > -1e-4 && t < 1 + 1e-4; }); }
  // which steps fold or unfold this edge, and when it first appears
  _activity(e) {
    e.active = new Uint8Array(this.n); e.birth = 1e9;
    if (!e.b) { e.birth = -1; return; }
    const A = this.faces[e.a.face], B = this.faces[e.b.face];
    const folded = k => A.M[k].some((x, i) => Math.abs(x - B.M[k][i]) > 1e-6);
    this.steps.forEach((s, i) => {
      let on = false;
      if (s.kind === 'pre') { s.inner.forEach((r, j) => { if (folded(r.k1) !== folded(r.k0)) (e.parts ||= {})[i] = j; }); }
      for (let k = s.k0 + 1; k <= s.k1; k++) if (folded(k) !== folded(k - 1)) on = true;
      if (s.kind === 'q') for (const l of s.l1) if (A.tags.has(l.id) !== B.tags.has(l.id)) {
        const o = s.l0.find(x => x.id === l.id); if (!o || o.ang !== l.ang) on = true;
      }
      if (on) { e.active[i] = 1; if (e.birth > i) e.birth = i; }
    });
    if (this.old.some(l => this._on(e, l))) e.birth = -1;
  }
  // Several layers folded over one line make one crease: which of them can be seen from above (1) and from below (2), before and after step i
  facing(i, part = -1) {
    const s = this.steps[i], r = part >= 0 ? s.inner[part] : s, E = this.edges.filter(e => e.b && e.active[i] && (part < 0 || (e.parts && e.parts[i] === part))), out = new Map(E.map(e => [e, 0]));
    [r.k0, r.k1].forEach((k, n) => {
      const L = E.map(e => { const A = this.faces[e.a.face], B = this.faces[e.b.face], z = [A.z[k], B.z[k]]; return { e, seg: [e.a.c0, e.a.c1].map(c => ap(A.M[k], this.V[this.corners[c][1]])), hi: Math.max(...z), lo: Math.min(...z) }; });
      for (const p of L) { let up = 1, dn = 2; for (const q of L) if (q !== p && overlapSeg(...p.seg, ...q.seg)) { if (q.hi > p.hi + .01) up = 0; if (q.lo < p.lo - .01) dn = 0; } out.set(p.e, out.get(p.e) + (up + dn) * (n ? 4 : 1)); }
    });
    return out;
  }
  // The pressed shape of the stack in a resting state: [step after which it rests] or [null, flat state]
  press([i, k]) {
    take(this);
    const P = this.presses ||= new Map(); while (i >= 0 && i !== null && this.steps[i].kind === 'hold') i--; const s = i === null || i < 0 ? null : this.steps[i], q = s && s.kind === 'q'; if (i !== null) k = s ? s.k1 : 0; const key = q ? 'q' + i : k;
    if (!P.has(key)) {
      const fit = u => smooth(Math.min(1, Math.abs(u.l.ang) / .4)), at = j => q && s.flap && s.flap.get(this.faces[j]);
      P.set(key, new Press(this, { k, level: j => { const u = at(j), z = tall(this.faces[j], k); return u ? z + (u.zb - z) * fit(u) : this.faces[j].z[k]; }, raise: j => { const u = at(j); return u ? (u.zb - tall(this.faces[j], k)) * fit(u) : 0; }, part: j => { const u = at(j); return u ? u.j : -1; }, pivot: j => { const u = at(j); return u ? [(u.own + (u.l.o[2] - u.own) * fit(u)) / EPS, u.own / EPS] : null; }, hinges: q ? s.pinch : [] }));
    }
    return P.get(key);
  }
  // position of a paper point with every flap in its place at the end of step i (i = -1: the start)
  _rest(i, f, p, z = 1) {
    if (i < 0) return this._flat(f, p, 0, z);
    const s = this.steps[i];
    if (s.kind === 'hold') return this._rest(i - 1, f, p, z);
    if (s.kind === 'q') return this._q(s, 1, f, p, z);
    return this._flat(f, p, s.k1, z);
  }
  _flat(f, p, k, z, h = null) { const q = ap(f.M[k], p); return [q[0], q[1], z ? z * (h ?? high(f, k, q)) * EPS : 0]; }   // z: 0 leaves the thickness of the paper out
  // flaps standing out of the plane; on the way there they curl towards the hand that leads them
  _q(s, t, f, p, z = 1) {
    const u = s.flap && s.flap.get(f), turned = u ? smooth(Math.min(1, Math.abs((s.l0[u.j] ? s.l0[u.j].ang : 0) * (1 - t) + u.l.ang * t) / .4)) : 0, z0 = f.lean ? high(f, s.k0, ap(f.M[s.k0], p)) : f.z[s.k0], zk = z0 + ((f.lean ? high(f, s.k1, ap(f.M[s.k1], p)) : f.z[s.k1]) - z0) * t;
    let h0 = u ? zk + (u.za + (u.zb - u.za) * t - zk) * turned : zk; if (z && !this.raw && s.pinch && s.pinch.length) h0 = this._drawn(s, t, f, p, u ? u.j : -1, h0);
    let v = this._flat(f, p, s.k0, z, h0); const at = v;
    for (let j = s.l1.length - 1; j >= 0; j--) if (f.tags.has(s.l1[j].id)) {
      const l = s.l1[j], a0 = s.l0[j] ? s.l0[j].ang : 0, go = l.ang - a0;
      if (go && t > 0 && t < 1 && s.curl && !s.solve) {
        const nx = -l.d[1], ny = l.d[0], d = (v[0] - l.o[0]) * nx + (v[1] - l.o[1]) * ny, k = Math.sign(go) * 0.55 * Math.sin(Math.PI * t);
        if (d > 1e-6) { const c = Math.cos(k * d), e = Math.sin(k * d), x = e / k - v[2] * e - d; v = [v[0] + nx * x, v[1] + ny * x, (1 - c) / k + v[2] * c]; }
      }
      if (u && j === u.j && !this.thin) {
        const h = u.own + (l.o[2] - u.own) * turned, d = Math.max(0, Math.min(1, ((at[1] - l.o[1]) * l.d[0] - (at[0] - l.o[0]) * l.d[1]) / (u.len * .5)));
        v = l.bend ? bendAbout(v, [l.o[0], l.o[1], h], l.d, a0 + go * t, l.bend) : rotAbout(v, [l.o[0], l.o[1], h], l.d, a0 + go * t); v[2] += (u.own - h) * (1 - smooth(d));
      } else v = l.bend ? bendAbout(v, this.thin ? [l.o[0], l.o[1], 0] : l.o, l.d, a0 + go * t, l.bend) : rotAbout(v, this.thin ? [l.o[0], l.o[1], 0] : l.o, l.d, a0 + go * t);
    }
    return qrot(s.p0 === s.p1 ? s.p0 : qslerp(s.p0, s.p1, t), v);
  }
  // height of a point whose stack draws together where it bends; the hands close it a little ahead of the turn
  _drawn(s, t, f, p, part, h) {
    const q = ap(f.M[s.k0], p); for (const g of s.pinch) { const R = g.range.get(part); if (!R || part < 0 && (h < R[0] - .01 || h > R[1] + .01)) continue; const x = q[0] - g.p[0], y = q[1] - g.p[1], a = x * g.d[0] + y * g.d[1], b = x * g.n[0] + y * g.n[1], o = a < 0 ? a : a > g.l ? a - g.l : 0; h = g.mid + (h - g.mid) * (1 + (pinch(Math.hypot(o, b), thick(g.mid, ...R)) - 1) * (g.fresh ? close(t) : 1)); } return h;
  }
  // positions (and layer offsets) of a set of paper points at time t in [0,1] of step i
  // set: { n, f: facet index, x, y } ; the first points are always the facet corners
  eval(i, t, set, out, lay) {
    take(this);
    const { f: F, x: X, y: Y, n } = set, faces = this.faces; let act = null, u = 0; this.raw = !!set.raw;   // raw: without the drawing together at lifted lines, which the drawing adds itself
    if (t > 0 && t < 1) { const A = this.acts(i); let w = t * A.T, j = 0; while (j < A.length - 1 && w > A[j].T) w -= A[j++].T; act = A[j]; u = Math.min(1, w / act.T); this.now = { act, u }; } else this.now = null;
    if (t >= 1 && this.steps[i].motion && this.steps[i].motion.type === 'cut') { act = this.acts(i)[0]; u = 1; }   // what was cut off has been taken away
    if (act && act.solve) { // moving corners come from the solver; everything else follows its facet
      const P = this._keys(i, act.ease(u)), C = this.corners.length;
      for (let k = 0; k < n; k++) for (let d = 0; d < 3; d++) {
        lay[k * 3 + d] = 0;
        if (k < C) { out[k * 3 + d] = P[k * 3 + d]; continue; }
        const g = set.fan, a = g[k * 5], b = g[k * 5 + 1], f = faces[F[k]]; let c = 0; for (let q = f.start; q < f.start + f.v.length; q++) c += P[q * 3 + d] / f.v.length;
        out[k * 3 + d] = P[a * 3 + d] * g[k * 5 + 2] + P[b * 3 + d] * g[k * 5 + 3] + c * g[k * 5 + 4];
      }
      return out;
    }
    if (act) { act.begin(u); const o = [0, 0, 0, 0, 0, 0, 0]; for (let k = 0; k < n; k++) { act.point(F[k], faces[F[k]], X[k], Y[k], o); for (let d = 0; d < 3; d++) { const l = this.thin ? 0 : o[d + 3]; out[k * 3 + d] = o[d] + l; lay[k * 3 + d] = l; } if (!this.thin) lay[k * 3 + 2] -= o[6]; } return out; }
    const st = t <= 0 ? i - 1 : i;
    for (let k = 0; k < n; k++) {
      const f = faces[F[k]], p = [X[k], Y[k]], b = this._rest(st, f, p, 0), a = !this.thin ? this._rest(st, f, p) : b;
      for (let d = 0; d < 3; d++) { out[k * 3 + d] = a[d]; lay[k * 3 + d] = a[d] - b[d]; }
    }
    return out;
  }
  // Where the layer above would be: how the points `list` of a set move for one layer more in the stack before (A) and after (B) the act.
  // Pressed folds use this to draw layers together the way the act itself stacks them.
  stack(act, set, list, at, A, B) {
    take(this);
    const k0 = act.from[1], k1 = act.into[1], up = act.up ||= [k0, k1].map(k => this.faces.map(f => { const g = Object.create(f); g.z = f.z.slice(); g.z[k]++; if (f.lean && f.lean[k]) { const [a, b, c] = f.lean[k]; g.lean = f.lean.slice(); g.lean[k] = [a, b, c + 1]; } return g; })), o = [0, 0, 0, 0, 0, 0, 0], { f: F, x: X, y: Y } = set;
    for (const k of list) [A, B].forEach((out, q) => { const j = F[k]; act.point(j, up[q][j], X[k], Y[k], o); for (let d = 0; d < 3; d++) out[k * 3 + d] = o[d] + o[d + 3] - at[k * 3 + d]; });
  }
  // which way the upper side of the flat model points during step i
  upward(i, t) { const s = this.steps[i]; return s && s.kind === 'q' ? qrot(s.p0 === s.p1 ? s.p0 : qslerp(s.p0, s.p1, t), [0, 0, 1]) : [0, 0, 1]; }
  // how many folds a person makes, not counting turning the paper or the final gathering
  get folds() { return this.steps.reduce((n, s) => n + (s.kind === 'flat' ? (s.whole ? 0 : s.moves.length) : s.kind === 'pre' ? s.inner.length : s.kind === 'keys' ? s.parts.length : s.kind === 'rigid' ? { squash: 2, petal: 3, frog: 3, gather: 2 * s.motion.n + 1, crimp: 2 * (s.motion.ends || []).length, cut: 0 }[s.motion.type] ?? 4 : s.kind === 'q' ? s.l1.length - s.l0.length : 0), 0); }
  acts(i) { take(this); return this.steps[i].acts || (this.steps[i].acts = buildActs(this, i)); }
  seconds(i) { return this.acts(i).T; }
  // work on the physics of step i for a few milliseconds; true once it is ready to play
  prepare(i, ms = 4) {
    const end = performance.now() + ms; take(this);
    for (const a of this.acts(i)) while (a.sheet && !a.sheet.done) { a.gen = a.gen || a.sheet.run(); a.gen.next(); if (performance.now() > end) return false; }
    if (this.acts(i).some(a => a.solve) && !this.steps[i].keys) this._solve(i);
    return true;
  }
  sample(i, t, out = new Float32Array(this.corners.length * 3)) { return this.eval(i, t, this.cset, out, this.clay); }
  _keys(i, t) {
    const s = this.steps[i], out = this.a_, K = s.keys || this._solve(i), n = K.frames.length - 1, j = Math.min(n - 1, Math.floor(t * n)), u = t * n - j, F = K.frames[j], G = K.frames[j + 1];
    for (let c = 0; c < this.corners.length; c++) { const v = this.corners[c][1] * 3; for (let d = 0; d < 3; d++) out[c * 3 + d] = F[v + d] + (G[v + d] - F[v + d]) * u + K.oa[c * 3 + d] * (1 - t) + K.ob[c * 3 + d] * t; }
    return out;
  }
  // ignoring layer thickness, how far apart do facets pull at shared corners?
  gap(i, t) {
    this.thin = true; const P = this.sample(i, t), seen = new Map(); let g = 0; this.thin = false;
    this.corners.forEach(([, v], c) => {
      const q = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
      if (seen.has(v)) { const r = seen.get(v); g = Math.max(g, Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2])); } else seen.set(v, q);
    });
    return g;
  }
  // Box corners flex a little while the walls go up: keep every length, stay close to the plain rotation.
  _solve(i) {
    take(this);
    const s = this.steps[i], N = this.V.length, C = this.corners, K = 48;
    const weld = P => { const o = new Float64Array(N * 3), n = new Uint16Array(N); C.forEach(([, v], c) => { n[v]++; for (let d = 0; d < 3; d++) o[v * 3 + d] += P[c * 3 + d]; }); return o.map((x, k) => x / n[(k / 3) | 0]); };
    const at = t => { const P = new Float64Array(C.length * 3); C.forEach(([f, v], c) => P.set(this._q(s, t, this.faces[f], this.V[v]), c * 3)); return P; };
    const PA = at(0), PB = at(1), A = weld(PA), B = weld(PB);
    const oa = PA.map((x, k) => x - A[C[(k / 3) | 0][1] * 3 + k % 3]), ob = PB.map((x, k) => x - B[C[(k / 3) | 0][1] * 3 + k % 3]);
    const seen = new Set(), cons = [], frames = [A]; let worst = 0;
    for (const f of this.faces) for (let a = 0; a < f.v.length; a++) for (let b = a + 1; b < f.v.length; b++) {
      const u = Math.min(f.v[a], f.v[b]), v = Math.max(f.v[a], f.v[b]), key = u * 65536 + v;
      if (seen.has(key)) continue; seen.add(key);
      cons.push([u, v, Math.hypot(this.V[u][0] - this.V[v][0], this.V[u][1] - this.V[v][1])]);
    }
    for (let k = 1; k < K; k++) {
      const g = weld(at(k / K)), x = g.slice();
      for (let it = 0; it < 600; it++) {
        let off = 0;
        if (it < 40) for (let j = 0; j < x.length; j++) x[j] += (g[j] - x[j]) * 0.04;
        for (const [u, v, L] of cons) {
          const a = u * 3, b = v * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.hypot(dx, dy, dz) || 1e-9, e = (l - L) / l / 2; off = Math.max(off, Math.abs(l - L));
          x[a] += dx * e; x[a + 1] += dy * e; x[a + 2] += dz * e; x[b] -= dx * e; x[b + 1] -= dy * e; x[b + 2] -= dz * e;
        }
        if (it > 60 && off < 0.002) break;
      }
      for (const [u, v, L] of cons) worst = Math.max(worst, Math.abs(Math.hypot(x[u * 3] - x[v * 3], x[u * 3 + 1] - x[v * 3 + 1], x[u * 3 + 2] - x[v * 3 + 2]) - L));
      frames.push(x);
    }
    frames.push(B);
    return (s.keys = { frames, oa, ob, strain: worst });
  }
  // resting bounding boxes, used to frame the camera
  _bounds() {
    this.box = [];
    for (let i = 0; i <= this.n; i++) {
      const P = this.sample(Math.max(0, i - 1), i ? 1 : 0), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let k = 0; k < P.length; k++) { lo[k % 3] = Math.min(lo[k % 3], P[k]); hi[k % 3] = Math.max(hi[k % 3], P[k]); }
      const c = lo.map((x, d) => (x + hi[d]) / 2); let r = 0;
      for (let k = 0; k < P.length; k += 3) r = Math.max(r, Math.hypot(P[k] - c[0], P[k + 1] - c[1], P[k + 2] - c[2]));
      this.box.push({ c, r, lo, hi });
    }
  }
}
