import { ap } from '../engine.js';
import { H, Q1, Q2, t, ray, bend, mirror, prelim, petal } from './figures.js';
// Ten inventions with straight folds only: people, things and one horse. Each starts from one whole square.
const list = []; export default list;
const add = (name, color, build, o = {}) => list.push({ name, cat: 'Inventions', level: 'Advanced', color, build, view: [14, 8], up: 'white', ...o });
const rad = Math.PI / 180, S = Math.SQRT1_2, W = Math.tan(11.25 * rad), w = v => [-v[0], v[1]], on = (q, a, d) => [q[0] + t(a)[0] * d, q[1] + t(a)[1] * d], hl = y => [[-1, y], [1, y]], vl = x => [[x, -1], [x, 1]];
// the point of the figure that lies furthest in direction a
const far = (p, a) => p.faces.flatMap(f => f.poly.map(q => ap(f.M[p.k], q))).reduce((x, y) => y[0] * t(a)[0] + y[1] * t(a)[1] > x[0] * t(a)[0] + x[1] * t(a)[1] ? y : x);
const crease = (p, text, ...L) => p.pre(text, L);
// a point bent at c from direction a to direction b, creased first; m lies near its tip
const elbow = (p, first, text, c, a, b, m, n = 99) => p.pre(first, [[...bend(c, a, b), m, n || undefined]]).rev(text, [[...bend(c, a, b), m]]);
const birdBase = p => { p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).pre('Fold in half from bottom to top, then unfold.', [[[-1, 0], [1, 0], [0, -.5]]])
    .pre('Fold the lower left edge onto the upper right edge, then unfold.', [[[-1, 1], [1, -1], [-.4, -.4]]]).pre('Fold the lower right edge onto the upper left edge, then unfold.', [[[-1, -1], [1, 1], [.4, -.4]]])
    .collapse('Lift the sheet and bring all four corners together along the creases. It closes into a small square.', [.9, -.02])
    .pre('Fold the top corner down, then unfold it.', [[[-1, H], [1, H], [0, -.05]]]);
  petal(p); p.turn(); return petal(p, true); };
const fishBase = p => p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]])
  .pre('Fold the lower left edge to the centre crease, then unfold.', [[[0, -1], [-Q2, Q1], [-.9, 0]]]).pre('Fold the lower right edge to the centre crease, then unfold.', [[[0, -1], [Q2, Q1], [.9, 0]]])
  .pre('Fold the upper left edge to the centre crease, then unfold.', [[[0, 1], [-Q2, -Q1], [-.9, 0]]]).pre('Fold the upper right edge to the centre crease, then unfold.', [[[0, 1], [Q2, -Q1], [.9, 0]]])
  .rabbit('Bring all four edges to the centre at once. The side corners fold together and stand up; lay them down as two small ears.', [-1, 1].map(g => ({ v: [Q1 * g, 0], a: [0, 1], b: [0, -1], c: [g, 0], f: [S * g, S - 1] })));

const UP = 'Stand it up.', half = 'Fold in half from side to side, then unfold.', cross = 'Fold in half from bottom to top, then unfold.';
// the finished figure is flat; its outer parts are bent back softly along the lines x = ±d, one after the other
const bow = (p, d, deg, left, right, o = {}) => [[-1, left], [1, right]].forEach(([g, text]) => { const m = far(p, g < 0 ? 180 : 0); p.lift(text, [{ a: [d * g, -1], b: [d * g, 1], m: [m[0] - .012 * g, m[1]], n: 99, deg: -deg, bend: .08, ...o }]); });
// a ridge down the middle: first the left half leans back a little, then the right half
const ridge = (p, deg, left, right) => [[-1, left], [1, right]].forEach(([g, text]) => { const m = far(p, g < 0 ? 180 : 0); p.lift(text, [{ a: [0, -1], b: [0, 1], m: [m[0] - .02 * g, m[1]], n: 99, deg: -deg }]); });
const over = ([a, b], q) => { const d = [b[0] - a[0], b[1] - a[1]], k = ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2); return [2 * (a[0] + k * d[0]) - q[0], 2 * (a[1] + k * d[1]) - q[1]]; };   // q mirrored in the line a-b
/* Sword: a bird base. Both legs become the guard, both wings the blade. */
add('Sword', '#8f9ba8', p => { birdBase(p); const y = -.34;
  elbow(p, 'Fold the left leg out to the side as far as you want the guard to go, then unfold.', 'Now fold the left leg out between its own layers. It becomes one half of the guard.', [0, y], 270, 202.5, [-.012, -.95]);
  const L = far(p, 202.5); elbow(p, 'Fold its tip down, then unfold.', 'Fold the tip down between its layers. The guard gets a hook that catches the other blade.', on(L, 22.5, .17), 202.5, 270, on(L, 14, .04));
  elbow(p, 'Fold the right leg out to the other side, then unfold.', 'Fold the right leg out between its layers too.', [0, y], 270, -22.5, [.012, -.95]);
  const R = far(p, -22.5); elbow(p, 'Fold this tip down as well, then unfold.', 'Fold it down between its layers too.', on(R, 157.5, .17), -22.5, 270, on(R, 166, .04));
  p.fold('Fold the front wing down over the guard: the first half of the blade.', ...hl(H), [0, .2], 1).turn();
  p.fold('Fold the other wing down as well.', ...hl(H), [0, .2], 1);
  p.fold('Fold the left edge of the blade in to the centre line. This half of the guard swings over to the right.', [0, -1], [-W * S, H], [-.2, -.35], 1);
  p.fold('Fold it back to the left along the centre line. Now it stands straight out.', ...vl(0), [.1, -.41], 1);
  p.fold('Fold the right edge of the blade in to the centre line.', [0, -1], [W * S, H], [.2, -.35], 1);
  p.fold('Fold the other half of the guard back to the right.', ...vl(0), [-.1, -.41], 1);
  const e = .272, x = (1 - e) * W; p.fold('Fold the left side of the grip in.', [-.05, 0], [-x, -e], [-.15, -.2], 99); p.fold('Fold the right side of the grip in.', [.05, 0], [x, -e], [.15, -.2], 99);
  p.fold('Fold the end of the grip over: the pommel.', ...hl(-.05), [0, -.02], 99);
  p.turn('Turn the sword over. This is its front.'); p.rot('Turn it so that it points up.', 180);
  p.pose(UP, 90, 0, 0); [[-1, 'Bend the left arm of the guard back softly.'], [1, 'Bend the right arm back too. The sword is ready for a knight.']].forEach(([g, text]) => p.lift(text, [{ a: [.18 * g, 0], b: [.18 * g, 1], m: [.23 * g, .41], n: 99, deg: -24, bend: .06 }]));
}, { up: 'color' });
/* Cactus: a bird base again, but the legs leave the trunk at different heights and turn up. */
add('Cactus', '#4d8a45', p => { birdBase(p); const y = -.36, y2 = -.5;
  elbow(p, 'Fold the left leg out to the side, then unfold.', 'Fold the left leg out between its layers: the first arm.', [0, y], 270, 202.5, [-.012, -.95]);
  const A = far(p, 202.5), cA = on(A, 22.5, .2), back = (q, d, s) => on(q, d, s);
  elbow(p, 'Fold its tip down at a right angle, then unfold.', 'Fold the tip down between its layers. Later it points up.', cA, 202.5, 292.5, on(A, 14, .04));
  elbow(p, 'Fold the right leg out to the side, a little lower down, then unfold.', 'Fold the right leg out between its layers: the second arm.', [0, y2], 270, -22.5, [.012, -.95]);
  const B = far(p, -22.5), cB = on(B, 157.5, .16);
  elbow(p, 'Fold this tip down as well, then unfold.', 'Fold it down between its layers too.', cB, -22.5, 247.5, on(B, 166, .04));
  p.fold('Fold the front wing down over the arms. It is the front of the trunk.', ...hl(H), [0, .2], 1).turn();
  p.fold('Fold the other wing down as well.', ...hl(H), [0, .2], 1);
  const eL = [[0, -1], [-W * S, H]], eR = [[0, -1], [W * S, H]], in_ = (e, q) => { const v = over(e, q); return [v[0] * .3, v[1] - .02]; };
  p.fold('Fold the left edge in to the centre line. The arm swings over to the right.', ...eL, [-.2, -.35], 1); p.fold('Fold the arm back to the left along the centre line.', ...vl(0), in_(eL, w(B)), 1);
  p.fold('Fold the right edge in to the centre line. The trunk is slim now.', ...eR, [.2, -.35], 1); p.fold('Fold the second arm back to the right.', ...vl(0), in_(eR, w(A)), 1);
  p.rot('Turn it upside down, so that the trunk points up.', 180);
  p.fold('Fold the left side of the foot in.', [-.09, 0], [-.145, .28], [-.15, .2], 99); p.fold('Fold the right side of the foot in.', [.09, 0], [.145, .28], [.15, .2], 99);
  p.fold('Fold the tip of the trunk down.', ...hl(.8), [0, .9], 99); p.fold('Fold the bottom corner up, so that the cactus can stand.', ...hl(.12), [0, .05], 99);
  p.turn(); p.pose(UP, 90, 0, 0); bow(p, .15, 24, 'Bend the left arm back softly.', 'Bend the right arm back too.', { bend: .05 });
}, { up: 'color' });
/* Angel: a kite whose loose edges are folded out again. They become two large pale wings, and the coloured robe appears between them. */
add('Angel', '#5d7fb8', p => { p.start('diamond'); const O = [0, 1], P = [0, .52], b = ray(P, 239), l1 = ray(P, 228), l2 = ray(P, 233.5), y0 = -Q1;
  p.pre('Pale side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.pre('Fold the bottom corner up, then unfold.', [[...hl(y0), [0, -.8]]]); p.fold('Fold it up again along the crease. The coloured side shows: the skirt of the robe.', ...hl(y0), [0, -.8]);
  p.pre('Fold the upper left edge to the centre crease, then unfold.', [[O, [-Q2, -Q1], [-.9, 0]]]); p.pre('Fold the upper right edge to the centre crease, then unfold.', [[O, [Q2, -Q1], [.9, 0]]]);
  p.fold('Fold the left side in along the crease.', O, [-Q2, -Q1], [-.9, 0]); p.fold('Fold the right side in to meet it.', O, [Q2, -Q1], [.9, 0]);
  p.pre('Fold the loose left edge out at a slant, then unfold.', [[...b, [-.02, -.3], 1]]); p.pre('Fold the loose right edge out in the same way, then unfold.', [[...b.map(w), [.02, -.3], 1]]);
  p.fold('Fold the left edge out along the crease: a pale wing.', ...b, [-.02, -.3], 1); p.fold('Fold the other wing out as well. Between them you see the robe.', ...b.map(w), [.02, -.3], 1);
  const T = over(b, [0, -Q1]), m1 = [T[0] + .05, T[1]], m2 = over(l1, m1);
  p.fold('Fold the left wing in again, a little further out,', ...l1, m1, 1); p.fold('and out once more. The pleat makes a second row of feathers.', ...l2, m2, 1);
  p.fold('Fold the right wing in in the same way,', ...l1.map(w), w(m1), 1); p.fold('and out once more.', ...l2.map(w), w(m2), 1);
  p.pre('Fold the tip of the skirt down, then unfold.', [[...hl(-.02), [0, .1], 1]]); p.fold('Fold it down again: the pale song book.', ...hl(-.02), [0, .1], 1);
  p.turn();
  p.pre('Fold the tip of the head down, then unfold.', [[...hl(.82), [0, .95], 99]]); p.fold('Fold it down again along the crease.', ...hl(.82), [0, .95], 99);
  p.fold('Fold the left corner of the head in.', [-.05, .82], [-.105, .75], [-.075, .81], 99); p.fold('Fold the right corner in too, to make the hood rounder.', [.05, .82], [.105, .75], [.075, .81], 99);
  p.turn();
  const F = '#f3d3b3'; p.draw('Draw a round face in the hood.', [[-.001, .665, .078, .085, F], [.001, .665, .078, .085, F]]); p.draw('Draw two eyes and a singing mouth.', [[-.032, .68, .011, .014], [.032, .68, .011, .014], [-.001, .632, .014, .016, '#a3423a'], [.001, .632, .014, .016, '#a3423a']]);
  p.draw('Draw two hands that hold the book.', [[-.115, -.115, .032, .026, F], [.115, -.115, .032, .026, F]]);
  p.pose(UP, 90, 0, 0);
  bow(p, .24, 16, 'Bend the left wing back softly.', 'Bend the right wing back too. The angel can sing now.');
}, {});
/* Santa Claus: one corner of the sheet is the hat, the raw edges are its white trim, the opposite corner is the beard. */
add('Santa Claus', '#c4202a', p => { p.start('diamond'); const e = .08, k = e * Math.SQRT2, B = -1 + k, c = [0, .3];
  p.pre('Red side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.fold('Fold the top corner down a little: this will be the pompom.', ...hl(.8), [0, .95]);
  p.fold('Fold a narrow strip in along the lower left edge: the fur trim of the hat.', [B, 0], [0, B], [-.55, -.55]); p.fold('Fold the same strip in along the lower right edge.', [-B, 0], [0, B], [.55, -.55]); p.turn();
  p.pre('Fold the upper left edge to the centre crease, then unfold.', [[[0, 1], [-Q2, -Q1], [-.9, 0]]]); p.pre('Fold the upper right edge to the centre crease, then unfold.', [[[0, 1], [Q2, -Q1], [.9, 0]]]);
  p.fold('Fold the left edge in again. The white trim appears.', [0, 1], [-Q2, -Q1], [-.9, 0]); p.fold('Fold the right edge in to meet it.', [0, 1], [Q2, -Q1], [.9, 0]);
  p.pre('Fold the lower corner up as far as the trim, then unfold.', [[...hl(-.62), [0, -.8]]]);
  p.fold('Fold the corner up along this crease.', ...hl(-.62), [0, -.8]); p.fold('Fold it down again a little higher up. The small pleat is the moustache, and below it hangs the beard.', ...hl(-.565), [0, -.5], 1);
  p.turn();
  const c1 = [[-.46, -.3], [-.12, -.74], [-.3, -.55], 99], c2 = [w(c1[0]), w(c1[1]), w(c1[2]), 99];
  p.pre('Fold the lower left edge in, then unfold.', [c1]); p.pre('Fold the lower right edge in, then unfold.', [c2]);
  p.fold('Fold the left edge in along the crease: the beard gets narrower.', ...c1); p.fold('Fold the right edge in as well.', ...c2);
  p.fold('Blunt the tip of the beard.', ...hl(-.7), [0, -.715], 99);
  p.fold('Fold the left corner of the pompom in.', [-.045, .8], [-.1, .755], [-.08, .794], 99); p.fold('Fold the right corner of the pompom in.', [.045, .8], [.1, .755], [.08, .794], 99);
  p.turn();
  p.pre('Fold the tip of the hat over to the right, then unfold.', [[...ray(c, 20), [0, .7]]]); p.fold('Fold it over along the crease, and the pompom hangs at the side.', ...ray(c, 20), [0, .7]);
  p.draw('Draw two eyes.', [[-.12, -.455, .022, .03], [.12, -.455, .022, .03]]); p.draw('Draw a red nose above the moustache.', [[0, -.5, .05, .04, '#d98a7c']]);
  p.pose(UP, 90, 0, 0); p.lift('Lift the tip of the hat a little, so that the pompom swings free.', [{ a: [0, .3], b: on([0, .3], 20, 1), m: [.3, .1], n: 1, deg: 14, bend: .05 }]);
  bow(p, .17, 14, 'Bend the left side of the face back softly.', 'Bend the right side back too.');
}, { up: 'color' });
/* Christmas Stocking: a square rolled up to a quarter of its width. Both raw ends are turned over first and become the white cuff and the white toe. */
add('Christmas Stocking', '#b3202c', p => { p.start('square'); const w = .5, c = .13, f = .075, h = .05, y = .02;
  p.pre('Red side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.pre('Fold a strip down along the top edge, then unfold.', [[...hl(1 - c), [0, .95]]]);
  p.fold('Fold the strip down along the crease. The white side shows.', ...hl(1 - c), [0, .95]); p.fold('Fold the strip over once more: a thick white cuff.', ...hl(1 - 2 * c), [0, .8]);
  p.pre('Fold a narrow strip up along the bottom edge, then unfold.', [[...hl(-1 + f), [0, -.99]]]); p.fold('Fold this strip up along its crease.', ...hl(-1 + f), [0, -.99]); p.fold('Fold this one over once more too. It will be the white toe.', ...hl(-1 + 2 * f), [0, -.9]);
  const y1 = 1 - 3 * c - .05; p.fold('Fold the cuff down over the red side.', ...hl(y1), [0, .7]); p.fold('Fold it up again. This pleat lets the cuff overlap the leg.', ...hl(y1 - .07), [0, y1 - .1], 3);
  p.turn();
  p.pre('Fold the left edge to the centre crease, then unfold.', [[...vl(-w), [-.9, 0]]]); p.pre('Fold the right edge to the centre crease, then unfold.', [[...vl(w), [.9, 0]]]);
  p.fold('Fold the left side in to the centre crease.', ...vl(-w), [-.9, 0]); p.fold('Fold the right side in to meet it.', ...vl(w), [.9, 0]);
  p.pre('Fold the whole piece in half lengthwise, then unfold.', [[[0, -1], [0, 1], [.2, 0]]]); p.fold('Fold it in half again along the crease.', [0, -1], [0, 1], [.2, 0]);
  p.rev('Fold the lower half to the side at a right angle, between its layers. Now the stocking has a foot.', [[...bend([-w / 2, y - w / 2], 270, 180), [-w / 2, -.8]]]);
  const l = far(p, 180)[0], b = y - w, s = .11; p.turn();
  p.fold('Fold the upper corner of the toe in.', [-l - s, y], [-l, y - s], [-l - .02, y - .02], 99); p.fold('Fold the lower corner of the toe in.', [-l - s, b], [-l, b + s], [-l - .02, b + .02], 99);
  p.pre('Fold the corner of the heel in, then unfold.', [[[0, y + .09], [.09, y - .09], [.02, y - .005], 99]]); p.fold('Fold it in again along the crease: a round heel.', [0, y + .09], [.09, y - .09], [.02, y - .005], 99); p.fold('Fold the corner of the sole in.', [.42, b + .08], [.6, b], [.5, b + .01], 99);
  p.turn();
  const G = '#e2b23c'; p.draw('Draw three golden buttons on the cuff.', [[-.38, .545, .02, .02, G], [-.25, .545, .02, .02, G], [-.12, .545, .02, .02, G]]); p.draw('Draw a few snowflakes on the red side.', [[-.36, .25, .016, .016, '#fbf8f0'], [-.14, .19, .016, .016, '#fbf8f0'], [-.3, .02, .016, .016, '#fbf8f0'], [-.12, -.06, .016, .016, '#fbf8f0'], [-.42, -.2, .016, .016, '#fbf8f0'], [-.66, -.2, .016, .016, '#fbf8f0'], [-.55, -.36, .016, .016, '#fbf8f0']]);
  p.pose(UP, 90, 0, 0);
  p.lift('Bend the toe back softly.', [{ a: [-.62, -1], b: [-.62, 1], m: [-.8, b + .25], n: 99, deg: -18, bend: .08 }]); p.lift('Bend the leg back softly too, as if something heavy were in it.', [{ a: [-1, .22], b: [1, .22], m: [-.25, .5], n: 99, deg: -16, bend: .08 }]);
}, { up: 'color' });
/* Crown: the sheet folded to a triangle, all its edges trimmed with the other colour first. */
add('Crown', '#dba62c', p => { p.start('diamond'); const e = .05, k = e * Math.SQRT2;
  p.pre('Golden side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.fold('Fold a narrow strip in along the upper left edge. The other side of the paper shows.', [-1 + k, 0], [0, 1 - k], [-.52, .52]); p.fold('Fold the same strip in along the upper right edge.', [1 - k, 0], [0, 1 - k], [.52, .52]);
  p.fold('Fold a strip in along the lower left edge.', [-1 + k, 0], [0, -1 + k], [-.52, -.52]); p.fold('Fold a strip in along the lower right edge. Now all four edges have a trim.', [1 - k, 0], [0, -1 + k], [.52, -.52]); p.turn();
  p.pre('Fold the bottom corner up to a little below the top corner, then unfold.', [[...hl(-.08), [0, -.5]]]); p.fold('Fold it up again along the crease. The middle of the crown has two points, one behind the other.', ...hl(-.08), [0, -.5]);
  const P = [-.93, -.05], Q = [-.6, .78], m = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], n = [m[0] + Q[1] - P[1], m[1] - Q[0] + P[0]];
  p.pre('Fold the left corner up beside the middle point, then unfold.', [[m, n, [-.85, -.03]]]); p.pre('Fold the right corner up in the same way, then unfold.', [[w(m), w(n), [.85, -.03]]]);
  p.fold('Fold the left corner up along the crease: the second point.', m, n, [-.85, -.03]); p.fold('Fold the right corner up: the third point.', w(m), w(n), [.85, -.03]);
  p.turn(); const y0 = .22, y1 = y0 + .075;
  p.pre('Fold the bottom corner up, then unfold.', [[...hl(y0), [0, .1]]]); p.fold('Fold it up again along the crease.', ...hl(y0), [0, .1]);
  p.fold('Fold the left corner of the crown in.', [-.55, .743], [-.68, .6], [-.63, .735], 99); p.fold('Fold the right corner of the crown in.', [.55, .743], [.68, .6], [.63, .735], 99);
  p.turn();
  p.pre('Fold the lower edge up, then unfold.', [[...hl(y1), [0, y0 + .03]]]); p.fold('Fold it up again: the band of the crown.', ...hl(y1), [0, y0 + .03]);
  p.pre('Fold the tip of the front point down, then unfold.', [[...hl(.7), [0, .73], 1]]); p.fold('Fold it down again. The red side shows.', ...hl(.7), [0, .73], 1);
  p.draw('Draw rubies on the band.', [[0, .335, .032, .024, '#a3172e'], [-.24, .335, .024, .019, '#a3172e'], [.24, .335, .024, .019, '#a3172e'], [-.45, .335, .019, .016, '#a3172e'], [.45, .335, .019, .016, '#a3172e']]);
  p.draw('Draw a pearl on each of the three points.', [[0, .85, .03, .03, '#f6efe2'], [-.585, .7, .02, .02, '#f6efe2'], [.585, .7, .02, .02, '#f6efe2']]);
  p.pose(UP, 90, 0, 0);
  bow(p, .23, 26, 'Bend the left half of the crown back softly.', 'Bend the right half back.'); bow(p, .42, 26, 'Bend the left end further round.', 'Bend the right end further round too. The crown is ready for a king.');
}, { up: 'color', back: '#a3172e' });
/* Strawberry: the raw edges are turned over before the kite is folded, so the leaves come out in the other colour. */
add('Strawberry', '#d0243a', p => { p.start('diamond'); const e = .16, k = e * Math.SQRT2, y0 = .46;
  p.pre('Red side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.fold('Fold a strip in along the upper left edge. The green side shows.', [-1 + k, 0], [0, 1 - k], [-.52, .52]); p.fold('Fold the same strip in along the upper right edge.', [1 - k, 0], [0, 1 - k], [.52, .52]); p.turn();
  p.pre('Fold the lower left edge to the centre crease, then unfold.', [[[0, -1], [-Q2, Q1], [-.85, 0]]]); p.pre('Fold the lower right edge to the centre crease, then unfold.', [[[0, -1], [Q2, Q1], [.85, 0]]]);
  p.fold('Fold the left side in to the centre crease.', [0, -1], [-Q2, Q1], [-.85, 0]); p.fold('Fold the right side in to meet it.', [0, -1], [Q2, Q1], [.85, 0]);
  p.pre('Fold the top corner down, then unfold.', [[...hl(y0), [0, .7]]]); p.fold('Fold it down again along the crease. It is the first green leaf.', ...hl(y0), [0, .7]);
  p.pre('Fold the tip of this leaf up, then unfold.', [[...hl(.32), [0, .2], 1]]); p.fold('Fold it up again along the crease,', ...hl(.32), [0, .2], 1); p.fold('and down again a little higher: now two leaves lie one over the other.', ...hl(.39), [0, .41], 1);
  p.turn();
  p.pre('Fold the lower tip up, then unfold.', [[...hl(-.7), [0, -.9], 99]]); p.fold('Fold it up again along the crease. A strawberry is not that long.', ...hl(-.7), [0, -.9], 99); p.pre('Fold the lower left edge in at a slant, then unfold.', [[[-.27, -.4], [0, -.74], [-.12, -.67], 99]]); p.pre('Fold the lower right edge in, then unfold.', [[[.27, -.4], [0, -.74], [.12, -.67], 99]]);
  p.fold('Fold the left edge in along the crease.', [-.27, -.4], [0, -.74], [-.12, -.67], 99); p.fold('Fold the right edge in as well.', [.27, -.4], [0, -.74], [.12, -.67], 99);
  p.fold('Fold the upper left corner in.', [-.2, .47], [-.37, .34], [-.3, .44], 99); p.fold('Fold the upper right corner in.', [.2, .47], [.37, .34], [.3, .44], 99);
  const L = far(p, 180); p.fold('Fold the left corner in.', [L[0] + .1, L[1] + .2], [L[0] + .03, L[1] - .2], [L[0] + .02, L[1]], 99); p.fold('Fold the right corner in.', [-L[0] - .1, L[1] + .2], [-L[0] - .03, L[1] - .2], [-L[0] - .02, L[1]], 99);
  p.turn();
  const Y = '#f3d27a', seed = (x, y) => [x, y, .011, .019, Y]; p.draw('Draw the first rows of small seeds.', [[-.33, .0], [-.12, .02], [.1, .0], [.32, .02], [-.23, -.14], [-.03, -.13], [.2, -.15]].map(q => seed(...q))); p.draw('Draw more of them, down to the tip.', [[-.26, -.28], [-.09, -.29], [.09, -.27], [.25, -.29], [-.17, -.42], [.03, -.43], [.18, -.41], [-.07, -.56], [.08, -.57]].map(q => seed(...q)));
  p.pose(UP, 90, 0, 0);
  bow(p, .16, 20, 'Bend the left side of the berry back softly.', 'Bend the right side back as well.');
}, { up: 'color', back: '#4f9a3c' });
/* Chess Knight: a kite folded in half with its loose edges outside. They are turned over and become the pale mane. */
add('Chess Knight', '#4a3327', p => { p.start('diamond').pre('Pale side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]).pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]); const O = [0, -1], y = .3, d = 205;
  p.pre('Fold the lower left edge to the centre crease, then unfold.', [[O, [-Q2, Q1], [-.9, 0]]]); p.pre('Fold the lower right edge to the centre crease, then unfold.', [[O, [Q2, Q1], [.9, 0]]]);
  p.fold('Fold the left side in along the crease.', O, [-Q2, Q1], [-.9, 0]); p.fold('Fold the right side in to meet it.', O, [Q2, Q1], [.9, 0]);
  p.rot('Turn it upside down.', 180);
  p.pre('Fold the loose left edge outward at a slant, then unfold.', [[...ray([0, 1], 270 - 5.6), [-.02, .3], 1]]); p.pre('Do the same with the loose right edge.', [[...ray([0, 1], 270 + 5.6), [.02, .3], 1]]);
  p.fold('Fold the left edge outward again. The pale side shows: this will be the mane.', ...ray([0, 1], 270 - 5.6), [-.02, .3], 1); p.fold('Fold the right edge outward as well.', ...ray([0, 1], 270 + 5.6), [.02, .3], 1);
  p.pre('Fold the bottom corner up, then unfold.', [[...hl(-.40), [0, -.8]]]); p.fold('Fold it up again along the crease.', ...hl(-.40), [0, -.8]);
  p.pre('Fold the lower edge up, then unfold.', [[...hl(-.3), [0, -.38]]]); p.fold('Fold the edge up along the crease: a thick foot, like that of a chess piece.', ...hl(-.3), [0, -.38]);
  p.pre('Fold the left end of the foot in, then unfold.', [[...vl(-.53), [-.555, -.25], 99]]); p.pre('Fold the right end of the foot in, then unfold.', [[...vl(.53), [.555, -.25], 99]]);
  p.fold('Fold the left end in along the crease.', ...vl(-.53), [-.555, -.25], 99); p.fold('Fold the right end in as well.', ...vl(.53), [.555, -.25], 99);
  p.turn();
  p.fold('Fold it in half along the centre crease, with the mane outside.', [0, 1], [0, -1], [.1, .1]);
  elbow(p, 'Fold the top point down to the front, then unfold.', 'Fold the point down between its layers. It becomes the head.', [0, y], 90, d, [-.005, .97], 0);
  const f = over(bend([0, y], 90, d), [-.005, .97]), z = bend(on([0, y], d, .5), d, d + 180), g = on(f, d + 180, .03);
  p.pre('Fold the tip of the head over, then unfold.', [[...z, g, 99]]); p.fold('Fold it over again along the crease: the horse has a blunt muzzle.', ...z, g, 99);
  p.draw('Draw a few dark strands in the mane, on both sides.', [[-.06, .24, .0045, .06, '#4a3327'], [-.1, .21, .0045, .075, '#4a3327'], [-.06, .24, .0045, .06, '#4a3327', true], [-.1, .21, .0045, .075, '#4a3327', true]]);
  p.draw('Draw the eyes.', [[-.31, .285, .017, .021, '#f3ead9'], [-.31, .285, .017, .021, '#f3ead9', true]]); p.draw('Draw the nostrils.', [[-.43, .15, .01, .014, '#f3ead9'], [-.43, .15, .01, .014, '#f3ead9', true]]);
  p.pose(UP, 90, 0, 0);
  p.lift('Bend the head back a little. The knight is ready for the next move.', [{ a: [-.34, -1], b: [-.34, 1], m: [-.42, .16], n: 99, deg: -20, bend: .08 }]);
}, {});
/* Toadstool: the cap is a flap folded down over the front, whose corners are pulled out to both sides. */
add('Toadstool', '#c8281f', p => { p.start('square'); const h = .06, u = .68, d = .34, T = 1 - u - h, D = 1 - d, B = T - D;
  p.pre('Pale side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.turn(); p.fold('Fold a narrow strip down along the top edge. It will be the pale rim under the cap.', ...hl(1 - h), [0, 1 - h / 2]); p.turn();
  p.pre('Fold the top part down, then unfold.', [[...hl(T), [0, .9]]]); p.fold('Fold it down again along the crease. The red side shows: the cap.', ...hl(T), [0, .9]); p.turn();
  p.pre('Fold the left side in, then unfold.', [[...vl(-d), [-.9, 0]]]); p.pre('Fold the right side in, then unfold.', [[...vl(d), [.9, 0]]]);
  p.fold('Fold the left side in along the crease.', ...vl(-d), [-.9, 0]); p.pre('Fold its upper corner down to the left edge, then unfold.', [[[-d, T], on([-d, T], -45, 1), [D - d - .1, T - .06], 2]]); p.squash('Pull the loose corner of the upper layer out to the left and press it flat: one half of the cap.', [-d, T], [-d, -1], [-d + D, T]);
  p.fold('Fold the right side in along the crease.', ...vl(d), [.9, 0]); p.pre('Fold its upper corner down to the right edge, then unfold.', [[[d, T], on([d, T], 225, 1), [d - D + .1, T - .06], 2]]); p.squash('Pull its upper layer out to the right in the same way.', [d, T], [d, -1], [d - D, T]);
  p.fold('Fold the stem up,', ...hl(-.66), [0, -.9]); p.fold('and down again a little higher: the ring that every toadstool wears.', ...hl(-.62), [0, -.5], 1);
  p.pre('Fold the left edge of the stem in at a slant, then unfold.', [[[-d, -.675], [-.28, -.93], [-.303, -.905], 99]]); p.pre('Fold the right edge in the same way, then unfold.', [[[d, -.675], [.28, -.93], [.303, -.905], 99]]);
  p.fold('Fold the left edge of the stem in along the crease.', [-d, -.675], [-.28, -.93], [-.303, -.905], 99); p.fold('Fold the right edge in as well.', [d, -.675], [.28, -.93], [.303, -.905], 99);
  p.fold('Fold the upper left corner of the cap in.', [-d - .1, T - .1], [-d + .12, T], [-d, T - .01], 99); p.fold('Fold the upper right corner of the cap in.', [d + .1, T - .1], [d - .12, T], [d, T - .01], 99);
  p.turn();
  const W0 = '#f7f1e6'; p.draw('Draw a few large white spots.', [[-.02, .1, .075, .06, W0], [-.42, -.13, .07, .055, W0], [.4, -.1, .08, .06, W0], [.04, -.25, .065, .045, W0]]); p.draw('Draw some small ones between them.', [[-.21, -.02, .04, .032, W0], [.21, .02, .042, .034, W0], [-.68, -.3, .045, .035, W0], [.68, -.28, .045, .035, W0], [-.22, -.3, .035, .026, W0], [.27, -.3, .035, .026, W0]]);
  p.pose(UP, 90, 0, 0);
  bow(p, d + .06, 20, 'Bend the left side of the cap back softly.', 'Bend the right side back too.');
}, {});
/* Waistcoat: a square with both sides folded to the middle like cupboard doors. The doors open into lapels, the strip above them is the collar. */
add('Waistcoat', '#2c3a5e', p => { p.start('square'); const h = .14, T = 1 - h, P = [0, -.04], q = .31, Q = [-q, T], b0 = -.6, al = Math.atan(q / (T - P[1])) / rad;
  p.pre('Pale side up. ' + half, [[[0, -1], [0, 1], [-.5, 0]]]); p.pre(cross, [[[-1, 0], [1, 0], [0, -.5]]]);
  p.pre('Fold the lower edge up, then unfold.', [[...hl(b0), [0, -.9]]]); p.fold('Fold it up again along the crease. The waistcoat gets its length.', ...hl(b0), [0, -.9]); p.fold('Fold the loose edge back down, so that the pale side shows inside.', ...hl(b0 + .21), [0, b0 + .3], 1);
  p.fold('Fold a strip down along the top edge. It shows the dark side and will be the collar.', ...hl(T), [0, 1 - h / 2]);
  const c = [[-1, b0 + .3], [-.74, b0], [-.97, b0 + .03]]; p.pre('Fold the lower left corner up, then unfold.', [c]); p.pre('Fold the lower right corner up, then unfold.', [c.map(w)]);
  p.fold('Fold the left corner up along the crease. Later it cuts the front away below the last button.', ...c); p.fold('Fold the right corner up as well.', ...c.map(w));
  p.pre('Fold the left side to the centre crease, then unfold.', [[...vl(-.5), [-.8, 0]]]); p.pre('Fold the right side to the centre crease, then unfold.', [[...vl(.5), [.8, 0]]]);
  p.fold('Fold the left side in along the crease.', ...vl(-.5), [-.8, 0]); p.fold('Fold the right side in to meet it.', ...vl(.5), [.8, 0]);
  p.fold('Fold the left front back at a slant. The white shirt appears.', P, Q, [-.02, .6], 1); p.fold('Fold the right front back as well.', P, w(Q), [.02, .6], 1);
  p.fold('Fold the left flap in half, edge to crease: a dark lapel.', ...ray(P, 90 + 1.5 * al), on(P, 90 + 1.75 * al, .8), 1); p.fold('Do the same with the right flap: the second lapel.', ...ray(P, 90 - 1.5 * al), on(P, 90 - 1.75 * al, .8), 1);
  p.turn();
  p.fold('Fold the upper left edge in at a slant: the first armhole.', [-.36, T], [-.5, .22], [-.48, T - .05], 99); p.fold('Fold the upper right edge in: the second armhole.', [.36, T], [.5, .22], [.48, T - .05], 99);
  p.fold('Fold the left shoulder down.', [-.16, T], [-.42, T - .09], [-.34, T - .01], 99); p.fold('Fold the right shoulder down.', [.16, T], [.42, T - .09], [.34, T - .01], 99);
  p.fold('Fold the lower left edge in a little, so that the waist gets slimmer.', [-.5, .1], [-.43, b0], [-.49, b0 + .1], 99); p.fold('Fold the lower right edge in as well.', [.5, .1], [.43, b0], [.49, b0 + .1], 99);
  p.turn();
  p.draw('Draw a bow tie on the collar.', [[-.075, T - .05, .06, .034, '#0e1117'], [.075, T - .05, .06, .034, '#0e1117'], [0, T - .05, .024, .024, '#2c3140']]); p.draw('Draw two buttons on the shirt and two on the waistcoat.', [[0, .55, .014, .014], [0, .36, .014, .014], [.03, -.1, .017, .017, '#e9dfc8'], [.03, -.22, .017, .017, '#e9dfc8']]);
  p.pose(UP, 90, 0, 0);
  bow(p, .2, 18, 'Bend the left side of the waistcoat back softly.', 'Bend the right side back too.');
}, {});
