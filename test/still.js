// The piece keeps still while it is folded: node test/still.js crane
// The middle of the piece is in the middle of the picture after every step (within .1 mm; the sheet is 150 mm wide) and never far from it in between. During a fold the direction and
// the distance of the view may not change, and the piece as a whole glides in one straight line, never back and never faster than the hands. Some part of the piece keeps still (within
// 6 mm) in the hands while they move another; a turn happens on the spot (the middle strays by less than 10 mm); and the paper stays inside the picture all the time.
import { registerHooks } from 'module';
const root = new URL('../', import.meta.url); registerHooks({ resolve: (s, c, n) => s === 'three' ? { url: new URL('vendor/three.module.js', root).href, shortCircuit: true } : n(s, c) });
const { Story } = await import('../js/engine.js'), { MODELS } = await import('../js/models/index.js'), { View, zoom, turns } = await import('../js/view.js'), only = process.argv.slice(2); let bad = 0;
for (const m of MODELS) {
  if (only.length && !only.includes(m.id)) continue; const S = new Story(m), V = new View(S), err = t => { bad++; console.log(`${m.name}: ${t}`); }; let most = 0, where = '', sway = 0, rest = 0, wide = 0, wideAt = '', fast = 0, fastAt = '', out = [0, 0, 0];
  for (let i = 0; i < S.n; i++) {
    const [p, j] = S.where[i], M = S.parts[p], turn = turns(S.steps[i]), A = V.at(i + 1e-9); let r0 = 0, r1 = 0, far = 0, was = null, went = 0; const way = S.box[i + 1].c.map((x, d) => x - S.box[i].c[d]), long = Math.hypot(...way); const K = Math.max(12, Math.min(40, Math.ceil(M.seconds(j) * 5)));
    for (let k = 0; k <= K; k++) {
      const t = k / K, P = M.sample(j, t), v = V.at(i + t), z = zoom(v.r), [az, el] = v.side.map(x => x * Math.PI / 180), sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el), mid = [0, 0, 0], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      if (!turn && k < K && JSON.stringify([v.r, v.side]) !== JSON.stringify([A.r, A.side])) { err(`step ${i + 1}: the view changes while paper is folded`); break; }
      if (!turn) { const go = v.c.map((x, d) => x - S.box[i].c[d]), on = long > 1e-6 ? go.reduce((s, x, d) => s + x * way[d], 0) / long : 0, off = Math.sqrt(Math.max(0, go.reduce((s, x) => s + x * x, 0) - on * on)); if (off > 1e-5 || on < went - 1e-6 || on > long + 1e-6) { err(`step ${i + 1}: the piece does not glide in one straight line`); break; }
        const speed = k ? (on - went) * z * 75 / (M.seconds(j) / K) : 0; if (speed > fast) { fast = speed; fastAt = `step ${i + 1}`; } went = on; }
      for (let c = 0; c < P.length; c += 3) {
        const x = (P[c] - v.c[0]) * z, y = (P[c + 2] - v.c[2]) * z, w = -(P[c + 1] - v.c[1]) * z; for (let d = 0; d < 3; d++) mid[d] += P[c + d] * 3 / P.length;
        const deep = x * sa * ce + y * se + w * ca * ce, right = x * ca - w * sa, up = -x * sa * se + y * ce - w * ca * se;
        for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], P[c + d]); hi[d] = Math.max(hi[d], P[c + d]); }
        [[1.5, 0], [1, 1], [.65, 2]].forEach(([a, q]) => { const f = 1 / Math.tan(16 * Math.PI / 180), D = 5.5 * Math.max(1, 1.02 / Math.min(1.4, a)) * 1.12 - deep, X = Math.abs(right * f / a / D), Y = up * f / D, o = Math.max(X, Y > 0 ? Y / .85 : 0, Y < 0 ? -Y : 0); if (o > out[q]) { out[q] = o; if (o > most) { most = o; where = `step ${i + 1} at ${t.toFixed(2)}`; } } });
      }
      { const off = Math.hypot(...lo.map((x, d) => (x + hi[d]) / 2 - v.c[d])) * z * 75; if (!turn && (!k || k === K)) rest = Math.max(rest, off); if (!turn && off > wide) { wide = off; wideAt = `step ${i + 1} at ${t.toFixed(2)}`; } }
      if (turn) { const off = Math.hypot(...mid.map((x, d) => x - v.c[d])) * z * 75; if (!k) r0 = off; r1 = off; far = Math.max(far, off); }
    }
    if (turn) sway = Math.max(sway, far - Math.max(r0, r1));
  }
  // in every movement of the hands some panel stays where it is; only when the sheet collapses into its base all of them have to move
  let loose = 0; for (let i = 0; i < S.n; i++) {
    const [p, j] = S.where[i], M = S.parts[p], A = M.acts(j); if (turns(S.steps[i]) || /collapse|gather/.test(S.steps[i].motion?.type)) continue; let t0 = 0;
    A.forEach((a, q) => {
      const far = new Float64Array(M.faces.length); let P0 = null; for (let k = 0; k <= 10; k++) { const P = M.sample(j, Math.max(1e-6, Math.min(1 - 1e-6, (t0 + a.T * Math.max(1e-4, Math.min(1 - 1e-4, k / 10))) / A.T)), new Float32Array(M.corners.length * 3)); P0 ||= P; M.corners.forEach(([f], c) => { const d = Math.hypot(P[c * 3] - P0[c * 3], P[c * 3 + 1] - P0[c * 3 + 1], P[c * 3 + 2] - P0[c * 3 + 2]); if (d > far[f]) far[f] = d; }); }
      t0 += a.T; const least = Math.min(...far) * 75; loose = Math.max(loose, least); if (least > 6) err(`step ${i + 1}, movement ${q + 1}: no part keeps still, the stillest moves ${least.toFixed(1)} mm`);
    });
  }
  if (rest > .1) err(`its middle is ${rest.toFixed(1)} mm away from the middle of the picture after a step`);
  if (sway > 10) err(`its middle strays ${sway.toFixed(1)} mm while it is turned`);
  if (most > 1) err(`leaves the picture in ${where} (${most.toFixed(2)})`);
  console.log(`${m.name}: fills ${out.map(x => (x * 100).toFixed(0) + '%').join(' / ')} of a wide / square / narrow picture at most (${where}); folding, some part keeps still within ${loose.toFixed(1)} mm; turning, its middle strays ${sway.toFixed(1)} mm; its middle is off by ${rest.toFixed(2)} mm at rest and ${wide.toFixed(0)} mm in between (${wideAt}); it glides at ${fast.toFixed(0)} mm/s at most (${fastAt})`);
}
process.exit(bad ? 1 : 0);
