// Runs the simulated sheet (js/cloth.js) through a whole figure and stores what it does: node tools/bake.mjs crane
// The hands are the movement the app draws today: every point of the sheet is pulled towards where that drawing puts it.
// Output: sims/<id>.bin, gzip of [header length, header JSON, positions]. Positions are 1/10000 units, as changes from the frame before.
import { pathToFileURL as pu, fileURLToPath } from 'url'; import { registerHooks } from 'module'; import { writeFileSync, mkdirSync } from 'fs'; import { gzipSync } from 'zlib';
const R = fileURLToPath(new URL('..', import.meta.url));
registerHooks({ resolve(s, c, n) { return s === 'three' ? { url: pu(R + 'vendor/three.module.js').href, shortCircuit: true } : n(s, c); } });
const im = f => import(pu(R + f)), { compile } = await im('js/engine.js'), { MODELS } = await im('js/models/index.js'), { PaperMesh } = await im('js/mesh.js'), { buildNet, Cloth } = await im('js/cloth.js');

const arg = process.argv.slice(2), id = arg[0] || 'crane', opt = Object.fromEntries(arg.slice(1).map(a => a.split('=')).map(([k, v]) => [k, +v]));
const H = opt.h || 0.04, FPS = 60, SUB = opt.sub || 4, KEEP = opt.keep || 15, ITERS = opt.iters || 10, UNTIL = opt.until ?? 1e9;
if (opt.bend) Cloth.BEND = opt.bend; if (opt.hold) Cloth.HOLD = opt.hold; if (opt.rounds !== undefined) Cloth.ROUNDS = opt.rounds; if (opt.lengths !== undefined) Cloth.LENGTHS = opt.lengths; if (opt.take !== undefined) Cloth.TAKE = opt.take;
const def = MODELS.find(m => m.id === id), M = compile(def); if (M.before && M.before.length) throw new Error('figures cut from a larger sheet are not done yet');
const net = buildNet(M, H), cloth = new Cloth(net, M, { thick: opt.thick || 0.0013 }), paper = new PaperMesh(M, '#888888'), n = cloth.n;
console.log(`${def.name}: ${n} points, ${net.tris.length} triangles, ${cloth.ea.length} lines, ${cloth.hw.length} hinges of which ${[...cloth.crease].filter(c => c >= 0).length} on creases`);

// where the drawing of today puts every point of the net
const maps = new Map();
function mapping(B) {
  if (maps.has(B)) return maps.get(B);
  const { vf, flat } = B, byFace = new Map(); for (let k = 0; k < flat.length; k += 3) { const f = vf[flat[k]][0]; if (!byFace.has(f)) byFace.set(f, []); byFace.get(f).push(k); }
  const inFace = (f, p) => { let best = -1e9, r = null; for (const k of byFace.get(f) || []) { const a = vf[flat[k]], b = vf[flat[k + 1]], c = vf[flat[k + 2]], ux = b[1] - a[1], uy = b[2] - a[2], vx = c[1] - a[1], vy = c[2] - a[2], D = ux * vy - uy * vx, px = p[0] - a[1], py = p[1] - a[2], s = (px * vy - py * vx) / D, t = (ux * py - uy * px) / D, m = Math.min(s, t, 1 - s - t); if (m > best) { best = m; r = [flat[k], flat[k + 1], flat[k + 2], 1 - s - t, s, t]; } } return r; };
  const edgeOf = new Map(); M.edges.forEach(e => { const u = M.corners[e.a.c0][1], v = M.corners[e.a.c1][1]; edgeOf.set(Math.min(u, v) + '_' + Math.max(u, v), e); });
  // a point on a crease or a corner goes where the panels around it put that spot of the paper, halfway between them
  const facesAt = new Map(); M.faces.forEach((F, i) => F.v.forEach(v => { if (!facesAt.has(v)) facesAt.set(v, []); facesAt.get(v).push(i); }));
  const out = net.kind.map((k, v) => {
    const p = net.X[v];
    if (k.face !== undefined) return { tris: [inFace(k.face, p)] };
    if (k.corner !== undefined) return { tris: facesAt.get(k.corner).map(f => inFace(f, p)) };
    const e = edgeOf.get(k.edge); return { tris: (e.b ? [e.a.face, e.b.face] : [e.a.face]).map(f => inFace(f, p)) };
  });
  maps.set(B, out); return out;
}
function goal(B, G) {
  const P = B.P, map = mapping(B);
  map.forEach((m, v) => { const o = v * 3, w = 1 / m.tris.length; G[o] = G[o + 1] = G[o + 2] = 0; for (const [a, b, c, x, y, z] of m.tris) for (let d = 0; d < 3; d++) G[o + d] += (P[a * 3 + d] * x + P[b * 3 + d] * y + P[c * 3 + d] * z) * w; });
}
// how far each crease has been pressed: 0 still paper, 1 a hinge
const mids = []; { const { hi } = cloth; for (let q = 0; q < cloth.crease.length; q++) if (cloth.crease[q] >= 0) { const a = net.X[hi[q * 4]], b = net.X[hi[q * 4 + 1]], e = M.edges[cloth.crease[q]]; mids.push([q, e, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); } }
function press(i, t) {
  const s = M.steps[i], A = t > 0 && t < 1 ? M.acts(i) : null, now = M.now, at = A && now ? A.indexOf(now.act) : -1;
  for (const [q, e, x, y] of mids) {
    let v = e.birth < i ? 1 : e.birth > i ? 0 : t >= 1 ? 1 : 0;
    if (e.birth === i && A) {
      if (s.kind === 'pre' && e.parts && i in e.parts) { const part = at >> 1; v = e.parts[i] < part ? 1 : e.parts[i] > part ? 0 : at & 1 ? 1 : now.act.seam ? now.act.seam(M.faces[e.a.face], x, y) : Math.min(1, now.u * 2); }
      else v = now && now.act.seam ? now.act.seam(M.faces[e.a.face], x, y) : Math.min(1, t * 2);
    }
    cloth.soft[q] = (opt.free ?? 1) ? 1 : Math.max(cloth.soft[q], v);
  }
}

const seconds = Array.from({ length: M.n }, (_, i) => M.seconds(i)), frames = [], G = new Float64Array(n * 3), last = new Float64Array(n * 3), g = new Float64Array(n * 3);
let stats = [], clock = performance.now();
for (let i = 0; i < Math.min(M.n, UNTIL); i++) {
  M.prepare(i, 1e9); paper.prepare(i, 1e9);
  const F = Math.max(1, Math.round(seconds[i] * FPS)), st = { strain: 0, far: 0, cross: 0, abs: 0, share: 0 };
  for (let f = i === 0 ? 0 : 1; f <= F; f++) {
    const t = f / F; paper.update(i + t); goal(paper.now, G);
    if (i === 0 && f === 0) { cloth.x.set(cloth.rigid(G)); cloth.goal.set(cloth.x); last.set(G); }
    else if (opt.nosim) cloth.x.set(G); else { press(i, t); for (let s = 1; s <= SUB; s++) { for (let k = 0; k < n * 3; k++) g[k] = last[k] + (G[k] - last[k]) * s / SUB; cloth.step(g, ITERS); } last.set(G); }
    const time = seconds.slice(0, i).reduce((a, b) => a + b, 0) + t * seconds[i];
    if (time * KEEP >= frames.length - 1e-6) frames.push(Float32Array.from(cloth.x));
    if (globalThis.watch) globalThis.watch({ i, f, t, cloth, G, net, M, paper });
    { const q = cloth.strain(); st.strain = Math.max(st.strain, q.worst); st.abs = Math.max(st.abs, q.far); st.share = Math.max(st.share, q.share); } let far = 0; for (let k = 0; k < n; k++) far = Math.max(far, Math.hypot(cloth.x[k * 3] - G[k * 3], cloth.x[k * 3 + 1] - G[k * 3 + 1], cloth.x[k * 3 + 2] - G[k * 3 + 2])); st.far = Math.max(st.far, far); st.cross = Math.max(st.cross, cloth.crossed || 0);
  }
  stats.push(st); console.log(`step ${i + 1}/${M.n} ${M.steps[i].text.slice(0, 48).padEnd(48)} stretch ${(st.strain * 100).toFixed(1)}% (${(st.abs * 75).toFixed(2)} mm), lines over 2%: ${(st.share * 100).toFixed(1)}%, from the hands ${(st.far * 75).toFixed(1)} mm, crossed ${st.cross}  ${((performance.now() - clock) / 1000).toFixed(0)} s`);
}

// store, only a whole simulated model
if (UNTIL < M.n || opt.nosim) { console.log('a trial run: nothing stored'); process.exit(0); }
const SCALE = 1e4, q = new Int16Array(frames.length * n * 3); let prev = new Int32Array(n * 3);
frames.forEach((X, f) => { for (let k = 0; k < n * 3; k++) { const v = Math.round(X[k] * SCALE); q[f * n * 3 + k] = v - prev[k]; prev[k] = v; } });
const bytes = new Uint8Array(q.buffer), plane = new Uint8Array(bytes.length); for (let k = 0, h = bytes.length / 2; k < h; k++) { plane[k] = bytes[k * 2]; plane[h + k] = bytes[k * 2 + 1]; }
const head = Buffer.from(JSON.stringify({ id, n, frames: frames.length, fps: KEEP, scale: SCALE, seconds, X: net.X.map(p => p.map(v => +v.toFixed(7))), tris: net.tris.flat(), face: net.face, h: H, thick: cloth.thick }));
const len = Buffer.alloc(4); len.writeUInt32LE(head.length); mkdirSync(R + 'sims', { recursive: true });
const out = gzipSync(Buffer.concat([len, head, plane]), { level: 9 }); writeFileSync(R + `sims/${id}.bin`, out);
writeFileSync(R + 'sims/index.json', JSON.stringify((await import('fs')).readdirSync(R + 'sims').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4))));
console.log(`stored ${frames.length} frames, ${(out.length / 1e6).toFixed(1)} MB, in ${((performance.now() - clock) / 1000).toFixed(0)} s`);
