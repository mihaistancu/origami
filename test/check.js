// Folds every model and checks, frame by frame, that the paper never tears, stretches,
// jumps or rushes, that every step ends exactly where the next one begins, and that no
// piece of paper passes through another.
import { Worker, isMainThread, parentPort } from 'worker_threads';
import { availableParallelism } from 'os';
import { compile, ap, high, tall, EPS } from '../js/engine.js';
import { MODELS, CATEGORIES } from '../js/models/index.js';
import { Crossings, Sides, stacking } from '../js/collide.js';
// contact closer than a few sheets is below what can be seen
const PAGES = 6;   // on an old crease a whole page turns: its two sides part by the layers that lie between them
const MIN_FOLDS = m => m.cat === 'Figures' ? 21 : 40, TOUCH = .006, SWAP = .0002, SHUT = 2.5, LINE = 1.5, TIP = .0365, STEP = 1, TWIN = 1.5, CORNER = 1, TIGHT = .05, GIVE = .13;   // more than 57 degrees within a few millimetres looks like a crease
let deepest = 0, hidden = 0, ledge = 0, astray = 0, swap = 0, mixed = 0, split = 0, twin = 0;
const FPS = 30, bad = []; let steps = 0, worst = 0, time = 0, fastest = 0, stretch = 0, give = 0;
function check(m) {
  const err = s => bad.push(`${m.name}: ${s}`);
  if (MODELS.filter(x => x.id === m.id).length > 1) err('duplicate id');
  if (!CATEGORIES.some(c => c.name === m.cat)) err('unknown category ' + m.cat);
  let M; try { M = compile(m); } catch (e) { err(e.message); return; }
  // every figure is folded from one whole square: nothing is cut off
  const square = outline(M), side = square.map((p, i) => Math.hypot(...[0, 1].map(d => square[(i + 1) % square.length][d] - p[d]))), diagonal = square.length === 4 && [0, 1].map(i => Math.hypot(square[i][0] - square[i + 2][0], square[i][1] - square[i + 2][1]));
  if (!diagonal || side.some(s => Math.abs(s - side[0]) > 1e-6) || Math.abs(diagonal[0] - diagonal[1]) > 1e-6) err('does not start from a square');
  if (M.before.length) err('is cut from a larger sheet');
  if (M.folds < MIN_FOLDS(m)) err(`only ${M.folds} folds`); inspect(M, err, 0, M.n);
}
// the corners of the sheet
const outline = M => { const n = new Map(); for (const e of M.edges) if (!e.b) for (const c of [e.a.c0, e.a.c1]) { const v = M.corners[c][1]; n.set(v, [...(n.get(v) || []), e]); } const go = [...n.keys()], far = v => n.get(v).map(e => [e.a.c0, e.a.c1].map(c => M.corners[c][1]).find(w => w !== v)), cross = v => { const [a, b] = far(v).map(w => [0, 1].map(d => M.V[w][d] - M.V[v][d])); return Math.abs(a[0] * b[1] - a[1] * b[0]) / (Math.hypot(...a) * Math.hypot(...b)); };
  const L = go.filter(v => cross(v) > 1e-6).map(v => M.V[v]), c = [0, 1].map(d => L.reduce((s, p) => s + p[d], 0) / L.length); return L.sort((p, q) => Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0])); };
// How much the paper stretches at any place while it moves. Paper hardly stretches at all, so a movement that needs more room than the sheet
// gives cannot be made by hand. A net of points on every panel, each compared with its neighbours 0.15 mm away. Left out: the narrow strip in
// which a new crease is just being bent and pressed.
const inPanel = (P, x, y) => { let s = 0; for (let q = 0; q < P.length; q++) { const A = P[q], B = P[(q + 1) % P.length], c = (B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0]); if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; };
const netOf = M => { const e = 2e-3, G = .035, L = []; M.faces.forEach((f, j) => { const xs = f.poly.map(p => p[0]), ys = f.poly.map(p => p[1]); for (let x = Math.min(...xs) + .004; x < Math.max(...xs); x += G) for (let y = Math.min(...ys) + .004; y < Math.max(...ys); y += G) if (inPanel(f.poly, x, y) && inPanel(f.poly, x + e, y) && inPanel(f.poly, x, y + e)) L.push([j, f, x, y]); }); return L; };
function* strains(M, i, net) {
  const A = M.acts(i), e = 2e-3, o = new Float64Array(7); let t0 = 0;
  for (const [n, a] of A.entries()) { const from = t0, h = a.sheet; t0 += a.T; if (a.solve || a.cuts) continue; let most = 0, when = 0;
    const L = !h ? net : net.filter(([j, f, x, y]) => !a.moving || (a.moving[j] || a.lifts.has(j)) && Math.abs(a.depth(f, x, y)) > (h.hinge && !h.c ? .004 : Math.max(1.6 * h.h, h.bend * 4)));
    for (let u = .04; u < 1; u += .04) { M.sample(i, (from + a.T * u) / A.T); a.begin(u); for (const [j, f, x, y] of L) {
      a.point(j, f, x, y, o); const p = [o[0], o[1], o[2]]; a.point(j, f, x + e, y, o); const X = [0, 1, 2].map(d => (o[d] - p[d]) / e); a.point(j, f, x, y + e, o); const Y = [0, 1, 2].map(d => (o[d] - p[d]) / e);
      const E = X[0] ** 2 + X[1] ** 2 + X[2] ** 2, G = Y[0] ** 2 + Y[1] ** 2 + Y[2] ** 2, F = X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2], l = Math.sqrt((E + G) / 2 + Math.hypot((E - G) / 2, F)) - 1; if (l > most) { most = l; when = u; } } }
    yield [n, most, when]; }
}
function inspect(M, err, from, to) {
  steps += to - from;
  if (M.tangled) err(`${M.tangled} edges shared by more than two facets`);
  { const a = f => { let s = 0; f.v.forEach((v, i) => { const p = M.V[v], q = M.V[f.v[(i + 1) % f.v.length]]; s += p[0] * q[1] - p[1] * q[0]; }); return s / 2; }, sm = M.faces.filter(f => a(f) < 1e-6); if (sm.length) err(`${sm.length} sliver facets`); }
  const size = Math.max(...M.box.map(b => b.r)), n = M.corners.length;
  const pairs = []; for (const f of M.faces) for (let a = 0; a < f.v.length; a++) for (let b = a + 1; b < f.v.length; b++) { const l = Math.hypot(M.V[f.v[a]][0] - M.V[f.v[b]][0], M.V[f.v[a]][1] - M.V[f.v[b]][1]); if (l > 0.1) pairs.push([f.start + a, f.start + b, l]); }
  for (let k = 0; k < M.faces[0].M.length; k++) { const b = stacking(M, k); if (b.length) { err(`impossible layer order in state ${k}: ${b[0].type}, panels ${b[0].f}`); break; } }
  const X = new Crossings(M), Y = new Sides(M), net = netOf(M);
  let last = M.sample(from, 0, new Float32Array(n * 3));
  for (let i = from; i < to; i++) {
    const s = M.steps[i], T = M.seconds(i), solved = s.solve, cut = s.motion && s.motion.type === 'cut'; time += T;
    if (!s.text) err(`step ${i + 1} has no text`);
    if (T < 1.2) err(`step ${i + 1} lasts only ${T.toFixed(1)} s`);
    for (const a of M.acts(i)) if (a.T < 1.2) err(`step ${i + 1} has a movement of only ${a.T.toFixed(1)} s`);
    // with their real thickness, the layers must run on across a crease that is not folded yet or already open again
    { let t0 = 0; const A = M.acts(i); for (const a of A) { const from = t0; t0 += a.T; if (!a.moving) continue;
      const h = a.sheet, open = h.mode === 'open', k = a.flat, pad = (a.T - h.carry - (a.ride || 0) - (a.hold || 0)) / 2, E = M.edges.filter(e => e.b && a.moving[e.a.face] !== a.moving[e.b.face] && M.faces[e.a.face].z[k] === M.faces[e.b.face].z[k]); let w = 0, at = 0;
      for (const q of [.15, .3, .5, .6, .7, .8, .85, .9, .95, 1]) {
        const P = M.sample(i, (from + pad + q * h.carry) / A.T, new Float32Array(n * 3)); if ((open || h.hinge) && Math.abs(h.frames[Math.min(h.frames.length - 1, Math.round(q * h.carry * 60))][2]) > .25) continue;   // an old crease may part by the thickness of what lies in it
       
        for (const e of E) for (const c of [e.a.c0, e.a.c1]) for (const d of [e.b.c0, e.b.c1]) { if (M.corners[c][1] !== M.corners[d][1]) continue; const [f, v] = M.corners[c]; if (a.round && !a.round(M.faces[f], ...M.V[v])) continue; const up = P[c * 3 + 2] - P[d * 3 + 2], g = Math.abs(open ? up : Math.hypot(P[c * 3] - P[d * 3], P[c * 3 + 1] - P[d * 3 + 1], up)) / EPS; if (g > w) { w = g; at = q; } }   // a crease that is still a little open shifts a thick stack sideways, not up
      }
      ledge = Math.max(ledge, w); if (w > STEP) err(`step ${i + 1}, movement ${A.indexOf(a) + 1}: the paper steps by ${w.toFixed(1)} layers at the crease at ${at}`);
    } }
    // the innermost layer, the one that gets the crease, keeps it as one line: its two sides stay together while the flap moves
    { const A = M.acts(i), tot = A.reduce((s, x) => s + x.T, 0); let from = 0; A.forEach((a, j) => { const f0 = from; from += a.T; if (!a.moving || !a.sheet) return; const k = a.flat, sg = -Math.sign(a.sheet.g);
      const E = M.edges.filter(e => e.b && a.moving[e.a.face] !== a.moving[e.b.face]).map(e => ({ e, z: M.faces[e.a.face].z[k] * sg, p: ap(M.faces[e.a.face].M[k], M.V[M.corners[e.a.c0][1]]), q: ap(M.faces[e.a.face].M[k], M.V[M.corners[e.a.c1][1]]) })).filter(x => Math.hypot(x.p[0] - x.q[0], x.p[1] - x.q[1]) > .05); if (!E.length) return;
      const o = E[0].p, l = Math.hypot(E[0].q[0] - o[0], E[0].q[1] - o[1]), d = [(E[0].q[0] - o[0]) / l, (E[0].q[1] - o[1]) / l], at = p => (p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1]; for (const x of E) x.r = [at(x.p), at(x.q)].sort((p, q) => p - q);
      const I = E.filter(x => !E.some(y => y !== x && y.z > x.z && Math.min(x.r[1], y.r[1]) - Math.max(x.r[0], y.r[0]) > .01));
      const apart = u => { const P = M.sample(i, (f0 + a.T * u) / tot, new Float32Array(n * 3)); let w = 0; for (const { e } of I) for (const c of [e.a.c0, e.a.c1]) for (const b of [e.b.c0, e.b.c1]) if (M.corners[c][1] === M.corners[b][1]) w = Math.max(w, Math.hypot(...[0, 1, 2].map(q => P[c * 3 + q] - P[b * 3 + q])) / EPS); return w; };
      const lying = apart(a.sheet.mode === 'open' ? .001 : .999); let w = 0; for (let u = .05; u < 1; u += .05) w = Math.max(w, apart(u)); if (!a.sheet.hinge) split = Math.max(split, w - lying); if (w > lying + (a.sheet.hinge ? PAGES : LINE)) err(`step ${i + 1}, movement ${j + 1}: the crease splits into two lines, ${w.toFixed(1)} layers apart`); }); }
    // a new crease must not show before the thumb has made it: no sharp corner and no line while the paper is carried over
    M.acts(i).forEach((a, j) => {
      if (!a.seam) return; const h = a.sheet, [s0, s1] = h.ends;
      a.begin(0); if (h.hinge) return; hidden++;
      const F = h.frames.slice(0, Math.round(h.carry * 60) + 1); let sharp = 0;
      for (const f of F) { let last = h.c ? null : 0; for (let q = 0; q < f.length / 3 - 1; q++) { const b = Math.atan2(f[q * 3 + 4] - f[q * 3 + 1], f[q * 3 + 3] - f[q * 3]); if (last !== null) sharp = Math.max(sharp, Math.abs(Math.atan2(Math.sin(b - last), Math.cos(b - last)))); last = b; } }
      if (sharp > CORNER * (h.bend ? 1.3 : 1) && h.h / sharp < TIGHT) err(`step ${i + 1}, movement ${j + 1}: the paper has a corner of ${(sharp * 57.3).toFixed(0)} degrees before it is pressed`);
      const R = a.ride; if (h.set(s0, h.carry, R) > 0 || h.set(s1, h.carry, R) > 0) err(`step ${i + 1}, movement ${j + 1}: seam before the thumb`);
      // the tip decides where the crease falls: it must lie in its final place, with the fold still round, before the thumb starts
      { const A = M.acts(i), from = A.slice(0, j).reduce((s, x) => s + x.T, 0), pad = (a.T - h.carry - R - a.hold) / 2, take = t => M.sample(i, (from + t) / A.T, new Float32Array(n * 3)), P = take(pad + h.carry + a.hold * .9), Q = take(a.T - 1e-4); let tip = 0, side = 0, up = 0;
        M.corners.forEach(([f, v], c) => { if (a.moving[f]) tip = Math.max(tip, a.depth(M.faces[f], ...M.V[v])); });
        M.corners.forEach(([f, v], c) => { if (a.moving[f] && a.depth(M.faces[f], ...M.V[v]) > tip - .02) { side = Math.max(side, Math.hypot(P[c * 3] - Q[c * 3], P[c * 3 + 1] - Q[c * 3 + 1])); up = Math.max(up, Math.abs(P[c * 3 + 2] - Q[c * 3 + 2])); } });
        astray = Math.max(astray, side, up); const free = h.bend ? 2 : 1;   // with no free paper beside the crease nothing can bulge: the fold is tighter and the tip slides a little more
        if (side > TIP * free || up > TIP * free) err(`step ${i + 1}, movement ${j + 1}: the tip is ${(Math.max(side, up) * 75).toFixed(1)} mm from its place when the thumb starts`);
        let round = 0; const g = [0, 0, 0, 0, 0, 0]; for (let q = 0; q <= 20; q++) { h.at(q / 20 * h.D, h.mid, h.carry, g); round = Math.max(round, g[2]); } if (round < Math.min(.02, .08 * h.D)) err(`step ${i + 1}, movement ${j + 1}: the fold is already flat before the thumb starts`); }
      // layers lying on each other stay in order all over the curl: no inner side may come out on top
      { const A = M.acts(i), tot = A.reduce((s, x) => s + x.T, 0), from = A.slice(0, j).reduce((s, x) => s + x.T, 0), G = .07, spots = new Map(), k = a.flat;
        M.faces.forEach((f, x) => { if (!a.moving[x] && !a.lifts.has(x)) return; const T = f.M[k], Q = f.poly.map(p => ap(T, p)), o = ap(T, [0, 0]), e = ap(T, [1, 0]), g = ap(T, [0, 1]), m = [e[0] - o[0], g[0] - o[0], e[1] - o[1], g[1] - o[1]], D = m[0] * m[3] - m[1] * m[2], xs = Q.map(p => p[0]), ys = Q.map(p => p[1]);
          const back = p => { const u = p[0] - o[0], v = p[1] - o[1]; return [(m[3] * u - m[1] * v) / D, (m[0] * v - m[2] * u) / D]; }, edge = p => Math.min(...Q.map((q, n) => { const r = Q[(n + 1) % Q.length]; return ((r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0])) / Math.hypot(r[0] - q[0], r[1] - q[1]) * Math.sign(D); }));
          for (let X = Math.ceil(Math.min(...xs) / G); X * G < Math.max(...xs); X++) for (let Y = Math.ceil(Math.min(...ys) / G); Y * G < Math.max(...ys); Y++) { const p = [X * G + .011, Y * G + .007]; if (edge(p) < .003) continue; const K = X + ',' + Y + (a.moving[x] ? 'm' : 's'); if (!spots.has(K)) spots.set(K, []); spots.get(K).push({ x, f, z: f.z[k], at: [p, [p[0] + .002, p[1]], [p[0], p[1] + .002]].map(back) }); } });
        const piles = [...spots.values()].filter(L => L.length > 1).map(L => L.sort((p, q) => p.z - q.z)), o = [0, 0, 0, 0, 0, 0];
        for (const u of [.2, .3, .4, .5, .6, .7, .8]) { M.sample(i, (from + a.T * u) / tot); for (const L of piles) {
          const [P, Px, Py] = L[0].at.map(q => { a.point(L[0].x, L[0].f, q[0], q[1], o); return o.slice(); }), s = [0, 1, 2].map(c => Px[c] - P[c]), r = [0, 1, 2].map(c => Py[c] - P[c]), N = [s[1] * r[2] - s[2] * r[1], s[2] * r[0] - s[0] * r[2], s[0] * r[1] - s[1] * r[0]], l = Math.hypot(...N) || 1; let last = null;
          for (const q of L) { a.point(q.x, q.f, q.at[0][0], q.at[0][1], o); const h = [0, 1, 2].reduce((w, c) => w + (o[c] + o[c + 3]) * N[c] / l, 0); if (last !== null) swap = Math.max(swap, last - h); last = h; } } }
        if (swap > SWAP) { err(`step ${i + 1}, movement ${j + 1}: layers change places by ${(swap / EPS).toFixed(1)} layers inside the curl`); } mixed = Math.max(mixed, swap); swap = 0; }
      let half = false; for (let q = 0; q <= 40; q++) { const t = h.carry + R * q / 40; if (h.set(s0, t, R) > .95 && h.set(s1, t, R) < .05) half = true; } if (!half) err(`step ${i + 1}, movement ${j + 1}: the seam appears all at once`);
      if (h.set(s1, h.carry + R, R) < .999) err(`step ${i + 1}, movement ${j + 1}: the seam is not finished`);
    });
    // flaps that stand out stay joined at their creases: nothing apart beyond what the layers between explain
    // (a stack that bends at a hinge opens on its outside: a layer h above the hinge by 2 h sin of half the angle)
    const hinged = (s, e) => (s.l1 || []).filter(l => M.faces[e.a.face].tags.has(l.id) !== M.faces[e.b.face].tags.has(l.id)), bend = e => hinged(M.steps[i], e).reduce((w, l) => w + 2 * Math.sin(Math.abs(l.ang) / 2) * Math.max(...[e.a.face, e.b.face].map(j => { const u = M.steps[i].flap && M.steps[i].flap.get(M.faces[j]); return Math.abs((u ? u.zb : tall(M.faces[j], M.steps[i].k1)) - l.o[2] / EPS); })), 0);
    if (M.steps[i].kind === 'q') { const k1 = M.steps[i].k1, P = M.sample(i, 1, new Float32Array(M.corners.length * 3)); let open = 0; const at = (j, c) => high(M.faces[j], k1, ap(M.faces[j].M[k1], M.V[M.corners[c][1]]));   // tiles that lean on each other (lean.js) may lie further apart than their layers: they curve together at the crease
      for (const e of M.edges) if (e.b) for (const c of [e.a.c0, e.a.c1]) for (const d of [e.b.c0, e.b.c1]) if (M.corners[c][1] === M.corners[d][1]) open = Math.max(open, Math.hypot(...[0, 1, 2].map(q => P[c * 3 + q] - P[d * 3 + q])) / EPS - Math.max(Math.abs(M.faces[e.a.face].z[k1] - M.faces[e.b.face].z[k1]), M.faces[0].lean && M.faces[0].lean[k1] ? Math.abs(at(e.a.face, c) - at(e.b.face, c)) : 0) - bend(e));
      if (open > SHUT) err(`step ${i + 1}: a crease stands open by ${open.toFixed(1)} layers`); }
    if (solved) { const k = M._solve(i).strain; worst = Math.max(worst, k); if (!(k < .03)) err(`step ${i + 1} flexes by ${k.toFixed(3)}`); }
    else if (!cut) for (const t of [0, .07, .13, .31, .5, .68, .81, .95, 1]) { const g = M.gap(i, t); if (!(g < 2e-3)) { err(`step ${i + 1} tears by ${g.toFixed(4)} at ${t}`); break; } }
    { let c = { depth: 0 }, at = 0; const K = Math.ceil(T * 12); for (let k = 0; k <= K; k++) { const x = X.at(i, k / K, .001); if (x.depth > c.depth) { c = x; at = k / K; } } deepest = Math.max(deepest, c.depth); if (c.depth > TOUCH) err(`step ${i + 1}: panels ${c.f} and ${c.g} cross by ${c.depth.toFixed(4)} at ${at.toFixed(2)}`); }
    // where whole panels turn, none may come out on the other side of a layer it lay on (inside a single fold this is checked above, layer by layer)
    if (s.kind !== 'flat' && s.kind !== 'pre') { const r = Y.step(i, Math.ceil(T * 12)); if (r) err(`step ${i + 1}: panels ${r.f} and ${r.g} change places by ${(r.depth / EPS).toFixed(1)} layers at ${r.t.toFixed(2)}`); }
    // paper that lies flat across an old crease is one piece: its two sides never drift apart, or the crease would show twice
    { const st = M.steps[i], same = (e, k) => M.faces[e.a.face].M[k].every((x, j) => Math.abs(x - M.faces[e.b.face].M[k][j]) < 1e-6), flat = M.edges.filter(e => { if (!e.b || e.active[i] || hinged(st, e).length) return false; for (let k = st.k0; k <= st.k1; k++) if (!same(e, k)) return false; return true; }), v = c => M.corners[c][1];
      const both = flat.flatMap(e => v(e.a.c0) === v(e.b.c0) ? [[e.a.c0, e.b.c0], [e.a.c1, e.b.c1]] : [[e.a.c0, e.b.c1], [e.a.c1, e.b.c0]]); let far = 0, when = 0;
      for (let j = 0; j <= 40; j++) { const P = M.sample(i, j / 40); for (const [a, b] of both) { const d = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) / EPS; if (d > far) { far = d; when = j / 40; } } }
      twin = Math.max(twin, far); if (far > TWIN) err(`step ${i + 1}: an old crease opens into two lines, ${far.toFixed(1)} layers apart at ${when.toFixed(2)}`); }
    const N = Math.ceil(T * FPS); let quick = 0, long = 0, at = 0;
    for (let k = 0; k <= N; k++) {
      const P = M.sample(i, k / N, new Float32Array(n * 3)); let d = 0;
      for (let c = 0; c < n * 3; c += 3) { const x = Math.hypot(P[c] - last[c], P[c + 1] - last[c + 1], P[c + 2] - last[c + 2]); if (!(x <= d)) d = x; }
      if (!Number.isFinite(d)) { err(`step ${i + 1} is not finite`); break; }
      if (k === 0 && d > 1e-3) err(`jump of ${d.toFixed(4)} before step ${i + 1}`);
      if (k > 0 && d * FPS > quick) { quick = d * FPS; at = k / N; }
      if (!solved) for (const [a, b, l] of pairs) { const x = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) / l - 1; if (x > long) long = x; }
      last = P;
    }
    stretch = Math.max(stretch, long); fastest = Math.max(fastest, quick / size);
    for (const [n, l, u] of strains(M, i, net)) { give = Math.max(give, l); if (!(l < GIVE)) err(`step ${i + 1}, movement ${n + 1}: the paper would have to stretch by ${(l * 100).toFixed(0)}% at ${u.toFixed(2)}`); }
    if (long > .1) err(`step ${i + 1} stretches by ${(long * 100).toFixed(0)}%`);
    if (quick / size > 4.5) err(`step ${i + 1} rushes at ${(quick / size).toFixed(1)} sheet sizes per second at ${at.toFixed(2)}`);
  }
}
if (!isMainThread) {
  parentPort.on('message', id => { check(MODELS.find(m => m.id === id)); parentPort.postMessage({ steps, worst, time, fastest, stretch, give, deepest, hidden, ledge, astray, mixed, split, twin, bad }); });
  parentPort.postMessage(null);
} else {
  const only = process.argv.slice(2), todo = MODELS.map(m => m.id).filter(id => !only.length || only.includes(id)), all = [];   // npm test -- swan snake: just these
  await Promise.all(Array.from({ length: Math.min(8, todo.length, Math.max(1, availableParallelism() - 2)) }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url)); let r = null;
    w.on('message', m => { r = m || r; const id = todo.shift(); if (id) w.postMessage(id); else { if (r) all.push(r); w.terminate(); ok(); } }); w.on('error', no);
  })));
  for (const r of all) { steps += r.steps; hidden += r.hidden; ledge = Math.max(ledge, r.ledge); astray = Math.max(astray, r.astray); mixed = Math.max(mixed, r.mixed); split = Math.max(split, r.split); twin = Math.max(twin, r.twin); time += r.time; bad.push(...r.bad); worst = Math.max(worst, r.worst); fastest = Math.max(fastest, r.fastest); stretch = Math.max(stretch, r.stretch); give = Math.max(give, r.give); deepest = Math.max(deepest, r.deepest); }
  console.log(`${MODELS.length} models, ${steps} steps, ${Math.round(time / 60)} minutes of folding, panels keep their size within ${(stretch * 100).toFixed(1)}%, the paper gives by at most ${(give * 100).toFixed(1)}% anywhere while it moves, box flex ${worst.toFixed(4)}, top speed ${fastest.toFixed(1)} sheet sizes per second, deepest contact between panels ${deepest.toFixed(4)}`);
  console.log(`${hidden} new creases pressed from end to end, none visible before; largest step at a crease ${ledge.toFixed(2)} layers; tips in place before the press, at most ${(astray * 75).toFixed(1)} mm off; layers out of order by at most ${(mixed / EPS).toFixed(2)} layers; inner crease one line within ${split.toFixed(1)} layers, not counting paper that lies in between; old creases within ${twin.toFixed(1)} layers`.replace(', none visible before', bad.some(b => / corner | seam /.test(b)) ? '' : ', none visible before'));
  for (const c of CATEGORIES) console.log(`  ${String(MODELS.filter(m => m.cat === c.name).length).padStart(3)}  ${c.name}`);
  if (bad.length) { console.error(`\n${bad.length} problems\n` + bad.join('\n')); process.exit(1); }
  console.log('All folds check out.');
}
