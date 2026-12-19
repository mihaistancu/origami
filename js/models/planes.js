import { rect } from '../engine.js';
// Paper planes from a portrait sheet. The options describe how the nose is built up
// and where the wings hinge; the folds are then worked out on the actual paper.
function plane(p, o) {
  const w = o.w || 0.75, h = o.h || 1; let top = h;
  p.start(rect(w, h));
  p.pre('Fold the sheet in half lengthwise, then unfold it.', [[[0, -1], [0, 1], [-.4, 0]]]);
  for (const d of o.roll || []) { p.fold(d > .3 ? 'Fold the top edge down.' : 'Fold a narrow band down from the top.', [-1, top - d], [1, top - d], [0, top - .01]); top -= d; }
  let first = true;
  for (const s of o.nose || []) {
    if (s.deg) { // bring each top corner in, hinging at the nose, deg from the centre line
      const t = s.deg * Math.PI / 180, gap = s.gap || 0, a = [-gap, top], b = [-gap - Math.sin(t), top - Math.cos(t)];
      p.sym(s.text || (first ? 'Fold the top corners in to the centre line.' : 'Fold the slanted edges in towards the centre again.'), a, b, s.m || [-w + .01, top - .02], s.n);
      first = false;
    } else if (s.tip) { p.fold(s.text || 'Fold the point down.', [-1, top - s.tip], [1, top - s.tip], [0, top - .01]); top -= s.tip; if (s.up) { p.fold('Fold the tip back up to lock the flaps.', [-1, s.up], [1, s.up], [0, top - s.tip + .01], 1); } }
    else if (s.back) { p.back('Fold the point behind.', [-1, top - s.back], [1, top - s.back], [0, top - .01]); top -= s.back; }
  }
  p.fold('Fold the plane in half along the centre line.', [0, -1], [0, 1], [-.1, -h + .05]);
  const [n, t] = o.wing, a = [n, top], b = [t, -h], far = p.extreme(a, b);
  p.folds('Fold one wing down towards you and the other away from you.', [[a, b, far, 1], [a, b, far, 1, { back: true }]]);
  const lift = o.dihedral || 84, items = [{ a, b, m: refl(a, b, far), n: 1, deg: lift }, { a, b, m: refl(a, b, far), n: 1, deg: lift, back: true }];
  p.lift('Open both wings out level.', items);
  p.pose('Turn it upright, ready to throw.', 0, -90, 0);
  p.pose('Point the nose away and let it fly.', -8, 0, 0);
}
function refl(a, b, m) { const dx = b[0] - a[0], dy = b[1] - a[1], k = 2 * ((m[0] - a[0]) * -dy + (m[1] - a[1]) * dx) / (dx * dx + dy * dy); return [m[0] + k * dy, m[1] - k * dx]; }
const C = { deg: 45 }, L = [
  ['Classic Dart', { nose: [C, { deg: 22.5, m: [-.6, .3] }], wing: [.03, .22] }],
  ['Simple Glider', { nose: [C], wing: [.06, .2] }],
  ['Needle', { nose: [C, { deg: 22.5, m: [-.6, .3] }, { deg: 11.25, m: [-.37, .1] }], wing: [.02, .12] }],
  ['Blunt-Nose Glider', { nose: [C, { tip: .3 }], wing: [.12, .2] }],
  ['Lock-Nose Glider', { nose: [C, { tip: .85, text: 'Fold the whole point down like an envelope flap.' }, { deg: 45, gap: .12, m: [-.72, .13] }], wing: [.14, .22] }],
  ['Heavy-Nose Glider', { roll: [.22, .22], nose: [{ deg: 45 }], wing: [.08, .2] }],
  ['Flying Wing', { roll: [.5, .25, .2], nose: [], wing: [.14, .14] }],
  ['Wide Delta', { roll: [.35], nose: [C], wing: [.05, .14] }],
  ['Stunt Plane', { nose: [C, { tip: .5 }], wing: [.16, .16] }],
  ['Arrow Jet', { nose: [{ deg: 30, text: 'Fold the top corners in on a steep slant.' }], wing: [.04, .16] }],
  ['Swift', { h: 1.2, w: .6, nose: [C, { deg: 22.5, m: [-.45, .68] }], wing: [.04, .18] }],
  ['Square Glider', { w: 1, h: 1, nose: [C, { tip: .5 }], wing: [.15, .25] }],
  ['Long-Range Dart', { h: 1.2, w: .6, nose: [C, { deg: 22.5, m: [-.45, .68] }, { deg: 11.25, m: [-.28, .5] }], wing: [.02, .14] }],
  ['Canard', { nose: [C, { back: .35 }], wing: [.15, .2] }],
  ['Cargo Plane', { w: .85, roll: [.15, .15, .15], nose: [], wing: [.22, .22] }],
  ['Manta', { w: 1, h: .8, roll: [.2], nose: [C], wing: [.05, .1] }],
  ['Kestrel', { nose: [{ deg: 55, text: 'Fold the top corners in on a shallow slant.' }, { tip: .22 }], wing: [.13, .26] }],
  ['Concorde', { h: 1.25, w: .62, nose: [{ deg: 35, text: 'Fold the top corners in on a steep slant.' }, { deg: 17.5, m: [-.5, .55] }], wing: [.03, .2] }],
  ['Barn Swallow', { w: .9, h: .9, nose: [C, { deg: 22.5, m: [-.7, .05] }], wing: [.05, .2] }],
  ['Night Owl', { w: 1, h: .75, roll: [.18, .18], nose: [], wing: [.12, .3] }],
];
const c = ['#3f8fd2', '#e8503a', '#f2a81d', '#7fb53b', '#7b5cc4'];
export default L.map(([name, o], i) => ({ name, cat: 'Paper Planes', color: c[i % 5], view: [142, 30], start: 'Start with a rectangular sheet, short edge at the top.', build: p => plane(p, o) }));
