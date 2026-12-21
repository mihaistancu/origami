// Easy to intermediate figures built on the traditional bases: kite, fish base, square base and frog base. The helmet and the cicada
// are traditional; the others are this app's own versions of well-known subjects. Each is folded from one uncut square.
import { H, Q1, Q2, t, ray, bend, mirror, tipAt, triDown, triUp, kite, kiteDown, cross4, prelim } from './figures.js';
import { frogBase, limbs, pairs, tuck, boat } from './figurines.js';
const list = [], add = (name, level, color, build, o = {}) => list.push({ name, cat: 'Classics', level, color, build, view: [38, 18], ...o });
const EASY = 'Easy', MID = 'Intermediate', UP = 'Stand it up.', rad = Math.PI / 180;
const thin = a => [[0, -1], [-.2, -1 + .2 / Math.tan(a * rad)]];   // a crease that runs up from the bottom corner, a degrees off the centre line

// Fish base: all four edges come to the centre line and the two side corners become small loose fins that point to the bottom. Two long points.
const fishBase = p => { p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]);
  p.pre('Fold both lower edges in to the centre crease. Press and unfold.', [[[0, -1], [-Q2, Q1], [-.9, 0]], [[0, -1], [Q2, Q1], [.9, 0]]]);
  p.pre('Do the same with both upper edges.', [[[0, 1], [-Q2, -Q1], [-.9, 0]], [[0, 1], [Q2, -Q1], [.9, 0]]]);
  return p.rabbit('Rabbit ears: fold all the edges in at once. The side corners stand up; lay them down towards the bottom. This is the fish base.', [-1, 1].map(g => ({ v: [Q1 * g, 0], a: [0, 1], b: [0, -1], c: [g, 0], f: [Math.SQRT1_2 * g, Math.SQRT1_2 - 1] }))); };

add('Samurai Helmet', EASY, '#c8372d', p => triDown(p).sym('Fold the side corners down to the bottom.', [0, 0], [-.5, -.5], [-.95, -.02]).sym('Fold those points up to the top.', [-1, -.5], [0, -.5], [-.04, -.9], 1).sym('Fold the points outwards for the horns.', [0, -.5], [-.2, -.2], [-.03, -.1], 1)
  .fold('Fold the front layer up.', [-1, -.62], [1, -.62], [0, -.95], 1).fold('Fold the front edge up again for the brim.', [-1, -.5], [1, -.5], [0, -.58], 1).back('Fold the last point up behind.', [-1, -.5], [1, -.5], [0, -.95], 1).pose(UP, 78, 0, 0), { view: [18, 14] });

// Folded in half behind and laid on its side: the closed edge runs along the bottom, the top of the sheet points to the right.
const onSide = p => p.back('Fold it in half behind, along the centre line.', [0, 1], [0, -1], [.1, .1]).rot('Turn it on its side.', -90);
const fins = (p, name, deg) => p.lift(`Swing both ${name} out.`, [false, true].map(back => ({ a: [0, 0], b: [0, Q1], m: [-.06, .03], n: 2, deg, back })));

add('Whale', MID, '#3f6fa8', p => { fishBase(p); p.back('Fold the upper point behind, well down, for the big blunt head.', [-1, .56], [1, .56], [0, .97]); onSide(p);
  tuck(p, true, -.6, [[82]], ['Open the thin end a little and push it up inside: the tail.']); p.pose(UP, 90, 0, 0); fins(p, 'flippers', 32); }, { view: [24, 14] });
add('Seal', MID, '#6f7f8e', p => { fishBase(p); onSide(p); tuck(p, false, .3, [[66, .47], [-6]], ['Push the front end up inside: neck and head.', 'Tuck its tip forward for the snout.']);
  tuck(p, true, -.7, [[140]], ['Push the thin end up inside for the tail.']); p.pose(UP, 90, 0, 0); fins(p, 'flippers', 62); }, { view: [30, 16] });
add('Classic Swan', EASY, '#f4f1ea', p => { boat(p); tuck(p, true, -.34, [[100, .46], [205]], ['Open the front end and tuck it up between the two sides. It becomes the neck.', 'Tuck the end of the neck forward to make the head.']);
  tuck(p, false, .7, [[60]], ['Tuck the back corner up for the tail.']); p.pose(UP, 90, 0, 0); }, { view: [38, 14] });
add('Duck', EASY, '#e9b62c', p => { kite(p); onSide(p); tuck(p, true, -.16, [[104, .42], [196]], ['Open the thin end and tuck it up between the two sides: the neck.', 'Tuck its tip forward: head and bill.']);
  tuck(p, false, .5, [[74]], ['Tuck the back corner up for the tail.']); p.pose(UP, 90, 0, 0); }, { tint: .08, view: [32, 14] });
add('Penguin', EASY, '#2b3340', p => { const a = 28 * rad, w = [-Math.tan(a), 0]; p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]);
  p.fold('Fold the bottom corner up: the feet.', [-1, -.66], [1, -.66], [0, -.95]); p.sym('Fold both sides in, but not quite to the centre: the wings. A strip of white is left for the belly.', [0, 1], w, [-.95, 0]);
  p.back('Fold it in half behind, along the centre line.', [0, 1], [0, -1], [.1, .1]); const head = [[...bend([0, .66], 90, -12), tipAt([0, .66], .34, 90, 1)]];
  p.pre('Fold the upper tip over at a slant, press, and unfold.', head); p.rev('Open the two sides and wrap the tip around the outside: the head, looking forward.', head, true); p.pose(UP, 90, 0, 0); }, { view: [18, 10] });
add('Sailboat', EASY, '#2f7fc1', p => { prelim(p); p.rot('Turn it round, so that the open corners point up.', 180); p.fold('Fold the front corner down.', [-1, .67], [1, .67], [0, .95], 1).fold('Roll it down once more. The edge shows the other side of the paper.', [-1, .5], [1, .5], [0, .62], 2)
  .back('Fold the last corner down behind. Two sails are left standing.', [-1, .5], [1, .5], [0, .95], 1).back('Fold the bottom corner behind, for a flat keel to stand on.', [-1, .12], [1, .12], [0, .03]); p.pose(UP, 90, 0, 0); }, { view: [25, 12] });
add('Frog', MID, '#6aa536', p => { frogBase(p); limbs(p, pairs([-.52, [160, .16], [205]], [-.56, [205, .2], [255, .13], [195]]),
  { F: ['They become the front legs.', 'Open each point a little and turn it up and out, inside out.', 'Bend the ends outwards for the feet.'], B: ['They become the long hind legs.', 'Turn them out to the sides.', 'Bend the knees.', 'Bend the ends out again: big feet, ready to jump.'] }); }, { up: 'color', tint: .08, view: [25, 48] });
add('Cicada', EASY, '#7a8f3c', p => triUp(p).sym('Fold the side corners up to the top.', [0, 0], [-.5, .5], [-.95, .02])
  .sym('Fold both points down again, a little outwards: the wings.', [-.5, .5], [0, .4], [-.04, .9], 2).fold('Fold the front layer of the top corner down.', [-1, .6], [1, .6], [0, .95], 1).fold('Fold the last layer down too, a little higher, so that a strip of the first one shows.', [-1, .69], [1, .69], [0, .95], 1)
  .symBack('Fold both sides behind for a slim body.', [-.2, .69], [-.32, 0], [-.45, .5]), { view: [16, 50] });
add('Owl', EASY, '#8a6a45', p => { p.start('diamond').pre('Fold in half from side to side, then unfold.', [[[0, -1], [0, 1], [-.5, 0]]]); p.sym('Fold both side corners in a little.', [-.6, 1], [-.6, -1], [-.95, 0]); p.sym('Fold both sides in once more: the wings. The white in between is the breast.', [-.24, .76], [-.46, -.5], [-.6, 0]);
  p.fold('Fold the top corner down for the beak. The corners at the sides become the ears.', [-1, .76], [1, .76], [0, .95]); p.fold('Fold the head down over the breast.', [-1, .34], [1, .34], [0, .7]); p.fold('Fold it back up a little lower, so that the head overlaps the wings.', [-1, .22], [1, .22], [0, -.05], 2);
  p.fold('Fold the bottom corner up: the feet.', [-1, -.6], [1, -.6], [0, -.95]); p.pose(UP, 90, 0, 0); }, { view: [16, 10] });
add('Crow', MID, '#2b2d33', p => { fishBase(p); onSide(p); tuck(p, false, .3, [[40, .34], [-35]], ['Push the front end up a little inside: the neck.', 'Tuck its tip forward and down: head and beak.']); p.rot('Tilt it: a crow sits upright.', 20); p.pose(UP, 90, 0, 0); fins(p, 'wings', 24); }, { view: [28, 14] });
export default list;
