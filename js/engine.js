// Paper-folding engine.
//
// The sheet is a set of convex facets in flat "paper" coordinates. A flat-folded
// state gives every facet a 2D isometry (M) plus a layer height (z). Simple folds
// cut facets along a line and rotate one side rigidly by 180 degrees, so nothing
// stretches or tears. Reverse folds and box corners need the paper to flex midway;
// those are solved with length-preserving position-based dynamics.

export const EPS = 0.0028;            // thickness of one layer (paper is ~2 units wide)
const TOL = 1e-6;
const DEG = Math.PI / 180;

/* ---------- small maths ---------- */
const ap = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[4], m[2] * p[0] + m[3] * p[1] + m[5]];
const inv = (m, q) => { const x = q[0] - m[4], y = q[1] - m[5]; return [m[0] * x + m[2] * y, m[1] * x + m[3] * y]; };
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[0] * b[4] + a[1] * b[5] + a[4], a[2] * b[4] + a[3] * b[5] + a[5]];
function reflection(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const c = (dx * dx - dy * dy) / l, s = 2 * dx * dy / l;
  return [c, s, s, -c, a[0] - c * a[0] - s * a[1], a[1] - s * a[0] + c * a[1]];
}
function spin(deg) { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [c, -s, s, c, 0, 0]; }
const ID = [1, 0, 0, 1, 0, 0];
// signed distance; positive on the left of a->b
function sdist(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / Math.hypot(dx, dy);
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
function qslerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  if (d > 0.9999) return b;
  const h = Math.acos(d), k = Math.sin(h), u = Math.sin((1 - t) * h) / k, v = s * Math.sin(t * h) / k;
  return a.map((x, i) => x * u + b[i] * v);
}
function qrot(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const cen = P => { let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } return [x / P.length, y / P.length]; };
const inside = (P, p, tol = 1e-7) => { for (let i = 0; i < P.length; i++) if (sdist(P[i], P[(i + 1) % P.length], p) < -tol) return false; return true; };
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
function polysOverlap(P, Q) { // convex, separating axis, with a margin
  for (const [A, B] of [[P, Q], [Q, P]]) {
    const s = Math.sign(area(A));
    for (let i = 0; i < A.length; i++) {
      const a = A[i], b = A[(i + 1) % A.length];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7) continue;
      let sep = true;
      for (const q of B) if (s * sdist(a, b, q) > 1e-4) { sep = false; break; }
      if (sep) return false;
    }
  }
  return true;
}
const PAPERS = {
  square: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
  diamond: [[0, -1], [1, 0], [0, 1], [-1, 0]],
};
export const rect = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];

/* ---------- builder: the vocabulary models are written in ---------- */
export class Paper {
  constructor() { this.start(PAPERS.square); }
  start(poly) {
    if (typeof poly === 'string') poly = PAPERS[poly];
    this.faces = [{ poly, M: [ID], z: [0], tags: new Set() }];
    this.order = [this.faces[0]];
    this.k = 0; this.steps = []; this.nid = 0; this.lifts = []; this.pose_ = [0, 0, 0, 1]; this.marks = []; this.flatUp = false;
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
  _layers() { // lowest free height for every facet, respecting the stacking order
    const pts = this.order.map(f => f.poly.map(p => ap(this._M(f), p))), z = [];
    for (let i = 0; i < pts.length; i++) {
      let h = 0;
      for (let j = 0; j < i; j++) if (z[j] >= h && polysOverlap(pts[i], pts[j])) h = z[j] + 1;
      z[i] = h;
    }
    const mid = (Math.max(...z)) / 2;
    this.order.forEach((f, i) => { f.z[this.k] = z[i] - mid; });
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
  // Inside (or outside) reverse fold: the tip keeps its stacking but its two halves
  // turn inside out, landing between (or around) the layers they hang from.
  rev(text, list, out = false) {
    if (!Array.isArray(list[0][0])) list = [list];
    const k0 = this.k, parts = [];
    for (const [a, b, m, n = 1, o = {}] of list) {
      const s = this._select(a, b, m, n, o), id = ++this.nid, R = reflection(a, b);
      const tip = this.order.filter(f => s.set.has(f)), A = tip.map(f => Math.abs(area(f.poly)));
      const tot = A.reduce((x, y) => x + y, 0); let best = 1e9, cut = 1, acc = 0;
      A.forEach((x, i) => { acc += x; if (Math.abs(acc - tot / 2) < best) { best = Math.abs(acc - tot / 2); cut = i + 1; } });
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
      const iH = out ? Math.max(...ix(hiP)) + 1 : Math.min(...ix(hiP));
      const iL = out ? Math.min(...ix(loP)) : Math.max(...ix(loP)) + 1;
      if (iH < iL) throw Error('reverse fold halves are interleaved');
      // everything stacked outside the opening is pushed outwards with it
      const top = Math.min(...ix(hiP)), bot = Math.max(...ix(loP));
      stay.forEach((f, i) => { if (i >= top) f.tags.add('H' + id); else if (i <= bot) f.tags.add('L' + id); });
      const size = Math.max(...tip.flatMap(f => f.poly.map(p => Math.abs(sdist(a, b, ap(f.M[this.k - 1], p))))));
      stay.splice(iH, 0, ...high); stay.splice(iL, 0, ...low);
      this.order = stay; this._layers();
      parts.push({ id, a: s.a, b: s.b, size, touching: new Set([...hiP, ...loP]) });
    }
    return this._step(text, { kind: 'keys', k0, k1: this.k, parts });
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
      this.lifts.push({ id, o: [s.a[0], s.a[1], 0], d: [(s.b[0] - s.a[0]) / L, (s.b[1] - s.a[1]) / L, 0], ang: sg * it.deg * DEG });
    }
    this.flatUp = true;
    return this._step(text, { kind: 'q', k0, k1: this.k, l0, l1: this.lifts.map(l => ({ ...l })), p0: this.pose_, p1: this.pose_, solve });
  }
  // Stand the finished model up (degrees about x, then y, then z).
  pose(text, rx = 0, ry = 0, rz = 0) {
    const p0 = this.pose_;
    this.pose_ = qmul(qaxis(0, 0, 1, rz), qmul(qaxis(0, 1, 0, ry), qmul(qaxis(1, 0, 0, rx), p0)));
    this.flatUp = true;
    return this._step(text, { kind: 'q', k0: this.k, k1: this.k, l0: this.lifts, l1: this.lifts, p0, p1: this.pose_ });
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
  // Sheets whose whole motion is known in closed form: facets + position(facet, point, t).
  sheet(facets, fn) {
    this.faces = facets.map(f => ({ poly: f.poly, data: f, M: [ID], z: [0], tags: new Set() })); this.order = this.faces.slice(); this.fn = fn; this.flatUp = true;
    return this;
  }
  bend(text, t0, t1) { return this._step(text, { kind: 'fn', k0: 0, k1: 0, t0, t1 }); }
}

/* ---------- compiled model ---------- */
export function compile(def) {
  const p = new Paper(); def.build(p);
  return new Model(p, def);
}

class Model {
  constructor(p, def) {
    Object.assign(this, { def, faces: p.faces, steps: p.steps, fn: p.fn });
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
    this.n = this.steps.length;
    for (const e of this.edges) this._activity(e);
    this.marks = p.marks.map(m => ({ ...m, face: this.faces.indexOf(this.faces.find(f => inside(f.poly, m.p, 1e-6) && (f === m.face || f.M.every((M, k) => M === m.face.M[k])))) }));
    this.a_ = new Float64Array(this.corners.length * 3);
    this._bounds();
  }
  // which steps fold or unfold this edge, and when it first appears
  _activity(e) {
    e.active = new Uint8Array(this.n); e.birth = 1e9;
    if (!e.b) { e.birth = -1; return; }
    const A = this.faces[e.a.face], B = this.faces[e.b.face];
    if (this.fn) { e.birth = 0; e.active[0] = 1; return; }
    const folded = k => A.M[k].some((x, i) => Math.abs(x - B.M[k][i]) > 1e-6);
    this.steps.forEach((s, i) => {
      let on = false;
      for (let k = s.k0 + 1; k <= s.k1; k++) if (folded(k) !== folded(k - 1)) on = true;
      if (s.kind === 'q') for (const l of s.l1) if (A.tags.has(l.id) !== B.tags.has(l.id)) {
        const o = s.l0.find(x => x.id === l.id); if (!o || o.ang !== l.ang) on = true;
      }
      if (on) { e.active[i] = 1; if (e.birth > i) e.birth = i; }
    });
  }
  // exact position of a paper point on facet f
  _flat(f, p, k, z) { const q = ap(f.M[k], p); return [q[0], q[1], z * EPS]; }
  _pt(i, t, f, p) {
    const s = this.steps[i];
    switch (s.kind) {
      case 'flat': return this._mv(f, p, s.k0, s.k1, s.moves, s.seq, t);
      case 'pre': {
        const n = s.inner.length, j = Math.min(n - 1, Math.floor(t * n)), u = t * n - j, r = s.inner[j];
        return this._mv(f, p, r.k0, r.k1, [r.move], false, u < 0.5 ? u * 2 : 2 - u * 2);
      }
      case 'unfold': { const n = s.to - s.from + 1, u = (1 - t) * n, j = Math.min(n - 1, Math.floor(u)); return this._pt(s.from + j, u - j, f, p); }
      case 'q': {
        let v = this._flat(f, p, s.k0, f.z[s.k0] + (f.z[s.k1] - f.z[s.k0]) * t);
        for (let j = s.l1.length - 1; j >= 0; j--) if (f.tags.has(s.l1[j].id)) {
          const l = s.l1[j], a0 = s.l0[j] ? s.l0[j].ang : 0; v = rotAbout(v, l.o, l.d, a0 + (l.ang - a0) * t);
        }
        return qrot(s.p0 === s.p1 ? s.p0 : qslerp(s.p0, s.p1, t), v);
      }
      case 'keys': return this._flat(f, p, t < 0.5 ? s.k0 : s.k1, f.z[t < 0.5 ? s.k0 : s.k1]);
      case 'hold': return i ? this._pt(i - 1, 1, f, p) : this._flat(f, p, 0, 0);
      case 'fn': return this.fn(f.data, p, s.t0 + (s.t1 - s.t0) * t);
    }
  }
  _mv(f, p, k0, k1, moves, seq, t) {
    if (seq) {
      const j = Math.min(moves.length - 1, Math.floor(t * moves.length));
      return this._mv(f, p, k0 + j, k0 + j + 1, [moves[j]], false, t * moves.length - j);
    }
    const m = moves.find(m => f.tags.has(m.id)), z0 = f.z[k0], z1 = f.z[k1];
    if (!m) return this._flat(f, p, k0, z0 + (z1 - z0) * t);
    const v = this._flat(f, p, k0, z0 + ((m.spin ? z1 : -z1) - z0) * t);
    return rotAbout(v, m.o, m.d, m.ang * t);
  }
  // positions of every facet corner at time t in [0,1] of step i
  sample(i, t, out = new Float32Array(this.corners.length * 3)) {
    const s = this.steps[i];
    if (s.kind === 'unfold') { const n = s.to - s.from + 1, u = (1 - t) * n, j = Math.min(n - 1, Math.floor(u)); return this.sample(s.from + j, u - j, out); }
    if ((s.kind === 'keys' || s.solve) && t > 0 && t < 1) {
      const K = s.keys || this._solve(i), n = K.frames.length - 1, j = Math.min(n - 1, Math.floor(t * n)), u = t * n - j, F = K.frames[j], G = K.frames[j + 1];
      const up = K.ride[j][0] * (1 - u) + K.ride[j + 1][0] * u, dn = K.ride[j][1] * (1 - u) + K.ride[j + 1][1] * u;
      for (let c = 0; c < this.corners.length; c++) { const v = this.corners[c][1] * 3, side = K.outer.get(this.corners[c][0]); for (let d = 0; d < 3; d++) out[c * 3 + d] = F[v + d] + (G[v + d] - F[v + d]) * u + K.oa[c * 3 + d] * (1 - t) + K.ob[c * 3 + d] * t; if (side) out[c * 3 + 2] += side > 0 ? up : dn; }
      return out;
    }
    for (let c = 0; c < this.corners.length; c++) {
      const [f, v] = this.corners[c], q = this._pt(i, t, this.faces[f], this.V[v]);
      out[c * 3] = q[0]; out[c * 3 + 1] = q[1]; out[c * 3 + 2] = q[2];
    }
    return out;
  }
  // ignoring layer thickness, how far apart do facets pull at shared corners?
  gap(i, t) {
    const z = this.faces.map(f => f.z); this.faces.forEach(f => { f.z = f.z.map(() => 0); });
    const P = this.sample(i, t), seen = new Map(); let g = 0;
    this.corners.forEach(([, v], c) => {
      const q = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
      if (seen.has(v)) { const r = seen.get(v); g = Math.max(g, Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2])); } else seen.set(v, q);
    });
    this.faces.forEach((f, j) => { f.z = z[j]; });
    return g;
  }
  _solve(i) {
    const s = this.steps[i], N = this.V.length, C = this.corners, K = 24;
    const weld = P => { const o = new Float64Array(N * 3), n = new Uint16Array(N); C.forEach(([, v], c) => { n[v]++; for (let d = 0; d < 3; d++) o[v * 3 + d] += P[c * 3 + d]; }); return o.map((x, k) => x / n[(k / 3) | 0]); };
    const save = s.solve; s.solve = false;
    const PA = Float64Array.from(this.sample(i, 0)), PB = Float64Array.from(this.sample(i, 1)); s.solve = save;
    const A = weld(PA), B = weld(PB);
    if (s.kind === 'keys') for (let k = 2; k < A.length; k += 3) A[k] = B[k] = 0; // keep each layer's full height in the offsets
    const oa = PA.map((x, k) => x - A[C[(k / 3) | 0][1] * 3 + k % 3]), ob = PB.map((x, k) => x - B[C[(k / 3) | 0][1] * 3 + k % 3]);
    const seen = new Set(), cons = [];
    for (const f of this.faces) for (let a = 0; a < f.v.length; a++) for (let b = a + 1; b < f.v.length; b++) {
      const u = Math.min(f.v[a], f.v[b]), v = Math.max(f.v[a], f.v[b]), key = u * 65536 + v;
      if (seen.has(key)) continue; seen.add(key);
      cons.push([u, v, Math.hypot(this.V[u][0] - this.V[v][0], this.V[u][1] - this.V[v][1])]);
    }
    // Paper away from the fold line stays put; only the line itself and the tip flex.
    // Front layers keep to the front and back layers to the back; the ridge they share stays between.
    const free = new Float64Array(N).fill(1), outer = new Map(), front = new Uint8Array(N), behind = new Uint8Array(N);
    if (s.kind === 'keys') for (const f of this.faces) {
      const r = s.parts.find(r => f.tags.has(r.id));
      const fr = r ? f.tags.has('h' + r.id) : s.parts.some(r => f.tags.has('H' + r.id)), bk = r ? !fr : s.parts.some(r => f.tags.has('L' + r.id));
      for (const v of f.v) { if (fr) front[v] = 1; if (bk) behind[v] = 1; }
    }
    let local = false;
    if (s.kind === 'keys') {
      const near = new Uint8Array(N), held = new Uint8Array(N);
      C.forEach(([fi, v]) => {
        const f = this.faces[fi], q = ap(f.M[s.k0], this.V[v]), mine = s.parts.filter(r => f.tags.has(r.id));
        if (mine.length) near[v] = 1; else held[v] = 1;
      });
      const small = Math.max(...s.parts.map(r => r.size)) < 0.62;
      if (small) for (let v = 0; v < N; v++) if (held[v] && !near[v]) free[v] = 0.04;
      // layers beyond the flexing ones ride outwards so nothing pokes through them
      this.faces.forEach((f, fi) => {
        if (s.parts.some(r => f.tags.has(r.id)) || f.v.some(v => near[v])) return;
        const up = s.parts.some(r => f.tags.has('H' + r.id)), dn = s.parts.some(r => f.tags.has('L' + r.id));
        if (up !== dn) { local = small; outer.set(fi, up ? 1 : -1); if (small) for (const v of f.v) free[v] = 0; }
      });
    }
    const guide = t => {
      const P = new Float64Array(C.length * 3);
      if (s.kind === 'q') { s.solve = false; P.set(this.sample(i, t)); s.solve = save; return weld(P); }
      const sn = Math.sin(Math.PI * t), th = Math.PI * t;
      C.forEach(([fi, v], c) => {
        const f = this.faces[fi]; let q = ap(f.M[s.k0], this.V[v]), z = 0;
        for (const r of s.parts) {
          if (f.tags.has(r.id)) {
            const d = sdist(r.a, r.b, q), L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), nx = -(r.b[1] - r.a[1]) / L, ny = (r.b[0] - r.a[0]) / L, k = d * (Math.cos(th) - 1);
            q = [q[0] + nx * k, q[1] + ny * k]; z += (f.tags.has('h' + r.id) ? 1 : -1) * (0.55 * d + Math.min(0.06, r.size * 0.2)) * sn;
          } else if (Math.abs(sdist(r.a, r.b, q)) < 3e-5 || free[v] === 1) { const h = Math.min(0.06, r.size * 0.2) * sn; if (f.tags.has('H' + r.id)) z += h; else if (f.tags.has('L' + r.id)) z -= h; }
        }
        P[c * 3] = q[0]; P[c * 3 + 1] = q[1]; P[c * 3 + 2] = z;
      });
      return weld(P);
    };
    const frames = [A], ride = [[0, 0]]; let worst = 0;
    for (let k = 1; k < K; k++) {
      const g = guide(k / K), x = g.slice();
      for (let it = 0; it < 600; it++) {
        let off = 0;
        if (it < 40) for (let j = 0; j < x.length; j++) x[j] += (g[j] - x[j]) * (free[(j / 3) | 0] === 0 ? 1 : free[(j / 3) | 0] < 1 ? 0.5 : 0.04);
        for (const [u, v, L] of cons) {
          if (free[u] + free[v] === 0) continue;
          const a = u * 3, b = v * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.hypot(dx, dy, dz) || 1e-9, e = (l - L) / l / (free[u] + free[v]), w = e * free[u], y = e * free[v]; off = Math.max(off, Math.abs(l - L));
          x[a] += dx * w; x[a + 1] += dy * w; x[a + 2] += dz * w; x[b] -= dx * y; x[b + 1] -= dy * y; x[b + 2] -= dz * y;
        }
        if (local) for (let v = 0; v < N; v++) if (front[v] || behind[v]) { const z = x[v * 3 + 2]; x[v * 3 + 2] = front[v] && behind[v] ? 0 : front[v] ? Math.max(0, z) : Math.min(0, z); }
        if (it > 60 && off < 0.002) break;
      }
      for (const [u, v, L] of cons) worst = Math.max(worst, Math.abs(Math.hypot(x[u * 3] - x[v * 3], x[u * 3 + 1] - x[v * 3 + 1], x[u * 3 + 2] - x[v * 3 + 2]) - L));
      frames.push(x);
      let hi = 0, lo = 0;
      if (outer.size) this.faces.forEach((f, fi) => { if (!outer.has(fi) && !s.parts.some(r => f.tags.has(r.id))) for (const v of f.v) { hi = Math.max(hi, x[v * 3 + 2]); lo = Math.min(lo, x[v * 3 + 2]); } });
      ride.push([hi, lo]);
    }
    frames.push(B); ride.push([0, 0]);
    return (s.keys = { frames, oa, ob, ride, outer, strain: worst });
  }
  // resting bounding boxes, used to frame the camera
  _bounds() {
    this.box = [];
    for (let i = 0; i <= this.n; i++) {
      const P = i === 0 ? this.sample(0, 0) : this.sample(i - 1, 1), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let k = 0; k < P.length; k++) { lo[k % 3] = Math.min(lo[k % 3], P[k]); hi[k % 3] = Math.max(hi[k % 3], P[k]); }
      const c = lo.map((x, d) => (x + hi[d]) / 2); let r = 0;
      for (let k = 0; k < P.length; k += 3) r = Math.max(r, Math.hypot(P[k] - c[0], P[k + 1] - c[1], P[k + 2] - c[2]));
      this.box.push({ c, r, lo, hi });
    }
  }
}

/* ---------- corrugations: pleats swept along a zigzag path ---------- */
// Rulings turn by 2*gamma at each vertex of the path; pleats are `w` wide. With pleat
// slope alpha (90 = flat sheet) the path turns by phi, tan(phi/2) = tan(gamma)/sin(alpha).
export function corrugation({ segs, turns, w, half, clipTo }) {
  const g = turns.map(t => t * DEG), n = segs.length, J = Math.round(2 * half / w);
  const layout = (turn, A, B) => { // centreline, directions
    let d = 0; const dir = [0]; g.forEach((x, i) => dir.push(d += turn(x)));
    const pts = [[0, 0]]; segs.forEach((L, i) => pts.push([pts[i][0] + L * Math.cos(dir[i]), pts[i][1] + L * Math.sin(dir[i])]));
    return { dir, pts };
  };
  const paper = layout(x => 2 * x);
  const mid = cen(paper.pts), P0 = paper.pts.map(p => [p[0] - mid[0], p[1] - mid[1]]);
  const at = (i, side, v) => { // point on ruling v at either end of segment i
    const d = paper.dir[i], j = side ? i + 1 : i, tg = j > 0 && j < n ? Math.tan(g[j - 1]) : 0;
    const s = side ? -v * tg : v * tg;
    return [P0[j][0] + s * Math.cos(d) - v * Math.sin(d), P0[j][1] + s * Math.sin(d) + v * Math.cos(d)];
  };
  const facets = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < J; j++) {
    const v0 = -half + j * w, v1 = v0 + w;
    let poly = [at(i, 0, v0), at(i, 1, v0), at(i, 1, v1), at(i, 0, v1)];
    if (clipTo) for (let k = 0; k < clipTo.length && poly.length > 2; k++) poly = clip(poly, clipTo[k], clipTo[(k + 1) % clipTo.length]);
    if (poly.length < 3 || area(poly) < 1e-5) continue;
    facets.push({ poly, i, j });
  }
  const whole = clipTo ? area(clipTo) : null, sum = facets.reduce((s, f) => s + area(f.poly), 0);
  if (whole && Math.abs(sum - whole) > 1e-3) throw Error(`creases cover ${sum.toFixed(3)} of ${whole}`);
  for (let i = 0; i < n; i++) for (const v of [-half, half]) if (!clipTo && segs[i] - v * ((i ? Math.tan(g[i - 1]) : 0) + (i < n - 1 ? Math.tan(g[i]) : 0)) <= 0) throw Error('creases cross');
  let cache = null, ct = -1;
  const fn = (f, p, t) => {
    if (t !== ct) { // t: 0 flat, 1 fully closed
      const gm = Math.max(0, ...g.map(Math.abs)), amin = Math.min(80 * DEG, gm * 1.12 + 3 * DEG), al = Math.PI / 2 - t * (Math.PI / 2 - amin), sa = Math.sin(al);
      const L = layout(x => 2 * Math.atan(Math.tan(x) / sa)), c = cen(L.pts); let a = 0, b = c;
      cache = { ...L, sa, ca: Math.cos(al), c, a: 0 }; ct = t;
      const q = L.pts[n], th = Math.atan2(q[1] - L.pts[0][1], q[0] - L.pts[0][0]), th0 = Math.atan2(paper.pts[n][1], paper.pts[n][0]);
      cache.r = Math.hypot(q[0] - L.pts[0][0], q[1] - L.pts[0][1]) > 0.2 && Math.abs(g.reduce((x, y) => x + y, 0)) < 1e-6 ? th0 - th : 0;
    }
    const d0 = paper.dir[f.i], x = p[0] - P0[f.i][0], y = p[1] - P0[f.i][1];
    const s = x * Math.cos(d0) + y * Math.sin(d0), v = -x * Math.sin(d0) + y * Math.cos(d0);
    const u = v + half - f.j * w, tri = f.j % 2 ? w - u : u;
    const A = v * cache.sa, Z = (tri - w / 2) * cache.ca, d = cache.dir[f.i], o = cache.pts[f.i];
    const X = o[0] - cache.c[0] + s * Math.cos(d) - A * Math.sin(d), Y = o[1] - cache.c[1] + s * Math.sin(d) + A * Math.cos(d);
    const c = Math.cos(cache.r), e = Math.sin(cache.r);
    return [X * c - Y * e, X * e + Y * c, Z];
  };
  return { facets, fn };
}
