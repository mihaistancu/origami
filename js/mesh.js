// The paper as a solid body.
//
// The engine says where every point of the sheet is. This file gives the sheet its thickness: a coloured face, a white face and
// the cut edge between them. Panels meet in rounded folds, and where several layers are folded over one line each fold is a little
// wider than the one inside it, so they nest like real paper. No two surfaces ever lie in the same place, and the body has no holes.
//
// For every movement of the hands the paper is cut into small triangles along lines that follow the fold being made, fine beside the
// crease and wider further out. All layers are cut along the same lines, so they bend in the same places and never poke through each other.
import * as THREE from 'three';
import { EPS, MARKS, ap, close, sdist, inside } from './engine.js';
import { bow, REACH } from './press.js';
import { paperMaterial } from './studio.js';

const ARC = 5;                             // points along a rounded fold
const THICK = 0.94 * EPS;                  // layers lie on each other with a hair of air between them
const KNOT = .045;                         // how far a spot where creases meet can reach
const SNAP = 2e-4;                         // points closer than this are one point

const ramp = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const seek = (L, v) => { let a = 0, b = L.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (L[m] <= v) a = m; else b = m - 1; } return a; };
// keeps the part of P where n . x - c has the sign s
const keep = (P, nx, ny, c, s) => {
  const out = []; let p = P[P.length - 1], a = (nx * p[0] + ny * p[1] - c) * s;
  for (const q of P) { const b = (nx * q[0] + ny * q[1] - c) * s; if ((a > 1e-9 && b < -1e-9) || (a < -1e-9 && b > 1e-9)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } if (b >= -1e-9) out.push(q); p = q; a = b; }
  return out;
};
// a list sorted by panel: where the entries of each panel begin
const starts = (list, face, faces) => { const s = new Int32Array(faces + 1); for (let k = 0; k < list.length; k++) s[face(list[k]) + 1]++; for (let f = 0; f < faces; f++) s[f + 1] += s[f]; return s; };
// Triangles of a convex piece that run together in its first point. Further points may lie on the two edges that meet there.
function fan(P, at) {
  const m = P.length, o = at(P[0]), T = [], on = (a, b) => { const p = at(P[a]); return Math.abs(cross(o, p, at(P[b]))) < 1e-6 * Math.hypot(p[0] - o[0], p[1] - o[1]); };
  let i = 1, j = m - 1; while (i + 1 < j && on(1, i + 1)) i++; while (j - 1 > i && on(m - 1, j - 1)) j--;
  if (j === i + 1) { // a wedge: steps from one edge to the other and back
    const far = k => { const p = at(P[k]); return Math.hypot(p[0] - o[0], p[1] - o[1]); }; let a = 1, b = m - 1; T.push([0, a, b]); while (a < i || b > j) if (b === j || (a < i && far(a + 1) < far(b - 1))) T.push([a, ++a, b]); else T.push([a, b - 1, b--]);
  } else { T.push([0, 1, i + 1]); for (let k = 1; k < i; k++) T.push([k, k + 1, i + 1]); for (let k = i + 1; k < j - 1; k++) T.push([0, k, k + 1]); T.push([0, j - 1, m - 1]); for (let k = m - 1; k > j; k--) T.push([j - 1, k - 1, k]); }
  return T.every(([a, b, c]) => cross(at(P[a]), at(P[b]), at(P[c])) > 1e-12) ? T.map(t => t.map(k => P[k])) : null;
}
// Where points fell together, a gap thinner than a hair may be left between two pieces. Every side of a triangle must have a partner, and
// the sides on the rim of the panel belong to the folds: whatever is left over runs around such gaps, and they are closed.
function mend(tris, rims) {
  let size = 64; while (size < tris.length * 4) size *= 2; const keys = new Uint32Array(size), net = new Int8Array(size), mask = size - 1;
  const add = (u, v, w) => { if (u === v) return; const lo = Math.min(u, v), key = lo * 65536 + Math.max(u, v) + 1; let h = Math.imul(key, 0x9e3779b1) >>> 8 & mask; while (keys[h] && keys[h] !== key) h = h + 1 & mask; keys[h] = key; net[h] += u === lo ? w : -w; };
  for (const [a, b, c] of tris) { add(a, b, 1); add(b, c, 1); add(c, a, 1); } for (const R of rims) for (let k = 0; k + 1 < R.length; k++) add(R[k], R[k + 1], -1);
  const next = new Map(); for (let h = 0; h < size; h++) if (net[h]) { const key = keys[h] - 1, u = Math.floor(key / 65536), v = key % 65536, [a, b] = net[h] > 0 ? [v, u] : [u, v]; for (let q = Math.abs(net[h]); q > 0; q--) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); } }
  for (const [a, out] of next) while (out.length) { const loop = [a]; let at = out.pop(); while (at !== a) { loop.push(at); const go = next.get(at); if (!go || !go.length) return; at = go.pop(); } for (let k = 1; k + 1 < loop.length; k++) tris.push([a, loop[k], loop[k + 1]]); }
}
// Cuts a panel into convex pieces along the lines of its grid, if it has one, and along the lines where pressed folds bend it; each of
// those cuts only the pieces that reach into the part of the paper it is meant for. Then finish(marks) joins the pieces to one net.
// marks: points on each of its edges, shared with the neighbour across that edge.
// order: a number for every spot, by which of two equally good ways to halve a piece is chosen: the same one in all layers over that spot,
// or one layer would bulge through the next between their corners.
function cut(poly, grid, lines, order) {
  const n = poly.length, nodes = new Map(), xy = [], lat = [], tris = [], V = [], spots = new Map(), CELL = SNAP * 4; let mix, node;
  if (grid) {
    const { to, at, ds, ss } = grid; node = (i, j) => { const k = i * 4096 + j; if (!nodes.has(k)) { nodes.set(k, xy.length); xy.push(at(ds[i], ss[j])); } return nodes.get(k); };
    // a point of the panel as a mixture of the three corners of the grid triangle it lies in; on a line between two, the one further inside the panel
    const mid = to([poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n]);
    mix = p => { const [d, s] = to(p), l = 1e-6 / (Math.hypot(mid[0] - d, mid[1] - s) || 1), D = d + (mid[0] - d) * l, S = s + (mid[1] - s) * l, i = seek(ds, D), j = seek(ss, S), a = ds[i + 1] - ds[i], b = ss[j + 1] - ss[j], u = Math.max(0, Math.min(1, (d - ds[i]) / a)), v = Math.max(0, Math.min(1, (s - ss[j]) / b)); return (D - ds[i]) / a >= (S - ss[j]) / b ? [node(i, j), node(i + 1, j), node(i + 1, j + 1), 1 - u, u - v, v] : [node(i, j), node(i, j + 1), node(i + 1, j + 1), 1 - v, v - u, u]; };
  } else { // a stiff panel needs three points only
    let best = 0, t = null; for (let p = 1; p < n; p++) for (let q = p + 1; q < n; q++) { const A = cross(poly[0], poly[p], poly[q]); if (A > best) { best = A; t = [poly[0], poly[p], poly[q]]; } } xy.push(...t); lat.push([0, 1, 2]);
    const [a, b, c] = t; mix = p => { const u = cross(a, p, c) / best, v = cross(a, b, p) / best; return [0, 1, 2, 1 - u - v, u, v]; };
  }
  const cell = (x, y) => x * 1048576 + y, put = p => { const key = cell(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)); V.push([...mix(p), p[0], p[1]]); if (!spots.has(key)) spots.set(key, []); spots.get(key).push(V.length - 1); return V.length - 1; };
  const find = p => { const gx = Math.floor(p[0] / CELL), gy = Math.floor(p[1] / CELL); let best = -1, d = SNAP; for (let x = gx - 1; x <= gx + 1; x++) for (let y = gy - 1; y <= gy + 1; y++) for (const k of spots.get(cell(x, y)) || []) { const e = Math.hypot(V[k][6] - p[0], V[k][7] - p[1]); if (e < d) { d = e; best = k; } } return best; };
  let marks, cs, rims, where; const prepare = () => { cs = poly.map(put); rims = marks.map((T, a) => T.map((t, k) => k === 0 ? cs[a] : k === T.length - 1 ? cs[(a + 1) % n] : put([poly[a][0] + (poly[(a + 1) % n][0] - poly[a][0]) * t, poly[a][1] + (poly[(a + 1) % n][1] - poly[a][1]) * t])));
  where = new Map(); rims.forEach((R, a) => R.forEach((id, k) => { if (!where.has(id)) where.set(id, []); where.get(id).push([a, k]); })); };
  const E = poly.map((p, a) => { const q = poly[(a + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p, (q[0] - p[0]) / l, (q[1] - p[1]) / l, l]; });
  // The same spot always gets the same point, whichever piece asks first: otherwise pieces that meet there would not fit together.
  const asked = new Map(), all = new Map(), WIDE = .01, id = p => {
    const gx = Math.floor(p[0] * 1e5), gy = Math.floor(p[1] * 1e5), c = Math.floor(p[0] / WIDE) * 4096 + Math.floor(p[1] / WIDE), list = k => { if (!all.has(c)) all.set(c, []); all.get(c).push([p[0], p[1], k]); return k; }; for (let x = gx - 1; x <= gx + 1; x++) for (let y = gy - 1; y <= gy + 1; y++) for (const q of asked.get(x * 1e7 + y) || []) if (Math.abs(q[0] - p[0]) < 1e-5 && Math.abs(q[1] - p[1]) < 1e-5) return q[0] === p[0] && q[1] === p[1] ? q[2] : list(q[2]);
    const k = settle(p), o = gx * 1e7 + gy; if (!asked.has(o)) asked.set(o, []); asked.get(o).push([p[0], p[1], k]); return list(k);
  };
  const settle = p => {
    for (let a = 0; a < n; a++) { const [o, ux, uy, l] = E[a], t = (p[0] - o[0]) * ux + (p[1] - o[1]) * uy, h = (p[0] - o[0]) * uy - (p[1] - o[1]) * ux; if (Math.abs(h) > 1e-6 || t < -1e-6 || t > l + 1e-6) continue; let best = 0, w = 1e9; marks[a].forEach((m, k) => { const d = Math.abs(m * l - t); if (d < w) { w = d; best = k; } }); return rims[a][best]; }   // on an edge only its marked points count
    const k = find(p); return k < 0 ? put(p) : k;
  };
  let pieces = []; if (!grid) pieces.push(poly); else {
    const { to, at, ds, ss } = grid, Q = poly.map(to), lo = [0, 1].map(d => Math.min(...Q.map(p => p[d]))), hi = [0, 1].map(d => Math.max(...Q.map(p => p[d]))), turned = cross(at(0, 0), at(1, 0), at(0, 1)) < 0;
    for (let i = Math.max(0, seek(ds, lo[0]) - 1); i < ds.length - 1 && ds[i] < hi[0]; i++) for (let j = Math.max(0, seek(ss, lo[1]) - 1); j < ss.length - 1 && ss[j] < hi[1]; j++) for (const T of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) {
      if (turned) T.reverse(); const C = T.map(([a, b]) => at(ds[a], ss[b])); let P = poly;
      for (let k = 0; k < 3 && P.length > 2; k++) { const a = C[k], b = C[(k + 1) % 3], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (a[1] - b[1]) / l, ny = (b[0] - a[0]) / l; P = keep(P, nx, ny, nx * a[0] + ny * a[1], 1); }
      if (P.length > 2) { pieces.push(P); lat.push(T.map(([a, b]) => node(a, b))); }
    }
  }
  const rough = pieces.slice(), ball = P => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of P) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2]; };
  const far = (P, B) => { for (let k = 0; k < 2; k++) { const u = B[k * 3], v = B[k * 3 + 1], c = B[k * 3 + 2]; let lo = 1e9, hi = -1e9; for (const p of P) { const x = u * p[0] + v * p[1] - c; if (x < lo) lo = x; if (x > hi) hi = x; } if (hi < B[6 + k * 2] + 1e-6 || lo > B[7 + k * 2] - 1e-6) return true; } return false; };
  // most lines pass most pieces at a distance: a ball around each piece tells that at once
  const balls = pieces.map(ball); for (const [nx, ny, c, box] of lines) for (let w = 0, m = pieces.length; w < m; w++) {
    const [x, y, r] = balls[w], d = nx * x + ny * y - c; if (d > r || d < -r) continue; const e = box[0] * x + box[1] * y - box[2]; if (e + r < box[6] || e - r > box[7]) continue; const f = box[3] * x + box[4] * y - box[5]; if (f + r < box[8] || f - r > box[9]) continue;
    const P = pieces[w]; let a = 0, b = 0; for (const p of P) { const d = nx * p[0] + ny * p[1] - c; if (d > 1e-9) a = 1; else if (d < -1e-9) b = 1; } if (!a || !b || far(P, box)) continue;
    const Q = keep(P, nx, ny, c, -1); balls[w] = ball(pieces[w] = keep(P, nx, ny, c, 1)); pieces.push(Q); balls.push(ball(Q));
  }
  // where the pieces touch the edges of the panel: for each edge how far along it
  const along = E.map(([o, ux, uy, l]) => { const T = []; for (const P of pieces) for (const p of P) { const x = p[0] - o[0], y = p[1] - o[1], t = x * ux + y * uy; if (Math.abs(x * uy - y * ux) < 1e-6 && t > 0 && t < l) T.push(t / l); } return T; });
  // points of other pieces that lie on the way from p to q
  const between = (p, q, u, v) => {
    const x = q[0] - p[0], y = q[1] - p[1], l = Math.sqrt(x * x + y * y), L = [], up = Math.abs(y) > Math.abs(x), a = up ? 1 : 0, [s, e] = p[a] < q[a] ? [p, q] : [q, p], m = (e[1 - a] - s[1 - a]) / (e[a] - s[a] || 1);
    // along the way, cell by cell
    for (let i = Math.floor((s[a] - 1e-6) / WIDE), i1 = Math.floor((e[a] + 1e-6) / WIDE); i <= i1; i++) {
      const f = s[1 - a] + (Math.max(s[a], i * WIDE) - s[a]) * m, g = s[1 - a] + (Math.min(e[a], (i + 1) * WIDE) - s[a]) * m;
      for (let j = Math.floor((Math.min(f, g) - 2e-6) / WIDE), j1 = Math.floor((Math.max(f, g) + 2e-6) / WIDE); j <= j1; j++) { const C = all.get(up ? j * 4096 + i : i * 4096 + j); if (C) for (const w of C) { const b = w[0] - p[0], c = w[1] - p[1], h = b * y - c * x; if (h > 1e-6 * l || h < -1e-6 * l) continue; const t = (b * x + c * y) / l; if (t > 1e-6 && t < l - 1e-6 && w[2] !== u && w[2] !== v) L.push([t, w[2]]); } }
    }
    return L.length > 1 ? L.sort((a, b) => a[0] - b[0]).map(w => w[1]) : L.map(w => w[1]);
  };
  const lies = (p, a) => { const [o, ux, uy] = E[a]; return Math.abs((p[0] - o[0]) * uy - (p[1] - o[1]) * ux) < 2e-6; };   // is it really on that edge of the panel?
  return { along, finish: given => { marks = given; prepare(); const peaks = new Set([...cs, ...lines.filter(l => l[4]).map(l => id(l[4]))]), net = pieces.map(P => P.map(id)); pieces.forEach((P, w) => {
    const ids = [], first = [], last = []; P.forEach((p, j) => { const k = net[w][j]; if (ids[ids.length - 1] !== k) { ids.push(k); first.push(p); last.push(p); } else last[last.length - 1] = p; }); while (ids.length > 1 && ids[0] === ids[ids.length - 1]) { ids.pop(); first[0] = first.pop(); last.pop(); } if (ids.length < 2) return;   // points that fall together: where the run of them begins and ends
    // points marked on the edge by the neighbour that lie between two corners of this piece
    const full = [], from = []; ids.forEach((u, k) => { from.push(full.length); full.push(u); const v = ids[(k + 1) % ids.length], A = where.get(u), B = where.get(v); if (A && B) for (const [a, x] of A) for (const [b, y] of B) if (a !== b || !lies(last[k], a) || !lies(first[(k + 1) % ids.length], a)) continue; else if (Math.abs(x - y) > 1) { for (let q = x + Math.sign(y - x); q !== y; q += Math.sign(y - x)) full.push(rims[a][q]); return; } else return; if (lines.length) for (const q of between(last[k], first[(k + 1) % ids.length], u, v)) if (full[full.length - 1] !== q) full.push(q); });
    if (ids.length === 2) { const n = full.length, h = full.indexOf(ids[1]); if (h === n - h && full.slice(1, h).every((k, j) => k === full[n - 1 - j])) return; }   // a strip without width, with the same points on both sides
    // the paper runs to a peak where creases meet: there the triangles fan out from that point
    const m = full.length, at = k => [V[k][6], V[k][7]]; let best = -1, root = 0;
    const tip = full.findIndex(k => peaks.has(k)), T = tip < 0 || new Set(full).size < m ? null : fan(full.map((_, k) => full[(tip + k) % m]), at); if (T) { tris.push(...T); return; }
    // the corners alone decide how it is halved; points on the way between them then divide the triangles they lie on
    const c = ids.length, sure = new Set(full).size === m, P2 = ids.map(at); if (c < 7 && sure) for (let r = 0; r < c; r++) { let w = 1e9; for (let k = 1; k + 1 < c; k++) w = Math.min(w, cross(P2[r], P2[(r + k) % c], P2[(r + k + 1) % c])); if (w > best * (best > 0 ? 1.03 : .97) || w > best * .97 && best > 0 && order(P2[r]) > order(P2[root])) { best = Math.max(best, w); root = r; } }
    const way = k => full.slice(from[k] + 1, k + 1 < c ? from[k + 1] : m), split = (a, ab, b, bc, c, ca) => { if (ab.length) { split(a, [], ab[0], [], c, ca); split(ab[0], ab.slice(1), b, bc, c, []); } else if (bc.length || ca.length) split(b, bc, c, ca, a, []); else tris.push([a, b, c]); };
    if (best > 1e-9) for (let k = 1; k + 1 < c; k++) { const a = root, b = (root + k) % c, d = (root + k + 1) % c; split(ids[a], k === 1 ? way(a) : [], ids[b], way(b), ids[d], k + 2 === c ? way(d) : []); }
    else if (m === 3) tris.push(full);
    else { const c = put([full.reduce((s, k) => s + V[k][6], 0) / m, full.reduce((s, k) => s + V[k][7], 0) / m]); full.forEach((k, j) => tris.push([c, k, full[(j + 1) % m]])); }
  }); mend(tris, rims); const plain = []; for (const P of rough) { const q = P.map(id).filter((k, j, L) => k !== L[(j + 1) % L.length]); for (let k = 1; k + 1 < q.length; k++) plain.push(q[0], q[k], q[k + 1]); } return { xy, V, tris, lat, rims, plain }; } };
}
const spread = (lo, hi, h) => { const n = Math.max(1, Math.ceil((hi - lo) / h)); return Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n); };
// fine beside the fold (0), wider further out, and the last line exactly at the edge of the paper
const lines = (lo, hi, fine, wide) => {
  const side = far => { const L = []; let h = fine, x = 0; while (far - x > h * 1.5) { x += h; L.push(x); h = Math.min(wide, h * 1.28); } if (far > 1e-5) L.push(far); return L; };
  const out = [...side(-lo).map(v => -v).reverse(), 0, ...side(hi)]; if (out.length < 2) out.push(fine); return out;
};
// even along the crease, wider before and after it
const rows = (lo, hi, h, span) => {
  if (!span || h >= .06) return spread(lo, hi, h); const a = Math.max(lo, span[0] - h), b = Math.min(hi, span[1] + h); if (b - a < h) return spread(lo, hi, h);
  const side = far => { const L = []; let w = h, x = 0; while (far - x > w * 1.5) { x += w; L.push(x); w = Math.min(.06, w * 1.28); } if (far > 1e-5) L.push(far); return L; };
  return [...side(a - lo).map(v => a - v).reverse(), ...spread(a, b, h), ...side(hi - b).map(v => b + v)];
};

// The body of the paper for one movement of the hands.
class Body {
  constructor(...how) { this.known = new Map(); this.work = this._build(...how); }
  *_build(model, act, presses) {
    const V = model.V, G = act && act.grid, cuts = new Map(), edgeOf = this.edgeOf = new Map();
    model.edges.forEach((e, i) => { e.id_ = i; edgeOf.set(e.a.c0, e); if (e.b) edgeOf.set(e.b.c0, e); });
    const grids = model.faces.map((F, i) => {
      const g = G && G(i); if (!g) return {};
      const M = F.M[g.k], det = M[0] * M[3] - M[1] * M[2], to = p => { const q = ap(M, p), x = q[0] - g.o[0], y = q[1] - g.o[1]; return [x * g.n[0] + y * g.n[1], x * g.e[0] + y * g.e[1]]; }, at = (d, s) => { const x = g.o[0] + g.n[0] * d + g.e[0] * s - M[4], y = g.o[1] + g.n[1] * d + g.e[1] * s - M[5]; return [(M[3] * x - M[1] * y) / det, (M[0] * y - M[2] * x) / det]; };
      return { to, at, g };
    });
    { const seen = new Map(); grids.forEach((q, i) => { if (!q.g) return; if (!seen.has(q.g)) seen.set(q.g, [1e9, -1e9, 1e9, -1e9]); const b = seen.get(q.g); for (const v of model.faces[i].v) { const [d, s] = q.to(V[v]); b[0] = Math.min(b[0], d); b[1] = Math.max(b[1], d); b[2] = Math.min(b[2], s); b[3] = Math.max(b[3], s); } });
      for (const [g, b] of seen) { g.ds = lines(b[0], b[1], g.fine, g.wide); g.ss = rows(b[2] - 1e-6, b[3] + 1e-6, g.along, g.span); } grids.forEach(q => { if (q.g) { q.ds = q.g.ds; q.ss = q.g.ss; } }); }
    const bends = model.faces.map((_, i) => { const out = []; for (const L of presses.map(p => p.lines(i))) for (const l of L) { const o = out.find(o => Math.abs(o[0] * l[1] - o[1] * l[0]) < 1e-5 && Math.abs(o[2] * Math.sign(o[0] * l[0] + o[1] * l[1]) - l[2]) < SNAP); out.push(o ? [o[0], o[1], o[2], l[3], l[4]] : l); } return out; });
    const parts = []; for (let i = 0; i < model.faces.length; i++) { const M = model.faces[i].M[presses[presses.length - 1].k]; parts.push(cut(model.faces[i].v.map(v => V[v]), grids[i].g ? grids[i] : null, bends[i], p => { const q = ap(M, p); return q[0] * .8011 + q[1] * .5985; })); yield; }
    // the points on an edge, the same for the panels on both sides
    for (const e of model.edges) { const p = V[model.corners[e.a.c0][1]], r = V[model.corners[e.a.c1][1]], l = Math.hypot(r[0] - p[0], r[1] - p[1]), side = s => parts[s.face].along[s.c0 - model.faces[s.face].start], out = side(e.a).slice(); if (e.b) for (const t of side(e.b)) out.push(1 - t); out.sort((a, b) => a - b); const t = [0]; for (const x of out) if ((x - t[t.length - 1]) * l > SNAP && x * l > SNAP * 2 && (1 - x) * l > SNAP * 2) t.push(x); t.push(1); cuts.set(e, t); }
    // the panels
    const f = [], x = [], y = [], verts = [], vf = [], top = [], lat = [], cast = [], rims = new Map();
    for (let i = 0; i < model.faces.length; i++) { const F = model.faces[i]; yield;
      const n = F.v.length, poly = F.v.map(v => V[v]), marks = poly.map((_, j) => { const e = edgeOf.get(F.start + j), t = cuts.get(e); return e.a.face === i && e.a.c0 === F.start + j ? t : t.map(v => 1 - v).reverse(); }), n0 = f.length, v0 = verts.length, r = parts[i].finish(marks);
      for (const p of r.xy) { f.push(i); x.push(p[0]); y.push(p[1]); } for (const p of r.V) { verts.push([p[0] + n0, p[1] + n0, p[2] + n0, p[3], p[4], p[5]]); vf.push([i, p[6], p[7]]); }
      for (const t of r.tris) top.push(t[0] + v0, t[1] + v0, t[2] + v0); for (const k of r.plain) cast.push(k + v0); for (const t of r.lat) lat.push(t[0] + n0, t[1] + n0, t[2] + n0); r.rims.forEach((l, j) => rims.set(F.start + j, l.map(k => k + v0)));
    } yield;
    this.set = { n: f.length, f: Int32Array.from(f), x: Float64Array.from(x), y: Float64Array.from(y), raw: true }; this.lat = Int32Array.from(lat);
    this.flat = top.slice();
    const n = this.n = verts.length; this.mixI = Int32Array.from(verts.flatMap(v => v.slice(0, 3))); this.mixW = Float32Array.from(verts.flatMap(v => v.slice(3))); this.vf = vf;
    // Folds. A pair is one spot on a crease as both panels see it; a rounded arc joins the two.
    const pairs = this.pairs = [], quads = [], pairAt = new Map(), raw = [];
    for (const e of model.edges) {
      const A = rims.get(e.a.c0); if (!e.b) { for (let k = 0; k + 1 < A.length; k++) raw.push([A[k], A[k + 1]]); continue; }
      const D = rims.get(e.b.c0).slice().reverse(), p0 = pairs.length, m = A.length; A.forEach((a, k) => { const u = Math.max(0, k - 1), v = Math.min(m - 1, k + 1); pairs.push({ a, d: D[k], e, a0: A[u], a1: A[v], d0: D[u], d1: D[v], x: 0, y: 0, z: 0 }); }); pairAt.set(e.a.c1, p0 + m - 1); pairAt.set(e.b.c1, p0);   // by the corner at which the edge arrives
      for (let k = 0; k + 1 < m; k++) quads.push([p0 + k, p0 + k + 1, e]);
    }
    const arc = p => n + p * ARC, chain = p => [pairs[p].a, ...Array.from({ length: ARC }, (_, k) => arc(p) + k), pairs[p].d], cv = c => rims.get(c)[0];
    // The spot where several creases meet: the panels and folds around it leave a tiny opening, which is closed.
    const around = new Map(); model.corners.forEach(([, v], c) => { if (!around.has(v)) around.set(v, []); around.get(v).push(c); });
    const into = new Map(); for (const F of model.faces) for (let j = 0; j < F.v.length; j++) into.set(F.start + (j + 1) % F.v.length, F.start + j);   // corner -> the edge arriving there
    const fills = this.fills = []; let next = n + pairs.length * ARC; const ends = []; this.meet = [...around.values()].map(l => l.map(cv)); this.corner = new Map(); model.corners.forEach((c, k) => { if (!this.corner.has(c[1])) this.corner.set(c[1], []); this.corner.get(c[1]).push(cv(k)); });
    // where a sheet has been cut, several pieces meet at one spot: each runs from one free edge to another
    for (const list of around.values()) { const free = list.filter(c => !edgeOf.get(c).b); for (const first of free.length ? free : [list[0]]) {
      const loop = []; let c = first, closed = false;
      for (let g = 0; g <= list.length; g++) {
        const e = edgeOf.get(into.get(c)); if (!e.b) { loop.push(cv(c)); break; }
        const fromA = e.a.c1 === c, ch = chain(pairAt.get(c)); loop.push(...(fromA ? ch : ch.reverse()).slice(0, -1)); c = fromA ? e.b.c0 : e.a.c0; if (c === first) { closed = true; break; }
      }
      if (closed) { if (loop.length > 2) fills.push({ at: next++, loop, v: model.corners[first][1], own: list.map(cv), folds: list.map(c => ({ e: edgeOf.get(into.get(c)), p: pairAt.get(c) })) }); } else if (loop.length > 1) ends.push(loop);
    } }
    // the points beside such a spot, which follow it: [point, which of the corners it belongs to, how far from it]
    { const at = new Map(); fills.forEach(f => { f.near = []; f.room = KNOT; f.own.forEach((k, j) => { const i = vf[k][0]; if (!at.has(i)) at.set(i, []); at.get(i).push([f, j, vf[k][1], vf[k][2]]); for (const v of model.faces[i].v) { const d = Math.hypot(V[v][0] - vf[k][1], V[v][1] - vf[k][2]); if (d > 1e-6) f.room = Math.min(f.room, d * .45); } }); });
      for (let k = 0; k < n; k++) for (const [f, j, x, y] of at.get(vf[k][0]) || []) { const r = Math.hypot(vf[k][1] - x, vf[k][2] - y); if (r < f.room) f.near.push(k, j, r); } }
    yield; const N = next; this.P = new Float32Array(N * 3); this.N = new Float32Array(N * 3); this.L = new Float32Array(f.length * 3); this.Q = new Float32Array(f.length * 3); this.off = new Float32Array(f.length * 3); this.S = new Float32Array(N).fill(1);

    // What is drawn. A point of a panel knows its panel, a point of a fold its crease as well: [panel, which edge of it, 0 panel 1 fold 2 cut edge].
    const src = [], sheet = [], tag = [], pairOf = [], slot = e => e.a.c0 - model.faces[e.a.face].start, vert = (k, u, v, a, b, c, p = -1) => { src.push(k); sheet.push(u, v); tag.push(a, b, c); pairOf.push(p); return src.length - 1; };
    for (let k = 0; k < n; k++) vert(k, vf[k][1], vf[k][2], vf[k][0], 0, 0);
    { const seen = new Map(), at = (p, j, e) => { const key = p * 8 + j; if (!seen.has(key)) { const q = vf[pairs[p].a]; seen.set(key, vert(chain(p)[j], q[1], q[2], e.a.face, slot(e), 1, p)); } return seen.get(key); };
      for (const [p, q, e] of quads) for (let j = 0; j <= ARC; j++) { const a = at(p, j, e), d = at(p, j + 1, e), c = at(q, j + 1, e), b = at(q, j, e); top.push(a, d, c, a, c, b); } }
    this.hubs = []; this.rings = []; for (const { at, loop } of fills) { const q = vf[loop[0]], o = this.hubs.push(src.length) && vert(at, q[1], q[2], q[0], 0, 3), r = loop.map(k => vert(k, q[1], q[2], q[0], 0, 3)); this.rings.push(r); r.forEach((k, i) => top.push(o, k, r[(i + 1) % r.length])); }
    // One set of points serves both faces of the paper: the back is the same net the other way round, pushed to the other side.
    const walls = raw.slice(); for (const l of ends) for (let i = 0; i + 1 < l.length; i++) walls.push([l[i + 1], l[i]]);
    const index = top.slice(), back = []; for (let i = 0; i < top.length; i += 3) back.push(top[i], top[i + 2], top[i + 1]); const side = new Array(src.length).fill(1);
    for (const [a, b] of walls) { const q = [[a, -1], [b, -1], [b, 1], [a, 1]].map(([k, s]) => { side.push(s); const w = vf[k < n ? k : pairs[Math.floor((k - n) / ARC)].a]; return vert(k, w[1], w[2], w[0], 0, 2); }); index.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    const m = this.m = src.length; this.src = Int32Array.from(src); this.net = Uint32Array.from(top, k => src[k]);   // net: the triangles between the points themselves
    this.pairOf = Int32Array.from(pairOf); this.folds = []; pairOf.forEach((p, k) => { if (p >= 0) this.folds.push(k); });
    this.pos = new Float32Array(m * 3); this.nor = new Float32Array(m * 3); this.apex = new Float32Array(m * 4);
    const g = this.geo = new THREE.BufferGeometry(), live = (a, s) => new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage), fix = (a, s) => new THREE.BufferAttribute(Float32Array.from(a), s);
    this.places = [live(this.pos, 3), live(new Float32Array(m * 3), 3)]; g.setAttribute('position', this.places[0]); g.setAttribute('normal', live(this.nor, 3)); g.setAttribute('apex', live(this.apex, 4)); g.setAttribute('was', this.places[1]); g.setAttribute('sheet', fix(sheet, 2)); g.setAttribute('tag', fix(tag, 3)); g.setAttribute('side', fix(side, 1)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
    { const h = this.behind = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(Uint32Array.from(back), 1)); }
    // The same body as the lights see it, drawn once for every light: only the middle of the paper, each fold a plain strip from one panel
    // to the other. A pressed fold is a hundred times smaller than what a shadow can show.
    for (const e of model.edges) if (e.b) { const A = rims.get(e.a.c0), D = rims.get(e.b.c0).slice().reverse(), bent = grids[e.a.face].g || grids[e.b.face].g, K = bent ? A.map((_, k) => k) : [0, A.length - 1]; for (let j = 0; j + 1 < K.length; j++) { const [p, q] = [K[j], K[j + 1]]; cast.push(A[p], D[p], D[q], A[p], D[q], A[q]); } }
    for (const { own } of fills) for (let k = 1; k + 1 < own.length; k++) cast.push(own[0], own[k], own[k + 1]);
    const at = new Map(), I = Uint32Array.from(cast, k => { if (!at.has(k)) at.set(k, at.size); return at.get(k); }); this.cast = Int32Array.from(at.keys()); this.dark = new Float32Array(at.size * 3);
    const s = this.caster = new THREE.InstancedBufferGeometry(); s.setAttribute('position', live(this.dark, 3)); s.setIndex(new THREE.BufferAttribute(I, 1)); s.instanceCount = 1;
  }
  // Places every point of the body: the points of the grid first, then the panels between them, then the folds.
  bend(model, i, t, act, u) {
    const L = model.eval(i, t, this.set, this.L, this.off), Q = this.Q, T = this.lat, P = this.P, N = this.N; Q.fill(0);
    for (let k = 0; k < T.length; k += 3) { const a = T[k] * 3, b = T[k + 1] * 3, c = T[k + 2] * 3, ux = L[b] - L[a], uy = L[b + 1] - L[a + 1], uz = L[b + 2] - L[a + 2], vx = L[c] - L[a], vy = L[c + 1] - L[a + 1], vz = L[c + 2] - L[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1, w = 1 / Math.sqrt(l); for (const p of [a, b, c]) { Q[p] += x * w; Q[p + 1] += y * w; Q[p + 2] += z * w; } }
    for (let k = 0; k < Q.length; k += 3) { const l = Math.sqrt(Q[k] * Q[k] + Q[k + 1] * Q[k + 1] + Q[k + 2] * Q[k + 2]) || 1; Q[k] /= l; Q[k + 1] /= l; Q[k + 2] /= l; }
    this._shape(model, act, u);
    this._press(model, act, u);   // squeezes corners together and works out which way every point faces
    // the lights see the paper where it is drawn: a thick stack is much thinner at its folds, and a shadow from where it is not would fall on it
    { const { cast: C, dark: D, P } = this; for (let j = 0, o = 0; j < C.length; j++) { const q = C[j] * 3; D[o++] = P[q]; D[o++] = P[q + 1]; D[o++] = P[q + 2]; } this.caster.attributes.position.needsUpdate = true; }
    // where the paper runs on smoothly across a crease both sides face the same way; there is no edge where the thumb has not been
    // (without a hard limit between the two, or a spot where the paper is squeezed to almost nothing would flicker)
    if (t > 0) {
      const N = this.N, now = model.now ? model.now.act : null, round = now && now.round;
      for (const p of this.pairs) {
        const a = p.a * 3, d = p.d * 3, ax = N[a], ay = N[a + 1], az = N[a + 2], dx = N[d], dy = N[d + 1], dz = N[d + 2], v = round ? this.vf[p.a] : null, w = v && round(model.faces[v[0]], v[1], v[2]) ? 1 : ramp((ax * dx + ay * dy + az * dz - .7) / .2); if (w <= 0) continue;
        let x = ax + dx * w, y = ay + dy * w, z = az + dz * w, l = Math.sqrt(x * x + y * y + z * z) || 1; N[a] = x / l; N[a + 1] = y / l; N[a + 2] = z / l; x = dx + ax * w; y = dy + ay * w; z = dz + az * w; l = Math.sqrt(x * x + y * y + z * z) || 1; N[d] = x / l; N[d + 1] = y / l; N[d + 2] = z / l;
      }
      for (const S of this.meet) if (S.length > 2) {
        const c = S.map(k => [N[k * 3], N[k * 3 + 1], N[k * 3 + 2]]); S.forEach((k, j) => { let x = 0, y = 0, z = 0; const q = c[j]; for (const m of c) { const w = ramp((m[0] * q[0] + m[1] * q[1] + m[2] * q[2] - .7) / .2); x += m[0] * w; y += m[1] * w; z += m[2] * w; } const l = Math.sqrt(x * x + y * y + z * z) || 1; N[k * 3] = x / l; N[k * 3 + 1] = y / l; N[k * 3 + 2] = z / l; });
      }
    }
  }
  // Where the pressed folds put every point, before a movement (a), after it (b), and what the thumb adds on its way (c): how many layers
  // it changes place in the stack, and how far it moves over the sheet, as a change of the mixture of grid points that places it.
  // the triangle of the grid in which a spot of panel i lies, and how far it is from its corners
  _where(i, x, y) {
    if (!this.cells) { this.cells = []; for (let k = 0; k < this.lat.length; k += 3) (this.cells[this.set.f[this.lat[k]]] ||= []).push(k); }
    const X = this.set.x, Y = this.set.y, T = this.lat; let best = -1e9, r = null;
    for (const k of this.cells[i]) {
      const a = T[k], b = T[k + 1], c = T[k + 2], ux = X[b] - X[a], uy = Y[b] - Y[a], vx = X[c] - X[a], vy = Y[c] - Y[a], D = ux * vy - uy * vx, px = x - X[a], py = y - Y[a], e = (px * vy - py * vx) / D, f = (ux * py - uy * px) / D, m = Math.min(e, f, 1 - e - f);
      if (m > best) { best = m; r = [a, b, c, 1 - e - f, e, f]; if (m > -1e-9) break; }
    }
    return r;
  }
  // Pressing moves a point to another layer and to another spot of its panel. The new spot is looked up on the grid, so that the point
  // follows the bend of the paper however tight it is.
  *_shifts(model, act) {
    const { n, vf, mixI: I, mixW: W, set: { x: X } } = this, A = model.press(act.from), B = model.press(act.into), r = { up: [A.up, B.up], on: [], nodes: [], tips: [A, B].map(p => new Set(p.tips.flatMap(t => t.v))), heaps: [...new Set([A, B])].flatMap(p => p.tips.filter(t => t.v.length > 1)).map(t => ({ t, s: 0, own: t.v.flatMap(v => this.corner.get(v)).filter(k => t.own.has(vf[k][0])), list: t.v.map(v => this.fills.find(f => f.v === v)).filter(Boolean) })) }, seen = new Uint8Array(X.length), fresh = act.fresh || act.pinch; let count = 0;
    const kind = () => ({ z: new Float32Array(n), t: new Float32Array(n).fill(1), behind: [], i: Int32Array.from(I), w: Float32Array.from(W) });
    const put = (o, k, q) => { o.z[k] = q[0]; o.t[k] = q[3]; const [i, x, y] = vf[k]; if (q[4]) o.behind.push({ k, heap: q[4], to: this._where(i, x + q[1] + q[5], y + q[2] + q[6]) }); if (!q[1] && !q[2]) return; const c = this._where(i, x + q[1], y + q[2]); for (let d = 0; d < 3; d++) { o.i[k * 3 + d] = c[d]; o.w[k * 3 + d] = c[d + 3]; } };
    r.a = kind(); r.b = kind(); r.c = fresh ? kind() : r.b; const all = r.c === r.b ? [r.a, r.b] : [r.a, r.b, r.c];
    for (let k = 0; k < n; k++) {
      const [i, x, y] = vf[k], p = A.shift(i, x, y), q = B.shift(i, x, y); if (p) put(r.a, k, p);
      if (q) { if (fresh) { const old = B.shift(i, x, y, fresh); if (old) put(r.b, k, old); put(r.c, k, q); } else put(r.b, k, q); }
      if (p || q) { r.on.push(k); for (let d = 0; d < 3; d++) for (const j of [I[k * 3 + d], ...all.map(o => o.i[k * 3 + d])]) if (!seen[j]) { seen[j] = 1; r.nodes.push(j); } if (++count % 60 === 0) yield; }
    }
    const same = (o, k) => { for (let d = k * 3; d < k * 3 + 3; d++) if (o.i[d] !== I[d] || Math.abs(o.w[d] - W[d]) > 1e-7) return false; return true; };
    r.moved = Uint8Array.from(r.on, k => all.every(o => same(o, k)) ? 0 : 1); r.fresh = new Uint8Array(model.faces.length); const other = k => r.b.z[k] !== r.c.z[k] || r.b.t[k] !== r.c.t[k] || [0, 1, 2].some(d => r.b.i[k * 3 + d] !== r.c.i[k * 3 + d] || r.b.w[k * 3 + d] !== r.c.w[k * 3 + d]); if (r.c !== r.b) for (const k of r.on) if (other(k)) r.fresh[vf[k][0]] = 1;
    r.on = Int32Array.from(r.on); r.span = starts(r.on, k => vf[k][0], model.faces.length); this.known.set(act, r);
  }
  ready(model, act, all = true) {
    if (this.work) { do if (this.work.next().done) { this.work = null; break; } while (all); if (this.work) return false; }
    if (!this.known.has(act)) { if (this.job !== act) { this.job = act; this.jobs = this._shifts(model, act); } do if (this.jobs.next().done) { this.job = null; break; } while (all); if (this.job) return false; }
    return true;
  }
  // Where every point of the panels is, with the folds pressed as far as the thumb has come: until then a fold is round. Panels that lie
  // still since the last picture keep their place.
  _shape(model, act, u) {
    const { a, b, c, on, nodes, up, moved, fresh, span } = this.known.get(act), { L, Q, n, mixI: I, mixW: W, vf, set } = this, F = model.faces, go = u > 0 && u < 1 && act.from[1] !== undefined && on.length > 0, seam = go && c !== b ? act.seam : null;
    const P = this.P0 ||= new Float32Array(n * 3), N = this.O ||= new Float32Array(n * 3), H = this.H0 ||= new Float32Array(n).fill(1); this.H ||= new Float32Array(this.m).fill(1); this.own ||= starts(vf, v => v[0], F.length); this.knot ||= starts(set.f, f => f, F.length);
    if (go) { this.A ||= new Float32Array(L.length); this.B ||= new Float32Array(L.length); model.stack(act, set, nodes, L, this.A, this.B); } const { A, B, own, knot } = this, w = act.ease ? act.ease(u) : u, ahead = act.pinch && !go ? close(w) : 0;
    const last = this.last, keep = go && last && last.act === act, test = go ? [L, A, B] : [], olds = keep ? last.in : [];
    const len = (S, q) => { const i = I[q] * 3, j = I[q + 1] * 3, k = I[q + 2] * 3, a = W[q], b = W[q + 1], c = W[q + 2], x = S[i] * a + S[j] * b + S[k] * c, y = S[i + 1] * a + S[j + 1] * b + S[k + 1] * c, z = S[i + 2] * a + S[j + 2] * b + S[k + 2] * c; return Math.min(1, Math.sqrt(x * x + y * y + z * z) / EPS); };
    const { i: ai, w: aw, z: az, t: at } = a, { i: bi, w: bw, z: bz, t: bt } = b, { i: ci, w: cw, z: cz, t: ct } = c, one = b === c;
    for (let f = 0; f < F.length; f++) {
      if (keep && !fresh[f]) { let still = true; for (let m = 0; m < 3 && still; m++) { const X = test[m], Y = olds[m]; for (let j = knot[f] * 3, e = knot[f + 1] * 3; j < e; j++) if (X[j] !== Y[j]) { still = false; break; } } if (still) continue; }
      for (let k = own[f] * 3, e = own[f + 1] * 3; k < e; k += 3) {
        const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, u = W[k], v = W[k + 1], w = W[k + 2], x = Q[a] * u + Q[b] * v + Q[c] * w, y = Q[a + 1] * u + Q[b + 1] * v + Q[c + 1] * w, z = Q[a + 2] * u + Q[b + 2] * v + Q[c + 2] * w, l = Math.sqrt(x * x + y * y + z * z) || 1;
        P[k] = L[a] * u + L[b] * v + L[c] * w; P[k + 1] = L[a + 1] * u + L[b + 1] * v + L[c + 1] * w; P[k + 2] = L[a + 2] * u + L[b + 2] * v + L[c + 2] * w; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l;
      }
      H.fill(1, own[f], own[f + 1]); const ua = up[0][f], ub = up[1][f], part = seam && fresh[f] ? seam : null;
      for (let j = span[f]; j < span[f + 1]; j++) {
        const k = on[j], q = k * 3, r = q + 1, o = q + 2, g = part ? part(F[f], vf[k][1], vf[k][2]) : 1, e = 1 - g, za = az[k], zb = bz[k] * e + cz[k] * g, go3 = go && (moved[j] || at[k] < 1 || bt[k] < 1 || ct[k] < 1), p = go ? go3 ? len(A, q) : 0 : 1 - w, s = go ? go3 ? len(B, q) : 0 : w;
        if (!go || go3) H[k] = Math.max(0, 1 - p * (1 - at[k]) - s * (1 - bt[k] * e - ct[k] * g));
        const i0 = I[q] * 3, i1 = I[r] * 3, i2 = I[o] * 3, w0 = W[q], w1 = W[r], w2 = W[o], lift = go ? 0 : za * p * ua + (ahead ? bz[k] * s + (cz[k] - bz[k]) * ahead : zb * s) * ub;
        if (!moved[j]) { // up or down in the stack only
          if (go) for (let d = 0; d < 3; d++) P[q + d] += za * (A[i0 + d] * w0 + A[i1 + d] * w1 + A[i2 + d] * w2) + zb * (B[i0 + d] * w0 + B[i1 + d] * w1 + B[i2 + d] * w2); else { P[q] += N[q] * lift; P[r] += N[r] * lift; P[o] += N[o] * lift; } continue;
        }
        const a0 = ai[q] * 3, a1 = ai[r] * 3, a2 = ai[o] * 3, x0 = aw[q], x1 = aw[r], x2 = aw[o], c0 = ci[q] * 3, c1 = ci[r] * 3, c2 = ci[o] * 3, z0 = cw[q], z1 = cw[r], z2 = cw[o], rest = 1 - p - s, both = !one && e > 0, b0 = both ? bi[q] * 3 : 0, b1 = both ? bi[r] * 3 : 0, b2 = both ? bi[o] * 3 : 0, y0 = both ? bw[q] : 0, y1 = both ? bw[r] : 0, y2 = both ? bw[o] : 0;
        for (let d = 0; d < 3; d++) {
          const lc = L[c0 + d] * z0 + L[c1 + d] * z1 + L[c2 + d] * z2; let x = p * (L[a0 + d] * x0 + L[a1 + d] * x1 + L[a2 + d] * x2) + s * (both ? e * (L[b0 + d] * y0 + L[b1 + d] * y1 + L[b2 + d] * y2) + g * lc : lc) + rest * P[q + d];
          if (go) { const uc = B[c0 + d] * z0 + B[c1 + d] * z1 + B[c2 + d] * z2; x += za * (A[a0 + d] * x0 + A[a1 + d] * x1 + A[a2 + d] * x2) + zb * (both ? e * (B[b0 + d] * y0 + B[b1 + d] * y1 + B[b2 + d] * y2) + g * uc : uc); } else x += N[q + d] * lift;
          P[q + d] = x;
        }
      }
    }
    if (go) { const c = last && last.in || test.map(X => new Float32Array(X.length)); test.forEach((X, m) => c[m].set(X)); this.last = { act, in: c }; } else if (last) last.act = null;
    this.P.set(P); this.N.set(N); this.H.set(H);
  }
  _press(model, act, u) {
    const { a, b, c, on } = this.known.get(act), knots = this._gather(model, act, u, false); if (!on.length && !knots) return; const { P, N, L, A, B, flat: T, mixI: I, mixW: W, n } = this, F = model.faces, go = u > 0 && u < 1 && act.from[1] !== undefined, seam = go && c !== b ? act.seam : null, w = act.ease ? act.ease(u) : u;
    const mix = (S, i, w, q, d) => S[i[q] * 3 + d] * w[q] + S[i[q + 1] * 3 + d] * w[q + 1] + S[i[q + 2] * 3 + d] * w[q + 2], len = (S, q) => { const i = I[q] * 3, j = I[q + 1] * 3, k = I[q + 2] * 3, a = W[q], b = W[q + 1], c = W[q + 2], x = S[i] * a + S[j] * b + S[k] * c, y = S[i + 1] * a + S[j + 1] * b + S[k + 1] * c, z = S[i + 2] * a + S[j + 2] * b + S[k + 2] * c; return Math.min(1, Math.sqrt(x * x + y * y + z * z) / EPS); };
    // Spots that lie on top of each other belong together only as long as their panels lie flat on one another there: s is 1 then, and 0
    // once they have parted or opened.
    const { heaps } = this.known.get(act); for (const h of heaps) { const m = h.own.length, o = [0, 0, 0]; for (const k of h.own) for (let d = 0; d < 3; d++) o[d] += P[k * 3 + d] / m; let far = 0; for (const k of h.own) far = Math.max(far, Math.hypot(P[k * 3] - o[0], P[k * 3 + 1] - o[1], P[k * 3 + 2] - o[2])); const a = h.own[0] * 3; let flat = 1; for (const k of h.own) flat = Math.min(flat, Math.abs(N[a] * N[k * 3] + N[a + 1] * N[k * 3 + 1] + N[a + 2] * N[k * 3 + 2])); h.s = (1 - ramp(far / EPS - .5)) * ramp((flat - .9) / .08); }
    const behind = (o, w) => { for (const e of o.behind) { const h = heaps.find(h => h.t === e.heap), v = h ? h.s * w(e.k) : 0; if (v < 1e-3) continue; const q = e.k * 3, t = e.to; for (let d = 0; d < 3; d++) P[q + d] += v * (L[t[0] * 3 + d] * t[3] + L[t[1] * 3 + d] * t[4] + L[t[2] * 3 + d] * t[5] - mix(L, o.i, o.w, q, d)); } };
    const part = k => { const v = this.vf[k]; return seam ? seam(F[v[0]], v[1], v[2]) : 1; }, before = k => go ? len(A, k * 3) : 1 - w, after = k => go ? len(B, k * 3) : w;
    behind(a, before); if (b === c) behind(b, after); else { behind(b, k => after(k) * (1 - part(k))); behind(c, k => after(k) * part(k)); }
    if (knots) this._gather(model, act, u, true);
    const O = this.O; N.fill(0, 0, n * 3);
    for (let k = 0; k < T.length; k += 3) { const a = T[k] * 3, b = T[k + 1] * 3, c = T[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; }
    // a panel squeezed to almost nothing, or on its edge, faces the way it would without the squeeze
    for (let k = 0; k < n * 3; k += 3) {
      const x = N[k], y = N[k + 1], z = N[k + 2], l = Math.sqrt(x * x + y * y + z * z), c = l > 1e-12 ? (x * O[k] + y * O[k + 1] + z * O[k + 2]) / l : 0, w = c >= .35 && l >= 2e-8 ? 1 : ramp((c - .1) / .25) * ramp(l / 2e-8);
      if (w === 1) { N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; } else { const v = l > 1e-12 ? w / l : 0, a = O[k] * (1 - w) + x * v, b = O[k + 1] * (1 - w) + y * v, e = O[k + 2] * (1 - w) + z * v, m = Math.sqrt(a * a + b * b + e * e) || 1; N[k] = a / m; N[k + 1] = b / m; N[k + 2] = e / m; }
    }
  }
  // A fold runs from one panel to the other in a smooth bow, leaving each in the direction in which that panel ends.
  // Where creases meet, the corners of all panels are one point of the sheet: they are drawn together there, also while panels turn.
  _gather(model, act, u, go) {
    const { tips: [from, into], heaps } = this.known.get(act), { P, vf } = this, todo = []; let any = false;
    for (const f of this.fills) {
      const a = from.has(f.v), b = into.has(f.v); if (!a && !b) continue; if (!go) return true; const m = f.own.length, v = vf[f.own[0]];
      const on = u <= 0 ? +a : u >= 1 ? +b : a && b ? 1 : a ? ramp((1 - u) / .15) : act.fresh ? act.seam(model.faces[v[0]], v[1], v[2]) : ramp(u / .15); if (on < 1e-3) continue;
      let x = 0, y = 0, z = 0; for (const k of f.own) { x += P[k * 3] / m; y += P[k * 3 + 1] / m; z += P[k * 3 + 2] / m; }
      f.to = [x, y, z]; f.wide = 0; for (const k of f.own) f.wide = Math.max(f.wide, Math.hypot(x - P[k * 3], y - P[k * 3 + 1], z - P[k * 3 + 2])); f.R = Math.min(f.room, f.wide * REACH); f.w = on; todo.push(f);
    }
    if (!go) return false;
    // spots that lie on top of each other go to one common point, as long as they are together
    for (const h of heaps) {
      const { s } = h, L = h.list.filter(f => todo.includes(f)); if (L.length < 2 || s <= 0) continue; const c = [0, 1, 2].map(d => L.reduce((s, f) => s + f.to[d], 0) / L.length);
      let wide = 0, room = 1; for (const f of L) { room = Math.min(room, f.room); for (const k of f.own) wide = Math.max(wide, Math.hypot(c[0] - P[k * 3], c[1] - P[k * 3 + 1], c[2] - P[k * 3 + 2])); }
      for (const f of L) { f.R += (Math.min(room, wide * REACH) - f.R) * s; f.wide = Math.max(f.wide, wide * s); for (let d = 0; d < 3; d++) f.to[d] += (c[d] - f.to[d]) * s; }
    }
    const D = []; for (const f of todo) {
      if (f.wide < .02 * EPS) continue; any = true; const { to, R, w: on } = f; f.own.forEach((k, j) => { const d = D[j] ||= [0, 0, 0]; d[0] = to[0] - P[k * 3]; d[1] = to[1] - P[k * 3 + 1]; d[2] = to[2] - P[k * 3 + 2]; });
      const N = f.near; for (let q = 0; q < N.length; q += 3) { const r = N[q + 2]; if (r >= R) continue; const k = N[q] * 3, d = D[N[q + 1]], w = on * (1 - bow(r / R * REACH)); P[k] += d[0] * w; P[k + 1] += d[1] * w; P[k + 2] += d[2] * w; this.H[N[q]] = Math.min(this.H[N[q]], 1 - w); }
    }
    return any;
  }
  round(mean, lit) {
    const { P, N: Q, n } = this; let o = n * 3;
    for (const p of this.pairs) {
      const a = p.a * 3, d = p.d * 3, a0 = p.a0 * 3, a1 = p.a1 * 3, d0 = p.d0 * 3, d1 = p.d1 * 3;
      let ex = P[a1] - P[a0] + P[d1] - P[d0], ey = P[a1 + 1] - P[a0 + 1] + P[d1 + 1] - P[d0 + 1], ez = P[a1 + 2] - P[a0 + 2] + P[d1 + 2] - P[d0 + 2]; const el = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1; ex /= el; ey /= el; ez /= el;
      const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], dx = Q[d], dy = Q[d + 1], dz = Q[d + 2];
      const ux = ey * az - ez * ay, uy = ez * ax - ex * az, uz = ex * ay - ey * ax, vx = ey * dz - ez * dy, vy = ez * dx - ex * dz, vz = ex * dy - ey * dx;
      const cx = P[d] - P[a], cy = P[d + 1] - P[a + 1], cz = P[d + 2] - P[a + 2], c = Math.sqrt(cx * cx + cy * cy + cz * cz), cos = Math.max(-1, Math.min(1, ux * vx + uy * vy + uz * vz)), h = c * .66667 / (1 + Math.sqrt((1 + cos) / 2));
      const x1 = ux * h, y1 = uy * h, z1 = uz * h, x2 = cx - vx * h, y2 = cy - vy * h, z2 = cz - vz * h;
      for (let j = 1; j <= ARC; j++, o += 3) {
        const s = j / (ARC + 1), r = 1 - s, b1 = 3 * r * r * s, b2 = 3 * r * s * s, b3 = s * s * s; P[o] = P[a] + x1 * b1 + x2 * b2 + cx * b3; P[o + 1] = P[a + 1] + y1 * b1 + y2 * b2 + cy * b3; P[o + 2] = P[a + 2] + z1 * b1 + z2 * b2 + cz * b3;
        let nx, ny, nz; if (c > 1e-5) { const g0 = r * r, g1 = 2 * r * s, g2 = s * s, tx = x1 * g0 + (x2 - x1) * g1 + (cx - x2) * g2, ty = y1 * g0 + (y2 - y1) * g1 + (cy - y2) * g2, tz = z1 * g0 + (z2 - z1) * g1 + (cz - z2) * g2; nx = ty * ez - tz * ey; ny = tz * ex - tx * ez; nz = tx * ey - ty * ex; } else { nx = ax * r + dx * s; ny = ay * r + dy * s; nz = az * r + dz * s; }
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l > 1e-9) { Q[o] = nx / l; Q[o + 1] = ny / l; Q[o + 2] = nz / l; } else { Q[o] = ax; Q[o + 1] = ay; Q[o + 2] = az; }
      }
      const m = o - 3 * ((ARC + 1) / 2); p.x = P[m]; p.y = P[m + 1]; p.z = P[m + 2]; mean(p, p.x - P[a], p.y - P[a + 1], p.z - P[a + 2], p.x - P[d], p.y - P[d + 1], p.z - P[d + 2]);
    }
    for (const fill of this.fills) { const { at, loop } = fill, q = at * 3; let x = 0, y = 0, z = 0, u = 0, v = 0, w = 0; for (const k of loop) { const j = k * 3; x += P[j]; y += P[j + 1]; z += P[j + 2]; u += Q[j]; v += Q[j + 1]; w += Q[j + 2]; } const m = loop.length, l = Math.sqrt(u * u + v * v + w * w); P[q] = x / m; P[q + 1] = y / m; P[q + 2] = z / m; if (l > 1e-6) { Q[q] = u / l; Q[q + 1] = v / l; Q[q + 2] = w / l; } else for (let d = 0; d < 3; d++) Q[q + d] = Q[loop[0] * 3 + d];
      // the crease being made runs straight on through the spot
      const on = fill.on = lit.size ? fill.folds.filter(f => lit.has(f.e)).map(f => this.pairs[f.p]) : []; if (on.length === 2) { P[q] = (on[0].x + on[1].x) / 2; P[q + 1] = (on[0].y + on[1].y) / 2; P[q + 2] = (on[0].z + on[1].z) / 2; } }
  }
  show(model, seam) {
    const { P, N: Q, S, src: I, pos: X, nor: Y, apex: A, n } = this;
    // how far the thumb has got: a new crease shows only where it has already passed
    if (seam) for (let k = 0; k < n; k++) { const v = this.vf[k]; S[k] = seam(model.faces[v[0]], v[1], v[2]); } if (seam || this.lit) for (let o = 0; o < I.length; o++) { const k = I[o], p = this.pairOf[o]; A[o * 4 + 3] = !seam ? 1 : k < n ? S[k] : p >= 0 ? S[this.pairs[p].a] : 1; } else if (!this.lit0) for (let o = 3; o < A.length; o += 4) A[o] = 1; this.lit = !!seam; this.lit0 = true;
    // where creases meet the paper is squeezed thin: the length of the normal says how thick it is
    const H = this.H; { let o = n; for (const p of this.pairs) { const h = Math.min(H[p.a], H[p.d]); for (let j = 0; j < ARC; j++) H[o++] = h; } for (const f of this.fills) { let h = 1; for (const k of f.own) h = Math.min(h, H[k]); H[f.at] = h; } }
    for (let o = 0, j = 0; o < I.length; o++, j += 3) { const k = I[o] * 3, h = .12 + .88 * H[I[o]]; X[j] = P[k]; X[j + 1] = P[k + 1]; X[j + 2] = P[k + 2]; Y[j] = Q[k] * h; Y[j + 1] = Q[k + 1] * h; Y[j + 2] = Q[k + 2] * h; }
    for (const o of this.folds) { const p = this.pairs[this.pairOf[o]], k = I[o] * 3, j = o * 4; A[j] = p.x - P[k]; A[j + 1] = p.y - P[k + 1]; A[j + 2] = p.z - P[k + 2]; }
    this.fills.forEach((f, j) => {
      const on = f.on || [], R = [this.hubs[j], ...this.rings[j]]; for (const o of R) {
        const k = I[o] * 3, w = o * 4; if (on.length !== 2) { A[w + 3] = 0; A[w] = A[w + 1] = A[w + 2] = 0; continue; } const [a, b] = on, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = x * x + y * y + z * z, t = l > 1e-14 ? Math.max(0, Math.min(1, ((P[k] - a.x) * x + (P[k + 1] - a.y) * y + (P[k + 2] - a.z) * z) / l)) : 0;
        A[w] = a.x + x * t - P[k]; A[w + 1] = a.y + y * t - P[k + 1]; A[w + 2] = a.z + z * t - P[k + 2]; A[w + 3] = seam ? Math.min(S[a.a], S[b.a]) : 1;
      }
    });
    for (const a of ['position', 'normal', 'apex']) this.geo.attributes[a].needsUpdate = true;
  }
  // the places of this picture become those of the picture before
  turn(anew) { const [a, b] = this.places; if (anew) { b.array.set(a.array); b.needsUpdate = true; return; } this.places = [b, a]; this.pos = b.array; for (const g of [this.geo, this.behind]) { g.setAttribute('position', b); g.setAttribute('was', a); } }
  dispose() { if (this.geo) { this.geo.dispose(); this.behind.dispose(); this.caster.dispose(); } }
}

export class PaperMesh {
  constructor(model, color) {
    this.model = model; this.bodies = new Map(); this.up = [0, 0, 1]; this.step = null;
    // what the drawing knows about every edge of every panel: where it is, what crease it is, and where the middle of its fold lies
    const most = Math.max(...model.faces.map(F => F.v.length)), H = model.faces.length, data = this.data = new Float32Array(most * 3 * H * 4); this.most = most;
    this.table = new THREE.DataTexture(data, most * 3, H, THREE.RGBAFormat, THREE.FloatType); this.table.needsUpdate = true;
    model.faces.forEach((F, i) => F.v.forEach((v, j) => { const p = model.V[v], q = model.V[F.v[(j + 1) % F.v.length]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); data.set([p[0], p[1], -(q[1] - p[1]) / l, (q[0] - p[0]) / l], this._cell(i, j)); data[this._cell(i, j) + 6] = 1; }));
    this.mean = new Float32Array(model.edges.length * 7);
    const mat = paperMaterial(); this.uni = mat.uniforms; this.white = this.uni.uBack.value.clone(); this.color = color; if (model.def.back) this.uni.uBack.value.set(model.def.back); this.uni.uFlip.value = model.def.up === 'color' ? 1 : 0; this.uni.uThick.value = THICK; this.uni.uTable.value = this.table; this.uni.uMost.value = most;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; this.mesh.paper = this;
    const back = paperMaterial(); back.uniforms = { ...mat.uniforms, uFace: { value: -1 } }; this.rear = new THREE.Mesh(new THREE.BufferGeometry(), back); this.rear.frustumCulled = false; this.mesh.add(this.rear);
    this.uni.uInk.value = Array.from({ length: MARKS }, (_, k) => { const q = model.marks[k]; return q ? new THREE.Vector4(q.p[0], q.p[1], q.rx, q.side * q.ry) : new THREE.Vector4(); });
    this.uni.uInkAxis.value = Array.from({ length: MARKS }, (_, k) => { const q = model.marks[k]; return q ? new THREE.Vector4(q.ux[0], q.ux[1], q.uy[0], q.uy[1]) : new THREE.Vector4(1, 0, 0, 1); });
    { const far = Math.max(...model.V.map(v => Math.hypot(...v))); this.ends = []; model.V.forEach((v, k) => { if (Math.hypot(...v) > far - 1e-6 && this.ends.length < 4) this.ends.push({ v: k, on: model.faces.flatMap((F, i) => F.v.includes(k) ? [i] : []) }); }); this.ends.forEach((e, k) => this.uni.uTip.value[k].set(...model.V[e.v], 0)); }
    this.uni.uInkCount.value = Math.min(MARKS, model.marks.length); model.marks.forEach((q, k) => { if (k < MARKS) { const c = new THREE.Color(q.color); this.uni.uInkColor.value[k].set(c.r, c.g, c.b, 0); } });
  }
  // White paper that lies hidden at a spot where creases meet takes the colour of the layers over it there, so that no white speck shows
  // between layers that are about to close. It does so only while the next layer really lies on it.
  _hide(B, act, u) {
    const M = this.model, D = this.data, N = this.hides ||= new Map(), flip = this.uni.uFlip.value > .5, was = this.hid || []; N.clear();
    const at = (i, v) => (B.corner.get(v) || []).find(k => B.vf[k][0] === i), normal = k => { const o = [0, 0, 0]; for (let q = 0; q < 3; q++) for (let d = 0; d < 3; d++) o[d] += B.Q[B.mixI[k * 3 + q] * 3 + d] * B.mixW[k * 3 + q]; const l = Math.hypot(...o) || 1; return o.map(x => x / l); };
    for (const p of u <= 0 ? [M.press(act.from)] : u >= 1 ? [M.press(act.into)] : new Set([M.press(act.from), M.press(act.into)])) for (const [i, v, j, w, r] of p.hidden(flip)) {
      const e = at(i, v), f = at(j, w); if (e === undefined || f === undefined) continue; const a = normal(e), b = normal(f), far = [0, 1, 2].reduce((s, d) => s + (B.P[e * 3 + d] - B.P[f * 3 + d]) * b[d], 0) / EPS;
      const R = r * ramp(((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * Math.sign(p.up[i] * p.up[j]) - .85) / .12) * (1 - ramp((Math.abs(far) - 4) / 3)); if (R < 1e-4) continue;
      const o = this._cell(i, M.faces[i].v.indexOf(v)) + 7; N.set(o, Math.max(N.get(o) || 0, R));
    }
    for (const o of was) D[o] = 0; for (const [o, R] of N) D[o] = R; this.hid = [...N.keys()]; if (was.length || N.size) this.table.needsUpdate = true;
  }
  // Where two raw edges meet over a crease, a slit is left between them, thinner than a hair. The white paper in it lies in the dark, so along
  // such a crease it takes the colour of the layers over it. Which creases these are in the flat state k, and which stretch of them: white on
  // the outside, and coloured paper lying on it on both sides. What sticks out from under those layers stays white.
  _slits(k) {
    const M = this.model, all = this.slits ||= new Map(), flip = this.uni.uFlip.value > .5; if (all.has(k)) return all.get(k); const out = new Map(); all.set(k, out); if (M.def.tint) return out;   // crease -> { pairs of a panel beside it and the one that covers it, from, to }
    const up = M.faces.map(f => f.M[k][0] * f.M[k][3] - f.M[k][1] * f.M[k][2] > 0), polys = M.faces.map((f, i) => { const P = f.poly.map(p => ap(f.M[k], p)); return up[i] ? P : P.reverse(); }), white = i => up[i] !== flip ? 1 : -1;
    // panels that have been turned out of the plane by different angles do not lie on each other any more
    let last = -1; M.steps.forEach((s, i) => { if (s.kind === 'q' && s.k1 === k) last = i; }); const face = M.faces.map(f => { if (last < 0) return null; const c = f.poly[0], P = [c, [c[0] + .01, c[1]], [c[0], c[1] + .01]].map(p => M._rest(last, f, p, 0)), a = P[1].map((q, d) => q - P[0][d]), b = P[2].map((q, d) => q - P[0][d]); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map(q => q * 1e4); }), flat = (i, x) => last < 0 || Math.abs(face[i].reduce((s, q, d) => s + q * face[x][d], 0)) > .985;
    const box = polys.map(P => [0, 1].flatMap(d => [Math.min(...P.map(p => p[d])), Math.max(...P.map(p => p[d]))])), over = (i, s, P) => { const z = M.faces[i].z[k]; let near = null; for (let x = 0; x < polys.length; x++) { const b = box[x], h = M.faces[x].z[k]; if (x !== i && (h - z) * s > .01 && (!near || (h - near.z) * s < 0) && P[0] >= b[0] && P[0] <= b[1] && P[1] >= b[2] && P[1] <= b[3] && inside(polys[x], P)) near = { z: h, x }; } return near && white(near.x) === -s && flat(i, near.x) ? near.x : -1; };
    for (const e of M.edges) if (e.b) {
      const a = e.a.face, b = e.b.face, z = M.faces[b].z[k] - M.faces[a].z[k]; if (up[a] !== up[b] && (white(a) * z > 0 || white(b) * z < 0)) continue;
      const [p, q] = [e.a.c0, e.a.c1].map(c => M.V[M.corners[c][1]]), l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.min(48, Math.max(6, Math.ceil(l / .02))), sides = [e.a, e.b].map(h => ({ i: h.face, j: this._cell(h.face, h.c0 - M.faces[h.face].start) })); let best = null, run = null;
      for (let m = 0; m < n; m++) {
        const t = (m + .5) / n, L = []; for (const { i, j } of sides) { for (const far of [.012, .001]) { const x = over(i, white(i), ap(M.faces[i].M[k], [0, 1].map(d => p[d] + (q[d] - p[d]) * t + this.data[j + 2 + d] * far))); if (x >= 0) L.push([i, x]); } }
        if (L.length < 4) { run = null; continue; } if (!run) run = { pairs: [], from: m / n, to: 0 }; run.to = (m + 1) / n; for (const c of L) if (!run.pairs.some(o => o[0] === c[0] && o[1] === c[1])) run.pairs.push(c); if (!best || run.to - run.from > best.to - best.from) best = run;
      }
      if (best) { const step = .5 / n; if (best.from > 0) best.from += step; if (best.to < 1) best.to -= step; if (best.to > best.from) out.set(e, best); }
    }
    return out;
  }
  // those of the creases whose covers stay on them all through a movement: where a layer is lifted off, the white under it is seen in the light
  _along(act, u, list, pairs) {
    const F = this.model.faces, o = [0, 0, 0, 0, 0, 0, 0], ways = new Map(); if (!act.point || act.turn || act.from[1] === act.into[1]) return new Set(list);
    if (act.moving) return new Set(list.filter(e => pairs(e).every(([i, x]) => !act.moving[i] === !act.moving[x])));
    // which way each panel faces, a few times on the way
    const way = i => { if (!ways.has(i)) { const f = F[i], at = p => { act.point(i, f, p[0], p[1], o); return [o[0], o[1], o[2]]; }, c = [f.poly[0][0], f.poly[0][1]], P = at(c), A = at([c[0] + .01, c[1]]), B = at([c[0], c[1] + .01]), a = A.map((q, d) => q - P[d]), b = B.map((q, d) => q - P[d]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1; ways.set(i, n.map(q => q / l)); } return ways.get(i); };
    let left = list; for (const w of [.25, .5, .75]) { act.begin(w); ways.clear(); left = left.filter(e => pairs(e).every(([i, x]) => { const a = way(i), b = way(x); return Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > .995; })); }
    act.begin(u); return new Set(left);
  }
  _cell(face, j) { return (face * this.most + j) * 12; }
  // tint: paper dyed through and through, whose other side is a lighter tone of the same colour
  set color(c) { this.uni.uColor.value.set(c); if (this.model.def.tint) this.uni.uBack.value.set(c).lerp(this.white, this.model.def.tint); }
  // the body for a movement; movements along the same line share one
  body(act, now = true) {
    const M = this.model, P = [M.press(act.from), M.press(act.into)], key = act.key ||= [(act.grid ? act.grid.key : ''), ...P.map(p => p.key).sort()].join('#'); let b = this.bodies.get(key); if (b) { this.bodies.delete(key); this.bodies.set(key, b); if (now) b.ready(M, act); return b; }
    b = new Body(M, act, P[0] === P[1] ? [P[0]] : P); this.bodies.set(key, b); this._tidy(b); if (now) b.ready(M, act); return b;
  }
  // Bodies that have not been used for a while go, but never one that the step on show or a step beside it needs: those would be built
  // again and again.
  _tidy(b) {
    if (this.bodies.size <= 10) return; const near = new Set(); for (let k = this.at - 1; k <= this.at + 1; k++) for (const a of this.ready?.get(k) || []) near.add(a.key);
    for (const [k, old] of this.bodies) { if (this.bodies.size <= 10) return; if (old === b || old === this.now || near.has(k)) continue; this.bodies.delete(k); old.dispose(); }
  }
  // works on the next bodies for about `ms` milliseconds; true once they are ready
  prepare(i, ms = 3) { const end = performance.now() + ms; (this.ready ||= new Map()).set(i, this.model.acts(i)); for (const a of this.model.acts(i)) { const b = this.body(a, false); while (!b.ready(this.model, a, false)) if (performance.now() > end) return false; } return true; }
  // Which way a crease is folded, seen from the front of the sheet: 1 mountain, -1 valley; the last state in which it was folded counts.
  _bent(e, k1) {
    const M = this.model, A = M.faces[e.a.face], B = M.faces[e.b.face], m = k => A.M[k];
    for (let k = k1; k >= 0; k--) if (m(k).some((v, i) => Math.abs(v - B.M[k][i]) > 1e-6)) return (m(k)[0] * m(k)[3] - m(k)[1] * m(k)[2] > 0) === (B.z[k] > A.z[k]) ? -1 : 1;
    return 0;
  }
  // which body the drawing shows: one of its own, or a simulated sheet
  wear(B) { this.uni.uThick.value = B.thick || THICK; this.mesh.geometry = B.geo; this.rear.visible = !!B.behind; if (B.behind) this.rear.geometry = B.behind; this.caster = B.caster; this.worn = B; }
  // pos runs 0..steps; whole numbers are the resting states between steps
  update(pos, guide = true) {
    const M = this.model, i = this.at = Math.min(M.n - 1, Math.floor(pos)), t = pos - i, s = M.steps[i], cut = t > 0 && s.motion && s.motion.type === 'cut'; let act, u = 0; this.time = [i, t];
    if (t > 0) { const A = M.acts(i); let w = t * A.T, j = 0; while (j < A.length - 1 && w > A[j].T) w -= A[j++].T; act = A[j]; u = Math.min(1, w / act.T); } else if (i > 0) { const A = M.acts(i - 1); act = A[A.length - 1]; u = 1; } else act = M.acts(0)[0];
    const B = this.body(act), other = B !== this.now; if (other) { this.now = B; this.wear(B); }
    B.bend(M, i, t, act, u); const part = t > 0 && s.kind === 'pre' && M.now ? M.acts(i).indexOf(M.now.act) >> 1 : -1, was = this.step; this.step = t === 0 ? -1 - i : i + part / 1000; const D = this.data;
    if (was !== this.step) {
      // a corner of the sheet that is folded to a tip with the colour on both its outer sides
      const flip = this.uni.uFlip.value > .5, dyed = (S, on) => { let a = on[0], b = a; for (const f of on) { if (S.level[f] > S.level[a]) a = f; if (S.level[f] < S.level[b]) b = f; } return a !== b && S.up[a] > 0 === flip && S.up[b] < 0 === flip; };
      this.ends.forEach((e, k) => { this.uni.uTip.value[k].z = [act.from, act.into].every(s => dyed(M.press(s), e.on)) ? 1 : 0; });
      // what each crease is now: 0 not there yet, 1 old, 3 being made, 4 an old one being folded again
      const kind = e => part >= 0 && e.parts && i in e.parts ? (e.parts[i] === part ? (e.birth < i ? 4 : 3) : e.parts[i] < part && !e.ghost ? 1 : 0) : e.ghost ? 0 : t > 0 && t < 1 && e.active[i] && part < 0 ? (e.birth < i ? 4 : 3) : e.birth < i || t === 1 && e.birth <= i ? 1 : 0;
      const face = t > 0 ? M.facing(i, part) : new Map(), k1 = t === 0 ? s.k0 : part >= 0 ? s.inner[part].k1 : s.k1; this.lit = []; this.seen = new Set();
      for (const e of M.edges) if (e.b) { const k = kind(e), c = k + 10 * (face.get(e) ?? 15), b = this._bent(e, k1); for (const q of [e.a, e.b]) { const o = this._cell(q.face, q.c0 - M.faces[q.face].start) + 4; D[o] = c; D[o + 1] = b; } if (k > 2) { this.lit.push(e); if (face.get(e)) this.seen.add(e); } }
    }
    const T = t > 0 ? M.seconds(i) : 1; { let at = t > 0 ? i : pos >= M.n ? M.n - 1 : i - 1; while (at > 0 && M.steps[at].kind === 'hold') at--; const q = part >= 0 && M.now ? (M.acts(i).indexOf(M.now.act) & 1 ? 1 : M.now.u) : t, w = Math.max(0, Math.min(1, (q - .45) / .4)); this.uni.uEnd.value = w * w * (3 - 2 * w); this.up = M.upward(at, t > 0 ? t : 1); }
    { const k0 = act.from[1] ?? s.k0, k1 = act.into[1] ?? s.k1 ?? k0, key = k0 + '-' + k1; if (key !== this.dark) { this.dark = key; const X = this._slits(k0), Y = this._slits(k1), dark = this._along(act, u, [...X.keys()].filter(e => Y.has(e)), e => [...X.get(e).pairs, ...Y.get(e).pairs]); for (const e of M.edges) if (e.b) for (const q of [e.a, e.b]) {
      const o = this._cell(q.face, q.c0 - M.faces[q.face].start); if (!dark.has(e)) { D[o + 11] = 0; continue; } const x = X.get(e), y = Y.get(e), v = [q.c0, q.c1].map(c => M.V[M.corners[c][1]]), l = Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]), same = M.corners[q.c0][1] === M.corners[e.a.c0][1]; let from = Math.max(x.from, y.from), to = Math.min(x.to, y.to); if (!same) [from, to] = [1 - to, 1 - from];
      const start = Math.abs((v[0][0] - D[o]) * D[o + 3] - (v[0][1] - D[o + 1]) * D[o + 2]) < 1e-6; if (!start) [from, to] = [1 - to, 1 - from]; D[o + 11] = to > from ? 1 + Math.round(from * l * 256) + 1024 * Math.round(to * l * 256) : 0;   // both ends in one number
    } this.table.needsUpdate = true; } }
    this.uni.uActive.value = guide ? Math.min(1, Math.min(t, 1 - t) * T * 1.6) : 0;
    // The middle of each fold as seen from the panels beside it, so that a crease is drawn as one line however many layers it runs through.
    this._hide(B, act, u); const A = this.mean; A.fill(0); B.round((p, a, b, c, d, e, f) => { const q = p.e.id_ * 7; A[q] += a; A[q + 1] += b; A[q + 2] += c; A[q + 3] += d; A[q + 4] += e; A[q + 5] += f; A[q + 6]++; }, this.seen);
    if (was !== this.step || this.lit.length) { for (const e of this.lit) { const q = e.id_ * 7, w = 1 / (A[q + 6] || 1); [e.a, e.b].forEach((h, k) => { const o = this._cell(h.face, h.c0 - M.faces[h.face].start) + 8; for (let d = 0; d < 3; d++) D[o + d] = A[q + k * 3 + d] * w; }); } this.table.needsUpdate = true; }
    // the drawing also needs to know where every point was in the picture before
    if (!other) B.turn(); B.show(M, t > 0 && t < 1 && M.now ? M.now.act.seam : null); if (other) B.turn(true); this.uni.uMoved.value = 1;
    this.uni.uFade.value = cut ? act.fade : 0; if (cut) this.uni.uCut.value.forEach((v, k) => { const l = s.motion.lines[k]; if (!l) { v.set(0, 0, 1); return; } const [a, b] = l, g = Math.sign(sdist(a, b, s.motion.keep)), L = Math.hypot(b[0] - a[0], b[1] - a[1]); v.set(-(b[1] - a[1]) * g / L, (b[0] - a[0]) * g / L, ((b[1] - a[1]) * a[0] - (b[0] - a[0]) * a[1]) * g / L + 2e-4); });
    // how far the paper reaches in every direction; the light is set up around it
    const P = B.P, w = t * t * (3 - 2 * t), lo = this.lo ||= [0, 0, 0], hi = this.hi ||= [0, 0, 0]; lo.fill(1e9); hi.fill(-1e9); for (let k = 0, e = B.n * 3; k < e; k += 3) for (let d = 0; d < 3; d++) { const v = P[k + d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; }
    M.marks.forEach((q, k) => { if (k < MARKS) this.uni.uInkColor.value[k].w = i > q.step ? 1 : i === q.step ? w : 0; });
  }
  dispose() { this.bodies.forEach(b => b.dispose()); this.table.dispose(); this.mesh.material.dispose(); this.rear.material.dispose(); }
}
// All sheets of a story, one of them visible at a time.
export class Pages {
  constructor(story, color) { this.story = story; this.tone = color; this.mesh = new THREE.Group(); this.pages = []; this.update(0); }
  page(p) { if (!this.pages[p]) { const q = this.pages[p] = new PaperMesh(this.story.parts[p], this.tone); q.mesh.visible = false; this.mesh.add(q.mesh); } return this.pages[p]; }
  update(pos) { const [p, at] = this.story.find(pos), q = this.page(p); if (q !== this.now) { if (this.now) this.now.mesh.visible = false; q.mesh.visible = true; this.now = q; } q.update(at); }
  prepare(i, ms) { const [p, j] = this.story.where[i]; return this.page(p).prepare(j, ms); }
  set color(c) { this.tone = c; for (const q of this.pages) if (q) q.color = c; }
  dispose() { for (const q of this.pages) if (q) q.dispose(); }
}
// paper lies on the table: its x stays x, its y points away from the viewer, its z points up
export const toTable = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
