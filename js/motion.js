// How a pair of hands gets the paper from one folded state to the next.
//
// Every step becomes a list of acts, one hand movement each, with a real duration:
// swing a flap over and crease it, open it again, pick the model up and turn it,
// open two layers like a book to push a point inside, and so on. Nothing overlaps
// and nothing is skipped. Flaps are simulated sheets (sheet.js). Collapses, petal
// folds and reverse folds move along exact paths on which no panel bends or stretches.
import { EPS, high, ap, inv, sdist, cen, inside, polysOverlap, qrot, qslerp } from './engine.js';
import { Sheet, jerk, bulge } from './sheet.js';

const PI = Math.PI, smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0], unit = a => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit3 = a => { const l = Math.hypot(...a); return a.map(x => x / l); };

// The lines along which the drawing cuts the paper into small triangles: across the fold (n, fine beside it) and along it (e), in the
// flat state k. Layers that bend together share them. Panels without such a grid stay stiff.
// The thumb's front covers a seventh of a crease, so on a short crease (which runs from span[0] to span[1]) the lines lie closer.
function gridOf(k, o, n, e, on, fine = .004, wide = .03, along = .06, span = null) {
  const g = { k, o, n, e, fine, wide, along, span }, f = i => on(i) ? g : null, r = v => v.map(x => x.toFixed(5)).join(); f.key = [k, r(o.slice(0, 2)), r(n), r(e), fine, along, span && r(span)].join('|'); return f;
}
export function buildActs(M, i) {
  const s = M.steps[i], out = [], add = a => out.push(a);
  const still = (T, k = null) => ({ T, begin() {}, point: (fi, f, x, y, o) => put(o, M._rest(i, f, [x, y], 0), M._rest(i, f, [x, y])) });
  const put = (o, a, b) => { for (let d = 0; d < 3; d++) { o[d] = a[d]; o[d + 3] = b[d] - a[d]; } };
  const flats = (s, back) => { const L = s.moves.map((m, j) => [m, s.k0 + j, s.k0 + j + 1]); for (const [m, a, b] of back ? L.reverse() : L) { if (m.spin) add(spin(M, m, a, b, back)); else if (s.whole) add(flip(M, m, back ? b : a, back ? a : b)); else add(back ? flap(M, m, b, a, true) : flap(M, m, a, b)); } };
  if (s.kind === 'flat') flats(s);
  else if (s.kind === 'pre') for (const r of s.inner) { add(flap(M, r.move, r.k0, r.k1)); add(flap(M, r.move, r.k1, r.k1 + 1, true)); }
  else if (s.kind === 'unfold') for (let j = s.to; j >= s.from; j--) flats(M.steps[j], true);
  else if (s.kind === 'keys') s.parts.forEach((r, j) => add(held(M, book(M, r, s.k0 + j, s.k0 + j + 1))));
  else if (s.kind === 'rigid') add({ petal, squash, frog, rabbit, collapse, gather, crimp, cut }[s.motion.type](M, s));
  else if (s.kind === 'q') {
    const turn = s.p0 !== s.p1; let e = 0;
    s.curl = M.faces.every(f => s.l1.filter(l => f.tags.has(l.id)).length < 2);   // panels hinged to other panels stay straight
    // a stack bent round (l.bend) gets its lines closer together, all along its curve
    const gs = s.l1.map(l => ({ k: s.k0, o: l.o, n: [-l.d[1], l.d[0]], e: [l.d[0], l.d[1]], fine: l.bend ? .004 : .006, wide: l.bend ? Math.min(.05, l.bend / 8) : .05, along: .12 })), grid = fi => { const u = s.flap && s.flap.get(M.faces[fi]); return u ? gs[u.j] : null; }; grid.key = 'q' + i;
    const fresh = new Set((s.pinch || []).filter(g => g.fresh).map(g => g.id));   // thick stacks that begin to bend here
    add({ grid, pinch: fresh.size ? g => fresh.has(g.hinge) : null, T: s.solve ? 6.5 : turn ? 2.8 : 3.4 + 0.25 * s.l1.filter((l, j) => !s.l0[j] || s.l0[j].ang !== l.ang).length, solve: s.solve, ease: jerk, turn: turn ? { way: jerk, carry: (c, w) => { const [a, b, d, r] = s.p0; return qrot(qslerp(s.p0, s.p1, w), qrot([-a, -b, -d, r], c)); } } : null, begin: u => { e = jerk(u); }, point: (fi, f, x, y, o) => put(o, M._q(s, e, f, [x, y], 0), M._q(s, e, f, [x, y])) });
  } else add(still(1.4));
  out.forEach(a => { a.from ||= [i - 1]; a.into ||= [i]; });   // resting states before and after, where nothing else is said
  out.T = out.reduce((t, a) => t + a.T, 0);
  return out;
}

/* ---------- simulated flaps ---------- */
// k -> k1. opening: the flap lies folded at k and comes back flat at k1.
function flap(M, m, k, k1, opening = false) {
  const sg = Math.sign(m.ang), o0 = m.o, e = [m.d[0], m.d[1]], n = [-e[1], e[0]], flat = opening ? k1 : k;
  const moving = M.faces.map(f => f.tags.has(m.id)), polys = [];
  M.faces.forEach((f, j) => { if (moving[j]) polys.push(f.poly.map(p => { const q = sub(ap(f.M[flat], p), o0); return [Math.max(0, dot(q, n)), dot(q, e)]; })); });
  let D = 0, a = 1e9, b = -1e9; for (const p of polys.flat()) { D = Math.max(D, p[0]); a = Math.min(a, p[1]); b = Math.max(b, p[1]); }
  // an old crease folds like a hinge; a new one first curls and is then pressed flat
  const bent = (A, B, k) => A.M[k].some((x, j) => Math.abs(x - B.M[k][j]) > 1e-6);
  const line0 = M.edges.filter(ed => ed.b && moving[ed.a.face] !== moving[ed.b.face]), hinge = !opening && line0.length > 0 && line0.every(ed => Array.from({ length: k }, (_, j) => j).some(j => bent(M.faces[ed.a.face], M.faces[ed.b.face], j)));
  // a thick stack is stiff: it stays straight beyond the bend, like a board
  const zz = M.faces.filter((_, j) => moving[j]).map(f => f.z[flat]), thick = Math.max(...zz) - Math.min(...zz), board = thick > 1.5 || (thick > .5 && D < .3);
  const carry = opening ? 1.5 + 0.55 * Math.min(D, 4) : 1.7 + 0.7 * Math.min(D, 4), press = opening ? 0 : 1, pad = sg < 0 ? 0.5 : 0.12;
  // The tip goes to its place first and the crease follows from that. Both sides of the fold bulge up until the thumb
  // squeezes the bulge out, so the still layers joined to the moving ones lift along, with everything that hangs on them.
  const line = polys.flat().filter(p => p[0] < 1e-5).map(p => p[1]), c0 = line.length ? Math.min(...line) : a, c1 = line.length ? Math.max(...line) : b;
  const many = thick > .5 || M.faces.some((f, j) => !moving[j] && Math.abs(f.z[flat] - zz[0]) > .25), lifts = new Set(), under = []; let loop = 0;
  if (!opening && line.length) {
    const at = (f, v) => { const q = sub(ap(M.faces[f].M[flat], M.V[v]), o0); return [dot(q, n), dot(q, e)]; }, from = M.faces.map((f, j) => f.v.map(v => at(j, v)[0])), top = j => Math.max(...from[j]);
    const fits = () => { let room = 0; for (const j of lifts) room = Math.max(room, -Math.min(...from[j])); return room * 0.8; };
    const above = (reach, add) => { const low = Math.min(...[...lifts].map(j => M.faces[j].z[flat] * sg)); M.faces.forEach((f, j) => { if (!moving[j] && top(j) > 1e-3 - reach && f.z[flat] * sg > low) add(j); }); };
    const gather = reach => {
      lifts.clear(); for (const ed of line0) lifts.add(moving[ed.a.face] ? ed.b.face : ed.a.face);
      for (let more = true; more;) {
        more = false; const add = j => { if (!lifts.has(j)) { lifts.add(j); more = true; } };
        for (const ed of M.edges) if (ed.b && !moving[ed.a.face] && !moving[ed.b.face] && lifts.has(ed.a.face) !== lifts.has(ed.b.face) && Math.max(...[ed.a.c0, ed.a.c1].map(c => at(...M.corners[c])[0])) > 1e-3 - reach) { add(ed.a.face); add(ed.b.face); }
        above(reach, add);
      }
    };
    const full = many ? Math.min(0.1, D * 0.25) : Math.min(0.13, D * 0.22);
    for (const size of [1, 0.6, 0.35, 0.2]) {   // where other layers are in the way, a smaller bulge has to do
      gather(bulge(full * size, D)); if ([...lifts].every(j => top(j) < 1e-3)) loop = Math.min(full * size, fits());
      if (loop > 1e-3) break; loop = 0;
    }
    if (loop) for (const j of lifts) under.push(M.faces[j].poly.map(p => { const q = sub(ap(M.faces[j].M[flat], p), o0); return [dot(q, n), dot(q, e)]; })); else lifts.clear();
  }
  const ride = opening ? 0 : 1 + (c1 - c0) / 1.1, hold = opening ? 0 : 0.35;
  const sheet = new Sheet(polys, { mode: opening ? 'open' : 'fold', gravity: -sg, hinge, board, layers: 1 + thick, many, loop, under, ends: [c0, c1], carry, press }), T = carry + hold + ride + 2 * pad, g = [0, 0, 0, 0, 0, 0];
  // contact: a moving layer never sinks below its place in the stack, neither beside the crease nor beyond it
  const over = opening ? k : k1, stay = M.faces.filter((_, j) => !moving[j]), shift = stay.length ? stay.reduce((s, f) => s + f.z[k1] - f.z[k], 0) / stay.length : 0, soft = 3 * EPS * (1 + Math.max(...M.faces.map(f => Math.abs(f.z[k]))));
  // how far each layer shifts in the stack on the other side of the crease: the moving paper stays joined to it
  const bent1 = opening ? k : k1, pairs = line0.map(ed => moving[ed.a.face] ? [ed.a.face, ed.b.face] : [ed.b.face, ed.a.face]).filter(([p, q]) => M.faces[p].z[flat] === M.faces[q].z[flat]);
  // panels with only a flat crease between them are one piece of paper and share everything that follows
  const piece = M.faces.map((_, j) => j), top1 = j => { while (piece[j] !== j) j = piece[j]; return j; }, sameAt = (f, g, q) => f.z[q] === g.z[q] && f.M[q].every((x, j) => Math.abs(x - g.M[q][j]) < 1e-6);
  for (const ed of M.edges) if (ed.b && moving[ed.a.face] === moving[ed.b.face] && sameAt(M.faces[ed.a.face], M.faces[ed.b.face], k) && sameAt(M.faces[ed.a.face], M.faces[ed.b.face], k1)) piece[top1(ed.a.face)] = top1(ed.b.face);
  const mean = L => L.reduce((s, [, q]) => s + M.faces[q].z[bent1] - M.faces[q].z[flat], 0) / L.length, every = pairs.length ? mean(pairs) : opening ? -shift : shift;
  const join = M.faces.map((f, j) => { const own = pairs.filter(([p]) => top1(p) === top1(j)), L = own.length ? own : pairs.filter(([p]) => M.faces[p].z[flat] === f.z[flat]); return L.length ? mean(L) : every; });
  // the crease belongs to the innermost layer: the whole stack shifts with that one, and what another layer shifts beyond that is squeezed together in the bend like the stack itself
  const core = pairs.length ? join[pairs.reduce((a, b) => M.faces[b[0]].z[flat] * sg > M.faces[a[0]].z[flat] * sg ? b : a)[0]] : every;
  // the folded height of the layer that continues a still one across the crease
  const folds = M.faces.map((f, j) => { const own = pairs.filter(([, q]) => top1(q) === top1(j)), L = own.length ? own : pairs.filter(([, q]) => M.faces[q].z[flat] === f.z[flat]); return L.length ? L.reduce((s, [p]) => s + M.faces[p].z[bent1], 0) / L.length : null; });
  // and of one that lies between two such layers or beyond them: between their heights, or as far beyond
  const known = [...new Map(pairs.map(([p, q]) => [M.faces[q].z[flat], M.faces[p].z[bent1]]))].sort((a, b) => a[0] - b[0]), beside = z => { if (!known.length) return null; const i = known.findIndex(k => k[0] > z); if (i === 0) return known[0][1] + known[0][0] - z; if (i < 0) { const l = known[known.length - 1]; return l[1] + l[0] - z; } const [a, b] = [known[i - 1], known[i]]; return lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0])); };
  // the crease turns on the inner face of the moving layers, so the whole stack lies on the outside of the curl
  const own = M.faces.filter((_, j) => moving[j]), inner = [k, k1].map(q => q === flat ? Math.max(...own.map(f => f.z[q] * sg)) + .5 : Math.min(...own.map(f => f.z[q] * sg)) - .5);
  // in the air the moving layers close ranks: each lies as deep as there are moving layers over it, not as deep as it lay in the whole stack
  const rank = (() => {
    const G = new Map(); M.faces.forEach((f, j) => { if (moving[j]) { const g = top1(j); if (!G.has(g)) G.set(g, { z: f.z[flat] * sg, P: [], r: 0 }); G.get(g).P.push(f.poly.map(p => ap(f.M[flat], p))); } });
    const L = [...G.values()].sort((a, b) => b.z - a.z); L.forEach((a, x) => { for (let y = 0; y < x; y++) if (L[y].r >= a.r && L[y].P.some(p => a.P.some(q => polysOverlap(p, q)))) a.r = L[y].r + 1; }); return M.faces.map((_, j) => moving[j] ? G.get(top1(j)).r : 0);
  })();
  const deepest = Math.max(...rank);
  // a thick point with another one right beside it is drawn a little away from that one while it is in the air
  const flatP = f => f.poly.map(p => ap(f.M[flat], p)), mine = M.faces.filter((_, j) => moving[j]).map(flatP), drawn = deepest > 4 && stay.some(f => { const P = flatP(f); return dot(sub(cen(P), o0), n) > 0.02 && !mine.some(q => polysOverlap(P, q)); }) ? 8 * EPS : 0;
  // where the flap lies at different depths along the crease, each part turns on the innermost layer it has there: the new crease is one line
  const run = c => { const [f, w] = M.corners[c]; return dot(sub(ap(M.faces[f].M[flat], M.V[w]), o0), e); };
  const parts = (() => {
    const all = line0.map(ed => { const r = [run(ed.a.c0), run(ed.a.c1)]; return { j: moving[ed.a.face] ? ed.a.face : ed.b.face, lo: Math.min(...r), hi: Math.max(...r) }; }), real = all.filter(x => x.hi - x.lo > 0.05);   // not the slivers of outer layers
    return real.map(x => { const L = real.filter(y => Math.min(x.hi, y.hi) - Math.max(x.lo, y.lo) > 1e-3).map(y => y.j), z = q => L.map(j => M.faces[j].z[q] * sg), top = L[z(flat).indexOf(Math.max(...z(flat)))]; return { ...x, I: [k, k1].map(q => q === flat ? Math.max(...z(q)) + .5 : Math.min(...z(q)) - .5), slide: join[top] * sg, ref: join[top] * sg }; });
  })(), whole = { I: inner, slide: 0, ref: core * sg };
  const hub = M.faces.map((f, j) => { if (!opening || !moving[j]) return whole; const mine = parts.filter(x => top1(x.j) === top1(j)); if (mine.length) return mine.reduce((a, b) => b.hi - b.lo > a.hi - a.lo + 1e-6 ? b : a); const S = f.poly.map(p => dot(sub(ap(f.M[flat], p), o0), e)), m = S.reduce((a, b) => a + b, 0) / S.length; return parts.reduce((b, x) => { const q = Math.max(x.lo - m, m - x.hi, 0); return q < b[0] ? [q, x] : b; }, [1e9, whole])[1]; });
  // height of the crease at s: layers are told apart in the drawing by their distance from it, so nothing covers the start of the flap
  const level = s => { if (!parts.length) return lerp(inner[0], inner[1], v); let a = 0, b = 0; for (const x of parts) { const q = 1 / (1e-4 + Math.max(0, x.lo - s, s - x.hi) ** 2); a += q; b += q * lerp(x.I[0], x.I[1], v); } return b / a; };
  folds.forEach((x, j) => { if (x === null) folds[j] = beside(M.faces[j].z[flat]) ?? (2 * inner[opening ? 0 : 1] - M.faces[j].z[bent1] * sg) * sg; });
  // a thick stack is pressed together inside the bend, all its layers alike, or the outer ones would have to stretch
  const deep = Math.max(thick + 1, ...[...lifts].map(j => inner[0] - M.faces[j].z[flat] * sg + .5)), tight = opening ? 1 : Math.min(1, 0.015 / (deep * EPS));
  // the highest layer under the flap where it lies flat: turning over an old crease, the flap stays above it, however that layer shifts
  const bed = hinge ? stay.filter(f => { const c = cen(f.poly.map(p => ap(f.M[flat], p))); return dot(sub(c, o0), n) > 0 && M.faces.every((g, j) => !moving[j] || g.z[flat] * sg > f.z[flat] * sg); }) : [];
  let t = 0, v = 0;
  return {
    // how far the crease is set at a point of the paper: 0 ahead of the thumb, 1 behind it
    fresh: opening ? null : g => Math.abs(g.d[0] * e[1] - g.d[1] * e[0]) < 1e-5 && Math.abs(dot(sub(g.p, o0), n)) < 1e-4,   // is this the fold being made?
    seam: opening ? null : (f, x, y) => t <= carry ? 0 : sheet.set(dot(sub(ap(f.M[flat], [x, y]), o0), e), t, ride),
    depth: (f, x, y) => dot(sub(ap(f.M[flat], [x, y]), o0), n),   // distance from the crease
    // is this point on the crease, and still round?
    round: opening || hinge ? null : (f, x, y) => { const w = sub(ap(f.M[flat], [x, y]), o0); return Math.abs(dot(w, n)) < 1e-3 && (t <= carry || sheet.set(dot(w, e), t, ride) < 0.5); },
    grid: gridOf(flat, o0, n, e, j => moving[j] || lifts.has(j), .004, .03, Math.min(.06, .0375 * (sheet.ends[1] - sheet.ends[0])), sheet.ends), from: [null, k], into: [null, k1], T, sheet, ride, hold, moving, lifts, flat,
    begin(u) { finish(this); t = clamp(u * T - pad, 0, carry + hold + ride); if (t > carry) t = Math.max(carry, t - hold); v = smooth(t / carry); },
    point(fi, f, x, y, o) { this.place(fi, f, x, y, o); o[6] = level(dot(sub(ap(f.M[flat], [x, y]), o0), e)) * EPS * sg; },
    place(fi, f, x, y, o) {
      const q = ap(f.M[flat], [x, y]), z0 = f.z[k] * EPS, z1 = f.z[k1] * EPS;
      if (lifts.has(fi)) {
        const w = sub(q, o0), d = dot(w, n), s = dot(w, e);
        if (d > sheet.d0) { const set = t <= carry ? 0 : sheet.passed(s, t, ride), p = sheet.pressed(set), I0 = inner[0] * EPS, I1 = inner[1] * EPS; sheet.at(d, s, set > 0 ? sheet.local(set) : Math.min(t, carry), g); const x = lerp(g[0], d, p), y = s + sheet.slip(d, s, t); o[0] = o0[0] + n[0] * x + e[0] * y; o[1] = o0[1] + n[1] * x + e[1] * y; o[2] = Math.max(0, g[2]) * (1 - p) * sg; const nx = g[3] * (1 - p), nz = lerp(g[5], 1, p), l = Math.hypot(nx, nz) || 1, turned = smooth((1 - nz / l) / 2), I = lerp(I0 + core * EPS * sg * v, I1, turned), z = lerp(z0 * sg + (z1 - z0 - core * EPS) * sg * v - I0, I1 - folds[fi] * EPS * sg, turned); o[3] = n[0] * nx / l * z * tight; o[4] = n[1] * nx / l * z * tight; o[5] = (nz / l * z * lerp(tight, 1, (nz / l) ** 2) + I) * sg; return; }
      }
      if (!moving[fi]) { o[0] = q[0]; o[1] = q[1]; o[2] = o[3] = o[4] = 0; o[5] = lerp(z0, z1, v); return; }
      const w = sub(q, o0), d = Math.max(0, dot(w, n)), s = dot(w, e); const set = opening || t <= carry ? 0 : sheet.passed(s, t, ride); sheet.at(d, s, set > 0 ? sheet.local(set) : Math.min(t, carry), g); if (sheet.c) g[2] = Math.max(0, g[2]);   // the paper lying still stops it, on both sides of the crease
      g[1] += sheet.slip(d, s, t) * (opening ? 1 - sheet.settle(t) : 1);
      const p = opening ? sheet.settle(t) : sheet.pressed(set); let nx = g[3], ny = g[4], nz = g[5];
      if (p > 0) { g[0] = lerp(g[0], opening ? d : -d, p); g[2] = lerp(g[2], 0, p); nx = lerp(nx, 0, p); ny = lerp(ny, 0, p); nz = lerp(nz, opening ? 1 : -1, p); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
      // the layers change from their flat heights to their folded ones where the paper turns over, not with time: at the crease they run on into the paper lying still
      if (sheet.bend && set < 0.08 && d < 0.03 && nz > 0) { nx *= lerp(1, smooth(d / 0.03), smooth(nz / 0.5) * (1 - smooth(set / 0.08))); const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
      const own = opening || sheet.bend || sheet.c, w0 = opening ? 1 - v : v, turned = own ? smooth((1 - nz) / 2) : v, zf = f.z[flat] * EPS * sg, zo = f.z[over] * EPS * sg, { I, slide, ref } = hub[fi], I0 = I[opening ? 1 : 0] * EPS, I1 = (I[opening ? 0 : 1] - slide * (1 - w0)) * EPS;
      const H = lerp(I0 + (own ? ref * w0 * EPS : 0), I1, turned), h0 = lerp(zf + (own ? (join[fi] * sg - ref) * w0 * EPS : 0) - I0, I1 - zo, turned), h = lerp(h0, (deepest / 2 - rank[fi]) * EPS, smooth((1 - Math.abs(nz)) / .2) * smooth(d / .05));
      if (drawn) g[0] -= drawn * smooth(t / (.25 * carry)) * smooth((carry - t) / (.25 * carry)) * Math.min(1, d / D);
      o[0] = o0[0] + n[0] * g[0] + e[0] * g[1]; o[1] = o0[1] + n[1] * g[0] + e[1] * g[1]; o[2] = g[2] * sg;
      o[3] = (n[0] * nx + e[0] * ny) * h * tight; o[4] = (n[1] * nx + e[1] * ny) * h * tight; o[5] = (nz * h * lerp(tight, 1, nz * nz) + H) * sg;
      // paper in a round bend that has not turned over yet still lies in its old order
      let low; const side = g[0] + nx * h, at = q => (f.z[q] + (q === flat ? join[fi] * w0 : shift * (opening ? v : v - 1))) * EPS * sg, z = (o[2] + o[5]) * sg; low = lerp(at(over), at(flat), Math.max(smooth(side / soft + 0.5), smooth(nz / 0.3))); if (bed.length && side > 0) for (const b of bed) low = Math.max(low, lerp(low, (lerp(b.z[k], b.z[k1], v) * sg + .5) * EPS, smooth(side / (4 * EPS))));
      if (z < low && !M.thin) o[2] += (low - z) * sg;
    },
  };
}
function finish(act) { const s = act.sheet; if (s.done) return; act.gen = act.gen || s.run(); while (!act.gen.next().done); }

function flip(M, m, k, k1) {
  const v = Math.abs(m.d[1]) > 0.5, a = v ? 0 : 1, b = 1 - a, polys = M.faces.map(f => f.poly.map(p => { const q = ap(f.M[k], p); return [q[a], q[b]]; }));
  let lo = 1e9, hi = -1e9; for (const p of polys.flat()) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); }
  const c = (lo + hi) / 2; for (const P of polys) for (const p of P) p[0] -= c;
  const carry = 3 + 0.4 * (hi - lo), sheet = new Sheet(polys, { mode: 'flip', carry }), g = [0, 0, 0, 0, 0, 0], pad = 0.15, T = carry + 2 * pad; let t = 0, w = 0, p = 0, up = 0; const when = u => clamp(u * T - pad, 0, carry);
  // the hands of the simulated sheet lift it clear of a table; there is none here, so it turns on the spot, about its own middle
  return {
    turn: { way: u => jerk(when(u) / carry), carry: (q, w) => { const o = [0, 0, q[2] * Math.cos(PI * w)], d = q[a] - c; o[a] = d * Math.cos(PI * w) + c * (1 - 2 * w); o[b] = q[b]; o[2] += d * Math.sin(PI * w); return o; } },
    raised: u => sheet.raise(when(u)),
    grid: gridOf(k, v ? [c, 0] : [0, c], v ? [1, 0] : [0, 1], v ? [0, 1] : [1, 0], () => true, .035, .035, .12), from: [null, k], into: [null, k1], T, sheet, begin(u) { finish(this); t = when(u); w = jerk(t / carry); p = sheet.settle(t); up = sheet.raise(t); },
    point(fi, f, x, y, o) {
      const q = ap(f.M[k], [x, y]), d = q[a] - c; sheet.at(d, q[b], t, g);
      const h = lerp(high(f, k, q), -high(f, k1, ap(f.M[k1], [x, y])), w) * EPS, N = [lerp(g[3], 0, p), lerp(g[4], 0, p), lerp(g[5], -1, p)], l = Math.hypot(...N) || 1;
      o[a] = lerp(g[0], -d, p) + c * (1 - 2 * w); o[b] = lerp(g[1], q[b], p); o[2] = lerp(g[2] - up, 0, p);
      o[a + 3] = N[0] / l * h; o[b + 3] = N[1] / l * h; o[5] = N[2] / l * h;
    },
  };
}
function spin(M, m, k, k1) {
  let c = 1, s = 0, v = 0; return {
    turn: { way: jerk, carry: (q, w) => { const c = Math.cos(m.ang * w), s = Math.sin(m.ang * w); return [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]]; } },
    from: [null, k], into: [null, k1], T: 2.4, begin(u) { v = jerk(u); c = Math.cos(m.ang * v); s = Math.sin(m.ang * v); },
    point(fi, f, x, y, o) { const q = ap(f.M[k], [x, y]); o[0] = q[0] * c - q[1] * s; o[1] = q[0] * s + q[1] * c; o[2] = o[3] = o[4] = 0; o[5] = lerp(high(f, k, q), high(f, k1, ap(f.M[k1], [x, y])), v) * EPS; },
  };
}

/* ---------- exact paths for folds where several panels move at once ---------- */
// A panel is placed by the 3D images of two flat directions; returns its axes.
function frame(u0, v0, u3, v3) { // flat directions u0, v0 -> space directions u3, v3 (same angle between them)
  const g = Math.sign(crs(u0, v0)), N = unit3(cross(u3, v3)).map(x => x * g), w = cross(N, u3);
  return { u0, w0: [-u0[1], u0[0]], U: u3, W: w, N };
}
const place = (F, V0, V3, q, h, o) => { const r = sub(q, V0), a = dot(r, F.u0), b = dot(r, F.w0); for (let d = 0; d < 3; d++) { o[d] = V3[d] + F.U[d] * a + F.W[d] * b; o[d + 3] = F.N[d] * h; } };
const settleH = (f, k, k1, nz, v) => lerp(f.z[k], nz < 0 ? -f.z[k1] : f.z[k1], v) * EPS;
// The moving panels turn just above the layer they lie on, not at the middle of the stack. kind: which panels move; turn: which way up each one ends.
const ground = (M, kind, k) => Math.max(...M.faces.filter((_, j) => !kind[j]).map(f => f.z[k])) + .5;
const above = (F, V, p, f, k, k1, nz, g0, g1, v, o) => { const g = lerp(g0, g1, v) * EPS; place(F, V, [V[0], V[1], 0], p, (lerp(f.z[k] - g0, nz * (f.z[k1] - g1), v)) * EPS, o); o[5] += g; };

// Creased sheet drawn together into four flaps around its centre, then laid down as two and two.
function collapse(M, s) {
  const { k0, k1 } = s, T = 7.5, sec = M.faces.map(f => { const c = cen(f.poly.map(p => ap(f.M[k0], p))), a = Math.atan2(c[1], c[0]); return Math.floor((a + 2 * PI) / (PI / 4)) % 8; });
  const det = m => m[0] * m[3] - m[1] * m[2], side = M.faces.map(f => Math.sign(det(f.M[k0]) * det(f.M[k1])));   // which way up each panel ends
  let F = [], v = 0; const R = Math.SQRT1_2;
  return {
    from: [null, k0], into: [null, k1], T, begin(u) {
      v = smooth((u - 0.65) / 0.35); const b = PI / 4 * jerk(u / 0.8), cb = Math.cos(b), sb = Math.sin(b), lim = Math.acos(Math.min(1, R / cb)), A = lerp(PI / 4, lim, smooth((u - 0.45) / 0.55));
      const ray = (c) => { const r = Math.hypot(cb * c, sb); return Math.atan2(sb, cb * c) + Math.acos(Math.min(1, R / r)); }, ax = ray(Math.cos(A)), ay = ray(Math.sin(A)), ti = PI / 2 * jerk((u - 0.35) / 0.65);
      const tilt = p => [p[0], p[1] * Math.cos(ti) + p[2] * Math.sin(ti), -p[1] * Math.sin(ti) + p[2] * Math.cos(ti)];
      const dir = j => { const a = j * PI / 4, c = Math.round(Math.cos(a) * 1.2), d = Math.round(Math.sin(a) * 1.2); return tilt(j % 2 ? [c * cb * Math.cos(A), d * cb * Math.sin(A), -sb] : c ? [c * Math.cos(ax), 0, -Math.sin(ax)] : [0, d * Math.cos(ay), -Math.sin(ay)]); };
      F = Array.from({ length: 8 }, (_, j) => frame([Math.cos(j * PI / 4), Math.sin(j * PI / 4)], [Math.cos((j + 1) * PI / 4), Math.sin((j + 1) * PI / 4)], dir(j), dir(j + 1)));
    },
    point(fi, f, x, y, o) { const G = F[sec[fi]]; place(G, [0, 0], [0, 0, 0], ap(f.M[k0], [x, y]), settleH(f, k0, k1, side[fi], v), o); },
  };
}

// The end of a long sheet swings over onto the rest, which stays where it is, and draws both sides in between, pleat by pleat. All
// creases run through one point, so each is a ray that only turns. The outer rays lie evenly between the edges of the two ends, the
// others between them sink in towards the middle line.
function gather(M, s) {
  const { k0, k1, motion: { id, o: O, d, n } } = s, T = 6.4 + n, rd = PI / 180, al = 90 / (n + 1) * rd, last = 2 * n + 1, det = m => m[0] * m[3] - m[1] * m[2];
  const e = [Math.cos(d * rd), Math.sin(d * rd)], q = [-e[1], e[0]], flat = (w, g) => [0, 1].map(i => e[i] * Math.cos(w) + q[i] * Math.sin(w) * g), up = ([x, y, z]) => [e[0] * x + q[0] * y, e[1] * x + q[1] * y, z];
  const kind = M.faces.map(f => { for (let j = 0; j < last; j++) for (const g of [1, -1]) if (f.tags.has(`${id}g${j * g}`)) return j ? j * g : 'end'; return 0; }), turn = M.faces.map(f => Math.sign(det(f.M[k0]) * det(f.M[k1]))); let F = {}, v = 0;
  return {
    from: [null, k0], into: [null, k1], T, begin(u) {
      v = smooth((u - .35) / .65); const ph = Math.min(PI - 1e-5, PI * jerk(u)), c = Math.cos(al), s = Math.sin(al); F = { end: frame(e, q, up([Math.cos(ph), 0, Math.sin(ph)]), up([0, 1, 0])) };
      for (const g of [1, -1]) {
        const A = [c * Math.cos(ph), s * g, c * Math.sin(ph)], C = [-c, s * g, 0], N = unit3(cross(A, C).map(x => x * g)), w = Math.acos(clamp(dot3(A, C), -1, 1)), B = unit3(cross(N, A).map(x => x * g)), ray = [];
        for (let j = 1; j <= last; j++) { const h = w * (j - 1) / (2 * n), P = A.map((x, i) => x * Math.cos(h) + B[i] * Math.sin(h)); if (j % 2) { ray[j] = P; continue; } const r = Math.min(1, c / Math.cos(w / (2 * n))); ray[j] = P.map((x, i) => x * r + N[i] * Math.sqrt(1 - r * r)); }
        for (let j = 1; j < last; j++) F[j * g] = frame(flat(j * al, g), flat((j + 1) * al, g), up(ray[j]), up(ray[j + 1]));
      }
    },
    point(fi, f, x, y, o) {
      const k = kind[fi], p = ap(f.M[k0], [x, y]); if (!k) { o[0] = p[0]; o[1] = p[1]; o[2] = o[3] = o[4] = 0; o[5] = lerp(f.z[k0], f.z[k1], v) * EPS; return; }
      place(F[k], O, [O[0], O[1], 0], p, settleH(f, k0, k1, turn[fi], v), o);
    },
  };
}

// Crimps. The strip is folded in half; its folded edge bends in its own plane by the angle th while a small wedge on each half turns
// over. Inside: the strip opens like a book and the bent end, which stays closed, slips in between its halves. Outside: the strip stays
// closed and the straight end opens around it. Either way the angle of the opening follows exactly from the bend.
// Scissors run along the lines. Behind them the paper that falls off is lifted a little, like a page; then it is taken away.
function cut(M, s) {
  const { lines, keep } = s.motion, k = s.k0, F = M.faces, kept = f => { const c = cen(f.poly); return lines.every(([a, b]) => sdist(a, b, c) * sdist(a, b, keep) > 0); }, piece = F.map(f => kept(f) ? -1 : null);
  let n = 0; F.forEach((_, j) => { if (piece[j] !== null) return; piece[j] = n; for (let more = true; more;) { more = false; for (const e of M.edges) if (e.b) for (const [a, b] of [[e.a.face, e.b.face], [e.b.face, e.a.face]]) if (piece[a] === n && piece[b] === null) { piece[b] = n; more = true; } } n++; });
  const first = lines[0], d = s.motion.dir || unit(sub(first[1], first[0])), all = F.flatMap(f => f.poly), run = all.map(p => dot(p, d)), L = Math.max(...run) - Math.min(...run), K = .62 / L, away = 1.7;
  const P = Array.from({ length: n }, (_, q) => { const own = F.filter((_, j) => piece[j] === q), c = cen(own.map(f => cen(f.poly))), o = sub(c, keep), side = dot(o, [-d[1], d[0]]) > 0 ? 1 : -1, at = own.flatMap(f => f.poly).map(p => dot(p, d)), lo = Math.min(...at), hi = Math.max(...at); return { lo, hi, out: [-d[1] * side, d[0] * side], T: 1 + (hi - lo) / 1.5 }; });
  let t = 0; for (const p of P) { p.t = t; t += p.T; } const T = t + away + .3; let g = 0;
  return {
    T, grid: gridOf(k, [0, 0], d, [-d[1], d[0]], j => piece[j] >= 0, .09, .09, .5), cuts: true, begin(u) { const at = u * T; for (const p of P) p.front = lerp(p.lo, p.hi, smooth((at - p.t) / p.T)); g = clamp((at - t) / away, 0, 1); this.fade = smooth((g - .45) / .5); },
    point(fi, f, x, y, o) { const q = ap(f.M[k], [x, y]), p = P[piece[fi]]; o[0] = q[0]; o[1] = q[1]; o[2] = o[3] = o[4] = 0; o[5] = f.z[k] * EPS; if (!p) return;
      const a = Math.max(0, p.front - dot(q, d)), c = K * (1 - smooth(g)), w = c > 1e-4 ? a - Math.sin(c * a) / c : 0, go = 1.5 * L * g * g; o[0] += d[0] * w + p.out[0] * go; o[1] += d[1] * w + p.out[1] * go; o[2] = (c > 1e-4 ? (1 - Math.cos(c * a)) / c : 0) + .12 * smooth(g * 2); },
  };
}
function crimp(M, s) {
  const { k0, k1, motion: { id, out, half, under, ends, held } } = s, T = 4.6, rd = PI / 180, det = m => m[0] * m[3] - m[1] * m[2], all = [...ends.map(e => ({ ...e, id, live: true })), ...held.map(e => ({ ...e, live: false }))];
  const turn = M.faces.map(f => Math.sign(det(f.M[k0]) * det(f.M[k1]))), top = M.faces.map(f => (f.tags.has(half) ? 1 : 0) !== under);
  const part = M.faces.map(f => { for (const [j, e] of all.entries()) for (const w of ['T', 'W']) if (f.tags.has(`${e.id}${w}${e.i}`)) return [j, w]; return null; });
  for (const e of all) { e.e = [Math.cos(e.a * rd), Math.sin(e.a * rd)]; e.p = [-e.e[1] * e.s, e.e[0] * e.s]; e.h = e.th / 2 * rd; }
  // A height in the stack counts every layer of the whole model, also those that lie elsewhere: the end of a thin trunk can sit 55 layers
  // from the middle with only six layers of paper there. The parts turn on their own creases, so they are taken at the height where
  // their paper really is, with their innermost layer next to the middle. low: by how many layers each panel is lowered before and after;
  // the drawing, which draws all layers together the same way, then only adds what is left. Only the drawn paper is lowered (M.drawn):
  // the bookkeeping of the stack, which the checks follow, keeps its own heights.
  const low = new Float32Array(M.faces.length * 2);
  for (const hi of [0, 1]) for (const [q, k] of [[0, k0], [1, k1]]) { if (M.faces[0].lean && M.faces[0].lean[k]) continue;   // leaning panels lie where they really are
    const mine = M.faces.map((f, i) => !!part[i] && +top[i] === hi), z = M.faces.filter((f, i) => mine[i]).map(f => f.z[k]); if (!z.length) continue;
    const s = Math.sign(z.reduce((a, b) => a + b, 0)) || 1, c = Math.max(0, Math.min(...z.map(x => x * s)) - .5); mine.forEach((m, i) => { if (m) low[i * 2 + q] = s * c; });
  }
  const zl = (f, fi, q, l = M.drawn, at = cen(f.poly)) => { const k = q ? k1 : k0; return high(f, k, ap(f.M[k], at)) - (l ? low[fi * 2 + q] : 0); };
  // A wedge turns on one of its surfaces at the first crease, where it folds over onto the strip, and on its other one at the second,
  // where the bent end folds back over it. These surfaces keep their places in the stack.
  for (const [j, e] of all.entries()) e.gs = [false, true].map(l => [0, 1].map(hi => { const z = q => M.faces.map((f, i) => [f, i]).filter(([, i]) => part[i] && part[i][0] === j && part[i][1] === 'W' && +top[i] === hi).map(([f, i]) => zl(f, i, q, l)), up = !hi === !out, a = z(0), b = z(1), after = z => up ? Math.min(...z) - .5 : Math.max(...z) + .5, before = z => up ? Math.max(...z) + .5 : Math.min(...z) - .5; return e.live ? [[before(a), after(b)], [after(a), before(b)]] : [[after(a), after(b)], [before(a), before(b)]]; }));
  const E = all[0]; let S = null, F = [], v = 0; const put = (q, x, p, y, z) => [q.e[0] * x + p[0] * y, q.e[1] * x + p[1] * y, z];
  return {
    from: [null, k0], into: [null, k1], T, low, begin(u) {   // v: the layers reach their new height while the paper is still a little open
      v = smooth((u - .2) / .6); const w = jerk(u); let be = 0; 
      if (!out) for (const e of ends) { const h = e.th / 2 * rd, d = 2 * h * w; be = Math.max(be, Math.acos(clamp((1 - Math.tan(h) * Math.sin(d)) / Math.cos(d), -1, 1))); }
      const cb = Math.cos(be), sb = Math.sin(be), c2 = Math.cos(2 * be), s2 = Math.sin(2 * be); S = frame(E.e, E.p, put(E, 1, E.p, 0, 0), put(E, 0, E.p, c2, s2));
      F = all.map(e => {
        // the bend that goes with this opening; a finished bend yields a little and comes back
        const bend = () => { const tn = Math.tan(e.h); return Math.atan2(tn, cb) + Math.acos(clamp(1 / Math.hypot(tn, cb), -1, 1)); }, d = e.live ? 2 * e.h * w : bend(), cd = Math.cos(d), sd = Math.sin(d);
        // in the middle plane of the opening: direction of the bent edge, and across it
        const X = put(e, cd, e.p, sd * cb, sd * sb), f0 = e.e.map((x, i) => -Math.sin(e.h) * x + Math.cos(e.h) * e.p[i]), old = e.live ? 0 : 2 * e.h, u0 = e.e.map((x, i) => x * Math.cos(old) + e.p[i] * Math.sin(old)), p0 = e.e.map((x, i) => -x * Math.sin(old) + e.p[i] * Math.cos(old)), G = { p0 };
        for (const hi of [0, 1]) {
          const bt = out ? Math.acos(clamp(Math.cos(e.h) / Math.cos(d - e.h), -1, 1)) * (hi ? 1 : -1) : 0, P = out ? put(e, -sd * Math.cos(bt), e.p, cd * Math.cos(bt), Math.sin(bt)) : put(e, -sd, e.p, cd * cb, cd * sb);
          const f3 = put(e, -Math.sin(e.h), e.p, Math.cos(e.h) * (hi ? c2 : 1), Math.cos(e.h) * (hi ? s2 : 0)); G['T' + hi] = frame(u0, p0, X, P);
          G['W' + hi] = frame(f0, p0, f3, P); G['N' + hi] = hi ? [S.N, G.T1.N] : [[0, 0, 1], G.T0.N]; if (out) G['N' + hi][0] = [0, 0, 1];
        }
        return G; });
    },
    point(fi, f, x, y, o) {
      const p = ap(f.M[k0], [x, y]), w = part[fi], at = [x, y];
      if (!w) { const h = lerp(high(f, k0, p), turn[fi] * high(f, k1, ap(f.M[k1], at)), v) * EPS; if (top[fi] && !out) place(S, E.at, [E.at[0], E.at[1], 0], p, h, o); else { o[0] = p[0]; o[1] = p[1]; o[2] = o[3] = o[4] = 0; o[5] = h; } return; }
      const e = all[w[0]], hi = top[fi] ? 1 : 0, G = F[w[0]], z0 = zl(f, fi, 0, M.drawn, at), z1 = zl(f, fi, 1, M.drawn, at); if (w[1] === 'T') { place(G['T' + hi], e.at, [e.at[0], e.at[1], 0], p, lerp(z0, turn[fi] < 0 ? -z1 : z1, v) * EPS, o); return; }
      // between the two creases from the one to the other
      const q = sub(p, e.at), l = Math.hypot(...q), c = l < 1e-9 ? 0 : clamp(Math.acos(clamp(dot(q, e.live ? e.p : G.p0) / l, -1, 1)) / e.h, 0, 1), [A, B] = G['N' + hi], n = unit3(B.map((x, i) => lerp(x, A[i], c))), eg = e.gs[+!!M.drawn], [g0, g1] = [0, 1].map(i => lerp(eg[hi][1][i], eg[hi][0][i], c)), g = lerp(g0, g1, v);
      place(G['W' + hi], e.at, [e.at[0], e.at[1], 0], p, lerp(z0 - g0, turn[fi] * (z1 - g1), v) * EPS, o); for (let d = 0; d < 3; d++) o[d + 3] += n[d] * g * EPS;
    },
  };
}

// The front point P swings up about the line through V while the side corners C are drawn in.
function petal(M, s) {
  const { k0, k1, motion: { p: P, v: V, c: C, left, right, up } } = s, T = 7, L = [-1, 1].map(g => ({ V: [-g * V[0], V[1]], C: [-g * C[0], C[1]] }));
  const kind = M.faces.map(f => { const j = f.tags.has(left) ? 0 : f.tags.has(right) ? 1 : -1, u = f.tags.has(up); return j < 0 ? (u ? 'up' : '') : (u ? 'f' : 'b') + j; });
  const a = Math.atan2(V[1] - P[1], P[0] - V[0]), l0 = L[0], fl = Math.hypot(C[0] - V[0], C[1] - V[1]);
  let F = {}, v = 0;
  return {
    from: [null, k0], into: [null, k1], T, begin(u) {
      const w = jerk(u); v = smooth(w); const ph = PI * w, c2 = Math.cos(ph / 2), s2 = Math.sin(ph / 2), de = 2 * Math.atan(Math.tan(a) * c2);
      F = {}; const P3 = [P[0], V[1] + (P[1] - V[1]) * Math.cos(ph), -(P[1] - V[1]) * Math.sin(ph)];
      F.up = frame([1, 0], [0, 1], [1, 0, 0], [0, Math.cos(ph), -Math.sin(ph)]);
      L.forEach((q, j) => { const g = j ? -1 : 1, c3 = [g * Math.cos(de) * fl, -Math.sin(de) * c2 * fl, Math.sin(de) * s2 * fl], cu = unit3(c3), v0 = sub(q.C, q.V), e = sub(P, q.V), el = Math.hypot(...e);
        F['f' + j] = frame([e[0] / el, e[1] / el], unit(v0), [(P3[0] - q.V[0]) / el, (P3[1] - q.V[1]) / el, P3[2] / el], cu); F['b' + j] = frame([e[0] / el, e[1] / el], unit(v0), [e[0] / el, e[1] / el, 0], cu); });
    },
    point(fi, f, x, y, o) {
      const k = kind[fi], q = ap(f.M[k0], [x, y]);
      if (!k) { o[0] = q[0]; o[1] = q[1]; o[2] = o[3] = o[4] = 0; o[5] = lerp(f.z[k0], f.z[k1], v) * EPS; return; }
      const V0 = k === 'up' ? V : L[+k[1]].V, flipped = f.M[k0][0] * f.M[k0][3] - f.M[k0][1] * f.M[k0][2] > 0 !== f.M[k1][0] * f.M[k1][3] - f.M[k1][1] * f.M[k1][2] > 0;
      place(F[k], V0, [V0[0], V0[1], 0], q, settleH(f, k0, k1, flipped ? -1 : 1, v), o);
    },
  };
}

// A flap stands up on its hinge, opens, and is pressed flat with its folded edge over the hinge.
function squash(M, s) {
  const { k0, k1, motion: { a, u, w, flap, tip, up } } = s, T = 6.5, fi = Math.acos(dot(u, w)), side = crs(u, w) > 0 ? 1 : -1, q = [-u[1] * side, u[0] * side], mid = unit([u[0] + w[0], u[1] + w[1]]), det = m => m[0] * m[3] - m[1] * m[2];
  const kind = M.faces.map(f => !f.tags.has(flap) ? '' : f.tags.has(tip) ? (f.tags.has(up) ? 'ua' : 'la') : f.tags.has(up) ? 'ub' : 'lb'), turn = M.faces.map(f => Math.sign(det(f.M[k0]) * det(f.M[k1]))), g0 = ground(M, kind, k0), g1 = ground(M, kind, k1); let F = {}, v = 0;
  return {
    from: [null, k0], into: [null, k1], T, begin(x) {
      v = smooth((x - .3) / .7); const th = PI / 2 * jerk(clamp(x / .55, 0, 1)), de = fi * (1 - jerk(clamp((x - .4) / .6, 0, 1))), ct = Math.cos(th), st = Math.sin(th), e = [q[0] * ct, q[1] * ct, st], n = [-q[0] * st, -q[1] * st, ct];
      const on = g => [0, 1, 2].map(d => (u[d] || 0) * Math.cos(g) + e[d] * Math.sin(g)), m = on(de / 2), S = on(de), cw = Math.min(1, Math.cos(fi / 2) / Math.cos(de / 2)), sw = Math.sqrt(1 - cw * cw), U = m.map((c, d) => c * cw + n[d] * sw), L = m.map((c, d) => c * cw - n[d] * sw), h = [u[0], u[1], 0];
      F = { ub: frame(u, mid, h, U), lb: frame(u, mid, h, L), ua: frame(mid, w, U, S), la: frame(mid, w, L, S) };
    },
    point(i, f, x, y, o) { const k = kind[i], p = ap(f.M[k0], [x, y]); if (!k) { o[0] = p[0]; o[1] = p[1]; o[2] = o[3] = o[4] = 0; o[5] = lerp(f.z[k0], f.z[k1], v) * EPS; return; } above(F[k], a, p, f, k0, k1, turn[i], g0, g1, v, o); },
  };
}

// The middle S of a lower edge swings up about the line through the corners V, while the side corners C are drawn in towards the centre.
function frog(M, s) {
  const { k0, k1, motion: { id, s: S, v, c, b } } = s, T = 7, L = [1, -1].map(g => ({ V: [v[0] * g, v[1]], C: [c[0] * g, c[1]] })), det = m => m[0] * m[3] - m[1] * m[2];
  const kind = M.faces.map(f => ['up', 'f0', 'f1', 'b0', 'b1'].find(n => f.tags.has(id + n)) || ''), turn = M.faces.map(f => Math.sign(det(f.M[k0]) * det(f.M[k1]))), g0 = ground(M, kind, k0), g1 = ground(M, kind, k1); let F = {}, t = 0;
  return {
    from: [null, k0], into: [null, k1], T, begin(u) {
      const w = jerk(u), ph = PI * w, co = Math.cos(ph), si = Math.sin(ph); t = smooth(w); F = { up: frame([1, 0], [0, 1], [1, 0, 0], [0, co, -si]) };
      L.forEach(({ V, C }, j) => {
        const s2 = unit(sub(S, V)), c2 = unit(sub(C, V)), b2 = unit(sub(b, V)), s3 = [s2[0], s2[1] * co, -s2[1] * si], b3 = [b2[0], b2[1], 0];
        // the edge towards C keeps its angle to both its neighbours
        const g = dot3(s3, b3), A = dot(s2, c2), B = dot(c2, b2), q = 1 - g * g, x = (A - g * B) / q, y = (B - g * A) / q, z = Math.sqrt(Math.max(0, (1 - x * x - y * y - 2 * x * y * g) / q)), n = cross(s3, b3).map((e, d, n) => n[2] < 0 ? -e : e), c3 = [0, 1, 2].map(d => s3[d] * x + b3[d] * y + n[d] * z);
        F['f' + j] = frame(s2, c2, s3, c3); F['b' + j] = frame(b2, c2, b3, c3); });
    },
    point(i, f, x, y, o) { const k = kind[i], p = ap(f.M[k0], [x, y]); if (!k) { o[0] = p[0]; o[1] = p[1]; o[2] = o[3] = o[4] = 0; o[5] = lerp(f.z[k0], f.z[k1], t) * EPS; return; } const V = k === 'up' ? L[0].V : L[+k[1]].V; above(F[k], V, p, f, k0, k1, turn[i], g0, g1, t, o); },
  };
}

// A corner stands up and is laid down as an ear. Four creases meet in V, so when one side has turned by some angle, all the rest is
// given: the tangents of half the angles keep the same ratio all the way.
function rabbit(M, s) {
  const { k0, k1, motion: { id, list } } = s, T = 7, names = list.flatMap((_, j) => ['a' + j, 'b' + j, 'e' + j]), det = m => m[0] * m[3] - m[1] * m[2], kind = M.faces.map(f => names.find(n => f.tags.has(id + n)) || ''), turn = M.faces.map(f => Math.sign(det(f.M[k0]) * det(f.M[k1])));
  const g0 = ground(M, kind, k0), g1 = ground(M, kind, k1), about = (u, q, an) => { const d = dot(u, q), w = [q[0] - u[0] * d, q[1] - u[1] * d]; return [u[0] * d + w[0] * Math.cos(an), u[1] * d + w[1] * Math.cos(an), Math.hypot(...w) * Math.sin(an)]; };
  const L = list.map(({ v, a, b, c, f }) => { const [ua, ub, uc, uf] = [a, b, c, f].map(q => unit(sub(q, v))), want = dot(uc, uf);
    const other = al => { const C = about(ua, uc, al), d = dot(ub, uf), w = [uf[0] - ub[0] * d, uf[1] - ub[1] * d], P = C[0] * w[0] + C[1] * w[1], Q = C[2] * Math.hypot(...w), R = want - (C[0] * ub[0] + C[1] * ub[1]) * d, m = Math.atan2(Q, P), n = Math.acos(clamp(R / Math.hypot(P, Q), -1, 1)); return [m + n, m - n].map(x => Math.tan(x / 2) / Math.tan(al / 2)); };
    const X = other(1), Y = other(2), k = X.find(x => x > 0 && Y.some(y => Math.abs(y - x) < 1e-6)); if (!k) throw Error('this rabbit ear cannot be folded flat'); return { v, ua, ub, uc, uf, k: Math.sqrt(k) }; });
  let F = {}, t = 0;
  return {
    from: [null, k0], into: [null, k1], T, begin(u) {
      const w = jerk(u), h = Math.tan(Math.min(w, 1 - 1e-9) * PI / 2); t = smooth(w); F = {};
      L.forEach(({ ua, ub, uc, uf, k }, j) => { const C = about(ua, uc, 2 * Math.atan(h / k)), D = about(ub, uf, 2 * Math.atan(h * k)); F['a' + j] = frame(ua, uc, [...ua, 0], C); F['b' + j] = frame(ub, uf, [...ub, 0], D); F['e' + j] = frame(uc, uf, C, D); });
    },
    point(i, f, x, y, o) { const n = kind[i], p = ap(f.M[k0], [x, y]); if (!n) { o[0] = p[0]; o[1] = p[1]; o[2] = o[3] = o[4] = 0; o[5] = lerp(f.z[k0], f.z[k1], t) * EPS; return; } above(F[n], L[+n.slice(1)].v, p, f, k0, k1, turn[i], g0, g1, t, o); },
  };
}

// Reverse folds. Each belongs to a spine: the fold shared by the two halves of the point, which runs from the point into the rest of the paper.
// V: where the new crease meets the spine; r1: the spine from there into the body; n1: the side on which the paper lies; al: the angle of
// the crease with r1.
const parts = M => M.steps.flatMap(s => (s.parts || []).map((p, j) => { p.k = s.k0 + j; return p; }));
function spineOf(M, r) {
  if (r.spine) return r.spine; const N = r.id, k = r.k, faces = M.faces, tip = f => f.tags.has(N); let R = null, len = 0;
  for (const e of M.edges) if (e.b) { const A = faces[e.a.face], B = faces[e.b.face]; if (tip(A) && tip(B) && A.tags.has('h' + N) !== B.tags.has('h' + N)) { const p = ap(A.M[k], M.V[M.corners[e.a.c0][1]]), q = ap(A.M[k], M.V[M.corners[e.a.c1][1]]), l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > len) { len = l; R = [p, q]; } } }
  if (!R) throw Error('reverse fold without a spine');
  const d1 = sub(r.b, r.a), d2 = sub(R[1], R[0]), t = crs(sub(R[0], r.a), d2) / crs(d1, d2), V = [r.a[0] + d1[0] * t, r.a[1] + d1[1] * t];
  const far = Math.hypot(...sub(R[0], V)) > Math.hypot(...sub(R[1], V)) ? R[0] : R[1], r1 = unit(sub(V, far));
  let n1 = [-r1[1], r1[0]]; { let w = 0; for (const f of faces) if (tip(f)) w += dot(sub(cen(f.poly.map(p => ap(f.M[k], p))), V), n1); if (w < 0) n1 = [-n1[0], -n1[1]]; }
  let c = unit(d1); if (dot(c, n1) < 0) c = [-c[0], -c[1]];
  return r.spine = { V, r1, n1, al: Math.atan2(dot(c, n1), dot(c, r1)), a: r.a, b: r.b };
}
// The same spine in the flat state k: if the whole piece has been turned since that fold was made, the spine turned with it. over: it now lies
// face down, so that the upper half of the point is the lower one.
function spineAt(M, r, k) {
  const S = spineOf(M, r), W = M.steps.filter(s => s.whole && s.k0 > r.k && s.k1 <= k); if (!W.length) return S; const C = r.turned ||= new Map(), n = W.length; if (C.has(n)) return C.get(n);
  let T = [1, 0, 0, 1, 0, 0]; const f = M.faces[0], det = m => m[0] * m[3] - m[1] * m[2];
  for (const s of W) { const q = [[0, 0], [1, 0], [0, 1]].map(p => ap(f.M[s.k1], inv(f.M[s.k0], p))), R = [q[1][0] - q[0][0], q[2][0] - q[0][0], q[1][1] - q[0][1], q[2][1] - q[0][1], ...q[0]], e = ap(R, [T[4], T[5]]); T = [R[0] * T[0] + R[1] * T[2], R[0] * T[1] + R[1] * T[3], R[2] * T[0] + R[3] * T[2], R[2] * T[1] + R[3] * T[3], ...e]; }
  const v = d => [T[0] * d[0] + T[1] * d[1], T[2] * d[0] + T[3] * d[1]], out = { V: ap(T, S.V), r1: v(S.r1), n1: v(S.n1), al: S.al, a: ap(T, S.a), b: ap(T, S.b), over: det(T) < 0 }; C.set(n, out); return out;
}
// To push a point inside, the piece is opened like a book. The folder keeps one half still on its place and swings the other one away: here
// the half in front keeps still, and everything else moves around it, turned rigidly.
function held(M, act) {
  const { begin, point } = act, k0 = act.from[1], k1 = act.into[1], o = [0, 0, 0, 0, 0, 0, 0], area = P => { let A = 0; P.forEach((p, i) => { A += crs(p, P[(i + 1) % P.length]); }); return Math.abs(A) / 2; };
  // where a panel is now: one of its corners and three directions
  const three = M.faces.map(f => { let best = 0, T = null; for (let i = 2; i < f.poly.length; i++) { const T1 = [f.poly[0], f.poly[i - 1], f.poly[i]], A = area(T1); if (A > best) { best = A; T = T1; } } return T; });
  const pose = i => { const [a, b, c] = three[i].map(p => { point.call(act, i, M.faces[i], p[0], p[1], o); return [o[0], o[1], o[2]]; }), u = unit3(b.map((x, d) => x - a[d])), n = unit3(cross(u, c.map((x, d) => x - a[d]))); return { a, r: [u, cross(n, u), n] }; };
  const list = M.faces.map((_, i) => i).filter(i => three[i] && M.faces[i].M[k0].every((x, j) => Math.abs(x - M.faces[i].M[k1][j]) < 1e-5)); if (!list.length) return act;
  // panels that move as one while the book is open; of the big groups, the one in front
  begin.call(act, .5); const groups = new Map(); for (const i of list) { const n = pose(i).r[2], up = Math.sign(n[2] * (M.faces[i].M[k0][0] * M.faces[i].M[k0][3] - M.faces[i].M[k0][1] * M.faces[i].M[k0][2])) || 1, key = n.map(x => Math.round(x * up * 50)).join(), g = groups.get(key) || { A: 0, z: 0, big: i }, A = area(M.faces[i].poly); g.A += A; g.z += A * M.faces[i].z[k0]; if (A > area(M.faces[g.big].poly)) g.big = i; groups.set(key, g); }
  const G = [...groups.values()], most = Math.max(...G.map(g => g.A)), h = G.filter(g => g.A > most * .6).sort((a, b) => b.z / b.A - a.z / a.A)[0].big;
  begin.call(act, 0); const P0 = pose(h); begin.call(act, 1); const P1 = pose(h), R = [0, 0, 0, 0, 0, 0, 0, 0, 0]; let from = [0, 0, 0], to = [0, 0, 0];
  act.begin = u => { begin.call(act, u); const p = pose(h); from = p.a; to = P0.a.map((x, d) => lerp(x, P1.a[d], u)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = P0.r[0][i] * p.r[0][j] + P0.r[1][i] * p.r[1][j] + P0.r[2][i] * p.r[2][j]; };
  act.point = (fi, f, x, y, o) => {
    point.call(act, fi, f, x, y, o); const a = o[0] - from[0], b = o[1] - from[1], c = o[2] - from[2], d = o[3], e = o[4], g = o[5];
    for (let i = 0; i < 3; i++) { const r = R[i * 3], s = R[i * 3 + 1], t = R[i * 3 + 2]; o[i] = to[i] + r * a + s * b + t * c; o[i + 3] = r * d + s * e + t * g; }
  };
  return act;
}
// Reverse fold: open the two layers like a book until they lie flat, push the point through, and close them again with the point folded inside.
// A point that has been bent before (a leg with a knee, a neck with a head) opens over its whole length, together with the body it hangs from:
// only then is there room for the next bend without stretching the paper. Around each bend four creases meet, and in flat-folded paper opposite
// ones always turn by the same angle. So everything on the spine stands open equally far, at the angle be, and each bend straightens by itself.
function book(M, r, k, k1) {
  const faces = M.faces, N = r.id, all = parts(M).filter(p => p.id < N), q2 = f => cen(f.poly.map(p => ap(f.M[k], p))), tip = f => f.tags.has(N);
  const parent = r => { const own = faces.filter(f => f.tags.has(r.id)); return all.filter(p => p.id < r.id && own.every(f => f.tags.has(p.id))).pop(); };
  const line = r => { const L = []; for (let p = r; p; p = parent(p)) L.unshift(p); return L; }, spine = p => spineAt(M, p, k), half = p => f => f.tags.has('h' + p.id) === !spine(p).over ? 1 : -1, up = line(r).slice(0, -1), S0 = spine(up[0] || r), { V, r1, n1 } = S0, own = spine(r);
  // The other points already reversed on the same spine swing along with it. One that lies wholly on one side of the opening just rides along.
  const rides = p => r.side && !r.out && [1, -1].some(s => ['h', 'l'].every(g => faces.some(f => f.tags.has(g + p.id) && r.side.get(f) === s)) && !faces.some(f => f.tags.has(p.id) && r.side.get(f) === -s));
  const same = S => Math.abs(crs(S.r1, r1)) < 1e-4 && Math.abs(crs(sub(S.V, V), r1)) < 1e-4 && dot(S.n1, n1) > 0;
  const mates = all.map(line).filter(L => L[0] === up[0] || same(spine(L[0])) && !rides(L[0])).reverse();   // the last bend first
  const role = faces.map(f => {
    if (tip(f)) return { t: 'tip', S: up.map(spine), s: half(r)(f) };
    const L = mates.find(L => f.tags.has(L.at(-1).id)); if (L) return { t: 'mate', S: L.map(spine), s: half(L.at(-1))(f) };
    return dot(sub(q2(f), V), n1) < 1e-6 ? { t: '' } : { t: 'base', s: 0 };
  });
  // the opening lies between two layers, not at the middle of the stack
  const between = (q, side) => { const a = [], b = []; faces.forEach((f, j) => { const s = side(f, role[j]); if (s < 0) a.push(f.z[q]); if (s > 0) b.push(f.z[q]); }); return a.length && b.length ? (Math.max(...a) + Math.min(...b)) / 2 * EPS : 0; };
  const c0 = r.side ? between(k, f => r.side.get(f)) : 0, c1 = r.side ? between(k1, (f, g) => g.t === 'tip' ? g.s : 0) : 0;
  // which half each remaining layer belongs to: start at the points' own creases and follow the paper
  for (const e of M.edges) if (e.b) for (const [A, B] of [[role[e.a.face], role[e.b.face]], [role[e.b.face], role[e.a.face]]]) if (A.t && A.t !== 'base' && B.t === 'base' && !B.s) B.s = A.s;
  for (;;) {
    for (let more = true; more;) { more = false; for (const e of M.edges) if (e.b) {
      const A = role[e.a.face], B = role[e.b.face]; if (A.t !== 'base' || B.t !== 'base' || !A.s === !B.s) continue;
      const f = faces[e.a.face]; if ([e.a.c0, e.a.c1].every(x => Math.abs(dot(sub(ap(f.M[k], M.V[M.corners[x][1]]), V), n1)) < 3e-5)) continue;
      A.s = B.s = A.s || B.s; more = true;
    } }
    let j = -1; role.forEach((g, q) => { if (g.t === 'base' && !g.s && (j < 0 || Math.abs(faces[q].z[k]) > Math.abs(faces[j].z[k]))) j = q; }); // a separate layer: start from the outermost
    if (j < 0) break; const f = faces[j]; role[j].s = !r.out && f.tags.has('H' + N) ? 1 : !r.out && f.tags.has('L' + N) ? -1 : Math.sign(f.z[k] * EPS - c0) || 1;   // paper that does not hang on the point goes with the half it lies on
  }
  // each half turns on its outermost layer, so that its layers never swing across the spine
  const outer = s => [[k, c0], [k1, c1]].map(([q, c]) => { const z = faces.filter((_, j) => role[j].s === s).map(f => (f.z[q] * EPS - c) * s); return z.length ? (Math.max(...z) + EPS / 2) * s : 0; }), swing = { 1: outer(1), [-1]: outer(-1) };
  const T = 7; let be = 0, v = 0, F = new Map();
  // Where the paper beyond a bend sits while the halves stand at the angle be; turn: how far that swings its spine round in the middle plane.
  const bent = (S, straight) => {
    const cb = straight ? 0 : Math.cos(be), g = Math.cos(S.al) < 0 ? -1 : 1, at = cb => 2 * Math.atan2(Math.abs(Math.cos(S.al)), -g * Math.sin(S.al) * cb), th = at(cb), o = Math.sign(crs(S.r1, S.n1)) * (th - at(1));
    const R2 = [S.r1[0] * Math.cos(th) + S.n1[0] * Math.sin(th), S.r1[1] * Math.cos(th) + S.n1[1] * Math.sin(th), 0], bc = Math.cos(be), ca = Math.cos(S.al), sa = Math.sin(S.al), c0 = [S.r1[0] * ca + S.n1[0] * sa, S.r1[1] * ca + S.n1[1] * sa], [p, m] = [1, -1].map(s => frame([-S.r1[0], -S.r1[1]], c0, R2, [S.r1[0] * ca + S.n1[0] * sa * bc, S.r1[1] * ca + S.n1[1] * sa * bc, sa * Math.sin(be) * s]));
    return { 1: p, [-1]: m, V: S.V, co: Math.cos(o), si: Math.sin(o) };
  };
  const swung = (o, B) => { const x = o[0] - B.V[0], y = o[1] - B.V[1], n = o[3], m = o[4]; o[0] = B.V[0] + x * B.co - y * B.si; o[1] = B.V[1] + x * B.si + y * B.co; o[3] = n * B.co - m * B.si; o[4] = n * B.si + m * B.co; };
  const clear = (s, o) => { const x = M.thin ? 0 : Math.sin(be) * Math.abs(lerp(...swing[s], v)); o[0] += n1[0] * x; o[1] += n1[1] * x; };
  // At the spine every layer hangs on its own crease, joined to the half that stays down; the layers find their places side by side
  // a little further out. Without this, an old crease along the spine would gape and show as two lines.
  const JOIN = Math.max(0.14, ...[...swing[1], ...swing[-1]].map(x => 20 * Math.abs(x))), near = d => 1 - smooth(Math.abs(d) / JOIN);
  // They come together to less than one layer, not to nothing: layers in the same place would show through each other.
  const room = { 1: 1, [-1]: 1 }; for (const s of [1, -1]) { const z = faces.filter((_, j) => role[j].s === s).flatMap(f => [Math.abs(f.z[k] - c0 / EPS), Math.abs(f.z[k1] - c1 / EPS)]), most = z.length ? Math.max(...z) - Math.min(...z) : 0; room[s] = most > .9 ? 1 - .85 / most : 1; }
  const join = (o, s, h, w) => { if (M.thin || !w) return; w *= room[s]; const sb = Math.sin(be) * s, x = Math.abs(lerp(...swing[s], v)) * Math.sin(be) * w; o[0] -= n1[0] * x; o[1] -= n1[1] * x; o[3] += n1[0] * sb * h * w; o[4] += n1[1] * sb * h * w; o[5] += (1 - Math.cos(be)) * h * w; };
  const over = (S, q) => { const w = sdist(S.a, S.b, q), e = unit(sub(S.b, S.a)); return [q[0] + 2 * w * e[1], q[1] - 2 * w * e[0]]; };
  // how close a place is to the spine of the body and to every bend on the way there
  const close = (S, q) => { let w = 1; for (let j = S.length; j-- && w;) { w *= near(sdist(S[j].a, S[j].b, q)); q = over(S[j], q); } return w && w * near(dot(sub(q, V), n1)); };
  return {
    grid: gridOf(k, V, n1, r1, j => !!role[j].t, .012, .035, .06), from: [null, k], into: [null, k1], T, begin(u) {
      const open = u < 0.4, w = open ? jerk(u / 0.4) : 1 - jerk((u - 0.4) / 0.6); be = PI / 2 * w; v = smooth((u - 0.3) / 0.5); F = new Map([[own, bent(own, open)]]); for (const L of mates) for (const p of L) if (!F.has(spine(p))) F.set(spine(p), bent(spine(p)));
    },
    point(fi, f, x, y, o) {
      const g = role[fi], q = ap(f.M[k], [x, y]), c = lerp(c0, c1, v), h = lerp(f.z[k] * EPS - c0, f.z[k1] * EPS - c1, v);
      if (g.t === 'base') { const w = sub(q, V), a = dot(w, r1), d = dot(w, n1), cb = Math.cos(be), sb = Math.sin(be) * g.s; o[0] = V[0] + r1[0] * a + n1[0] * d * cb; o[1] = V[1] + r1[1] * a + n1[1] * d * cb; o[2] = d * sb; o[3] = -n1[0] * sb * h; o[4] = -n1[1] * sb * h; o[5] = cb * h + c; clear(g.s, o); join(o, g.s, h, near(d)); return; }
      if (!g.t) { o[0] = q[0]; o[1] = q[1]; o[2] = o[3] = o[4] = 0; o[5] = h + c; return; }
      const S = g.S, L = g.t === 'tip' ? own : S.at(-1), B = F.get(L);
      if (L === own) place(B[g.s], L.V, [...L.V, 0], q, lerp(f.z[k] * EPS - c0, c1 - f.z[k1] * EPS, v), o); else place(B[g.s], L.V, [...L.V, 0], over(L, q), -h, o);
      for (let j = S.length - (L === own ? 1 : 2); j >= 0; j--) swung(o, F.get(S[j]));
      o[5] += c; clear(g.s, o); join(o, g.s, h, L === own ? near(sdist(own.a, own.b, q)) * close(S, q) : close(S, q));
    },
  };
}
