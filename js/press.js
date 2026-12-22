// What pressing a crease does to a stack of layers.
//
// A fold that holds many layers does not end in a square block. Its two sides run in parallel, then curve towards each other and meet
// in one sharp edge, the crease; the layers in between are squeezed together in the same pointed shape. Here every such fold draws the
// layers it holds towards its own middle, the more the closer they are to the crease. The layers only come closer, they never change
// places, so nothing passes through anything.
//
// Where several creases meet, all the layers around that spot are one single point of the sheet. There the stack runs together into a
// point, from all sides. When several such spots lie on top of each other with their layers interleaved, they all share one point.
import { EPS, high, ap } from './engine.js';

const STEP = 8;   // how many layers thicker an uneven fold may get between two cuts across it
export const ROUND = 3, REACH = Math.sqrt((ROUND + 1) ** 2 - ROUND ** 2);   // how slender the point is: the length of the curve in half thicknesses
const TIP = .8;                                                      // half the thickness left at the crease, in layers
const BEHIND = 3;                                                      // by how many layers inner folds stay behind the outer ones there
const APART = 1.35;                                                     // folds that lie back to back keep their round backs on their own side: that many layers
const CONE = [.22, .58, 1], WIDE = [.11, .22, .38, .58, .78, 1], SPOT = [.38, 1];                                             // the same around a point where creases meet
const ROWS = [.1, .28, .58, 1], MANY = [.1, .22, .38, .58, .78, 1], FEW = [.2, .58, 1], LEAST = [.38, 1];                                          // where the drawing cuts the paper to follow the curve
// how much of its height a stack of half thickness a (in layers) keeps at distance r from the line where it bends
// How many lines a bend gets goes by its size: one less than half a millimetre long looks the same with two of them.
const FLAT = 4.5;                                                       // folds that span fewer layers than this stay round: a tenth of a millimetre
const FINE = .014, SMALL = .007, ROUGH = .013;
const rows = g => g.hinge && g.a > 8 ? MANY : g.full || g.reach > FINE ? ROWS : g.reach > SMALL ? FEW : LEAST, rings = t => t.full || t.reach > FINE * 2 ? WIDE : t.reach > SMALL ? CONE : SPOT;
export const pinch = (r, a) => (TIP + (a - TIP) * bow(r / (a * EPS))) / a;
export const thick = (mid, lo, hi) => Math.max(hi - mid, mid - lo) + .5;
export const bow = x => x >= REACH ? 1 : Math.sqrt((ROUND + 1) ** 2 - (REACH - x) ** 2) - ROUND;
// does a panel reach into the rectangle a0..a1, b0..b1?
const meets = (P, a0, a1, b0, b1) => {
  for (const [d, s, c] of [[0, 1, a0], [0, -1, -a1], [1, 1, b0], [1, -1, -b1]]) { const Q = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], u = p[d] * s - c, v = q[d] * s - c; if (u >= 0) Q.push(p); if ((u < 0) !== (v < 0)) { const t = u / (u - v); Q.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); if (Q.length < 3) return false; P = Q; }
  let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - p[1] * q[0]; }); return Math.abs(A) > 1e-9;
};

export class Press {
  // state: { k, level(i), part(i), pivot(i) } - the flat state, the height of every panel in it, the flap it belongs to, and for a panel
  // of a raised flap the height that stays in place while it turns: [in the flap, in the paper it hangs on]; raise(i): how far such a panel
  // is from its place in the flat stack
  // hinges: lines over which a thick stack bends out of the plane, with the layers of each flap and of the body that run over them
  constructor(M, { k, level, part, raise = () => 0, pivot = () => null, hinges = [] }) {
    Object.assign(this, { M, k, level: M.faces.map((_, i) => level(i)), part: M.faces.map((_, i) => part(i)), raise: M.faces.map((_, i) => raise(i)), leans: !!(M.faces[0].lean && M.faces[0].lean[k]) }); const all = [], { leans } = this;
    // level: a panel's place in the order of the stack; high(i, u, v): how high it really lies at a spot, which differs where panels lean
    for (const e of M.edges) {
      if (!e.b) continue; const i = e.a.face, j = e.b.face, A = M.faces[i].M[k], B = M.faces[j].M[k], lo = Math.min(this.level[i], this.level[j]), hi = Math.max(this.level[i], this.level[j]);
      if (this.part[i] !== this.part[j] || !leans && hi - lo < FLAT || A.every((x, d) => Math.abs(x - B[d]) < 1e-6)) continue;
      const [p, q] = [e.a.c0, e.a.c1].map(c => ap(A, M.V[M.corners[c][1]])), under = this.level[i] < this.level[j] ? [i, j] : [j, i], span = Math.max(...[p, q].map(v => this.high(under[1], ...v) - this.high(under[0], ...v))); if (leans && span < FLAT) continue; const l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], c = M.faces[i].poly.reduce((s, v) => { const w = ap(A, v); return [s[0] + w[0], s[1] + w[1]]; }, [0, 0]).map(v => v / M.faces[i].poly.length);
      const n = [-d[1], d[0]], s = (c[0] - p[0]) * n[0] + (c[1] - p[1]) * n[1] < 0 ? -1 : 1; all.push({ p, d, n: [n[0] * s, n[1] * s], l, lo, hi, part: this.part[i], under, span }); 
    }
    // pieces of one crease are one fold, and a fold inside another on the same line follows the outer one
    const same = (g, h) => g.part === h.part && Math.abs(g.d[0] * h.d[1] - g.d[1] * h.d[0]) < 1e-5 && Math.abs((h.p[0] - g.p[0]) * g.n[0] + (h.p[1] - g.p[1]) * g.n[1]) < 1e-4 && g.n[0] * h.n[0] + g.n[1] * h.n[1] > 0, span = (g, h) => [h.p, [h.p[0] + h.d[0] * h.l, h.p[1] + h.d[1] * h.l]].map(v => (v[0] - g.p[0]) * g.d[0] + (v[1] - g.p[1]) * g.d[1]).sort((a, b) => a - b);
    for (let more = true; more;) { more = false; for (let a = 0; a < all.length && !more; a++) for (let b = 0; b < all.length; b++) { const g = all[a], h = all[b]; if (a === b || !same(g, h)) continue; const [u, v] = span(g, h), twin = g.lo === h.lo && g.hi === h.hi && u < g.l + 1e-4 && v > -1e-4 && (!leans || [0, 1].every(q => M.faces[g.under[q]].lean[k].every((x, d) => Math.abs(x - M.faces[h.under[q]].lean[k][d]) < 1e-9))), inner = h.lo >= g.lo && h.hi <= g.hi && u > -1e-4 && v < g.l + 1e-4; if (!twin && !inner) continue; if (twin) { const x = Math.min(0, u), y = Math.max(g.l, v); g.p = [g.p[0] + g.d[0] * x, g.p[1] + g.d[1] * x]; g.l = y - x; } all.splice(b, 1); more = true; break; } }
    // where one side spans empty space, the fold closes around the layers it really holds, not half way between its sides
    const lie = M.faces.map((f, i) => f.poly.map(v => ap(f.M[k], v))), inside = g => { const L = []; lie.forEach((P, i) => { const z = this.level[i]; if (z < g.lo + .4 || z > g.hi - .4 || this.part[i] !== g.part) return; if (meets(P.map(v => [(v[0] - g.p[0]) * g.d[0] + (v[1] - g.p[1]) * g.d[1], (v[0] - g.p[0]) * g.n[0] + (v[1] - g.p[1]) * g.n[1]]), .002, g.l - .002, 1e-4, Math.max(.004, g.reach * .5))) L.push(leans ? this.high(i, ...g.at) : z); }); return L; };
    for (const g of all) { g.at = [g.p[0] + g.d[0] * g.l / 2, g.p[1] + g.d[1] * g.l / 2]; const [lo, hi] = leans ? g.under.map(i => this.high(i, ...g.at)) : [g.lo, g.hi]; g.a = (leans ? g.span : hi - lo) / 2; g.reach = g.a * EPS * REACH; g.mid = (lo + hi) / 2; if (g.a > 1.6) { const L = inside(g); if (L.length) g.mid = Math.max(Math.min(...L), Math.min(Math.max(...L), g.mid)); } }
    // where the number of layers changes along one crease the edge still runs on straight: all its pieces share one height
    const rows = []; if (!leans) for (const g of all) { const near = rows.filter(R => R.some(h => { if (!same(g, h)) return false; const [u, v] = span(g, h); return u < g.l + 1e-3 && v > -1e-3; })); const R = [g, ...near.flat()]; for (const q of near) rows.splice(rows.indexOf(q), 1); rows.push(R); }
    for (const R of rows) { const lo = Math.max(...R.map(g => g.lo)) + TIP, hi = Math.min(...R.map(g => g.hi)) - TIP; if (lo > hi + .01) continue; const w = R.reduce((t, g) => t + g.l, 0), m = Math.max(lo, Math.min(hi, R.reduce((t, g) => t + g.mid * g.l, 0) / w)); for (const g of R) g.mid = m; }
    // where between its two sides the middle of a fold lies
    for (const g of all) { const [lo, hi] = leans ? g.under.map(i => this.high(i, ...g.at)) : [g.lo, g.hi]; g.share = (g.mid - lo) / (hi - lo || 1); }
    for (const { range, id, ...g } of hinges) for (const [part, [lo, hi]] of range) { const a = thick(g.mid, lo, hi); all.push({ ...g, a, lo, hi, part, hinge: id, share: (g.mid - lo) / (hi - lo || 1), reach: a * EPS * REACH }); }
    this.folds = all.sort((g, h) => h.a - g.a);
    // two folds on one line that open to opposite sides, with layers at the same heights, lie back to back
    for (const g of all) g.apart = !g.hinge && all.some(h => { if (h === g || h.hinge || h.part !== g.part || h.lo > g.hi - .01 || h.hi < g.lo + .01 || !same(g, { ...h, n: [-h.n[0], -h.n[1]] })) return false; const [u, v] = span(g, h); return u < g.l - 1e-3 && v > 1e-3; }) ? APART * EPS : 0;
    this.tips = []; const round = new Map(); M.faces.forEach((f, i) => f.v.forEach(v => { if (!round.has(v)) round.set(v, []); round.get(v).push(i); }));
    const spokes = new Map(), rim = new Set(); for (const e of M.edges) { const ends = [e.a.c0, e.a.c1].map(c => M.corners[c][1]); if (!e.b) { ends.forEach(v => rim.add(v)); continue; } const A = M.faces[e.a.face].M[k], B = M.faces[e.b.face].M[k]; if (A.every((x, d) => Math.abs(x - B[d]) < 1e-6)) continue; const [a, b] = ends.map(v => M.V[v]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = ap(A, a), q = ap(A, b); for (const v of ends) { if (!spokes.has(v)) spokes.set(v, []); spokes.get(v).push({ p, d: [(q[0] - p[0]) / l, (q[1] - p[1]) / l], on: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }); } }
    for (const [v, L] of spokes) { const edge = rim.has(v); if (!edge && !this._meet(L)) continue;   // folds that end at the edge of the sheet are no such spot, but they may be part of one
      const held = round.get(v).map(pivot).filter(Boolean), mean = q => held.reduce((s, h) => s + h[q], 0) / held.length, mixed = held.length && held.length < round.get(v).length;   // body and flap meet on the hinge
      for (const part of new Set(round.get(v).map(i => this.part[i]))) { const F = round.get(v).filter(i => this.part[i] === part), z = F.map(i => this.level[i]), to = !mixed ? null : part < 0 ? mean(1) : F.reduce((s, i) => s + pivot(i)[0], 0) / F.length, lo = Math.min(...z, to ?? 1e9), hi = Math.max(...z, to ?? -1e9), p = ap(M.faces[F[0]].M[k], M.V[v]), h = leans ? F.map(i => this.high(i, ...p)) : null, low = h ? Math.min(...h) : lo, top = h ? Math.max(...h) : hi; if (top - low < .4) continue; const w = [0, 0], mid = to ?? (low + top) / 2, a = Math.max(top - mid, mid - low), own = new Map();
        const rays = F.flatMap(i => { const P = M.faces[i].v.map(v => M.V[v]), n = P.length, j = M.faces[i].v.indexOf(v); return [P[(j + 1) % n], P[(j + n - 1) % n]].map(q => { const u = ap(M.faces[i].M[k], q), l = Math.hypot(u[0] - p[0], u[1] - p[1]); return [(u[0] - p[0]) / l, (u[1] - p[1]) / l]; }); }); F.forEach((i, j) => { const [q, r] = [rays[j * 2], rays[j * 2 + 1]], x = q[0] + r[0], y = q[1] + r[1], l = Math.hypot(x, y); if (l > .15) own.set(i, [x / l, y / l]); else { const c = M.faces[i].poly.map(v => ap(M.faces[i].M[k], v)).reduce((s, v) => [s[0] + v[0] - p[0], s[1] + v[1] - p[1]], [0, 0]), e = c[0] * -q[1] + c[1] * q[0] < 0 ? -1 : 1; own.set(i, [-q[1] * e, q[0] * e]); } }); for (const u of rays) { w[0] += u[0]; w[1] += u[1]; }
        const l = Math.hypot(...w) || 1; w[0] /= l; w[1] /= l; this.tips.push({ v, edge, p, part, lo, hi, low, top, mid, to, a, own, reach: a * EPS * REACH, spokes: L, axis: l > 1e-6 && rays.every(u => u[0] * w[0] + u[1] * w[1] > .3) ? w : null }); } }
    this.up = M.faces.map(f => f.M[k][0] * f.M[k][3] - f.M[k][1] * f.M[k][2] > 0 ? EPS : -EPS);   // one layer, seen from the front of each panel
    this.near = M.faces.map((f, i) => { const P = f.poly.map(v => ap(f.M[k], v)); return this.folds.filter(g => { if (g.part !== this.part[i] || this.level[i] < g.lo - .01 || this.level[i] > g.hi + .01) return false; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const v of P) { const x = (v[0] - g.p[0]) * g.d[0] + (v[1] - g.p[1]) * g.d[1], y = (v[0] - g.p[0]) * g.n[0] + (v[1] - g.p[1]) * g.n[1]; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return a < g.l + g.reach && b > -g.reach && c < g.reach && d > -g.reach; }); });
    // the folds whose other side a panel lies on: it belongs to a fold behind them
    this.beyond = M.faces.map((f, i) => { const P = f.poly.map(v => ap(f.M[k], v)); return new Set(this.near[i].filter(g => { if (!g.apart) return false; const Q = P.map(v => [(v[0] - g.p[0]) * g.d[0] + (v[1] - g.p[1]) * g.d[1], (v[0] - g.p[0]) * g.n[0] + (v[1] - g.p[1]) * g.n[1]]); return meets(Q, 0, g.l, -g.reach, 0) && !meets(Q, 0, g.l, 0, g.reach); })); });
    this.single = this.tips; this.tips = this._join(this.single); this.ends = this._ends(this.tips);
    // where two such spots of the same layers lie so close together that they overlap, a coarse drawing would let layers show through each other
    const far = (g, p) => { const a = (p[0] - g.p[0]) * g.d[0] + (p[1] - g.p[1]) * g.d[1], c = Math.max(0, Math.min(g.l, a)); return Math.hypot(p[0] - g.p[0] - g.d[0] * c, p[1] - g.p[1] - g.d[1] * c); }, big = this.tips.filter(t => t.a >= 1.4);
    for (const t of big) t.full = big.some(o => o !== t && o.part === t.part && o.lo < t.hi && o.hi > t.lo && Math.hypot(o.p[0] - t.p[0], o.p[1] - t.p[1]) < o.reach + t.reach); for (const g of this.folds) g.full = big.some(t => t.full && far(g, t.p) < t.reach + g.reach);
  }
  high(i, u, v) { return this.leans ? high(this.M.faces[i], this.k, [u, v]) + this.raise[i] : this.level[i]; }
  // do creases that run in different directions on the sheet meet here? Without those for which `skip` is true
  _meet(L, skip = null) { const on = skip ? L.filter(s => !skip(s)) : L; return on.some(s => Math.abs(s.on[0] * on[0].on[1] - s.on[1] * on[0].on[0]) > 1e-4); }
  _tips(i, skip) { if (!skip) return this.ends[i]; if (this.asked !== skip) { this.asked = skip; this.old = this._ends(this._join(this.single.filter(t => t.edge ? t.spokes.some(s => !skip(s)) : this._meet(t.spokes, skip)))); } return this.old[i]; }
  // spots on top of each other that hold layers of one another become one
  _join(L) {
    L = L.map(t => { const q = { lo: t.lo, hi: t.hi, on: [...t.own.keys()], to: [...t.own.values()].reduce((s, w) => [s[0] + w[0], s[1] + w[1]], [0, 0]) }; return { ...t, v: [t.v], rim: t.edge ? q : null, core: t.edge ? null : q }; });
    const both = (a, b) => a && b ? { lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi), on: [...a.on, ...b.on], to: [a.to[0] + b.to[0], a.to[1] + b.to[1]] } : a || b;
    for (let more = true; more;) { more = false; for (let a = 0; a < L.length && !more; a++) for (let b = a + 1; b < L.length; b++) { const t = L[a], h = L[b]; if (t.part !== h.part || Math.hypot(t.p[0] - h.p[0], t.p[1] - h.p[1]) > 1e-4 || h.hi < t.lo + .01 || h.lo > t.hi - .01) continue;
      t.lo = Math.min(t.lo, h.lo); t.hi = Math.max(t.hi, h.hi); t.low = Math.min(t.low, h.low); t.top = Math.max(t.top, h.top); t.to = t.to == null ? h.to : h.to == null ? t.to : (t.to + h.to) / 2; t.mid = t.to ?? (t.low + t.top) / 2; t.a = Math.max(t.top - t.mid, t.mid - t.low); t.reach = t.a * EPS * REACH; t.axis = null; t.edge = t.edge && h.edge; t.own = new Map([...t.own, ...h.own]); t.v.push(...h.v); t.rim = both(t.rim, h.rim); t.core = both(t.core, h.core); L.splice(b, 1); more = true; break; } }
    // folds that end at the edge of the sheet lie around the others or inside them; those inside stay a little behind
    L = L.filter(t => !t.edge); for (const t of L) { const { rim, core } = t, out = rim && (rim.lo < core.lo && rim.hi > core.hi ? rim : rim.lo > core.lo && rim.hi < core.hi ? core : null), l = out ? Math.hypot(...out.to) : 0, s = l > .3 ? Math.min(BEHIND, t.a / 2) * EPS / l : 0; t.back = s ? [out.to[0] * s, out.to[1] * s] : null; t.in = new Set(s ? (out === rim ? core : rim).on : []); } return L;
  }
  _ends(L) { const { M, k } = this; return M.faces.map((f, i) => { const P = f.poly.map(v => ap(f.M[k], v)); return L.filter(t => t.part === this.part[i] && this.level[i] > t.lo - .01 && this.level[i] < t.hi + .01 && meets(P.map(v => [v[0] - t.p[0], v[1] - t.p[1]]), -t.reach, t.reach, -t.reach, t.reach)); }); }
  // Around a spot where creases meet, which panels have their white side hidden under layers that show the colour to the outside?
  // [panel, corner of the sheet, the next layer over it, a corner of that one, how far around the spot]
  hidden(flip) {
    if (this.hid) return this.hid; const { M, k, level, part, up } = this, out = this.hid = [], F = M.faces.map(f => f.v.map(v => ap(f.M[k], M.V[v]))), dyed = (i, s) => up[i] > 0 === s > 0 === flip;
    const inside = (Q, x, y) => { let a = 0, b = 0; Q.forEach((p, j) => { const q = Q[(j + 1) % Q.length], c = (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); if (c > 1e-9) a = 1; else if (c < -1e-9) b = 1; }); return !(a && b); };
    for (const t of this.tips) for (const i of t.own.keys()) {
      const f = M.faces[i], j = f.v.findIndex(v => t.v.includes(v)), n = f.v.length; if (j < 0) continue; const p = F[i][j], [q, r] = [F[i][(j + 1) % n], F[i][(j + n - 1) % n]].map(w => { const l = Math.hypot(w[0] - p[0], w[1] - p[1]); return [(w[0] - p[0]) / l, (w[1] - p[1]) / l, l]; });
      for (const s of [1, -1]) {
        if (dyed(i, s)) continue;
        let next = -1, all = true; for (const m of [.5, .12, .88]) {
          const x = q[0] * (1 - m) + r[0] * m, y = q[1] * (1 - m) + r[1] * m, l = Math.hypot(x, y) || 1, d = Math.min(t.reach * .5, q[2] * .4, r[2] * .4) / l; let near = -1, far = -1;
          F.forEach((Q, h) => { const z = (level[h] - level[i]) * s; if (h === i || part[h] !== part[i] || z < .3 || !inside(Q, p[0] + x * d, p[1] + y * d)) return; if (near < 0 || z < (level[near] - level[i]) * s) near = h; if (far < 0 || z > (level[far] - level[i]) * s) far = h; });
          if (far < 0 || !dyed(far, s)) { all = false; break; } if (next < 0) next = near;
        }
        if (all) { let c = 0; F[next].forEach((w, h) => { if (Math.hypot(w[0] - p[0], w[1] - p[1]) < Math.hypot(F[next][c][0] - p[0], F[next][c][1] - p[1])) c = h; }); out.push([i, f.v[j], next, M.faces[next].v[c], Math.min(t.reach * 1.2 + .014, q[2] * .45, r[2] * .45)]); }
      }
    }
    return out;
  }
  get key() { return this.folds.map(g => [g.p[0], g.p[1], g.d[0], g.d[1], g.a, g.mid].map(x => x.toFixed(3)).join()).join(';') + this.level.join() + this.tips.length + (this.leans ? '@' + this.k : ''); }
  // The lines on panel i along which it bends, in coordinates of the sheet: n . x = c. They run beside a fold, and around its two ends,
  // where the squeeze fades out in a circle. All layers over one spot get the same lines. With each line goes the rectangle it is meant
  // for: [two directions with their offsets, from where to where in the first, from where to where in the second], and for lines through the middle of a spot that point.
  lines(i) {
    const m = this.M.faces[i].M[this.k], P = this.M.faces[i].poly.map(v => ap(m, v)), out = []; for (const g of this.near[i]) {
      const Q = P.map(v => [(v[0] - g.p[0]) * g.d[0] + (v[1] - g.p[1]) * g.d[1], (v[0] - g.p[0]) * g.n[0] + (v[1] - g.p[1]) * g.n[1]]), R = g.reach, few = rows(g), turn = (x, y, c) => [m[0] * x + m[2] * y, m[1] * x + m[3] * y, c + (g.p[0] - m[4]) * x + (g.p[1] - m[5]) * y], box = [...turn(g.d[0], g.d[1], 0), ...turn(g.n[0], g.n[1], 0)], put = (x, y, c, ...to) => { const u = x * g.d[0] + y * g.n[0], v = x * g.d[1] + y * g.n[1], c0 = c + (g.p[0] - m[4]) * u + (g.p[1] - m[5]) * v; out.push([m[0] * u + m[2] * v, m[1] * u + m[3] * v, c0, [...box, ...to]]); };
      if (meets(Q, -R, g.l + R, 0, R)) for (const r of few) put(0, 1, r * R, -R, g.l + R, 0, R);
      if (meets(Q, -R, g.l + R, -R, 0)) for (const r of few) put(0, -1, r * R, -R, g.l + R, -R, 0);
      const END = g.a > 3 ? [0, ...few] : few;   // a panel that runs on past a thick fold bends exactly where that one ends
      if (meets(Q, -R, 0, -R, R)) for (const r of END) put(-1, 0, r * R, -R, 0, -R, R);
      if (meets(Q, g.l, g.l + R, -R, R)) for (const r of END) put(1, 0, g.l + r * R, g.l, g.l + R, -R, R);
      // a fold between leaning panels gets thicker along the crease: it is cut across, or long triangles would even out the difference in every layer differently
      if (this.leans && g.under && meets(Q, 0, g.l, -R, R)) { const [w0, w1] = [0, g.l].map(a => { const [u, v] = [0, 1].map(d => g.p[d] + g.d[d] * a); return this.high(g.under[1], u, v) - this.high(g.under[0], u, v); }), n = Math.min(6, Math.ceil(Math.abs(w1 - w0) / STEP)); for (let q = 1; q < n; q++) put(1, 0, g.l * q / n, 0, g.l, -R, R); }
    }
    // around a spot where many creases meet every layer gets the same rings, with eight corners or, less than a millimetre wide, with four,
    // also one that only passes over the spot; one of a few layers needs lines across the tip of each panel only
    for (const t of this.ends[i]) {
      if (t.a < 1.4) continue; const own = t.axis || t.own.get(i), R = t.reach, w = t.axis || [...t.own.values()][0], x = t.p[0] - m[4], y = t.p[1] - m[5], W = [], n = t.a < 4 ? 1 : R < ROUGH ? 4 : 8, step = 2 * Math.PI / n, half = n === 1 ? R : R * Math.tan(step / 2);
      if (n === 1) { if (own) W.push(own); } else for (let q = 0; q < n; q++) { const c = Math.cos(q * step), d = Math.sin(q * step); W.push([w[0] * c - w[1] * d, w[0] * d + w[1] * c]); }
      for (const [u, v] of W) { const f = [m[0] * u + m[2] * v, m[1] * u + m[3] * v, x * u + y * v], side = [m[2] * u - m[0] * v, m[3] * u - m[1] * v, y * u - x * v], Q = P.map(p => [(p[0] - t.p[0]) * u + (p[1] - t.p[1]) * v, (p[1] - t.p[1]) * u - (p[0] - t.p[0]) * v]); if (!meets(Q, 0, R, -half, half)) continue; for (const r of rings(t)) out.push([f[0], f[1], f[2] + r * R, [...f, ...side, 0, R, -half, half]]); }
      // and the same directions from the very middle, where the layers run up like a cone
      if (n > 1) for (const [u, v] of W.slice(0, n / 2)) { const f = [m[0] * u + m[2] * v, m[1] * u + m[3] * v, x * u + y * v], l = [m[0], m[1], x, m[2], m[3], y], c = rings(t)[0] * R, D = m[0] * m[3] - m[1] * m[2]; out.push([...f, [...l, -c, c, -c, c], [(m[3] * x - m[1] * y) / D, (m[0] * y - m[2] * x) / D]]); }
    }
    return out;
  }
  // Where a pressed point of panel i lies: [how many layers higher in the stack, how far in x and y on the sheet, how thick the paper
  // still is, from 0 where creases meet to 1, and how far it stays behind other folds in which spot: that spot, x, y]. Layers draw together
  // towards the crease, and the deeper a layer lies in the fold the sooner it turns back, so that each one finds room inside the next.
  // Folds for which `skip` is true are left out.
  shift(i, x, y, skip = null) {
    const G = skip ? this.near[i].filter(g => !skip(g)) : this.near[i], T = this._tips(i, skip); if (!G.length && !T.length) return null; const m = this.M.faces[i].M[this.k], u = m[0] * x + m[1] * y + m[4], v = m[2] * x + m[3] * y + m[5], z0 = this.level[i], z = this.high(i, u, v), on = [], back = [], past = this.beyond[i], ends = g => { if (!g.under || !this.leans) return g.low === undefined ? [g.lo, g.hi] : [g.low, g.top]; const a = Math.max(0, Math.min(g.l, (u - g.p[0]) * g.d[0] + (v - g.p[1]) * g.d[1])); return g.under.map(j => this.high(j, g.p[0] + g.d[0] * a, g.p[1] + g.d[1] * a)); }; let ru = 0, rv = 0;
    for (const g of G) {
      const a = (u - g.p[0]) * g.d[0] + (v - g.p[1]) * g.d[1], b = (u - g.p[0]) * g.n[0] + (v - g.p[1]) * g.n[1], o = a < 0 ? -a : a > g.l ? a - g.l : 0, r = Math.sqrt(o * o + b * b); if (r >= g.reach) continue;
      on.push([g, TIP + (g.a - TIP) * bow(r / (g.a * EPS))]); if (past.has(g) || g.hinge) continue; if (g.apart) { const s = g.apart * (1 - r / g.reach) ** 2; ru += g.n[0] * s; rv += g.n[1] * s; } const [lo, hi] = ends(g), mid = lo + (hi - lo) * g.share, side = z > mid ? hi - mid : mid - lo, deep = Math.max(0, 1 - Math.abs(z - mid) / side) * g.a * EPS * (1 - r / g.reach) ** 2, same = back.find(q => q[0] * g.n[0] + q[1] * g.n[1] > .99999);
      if (same) same[2] = Math.max(same[2], deep); else back.push([g.n[0], g.n[1], deep]);
    }
    let free = 1, thin = 1, tu = 0, tv = 0, heap = null; for (const t of T) { const r = Math.hypot(u - t.p[0], v - t.p[1]); if (r >= t.reach) continue; const w = bow(r / (t.a * EPS)); thin = Math.min(thin, w); on.push([t, w, true]); free = Math.min(free, r / t.reach); if (t.back && t.in.has(i)) { const s = 1 - r / t.reach; tu += t.back[0] * s; tv += t.back[1] * s; heap = t; } }
    if (!on.length) return null; const L = [z0, ...on.flatMap(([g]) => [g.lo, g.hi])], N = [z, ...on.flatMap(([g]) => ends(g))]; let du = 0, dv = 0; for (const q of back) { du += q[0] * q[2]; dv += q[1] * q[2]; }
    // a fold squeezes what others have left of its layers; around a spot all layers shrink alike towards one height
    // and that height has moved along with every fold or spot that holds the whole spot
    const heart = on.map(([g], q) => g.under ? N[1 + q * 2] + (N[2 + q * 2] - N[1 + q * 2]) * g.share : g.mid);
    // where panels lean, a fold is thicker at one end of the crease than at the other: it is squeezed in proportion, so that it stays even along the crease
    if (this.leans) on.forEach((o, q) => { if (o[0].under) { o[3] = Math.max(.5, N[2 + q * 2] - N[1 + q * 2]); if (!o[0].hinge) o[1] *= o[3] / (o[0].a * 2); } });
    on.forEach(([g, want, spot, most = g.a * 2], q) => { const lo = N[1 + q * 2], hi = N[2 + q * 2], mid = spot ? heart[q] : lo + (hi - lo) * g.share, f = spot ? want : g.hinge ? want / g.a : Math.min(1, want * 2 / (Math.min(hi - lo, most) || 1));   // a fold that shares layers with it may have spread them
      for (let j = 0; j < L.length; j++) if (L[j] >= g.lo - .01 && L[j] <= g.hi + .01) N[j] = mid + (N[j] - mid) * f; for (let j = q + 1; j < on.length; j++) { const h = on[j][0]; if (on[j][2] && h.to == null && h.lo >= g.lo - .01 && h.hi <= g.hi + .01) heart[j] = mid + (heart[j] - mid) * f; } });
    du = du * free + ru * thin; dv = dv * free + rv * thin; return [N[0] - z, m[0] * du + m[2] * dv, m[1] * du + m[3] * dv, thin, heap, m[0] * tu + m[2] * tv, m[1] * tu + m[3] * tv];
  }
}
