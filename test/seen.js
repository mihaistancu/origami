// Is every fold made on the side that the viewer sees? node test/seen.js crane
// For every movement of the hands: how much of the moving paper can be seen from where the viewer stands, and how much from the opposite side. If most
// of it shows only from behind, the piece should have been turned over first. Only the open sheet closing into its base moves on both sides alike.
import { registerHooks } from 'module';
const root = new URL('../', import.meta.url); registerHooks({ resolve: (s, c, n) => s === 'three' ? { url: new URL('vendor/three.module.js', root).href, shortCircuit: true } : n(s, c) });
const { Story } = await import('../js/engine.js'), { MODELS } = await import('../js/models/index.js'), { View, turns } = await import('../js/view.js'), only = process.argv.slice(2), N = 110, LEAST = .4; let bad = 0;
// how much of the panels in move can be seen from there (sg: 1 from the viewer's side, -1 from the other one); a small picture with depth
function seen(P, M, move, side, sg) {
  const [az, el] = side.map(x => x * Math.PI / 180), sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el), Q = []; let lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (let c = 0; c < P.length; c += 3) { const x = P[c], y = P[c + 2], w = -P[c + 1], q = [x * ca - w * sa, -x * sa * se + y * ce - w * ca * se, (x * sa * ce + y * se + w * ca * ce) * sg]; Q.push(q); for (let d = 0; d < 2; d++) { lo[d] = Math.min(lo[d], q[d]); hi[d] = Math.max(hi[d], q[d]); } }
  const s = N / 2.2, Z = new Float32Array(N * N).fill(-1e9), id = new Int32Array(N * N).fill(-1), mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2;
  M.faces.forEach((f, i) => { const R = f.v.map((_, j) => Q[f.start + j]).map(q => [(q[0] - mx) * s + N / 2, (q[1] - my) * s + N / 2, q[2]]);
    for (let j = 1; j + 1 < R.length; j++) { const [a, b, c] = [R[0], R[j], R[j + 1]], D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(D) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(N - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(N - 1, Math.max(a[0], b[0], c[0])); x++) {
        const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D; if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue; const z = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v; if (z > Z[y * N + x]) { Z[y * N + x] = z; id[y * N + x] = i; } } } });
  let n = 0; for (const i of id) if (i >= 0 && move[i]) n++; return n / s / s;
}
for (const m of MODELS) { if (only.length && !only.includes(m.id)) continue; const S = new Story(m), V = new View(S); let least = 1, where = 0;
  for (let i = 0; i < S.n; i++) { const s = S.steps[i]; if (turns(s) || s.kind === 'hold') continue; const [p, j] = S.where[i], M = S.parts[p], A = M.acts(j); let t0 = 0;
    const groups = s.kind === 'q' ? s.l1.filter((l, k) => !s.l0[k] || s.l0[k].ang !== l.ang) : null;
    // what turns about one and the same line is moved by one hand
    const line = l => { const s = l.d[0] < -1e-6 || Math.abs(l.d[0]) < 1e-6 && l.d[1] < 0 ? -1 : 1; return [l.d[0] * s, l.d[1] * s, (l.o[0] * l.d[1] - l.o[1] * l.d[0]) * s].map(x => Math.round(x * 1e3) + 0).join(); }, hands = groups && [...new Set(groups.map(line))].map(k => groups.filter(l => line(l) === k).map(l => l.id));
    const jobs = hands ? hands.map(ids => [0, 1, M.faces.map(f => ids.some(id => f.tags.has(id)))]) : A.map((a, q) => { const w = [t0 / A.T, (t0 + a.T) / A.T]; t0 += a.T; const id = s.kind === 'pre' ? s.inner[q >> 1].move.id : s.kind === 'flat' ? s.moves[q].id : s.kind === 'keys' ? s.parts[q].id : null; return [...w, M.faces.map(f => id ? f.tags.has(id) : f.M[s.k1].some((x, k) => Math.abs(x - f.M[s.k0][k]) > 1e-6))]; });
    jobs.forEach(([a, b, mv], q) => { let F = 0, B = 0; for (let k = 0; k <= 10; k++) { const t = Math.max(1e-6, Math.min(1 - 1e-6, a + (b - a) * (.001 + .998 * k / 10))), P = M.sample(j, t), side = V.at(i + t).side; F += seen(P, M, mv, side, 1); B += seen(P, M, mv, side, -1); }
      const r = F / (F + B || 1); if (r < least) { least = r; where = i + 1; } if (r < LEAST) { bad++; console.log(`${m.name}: step ${i + 1}, movement ${q + 1}: only ${(r * 100).toFixed(0)}% of what one sees of the moving paper is on the viewer's side`); } }); }
  console.log(`${m.name}: of the moving paper that can be seen at all, at least ${(least * 100).toFixed(0)}% is seen from the viewer's side (step ${where})`); }
process.exit(bad ? 1 : 0);
