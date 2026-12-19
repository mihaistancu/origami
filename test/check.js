// Folds every model and checks that the paper never tears, stretches or jumps.
import { compile } from '../js/engine.js';
import { MODELS, CATEGORIES } from '../js/models/index.js';
const bad = [], ids = new Set(); let steps = 0, worst = 0;
for (const m of MODELS) {
  const err = s => bad.push(`${m.name}: ${s}`);
  if (ids.has(m.id)) err('duplicate id'); ids.add(m.id);
  if (!CATEGORIES.some(c => c.name === m.cat)) err('unknown category ' + m.cat);
  let M; try { M = compile(m); } catch (e) { err(e.message); continue; }
  steps += M.n;
  if (M.tangled) err(`${M.tangled} edges shared by more than two facets`);
  { const a = f => { let s = 0; f.v.forEach((v, i) => { const p = M.V[v], q = M.V[f.v[(i + 1) % f.v.length]]; s += p[0] * q[1] - p[1] * q[0]; }); return s / 2; }, sm = M.faces.filter(f => a(f) < 1e-6); if (sm.length) err(`${sm.length} sliver facets`); }
  for (let i = 0; i < M.n; i++) {
    const s = M.steps[i];
    if (!s.text) err(`step ${i + 1} has no text`);
    const keyed = s.kind === 'keys' || s.solve;
    for (const t of keyed ? [0, 1] : [0, .13, .5, .81, 1]) { const g = M.gap(i, t); if (!(g < 2e-4)) { err(`step ${i + 1} tears by ${g.toFixed(4)} at ${t}`); break; } }
    if (keyed) { const k = M._solve(i).strain; worst = Math.max(worst, k); if (!(k < .03)) err(`step ${i + 1} stretches by ${k.toFixed(3)}`); }
    const A = M.sample(i, 1); if (!A.every(Number.isFinite)) err(`step ${i + 1} is not finite`);
    if (i < M.n - 1) { const B = M.sample(i + 1, 0); let d = 0; A.forEach((x, k) => { d = Math.max(d, Math.abs(x - B[k])); }); if (d > 1e-3) err(`jump of ${d.toFixed(4)} between steps ${i + 1} and ${i + 2}`); }
    for (const t of [.25, .5, .75]) { const C = M.sample(i, t), D = M.sample(i, t + .001); let d = 0; C.forEach((x, k) => { d = Math.max(d, Math.abs(x - D[k])); }); if (d > .05 * Math.max(1, s.inner?.length || 0, s.moves?.length || 0, s.to - s.from + 1 || 0)) err(`step ${i + 1} is not smooth at ${t} (${d.toFixed(3)})`); }
  }
}
console.log(`${MODELS.length} models, ${steps} steps, worst flex ${worst.toFixed(4)}`);
for (const c of CATEGORIES) console.log(`  ${String(MODELS.filter(m => m.cat === c.name).length).padStart(3)}  ${c.name}`);
if (bad.length) { console.error(`\n${bad.length} problems\n` + bad.join('\n')); process.exit(1); }
console.log('All folds check out.');
