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
const bend = (c, a, b) => { const u = t(a), v = t(b); return [c, [c[0] + u[0] + v[0], c[1] + u[1] + v[1]]]; };
const eyes = (x, y, r = .045, c) => [[-x, y, r, r * 1.15, c], [x, y, r, r * 1.15, c]];

// a point just inside the tip of a spike: pivot c, length L, direction a; s = +1 if the paper lies left of it
const tipAt = (c, L, a, s) => { const u = t(a); return [c[0] + u[0] * (L - .05) - u[1] * .004 * s, c[1] + u[1] * (L - .05) + u[0] * .004 * s]; };

/* ----- shared openings ----- */
const triDown = p => p.start('diamond').fold('Fold the top corner down to the bottom corner.', [-1, 0], [1, 0], [0, .5]);
const triUp = p => p.start('diamond').fold('Fold the bottom corner up to the top corner.', [-1, 0], [1, 0], [0, -.5]);
const kite = p => p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).sym('Fold both lower edges in to the centre crease.', [0, -1], [-Q2, Q1], [-.9, 0]);
const kiteDown = p => p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).sym('Fold both upper edges in to the centre crease.', [0, 1], [-Q2, -Q1], [-.9, 0]);
const water = p => p.start('square').back('Fold the top half behind.', [-1, 0], [1, 0], [0, .5]).rev('Push the top corners down inside, between the layers.', [[[0, 0], [-1, -1], [-.9, -.05]], [[0, 0], [1, -1], [.9, -.05]]]);
const prelim = p => p.start('diamond').back('Fold the top corner behind to the bottom.', [-1, 0], [1, 0], [0, .5]).rev('Push the two side corners down inside, between the layers.', [[[0, 0], [-.5, -.5], [-.9, -.02]], [[0, 0], [.5, -.5], [.9, -.02]]]);
const H = -1 + Math.SQRT1_2, bird = p => prelim(p)
  .rev('Tuck the two front side corners inside along the kite lines.', [[[0, -1], [H, H], [-.45, -.5]], [[0, -1], [-H, H], [.45, -.5]]])
  .rev('Do the same with the two side corners at the back.', [[[0, -1], [H, H], [-.45, -.5], 1, { back: true }], [[0, -1], [-H, H], [.45, -.5], 1, { back: true }]])
  .fold('Lift the front point up as far as it goes.', [-1, H], [1, H], [0, -.9], 1)
  .back('Lift the back point up behind in the same way.', [-1, H], [1, H], [0, -.9], 1);
const halfSide = (p, txt = 'Fold in half along the centre and turn it on its side.') => p.fold('Fold in half along the centre line.', [0, 1], [0, -1], [-.3, .3]).rot('Turn it on its side.', 90);

/* ----- classic bases ----- */
const B = 'Classic Bases';
add('Kite Base', B, SKY, kite);
add('Blintz Base', B, GOLD, p => p.start('square').sym('Fold the top corners to the centre.', [-1, 0], [0, 1], [-.9, .9]).sym('Fold the bottom corners to the centre.', [-1, 0], [0, -1], [-.9, -.9]));
add('Double Blintz', B, RED, p => p.start('square').sym('Fold the top corners to the centre.', [-1, 0], [0, 1], [-.9, .9]).sym('Fold the bottom corners to the centre.', [-1, 0], [0, -1], [-.9, -.9])
  .folds('Fold the new top and bottom corners to the centre.', [[[-1, .5], [1, .5], [0, .9]], [[-1, -.5], [1, -.5], [0, -.9]]]).sym('Fold the side corners to the centre.', [-.5, -1], [-.5, 1], [-.9, 0]));
add('Waterbomb Base', B, PINK, water, { up: 'color' }); add('Preliminary Base', B, VIO, prelim, { up: 'color' }); add('Bird Base', B, RED, bird, { level: 'Medium', up: 'color' });
add('Cupboard Base', B, LEAF, p => p.start('square').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]).sym('Fold both edges in to the centre crease.', [-.5, -1], [-.5, 1], [-.9, 0]));
add('Book Base', B, SKY, p => p.start('square').fold('Fold the left edge across to the right edge.', [0, -1], [0, 1], [-.5, 0]));
add('Pleat Base', B, GOLD, p => { p.start('square'); [.6, .2, -.2, -.6].forEach((y, i) => p.fold(i ? 'Fold over again, the same width.' : 'Fold the top edge down one band.', [-1, y], [1, y], [0, y + .05], 0, { back: i % 2 === 1 })); });
add('Diamond Base', B, VIO, p => kite(p).sym('Fold both upper edges in to the centre as well.', [0, 1], [-Q1, 0], [-.5, .45]));

/* ----- birds ----- */
const A = 'Birds';
const crane = (p, o = {}) => { bird(p);
  const n = o.neck || 118, s = o.tail || 62, y = o.y || -.42;
  p.rev(o.text || 'Fold the two lower points up inside to make the neck and tail.', [[...bend([0, y], 270, n), [-.012, -.96]], [...bend([0, o.yt || y], 270, s), [.012, -.96]]]);
  const c = [t(n)[0] * (1 + y) * .68, y + t(n)[1] * (1 + y) * .68], tip = tipAt([0, y], 1 + y, n, 1);
  p.rev('Fold the tip of the neck down inside to make the head.', [[...bend(c, n, o.head || 215), tip]]);
  p.lift('Fold both wings down and out.', [{ a: [-1, H], b: [1, H], m: [0, .3], n: 1, deg: o.wing || 80 }, { a: [-1, H], b: [1, H], m: [0, .3], n: 1, deg: o.wing || 80, back: true }]);
  p.pose('Stand it up.', 90, 0, 0); };
add('Crane', A, RED, p => crane(p), { level: 'Advanced', view: [38, 24], up: 'color' });
add('Flapping Bird', A, SKY, p => crane(p, { neck: 140, tail: 25, wing: 50, head: 235, text: 'Pull the two lower points out to the sides, folding them up inside.' }), { level: 'Advanced', view: [38, 24], up: 'color' });
add('Standing Crane', A, VIO, p => crane(p, { neck: 108, tail: 40, wing: 25, y: -.36 }), { level: 'Advanced', view: [38, 20], up: 'color' });
// Birds from the kite base, folded in half with the sharp point as the neck.
const kb = (name, color, o) => add(name, A, color, p => { kite(p);
  if (o.slim) { p.turn(); p.sym('Fold the long edges in to the centre again.', [0, -1], [-Q3, 0], [-.5, .4]); p.turn('Turn back over.'); }
  if (o.blunt) p.fold('Fold the top corner down.', [-1, 1 - o.blunt], [1, 1 - o.blunt], [0, .99]);
  halfSide(p); const [x, n] = o.neck, L = 1 - x;
  p.rev('Fold the point up inside to make the neck.', [[...bend([x, 0], 0, n), [.97, .004]]]);
  if (o.head) { const [f, h] = o.head, c = [x + t(n)[0] * L * f, t(n)[1] * L * f], q = tipAt([x, 0], L, n, -1); p.rev('Fold the tip forward to make the head.', [[...bend(c, n, h), q]]);
    if (o.beak) { const r = L * (1 - f), e = [c[0] + t(h)[0] * r * o.beak, c[1] + t(h)[1] * r * o.beak], z = tipAt(c, r, h, 1); p.back('Tuck the tip of the beak back.', ...ray(e, h + 90), z); } }
  if (o.tail) { const [u, a] = o.tail, top = 1 - (o.blunt || 0); p.rev('Fold the back point up inside to make the tail.', [[...bend([-u, 0], 180, a), [-top + .03, .01]]]); }
  if (o.wing) p.lift('Open the sides a little so it can stand.', [{ a: [-1, 0], b: [1, 0], m: [o.wx ?? -.4, .3], n: 1, deg: o.wing, back: false }]);
  p.pose('Stand it up.', 90); }, { level: 'Medium', view: [22, 14] });
kb('Swan', '#5aa7dd', { slim: true, neck: [.05, 112], head: [.72, -25], tail: [.75, 140] });
kb('Duck', GOLD, { neck: [.18, 98], head: [.58, -12], tail: [.72, 128] });
kb('Goose', COAL, { neck: [-.02, 108], head: [.72, -14], tail: [.8, 150] });
kb('Heron', SKY, { slim: true, neck: [-.1, 82], head: [.7, -35] });
kb('Pelican', PINK, { neck: [0, 100], head: [.45, -35], tail: [.8, 150] });
kb('Hen', RED, { neck: [.2, 82], head: [.66, -20], tail: [.35, 100] });
kb('Peacock', '#2f9c95', { neck: [.35, 95], head: [.62, -15], tail: [.12, 118] });
kb('Sparrow', '#b5793c', { blunt: .35, neck: [.3, 78], head: [.6, -18] });
kb('Crow', COAL, { blunt: .2, neck: [.18, 70], head: [.5, -24] });
kb('Wagtail', VIO, { slim: true, neck: [.25, 78], head: [.6, -18], tail: [.25, 140] });
kb('Turkey', '#b5523c', { neck: [.3, 78], head: [.6, -50], tail: [.05, 96] });
add('Penguin', A, COAL, p => { p.start('diamond').fold('Fold the bottom corner up a little for the feet.', [-1, -.62], [1, -.62], [0, -.95]); p.sym('Fold the side corners in to make wings.', [0, 1.05], [-.5, -.62], [-.9, 0]); p.fold('Fold the top corner down for the head.', [-1, .62], [1, .62], [0, .97]); p.draw('Draw two eyes.', [[-.1, .52, .022], [.1, .52, .022]]); });
add('Owl', A, '#b5793c', p => { p.start('square').sym('Fold the two sides in to the centre.', [-.5, -1], [-.5, 1], [-.9, 0]).fold('Fold the top down to make the face.', [-1, .45], [1, .45], [0, .9]).sym('Fold the bottom corners behind.', [-.5, -.7], [-.2, -1], [-.45, -.97], 0, { back: true }).sym('Fold the top corners up into ear tufts.', [-.5, .12], [-.2, .45], [-.48, .42], 0, { back: true }).draw('Draw two big eyes and a beak.', [[-.17, .22, .12, .12, '#fff'], [.17, .22, .12, .12, '#fff'], [0, .06, .04, .08, GOLD]]); });
add('Chick', A, GOLD, p => { p.start('diamond').back('Fold the top corner behind.', [-1, .55], [1, .55], [0, .9]).back('Fold the bottom corner behind.', [-1, -.55], [1, -.55], [0, -.9]).symBack('Fold the side corners behind.', [-.6, -1], [-.6, 1], [-.9, 0]).draw('Draw the eyes and beak.', [...eyes(.2, .15), [0, -.02, .09, .06, '#e8703a']]); }, { up: 'color' });

/* ----- animals ----- */
const N = 'Animals';
// Round-ish face from a square: ears pleated out behind the top corners, chin corners tucked behind.
const face = (name, color, { cut = .7, s = .36, chin = .45, top = 0, extra = [], draw, ears = true, up = 'color' }) => add(name, N, color, p => { p.start('square');
  if (top) p.back('Fold the top edge behind.', [-1, 1 - top], [1, 1 - top], [0, .99]);
  const h = 1 - top; p.symBack('Fold the top corners behind.', [-1, h - cut], [-1 + cut, h], [-.98, h - .02]);
  if (ears) { const q = [-1 + cut - s, h - cut + s]; p.symBack('Fold the tips back out so the ears show.', [q[0] - 1, q[1] - 1], [q[0] + 1, q[1] + 1], [-1 + cut - .02, h - cut + .02], 1); }
  if (chin) p.symBack('Fold the bottom corners behind.', [-1, -1 + chin], [-1 + chin, -1], [-.98, -.98]);
  for (const e of extra) p[e[0]](...e.slice(1));
  p.draw('Draw the face.', draw); }, { up });
const K = '#1d2430';
face('Bear', '#b5793c', { cut: .75, s: .3, draw: [...eyes(.3, .15, .07), [0, -.25, .3, .24, '#f0d9b5'], [0, -.14, .11, .08, K]] });
face('Panda', '#f7f5ef', { cut: .75, s: .3, up: 'x', draw: [[-.32, .12, .17, .2, K], [.32, .12, .17, .2, K], [-.3, .14, .05, .05, '#fff'], [.3, .14, .05, .05, '#fff'], [0, -.22, .12, .08, K]] });
face('Koala', '#8d99a6', { cut: .95, s: .42, draw: [...eyes(.32, .1, .06), [0, -.18, .13, .24, K]] });
face('Mouse', '#9aa3ad', { cut: 1, s: .4, chin: .75, draw: [...eyes(.25, 0, .06), [0, -.55, .08, .07, PINK]] });
face('Pig', PINK, { cut: .6, s: .25, draw: [...eyes(.4, .25, .06), [0, -.2, .3, .22, '#c94f80'], [-.1, -.2, .05, .09, K], [.1, -.2, .05, .09, K]] });
face('Lion', GOLD, { cut: .5, s: .2, chin: .5, draw: [...eyes(.28, .18, .06), [0, -.12, .12, .08, '#8a4b1e'], [0, -.42, .16, .03, '#8a4b1e']] });
face('Hippo', VIO, { cut: .45, s: .18, chin: .3, draw: [...eyes(.35, .45, .07), [-.35, -.4, .09, .07, K], [.35, -.4, .09, .07, K]] });
face('Monkey', '#a0622d', { cut: .8, s: .28, draw: [[0, -.2, .55, .42, '#f0d0a5'], ...eyes(.22, .1, .07), [0, -.15, .1, .05, K]] });
face('Seal', '#6f7f8e', { cut: .8, ears: false, chin: .6, draw: [...eyes(.35, .1, .09), [0, -.15, .12, .08, K]] });
face('Robot', SKY, { cut: .25, ears: false, chin: .2, draw: [[-.35, .25, .18, .18, '#fff'], [.35, .25, .18, .18, '#fff'], ...eyes(.35, .25, .08), [0, -.4, .4, .06, K]] });
add('Dog', N, '#b5793c', p => triDown(p).sym('Fold the two corners down for ears.', [-.4, 0], [-.7, -.3], [-.97, -.01]).fold('Fold the bottom tip up for the nose.', [-1, -.78], [1, -.78], [0, -.97]).draw('Draw the eyes and nose.', [...eyes(.2, -.28), [0, -.64, .08, .05]]));
add('Puppy', N, GOLD, p => triDown(p).sym('Fold the corners down into floppy ears.', [-.3, 0], [-.72, -.28], [-.97, -.01]).back('Fold the bottom tip behind.', [-1, -.75], [1, -.75], [0, -.97]).draw('Draw the eyes and nose.', [...eyes(.17, -.3), [0, -.62, .1, .07]]));
add('Cat', N, COAL, p => triUp(p).fold('Fold the top point down to the bottom edge.', [-1, .5], [1, .5], [0, .97]).sym('Fold the side corners up for ears.', [-.3, 0], [-.696, .304], [-.95, .01]).turn('Turn over to see the face.').draw('Draw the face.', [...eyes(.2, .26, .05, GOLD), ...eyes(.2, .26, .02), [0, .14, .04, .03, PINK]]));
add('Fox', N, '#ea6a2a', p => triUp(p).sym('Fold the side corners up past the top point.', [0, 0], [-.6, .4], [-.97, .01]).turn('Turn over.').back('Fold the top point behind.', [-1, .56], [1, .56], [0, .97], 2).draw('Draw the cheeks, eyes and nose.', [[-.2, .24, .1, .07, '#fff'], [.2, .24, .1, .07, '#fff'], ...eyes(.2, .42, .04), [0, .07, .055, .045]]));
add('Wolf', N, '#7c8794', p => triUp(p).sym('Fold the side corners up into tall ears.', [-.14, 0], [-.6, .4], [-.97, .01]).turn('Turn over.').back('Fold the top point behind.', [-1, .5], [1, .5], [0, .97], 2).draw('Draw the eyes and nose.', [...eyes(.2, .33, .035, GOLD), [0, .05, .08, .045]]));
add('Rabbit', N, PINK, p => triUp(p).fold('Fold the bottom edge up in a band.', [-1, .13], [1, .13], [0, .05]).sym('Fold the sides up into long ears.', [-.05, .13], [-.45, .5], [-.84, .16]).turn('Turn over.').back('Fold the top point behind.', [-1, .56], [1, .56], [0, .97], 2).draw('Draw the face.', [...eyes(.13, .38, .035), [0, .25, .04, .03]]));
add('Cow', N, '#f7f5ef', p => triDown(p).sym('Fold the corners up for horns.', [-.35, -.65], [-.72, 0], [-.97, -.01]).back('Fold the bottom tip behind.', [-1, -.72], [1, -.72], [0, -.97]).draw('Draw the eyes and nostrils.', [...eyes(.2, -.25), [-.08, -.62, .03], [.08, -.62, .03]]));
add('Snake', N, LEAF, p => { p.start('diamond').folds('Fold the top and bottom corners to the centre.', [[[-1, .5], [1, .5], [0, .9]], [[-1, -.5], [1, -.5], [0, -.9]]]).folds('Fold the long edges in to the centre.', [[[-1, .25], [1, .25], [0, .45]], [[-1, -.25], [1, -.25], [0, -.45]]]).folds('Fold them in once more.', [[[-1, .125], [1, .125], [0, .22]], [[-1, -.125], [1, -.125], [0, -.22]]]).fold('Fold the thin strip in half.', [-1, 0], [1, 0], [0, .1]); p.fold('Bend the right end upwards.', ...bend([.35, -.06], 0, 90), [.9, -.03]).fold('Bend the head forward.', ...bend([.35, .36], 90, 0), [.35, .5], 0, { paper: [.98, .004] }); });
const quad = (name, color, o) => add(name, N, color, p => { kite(p); if (o.slim) { p.turn(); p.sym('Fold the long edges in to the centre again.', [0, -1], [-Q3, 0], [-.5, .4]); p.turn('Turn back over.'); } halfSide(p); const [x, n] = o.neck, L = 1 - x;
  p.rev('Fold the long point up inside.', [[...bend([x, 0], 0, n), [.97, .004]]]);
  if (o.head) { const [f, h] = o.head, c = [x + t(n)[0] * L * f, t(n)[1] * L * f]; p.rev('Fold the tip forward for the head.', [[...bend(c, n, h), tipAt([x, 0], L, n, -1)]]); }
  if (o.tail) p.rev('Fold the back point up inside for the tail.', [[...bend([-o.tail[0], 0], 180, o.tail[1]), [-.97, .01]]]);
  p.pose('Stand it up.', 90); }, { level: 'Medium', view: [22, 14] });
quad('Long-Necked Dinosaur', LEAF, { neck: [-.05, 58], head: [.8, -10], tail: [.55, 165] });
quad('Squirrel', '#b5603a', { neck: [-.25, 102], head: [.55, 40] });
quad('Sea Serpent', '#2f9c95', { slim: true, neck: [-.2, 75], head: [.75, -20], tail: [.4, 110] });

/* ----- sea and garden ----- */
const S = 'Sea and Garden';
add('Whale', S, SKY, p => { kite(p).fold('Fold the blunt point in for the nose.', [-1, .62], [1, .62], [0, .97]); halfSide(p); p.rev('Fold the thin point up inside for the tail.', [[...bend([.58, 0], 0, 78), [.97, .004]]]).pose('Stand it up.', 90); }, { level: 'Medium', view: [-18, 14] });
add('Fish', S, RED, p => water(p).rot('Turn it on its side.', 90).fold('Fold the near flap across to make one fin.', [.62, -.18], [1, .3], [.95, -.9], 1).fold('Fold the other flap across to match.', [.62, .18], [1, -.3], [.95, .9], 1).turn('Turn over.').draw('Draw an eye.', [[-.28, .06, .04]]), { up: 'color' });
add('Stingray', S, '#6f7f8e', p => kiteDown(p).sym('Fold the inner edges back out for fins.', [0, 1], [-.4, -.5], [-.05, -.2], 1).turn().fold('Fold the top point down a little.', [-1, .8], [1, .8], [0, .97]).draw('Draw the eyes.', eyes(.09, .6, .03)));
add('Squid', S, PINK, p => prelim(p).sym('Fold the front edges in to the centre.', [0, 0], [-Q1, -1], [-.45, -.5], 1).sym('Fold the back edges in behind.', [0, 0], [-Q1, -1], [-.45, -.5], 1, { back: true }).draw('Draw the eyes.', eyes(.1, -.55, .035)), { level: 'Medium', up: 'color' });
add('Frog', S, LEAF, p => water(p).rot('Turn the point away from you.', 0).sym('Fold the front corners up to the top point.', [-1, 0], [0, -1], [-.9, -.96], 1).sym('Fold those points outwards for front legs.', [0, -.35], [-.5, -.5], [-.05, -.1], 1).sym('Fold the back corners in on a slant.', [-.25, -1], [-.8, -.55], [-.95, -.98]).turn().draw('Draw the eyes.', eyes(.12, -.28, .045)), { level: 'Medium', up: 'color' });
add('Butterfly', S, VIO, p => water(p).turn('Turn it so the point faces you.', 'h').sym('Fold the front corners down to the point.', [-1, 0], [0, 1], [-.9, .96], 1).turn().back('Fold the long edge behind, just past the middle.', [-1, .72], [1, .72], [0, .95]).lift('Fold along the middle and raise both wings.', [{ a: [0, -1], b: [0, 1], deg: 32, m: [-.2, .1] }, { a: [0, -1], b: [0, 1], deg: 32, m: [.2, .1] }]), { level: 'Medium', view: [24, 50], up: 'color' });
add('Moth', S, '#b5793c', p => triDown(p).fold('Fold the point up past the top edge.', [-1, -.42], [1, -.42], [0, -.9]).lift('Crease down the middle and raise the wings.', [{ a: [0, -1], b: [0, 1], deg: 30, m: [-.2, .1] }, { a: [0, -1], b: [0, 1], deg: 30, m: [.2, .1] }]), { view: [24, 50] });
add('Cicada', S, '#5d8f4a', p => triUp(p).sym('Fold the side corners up to the top.', [0, 0], [-.5, .5], [-.97, .02]).sym('Fold them back down as wings.', [0, .62], [-.5, .5], [-.06, .9], 1).fold('Fold the front point down.', [-1, .6], [1, .6], [0, .97], 1).fold('Fold the next point down, a little above.', [-1, .72], [1, .72], [0, .97], 1).symBack('Fold the sides behind.', [-.16, 1], [-.42, 0], [-.46, .47]).draw('Draw the eyes.', eyes(.14, .64, .035)), { level: 'Medium' });
add('Tulip', S, PINK, p => triUp(p).sym('Fold the side corners up for petals.', [-.1, 0], [-.6, .4], [-.97, .01]).back('Fold the bottom edge behind.', [-1, .1], [1, .1], [0, .03]));
add('Rosebud', S, RED, p => triUp(p).fold('Fold the right corner across on a slant.', [.1, 0], [.5, .5], [.95, .01]).fold('Fold the left corner over it.', [-.1, 0], [-.5, .5], [-.95, .01]).symBack('Fold the sides behind.', [-.38, 0], [-.3, 1], [-.5, .4]).back('Fold the base behind.', [-1, .08], [1, .08], [0, .03]));
add('Lily Pad', S, LEAF, p => p.start('square').symBack('Fold the top corners behind.', [-1, .42], [-.42, 1], [-.97, .97]).symBack('Fold the bottom corners behind.', [-1, -.42], [-.42, -1], [-.97, -.97]), { up: 'color' });
add('Pine Tree', S, '#3f8f5a', p => kiteDown(p).turn().fold('Fold the bottom point up.', [-1, -.42], [1, -.42], [0, -.9]).fold('Fold the tip back down for the trunk.', [-1, -.3], [1, -.3], [0, .12], 1).turn());
add('Fir Tree', S, '#2f7d5c', p => water(p).sym('Fold the front corners in.', [0, 0], [-.6, -1], [-.95, -.98], 1).sym('Fold the back corners in behind.', [0, 0], [-.6, -1], [-.95, -.98], 1, { back: true }), { level: 'Medium', up: 'color' });
add('Leaf', S, LEAF, p => kite(p).sym('Fold the top edges in a little.', [0, 1], [-.5, .1], [-.56, .41]).turn().fold('Crease down the middle.', [0, -1], [0, 1], [-.2, 0]).unfold('Open it out again.'));
add('Mountain', S, SKY, p => p.start('square').back('Fold the bottom half behind.', [-1, 0], [1, 0], [0, -.5]).symBack('Fold both top corners behind.', [-1, 0], [0, 1], [-.9, .9]).fold('Fold the tip down for a snowy peak.', [-1, .68], [1, .68], [0, .97]), { up: 'color' });
add('Sunflower', S, GOLD, p => p.start('square').sym('Fold the top corners to the centre.', [-1, 0], [0, 1], [-.9, .9]).sym('Fold the bottom corners to the centre.', [-1, 0], [0, -1], [-.9, -.9]).folds('Fold each point back out past the edge.', [[[-.8, -.2], [.2, .8], [-.02, .02], 1], [[.8, -.2], [-.2, .8], [.02, .02], 1], [[-.8, .2], [.2, -.8], [-.02, -.02], 1], [[.8, .2], [-.2, -.8], [.02, -.02], 1]]));

/* ----- food ----- */
const F = 'Food';
add('Ice Cream', F, '#d99a52', p => kite(p).fold('Fold the top point down for the scoop.', [-1, .62], [1, .62], [0, .97]).turn().symBack('Round off the scoop.', [-.6, .3], [-.3, .62], [-.5, .5]).turn());
add('Carrot', F, '#ee7b2f', p => kite(p).sym('Fold the long edges in to the centre again.', [0, -1], [-Q3, 0], [-.5, .4]).fold('Fold the top point down, then up, for leaves.', [-1, .45], [1, .45], [0, .97]).fold('Fold the tip back up.', [-1, .3], [1, .3], [0, 0], 1));
add('Strawberry', F, RED, p => p.start('diamond').fold('Fold the top corner down for the leaves.', [-1, .45], [1, .45], [0, .97]).symBack('Fold the side corners behind.', [-.6, 1], [-.6, -1], [-.95, 0]).symBack('Fold the lower sides behind.', [-.6, .2], [-.12, -1], [-.58, -.4]).back('Fold the bottom tip behind.', [-1, -.8], [1, -.8], [0, -.9]).draw('Draw the seeds.', [[-.25, .05, .02, .035, GOLD], [.25, .05, .02, .035, GOLD], [0, -.2, .02, .035, GOLD], [-.18, -.4, .02, .035, GOLD], [.2, -.38, .02, .035, GOLD], [.02, -.6, .02, .035, GOLD]]), { up: 'color' });
add('Watermelon Slice', F, RED, p => p.start('diamond').fold('Fold the bottom corner up.', [-1, 0], [1, 0], [0, -.5]).turn().fold('Fold a narrow band up for the rind.', [-1, .12], [1, .12], [0, .05]).draw('Draw the seeds.', [[-.25, .35, .025, .045], [.25, .35, .025, .045], [0, .5, .025, .045], [0, .28, .025, .045], [-.1, .7, .025, .045]]));
add('Pizza Slice', F, GOLD, p => kite(p).turn().fold('Fold the top point down for the crust.', [-1, .42], [1, .42], [0, .97]).fold('Fold the crust over once more.', [-1, .25], [1, .25], [0, .4]).turn().turn('Turn back over.').draw('Draw the toppings.', [[-.1, 0, .07, .07, RED], [.12, -.2, .07, .07, RED], [0, -.5, .05, .05, RED]]));
add('Rice Ball', F, COAL, p => triUp(p).symBack('Fold the side corners behind.', [-.55, 0], [-.6, 1], [-.97, .01]).back('Fold the top point behind.', [-1, .72], [1, .72], [0, .97]).draw('Draw the filling.', [[0, .35, .08, .08, RED]]).turn().turn('Turn back over.'), { up: 'color' });
add('Acorn', F, '#a0622d', p => p.start('diamond').fold('Fold the top corner down for the cap.', [-1, .4], [1, .4], [0, .97]).fold('Fold it down once more.', [-1, .2], [1, .2], [0, .38]).symBack('Fold the sides behind.', [-.5, 1], [-.5, -1], [-.95, 0]).symBack('Fold the lower sides behind.', [-.5, -.2], [-.05, -1], [-.48, -.45]), { up: 'color' });
add('Mushroom', F, RED, p => p.start('square').sym('Fold the bottom corners in to the centre.', [-1, 0], [0, -1], [-.9, -.9]).turn().fold('Fold the bottom point up.', [-1, -.35], [1, -.35], [0, -.9]).turn().symBack('Fold the top corners behind.', [-1, .45], [-.45, 1], [-.95, .95]).draw('Draw a stalk and spots.', [[0, -.15, .16, .16, '#f0d9b5'], [-.4, .6, .12, .12, '#fff'], [.35, .7, .1, .1, '#fff']]), { up: 'color' });
add('Apple', F, LEAF, p => p.start('square').fold('Fold the top edge down a little.', [-1, .8], [1, .8], [0, .97]).symBack('Fold the top corners behind.', [-1, .4], [-.6, .8], [-.97, .77]).symBack('Fold the bottom corners behind.', [-1, -.4], [-.45, -1], [-.97, -.97]).draw('Draw a stalk.', [[0, .7, .03, .1, '#6b4423']]), { up: 'color' });
add('Lemon', F, GOLD, p => p.start('diamond').folds('Fold the top and bottom corners behind.', [[[-1, .5], [1, .5], [0, .95], 0, { back: true }], [[-1, -.5], [1, -.5], [0, -.95], 0, { back: true }]]).symBack('Fold the end tips behind.', [-.88, -1], [-.88, 1], [-.97, 0]), { up: 'color' });
add('Radish', F, PINK, p => kite(p).fold('Fold the top point down.', [-1, .5], [1, .5], [0, .97]).fold('Fold the tip up again for leaves.', [-1, .25], [1, .25], [0, .05], 1).symBack('Fold the side corners behind.', [-.4, 1], [-.4, -1], [-.5, .4]));

/* ----- things to wear ----- */
const W = 'Things to Wear';
add('Paper Hat', W, SKY, p => p.start(rect(.75, 1)).fold('Fold the top half down.', [-1, 0], [1, 0], [0, .5]).sym('Fold the top corners in to the centre.', [0, 0], [-.75, -.75], [-.7, -.03]).fold('Fold the front brim up.', [-1, -.75], [1, -.75], [0, -.9], 1).back('Fold the back brim up behind.', [-1, -.75], [1, -.75], [0, -.9], 1).lift('Open the hat.', [{ a: [-1, 0], b: [1, 0], deg: 0, where: () => true }]).pose('Stand it up.', 90), { view: [20, 16] });
add('Samurai Helmet', W, GOLD, p => triDown(p).sym('Fold the side corners down to the bottom.', [0, 0], [-.5, -.5], [-.95, -.02]).sym('Fold those points up to the top.', [-1, -.5], [0, -.5], [-.04, -.9], 1).sym('Fold the points outwards for horns.', [0, -.5], [-.2, -.2], [-.03, -.1], 1).fold('Fold the front layer up.', [-1, -.62], [1, -.62], [0, -.95], 1).fold('Fold the front edge up again for the brim.', [-1, -.5], [1, -.5], [0, -.58], 1).back('Fold the last point up behind.', [-1, -.5], [1, -.5], [0, -.95], 1), { level: 'Medium' });
add('Shirt', W, SKY, p => p.start(rect(.6, 1)).sym('Fold both sides in to the centre.', [-.3, -1], [-.3, 1], [-.55, 0]).back('Fold a narrow band behind at the top.', [-1, .86], [1, .86], [0, .97]).sym('Fold the inner corners out for the collar.', [-.14, .86], [0, .6], [-.02, .83], 1).sym('Fold the lower corners out for sleeves.', [0, -.4], [-.3, -1], [-.02, -.97], 1).fold('Fold the bottom up and tuck it under the collar.', [-1, -.14], [1, -.14], [0, -.9], 0, { under: [-.05, .75] }));
add('Trousers', W, '#3b5f93', p => p.start('square').folds('Fold the top and bottom edges to the centre.', [[[-1, .5], [1, .5], [0, .9]], [[-1, -.5], [1, -.5], [0, -.9]]]).back('Fold in half behind.', [-1, 0], [1, 0], [0, .2]).fold('Bend one leg down at the waist.', [0, 0], [.16, -1], [.9, -.1], 0).rot('Turn it upright.', 85));
add('Necktie', W, RED, p => kiteDown(p).rot('Turn it upside down.', 180).turn().sym('Fold the long edges in to the centre.', [0, -1], [-Q3, 0], [-.4, .3]).turn().rot('Turn the wide end down.', 180).fold('Fold the thin end down.', [-1, .3], [1, .3], [0, .95]).fold('Fold it back up for the knot.', [-1, .16], [1, .16], [0, -.3], 1).back('Fold the tip behind.', [-1, .52], [1, .52], [0, .58], 0));
add('Dress', W, PINK, p => p.start('square').sym('Fold both sides in to the centre.', [-.5, -1], [-.5, 1], [-.9, 0]).turn().fold('Fold the top down.', [-1, .3], [1, .3], [0, .9]).fold('Fold part of it back up for the bodice.', [-1, 0], [1, 0], [0, -.3], 1).symBack('Fold the bodice sides behind on a slant.', [-.22, 1], [-.5, -.8], [-.48, .5]));
add('Heart', W, RED, p => p.start('diamond').fold('Fold the top corner to the centre.', [-1, .5], [1, .5], [0, .97]).fold('Fold the bottom corner up to the top edge.', [-1, -.25], [1, -.25], [0, -.97]).sym('Fold both sides up along the centre line.', [0, -.25], [-.75, .5], [-.8, -.1]).turn().fold('Fold the top points down.', [-1, .58], [1, .58], [-.25, .72]).sym('Fold the side corners in.', [-.56, -1], [-.56, 1], [-.615, .375]).turn('Turn over.'));

/* ----- objects ----- */
const O = 'Objects', cupA = [Q1, Q2];
add('Cup', O, SKY, p => triUp(p).folds('Fold the left corner to the opposite edge.', [onto([-1, 0], cupA)]).folds('Fold the right corner across to match.', [onto([1, 0], [-cupA[0], cupA[1]])]).fold('Fold the front flap down.', [-1, cupA[1]], [1, cupA[1]], [0, .9], 1).back('Fold the back flap down behind.', [-1, cupA[1]], [1, cupA[1]], [0, .9], 1));
add('Envelope', O, GOLD, p => p.start('diamond').sym('Fold the side corners in.', [-.55, -1], [-.55, 1], [-.95, 0]).fold('Fold the bottom corner up past the centre.', [-1, -.38], [1, -.38], [0, -.95]).fold('Fold the top corner down to close it.', [-1, .38], [1, .38], [0, .95]));
add('Letter Fold', O, LEAF, p => p.start(rect(.72, 1)).fold('Fold the bottom third up.', [-1, -1 / 3], [1, -1 / 3], [0, -.9]).fold('Fold the top third down over it.', [-1, 1 / 3], [1, 1 / 3], [0, .9]));
add('Love Letter', O, PINK, p => p.start('diamond').fold('Fold the bottom corner up, just short of the top.', [-1, -.05], [1, -.05], [0, -.9]).sym('Fold the side corners in past the centre.', [-.4, -1], [-.4, 1], [-.95, 0]).fold('Fold the top down.', [-1, .42], [1, .42], [0, .97]).draw('Seal it with a dot.', [[0, .02, .06, .06, RED]]));
add('House', O, RED, p => p.start('square').symBack('Fold the top corners behind for the roof.', [0, 1], [-1, .25], [-.95, .95]).symBack('Fold the sides behind for the walls.', [-.72, 1], [-.72, -1], [-.9, 0]).draw('Draw a door and windows.', [[0, -.75, .16, .25, '#6b4423'], [-.38, -.2, .13, .13, '#fff'], [.38, -.2, .13, .13, '#fff']]), { up: 'color' });
add('Tower', O, COAL, p => p.start(rect(.45, 1.1)).symBack('Fold the top corners behind for the spire.', [0, 1.1], [-.45, .4], [-.43, 1.07]).fold('Fold a narrow band up at the base.', [-1, -.9], [1, -.9], [0, -1.07]).draw('Draw the windows.', [[0, .35, .08, .1, GOLD], [0, -.05, .08, .1, GOLD], [0, -.45, .08, .1, GOLD]]), { up: 'color' });
add('Sailboat', O, SKY, p => triDown(p).back('Fold the back layer up behind for the sail.', [-1, -.25], [1, -.25], [0, -.9], 1).fold('Fold the front point up.', [-1, -.5], [1, -.5], [0, -.95], 1).back('Fold the same edge behind for a flat hull.', [-1, -.38], [1, -.38], [0, -.48]));
add('Rocket', O, RED, p => water(p).sym('Fold the front sides in to the centre.', [0, 0], [-Q1, -1], [-.95, -.98], 1).sym('Fold the back sides in behind.', [0, 0], [-Q1, -1], [-.95, -.98], 1, { back: true }).sym('Fold the lower tips out for fins.', [0, -.55], [-Q1, -1], [-.03, -.97], 1), { level: 'Medium', up: 'color' });
add('Pencil', O, GOLD, p => p.start(rect(.4, 1)).back('Fold a band behind at the bottom.', [-1, -.8], [1, -.8], [0, -.95]).sym('Fold the top corners to the centre.', [0, 1], [-.4, .6], [-.38, .98]).sym('Fold the sides in to the centre.', [-.2, -1], [-.2, 1], [-.38, 0]).turn());
add('Lantern', O, RED, p => p.start('square').symBack('Fold the top corners behind.', [-1, .2], [-.4, 1], [-.97, .97]).symBack('Fold the bottom corners behind.', [-1, -.2], [-.4, -1], [-.97, -.97]).folds('Fold narrow bands at the top and bottom.', [[[-1, .82], [1, .82], [0, .97]], [[-1, -.82], [1, -.82], [0, -.97]]]), { up: 'color' });
add('Gemstone', O, '#2f9c95', p => p.start('diamond').back('Fold the top corner behind.', [-1, .35], [1, .35], [0, .95]).symBack('Fold the side corners behind.', [-.65, .35], [-.85, -.15], [-.97, 0]).pre('Crease the facets.', [[[-.65, .35], [0, -1], [-.8, 0]], [[.65, .35], [0, -1], [.8, 0]]]), { up: 'color' });
add('Bookmark', O, VIO, p => triUp(p).sym('Fold the side corners up to the top.', [0, 0], [-.5, .5], [-.95, .02]).unfold('Unfold them again.').fold('Fold the front point down.', [-1, 0], [1, 0], [0, .9], 1, { m: 0, paper: [0, -.99] }).unfold('Unfold that too.').fold('Fold the front point to the bottom edge.', [-1, .5], [1, .5], [0, .97], 1).sym('Fold the side corners up over it.', [0, 0], [-.5, .5], [-.95, .02]));
add('Picture Frame', O, '#b5793c', p => p.start('square').sym('Fold the top corners to the centre.', [-1, 0], [0, 1], [-.9, .9]).sym('Fold the bottom corners to the centre.', [-1, 0], [0, -1], [-.9, -.9]).folds('Fold each point back to the outside edge.', [[[-.5, 0], [0, .5], [-.02, .02], 1], [[.5, 0], [0, .5], [.02, .02], 1], [[-.5, 0], [0, -.5], [-.02, -.02], 1], [[.5, 0], [0, -.5], [.02, -.02], 1]]).rot('Turn it square.', 45));
add('Wallet', O, '#a0622d', p => p.start('square').fold('Fold the bottom third up.', [-1, -1 / 3], [1, -1 / 3], [0, -.9]).fold('Fold the top edge down a little.', [-1, .7], [1, .7], [0, .97]).symBack('Fold the sides behind.', [-.8, -1], [-.8, 1], [-.95, 0]).fold('Fold in half.', [0, -1], [0, 1], [-.5, 0]));
add('Shooting Star', O, GOLD, p => prelim(p).rot('Turn the closed point down.', 180).sym('Fold the front edges in.', [0, 1], [H, -H], [-.45, .5], 1).sym('Fold the back edges in behind.', [0, 1], [H, -H], [-.45, .5], 1, { back: true }), { level: 'Medium', up: 'color' });
add('Arrowhead', O, COAL, p => water(p).sym('Fold the front corners up to the point.', [-1, 0], [0, -1], [-.9, -.96], 1).sym('Fold the back corners up behind.', [-1, 0], [0, -1], [-.9, -.96], 1, { back: true }), { up: 'color' });
add('Pinched Dish', O, LEAF, p => p.start('diamond').folds('Fold the top and bottom corners in.', [[[-1, .6], [1, .6], [0, .95]], [[-1, -.6], [1, -.6], [0, -.95]]]).sym('Fold the side corners in.', [-.6, -1], [-.6, 1], [-.95, 0]).turn());
export default list;
