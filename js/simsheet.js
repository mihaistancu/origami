// Plays a simulated sheet (prototype) that tools/bake.mjs has worked out with js/cloth.js.
//
// The sheet is drawn with the same paper as the rest of the app: each spot knows its panel and where it lies on the flat sheet, so
// colour, fibres and old creases look the same. Within a panel the paper is smooth; across a crease each panel keeps its own normal,
// so a crease stays a sharp line. Where the sheet ends there is a thin cut edge.
import * as THREE from 'three';

// which figures have a simulated sheet
export async function simulated() { try { const r = await fetch('sims/index.json'); return r.ok ? new Set(await r.json()) : new Set(); } catch { return new Set(); } }

export async function loadSheet(id) {
  const r = await fetch(`sims/${id}.bin`); if (!r.ok) throw new Error(`no simulated sheet for ${id}`);
  const buf = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const len = buf[0] | buf[1] << 8 | buf[2] << 16 | buf[3] << 24, head = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + len))), plane = buf.subarray(4 + len);
  // stored as changes from the frame before, low bytes first, then high bytes
  const N = head.frames * head.n * 3, half = plane.length / 2, A = new Int16Array(N), run = new Int32Array(head.n * 3);
  for (let k = 0; k < N; k++) { const d = (plane[k] | plane[half + k] << 8) << 16 >> 16, j = k % (head.n * 3); run[j] += d; A[k] = run[j]; }
  return { ...head, A };
}

export class SimSheet {
  constructor(data) {
    const { n, X, tris, face } = data; this.d = data; this.thick = data.thick;   // the paper it was simulated with
    // a spot of the sheet is drawn once for every panel it belongs to
    const key = new Map(), src = [], pan = [], flat = [], top = [];
    const vert = (v, f) => { const k = v * 4096 + f; if (!key.has(k)) { key.set(k, src.length); src.push(v); pan.push(f); flat.push(X[v][0], X[v][1]); } return key.get(k); };
    for (let i = 0; i < tris.length / 3; i++) top.push(vert(tris[i * 3], face[i]), vert(tris[i * 3 + 1], face[i]), vert(tris[i * 3 + 2], face[i]));
    const m = src.length, index = top.slice(); for (let i = 0; i < top.length; i += 3) index.push(top[i] + m, top[i + 2] + m, top[i + 1] + m);
    const side = [...new Array(m).fill(1), ...new Array(m).fill(-1)], S = [...src, ...src], P = [...pan, ...pan], F = [...flat, ...flat], kind = new Array(2 * m).fill(0);
    // the cut edge where the sheet ends: lines of the net with a triangle on one side only
    const count = new Map(); for (let i = 0; i < top.length; i += 3) for (let k = 0; k < 3; k++) { const a = src[top[i + k]], b = src[top[i + (k + 1) % 3]], e = Math.min(a, b) * 1e6 + Math.max(a, b); count.set(e, (count.get(e) || 0) + 1); }
    for (let i = 0; i < top.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = top[i + k], b = top[i + (k + 1) % 3], e = Math.min(src[a], src[b]) * 1e6 + Math.max(src[a], src[b]); if (count.get(e) !== 1) continue;
      const q = [[a, -1], [b, -1], [b, 1], [a, 1]].map(([r, s]) => { S.push(src[r]); P.push(pan[r]); F.push(flat[r * 2], flat[r * 2 + 1]); side.push(s); kind.push(2); return S.length - 1; }); this.walls = (this.walls || 0) + 1;
      index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    const all = S.length; this.src = Int32Array.from(S); this.m = m; this.top = Int32Array.from(top); this.pan = Int32Array.from(P); this.flat = Float32Array.from(F);
    // a drawn spot takes the normal of its spot of the sheet in its own panel
    this.of = Int32Array.from(S.map((v, j) => key.get(v * 4096 + P[j])));
    this.pos = new Float32Array(all * 3); this.nor = new Float32Array(all * 3); this.was = new Float32Array(all * 3); this.apex = new Float32Array(all * 4).fill(1); for (let j = 0; j < all; j++) this.apex[j * 4] = this.apex[j * 4 + 1] = this.apex[j * 4 + 2] = 0;
    const g = this.geo = new THREE.BufferGeometry(), live = (a, s) => new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', live(this.pos, 3)); g.setAttribute('normal', live(this.nor, 3)); g.setAttribute('was', live(this.was, 3)); g.setAttribute('apex', live(this.apex, 4));
    g.setAttribute('sheet', new THREE.BufferAttribute(this.flat, 2)); g.setAttribute('tag', new THREE.BufferAttribute(Float32Array.from(P.flatMap((f, j) => [f, 0, kind[j]])), 3)); g.setAttribute('side', new THREE.BufferAttribute(Float32Array.from(side), 1));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
    const c = this.caster = new THREE.InstancedBufferGeometry(); c.setAttribute('position', g.attributes.position); c.setIndex(new THREE.BufferAttribute(Uint32Array.from(top), 1)); c.instanceCount = 1;
    this.x = this.P = new Float32Array(n * 3); this.net = Uint32Array.from(top, k => src[k]); this.vn = new Float32Array(m * 3); this.shown = null;
  }
  // where the sheet is at a place in the sequence: frames are blended smoothly (Catmull-Rom)
  at(pos) {
    const { seconds, fps, frames, n, A, scale } = this.d, i = Math.min(seconds.length - 1, Math.floor(pos)), t = pos - i; let time = t * seconds[i]; for (let k = 0; k < i; k++) time += seconds[k];
    const f = Math.min(frames - 1, Math.max(0, time * fps)), f1 = Math.floor(f), u = f - f1, F = [f1 - 1, f1, f1 + 1, f1 + 2].map(q => Math.min(frames - 1, Math.max(0, q)) * n * 3);
    const w0 = ((-u + 2) * u - 1) * u / 2, w1 = ((3 * u - 5) * u * u + 2) / 2, w2 = ((-3 * u + 4) * u + 1) * u / 2, w3 = (u - 1) * u * u / 2, x = this.x;
    for (let k = 0; k < n * 3; k++) x[k] = (A[F[0] + k] * w0 + A[F[1] + k] * w1 + A[F[2] + k] * w2 + A[F[3] + k] * w3) / scale;
    return x;
  }
  // put the sheet in place of the drawing of today; seam: how far the thumb has come along the crease being made
  show(pos, paper) {
    const x = this.at(pos), { src, top, of, m, pos: P, nor: Nn, vn, was, apex, pan, flat } = this, M = paper.model, t = pos - Math.floor(pos), seam = t > 0 && t < 1 && M.now ? M.now.act.seam : null, up = seam === undefined && M.now.act.raised ? M.now.act.raised(M.now.u) : 0;   // turned on the spot, though its hands lifted it
    was.set(P); vn.fill(0);
    for (let i = 0; i < top.length; i += 3) {
      const a = src[top[i]] * 3, b = src[top[i + 1]] * 3, c = src[top[i + 2]] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (let k = 0; k < 3; k++) { const r = top[i + k] * 3; vn[r] += nx; vn[r + 1] += ny; vn[r + 2] += nz; }
    }
    for (let r = 0; r < m; r++) { const l = Math.hypot(vn[r * 3], vn[r * 3 + 1], vn[r * 3 + 2]) || 1; vn[r * 3] /= l; vn[r * 3 + 1] /= l; vn[r * 3 + 2] /= l; }
    for (let j = 0; j < src.length; j++) { const v = src[j] * 3, r = of[j] * 3; for (let d = 0; d < 3; d++) { P[j * 3 + d] = x[v + d]; Nn[j * 3 + d] = vn[r + d]; } P[j * 3 + 2] -= up; apex[j * 4 + 3] = seam ? seam(M.faces[pan[j]], flat[j * 2], flat[j * 2 + 1]) : 1; }
    if (this.shown !== paper) was.set(P); this.shown = paper;
    for (const a of ['position', 'normal', 'was', 'apex']) this.geo.attributes[a].needsUpdate = true;
    paper.wear(this);
  }
  // give the drawing of today its body back
  hide(paper) { if (paper.now) paper.wear(paper.now); this.shown = null; }
  dispose() { this.geo.dispose(); this.caster.dispose(); }
}
