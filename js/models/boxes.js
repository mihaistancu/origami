import { rect } from '../engine.js';
const X = Math.abs;
// Open tray with folded corner gussets. a, b: half the floor; h: wall height.
function tray(p, a, b, h, roll = 0) {
  const A = a + h, B = b + h;
  p.start(rect(A, B + roll));
  if (roll) p.folds('Fold a narrow hem along the top and bottom edges.', [[[-1, B], [1, B], [0, B + roll / 2]], [[-1, -B], [1, -B], [0, -B - roll / 2]]]);
  p.pre('Crease the two long walls.', [[[-1, b], [1, b], [0, B - .01]], [[-1, -b], [1, -b], [0, -B + .01]]]);
  p.pre('Crease the two short walls.', [[[a, -1], [a, 1], [A - .01, 0]], [[-a, -1], [-a, 1], [-A + .01, 0]]]);
  const d = (x, y) => [[x * a, y * b], [x * A, y * B], [x * (A - .02), y * (B - .3 * h)]];
  p.pre('Crease each corner square on its diagonal.', [d(1, 1), d(-1, 1), d(-1, -1), d(1, -1)]);
  const gx = (x, y) => X(x) > a && X(y) > b && X(y) - b < X(x) - a, gy = (x, y) => X(x) > a && X(y) > b && X(y) - b > X(x) - a, it = [];
  for (const s of [1, -1]) it.push({ a: [s * a, -1], b: [s * a, 1], deg: 90, where: (x, y) => x * s > a && (X(y) < b || gx(x, y)) }, { a: [-1, s * b], b: [1, s * b], deg: 90, where: (x, y) => y * s > b && (X(x) < a || gy(x, y)) });
  for (const s of [1, -1]) it.push({ a: [-1, s * b], b: [1, s * b], deg: 180, layer: -1, where: (x, y) => y * s > b && gx(x, y) }, { a: [s * a, -1], b: [s * a, 1], deg: 90, layer: 2, where: (x, y) => x * s > a && gy(x, y) });
  p.lift('Raise all four walls, letting the corners fold inwards.', it, true);
}
const T = (name, a, b, h, roll, color) => ({ name, cat: 'Boxes and Cards', color, view: [30, 38], build: p => tray(p, a, b, h, roll) });
const M = (name, color, build, o = {}) => ({ name, cat: 'Boxes and Cards', color, view: [28, 26], build, ...o });
// Fold flat panels along vertical lines at xs, then lift each by deg.
function panels(p, w, h, xs, degs, text) {
  p.start(rect(w, h));
  p.pre('Crease along each fold line.', xs.map(x => [[x, -1], [x, 1], [x < 0 ? -w + .01 : w - .01, 0]]));
  p.lift(text, xs.map((x, i) => ({ a: [x, -1], b: [x, 1], deg: degs[i], where: X2 => x < 0 ? X2 < x : X2 > x })));
}
export default [
  T('Square Tray', .55, .55, .35, 0, '#e8503a'), T('Deep Box', .4, .4, .55, 0, '#3f8fd2'), T('Pencil Tray', .95, .25, .22, 0, '#7fb53b'), T('Matchbox Drawer', .65, .38, .22, 0, '#f2a81d'),
  T('Shallow Dish', .75, .75, .15, 0, '#7b5cc4'), T('Cube Box', .34, .34, .68, 0, '#e7709f'), T('Hemmed Tray', .6, .45, .32, .14, '#3f8fd2'), T('Seed Tray', .8, .5, .28, .1, '#7fb53b'),
  M('Greeting Card', '#e7709f', p => { p.start(rect(1, .7)); p.fold('Fold the sheet in half.', [0, -1], [0, 1], [.5, 0]); p.lift('Open the card partway.', [{ a: [0, -1], b: [0, 1], m: [-.5, 0], n: 1, deg: 60 }]); p.pose('Stand it up.', 90); }),
  M('Gatefold Card', '#f2a81d', p => { p.start(rect(1, .7)); p.sym('Fold both sides in to the middle.', [-.5, -1], [-.5, 1], [-.9, 0]); p.lift('Swing the doors partly open.', [-1, 1].map(s => ({ a: [s * .5, -1], b: [s * .5, 1], m: [s * .25, 0], n: 1, deg: 65 }))); p.pose('Stand it up.', 90); }),
  M('Folding Screen', '#7b5cc4', p => { p.start(rect(1.2, .7)); [.8, .4, 0, -.4, -.8].forEach((x, i) => p.fold(i ? 'Fold everything over again, the same width.' : 'Fold the right-hand panel over.', [x, -1], [x, 1], [x + .05, .01], 0, { back: i % 2 === 1 })); p.unfold('Let the pleats spring open.', 5); p.lift('Set the panels in a zigzag.', [.8, .4, 0, -.4, -.8].map((x, i) => ({ a: [x, -1], b: [x, 1], deg: i % 2 ? -75 : 75, where: X2 => X2 > x })).reverse()); p.pose('Stand it up.', 90); }),
  M('Triangular Tube', '#7fb53b', p => { panels(p, 1, .6, [-1 / 3, 1 / 3], [120, 120], 'Bring the two ends together to close the tube.'); p.pose('Stand it on end.', 0, 0, 0); p.pose('Tip it up.', 90); }),
  M('Square Tube', '#3f8fd2', p => { p.start(rect(1.2, .55)); p.pre('Crease into four equal panels.', [[[-.6, -1], [-.6, 1], [-1.1, 0]], [[0, -1], [0, 1], [-.1, 0]], [[.6, -1], [.6, 1], [1.1, 0]]]); p.lift('Turn up one panel after another until the ends meet.', [{ a: [0, -1], b: [0, 1], deg: 90, where: x => x > 0 }, { a: [-.6, -1], b: [-.6, 1], deg: 90, where: x => x < -.6 }, { a: [.6, -1], b: [.6, 1], deg: 90, where: x => x > .6 }]); p.pose('Stand it on end.', 90); }),
  M('Pup Tent', '#f2a81d', p => { p.start(rect(.7, 1)); p.back('Fold the sheet in half behind.', [-1, 0], [1, 0], [0, .5]); p.lift('Open it into a ridge.', [{ a: [-1, 0], b: [1, 0], m: [0, -.5], n: 1, deg: 70, back: true }]); p.pose('Set it down with the ridge on top.', 55); }, { view: [40, 24] }),
  M('Place Card', '#e8503a', p => { p.start(rect(.8, .9)); p.folds('Fold a narrow foot at each end.', [[[-1, -.7], [1, -.7], [0, -.85]], [[-1, .7], [1, .7], [0, .85]]]); p.back('Fold the card in half behind.', [-1, 0], [1, 0], [0, .5]); p.lift('Open the two sides into a stand.', [{ a: [-1, 0], b: [1, 0], m: [0, -.3], n: 1, deg: 50, back: true }]); p.pose('Stand it up.', 65); }, { view: [32, 22] }),
  M('Photo Stand', '#7b5cc4', p => { panels(p, 1.1, .6, [-.35, .35], [75, 75], 'Fold the two sides forward.'); p.pose('Stand it up.', 90); }),
  M('Staircase Card', '#3f8fd2', p => { p.start(rect(.5, 1)); const y = [-.6, -.2, .2, .6]; p.pre('Crease five even bands.', y.map(v => [[-1, v], [1, v], [0, v < 0 ? -.98 : .98]])); p.lift('Bend the creases up and down by turns.', y.map((v, i) => ({ a: [-1, v], b: [1, v], deg: i % 2 ? -90 : 90, where: (x, q) => q > v }))); }, { view: [40, 30] }),
];
