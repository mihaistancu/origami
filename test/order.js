// Looks at the mesh that is drawn: wherever panels lie on top of each other after a step, are they still in the right order, also
// between the points of the mesh and right beside the spots where layers are squeezed together?
import { registerHooks } from 'module';
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: new URL('../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(name, context) });
const { compile, ap } = await import('../js/engine.js'), { MODELS } = await import('../js/models/index.js'), { PaperMesh } = await import('../js/mesh.js');
const LIMIT = .25;   // layers
const only = process.argv.slice(2), bad = []; let worst = 0, spots = 0;
const area = Q => Q.reduce((s, p, i) => { const q = Q[(i + 1) % Q.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0);
for (const m of MODELS) {
  if (only.length && !only.includes(m.id)) continue; const figure = compile(m);
  for (const M of [...figure.before, figure]) { const paper = new PaperMesh(M, '#f00'); for (let s = M.from || 0; s < (M.to || M.n); s++) {
    const act = M.acts(s).at(-1), body = paper.body(act); body.ready(M, act); const shift = body.known.get(act).c.z, flat = body.flat, P = M.press(act.into), k = P.k;
    const folded = M.faces.map(f => f.poly.map(v => ap(f.M[k], v))), side = folded.map(Q => Math.sign(area(Q))), parts = M.faces.map(() => []);
    const box = folded.map(Q => [0, 1].flatMap(d => [Math.min(...Q.map(v => v[d])), Math.max(...Q.map(v => v[d]))]));
    for (let q = 0; q < flat.length; q += 3) { const i = body.vf[flat[q]][0]; parts[i].push([0, 1, 2].map(d => { const j = flat[q + d], v = body.vf[j], c = ap(M.faces[i].M[k], [v[1], v[2]]); return [c[0], c[1], shift[j]]; })); }
    const covers = (i, u, v) => { const b = box[i], Q = folded[i]; return u >= b[0] && u <= b[1] && v >= b[2] && v <= b[3] && Q.every((p, j) => { const q = Q[(j + 1) % Q.length]; return ((q[0] - p[0]) * (v - p[1]) - (q[1] - p[1]) * (u - p[0])) * side[i] > -1e-9; }); };
    const height = (i, u, v) => {
      for (const [a, b, c] of parts[i]) { const D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(D) < 1e-14) continue; const f = ((u - a[0]) * (c[1] - a[1]) - (v - a[1]) * (c[0] - a[0])) / D, g = ((b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0])) / D; if (f >= -1e-9 && g >= -1e-9 && f + g <= 1 + 1e-9) return P.high(i, u, v) + a[2] * (1 - f - g) + b[2] * f + c[2] * g; }
      return null;
    };
    const seen = new Set(); let most = 0, where = '';
    for (const Q of folded) {
      const c = [0, 1].map(d => Q.reduce((t, v) => t + v[d], 0) / Q.length);
      Q.forEach((v, j) => { const w = Q[(j + 1) % Q.length]; for (const e of [v, [(v[0] + w[0]) / 2, (v[1] + w[1]) / 2]]) for (const t of [.02, .06, .15, .4, .7, 1]) {
        const x = e[0] + (c[0] - e[0]) * t, y = e[1] + (c[1] - e[1]) * t, key = x.toFixed(4) + ',' + y.toFixed(4); if (seen.has(key)) continue; seen.add(key); spots++; const tops = new Map();
        for (const [i, z] of M.faces.map((_, i) => [i, P.level[i]]).filter(([i]) => covers(i, x, y)).sort((a, b) => a[1] - b[1])) { const h = height(i, x, y); if (h === null) continue; const top = tops.get(P.part[i]); if (top && z > top[1] + .01 && top[2] - h > most) { most = top[2] - h; where = `panels ${top[0]} and ${i} at ${key}`; } if (!top || h > top[2]) tops.set(P.part[i], [i, z, h]); }
      } });
    }
    worst = Math.max(worst, most); if (most > LIMIT) bad.push(`${m.name}: after step ${s + 1} layers lie up to ${most.toFixed(1)} layers out of order, ${where}`);
  } }
}
console.log(`${spots} spots on the drawn paper, layers out of order by at most ${worst.toFixed(2)} layers`);
if (!spots) bad.push('nothing was checked'); if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
