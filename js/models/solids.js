// Figures with real volume, designed for this collection. Each is folded from one uncut square: first flat, then closed into a solid.
import { ap, cen, inside } from '../engine.js';
const list = [], add = (name, color, back, build, o = {}) => list.push({ name, cat: 'Solids', color, back, build, level: 'Advanced', up: 'color', view: [35, 24], ...o });
const rad = Math.PI / 180, A = Math.abs, SIDES = [1, -1], BOX = { box: true };

/* ----- walls and roofs with closed ends ----- */
// The sheet lies with its middle on the table. Strips of it reach beyond x = L on both sides and close the ends of the solid. Along y the
// sheet is bent up into walls and a roof, and at every bend the strips give way in the plane of the end: at a wall the corner of the strip
// folds up into an ear, at a bend above it into a small pleat. All of this hides behind the end that was raised first.
// under(y, g): is this part of the sheet, given by its place y on the open sheet, folded back beneath the side g?
const ends = (p, L, under = () => false) => {
  const end = (gx, fn = () => true) => (x, y, X, Y) => X * gx > L && fn(x, y, A(X) - L, Y), any = fn => (x, y, X, Y) => A(X) > L && fn(x, y, A(X) - L, Y), mid = fn => (x, y, X, Y) => A(X) < L && fn(x, y, X, Y), both = fn => SIDES.flatMap(fn);
  const over = (y0, g, k = 0) => (x, y, X, Y) => under(y, g) || (Y - y0) * g > X * k, only = (a, b) => (...q) => a(...q) && !b(...q), line = (y0, g, k, gx) => ({ a: [gx * L, y0], b: [gx * (L + 1), y0 + g * k] });
  const pinch = (y0, g, k, up) => SIDES.forEach(gx => { const { a, b } = line(y0, g, k, gx), in_ = end(gx, (x, y, X, Y) => (Y - y0) * g > 0 && (Y - up) * g < 0 && !under(y, g)); for (const f of p.faces.slice()) { const c = cen(f.poly); if (in_(...c, ...ap(f.M[p.k], c))) p._split(f, a, b); } });
  const lay = (S, first, then) => { S.rest(first, true, then); S.rest(then); };   // the first part lies face down, the other one on top of it
  return {
    strips: (text, gs = SIDES) => { for (const g of gs) for (const f of p.faces.slice()) p._split(f, [g * L, -1], [g * L, 1]); p.lift(text, gs.map(g => ({ a: [g * L, -1], b: [g * L, 1], deg: 90, where: end(g) }))); },
    // the wall beyond the line y0, on the side g, up to y1
    wall: (texts, y0, g, y1) => { pinch(y0, g, 1, y1); const all = over(y0, g), more = over(y0, g, 1), ts = any(only(all, more)), tb = any(more), id = gx => `ear${gx}${g}`;
      p.lift(texts[0], [{ a: [-1, y0], b: [1, y0], deg: 90, where: mid(all) }, ...both(gx => [{ a: [-1, y0], b: [1, y0], deg: 90, free: true, name: id(gx), where: end(gx, all) }, { ...line(y0, g, 1, gx), deg: -180, free: true, where: end(gx, more) }])], true, S => lay(S, tb, ts));
      if (texts.length < 2) return;   // the corners stay where they are, flat against the wall
      const at = gx => [ts, tb].map(w => (x, y, X, Y) => X * gx > L && w(x, y, X, Y)); SIDES.forEach((gx, n) => p.lift(texts[1 + n], [{ on: id(gx), deg: 90 }], false, S => lay(S, ...at(gx)))); },
    // the same with the corners outside: they stand out sideways as two fins, which are then swung round and laid on the wall from the front,
    // or, with side, on the ends from the outside
    fins: (texts, y0, g, y1, side = false) => { pinch(y0, g, 1, y1); const all = over(y0, g), more = over(y0, g, 1), ts = any(only(all, more)), tb = any(more), id = gx => `fin${gx}${g}`;
      p.lift(texts[0], [{ a: [-1, y0], b: [1, y0], deg: 90, where: mid(all) }, ...both(gx => [{ a: [-1, y0], b: [1, y0], deg: -90, free: true, name: id(gx), where: end(gx, all) }, { ...line(y0, g, 1, gx), deg: 180, free: true, where: end(gx, more) }])], true, S => S.rest(tb, true));
      SIDES.forEach((gx, n) => p.lift(texts[1 + n], [{ on: id(gx), deg: side ? -90 : 180 }], false, S => { const q = [ts, tb].map(w => (x, y, X, Y) => X * gx > L && w(x, y, X, Y)), [s, b] = side ? q : [...q].reverse(); S.rest(s, false, b); S.rest(b, true); })); },
    // everything beyond the line y0, with the strips lying flat on it, is turned by deg; at 180 it comes to lie over the corners
    turn: (text, y0, g, deg) => { for (const f of p.faces.slice()) p._split(f, [-1, y0], [1, y0]); const all = over(y0, g), strips = any(all), m = mid(all); p.lift(text, [{ a: [-1, y0], b: [1, y0], deg, where: m }, ...SIDES.map(gx => ({ a: [-1, y0], b: [1, y0], deg: -deg, where: end(gx, all) }))], false, S => { if (deg === 180) { S.rest(strips); S.rest(m, true); } }); },
    // everything beyond the line y0 is bent further by deg; the pleat lies between the lines at 0 and deg / 2
    bend: (text, y0, g, deg, y1) => { const K = Math.tan(deg / 2 * rad); pinch(y0, g, K, y1); const all = over(y0, g), more = over(y0, g, K), v = any(only(all, more)), up = any(more);
      p.lift(text, [{ a: [-1, y0], b: [1, y0], deg, where: mid(all) }, ...both(gx => [{ a: [-1, y0], b: [1, y0], deg: 180, free: true, where: end(gx, all) }, { ...line(y0, g, K, gx), deg: -180, free: true, where: end(gx, more) }])], true, S => lay(S, v, up)); },
  };
};
const crease = (y, side) => [[-1, y], [1, y], [0, side * .99]], upright = (x, m) => [[x, -1], [x, 1], [m, 0]];

// f: half the width of the floor, as high as the walls and as wide as the strips that close the ends; r: the slope of the roof; o: how far
// it reaches over the walls; L: half the length
add('House', '#c8452f', '#f3ead8', p => {
  const o = .05, f = (1 - o) / (2 + 2 * Math.SQRT2), r = f * Math.SQRT2, L = .5, W = L + f, E = 2 * f, R = E + r;
  p.start('square');
  p.pre('Fold the square in half from side to side, press it and unfold it.', [upright(0, .99)]); p.pre('Fold it in half the other way and unfold it.', [crease(0, 1)]);
  for (const g of SIDES) p.sym(g > 0 ? 'Fold the two upper corners in.' : 'Fold the two lower corners in.', [-L, g * (R + r)], [-L - r, g * R], [-.99, g * .99]);
  p.turn('Turn it over.');
  p.fold('Fold a strip in on the right.', [W, -1], [W, 1], [.99, 0]); p.fold('Fold a strip in on the left.', [-W, -1], [-W, 1], [-.99, 0]);
  p.pre('Crease one side of the floor: fold the lower part up, press it and unfold it.', [crease(-f, -1)]); p.pre('Crease the other side of the floor.', [crease(f, 1)]);
  p.pre('Crease the top of the first wall.', [crease(-E, -1)]); p.pre('Crease the top of the second wall.', [crease(E, 1)]);
  p.pre('Crease the right end of the house.', [upright(L, W - .01)]); p.pre('Crease the left end.', [upright(-L, -W + .01)]);
  p.turn('Turn it over.');
  for (const g of SIDES) p.fold(g > 0 ? 'Fold the upper end back along the ridge. The coloured side is the outside of the roof.' : 'Fold the lower end back too.', [-1, g * R], [1, g * R], [0, g * .99]);
  const y = f + (f - o) / 2 + .005, win = (x, g) => [[x, g * y, .042, .045, '#ffffff', BOX], [x, g * y, .034, .037, '#5b7f95', BOX]];
  p.draw('Draw a door on the front wall.', [[0, -(f + .065), .04, .065, '#7a4a2c', BOX], [.024, -(f + .062), .006, .006, '#e9c46a']]); p.draw('Draw a window on each side of the door.', [...win(-.28, -1), ...win(.28, -1)]); p.draw('Draw three windows on the back wall.', [...win(-.28, 1), ...win(0, 1), ...win(.28, 1)]);
  p.turn('Turn it over again.');
  for (const g of SIDES) p.sym(g > 0 ? 'Fold the corners at the upper ridge down, so that each gable half gets a straight edge.' : 'Fold the corners at the lower ridge in the same way.', [-L, g * R], [-L - 1, g * (R - 1)], [-W + .003, g * (R - .003)]);
  const S = ends(p, L, (y, g) => y * g > R);
  S.strips('Stand the strip on the right upright.', [1]); S.strips('Stand the strip on the left upright.', [-1]);
  for (const g of SIDES) { const w = g > 0 ? 'first' : 'second'; S.wall([`Raise the ${w} wall together with its roof. The corners fold in and lie against it.`, 'Swing the corner on the right round, flat against the end.', 'Swing the corner on the left round.'], g * f, g, g * E);
    S.bend(g > 0 ? 'Bend the roof in. A small pleat at each end closes the gable.' : 'Bend the other half of the roof in, until both meet at the ridge.', g * E, g, 45, g * R); }
}, { up: 'white' });
/* ----- the treasure chest ----- */
// f: half the depth of the floor, h: height of the box, g: the lining of the front wall, t: one of the three faces of the lid, e: its rim
add('Treasure Chest', '#7b4a26', '#e9b93f', p => {
  const f = .25, e = .06, t = f * 2 * (Math.SQRT2 - 1), h = 1 - 3 * t - e, g = 1 - 2 * f - h, L = .5, W = L + h, n = .045, a = -2 * f, top = a - h, T = [h, h + t, h + 2 * t];
  p.start('square');
  p.pre('Fold the square in half from side to side, press it and unfold it.', [upright(0, .99)]); p.pre('Fold it in half the other way and unfold it. This will be the lower edge of the back.', [crease(0, 1)]);
  p.turn('Turn it over.');
  p.fold('Fold a narrow strip over along the upper edge. It becomes the golden rim of the lid.', [-1, 1 - e], [1, 1 - e], [0, .999]);
  p.turn('Turn it over again.');
  p.fold('Fold a narrow strip up along the lower edge.', [-1, n - 1], [1, n - 1], [0, -.999]);
  p.pre('Crease the lower edge of the front.', [crease(a, -1)]); p.pre('Crease the upper edge of the front.', [crease(top, -1)]);
  p.pre('Crease the hinge of the lid.', [[[-1, T[0]], [1, T[0]], [0, .93]]]); p.pre('Crease the lid once.', [[[-1, T[1]], [1, T[1]], [0, .93]]]); p.pre('Crease the lid a second time.', [[[-1, T[2]], [1, T[2]], [0, .93]]]);
  p.fold('Fold the right side in.', [W, -1], [W, 1], [.99, 0]); p.fold('Fold the left side in.', [-W, -1], [-W, 1], [-.99, 0]);
  p.pre('Crease the right end of the chest.', [upright(L, W - .01)]); p.pre('Crease the left end.', [upright(-L, -W + .01)]);
  p.sym('Fold the two upper corners in at a slant, so that they will not hide the gold inside the lid.', [-W, T[0] + .04], [-L - .035, 1 - e], [-W + .003, 1 - e - .003]);
  p.sym('Fold the two lower corners in.', [-W, top], [-W + g - n, n - 1], [-W + .003, n - 1 + .003]);
  p.turn('Turn it over.');
  const y = (a + top) / 2;
  p.draw('Draw two iron bands around the chest.', SIDES.map(g => [g * .25, 0, .024, .999, '#2f2b2a', BOX]));
  p.draw('Draw the lock.', [[0, top + .075, .05, .06, '#e9b93f', BOX], [0, top + .066, .014, .014, '#2f2b2a'], [0, top + .088, .006, .022, '#2f2b2a', BOX]]);
  p.turn('Turn it over again.');
  p.draw('Draw a few coins on the floor.', [[-.24, -.2], [-.13, -.36], [-.03, -.17], [.07, -.33], [.17, -.15], [.28, -.3], [-.3, -.4]].map(([x, y]) => [x, y, .04, .04, '#fbe08a']));
  const S = ends(p, L);
  S.strips('Stand the right end upright.', [1]); S.strips('Stand the left end upright.', [-1]);
  S.wall(['Raise the back together with the lid. The corners fold in and lie against it.'], 0, 1, T[0]);
  S.turn('Open the lid: bend it back a little at the hinge.', T[0], 1, -25); S.turn('Bend the lid forward at its first crease.', T[1], 1, 45); S.turn('Bend it forward at the second crease, so that it is arched.', T[2], 1, 45);
  S.wall(['Raise the front in the same way.'], a, -1, top);
  S.turn('Fold the upper part of the front down inside, over the corners. This locks them.', top, -1, 180);
}, { up: 'white' });
/* ----- the longship ----- */
// D: half the diagonal of the sheet, H: half the width of the strip it is folded to, gw: height of its edge. The bottom is a rhombus, 2 l long
// and 2 w wide; the sides lean out by 90 - lean degrees. eta and kap are the angles by which bow and ribs close when the hull opens.
add('Viking Longship', '#8b5a2f', '#e3c89a', p => {
  const D = Math.SQRT2, q = Math.tan(22.5 * rad), l = .45 * D, w = .15 * D, gw = .27 * D, H = q * D, lean = 79 * rad, del = Math.atan(w / l), up = Math.atan(Math.tan(lean) * Math.sin(del)), eta = Math.acos(Math.cos(del) * Math.cos(up)) - del, rib = Math.atan(Math.tan(lean) * Math.cos(del)), kap = del - Math.asin(Math.sin(del) * Math.cos(rib));
  const ey = l + (D - l) * q / (Math.tan(eta) + q), bend = 74, x0 = .59 * D, dir = (a, o, r = 1) => [o[0] + r * Math.cos(a * rad), o[1] + r * Math.sin(a * rad)], flip = (g, P) => P.map(([x, y]) => [g * x, y]);
  p.start([[0, -D], [D, 0], [0, D], [-D, 0]]);
  p.pre('Fold the square in half corner to corner, press it and unfold it. This line will be the keel.', [[[-D, 0], [D, 0], [0, -D + .02]]]); p.pre('Fold it in half the other way and unfold it.', [[[0, -D], [0, D], [-D + .02, 0]]]);
  const say = { 11: 'Fold the upper right edge to the middle line.', '1-1': 'Fold the lower right edge to the middle line.', '-11': 'Fold the upper left edge to the middle line.', '-1-1': 'Fold the lower left edge to the middle line as well.' };
  for (const g of SIDES) for (const s of SIDES) p.fold(say[`${g}${s}`], [g * D, 0], [0, s * H], [-g * .02, s * (g > 0 ? D - .06 : .5 * D)]);
  p.turn('Turn it over.');
  const mid = (H + gw) / 2, r = .031 * D, row = gw - (H - gw) / 2 - r - .006, at = [.09, .185, .28].map(x => x * D), tints = ['#c8402f', '#f0c24b', '#2f6f8f'];
  for (const s of SIDES) p.fold(s > 0 ? 'Fold the upper corner in.' : 'Fold the lower corner in.', [-1, s * mid], [1, s * mid], [0, s * (H - .01)]);
  for (const s of SIDES) p.fold(s > 0 ? 'Fold it over once more. This is the rail of the ship.' : 'Fold the lower one over once more too.', [-1, s * gw], [1, s * gw], [0, s * (mid - .005)]);
  const all = fn => SIDES.flatMap(s => SIDES.flatMap(g => at.map((x, n) => fn(g * x, s * row, n))));
  p.draw('Draw a row of round shields below both rails.', all((x, y, n) => [x, y, r, r, tints[n]])); p.draw('Give every shield its iron boss.', all((x, y) => [x, y, .013, .013, '#2f2b2a']));
  p.turn('Turn it over again.');
  p.fold('Fold the lower half up along the keel.', [-D, 0], [D, 0], [0, -.1]);
  for (const g of SIDES) p.pre(g > 0 ? 'Fold the right end up where the bow begins, press it and unfold it.' : 'Do the same with the left end.', [[[g * l, 0], [g * (l + Math.cos(eta)), Math.sin(eta)], [g * (D - .02), .003]]]);
  // the paper in front of the two bow lines, remembered on the sheet before its points are folded further
  const tips = p.faces.map(f => [f.poly, ap(f.M[p.k], cen(f.poly))]).filter(([, [X, Y]]) => A(X) > l && Y < (A(X) - l) * Math.tan(eta)).map(([P]) => P), bow = (x, y) => tips.some(P => inside(P, [x, y]));
  // neck and head, stern and its tip: each point is turned up between its own two layers
  const point = (texts, g, a, b, m, out) => { const L = flip(g, [a, b, m]); p.pre(texts[0], [[...L, p._at(L[2]).length]]); p.rev(texts[1], [...L, 1], out); };
  const x1 = .56 * D, post = [x1, 0], lift = 95, h2 = .31 * D, neck = [x0, 0], hd = .21 * D, tip = dir(bend, neck, D - x0), chin = dir(bend, neck, hd), hdDir = -26, beyond = (P, Q, k) => [Q[0] + (P[0] - Q[0]) * k, Q[1] + (P[1] - Q[1]) * k];
  point(['Crease the neck: fold the point on the right up, press it and unfold it.', 'Open the point a little and turn it up between its own two layers. This is the neck of the dragon.'], 1, neck, dir(bend / 2, neck), [D - .02, .003]);
  point(['Crease the stern: fold the point on the left up in the same way and unfold it.', 'Turn it up between its two layers too.'], -1, post, dir(lift / 2, post), [D - .02, .003]);
  const off = dir(bend - 90, [0, 0], .004), inner = P => [P[0] + off[0], P[1] + off[1]];
  point(['Crease the head: fold the end of the neck forward, press it and unfold it.', 'Turn the end of the neck forward between its layers: the head.'], 1, chin, dir((bend + hdDir) / 2, chin), inner(beyond(tip, chin, .9)));
  const ax = dir(hdDir, [0, 0]), long = D - x0 - hd, snout = dir(hdDir, chin, long * .62);
  p.pre('Crease the snout: fold the tip of the head back and unfold it.', [[snout, [snout[0] - ax[1], snout[1] + ax[0]], dir(hdDir, chin, long * .93), p._at(dir(hdDir, chin, long * .93)).length]]);
  p.rev('Tuck the tip of the head in: the snout.', [snout, [snout[0] - ax[1], snout[1] + ax[0]], dir(hdDir, chin, long * .93), 1]);
  const eye = dir(hdDir + 9, chin, long * .22);
  p.draw('Draw an eye on both sides of the head.', [[...eye, .011, .011, '#f6e7b8'], [...eye, .011, .011, '#f6e7b8', { back: true }]]);
  const top = dir(lift, post, h2), c1 = 184, c2 = 256, rest = D - x1 - h2, knee = dir(c1, top, rest * .5), tail = dir(c1, top, rest * .95);
  point(['Crease the stern post: fold its end inward and unfold it.', 'Open the end and wrap it around the post, towards the ship.'], -1, top, dir((lift + c1) / 2, top), dir(lift, post, h2 + rest * .95), true);
  point(['Crease the last bit once more: fold it down and unfold it.', 'Turn it down between its own two layers. The stern now curls over the ship.'], -1, knee, dir((c1 + c2) / 2, knee), tail);
  if (globalThis.FLAT) return;
  // the ship is flat and closed; now the front half swings down, the bottom opens flat and the sides stay up
  const north = y => y > 0, lines = g => ({ low: [[g * l, 0], [0, w]], root: [[g * l, 0], [g * (l + Math.cos(eta)), Math.sin(eta)]], rib: [[0, w], [g * Math.sin(kap), w + Math.cos(kap)]] });
  const side = (X, Y, x, y) => bow(x, y) || Y > w * (1 - A(X) / l), beam = (X, Y) => A(X) < (Y - w) * Math.tan(kap);
  const cut = (a, b, ok) => { for (const f of p.faces.slice()) if (!bow(...cen(f.poly)) && ok(...ap(f.M[p.k], cen(f.poly)))) p._split(f, a, b); };
  cut([0, -1], [0, 1], () => true); for (const g of SIDES) { const L = lines(g); cut(...L.low, X => X * g > 0); cut(...L.rib, (X, Y) => X * g > 0 && Y > w * (1 - A(X) / l)); }
  const n = [Math.sin(del) * Math.sin(lean), Math.cos(del) * Math.sin(lean)], phi = lean / rad, rho = Math.acos(n[1]) / rad, sig = 90 + Math.asin(n[0]) / rad, half = (N, fn) => (x, y, X, Y) => north(y) === N && fn(X, Y, x, y), both = [true, false];
  const fin = (X, Y, x, y) => side(X, Y, x, y) && !bow(x, y) && beam(X, Y);   // the pleats amidships: their two halves lie against each other
  const each = fn => both.flatMap(N => SIDES.map(g => fn(N, N ? 1 : -1, g)));
  p.lift('Open the ship: pull the two sides apart until the bottom lies flat.', [{ a: [-1, 0], b: [1, 0], deg: 180, where: half(false, () => true) },
    ...each((N, u, g) => ({ a: lines(g).low[0], b: lines(g).low[1], deg: u * phi, free: true, where: half(N, (X, Y, x, y) => X * g > 0 && side(X, Y, x, y)) })),
    ...each((N, u, g) => ({ a: lines(g).root[0], b: lines(g).root[1], deg: -u * rho, free: true, m: [g * (l + .1), 0], where: half(N, (X, Y, x, y) => X * g > 0 && bow(x, y)) })),
    ...each((N, u, g) => ({ a: lines(g).rib[0], b: lines(g).rib[1], deg: u * sig, free: true, where: half(N, (X, Y, x, y) => X * g > 0 && fin(X, Y, x, y)) }))], true, S => {
      for (const N of both) { const w = half(N, fin), [lo, hi] = S.span(w); S.move(w, N ? .5 - lo : -.5 - hi); } });
}, { up: 'white' });
/* ----- the camper van ----- */
// a: length, h: height, b: height of the belt line, lean: how far the windscreen leans back, L: half the width, s: width of the strips that
// close the sides, v: size of the bevel between back and roof. The front is at -y. Sheet and floor share their middle in x; in y the longer way round goes over the back and the roof.
add('Camper Van', '#2a9d96', '#f5ecd7', p => {
  const h = .332, b = .172, s = .168, L = .175, W = L + s, lean = 28, t = .04, v = .055, a = 1 - t - (h + b + (h - b) * (1 - Math.sin(lean * rad)) / Math.cos(lean * rad)) / 2 + v * (1 - Math.SQRT1_2), up = (h - b) / Math.cos(lean * rad), roof = a - (h - b) * Math.tan(lean * rad) - v, F = a / 2, B1 = F + b, B2 = B1 + up, R0 = F + h - v, R1 = R0 + v * Math.SQRT2, R2 = R1 + roof, low = R2 + t - 2, M = (R2 + low) / 2;
  const sides = [[-1, 0], [1, 0]], line = y => [[-1, y], [1, y], [0, y > M ? R2 + t - .01 : low + .01]];
  p.start([[-1, low], [1, low], [1, low + 2], [-1, low + 2]]);
  p.pre('Fold the square in half from side to side, press it and unfold it.', [upright(0, .99)]);
  p.pre('Crease the front edge of the floor: fold the lower part up, press it and unfold it.', [line(-F)]); p.pre('Crease the back edge of the floor.', [line(F)]);
  p.pre('Crease the belt line, where the windscreen begins.', [line(-B1)]); p.pre('Crease the upper edge of the windscreen.', [line(-B2)]); p.pre('Crease the upper edge of the back.', [line(R0)]); p.pre('Crease the back edge of the roof, a little further up.', [line(R1)]);
  const e = (1 + W) / 2; for (const g of [1, -1]) p.fold(g > 0 ? 'Fold a strip in on the right.' : 'Fold a strip in on the left.', [g * e, -2], [g * e, 2], [g * .99, 0]);
  for (const g of [1, -1]) p.fold(g > 0 ? 'Fold it in once more: this is the height of the sides.' : 'Fold the left side in once more too.', [g * W, -2], [g * W, 2], [g * (e - .005), 0]);
  p.fold('Fold the lower end in along the upper edge of the windscreen.', ...line(-B2)); p.fold('Fold the upper end in as well: the front edge of the roof.', ...line(R2));
  p.sym('Fold its two corners in, so that the roof can slide into place later.', [-L, R2], [-L - 1, R2 - .58], [-W + .003, R2 - .003]);
  p.pre('Crease the right side of the floor.', [upright(L, W - .01)]); p.pre('Crease the left side.', [upright(-L, -W + .01)]);
  p.turn('Turn it over. This side will be the outside.');
  const two = fn => SIDES.flatMap(fn), glass = '#4c6b7d', cream = '#f7f0df', m1 = (B1 + B2) / 2, up1 = (F + b + R2) / 2 + .1, box = (x, y, rx, ry, c) => [x, y, rx, ry, c, BOX];
  p.draw('Paint everything above the belt line cream.', [box(0, -(B1 + .15), 1, .15, cream), box(0, up1, 1, (R2 - F - b) / 2 + .1, cream)]);
  p.draw('Draw the windscreen, the windows of the cab and the rear window.', [...two(g => [box(g * .081, -m1 - .004, .072, .06, glass)]), ...two(g => [box(g * (L + .07), -m1 - .016, .045, .054, glass)]), box(0, F + .225, .13, .04, glass)]);
  p.draw('Draw three windows on each side.', two(g => [box(g * (L + .1), F + .235, .05, .042, glass), box(g * (L + .092), R1 + .185, .055, .042, glass), box(g * (L + .092), R1 + .335, .055, .042, glass)]));
  p.draw('Draw the wheels.', two(g => two(k => [[g * (L + .058), k * .2, .058, .058, '#2b2a2c'], [g * (L + .058), k * .2, .029, .029, '#e8e4da']])));
  p.draw('Draw the lights and the bumpers.', [...two(g => [[g * .118, -F - .1, .03, .03, '#fff6d0'], box(g * .15, F + .095, .013, .028, '#c8402f')]), box(0, -F - .03, .17, .014, '#e8e4da'), box(0, F + .03, .17, .014, '#e8e4da')]);
  p.turn('Turn it over again.');
  const S = ends(p, L, (y, g) => g > 0 ? y > R2 : y < -B2);
  S.strips('Stand the strip on the right upright. It is the outside of the van.', [1]); S.strips('Stand the strip on the left upright.', [-1]);
  S.wall(['Raise the front. Its corners fold in and lie against it.', 'Swing the corner on the right round, flat against the side.', 'Swing the corner on the left round.'], -F, -1, -B1);
  S.bend('Lean the windscreen back. A small pleat on each side takes up the spare paper.', -B1, -1, lean, -B2);
  S.wall(['Raise the back in the same way.', 'Swing its corner on the right round.', 'Swing its corner on the left round.'], F, 1, R0);
  S.bend('Bend the upper edge of the back in.', R0, 1, 45, R1); S.bend('Fold the roof down until it meets the windscreen, and the van is closed.', R1, 1, 45, R2);
}, { up: 'white' });
/* ----- the wing chair ----- */
// The strips beside the floor stand up as armrests, the ones beside the back as wings. Front, seat and backrest are one long flap that is
// turned in between them. d: depth of the seat, t: how far the backrest leans, h: height of the seat, b: of the backrest above it; L: half
// the width; e: height of the armrests at the front, k: how steeply they rise towards the back (the two sides
// must not overlap at the lower end of the sheet, or they would not lie flat; e - k h must be less than h and L, for the corners at the front). The front is at -y.
add('Wing Chair', '#8d2f3a', '#a14a54', p => {
  const d = .355, t = .09, h = .24, b = .325, L = .24, e = .285, k = .195, F = (d + t) / 2, H = h + b, r = Math.hypot(b, t), tilt = Math.atan(t / b) / rad, Y1 = -F - h, Y2 = Y1 - d, Y3 = Y2 - r, T = F + H, m = (2 - (T - Y3)) / 2, lo = Y3 - m, hi = T + m;
  const at = y => L + e + k * (y + F), line = y => [[-1, y], [1, y], [0, y > 0 ? hi - .01 : lo + .01]];
  p.start([[-1, lo], [1, lo], [1, hi], [-1, hi]]);
  p.pre('Fold the square in half from side to side, press it and unfold it.', [[[0, -3], [0, 3], [.99, 0]]]); p.pre('Fold it in half the other way and unfold it.', [[[-1, lo + 1], [1, lo + 1], [0, hi - .01]]]);
  // each side is folded in twice, so that it ends in a slanting edge: first the raw edge comes to lie on that line, then the fold follows it
  const cross = (1 - L - e) / k - F, half = Math.atan(k) / 2, fold1 = g => [[g, cross], [g * (1 - Math.sin(half)), cross - Math.cos(half)], [g * .99, lo + .02]], fold2 = g => [[g * at(lo), lo], [g * at(hi), hi], [g * (at(-F) + .01), -F]];
  for (const g of [1, -1]) p.fold(g > 0 ? 'Fold the right side in at a slant.' : 'Fold the left side in at the same slant.', ...fold1(g));
  for (const g of [1, -1]) p.fold(g > 0 ? 'Fold the right side in once more along its raw edge.' : 'Fold the left side in once more too.', ...fold2(g));
  p.pre('Crease the front edge of the floor: fold the lower part up, press it and unfold it.', [line(-F)]); p.pre('Crease the front edge of the seat.', [line(Y1)]); p.pre('Crease the line between seat and backrest.', [line(Y2)]); p.pre('Crease the back edge of the floor.', [line(F)]);
  p.fold('Fold the lower end in: the upper edge of the backrest.', [-1, Y3], [1, Y3], [0, lo + .01]); p.fold('Fold the upper end in: the upper edge of the back.', [-1, T], [1, T], [0, hi - .01]);
  // the wings start on the armrests and get narrower towards the top
  const z = (e + k * 2 * F) / (1 + k), slant = g => [[g * (L + z), F + z], [g * (L + .1), T], [g * (at(T) - .01), T - .01]];
  for (const g of [1, -1]) p.fold(g > 0 ? 'Fold the upper right corner in: the edge of the first wing.' : 'Fold the upper left corner in: the other wing.', ...slant(g));
  p.pre('Crease the right side of the floor.', [upright(L, at(0) - .01)]); p.pre('Crease the left side.', [upright(-L, -at(0) + .01)]);
  p.turn('Turn it over. This side will be the outside.');
  const Q = (Y2 + Y3) / 2, dot = (x, y) => [x, y, .011, .011, '#e2b65b'];
  p.draw('Draw the buttons on the backrest.', [...[-.11, 0, .11].map(x => dot(x, Q - .085)), ...[-.055, .055].map(x => dot(x, Q - .02)), dot(0, Q + .045)]);
  p.draw('Draw a row of brass nails along the front of each armrest.', SIDES.flatMap(g => [.06, .11, .16, .21].map(x => [g * (L + x), -F - .018, .007, .007, '#e2b65b'])));
  p.turn('Turn it over again.');
  const S = ends(p, L, (y, g) => g > 0 ? y > T : y < Y3);
  S.strips('Stand the strip on the right upright: the first armrest.', [1]); S.strips('Stand the strip on the left upright: the other armrest.', [-1]);
  p.pose('Turn it round, so that the back comes to the front.', 0, 0, 210);
  S.fins(['Raise the back. Its corners stand out as two fins.', 'Swing one of the fins round and lay it on the armrest: the first wing.', 'Swing the other fin round as well: the second wing.'], F, 1, T, true);
  p.pose('Turn it round again.', 0, 0, 150);
  S.fins(['Raise the front in the same way.', 'Swing this fin round to the other side and lay it on the front: the face of the armrest.', 'Do the same with the fin on the left.'], -F, -1, Y1);
  const part = (y0, deg, name) => { for (const f of p.faces.slice()) p._split(f, [-3, y0], [3, y0]); const on = (x, y, X, Y) => Y < y0 || y < Y3; return [0, 1, -1].map(g => ({ a: [-1, y0], b: [1, y0], deg: g ? -deg : deg, name: name + g, where: (x, y, X, Y) => (g ? X * g > L : A(X) < L) && on(x, y, X, Y) })); };
  p.lift('Bend the backrest forward.', [...part(Y1, 0, 'seat'), ...part(Y2, tilt - 90, 'rest')]);
  p.lift('Swing the seat down between the armrests, until the backrest leans against the back.', [0, 1, -1].map(g => ({ on: 'seat' + g, deg: g ? -90 : 90 })));
}, { up: 'white' });
export default list;
