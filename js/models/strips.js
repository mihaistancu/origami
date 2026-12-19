// Figures folded from one long strip. Each bend is a real diagonal fold of everything
// still to come, so a letter is just the path its centre line takes.
const W = 0.24;
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
export function strip(p, path, w = W) {
  const folds = [], d0 = unit(path[0], path[1]); let len = w / 2;
  for (let i = 1; i < path.length; i++) {
    len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (i === path.length - 1) break;
    const d = unit(path[i - 1], path[i]), e = unit(path[i], path[i + 1]), dot = d[0] * e[0] + d[1] * e[1];
    if (dot < -0.9999) { const o = [path[i][0] + d[0] * w / 2, path[i][1] + d[1] * w / 2]; folds.push([o, [o[0] - d[1], o[1] + d[0]], d, e, true]); len += w; }
    else folds.push([path[i], [path[i][0] + d[0] + e[0], path[i][1] + d[1] + e[1]], d, e, false]);
  }
  len += w / 2;
  const s = [path[0][0] - d0[0] * w / 2, path[0][1] - d0[1] * w / 2], n = [-d0[1] * w / 2, d0[0] * w / 2];
  const e = [s[0] + d0[0] * len, s[1] + d0[1] * len], far = [e[0] - d0[0] * w / 4, e[1] - d0[1] * w / 4 + 1e-3];
  p.start([[s[0] - n[0], s[1] - n[1]], [e[0] - n[0], e[1] - n[1]], [e[0] + n[0], e[1] + n[1]], [s[0] + n[0], s[1] + n[1]]]);
  const name = v => { const a = (Math.atan2(v[1], v[0]) * 180 / Math.PI + 360) % 360; return ['to the right', 'up and to the right', 'straight up', 'up and to the left', 'to the left', 'down and to the left', 'straight down', 'down and to the right'][Math.round(a / 45) % 8]; };
  for (const [a, b, d, v, back] of folds)
    p.fold(back ? `Fold the strip straight back on itself so it runs ${name(v)}.` : `Fold the strip over on a slant so it runs ${name(v)}.`, a, b, [a[0] + d[0] * 0.2, a[1] + d[1] * 0.2], 0, { paper: far });
}
const G = {
  A: [[0, 0], [.5, 1.6], [1, 0], [.8, .64], [.2, .64]], B: [[0, 0], [0, 1.6], [.7, 1.6], [.7, .8], [0, .8], [.9, .8], [.9, 0], [0, 0]],
  C: [[.9, 1.6], [0, 1.6], [0, 0], [.9, 0]], D: [[0, 0], [0, 1.6], [.6, 1.6], [.95, 1.2], [.95, .4], [.6, 0], [0, 0]],
  E: [[.9, 1.6], [0, 1.6], [0, .8], [.7, .8], [0, .8], [0, 0], [.9, 0]], F: [[.9, 1.6], [0, 1.6], [0, .8], [.7, .8], [0, .8], [0, 0]],
  G: [[.9, 1.6], [0, 1.6], [0, 0], [.9, 0], [.9, .75], [.45, .75]], H: [[0, 0], [0, 1.6], [0, .8], [.9, .8], [.9, 1.6], [.9, 0]],
  I: [[0, 0], [.8, 0], [.4, 0], [.4, 1.6], [0, 1.6], [.8, 1.6]], J: [[.9, 1.6], [.9, 0], [0, 0], [0, .5]],
  K: [[0, 0], [0, 1.6], [0, .8], [.85, 1.6], [0, .8], [.85, 0]], L: [[0, 1.6], [0, 0], [.9, 0]],
  M: [[0, 0], [0, 1.6], [.6, .7], [1.2, 1.6], [1.2, 0]], N: [[0, 0], [0, 1.6], [.95, 0], [.95, 1.6]],
  O: [[0, 0], [0, 1.6], [.95, 1.6], [.95, 0], [0, 0]], P: [[0, 0], [0, 1.6], [.85, 1.6], [.85, .8], [0, .8]],
  Q: [[1.25, -.3], [.95, 0], [0, 0], [0, 1.6], [.95, 1.6], [.95, 0]], R: [[0, 0], [0, 1.6], [.85, 1.6], [.85, .8], [.15, .8], [.9, 0]],
  S: [[.9, 1.6], [0, 1.6], [0, .8], [.9, .8], [.9, 0], [0, 0]], T: [[0, 1.6], [1, 1.6], [.5, 1.6], [.5, 0]],
  U: [[0, 1.6], [0, 0], [.9, 0], [.9, 1.6]], V: [[0, 1.6], [.5, 0], [1, 1.6]], W: [[0, 1.6], [.35, 0], [.75, 1.1], [1.15, 0], [1.5, 1.6]],
  X: [[0, 0], [1, 1.6], [.5, .8], [0, 1.6], [1, 0]], Y: [[0, 1.6], [.5, .8], [1, 1.6], [.5, .8], [.5, 0]], Z: [[0, 1.6], [.95, 1.6], [0, 0], [.95, 0]],
};
const N = {
  0: [[.5, 0], [.25, 0], [0, .35], [0, 1.25], [.25, 1.6], [.65, 1.6], [.9, 1.25], [.9, .35], [.65, 0], [.3, 0]], 1: [[0, 1.2], [.4, 1.6], [.4, 0]],
  2: [[0, 1.6], [.9, 1.6], [.9, .8], [0, .8], [0, 0], [.9, 0]], 3: [[0, 1.6], [.9, 1.6], [.9, .8], [.25, .8], [.9, .8], [.9, 0], [0, 0]],
  4: [[0, 1.6], [0, .7], [.98, .7], [.65, .7], [.65, 1.6], [.65, 0]], 5: [[.85, 1.6], [0, 1.6], [0, .9], [.6, .9], [.9, .6], [.9, .3], [.6, 0], [0, 0]],
  6: [[.9, 1.6], [0, 1.6], [0, 0], [.9, 0], [.9, .8], [.1, .8]], 7: [[0, 1.6], [.95, 1.6], [.3, 0]],
  8: [[0, .8], [0, 1.6], [.9, 1.6], [.9, .8], [0, .8], [0, 0], [.9, 0], [.9, .8]], 9: [[0, 0], [.9, 0], [.9, 1.6], [0, 1.6], [0, .8], [.8, .8]],
};
const ngon = (n, r, k = 1, a0 = 90) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + i * k * 360 / n) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; });
const close = P => { const a = P[0], b = P[1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [m, ...P.slice(1, -1), a, m]; };
const shapes = [
  ['Triangle Ring', close(ngon(3, 1))], ['Square Ring', close(ngon(4, 1, 1, 45))], ['Pentagon Ring', close(ngon(5, 1))], ['Hexagon Ring', close(ngon(6, 1))], ['Octagon Ring', close(ngon(8, 1, 1, 22.5))],
  ['Five-Pointed Star', close(ngon(5, 1.1, 2))], ['Seven-Pointed Star', close(ngon(7, 1.2, 3)), .18], ['Eight-Pointed Star', close(ngon(8, 1.2, 3)), .17],
  ['Lightning Bolt', [[.5, 1.5], [0, .7], [.6, .85], [.05, -.1]]], ['Staircase', [[0, 0], [0, .45], [.5, .45], [.5, .95], [1, .95], [1, 1.45], [1.5, 1.45]]],
  ['Mountain Range', [[0, 0], [.4, .8], [.75, .25], [1.2, 1.2], [1.8, 0]]], ['Square Spiral', [[.75, .75], [.75, 1.1], [.35, 1.1], [.35, .4], [1.15, .4], [1.15, 1.5], [0, 1.5], [0, 0], [1.5, 0]]],
  ['Strip House', [[.45, 0], [0, 0], [0, .8], [.6, 1.35], [1.2, .8], [1.2, 0], [.75, 0]]], ['Strip Heart', [[.1, .1], [.85, .85], [.85, 1.2], [.6, 1.45], [.3, 1.45], [0, 1.15], [-.3, 1.45], [-.6, 1.45], [-.85, 1.2], [-.85, .85], [.1, -.1]], .2],
  ['Arrow', [[0, 0], [0, 1.5], [-.45, 1.05], [0, 1.5], [.45, 1.05]]], ['Tick Mark', [[0, .5], [.4, 0], [1.1, 1.3]]], ['Strip Fish', [[1.4, .45], [.35, -.3], [-.15, 0], [.35, .3], [1.4, -.45]]],
  ['Strip Crown', [[.6, 0], [0, 0], [0, .9], [.35, .45], [.6, 1.05], [.85, .45], [1.2, .9], [1.2, 0], [.6, 0]], .18], ['Pennant', [[0, 0], [0, 1.6], [1, 1.25], [0, .9]]],
  ['Hourglass', [[.5, 1.5], [0, 1.5], [1, 0], [0, 0], [1, 1.5], [.5, 1.5]], .2],
];
const shade = ['#e8503a', '#f2a81d', '#3f8fd2', '#7b5cc4', '#e7709f', '#7fb53b'];
const make = (name, cat, path, i, w) => ({ name, cat, color: shade[i % 6], up: 'color', paper: 'strip', start: 'Start with one long paper strip, coloured side up.', build: p => strip(p, path, w) });
export default [
  ...shapes.map(([n, path, w], i) => make(n, 'Strip Figures', path, i, w)),
  ...Object.entries(G).map(([c, path], i) => make('Letter ' + c, 'Strip Letters', path, i)),
  ...Object.entries(N).map(([c, path], i) => make('Number ' + c, 'Strip Letters', path, i + 2)),
];
