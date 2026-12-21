// Where the viewer stands.
//
// The piece keeps still while it is folded: only the paper being folded moves. So there is one viewpoint for all the folds between two
// turns of the whole piece, wide enough for everything that happens there. It changes only while the piece is turned anyway, and then
// the piece turns on the spot, about its own middle. When the last fold is done the viewer may come closer once.
const mix = (a, b, w) => a + (b - a) * w, FLAT = [0, 58], POSED = [28, 24];
export const zoom = r => Math.min(1.9, 1.42 / r);
// is the whole piece turned in this step?
export const turns = s => s.kind === 'flat' && !!s.whole || s.kind === 'q' && s.p0 !== s.p1;
export class View {
  constructor(story) {
    this.story = story; const { steps, box, n } = story, posed = [false]; steps.forEach((s, i) => posed.push(posed[i] || s.kind === 'q' && turns(s)));
    const side = on => on ? story.def.view || POSED : FLAT;
    const around = (a, b) => { const L = box.slice(a, b + 1), lo = [0, 1, 2].map(d => Math.min(...L.map(x => x.lo[d]))), hi = [0, 1, 2].map(d => Math.max(...L.map(x => x.hi[d]))), c = lo.map((x, d) => (x + hi[d]) / 2);
      return { c, r: Math.min(Math.hypot(...lo.map((x, d) => (hi[d] - x) / 2)), Math.max(...L.map(x => Math.hypot(...x.c.map((q, d) => q - c[d])) + x.r))), side: side(posed[a]) }; };
    this.of = []; for (let a = 0; a <= n;) { let b = a; while (b < n && !turns(steps[b])) b++; const v = around(a, b); for (let k = a; k <= b; k++) this.of[k] = v; a = b + 1; }   // for every resting state
    this.end = { c: box[n].c, r: box[n].r, side: side(steps.some(s => s.kind === 'q')) };
  }
  // near: 0 while folding, 1 once the finished figure is looked at from close by
  at(pos, near = 0) {
    const { story, of } = this, i = Math.min(story.n - 1, Math.floor(pos)), t = pos - i, A = of[i], B = of[i + 1]; let v = t === 1 ? B : A;
    if (A !== B && t > 0 && t < 1) { const a = story.acts(i)[0].turn, w = a.way(t), P = story.box[i].c, Q = story.box[i + 1].c; v = this._mix(A, B, w, P, Q, a.carry(P, w)); }
    const e = this.end.c; return near > 0 ? this._mix(v, this.end, near, e, e, e) : v;
  }
  // On the way from one viewpoint to another the middle of the piece, first at P, at the end at Q and just now at now, crosses the picture evenly,
  // however much closer the viewer comes at the same time.
  _mix(A, B, w, P, Q, now) { const r = 1 / mix(1 / A.r, 1 / B.r, w), a = zoom(A.r) / zoom(r) * (1 - w), b = zoom(B.r) / zoom(r) * w; return { c: now.map((x, d) => x + (A.c[d] - P[d]) * a + (B.c[d] - Q[d]) * b), r, side: A.side.map((x, d) => mix(x, B.side[d], w)) }; }
}
