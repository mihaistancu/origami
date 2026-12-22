// Where the viewer stands.
//
// The middle of the piece is always the middle of the picture. A fold shifts that middle: a square folded in half lies on one side of where
// it lay before. So while the hands move the paper, the whole piece glides by just as much the other way, in one straight line, and ends up
// where it was. Nothing bobs up and down with a flap that is lifted, and a crease that is only pressed and opened again moves nothing.
// The direction of view and the distance stay the same for all the folds between two turns of the whole piece. They change only while the
// piece is turned anyway, on the spot, about its own middle; the viewer comes closer as the piece gets smaller and never steps back, except once
// when it is stood up. When the last fold is done the viewer comes closer once more.
// The piece stands in the free part of the picture, between the buttons and the controls. Where it would reach behind them, it is shown smaller.
const mix = (a, b, w) => a + (b - a) * w, mix3 = (a, b, w) => a.map((x, d) => mix(x, b[d], w)), FLAT = [0, 58], POSED = [28, 24];
const SIZE = 1.42;   // how large the piece is shown, from its middle to its outermost point
export const zoom = r => Math.min(2.6, SIZE / r);
// is the whole piece turned in this step?
export const turns = s => s.kind === 'flat' && !!s.whole || s.kind === 'q' && s.p0 !== s.p1;
export class View {
  constructor(story) {
    this.story = story; const { steps, box, n } = story, posed = [false]; steps.forEach((s, i) => posed.push(posed[i] || s.kind === 'q' && turns(s)));
    const side = on => on ? story.def.view || POSED : FLAT;
    // to push a point inside, the piece is opened like a book, which takes a little more room
    this.of = []; for (let a = 0; a <= n;) { let b = a; while (b < n && !turns(steps[b])) b++; const wide = steps.slice(a, b).some(s => s.kind === 'keys') ? 1.13 : 1, v = { r: wide * Math.max(...box.slice(a, b + 1).map(x => x.r)), side: side(posed[a]) }; for (let k = a; k <= b; k++) this.of[k] = v; a = b + 1; }   // for every resting state
    for (let k = n; k-- > 0;) if (posed[k] === posed[k + 1]) this.of[k].r = Math.max(this.of[k].r, this.of[k + 1].r);
    this.end = { r: box[n].r, side: side(steps.some(s => s.kind === 'q')) }; this.ways = []; this.posed = posed; this.pts = [];
    for (const v of [...this.of, this.end]) v.full = v.r;
  }
  // a, b: how many times half the height and half the width of the free part go into the distance between eye and picture; D: how far the eye is away
  fit(a, b, D) {
    const { of, posed, end, story: { n } } = this, runs = new Map(); of.forEach((v, k) => runs.set(v, Math.max(runs.get(v) || 0, this.need(k, v.side, a, b))));
    for (const [v, x] of runs) v.r = Math.max(v.full, SIZE * x / D);
    for (let k = n; k-- > 0;) if (posed[k] === posed[k + 1]) of[k].r = Math.max(of[k].r, of[k + 1].r);
    end.r = Math.max(end.full, SIZE * this.need(n, end.side, a, b) / D);
  }
  // how far the eye has to be away to see all of the resting state k from this side, for a piece in its true size
  need(k, side, a, b) {
    const { story } = this, [p, j] = story.where[Math.min(k, story.n - 1)], P = this.pts[k] ||= Float32Array.from(story.parts[p].sample(j, k < story.n ? 0 : 1)), c = story.box[k].c, [az, el] = side.map(x => x * Math.PI / 180), sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el); let most = 0;
    for (let i = 0; i < P.length; i += 3) { const x = P[i] - c[0], y = P[i + 2] - c[2], w = c[1] - P[i + 1]; most = Math.max(most, x * sa * ce + y * se + w * ca * ce + Math.max(Math.abs(y * ce - (x * sa + w * ca) * se) * a, Math.abs(x * ca - w * sa) * b)); }
    return most;
  }
  // near: 0 while folding, 1 once the finished figure is looked at from close by
  at(pos, near = 0) {
    const { story, of } = this, i = Math.min(story.n - 1, Math.floor(pos)), t = pos - i, A = of[i], B = of[i + 1], P = story.box[i].c, Q = story.box[i + 1].c; let v;
    if (t <= 0) v = { c: P, ...A }; else if (t >= 1) v = { c: Q, ...B };
    else if (turns(story.steps[i])) { const a = story.acts(i)[0].turn, w = a.way(t), end = a.carry(P, 1); v = this._mix({ c: a.carry(P, w).map((x, d) => x + (Q[d] - end[d]) * w), ...A }, B, w); }
    else v = { c: Math.hypot(...P.map((x, d) => x - Q[d])) < 1e-6 ? P : mix3(P, Q, this._way(i, t)), ...A };
    return near > 0 ? this._mix(v, this.end, near) : v;
  }
  _mix(A, B, w) { return { c: A.c, r: 1 / mix(1 / A.r, 1 / B.r, w), side: mix3(A.side, B.side, w) }; }
  // how much of all the movement in step i has been made by the time t
  _way(i, t) {
    const W = this.ways[i] ||= this._path(i); let k = 0; while (k < W.t.length - 2 && t > W.t[k + 1]) k++;
    const h = W.t[k + 1] - W.t[k], u = Math.min(1, (t - W.t[k]) / h), v = 1 - u;
    return v * v * (1 + 2 * u) * W.s[k] + u * v * v * h * W.v[k] + u * u * (3 - 2 * u) * W.s[k + 1] - u * u * v * h * W.v[k + 1];
  }
  _path(i) {
    const { story } = this, [p, j] = story.where[i], M = story.parts[p], A = M.acts(j), F = M.faces, n = F.length, now = M.now, N = 16, times = [0]; let t0 = 0;
    for (const a of A) { for (let k = 1; k <= N; k++) times.push((t0 + a.T * k / N) / A.T); t0 += a.T; } times[times.length - 1] = 1;
    const mid = d => F.map(f => f.poly.reduce((s, q) => s + q[d], 0) / f.poly.length), set = { n, f: F.map((_, k) => k), x: mid(0), y: mid(1) }, s = [0]; let was = null;
    if (A.some(a => a.solve)) times.forEach((t, k) => { s[k] = t * t * (3 - 2 * t); });
    else times.forEach((t, k) => { const P = M.eval(j, Math.max(1e-6, Math.min(1 - 1e-6, t)), set, new Float32Array(n * 3), new Float32Array(n * 3)); let d = 0; if (was) for (let q = 0; q < P.length; q += 3) d += Math.hypot(P[q] - was[q], P[q + 1] - was[q + 1], P[q + 2] - was[q + 2]); s[k] = (s[k - 1] || 0) + d; was = P; });
    M.now = now; const all = s[s.length - 1] || 1; s.forEach((x, k) => { s[k] = x / all; });
    // a smooth curve through these points that never runs backwards
    const m = s.slice(1).map((x, k) => (x - s[k]) / (times[k + 1] - times[k])), v = s.map((_, k) => k && k < m.length ? m[k - 1] * m[k] > 0 ? 2 * m[k - 1] * m[k] / (m[k - 1] + m[k]) : 0 : 0);
    return { t: times, s, v };
  }
}
