import { corrugation, rect } from '../engine.js';
// Corrugations: straight pleats crossed by zigzags. Every facet stays rigid.
const rep = (a, n) => Array.from({ length: n }, (_, i) => a[i % a.length]);
const make = (name, o, color, view = [24, 46]) => ({
  name, cat: 'Corrugations', color, up: 'color', view, level: 'Advanced', start: 'Start with a flat sheet. All the creases will move at once.',
  build: p => {
    const { facets, fn } = corrugation({ ...o, half: o.half || 1, clipTo: o.clip === false ? null : o.clip || rect(1, 1) });
    p.sheet(facets, fn); const f = o.open || .62;
    p.bend('Pinch the zigzag creases, alternating mountain and valley.', 0, .22);
    p.bend('Push in from the sides. The pleats rise together.', .22, f);
    p.bend('Keep pressing until the sheet packs up tight.', f, .98);
    p.bend('Let go and it springs open into its resting shape.', .98, f);
  },
});
// a zigzag across a 2 x 2 sheet with n segments
const zig = (n, g, w, x = {}) => { const t = Array.isArray(g) ? g : [g, -g], L = (x.len || 2.5) / n; return { segs: Array(n + 2).fill(L), turns: rep(t, n + 1), w, half: Math.ceil(1.35 / w) * w, ...x }; };
const ring = (n, g, L, w, half, x = {}) => ({ segs: Array(n).fill(L), turns: Array(n - 1).fill(g), w, half, clip: false, ...x });
const c = ['#3f8fd2', '#e8503a', '#7fb53b', '#f2a81d', '#7b5cc4', '#e7709f'];
const L = [
  ['Miura Map Fold', zig(8, 12, .25)], ['Steep Miura', zig(8, 25, .25, { len: 2.9 })], ['Fine Miura', zig(12, 18, .16, { len: 2.8 })], ['Broad Miura', zig(5, 15, .4)],
  ['Herringbone', zig(14, 30, .2, { len: 3.2 })], ['Long-Pleat Miura', zig(4, 20, .125)], ['Shallow Ripple', zig(10, 6, .2)], ['Chevron', { segs: [2, 2], turns: [25], w: .16, half: 2.08 }],
  ['Double Chevron', { segs: [1.3, .8, 1.3], turns: [22, -22], w: .16, half: 1.76 }], ['Arch', zig(9, [5, 5, -10], .2, { len: 3, half: 1.2 })], ['Barrel Vault', zig(13, [4, 4, -8], .2, { len: 3, half: 1.2 })],
  ['Rolling Wave', { segs: rep([.22], 13), turns: [5, 5, 5, -5, -5, -5, -5, -5, -5, 5, 5, 5], w: .2, half: 1.2 }], ['Serpentine', { segs: rep([.24], 12), turns: [5, 5, -5, -5, -5, -5, 5, 5, 5, 5, -5], w: .16, half: 1.28 }],
  ['Uneven Zigzag', { segs: rep([.35, .17], 11), turns: rep([20, -20], 10), w: .2, half: 1.3 }], ['Crossed Pleats', { segs: rep([.4, .3, .3], 9), turns: rep([12, -12, 0.001], 8), w: .2, half: 1.3 }], ['Fading Zigzag', { segs: rep([.3], 9), turns: [30, -30, 22, -22, 15, -15, 8, -8], w: .2, half: 1.3 }],
  ['Paper Arc', ring(7, 6, .42, .12, .36)], ['Rainbow', ring(10, 5, .34, .1, .4)], ['Horseshoe', ring(12, 6, .3, .1, .3)], ['Paper Ruff', ring(17, 5, .26, .08, .24)],
  ['Fluted Collar', ring(14, 4, .3, .12, .48)], ['Half Moon', ring(9, 7, .36, .14, .42)], ['Corner Pleats', { segs: [1, 1], turns: [38], w: .12, half: .48, clip: false }], ['Pleated Bracket', { segs: [.7, .9, .7], turns: [35, 35], w: .1, half: .4, clip: false }],
  ['S-Curve', { segs: rep([.32], 11), turns: [7, 7, 7, 7, 7, -7, -7, -7, -7, -7], w: .1, half: .4, clip: false }], ['Paper Snake', { segs: rep([.34], 14), turns: rep([14, 14, -14, -14], 13), w: .09, half: .27, clip: false }],
  ['Accordion', { segs: [2], turns: [], w: .2 }], ['Fine Accordion', { segs: [2], turns: [], w: .1 }],
];
export default L.map(([n, o], i) => make(n, o, c[i % 6]));
