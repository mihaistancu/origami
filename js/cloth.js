// A simulated sheet of paper (prototype).
//
// The sheet is a net of points about 3 mm apart. The lines of the net run exactly along every crease the figure will ever get,
// so a crease is a line of the net and can turn sharp there. Three rules hold the points together:
//   - paper does not stretch: every line of the net keeps its length;
//   - paper resists bending: where there is no crease, the sheet stays smooth (bending stiffness that fades only once a crease is pressed);
//   - paper does not pass through paper: no point comes closer to another layer than the thickness of paper.
// The hands are the movement the rest of the app already knows: every point is pulled softly towards where that movement puts it.
// Where the movement asks for something paper cannot do, the rules win, so the sheet never stretches, tears or passes through itself.
// This file has no drawing in it; tools/bake.mjs runs it once for a whole figure and stores the result.

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

// Delaunay triangles of a set of points that fill a convex panel (Bowyer-Watson).
function delaunay(P) {
  const n = P.length; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const d = Math.max(x1 - x0, y1 - y0) * 1e3, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, Q = [...P, [cx - 2 * d, cy - d], [cx + 2 * d, cy - d], [cx, cy + 2 * d]];
  const circ = (a, b, c) => { const A = Q[a], B = Q[b], C = Q[c], bx = B[0] - A[0], by = B[1] - A[1], qx = C[0] - A[0], qy = C[1] - A[1], D = 2 * (bx * qy - by * qx), u = (qy * (bx * bx + by * by) - by * (qx * qx + qy * qy)) / D, v = (bx * (qx * qx + qy * qy) - qx * (bx * bx + by * by)) / D; return [A[0] + u, A[1] + v, u * u + v * v]; };
  let T = [[n, n + 1, n + 2, ...circ(n, n + 1, n + 2)]];
  for (let i = 0; i < n; i++) {
    const p = Q[i], bad = [], keep = []; for (const t of T) { const dx = p[0] - t[3], dy = p[1] - t[4]; (dx * dx + dy * dy < t[5] * (1 - 1e-12) ? bad : keep).push(t); }
    const edges = new Map(); for (const t of bad) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) * 1e6 + Math.max(a, b); if (edges.has(key)) edges.delete(key); else edges.set(key, [a, b]); }
    T = keep; for (const [a, b] of edges.values()) if (Math.abs(cross(Q[a], Q[b], p)) > 1e-14) T.push([a, b, i, ...circ(a, b, i)]);
  }
  return T.filter(t => t[0] < n && t[1] < n && t[2] < n).map(t => t.slice(0, 3)).filter(t => cross(P[t[0]], P[t[1]], P[t[2]]) > 1e-12);
}

// The net for a model: points about h apart, the lines of the net along every edge of every panel.
export function buildNet(model, h = 0.04) {
  const V = model.V, X = V.map(p => [p[0], p[1]]), on = V.map(() => null), lines = new Map(), tris = [], face = [];
  // the points on the edge from corner u to corner v, the same for the panels on both sides
  const line = (u, v) => {
    const key = Math.min(u, v) + '_' + Math.max(u, v);
    if (!lines.has(key)) { const a = Math.min(u, v), b = Math.max(u, v), A = V[a], B = V[b], m = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / h)), ids = [a]; for (let k = 1; k < m; k++) { ids.push(X.length); X.push([A[0] + (B[0] - A[0]) * k / m, A[1] + (B[1] - A[1]) * k / m]); } ids.push(b); lines.set(key, ids); }
    const ids = lines.get(key); return u < v ? ids : ids.slice().reverse();
  };
  const R = h * Math.sqrt(3) / 2;
  model.faces.forEach((F, fi) => {
    const poly = F.v.map(v => V[v]), m = poly.length; let area = 0; for (let k = 0; k < m; k++) area += cross([0, 0], poly[k], poly[(k + 1) % m]); const s = Math.sign(area);
    const rim = []; for (let k = 0; k < m; k++) rim.push(...line(F.v[k], F.v[(k + 1) % m]).slice(0, -1));
    // inside the panel: a triangular lattice that is the same for the whole sheet, kept a little away from the edges
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of poly) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    const inner = [], clear = p => { let d = 1e9; for (let k = 0; k < m; k++) { const a = poly[k], b = poly[(k + 1) % m]; d = Math.min(d, s * cross(a, b, p) / Math.hypot(b[0] - a[0], b[1] - a[1])); } return d; };
    for (let r = Math.floor(y0 / R); r * R <= y1; r++) for (let c = Math.floor(x0 / h) - 1; c * h <= x1 + h; c++) { const p = [c * h + (r & 1 ? h / 2 : 0), r * R]; if (clear(p) > h * .5) inner.push(p); }
    const ids = [...rim, ...inner.map(p => { X.push(p); return X.length - 1; })], T = delaunay(ids.map(k => X[k]));
    let got = 0; for (const t of T) { got += cross(X[ids[t[0]]], X[ids[t[1]]], X[ids[t[2]]]); tris.push(t.map(k => ids[k])); face.push(fi); }
    if (Math.abs(got - Math.abs(area)) > 1e-9) throw new Error(`panel ${fi} is not filled: ${got} of ${Math.abs(area)}`);
  });
  // what each point of the net is: a corner of the panels, a point on an edge between two panels, or a point inside one panel
  const kind = X.map(() => null); for (const [key, ids] of lines) { const [a, b] = key.split('_').map(Number); ids.forEach((k, j) => { if (j > 0 && j < ids.length - 1) kind[k] = { edge: key, t: j / (ids.length - 1), a, b }; }); }
  V.forEach((_, k) => { kind[k] = { corner: k }; });
  tris.forEach((t, i) => t.forEach(k => { if (!kind[k]) kind[k] = { face: face[i] }; }));
  return { X, tris, face, kind, lines, h };
}

// The rules of the sheet, solved a little at a time (position-based dynamics).
export class Cloth {
  constructor(net, model, { thick = 0.0013 } = {}) {
    const { X, tris, face } = net, n = this.n = X.length; this.net = net; this.thick = thick;
    this.x = new Float64Array(n * 3); this.old = new Float64Array(n * 3); this.goal = new Float64Array(n * 3); this.was = new Float64Array(n * 3);
    for (let k = 0; k < n; k++) { this.x[k * 3] = X[k][0]; this.x[k * 3 + 1] = X[k][1]; }
    this.T = Int32Array.from(tris.flat()); this.tf = Int32Array.from(face);
    // the lines of the net and the triangles on either side of each
    const E = new Map(); tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) * 1e6 + Math.max(a, b); if (!E.has(key)) E.set(key, { a: Math.min(a, b), b: Math.max(a, b), t: [] }); E.get(key).t.push([i, t[(k + 2) % 3]]); } });
    const edges = [...E.values()]; this.ea = Int32Array.from(edges.map(e => e.a)); this.eb = Int32Array.from(edges.map(e => e.b)); this.el = Float64Array.from(edges.map(e => Math.hypot(X[e.a][0] - X[e.b][0], X[e.a][1] - X[e.b][1])));
    // bending: a hinge of two triangles, i and j along the line, k and l the far corners; weights after Bergou et al., "A quadratic bending model for inextensible surfaces"
    const hinge = edges.filter(e => e.t.length === 2), cot = (o, p, q) => { const ux = X[p][0] - X[o][0], uy = X[p][1] - X[o][1], vx = X[q][0] - X[o][0], vy = X[q][1] - X[o][1]; return (ux * vx + uy * vy) / Math.abs(ux * vy - uy * vx); };
    this.hi = new Int32Array(hinge.length * 4); this.hk = new Float64Array(hinge.length * 4); this.hw = new Float64Array(hinge.length); this.crease = new Int32Array(hinge.length).fill(-1);
    const edgeOf = new Map(); model.edges.forEach((e, i) => { const u = model.corners[e.a.c0][1], v = model.corners[e.a.c1][1]; edgeOf.set(Math.min(u, v) + '_' + Math.max(u, v), i); });
    const lineOf = new Map(); for (const [key, ids] of net.lines) for (let j = 0; j + 1 < ids.length; j++) lineOf.set(Math.min(ids[j], ids[j + 1]) * 1e6 + Math.max(ids[j], ids[j + 1]), key);
    hinge.forEach((e, q) => {
      const i = e.a, j = e.b, k = e.t[0][1], l = e.t[1][1], c01 = cot(i, j, k), c02 = cot(i, j, l), c03 = cot(j, i, k), c04 = cot(j, i, l), A = (Math.abs(cross(X[i], X[j], X[k])) + Math.abs(cross(X[i], X[j], X[l]))) / 2;
      this.hi.set([i, j, k, l], q * 4); this.hk.set([c03 + c04, c01 + c02, -c01 - c03, -c02 - c04], q * 4); this.hw[q] = 3 / A;
      if (face[e.t[0][0]] !== face[e.t[1][0]]) { const key = lineOf.get(e.a * 1e6 + e.b); if (edgeOf.has(key)) this.crease[q] = edgeOf.get(key); }
    });
    this.soft = new Float64Array(hinge.length);   // 1 where a crease has been pressed
    // the triangles around every point, to leave out of its collisions
    this.ring = Array.from({ length: n }, () => new Set()); tris.forEach(t => t.forEach(a => t.forEach(b => this.ring[a].add(b))));
    // per triangle: its corners in the flat sheet, relative to its middle, and the inverse of its two sides
    const m = tris.length; this.rest = new Float64Array(m * 6); this.inv = new Float64Array(m * 4); this.deg = new Float64Array(n);
    tris.forEach((t, i) => { const [A, B, C] = t.map(k => X[k]), cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3; t.forEach((k, j) => { this.rest[i * 6 + j * 2] = X[k][0] - cx; this.rest[i * 6 + j * 2 + 1] = X[k][1] - cy; this.deg[k]++; });
      const a = B[0] - A[0], b = C[0] - A[0], c = B[1] - A[1], d = C[1] - A[1], D = a * d - b * c; this.inv.set([d / D, -b / D, -c / D, a / D], i * 4); });
    this.fit = new Float64Array(n * 3); this.R = new Float64Array(m * 6);
    this._system(tris, X);
  }
  // how stiff paper is against bending, and how strongly the hands hold it (against the stiffness of the paper against stretching)
  static BEND = 4e-4; static HOLD = 0.01; static ROUNDS = 2; static LENGTHS = 0; static TAKE = 0.995;
  // The whole sheet at once: the placement whose triangles keep their size and turn as given, as near as can be to where the hands hold
  // it (Liu et al., "A local/global approach to mesh parameterization"). Its matrix never changes, so it is worked out once: its
  // points are numbered so that neighbours have near numbers (reverse Cuthill-McKee), which keeps the factors in a narrow band.
  _system(tris, X) {
    const n = this.n, adj = Array.from({ length: n }, () => new Map()), m = tris.length; this.cw = new Float64Array(m * 3);
    tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], o = t[(k + 2) % 3], ux = X[a][0] - X[o][0], uy = X[a][1] - X[o][1], vx = X[b][0] - X[o][0], vy = X[b][1] - X[o][1], w = (ux * vx + uy * vy) / Math.abs(ux * vy - uy * vx) / 2;
      this.cw[i * 3 + k] = w; adj[a].set(b, (adj[a].get(b) || 0) + w); adj[b].set(a, (adj[b].get(a) || 0) + w); } });
    const order = [], seen = new Uint8Array(n);
    while (order.length < n) { let s = -1; for (let v = 0; v < n; v++) if (!seen[v] && (s < 0 || adj[v].size < adj[s].size)) s = v; seen[s] = 1; const q = [s]; for (let h = 0; h < q.length; h++) { const v = q[h]; order.push(v); for (const w of [...adj[v].keys()].filter(w => !seen[w]).sort((a, b) => adj[a].size - adj[b].size)) { seen[w] = 1; q.push(w); } } }
    order.reverse(); const at = new Int32Array(n); order.forEach((v, i) => { at[v] = i; }); this.order = Int32Array.from(order); this.at = at;
    let bw = 0; adj.forEach((M, a) => { for (const b of M.keys()) bw = Math.max(bw, Math.abs(at[a] - at[b])); }); this.bw = bw;
    const W = bw + 1, L = this.band = new Float64Array(n * W), idx = (i, j) => i * W + j - i + bw;
    adj.forEach((M, a) => { let d = Cloth.HOLD; for (const [b, w] of M) { d += w; if (at[b] < at[a]) L[idx(at[a], at[b])] = -w; } L[idx(at[a], at[a])] = d; });
    for (let i = 0; i < n; i++) for (let j = Math.max(0, i - bw); j <= i; j++) {
      let s = L[idx(i, j)]; for (let k = Math.max(0, i - bw, j - bw); k < j; k++) s -= L[idx(i, k)] * L[idx(j, k)];
      L[idx(i, j)] = i === j ? Math.sqrt(s) : s / L[idx(j, j)];
    }
    this.rhs = new Float64Array(n * 3);
  }
  _solve(b, out) {
    const { n, bw, band: L, order, at } = this, W = bw + 1, y = this.y ||= new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { const v = order[i]; for (let d = 0; d < 3; d++) { let s = b[v * 3 + d]; for (let k = Math.max(0, i - bw); k < i; k++) s -= L[i * W + k - i + bw] * y[k * 3 + d]; y[i * 3 + d] = s / L[i * W + bw]; } }
    for (let i = n - 1; i >= 0; i--) for (let d = 0; d < 3; d++) { let s = y[i * 3 + d]; for (let k = i + 1; k <= Math.min(n - 1, i + bw); k++) s -= L[k * W + i - k + bw] * y[k * 3 + d]; y[i * 3 + d] = s / L[i * W + bw]; }
    for (let i = 0; i < n; i++) { const v = order[i]; for (let d = 0; d < 3; d++) out[v * 3 + d] = y[i * 3 + d]; }
  }
  // one round: every triangle turned as it lies now, then the whole sheet placed again
  _arap(goal) {
    const { T, cw, R, rhs, x } = this, X = this.net.X, m = T.length / 3, mu = Cloth.HOLD; this._turns(x);
    for (let k = 0; k < rhs.length; k++) rhs[k] = goal[k] * mu;
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) {
      const a = T[i * 3 + k], b = T[i * 3 + (k + 1) % 3], w = cw[i * 3 + k], ex = X[a][0] - X[b][0], ey = X[a][1] - X[b][1], o = i * 6;
      for (let d = 0; d < 3; d++) { const e = w * (R[o + d] * ex + R[o + 3 + d] * ey); rhs[a * 3 + d] += e; rhs[b * 3 + d] -= e; }
    }
    this._solve(rhs, x);
  }
  // The hands hold every small triangle of paper where the drawing has it and turned the way the drawing turns it, but at its own size:
  // a drawing may stretch the paper a little, the hands cannot. Every point goes where its triangles put it, on average.
  rigid(G) {
    const { T, rest, deg, fit, R } = this, m = T.length / 3; fit.fill(0); this._turns(G);
    for (let i = 0; i < m; i++) {
      const a = T[i * 3] * 3, b = T[i * 3 + 1] * 3, c = T[i * 3 + 2] * 3, R0 = R.subarray(i * 6, i * 6 + 3), R1 = R.subarray(i * 6 + 3, i * 6 + 6);
      const mx = (G[a] + G[b] + G[c]) / 3, my = (G[a + 1] + G[b + 1] + G[c + 1]) / 3, mz = (G[a + 2] + G[b + 2] + G[c + 2]) / 3;
      for (let j = 0; j < 3; j++) { const k = T[i * 3 + j] * 3, x = rest[i * 6 + j * 2], y = rest[i * 6 + j * 2 + 1]; fit[k] += mx + R0[0] * x + R1[0] * y; fit[k + 1] += my + R0[1] * x + R1[1] * y; fit[k + 2] += mz + R0[2] * x + R1[2] * y; }
    }
    for (let k = 0; k < fit.length; k++) fit[k] /= deg[(k / 3) | 0];
    return fit;
  }
  // how every triangle is turned in the placement G: the two columns of the nearest map from the flat sheet that does not stretch
  _turns(G) {
    const { T, inv: q, R } = this, m = T.length / 3;
    for (let i = 0; i < m; i++) {
      const a = T[i * 3] * 3, b = T[i * 3 + 1] * 3, c = T[i * 3 + 2] * 3, o = i * 4;
      // how the drawing maps the flat triangle into space (3 x 2), and the nearest map that does not stretch: F (F'F)^-1/2
      const u = [G[b] - G[a], G[b + 1] - G[a + 1], G[b + 2] - G[a + 2]], v = [G[c] - G[a], G[c + 1] - G[a + 1], G[c + 2] - G[a + 2]];
      const F0 = [u[0] * q[o] + v[0] * q[o + 2], u[1] * q[o] + v[1] * q[o + 2], u[2] * q[o] + v[2] * q[o + 2]], F1 = [u[0] * q[o + 1] + v[0] * q[o + 3], u[1] * q[o + 1] + v[1] * q[o + 3], u[2] * q[o + 1] + v[2] * q[o + 3]];
      const p = F0[0] * F0[0] + F0[1] * F0[1] + F0[2] * F0[2], r = F0[0] * F1[0] + F0[1] * F1[1] + F0[2] * F1[2], s = F1[0] * F1[0] + F1[1] * F1[1] + F1[2] * F1[2];
      let R0, R1; const det = p * s - r * r;
      if (det > 1e-12 * (p + s) * (p + s)) { // (F'F)^-1/2 of a 2 x 2 matrix: with t = trace and d = sqrt(det), sqrt(M) = (M + d I) / sqrt(t + 2d)
        const d = Math.sqrt(det), e = Math.sqrt(p + s + 2 * d), S = [(p + d) / e, r / e, (s + d) / e], Sd = S[0] * S[2] - S[1] * S[1], I = [S[2] / Sd, -S[1] / Sd, S[0] / Sd];
        R0 = [0, 1, 2].map(k => F0[k] * I[0] + F1[k] * I[1]); R1 = [0, 1, 2].map(k => F0[k] * I[1] + F1[k] * I[2]);
      } else { // the drawing squeezes this triangle flat: keep the direction it does have
        const big = p >= s ? F0 : F1, l = Math.sqrt(Math.max(p, s)) || 1, w = big.map(x => x / l), z = Math.abs(w[2]) < .9 ? [0, 0, 1] : [1, 0, 0], h = [w[1] * z[2] - w[2] * z[1], w[2] * z[0] - w[0] * z[2], w[0] * z[1] - w[1] * z[0]], hl = Math.hypot(...h) || 1, n2 = h.map(x => x / hl), o2 = [n2[1] * w[2] - n2[2] * w[1], n2[2] * w[0] - n2[0] * w[2], n2[0] * w[1] - n2[1] * w[0]];
        if (p >= s) { R0 = w; R1 = o2; } else { R1 = w; R0 = o2.map(x => -x); }
      }
      R.set(R0, i * 6); R.set(R1, i * 6 + 3);
    }
  }
  // one short time step: the hands move every point as the drawing moves it, then the rules are made to hold again
  step(G, iters = 10) {
    const { n, x, old, T, ea, eb, el, hi, hk, hw, soft } = this, N = ea.length, H = hw.length, goal = this.rigid(G), give = this.give ||= new Float64Array(n * 3), aim = this.aim ||= new Float64Array(n * 3), was = this.pre ||= new Float64Array(n * 3); this.G = G;
    old.set(x); for (let k = 0; k < n * 3; k++) x[k] += goal[k] - this.goal[k]; this.goal.set(goal);
    // where the paper had to make way for other paper, the hands give way too, and only slowly take it back
    for (let k = 0; k < n * 3; k++) { give[k] *= Cloth.TAKE; aim[k] = goal[k] + give[k]; }
    for (let r = 0; r < Cloth.ROUNDS; r++) this._arap(aim);
    const pairs = this._near();
    for (let it = 0; it < iters; it++) {
      // bending, weaker where a crease has been pressed
      for (let q = 0; q < H; q++) {
        const w = Cloth.BEND * hw[q] * (1 - soft[q]); if (w <= 0) continue; const o = q * 4; let cx = 0, cy = 0, cz = 0, s = 0;
        for (let m = 0; m < 4; m++) { const p = hi[o + m] * 3, c = hk[o + m]; cx += c * x[p]; cy += c * x[p + 1]; cz += c * x[p + 2]; s += c * c; }
        const f = w / (1 + w * s); for (let m = 0; m < 4; m++) { const p = hi[o + m] * 3, c = hk[o + m] * f; x[p] -= c * cx; x[p + 1] -= c * cy; x[p + 2] -= c * cz; }
      }
      // no stretch (the whole-sheet solve does most of this; these rounds only finish it)
      if (it < Cloth.LENGTHS) for (let e = 0; e < N; e++) {
        const a = ea[e] * 3, b = eb[e] * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-12, c = (l - el[e]) / l * .5;
        x[a] += dx * c; x[a + 1] += dy * c; x[a + 2] += dz * c; x[b] -= dx * c; x[b + 1] -= dy * c; x[b + 2] -= dz * c;
      }
      was.set(x); this._collide(pairs, false); for (let k = 0; k < n * 3; k++) give[k] += x[k] - was[k];
    }
    for (let it = 0; it < 3; it++) { was.set(x); this._collide(pairs, it === 2); for (let k = 0; k < n * 3; k++) give[k] += x[k] - was[k]; }   // nothing may end a step inside other paper
  }
  // Points and lines of the net that are close to a triangle they do not touch, and the side of it they belong on. Which side is
  // which comes from the drawing's order of the layers wherever the drawing has them clearly apart; elsewhere from where they were
  // at the start of the step. So paper that did get through another layer is put back, and none is pulled through.
  _near() {
    const { n, x, old, T, ring, thick, G, ea, eb } = this, C = 0.03, grid = new Map(), pts = [], lines = [], m = T.length / 3, r = thick * 3;
    for (let t = 0; t < m; t++) {
      let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let j = 0; j < 3; j++) { const p = T[t * 3 + j] * 3; for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], x[p + d], old[p + d]); hi[d] = Math.max(hi[d], x[p + d], old[p + d]); } }
      for (let i = Math.floor((lo[0] - r) / C); i <= Math.floor((hi[0] + r) / C); i++) for (let j = Math.floor((lo[1] - r) / C); j <= Math.floor((hi[1] + r) / C); j++) for (let k = Math.floor((lo[2] - r) / C); k <= Math.floor((hi[2] + r) / C); k++) {
        const key = (i * 7919 + j) * 7907 + k; let L = grid.get(key); if (!L) grid.set(key, L = []); L.push(t);
      }
    }
    const cell = (P, o) => (Math.floor(P[o] / C) * 7919 + Math.floor(P[o + 1] / C)) * 7907 + Math.floor(P[o + 2] / C), q = [0, 0, 0], p0 = [0, 0, 0];
    const side = (A, B, w, a, b, c) => { // A, B: the two ends (the same for a point), w along them; null if nothing is known
      if (G) { for (let d = 0; d < 3; d++) q[d] = G[A + d] + (G[B + d] - G[A + d]) * w; const g = this._dist(G, q, a, b, c); if (g !== null && Math.abs(g) > thick * .6) return g > 0 ? 1 : -1; }   // neighbouring layers of the drawing lie about one thickness apart
      for (let d = 0; d < 3; d++) p0[d] = old[A + d] + (old[B + d] - old[A + d]) * w; const o = this._dist(old, p0, a, b, c); if (o === null || Math.abs(o) > r * 4) return null; return o >= 0 ? 1 : -1;
    };
    for (let v = 0; v < n; v++) {
      const p = v * 3, L = grid.get(cell(x, p)); if (!L) continue; const R = ring[v];
      for (const t of L) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (R.has(a) || R.has(b) || R.has(c)) continue; const s = side(p, p, 0, a * 3, b * 3, c * 3); if (s !== null) pts.push(v, t, s); }
    }
    for (let e = 0; e < ea.length; e++) {
      const A = ea[e] * 3, B = eb[e] * 3, seen = new Set(), RA = ring[ea[e]], RB = ring[eb[e]];
      for (let k = 1; k <= 3; k++) { for (let d = 0; d < 3; d++) q[d] = x[A + d] + (x[B + d] - x[A + d]) * k / 4; for (const t of grid.get(cell(q, 0)) || []) seen.add(t); }
      for (const t of seen) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (RA.has(a) || RA.has(b) || RA.has(c) || RB.has(a) || RB.has(b) || RB.has(c)) continue; let s = null; for (const w of [.5, .25, .75, .1, .9]) if ((s = side(A, B, w, a * 3, b * 3, c * 3)) !== null) break; if (s !== null) lines.push(e, t, s); }
    }
    return { pts, lines };
  }
  // signed distance of point q from the plane of triangle a b c in placement P, if q lies over the triangle; else null
  _dist(P, q, a, b, c) {
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-14) return null; nx /= l; ny /= l; nz /= l;
    const wx = q[0] - P[a], wy = q[1] - P[a + 1], wz = q[2] - P[a + 2], uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, D = uu * vv - uv * uv, s = (vv * wu - uv * wv) / D, t = (uu * wv - uv * wu) / D;
    if (s < -.02 || t < -.02 || s + t > 1.02) return null;
    return wx * nx + wy * ny + wz * nz;
  }
  // pushes the spot at w between the ends A and B (one point if A = B) out of triangle a b c, to its side s, at least the thickness of paper away
  _push(A, B, w, a, b, c, s, count) {
    const { x, thick } = this, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-14) return; nx /= l; ny /= l; nz /= l;
    const da = ((x[A] - x[a]) * nx + (x[A + 1] - x[a + 1]) * ny + (x[A + 2] - x[a + 2]) * nz) * s, db = ((x[B] - x[a]) * nx + (x[B + 1] - x[a + 1]) * ny + (x[B + 2] - x[a + 2]) * nz) * s;
    if (A !== B) { // a line: push where it pierces the triangle, or its middle if it lies wholly on the wrong side; its ends are points of their own
      if (da >= thick && db >= thick) return; if (da * db < 0) w = da / (da - db); else if (da < 0 && db < 0) w = .5; else return;
    } else if (da >= thick) return;
    const px = x[A] + (x[B] - x[A]) * w, py = x[A + 1] + (x[B + 1] - x[A + 1]) * w, pz = x[A + 2] + (x[B + 2] - x[A + 2]) * w, d = da + (db - da) * w;
    if (d >= thick) return;
    const wx = px - x[a], wy = py - x[a + 1], wz = pz - x[a + 2], uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, D = uu * vv - uv * uv, bs = (vv * wu - uv * wv) / D, br = (uu * wv - uv * wu) / D;
    if (bs < -.02 || br < -.02 || bs + br > 1.02) return;
    if (count && d < 0) this.crossed++;
    const ba = 1 - bs - br, wa = A === B ? 1 : 1 - w, wb = A === B ? 0 : w, W = wa * wa + wb * wb + ba * ba + bs * bs + br * br, k = (thick - d) / W * s;
    x[A] += nx * k * wa; x[A + 1] += ny * k * wa; x[A + 2] += nz * k * wa; if (wb) { x[B] += nx * k * wb; x[B + 1] += ny * k * wb; x[B + 2] += nz * k * wb; }
    for (const [o, g] of [[a, ba], [b, bs], [c, br]]) { x[o] -= nx * k * g; x[o + 1] -= ny * k * g; x[o + 2] -= nz * k * g; }
  }
  _collide({ pts, lines }, count) {
    const { T, ea, eb } = this; if (count) this.crossed = 0;
    for (let q = 0; q < pts.length; q += 3) { const p = pts[q] * 3, t = pts[q + 1]; this._push(p, p, 0, T[t * 3] * 3, T[t * 3 + 1] * 3, T[t * 3 + 2] * 3, pts[q + 2], count); }
    for (let q = 0; q < lines.length; q += 3) { const e = lines[q], t = lines[q + 1]; this._push(ea[e] * 3, eb[e] * 3, .5, T[t * 3] * 3, T[t * 3 + 1] * 3, T[t * 3 + 2] * 3, lines[q + 2], count); }
  }
  // how far the sheet is from the rules: the largest stretch of a line, and the number of points that are on the wrong side of a triangle
  strain() { const { x, ea, eb, el } = this; let worst = 0, far = 0, many = 0; for (let e = 0; e < ea.length; e++) { const a = ea[e] * 3, b = eb[e] * 3, l = Math.hypot(x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]), s = Math.abs(l / el[e] - 1); worst = Math.max(worst, s); far = Math.max(far, Math.abs(l - el[e])); if (s > .02) many++; } return { worst, far, share: many / ea.length }; }
}
