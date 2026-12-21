// Looks at the paper that is drawn: it is a solid body, so it has to be closed. Every side of every triangle needs exactly one partner.
import { registerHooks } from 'module';
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: new URL('../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(name, context) });
const { compile } = await import('../js/engine.js'), { MODELS } = await import('../js/models/index.js'), { PaperMesh } = await import('../js/mesh.js');
const only = process.argv.slice(2), bad = [], N = 2 ** 22; let bodies = 0;
for (const m of MODELS) {
  if (only.length && !only.includes(m.id)) continue; const figure = compile(m);
  for (const M of [...figure.before, figure]) { const paper = new PaperMesh(M, '#f00'), seen = new WeakSet(); for (let s = M.from || 0; s < (M.to || M.n); s++) for (const act of M.acts(s)) {
    const b = paper.body(act); if (seen.has(b)) continue; seen.add(b); bodies++;
    const A = b.geo.index.array, R = b.behind.index.array, side = b.geo.attributes.side.array, count = new Map(), id = k => k < A.length ? b.src[A[k]] * 2 + (side[A[k]] > 0 ? 1 : 0) : b.src[R[k - A.length]] * 2; if (b.n * 8 > N * 2) throw Error('too many points for this test');
    for (let k = 0; k < A.length + R.length; k += 3) { const q = [id(k), id(k + 1), id(k + 2)]; if (q[0] === q[1] || q[1] === q[2] || q[2] === q[0]) continue; for (let d = 0; d < 3; d++) { const e = q[d] * N + q[(d + 1) % 3]; count.set(e, (count.get(e) || 0) + 1); } }
    let open = 0; for (const [e, c] of count) { const v = e % N, u = (e - v) / N; if (c !== (count.get(v * N + u) || 0)) open++; }
    if (open) bad.push(`${m.name}: in step ${s + 1} the paper is open along ${open} sides`);
  } }
}
console.log(`${bodies} bodies of paper looked at, ${bad.length ? bad.length + ' of them open' : 'all of them closed'}`);
if (!bodies) bad.push('nothing was checked'); if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
