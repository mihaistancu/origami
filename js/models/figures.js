import { Paper, rect } from '../engine.js';
// Hand-written folding sequences. Coordinates: a square runs from -1 to 1; a "diamond" is a
// square on its corner with corners at distance 1. Each helper below is a shared opening.
const onto = Paper.onto, RED = '#e8503a', GOLD = '#f2a81d', SKY = '#3f8fd2', VIO = '#7b5cc4', PINK = '#e7709f', LEAF = '#7fb53b', COAL = '#3c4450';
// exact values: a rounded crease would leave sliver facets
const Q1 = Math.SQRT2 - 1, Q2 = 2 - Math.SQRT2, Q3 = Math.tan(Math.PI / 16);
const list = [];
const add = (name, cat, color, build, o = {}) => list.push({ name, cat, color, build, ...o });
const t = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
const ray = (p, a) => [p, [p[0] + t(a)[0], p[1] + t(a)[1]]];
// crease through pivot c that swings direction a onto direction b
const bend = (c, a, b) => { const u = t(a), v = Math.abs(Math.abs(a - b) - 180) < 1e-6 ? t((a + b) / 2).map((x, i) => x - t(a)[i]) : t(b); return [c, [c[0] + u[0] + v[0], c[1] + u[1] + v[1]]]; };
const mirror = (q, [a, b]) => { const u = [b[0] - a[0], b[1] - a[1]], w = [q[0] - a[0], q[1] - a[1]], k = 2 * (u[0] * w[0] + u[1] * w[1]) / (u[0] ** 2 + u[1] ** 2); return [a[0] + k * u[0] - w[0], a[1] + k * u[1] - w[1]]; };
const eyes = (x, y, r = .045, c) => [[-x, y, r, r * 1.15, c], [x, y, r, r * 1.15, c]];

// a point just inside the tip of a spike: pivot c, length L, direction a; s = +1 if the paper lies left of it
const tipAt = (c, L, a, s) => { const u = t(a); return [c[0] + u[0] * (L - .05) - u[1] * .004 * s, c[1] + u[1] * (L - .05) + u[0] * .004 * s]; };

/* ----- shared openings ----- */
const triDown = p => p.start('diamond').fold('Fold the top corner down to the bottom corner.', [-1, 0], [1, 0], [0, .5]);
const triUp = p => p.start('diamond').fold('Fold the bottom corner up to the top corner.', [-1, 0], [1, 0], [0, -.5]);
const kite = p => p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).sym('Fold both lower edges in to the centre crease.', [0, -1], [-Q2, Q1], [-.9, 0]);
const kiteDown = p => p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).sym('Fold both upper edges in to the centre crease.', [0, 1], [-Q2, -Q1], [-.9, 0]);
const cross4 = (p, d) => p.pre(d ? 'Fold in half corner to corner, both ways, unfolding each time.' : 'Fold in half edge to edge, both ways, unfolding each time.', [[[0, -1], [0, 1], [-.5, 0]], [[-1, 0], [1, 0], [0, -.5]]])
  .pre(d ? 'Fold in half edge to edge, both ways, unfolding each time.' : 'Fold in half corner to corner, both ways, unfolding each time.', [[[-1, -1], [1, 1], [-.4, .4]], [[-1, 1], [1, -1], [-.4, -.4]]]);
const water = p => cross4(p.start('square')).collapse('Lift the sheet and let the side edges sink in along the creases until it closes into a triangle.', [.9, -.05]);
const prelim = p => cross4(p.start('diamond'), true).collapse('Lift the sheet and bring all four corners together along the creases. It closes into a small square.', [.9, -.02]);
const H = -1 + Math.SQRT1_2, petal = (p, again) => p
  .pre(again ? 'Crease the two lower edges to the centre line on this side too.' : 'Fold the two lower edges of the top layer in to the centre line, then unfold them.', [[[0, -1], [H, H], [-.45, -.5], 2], [[0, -1], [-H, H], [.45, -.5], 2]])
  .petal(again ? 'Petal fold this side in the same way.' : 'Petal fold: lift the bottom point all the way up while the two sides swing in to the middle.', [0, -1], [H, H], [-.5, -.5], [-.45, -.5]);
const bird = p => { prelim(p).pre('Fold the top corner down, then unfold it.', [[[-1, H], [1, H], [0, -.05]]]); petal(p); p.turn(); petal(p, true); return p; };
const halfSide = (p, txt = 'Fold in half along the centre and turn it on its side.') => p.fold('Fold in half along the centre line.', [0, 1], [0, -1], [-.3, .3]).rot('Turn it on its side.', 90);

/* ----- classic bases ----- */

/* ----- birds ----- */
const A = 'Figures';
// wing pleats: lines fanning out from the front corner of the wing, or running along it
const rays = [14, 26, 38, 50].map(a => ray([H, H], a)), bars = [.1, .22, .34, .46].map(h => [[-1, H + h], [1, H + h]]);
// Spreads the two wings of a standing figure, always the one in front: the first wing, then, from the other side, the second one with its
// pleats, and at last the pleats of the first one. wing, pleats: the flaps to swing, given whether they hang at the back
const pleat = (i, deg) => (i % 2 ? 1 : -1) * (i ? 2 : 1) * deg, flipX = q => [-q[0], q[1]], ROUND = 'Turn it round.';
const spread = (p, wing, pleats, text = 'Spread the wing.') => { p.lift(text, wing(false)).pose(ROUND, 0, 0, 180).lift('Spread the other wing in the same way.', wing(true));
  return pleats ? p.lift('Set its pleats, up and down in turn, so that it opens like a fan.', pleats(true)).pose(ROUND, 0, 0, 180).lift('Set the pleats of the first wing too.', pleats(false)) : p; };
const pleats = (L, m) => L.map(([a, b]) => [a, b, m, 1]);
const crane = (p, o = {}) => { bird(p);
  if (o.pleat) { const m = o.tip; p.pre('Crease four pleats into the wing, opening each one again.', pleats(o.pleat, m)); p.turn(); p.pre('Crease the same four pleats into the other wing.', pleats(o.pleat.map(l => l.map(q => [-q[0], q[1]])), [-m[0], m[1]])); p.turn(); }
  const n = o.neck || 118, s = o.tail || 62, y = o.y || -.42;
  p.pre('Fold each lower point up at a slant, press the crease from end to end, and unfold it.', [[...bend([0, y], 270, n), [-.012, -.96]], [...bend([0, o.yt || y], 270, s), [.012, -.96]]]);
  const c = [t(n)[0] * (1 + y) * .74, y + t(n)[1] * (1 + y) * .74], tip = tipAt([0, y], 1 + y, n, 1), head = bend(c, n, o.head || 215);
  // the head is creased while the point still hangs down: the same line, mirrored in the neck crease
  p.pre('Fold the tip of one point over at a slant, press the crease, and unfold it. This will be the head.', [[...head.map(q => mirror(q, bend([0, y], 270, n))), [-.012, -.96]]]);
  p.rev(o.text || 'Fold the two lower points up inside to make the neck and tail.', [[...bend([0, y], 270, n), [-.012, -.96]], [...bend([0, o.yt || y], 270, s), [.012, -.96]]]);
  p.rev('Fold the tip of the neck down inside to make the head.', [[...head, tip, 1]]);
  p.pose('Stand it up.', 90, 0, 0);
  spread(p, back => [{ a: [-1, H], b: [1, H], m: [0, .3], n: 1, deg: o.wing || 80, back }], o.pleat && (back => o.pleat.map(([a, b], i) => ({ a, b, m: o.tip, n: 1, deg: pleat(i, o.set || 32), back }))), 'Fold the wing down and out.'); };
add('Crane', A, RED, p => crane(p), { level: 'Advanced', view: [-38, 24], up: 'color' });
add('Flapping Bird', A, SKY, p => crane(p, { neck: 140, tail: 30, wing: 50, head: 235, text: 'Pull the two lower points out to the sides, folding them up inside.' }), { level: 'Advanced', view: [-12, 20], up: 'color' });
add('Standing Crane', A, VIO, p => crane(p, { neck: 108, tail: 40, wing: 25, y: -.36 }), { level: 'Advanced', view: [-15, 16], up: 'color' });
add('Dragon', A, '#d8446a', p => crane(p, { neck: 122, tail: 48, wing: 62, head: 222, pleat: rays, tip: [-.02, .34], set: 34 }), { view: [42, 30], up: 'color' });
add('Phoenix', A, GOLD, p => crane(p, { neck: 112, tail: 58, wing: 70, head: 212, pleat: bars, tip: [0, .34], set: 36 }), { view: [42, 30], up: 'color' });
export { onto, Q1, Q2, Q3, H, t, ray, bend, mirror, tipAt, triDown, triUp, kite, kiteDown, cross4, water, prelim, petal, bird, crane, flipX, pleat, spread };
export default list;
