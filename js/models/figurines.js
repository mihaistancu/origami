// Figurines designed for this collection. Each is folded step by step from one uncut square.
import { H, t, ray, bend, mirror, tipAt, kite, prelim, bird } from './figures.js';
const list = [], add = (name, color, build, o = {}) => list.push({ name, cat: 'Inventions', color, build, level: 'Advanced', up: 'color', view: [38, 18], ...o });
const dyed = (name, color, build, o) => add(name, color, build, { tint: .08, ...o });
const rad = Math.PI / 180, on = (at, a, d) => [at[0] + t(a)[0] * d, at[1] + t(a)[1] * d], UP = 'Stand it up.';
const NUM = ['', '', ' twice, at different places', ' three times, at different places', ' four times, at different places'];

/* ----- the boat: a long thin point, a blunt end, and two loose flaps ----- */

// The square is folded to a kite twice, folded in half and laid on its side. The keel runs along y = 0 from the thin point at the
// left (-1, 0) to the blunt end at the right (1, 0); the open edges and two loose flaps are on top.
const boat = p => { kite(p); p.sym('Fold both long edges in to the centre once more.', [0, -1], [-.2, -1 + .2 / Math.tan(11.25 * rad)], [-.3, .3]);
  p.turn(); p.fold('Fold it in half along the centre line, flaps outside.', [0, 1], [0, -1], [.1, .5]); p.rot('Turn it on its side.', -90); return p; };
// Tuck a point inside, then its end again, and so on; it has to bend to and fro in turn. All creases are made first, while the point
// is still straight. Each bend: [new direction, how far along the point the next bend comes].
// thin: the long point at the left; otherwise the blunt corner at the right. x: where the first crease leaves the keel.
const tuck = (p, thin, x, bends, texts) => { let at = [x, 0], from = thin ? 180 : 0, side = thin ? -1 : 1, L = thin ? 1 + x : 1 - x; const end = tipAt(at, L, from, side), moves = [], pre = [];
  bends.forEach(([to, d = 0]) => { const c = bend(at, from, to), m = tipAt(at, L, from, side); pre.push([...moves.reduceRight((l, v) => l.map(q => mirror(q, v)), c), end, 1]); moves.push([...c, m, 1]); at = on(at, to, d); L -= d; from = to; side = -side; });
  p.pre(`Fold the ${thin ? 'long point' : 'back corner'} over at a slant${NUM[bends.length]}. Press the crease from end to end and unfold it${bends.length > 1 ? ' each time' : ''}.`, pre);
  moves.forEach((m, i) => p.rev(texts[i], [m])); return p; };
// The loose flaps on both sides: creased from the keel at x up to the corner of the body, pleated, and swung out.
const flaps = (p, x, { name, deg, pleats, set }) => {
  const A = [1.5307 - 1, 0], E = [.66818, .33182], a = [x, 0], m = [A[0] - .05, .014], th = Math.atan2(E[1], E[0] - x) / rad, R = Array.from({ length: pleats }, (_, i) => ray(a, th * (1 - (i + 1) / (pleats + 1))));
  for (const back of [false, true]) { p.pre(back ? 'The same on the other side.' : `Fold the loose flap up, press the crease, and lay it back. This will be a ${name}.`, [[a, E, m, 1, { back }]]);
    p.pre(back ? 'The same pleats on the other side.' : `Crease ${['four', 'five', 'six', 'seven'][pleats - 4]} pleats into it, opening each one again.`, R.map(([u, v]) => [u, v, m, 1, { back }])); }
  return () => { p.lift(`Swing both ${name}s out.`, [false, true].map(back => ({ a, b: E, m, n: 1, deg, back }))); p.lift('Set the pleats, up and down in turn, so that they spread like a fan.', [false, true].flatMap(back => R.map(([u, v], i) => ({ a: u, b: v, m, n: 1, deg: (i % 2 ? 1 : -1) * (i ? 2 : 1) * set, back })))); }; };
const NECK = 'Open the front end and tuck it up between the two sides. It becomes the neck.', HEAD = 'Tuck the end of the neck forward to make the head.', TAIL = 'Tuck the back end up to make the tail.';

add('Swan', '#f3efe6', p => { boat(p); const wings = flaps(p, -.24, { name: 'wing', deg: 150, pleats: 7, set: 30 });
  tuck(p, false, .62, [[60]], [TAIL]); tuck(p, true, -.34, [[100, .48], [205]], [NECK, HEAD]); p.pose(UP, 90, 0, 0); wings(); });
add('Sea Monster', '#2f9c95', p => { boat(p); const fins = flaps(p, 0, { name: 'fin', deg: 75, pleats: 6, set: 26 });
  tuck(p, false, .66, [[50]], [TAIL]); tuck(p, true, -.2, [[70, .5], [185]], [NECK, HEAD]); p.pose(UP, 90, 0, 0); fins(); }, { up: 'white', back: '#a9ddd2', view: [30, 18] });

/* ----- the bird base: two narrow points for neck and tail, two wide ones for pleated wings ----- */

// A bend after the other in a narrow point that hangs down at (0, y). s: -1 the left point, 1 the right one. Each bend: [direction,
// distance to the next one]. They go to and fro in turn.
const chain = (s, y, bends) => { let at = [0, y], from = 270, side = s, L = 1 + y; const end = [.012 * s, -.96], moves = [], pre = [];
  bends.forEach(([to, d = 0]) => { const c = bend(at, from, to), m = moves.length ? tipAt(at, L, from, side) : end; pre.push([...moves.reduceRight((l, v) => l.map(q => mirror(q, v)), c), end]); moves.push([...c, m]); at = on(at, to, d); L -= d; from = to; side = -side; });
  return { pre, moves }; };
// wing: how far the wings are lowered; rays: the directions of the pleats, which fan out from the shoulder; set: how sharp they are
const winged = (p, { neck, tail, yn, yt, wing, rays, set, names = [] }) => { bird(p); const tip = [-.02, .34], R = rays.map(a => ray([H, H], a));
  p.pre('Crease pleats into the front wing. They all meet at the shoulder. Open each one again.', R.map(([a, b]) => [a, b, tip, 1])); p.turn();
  p.pre('Crease the same pleats into the other wing.', R.map(l => [...l.map(q => [-q[0], q[1]]), [-tip[0], tip[1]], 1])); p.turn();
  const N = chain(-1, yn, neck), T = chain(1, yt, tail);
  p.pre(`Fold the left point over at a slant${NUM[neck.length]}. Press and unfold. This will be the neck.`, N.pre); p.pre(`Crease the right point in the same way${tail.length > 1 ? NUM[tail.length] : ''}. This will be the tail.`, T.pre);
  p.rev('Open both points and turn them up between the wings: neck and tail.', [N.moves[0], T.moves[0]]);
  N.moves.slice(1).forEach(m => p.rev(names[0] || 'Tuck the end of the neck forward to make the head.', [[...m, 1]])); T.moves.slice(1).forEach(m => p.rev(names[1] || 'Bend the end of the tail as well.', [[...m, 1]]));
  p.pose(UP, 90, 0, 0); p.lift('Spread the wings.', [false, true].map(back => ({ a: [-1, H], b: [1, H], m: [0, .3], n: 1, deg: wing, back })));
  p.lift('Set the pleats, up and down in turn, so that the wings ripple like feathers.', [false, true].flatMap(back => R.map(([a, b], i) => ({ a, b, m: tip, n: 1, deg: (i % 2 ? 1 : -1) * (i ? 2 : 1) * set, back })))); return p; };
add('Hummingbird', '#2f9c95', p => winged(p, { neck: [[150, .24], [205]], tail: [[-25]], yn: -.3, yt: -.3, wing: 48, rays: [10, 18, 26, 34, 42, 50], set: 24, names: ['Tuck the tip forward: a long thin bill.'] }), { view: [-30, 30] });
add('Peacock', '#1f6f8b', p => winged(p, { neck: [[105, .3], [175]], tail: [[0, .3], [-25]], yn: -.36, yt: -.3, wing: 14, rays: [7, 13, 19, 25, 31, 37, 43, 49], set: 34, names: [, 'Let the end of the train hang down.'] }), { view: [20, 15] });
add('Wyvern', '#3d7a5a', p => winged(p, { neck: [[130, .3], [190]], tail: [[30, .3], [-30]], yn: -.34, yt: -.34, wing: 60, rays: [9, 17, 25, 33, 41, 49], set: 34, names: [, 'Bend the tip of the tail down.'] }), { view: [-40, 28] });

/* ----- the frog base: four long points and a peak ----- */

// Each of the four flaps of the square base is squashed, petal folded and narrowed. The peak is on top at (0, 0), the points hang down.
const R2 = Math.SQRT1_2, KITE = [[0, -R2], [-(R2 - .5), -.5], [-(1 - R2), -R2], [0, -1]];
const flap4 = (p, right, first) => { const g = right ? 1 : -1;
  p.pre('Fold the edge of the flap in to the centre, press it, and unfold it.', [[[0, 0], on([0, 0], 270 + 22.5 * g, 1), [.36 * g, -.45], 1]]);
  p.squash(first ? 'Squash fold: raise the flap, open it, and press it flat over the centre line.' : 'Squash this flap in the same way.', [0, 0], [0, -1], [.5 * g, -.5]);
  p.pre('Fold both lower edges in to the centre line and unfold them.', [-1, 1].map(h => [[0, -1], on([0, -1], 90 - 22.5 * h, 1), [.26 * h, -.69], 2]));
  p.frog(first ? 'Petal fold: lift the middle of the edge while both corners swing in to the centre.' : 'Petal fold it too.', ...KITE);
  p.sym('Fold both edges in to the centre line, so that the point becomes slender.', [0, -1], on([0, -1], 90 + 11.25, 1), [-.1, -.6], 2); };
const page = p => p.fold('Turn one layer over to the left, like the page of a book.', [0, 0], [0, -1], [.04, -.15], 1);
const frogBase = p => { prelim(p); flap4(p, false, true); p.turn(); flap4(p, false, false); page(p); flap4(p, true, false); p.turn(); page(p); flap4(p, true, false); return p; };

// Its four points: left or right, front or back, each known by the corner of the sheet it ends in.
const CORNER = { LF: [.01, -.97], RF: [.97, -.01], RB: [.01, .97], LB: [-.97, -.01] };
// Bends the points. spec: { LF: [where the first bend is, [direction, distance to the next bend], ...], ... }. All creases are made
// while a point is still straight; then it is bent at the hip, at the knee, and at the foot.
// texts: for front and back [what the points will be, the text of each bend]
const limbs = (p, spec, texts) => { for (const side of ['F', 'B']) {
  const L = Object.entries(spec).filter(([k]) => k[1] === side).map(([key, [y, ...bends]]) => { const s = key[0] === 'L' ? -1 : 1, N = chain(s, y, bends), paper = CORNER[key]; return { pre: N.pre.map(l => [...l, 1, { paper, back: side === 'B' }]), moves: N.moves.map(m => [...m, 1, { paper }]) }; });
  const [what, ...says] = texts[side]; p.pre(`${side === 'F' ? 'Fold the two front points' : 'Now fold the two back points'} over at a slant, one crease after the other. Press each one and unfold it. ${what}`, L.flatMap(l => l.pre));
  for (let i = 0; i < Math.max(...L.map(l => l.moves.length)); i++) p.rev(says[i], L.filter(l => l.moves[i]).map(l => l.moves[i])); } return p; };
const all4 = f => Object.fromEntries(Object.keys(CORNER).map(k => [k, f(k)])), out = (k, a) => k[0] === 'L' ? a : 540 - a;   // a direction for the left points, mirrored for the right ones
const pairs = (f, b) => all4(k => (k[1] === 'F' ? f : b).map((q, i) => i ? [out(k, q[0]), ...q.slice(1)] : q));
const side = (p, lean) => { p.pose(UP, 90, 0, 0); p.pose('Lean it back until it stands on its feet.', 0, lean, 0); };
// Opens the base like an umbrella: its four double pages turn about the middle line.
const umbrella = (p, text) => p.lift(text, [1, -1].flatMap(s => [false, true].map(back => ({ a: [0, 0], b: [0, -1], m: [.06 * s, -.2], n: 1, deg: 45, back }))));
const HIP = 'Open each point a little and turn it aside, inside out.', KNEE = 'Bend the knees in the same way.';

// From here on the limbs turn inside out again and again: paper dyed through, so that the inner side fits wherever it shows
dyed('Flamingo', '#e8849a', p => { frogBase(p); side(limbs(p, { LF: [-.56, [155]], LB: [-.56, [140, .2], [250]], RF: [-.56, [348, .2], [302, .15], [405]], RB: [-.6, [436]] },
  { F: ['They become a leg and the neck.', `${HIP} The left one is the leg it stands on, the right one the neck.`, 'Bend the neck back again.', 'Tuck the tip of the neck down to make the head.'], B: ['One becomes the other leg. The spare one will hide inside.', 'Turn the leg aside, and push the spare point up inside the body.', 'Bend its knee: a flamingo rests on one leg.'] }), -115); }, { view: [15, 12] });
dyed('Ostrich', '#4a4a55', p => { frogBase(p); side(limbs(p, { LF: [-.56, [130, .22], [190]], LB: [-.56, [165, .22], [215]], RF: [-.56, [325, .3], [240]], RB: [-.6, [436]] },
  { F: ['They become a leg and the neck.', `${HIP} The left one is a leg, the right one the long neck.`, 'Bend the knee, and tuck the end of the neck forward to make the head.'], B: ['One becomes the other leg. The spare one will hide inside.', 'Turn the leg aside, one stride ahead of the first, and push the spare point up inside the body.', 'Bend the second knee.'] }), -105); }, { view: [20, 14] });
dyed('Stag Beetle', '#3a5f3f', p => { frogBase(p); limbs(p, pairs([-.62, [235, .16], [285]], [-.56, [170, .2], [210]]),
  { F: ['They become the jaws.', 'Open each point a little and turn it aside, inside out.', 'Bend the ends towards each other: the big curved jaws.'], B: ['They become the legs.', 'Turn them straight out to the sides.', 'Bend their ends forward.'] }); }, { view: [25, 48] });
dyed('Scorpion', '#7a4a2a', p => { frogBase(p); limbs(p, pairs([-.56, [205, .17], [262, .11], [215]], [-.56, [165, .16], [205]]),
  { F: ['They become the pincers.', 'Open each point a little and turn it aside, inside out.', 'Bend them forward.', 'Bend the ends outwards: two pincers, ready to grab.'], B: ['They become the legs.', 'Turn them out to the sides.', 'Bend their ends forward.'] });
  p.lift('Bend the peak up in a soft curve, not a sharp crease: the tail with its sting.', [[-.2, 70]].map(([y, deg]) => ({ a: [-1, y], b: [1, y], m: [0, -.04], n: 99, deg, bend: .06 }))); }, { view: [30, 24] });
dyed('Octopus', '#b8433f', p => { frogBase(p); limbs(p, all4(k => [-.56, [out(k, 200), .17], [out(k, 250), .12], [out(k, 170)]]),
  { F: ['They become two arms.', 'Open each point a little and turn it aside, inside out.', 'Bend the arms down again.', 'Bend the tips up.'], B: ['They become the other two arms.', 'Turn them aside too.', 'Bend them down again.', 'Bend the tips up.'] }); p.pose(UP, 90, 0, 0); umbrella(p, 'Open the body like an umbrella, so that the arms reach out in four directions.'); }, { view: [30, 24] });
dyed('Moon Rocket', '#d9482b', p => { frogBase(p); limbs(p, all4(k => [-.62, [out(k, 222), .2], [out(k, 266)]]),
  { F: ['They become two landing legs.', 'Open each point a little and turn it aside, inside out.', 'Bend the ends straight down.'], B: ['They become the other two landing legs.', 'Turn them aside too.', 'Bend the ends straight down.'] }); p.pose(UP, 90, 0, 0); umbrella(p, 'Open the body like an umbrella. Now it stands on four legs, ready for the moon.'); }, { view: [30, 18] });
export { frogBase, limbs, pairs, tuck, boat, umbrella };
export default list;
