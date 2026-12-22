// Figures with a long point that is crimped again and again, until it bends in a curve or rolls up. Each from one uncut square.
import { t, Q1, Q2, kite, bend } from './figures.js';
const list = [], add = (name, color, build, o = {}) => list.push({ name, cat: 'Inventions', color, build, level: 'Advanced', up: 'color', tint: .08, view: [30, 14], ...o });
const on = (at, a, d) => [at[0] + t(a)[0] * d, at[1] + t(a)[1] * d], UP = 'Stand it up.';

// The figure lies on its side, folded in half: the folded edge runs along y = 0, the open edges are on top.
const halfOf = p => p.steps.filter(s => s.kind === 'flat' && !s.whole).pop().moves[0].id;
// n bends of th degrees for a point of length L, each k of the remaining length after the last one
const spiral = (L, k, th, n) => Array.from({ length: n }, (_, i) => [L * k * (1 - k) ** i, th]);
// Curls an end towards the open edges, from its tip to the middle. x0: where counting starts, dir: 1 right end, -1 left end, bends: [distance to the next bend, angle]
const curl = (p, h, x0, dir, bends, [first, next, last]) => { let x = x0; const L = bends.map(([d, th]) => ({ key: dir > 0 ? 'right' : 'left', at: [x += dir * d, 0], a: dir > 0 ? 0 : 180, s: dir, th })).reverse();
  L.forEach((e, i) => p.crimp(i ? i === L.length - 1 && last || `${next} (${i + 1} of ${L.length})` : first, h, [e])); };
// Bends an end towards the open edges with the wedges on the outside, from the middle to its tip
const arch = (p, h, x0, dir, bends, texts) => { let at = [x0, 0], a = dir > 0 ? 0 : 180; bends.forEach(([d, th], i) => { at = on(at, a, d); p.crimp(texts[Math.min(i, texts.length - 1)], h, [{ key: dir > 0 ? 'right' : 'left', at, a, s: dir, th }], true); a += dir * th; }); };

const rad = Math.PI / 180, FIRST = 'Open the tip of the long end a little, push a small wedge in on both sides and press it flat again. The tip turns.', OUT = 'Bend the short end in the same way, but with the wedges outside: the neck.';
// The square is folded to a kite twice and in half: a long thin point at the left, a blunt end at the right. nose: how much of its tip is folded over, in: to the inside
const taper = (p, nose = 0, inside = false) => { kite(p); p.sym('Fold both long edges in to the centre once more.', [0, -1], [-.2, -1 + .2 / Math.tan(11.25 * rad)], [-.3, .3]);
  const tip = () => p.fold('Fold the top corner over.', [-1, 1 - nose], [1, 1 - nose], [0, .99]); if (nose && !inside) tip(); p.turn(); if (inside) tip(); p.fold('Fold it in half along the centre line.', [0, 1], [0, -1], [.1, .5]); const h = halfOf(p); p.rot('Turn it on its side.', -90); return h; };

add('Snail', '#b5742f', p => { const h = taper(p, .12);
  curl(p, h, .45, -1, spiral(1.45, .14, 34, 18), [FIRST, 'The next wedge, a little further from the tip: the shell rolls up.', 'One last wedge: the shell is finished.']);
  arch(p, h, .58, 1, [[0, 40]], ['Bend the short end up in the same way, but with the wedges outside: the neck and the head.']); p.pose(UP, 90, 0, 0); }, { tint: 0 });

add('Seahorse', '#d98032', p => { const h = taper(p, .1);
  curl(p, h, .15, -1, [[0, 8], [.1, 9], [.1, 10], [.1, 12], [.1, 14], [.1, 18], ...spiral(.65, .15, 38, 9)], [FIRST, 'The next wedge, a little further from the tip: the tail curls.', 'The last wedge: now the belly is curved too.']);
  arch(p, h, .34, 1, [[0, 16], [.13, 24], [.13, 30], [.12, 30]], [OUT, 'The next bend: the back of the head.', 'And the head is lowered.']); p.pose(UP, 90, 0, 0); p.pose('Turn it upright.', 0, -78, 0); });

const BOW = Array.from({ length: 16 }, (_, i) => [i ? .05 : 0, 9]);
add('Saxophone', '#d9a63a', p => { const h = taper(p, .15);
  { const at = [-.72, 0], to = 262, up = on(at, to, .17); p.fold('Fold the thin end over at a slant: the neck.', ...bend(at, 180, to), [-.9, .01]); p.fold('Fold its tip down once more: the mouthpiece.', ...bend(up, to, 300), on(up, to, .06)); }
  arch(p, h, -.15, 1, BOW, ['Open the wide end a little, fold a narrow wedge on both sides, on the outside, and press it flat again. The wide end turns.', 'The next wedge right beside it: the bow bends on.']);
  p.pose(UP, 90, 0, 0); p.pose('Turn it upright.', 0, 90, 0); }, { up: 'white' });

const mid = p => p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]);
// The square becomes a slender boat with two long points: a rabbit ear on both sides at once
// slim: once more narrowed on all four edges; before: what is folded before the strip is folded in half, and so ends up inside
const canoe = (p, slim = true, before = () => {}) => { mid(p); p.pre('Fold both lower edges in to the centre and unfold them.', [[[0, -1], [-Q2, Q1], [-.9, 0]], [[0, -1], [Q2, Q1], [.9, 0]]]); p.pre('Fold both upper edges in to the centre and unfold them too.', [[[0, 1], [-Q2, -Q1], [-.9, 0]], [[0, 1], [Q2, -Q1], [.9, 0]]]);
  p.rabbit('Bring all four edges to the centre at once. The side corners fold together and stand up; lay them down.', [-1, 1].map(g => ({ v: [Q1 * g, 0], a: [0, 1], b: [0, -1], c: [g, 0], f: [Math.SQRT1_2 * g, Math.SQRT1_2 - 1] })));
  const w = Math.tan(11.25 * rad); if (slim) { p.sym('Fold both lower edges in to the centre once more.', [0, -1], [-w, 0], [-.3, -.1]); p.sym('Fold the upper edges in as well.', [0, 1], [-w, 0], [-.25, .1]); }
  p.turn(); before(); p.fold('Fold it in half along the centre line.', [0, 1], [0, -1], [.1, .1]); const h = halfOf(p); p.rot('Turn it on its side.', -90); return h; };
add('Elf Boot', '#b8222c', p => { const h = taper(p, .3, true);
  curl(p, h, -.4, -1, spiral(1 - .4, .16, 34, 10), ['Open the tip of the long end a little, push a small wedge in on both sides and press it flat again. The toe turns up.', 'The next wedge, a little further from the tip: the toe curls.', 'One last wedge: the toe is finished.']);
  arch(p, h, 0, 1, Array.from({ length: 7 }, (_, i) => [i ? .05 : 0, 13]), ['Open the wide end a little, fold a wedge on both sides, on the outside, and press it flat again: the ankle.', 'The next wedge right beside it: the leg of the boot rises.']);
  p.pose(UP, 90, 0, 0); }, { up: 'white', tint: 0 });

// Both ends bend at the same time, wedge after wedge, from the middle to the tips
const both = (p, h, at, a, bends, texts) => bends.forEach(([d, th], i) => { for (const e of [0, 1]) at[e] = on(at[e], a[e], d); p.crimp(i ? i === bends.length - 1 ? texts[2] : `${texts[1]} (${i + 1} of ${bends.length}).` : texts[0], h, [{ key: 'left', at: at[0], a: a[0], s: -1, th }, { key: 'right', at: at[1], a: a[1], s: 1, th }], true); a[0] -= th; a[1] += th; });
add('Heart', '#c8202f', p => { const h = canoe(p), th = 90; p.crimp('Open the middle a little, fold one large wedge over on each side, on the outside, and press them flat. The strip becomes a V.', h, [{ key: 'right', at: [0, 0], a: 0, s: 1, th }], true); p.rot('Turn the corner of the V towards you.', -th / 2);
  both(p, h, [[0, 0], [0, 0]], [180 - th / 2, th / 2], [.453, .075, .075, .07, .065, .06, .055, .05].map(d => [d, 24]), ['Bend both ends inwards at the same time, with a wedge on each.', 'The next pair, a little further out', 'The last pair: the tips meet.']);
  p.pose(UP, 90, 0, 0); }, { up: 'white', view: [12, 10] });
add('Crescent Moon', '#e6bb45', p => { const h = canoe(p);
  both(p, h, [[0, 0], [0, 0]], [180, 0], Array.from({ length: 10 }, (_, i) => [i ? .095 : .05, 9]), ['Open both ends a little, fold a narrow wedge on each side of the middle, on the outside, and press them flat again. Both ends rise.', 'The next pair, a little further out', 'The last pair, close to the tips.']);
  p.pose(UP, 90, 0, 0); p.pose('Turn it, and the moon is waxing.', 0, 62, 0); });
add('Croissant', '#c98a3c', p => { const h = canoe(p, false, () => p.sym('Fold both side corners in a little.', [-.27, -1], [-.27, 1], [-.4, 0]));
  both(p, h, [[0, 0], [0, 0]], [180, 0], [[.08, 11], [.12, 12], [.12, 12], [.12, 12], [.12, 13], [.11, 13], [.1, 14], [.08, 15]], ['Open both ends a little, fold a wedge on each side of the middle, on the outside, and press them flat again. Both ends rise.', 'The next pair, a little further out', 'The last pair, close to the tips.']);
  p.pose(UP, 90, 0, 0); p.pose('Turn the horns down.', 0, 180, 0); }, { view: [12, 12] });
add('Magic Lamp', '#d8a531', p => { const h = canoe(p, false, () => p.fold('Fold the tip of one end over: the mouth of the spout.', [-1, .88], [1, .88], [0, .99]));
  curl(p, h, -.38, -1, spiral(1 - .38, .15, 32, 13), ['Open the tip of one end a little, push a small wedge in on both sides and press it flat again. The tip turns.', 'The next wedge, a little further from the tip: the handle curls.', 'One last wedge: the handle is finished.']);
  arch(p, h, .2, 1, [[0, 13], [.09, 12], [.09, 12], [.09, 11], [.09, 10]], ['Bend the other end up, with the wedges outside: the spout.', 'The next wedge: the spout rises.']);
  p.pose(UP, 90, 0, 0); }, { up: 'white' });
// Both ends curl at the same time, from their tips to the middle
const curls = (p, h, x0, bends, [first, next, last]) => { let x = x0; const L = bends.map(([d, th]) => [x += d, th]).reverse();
  L.forEach(([x, th], i) => p.crimp(i ? i === L.length - 1 ? last : `${next} (${i + 1} of ${L.length}).` : first, h, [{ key: 'right', at: [x, 0], a: 0, s: 1, th }, { key: 'left', at: [-x, 0], a: 180, s: -1, th }])); };
add('Ram', '#a9794a', p => { const h = canoe(p, false);
  curls(p, h, .04, spiral(.96, .15, 32, 15), ['Open the tips of both ends a little, push a small wedge in on both sides and press them flat again. The tips turn.', 'The next pair, a little further from the tips: the horns curl', 'The last pair, right beside the head. The horns are finished.']);
  p.pose(UP, 90, 0, 0); p.pose('Turn the muzzle down.', 0, 180, 0); }, { up: 'white', view: [16, 12] });
const LEAN = ['Open the thin end a little, fold a narrow wedge on both sides, on the outside, and press it flat again.', 'The next wedge, a little further out'], even = (n, d, th) => Array.from({ length: n }, (_, i) => [i ? d : 0, th]);
const row = n => [LEAN[0], ...Array.from({ length: n - 1 }, (_, i) => `${LEAN[1]} (${i + 2} of ${n}).`)];
// A corner is rolled up, b wide each time, and becomes a straight band in the colour of the other side. s: 1 the top corner, -1 the lowest one
const roll = (p, s, b, texts) => texts.forEach((text, i) => { const y = s * (1 - b * (i + 2)); p.fold(text, [-1, y], [1, y], [0, s * (1 - b * (i ? i + 1 : 0) - .01)], 9); });
add('Santa Hat', '#b8222c', p => { const b = .13, low = 1 - 5 * b; p.start('diamond'); roll(p, -1, .085, ['Fold the lowest corner up a little.', 'Fold it over once more: the white bobble.']);
  roll(p, 1, b, ['Fold the top corner down.', 'Fold it over: a narrow white strip.', 'Roll it over once more.', 'And a last time: the white brim.']); p.turn();
  p.pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.4, 0]]]).sym('Fold both long edges in to the centre crease.', [0, -1], [-Q2, Q1], [-.8, 0]).folds('Fold the two ends that stick out back over the edge of the brim.', [-1, 1].map(g => [[-1, low], [1, low], [.06 * g, low + .05], 9]));
  p.fold('Fold it in half along the centre line.', [0, 1], [0, -1], [.05, 0]); const h = halfOf(p); p.rot('Turn it on its side.', -90);
  arch(p, h, -.04, -1, even(15, .042, 9), row(15)); p.pose(UP, 90, 0, 0); p.pose('Stand it on its brim.', 0, 90, 0); }, { tint: 0, view: [20, 12] });
add('Chili Pepper', '#c4261d', p => { p.start('diamond').fold('Fold the top corner down. Its green side becomes the stem.', [-1, 1 - .24], [1, 1 - .24], [0, .99]).turn();
  p.pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).sym('Fold both lower edges in to the centre crease.', [0, -1], [-Q2, Q1], [-.9, 0]).sym('Fold both long edges in to the centre once more.', [0, -1], [-.2, -1 + .2 / Math.tan(11.25 * rad)], [-.3, .2]);
  p.turn(); p.fold('Fold it in half along the centre line.', [0, 1], [0, -1], [.05, .3]); const h = halfOf(p); p.rot('Turn it on its side.', -90);
  arch(p, h, .5, -1, even(17, .078, 6), row(17)); p.pose(UP, 90, 0, 0); p.pose('Turn the stem up.', 0, -85, 0); }, { tint: 0, back: '#3f8a35', view: [16, 12] });
add('Moustache', '#3a2a22', p => { const h = canoe(p);
  curls(p, h, .12, [[0, 6], [.1, 6], [.1, 7], [.1, 8], [.09, 14], ...spiral(.46, .15, 30, 10)], ['Open the tips of both ends a little, push a small wedge in on both sides and press them flat again. The tips turn.', 'The next pair, a little further from the tips: the ends curl', 'The last pair, close to the middle. The moustache is twirled.']);
  p.pose(UP, 90, 0, 0); }, { view: [8, 8] });
// The kite's two loose corners (A) are hinged from the root of the trunk to the back of the head (E): big ears that swing out
add('Elephant', '#8f949c', p => { const A = Math.SQRT2 - 1, E = [A, 2 - Math.SQRT2], a = [-.2, 0], m = [.2, .02], c = .2, n = 14, ear = back => [{ a, b: E, m, n: 1, deg: 150, back }]; kite(p);
  p.fold('Fold the lowest corner up a little, so that the trunk gets a blunt end.', [-1, -.9], [1, -.9], [0, -.995]).turn(); p.fold('Fold the top corner over: the crown of the head.', [-1, .5], [1, .5], [0, .99]);
  p.fold('Fold it in half along the centre line, with the loose corners outside.', [0, 1], [0, -1], [.05, .3]); const h = halfOf(p); p.rot('Turn it on its side.', -90);
  for (const other of [false, true]) { const f = q => other ? [q[0], -q[1]] : q; if (other) p.turn('Roll it over to its other side.', 'h');
    p.fold(other ? 'Fold the same corner over on this side.' : 'Fold the loose corner over.', f([A - c, 0]), f([A, c]), f([A - .01, .01]), 1);
    p.pre(other ? 'Crease the ear on this side too.' : 'Fold the loose flap up, press the crease, and lay it back. This will be an ear.', [[f(a), f(E), f(m), 1]]); }
  p.turn('Roll it back.', 'h'); arch(p, h, a[0] - .04, -1, Array.from({ length: n }, (_, i) => [i ? .043 : 0, 3 + 8 * i / (n - 1)]), row(n));
  p.pose(UP, 90, 0, 0); p.lift('Swing the ear out and lay it back.', ear(false)).pose('Turn it round.', 0, 0, 180).lift('Swing the other ear out in the same way.', ear(true)); p.pose('Turn the face upright.', 0, 92, 0); }, { view: [14, 12] });
export default list;
