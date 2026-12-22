// A physical sheet of paper, moved by invisible hands.
//
// Paper does not stretch, so a flap that is being folded can only curve one way at a
// time: every line parallel to the crease stays straight. That makes its shape a
// profile, d -> (x, z), which is simulated here as a chain of unstretchable links
// with bending stiffness, weight (from the real outline of the flap), inertia, air
// drag and contact with the table. Hands are pinches that carry points of the flap
// along a smooth path with a turning wrist; everything else follows by physics.
// Units: 1 = 7.5 cm, so a standard square is 15 cm wide. Time is in seconds.
const GRAVITY = 130;                    // 9.81 m/s^2 in these units
const SAG = 1;                          // a free edge of office paper this long droops noticeably (~7.5 cm)
export const FPS = 60;
const N = 26, DT = 1 / FPS, PI = Math.PI;
export const jerk = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (10 - 15 * t + 6 * t * t); // how a hand starts and stops
// an even ride with a soft start and stop
const jerk2 = t => t <= 0 ? 0 : t >= 1 ? 1 : 0.75 * t + 0.25 * jerk(t);
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const width = (P, d) => { let a = 1e9, b = -1e9; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[0] <= d) !== (q[0] <= d)) { const s = p[1] + (q[1] - p[1]) * (d - p[0]) / (q[0] - p[0]); a = Math.min(a, s); b = Math.max(b, s); } } return b > a ? b - a : 0; };

// a bulge is made of whole links: how many, and how far it really reaches back from the crease of a flap of depth b
const links = (loop, b) => Math.max(2, Math.round(N * loop / (loop + b)));
export const bulge = (loop, b) => { const c = links(loop, b); return c * b / (N - c); };

export class Sheet {
  // polys: outline in (d, s) coordinates. d is the distance from the crease, s runs along it.
  // mode: 'fold' (flat to folded), 'open' (folded to flat) or 'flip' (turn the whole model over).
  // gravity: -1 pulls the flap down onto the table side, 1 when it is folded behind a model held in the air.
  constructor(polys, { mode, gravity = -1, hinge = false, board = false, layers = 1, many = false, loop = 0, under = [], ends = null, carry, press = 0 }) {
    Object.assign(this, { mode, board, many, carry, press, T: carry + press, hinge: hinge || mode === 'open', g: gravity * GRAVITY });
    let a = 1e9, b = -1e9, s0 = 1e9, s1 = -1e9; for (const p of polys.flat()) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); s0 = Math.min(s0, p[1]); s1 = Math.max(s1, p[1]); }
    this.ends = ends || [s0, s1];
    const flip = mode === 'flip'; if (!flip) a = 0;
    // with a loop, the sheet on the other side of the crease curls up too: c links belong to it
    const c = this.c = loop ? links(loop, b) : 0; if (c) { a = -c * b / (N - c); polys = [...polys, ...under]; } this.gap = 0;
    // a new crease without a loop: the flap leaves the flat paper smoothly and rolls over in a round bend, so there is no edge until it is pressed
    this.bend = mode === 'fold' && !c && !hinge ? Math.min(0.012, 0.1 * b, 0.12 * (this.ends[1] - this.ends[0])) : 0;
    // an old crease is already sharp: its flap only arches a little
    const high = mode === 'fold' && !c && hinge ? Math.min(0.17 * (layers > 2 ? 0.44 : layers > 1 ? 0.4 : 1), (layers > 2 ? 0.22 : 0.3) * b) : 0; this.arch = 8 / 3 * (high / b) ** 2; this.spring = high / b * 3.6; this.spread = layers > 1 ? 0.6 : 0.5;
    this.d0 = a; this.h = (b - a) / N; this.D = flip ? (b - a) / 2 : b; this.mid = (s0 + s1) / 2; this.half = Math.max((s1 - s0) / 2, 1e-3);
    const w = Array.from({ length: N + 1 }, (_, i) => { const d = a + Math.min(N - 0.2, Math.max(0.2, i)) * this.h; return polys.reduce((t, P) => t + width(P, d), 0); }), top = Math.max(...w);
    this.w = w.map(x => Math.max(0.06, x / top));
    const firm = i => this.w[i] >= 0.3, near = Math.max(1, this.w.findIndex((_, i) => firm(i))), far = Math.min(N - 1, N - [...this.w].reverse().findIndex((_, i) => firm(N - i)));   // nobody turns a model over by its thin tips
    const pinch = flip ? [near, far] : this.D > 1.9 ? [Math.round((N + c) * 0.5), N - 1] : [N - 1];
    this.grips = pinch.map(i => ({ i, d: a + i * this.h }));
    this.twist = board ? 0 : Math.min(0.05, 0.04 * this.half * carry / this.D);   // a narrow flap can hardly twist
    this.frames = [];
  }
  // how high the hands lift a model that is turned over
  raise(t) { const u = Math.min(1, t / this.carry); return this.D * Math.sin(PI * jerk(u)) * 1.02 + 0.14 * Math.sin(PI * u) ** 2; }
  // where hand g is at time t: x, z and the angle of the paper between its fingers
  hand(g, t) {
    const u = jerk(t / this.carry), D = this.D;
    if (this.mode === 'flip') { // both hands lift the model, roll it over in the air and lay it down
      const th = PI * u, c = Math.cos(th), s = Math.sin(th), hold = 1 - 0.03 * s * s, up = this.raise(t);
      return [g.d * c * hold, up + g.d * s * hold, th];
    }
    // swing the edge over in an arc, staying a little inside full stretch so the paper curls
    const open = this.mode === 'open', p = open ? 1 : jerk((t - this.carry) / this.press * 1.25), th = open ? PI * (1 - u) : (PI - this.gap * (1 - p)) * u, s = Math.sin(th);
    if (this.bend) { // straight paper beyond a bend that starts wide and tightens as the flap comes over
      const a = PI * u, q = this.bend * (1 + 1.2 * (1 - u)) * (1 - p), R = Math.min(q, 0.25 * D), L = D - R * a - (D - g.d), sag = (this.board ? 0.01 : 0.1) * Math.sin(a) ** 2;
      return [R * Math.sin(a) + L * (1 - sag) * Math.cos(a), (R * (1 - Math.cos(a)) + L * (1 - sag) * Math.sin(a)) * (1 - smooth((a - 2.1) / 1.04)) + 0.004, a + (this.board ? 0 : 0.3) * Math.sin(a)];
    }
    const slack = (this.board ? this.c ? 0.06 : 0.01 : 0.14) * s * s + this.arch * (1 - Math.cos(th)) / 2 * (1 - p), r = g.d * (1 - slack);
    return [r * Math.cos(th), r * s * 0.95 + 0.004, th + (this.board ? 0 : open ? -0.5 : 0.5) * s];
  }
  // One implicit time step per frame: find the link angles that balance inertia, weight, stiffness, hands and table.
  *run() {
    const { h, w, mode } = this, flip = mode === 'flip', R = flip ? 2 : 0, n = N + R, open = mode === 'open', th = new Float64Array(N), old = new Float64Array(N), x0 = [this.d0, 0], c = this.c;
    if (open) th.fill(PI);
    const px = new Float64Array(N + 1), pz = new Float64Array(N + 1), ox = new Float64Array(N + 1), oz = new Float64Array(N + 1), vx = new Float64Array(N + 1), vz = new Float64Array(N + 1);
    const gx = new Float64Array(N + 2), gz = new Float64Array(N + 2), ax = new Float64Array(N + 2), az = new Float64Array(N + 2), H = new Float64Array(n * n), G = new Float64Array(n);
    const shape = () => { px[0] = x0[0]; pz[0] = x0[1]; for (let i = 0; i < N; i++) { px[i + 1] = px[i] + h * Math.cos(th[i]); pz[i + 1] = pz[i] + h * Math.sin(th[i]); } };
    const keep = () => { const f = new Float32Array((N + 1) * 3); for (let i = 0; i <= N; i++) { f[i * 3] = px[i]; f[i * 3 + 1] = pz[i]; f[i * 3 + 2] = i === 0 ? th[0] : i === N ? th[N - 1] : (th[i - 1] + th[i]) / 2; } this.frames.push(f); };
    shape(); keep(); ox.set(px); oz.set(pz);
    const stiff = GRAVITY * Math.max(SAG, this.D * 0.7) ** 3 * (this.board ? 20 : 1) * (mode === 'fold' ? Math.min(1, this.D) ** 2 : 1), damp = stiff * 0.05 / DT, drag = Math.exp(-5 * DT), steps = Math.ceil(this.T * FPS), HOLD = 3e6, TABLE = 2e7;
    const give = Math.max(5, Math.ceil(4 * this.bend / h));   // a thick stack gives way in the bend and stays straight beyond it
    for (let st = 1; st <= steps; st++) {
      const t = Math.min(this.T, st * DT), p = mode === 'fold' ? smooth((t - this.carry) / this.press * 1.4) : 0, hands = this.grips.map(g => [g.i, ...this.hand(g, t)]);
      old.set(th); for (let i = 0; i <= N; i++) { vx[i] = (px[i] - ox[i]) * drag; vz[i] = (pz[i] - oz[i]) * drag; ox[i] = px[i]; oz[i] = pz[i]; }
      for (let it = 0; it < 12; it++) {
        H.fill(0); G.fill(0); gx[N + 1] = gz[N + 1] = ax[N + 1] = az[N + 1] = 0;
        for (let i = 0; i <= N; i++) { // forces on the points
          const m = w[i] * h, k = m / (DT * DT); gx[i] = k * (px[i] - ox[i] - vx[i]); gz[i] = k * (pz[i] - oz[i] - vz[i]) - m * this.g; ax[i] = az[i] = k;
          if (pz[i] < 0) { gz[i] += TABLE * h * pz[i]; az[i] += TABLE * h; }
        }
        for (const [i, x, z] of hands) { gx[i] += HOLD * (px[i] - x); gz[i] += HOLD * (pz[i] - z); ax[i] += HOLD; az[i] += HOLD; }
        for (let i = N - 1; i >= 0; i--) { gx[i] += gx[i + 1]; gz[i] += gz[i + 1]; ax[i] += ax[i + 1]; az[i] += az[i + 1]; }
        if (flip) { G[0] = gx[0]; G[1] = gz[0]; H[0] = ax[0]; H[n + 1] = az[0]; }
        for (let j = 0; j < N; j++) {
          const sj = Math.sin(th[j]) * h, cj = Math.cos(th[j]) * h, J = j + R; G[J] = -sj * gx[j + 1] + cj * gz[j + 1];
          for (let k = 0; k <= j; k++) H[J * n + k + R] = Math.sin(th[k]) * h * sj * ax[j + 1] + Math.cos(th[k]) * h * cj * az[j + 1];
          H[J * n + J] += Math.max(0, -(cj * gx[j + 1] + sj * gz[j + 1])) + 1e-6;
          if (flip) { H[J * n] = -sj * ax[j + 1]; H[J * n + 1] = cj * az[j + 1]; }
        }
        const turn = (j, i, k, e) => { G[j + R] += k * e; H[(j + R) * n + j + R] += k; if (i >= 0) { G[i + R] -= k * e; H[(i + R) * n + i + R] += k; H[(j + R) * n + i + R] -= k; } };
        for (let j = 1; j < N; j++) { const k = stiff * (w[j] + w[j - 1]) / 2 / h * ((this.board && j < (c ? 2 * c + 2 : give) ? 0.3 : 1) * (c && j === c ? (this.hinge ? 0.02 : (1 - p) ** 3) : 1)), e = th[j] - th[j - 1]; turn(j, j - 1, k, e); turn(j, j - 1, damp * (w[j] + w[j - 1]) / 2 / h * 0.02, e - old[j] + old[j - 1]); }
        if (c) turn(0, -1, stiff * w[0] / h * 2, th[0]); else if (!flip && !this.hinge) turn(0, -1, stiff * w[0] / h * 2 * (1 - p) ** 3, th[0]);   // a fresh fold curls out of the flat sheet; pressing turns the curl into a crease
        if (!c && this.spring && th[0] > PI - this.spring) turn(0, -1, stiff * w[0] / h * (1 - p) ** 2 * smooth((t / this.carry - 0.45) / 0.4), th[0] - PI + this.spring);   // an unpressed bend springs open
        for (const [i, , , a] of hands) for (const j of [i - 1, i]) if (j < N) turn(j, -1, stiff * 4 * w[i] / h * 0.3, th[j] - a);
        if (p > 0) for (let j = 0; j < N; j++) turn(j, -1, stiff * 3 * p * h, th[j] - (j < c ? 0 : PI));
        // Cholesky
        for (let j = 0; j < n; j++) {
          let d = H[j * n + j]; for (let k = 0; k < j; k++) d -= H[j * n + k] ** 2; d = Math.sqrt(Math.max(d, 1e-9)); H[j * n + j] = d;
          for (let i = j + 1; i < n; i++) { let v = H[i * n + j]; for (let k = 0; k < j; k++) v -= H[i * n + k] * H[j * n + k]; H[i * n + j] = v / d; }
          let v = G[j]; for (let k = 0; k < j; k++) v -= H[j * n + k] * G[k]; G[j] = v / d;
        }
        let big = 0; for (let j = n - 1; j >= 0; j--) { let v = G[j]; for (let k = j + 1; k < n; k++) v -= H[k * n + j] * G[k]; G[j] = v / H[j * n + j]; big = Math.max(big, Math.abs(G[j])); }
        const q = Math.min(1, 0.35 / big); if (flip) { x0[0] -= G[0] * q; x0[1] -= G[1] * q; } for (let j = 0; j < N; j++) th[j] -= G[j + R] * q;
        shape(); if (big < 2e-4) break;
      }
      keep(); if (st % 4 === 0) yield;
    }
    if (mode === 'fold') this._levels(); this._slides();
    this.done = true;
  }
  // A thumb runs along the crease from one end to the other, taking `ride` seconds. Ahead of it
  // the paper is still curved, underneath it the curl is squeezed out, behind it the seam is set.
  passed(s, t, ride) { const W = this.W, [a, b] = this.ends; return smooth((jerk2((t - this.carry) / ride) * (b - a + W) - Math.max(0, Math.min(b - a, s - a))) / W); }
  // where the seam is already set: a front that always runs the whole length, also on a crease hardly longer than a thumb is wide
  set(s, t, ride) { const W = this.W, [a, b] = this.ends, L = b - a, lo = 0.5 * W / (L + W), hi = Math.max(0.9, (L + 0.5 * W) / (L + W)), f = (jerk2((t - this.carry) / ride) - lo) / (hi - lo), x = Math.max(0, Math.min(1, (s - a) / L)); return smooth((f * 1.15 - x) / 0.15); }
  // the moment of the simulation in which the paper stands 1 - q times as high as before pressing
  local(q) { const L = this.level, x = Math.min(1, Math.max(0, q)) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(x)); return L[i] + (L[i + 1] - L[i]) * (x - i); }
  pressed(q) { return smooth((q - 0.7) / 0.3); }
  _levels() {
    if (this.bend || this.many) { // a round bend slides sideways as well as down: pace the press by how far the paper really moves
      const from = Math.round(this.carry * FPS), F = this.frames, sum = [0], n = 40; for (let k = from + 1; k < F.length; k++) { let m = 0; for (let i = 0; i < F[k].length; i += 3) m = Math.max(m, Math.hypot(F[k][i] - F[k - 1][i], F[k][i + 1] - F[k - 1][i + 1])); sum.push(sum.at(-1) + m); }
      const all = sum.at(-1); this.W = Math.max(this.spread, Math.min(4, 14 * all)); this.level = [this.carry]; let k = 0;
      for (let j = 1; j <= n; j++) { const want = all * 0.995 * j / n; while (k < sum.length - 2 && sum[k + 1] < want) k++; this.level.push((from + k + Math.min(1, Math.max(0, (want - sum[k]) / (sum[k + 1] - sum[k] || 1)))) / FPS); }
      return;
    }
    const from = Math.round(this.carry * FPS), top = this.frames.slice(from).map(f => { let m = 0; for (let i = 1; i < f.length; i += 3) m = Math.max(m, f[i]); return m; }), n = 20, H = top[0];
    this.W = Math.max(this.spread, Math.min(2.6, 7.6 * H)); this.level = [this.carry]; let k = 0;
    for (let j = 1; j <= n; j++) { const want = H * (1 - j / n * 0.97); while (k < top.length - 1 && top[k + 1] > want) k++; const a = top[k], b = top[Math.min(k + 1, top.length - 1)], w = a > b ? Math.min(1, Math.max(0, (a - want) / (a - b))) : 0; this.level.push(Math.min(this.T, Math.max(this.level[j - 1], (from + k + w) / FPS))); }
  }
  // One end of the edge runs slightly ahead of the other, so from one line across the crease to the next the paper also slides along its
  // own curve. Paper does not shear: it gives way sideways instead, along the crease. How far follows from the slide, added up from the
  // edge of the still paper, frame by frame.
  _slides() {
    const h = this.h, F = this.frames; this.slides = F.map((P, k) => {
      const J = new Float32Array(N + 1), Q = F[k + 1]; if (!Q) return J; let j = 0, last = 0;
      for (let i = 0; i <= N; i++) { const q = i * 3, a = P[q + 2], v = ((Q[q] - P[q]) * Math.cos(a) + (Q[q + 1] - P[q + 1]) * Math.sin(a)) * FPS; if (i) j += (v + last) / 2 * h; last = v; J[i] = j; } return J; });
  }
  // how far the paper at (d, s) gives way along the crease at time t
  slip(d, s, t) {
    const m = t < this.carry ? this.twist / this.half * smooth(t / 0.5) * smooth((this.carry - t) / 0.5) : 0; if (!m) return 0;
    const T = this.slides, a = Math.max(0, Math.min(N - 1e-9, (d - this.d0) / this.h)), i = Math.floor(a), u = a - i, f = Math.max(0, Math.min(T.length - 1.0001, (t + m * (s - this.mid)) * FPS - .5)), j = Math.floor(f), w = f - j, A = T[j], B = T[j + 1]; return -m * ((A[i] + (A[i + 1] - A[i]) * u) * (1 - w) + (B[i] + (B[i + 1] - B[i]) * u) * w);
  }
  settle(t) { return smooth((t / this.carry - 0.8) / 0.2); }
  // surface point and normal at paper position (d, s), time t. One end of the edge runs slightly ahead, as it does in a real hand.
  at(d, s, t, out) {
    const lag = this.twist * (s - this.mid) / this.half * smooth(t / 0.5) * smooth((this.carry - t) / 0.5);
    const F = this.frames, f = Math.max(0, Math.min(F.length - 1.0001, (t + lag) * FPS)), fi = Math.floor(f), w = f - fi, P = F[fi], Q = F[fi + 1];
    const a = Math.max(0, Math.min(N - 1e-9, (d - this.d0) / this.h)), i = Math.floor(a) * 3, u = a - Math.floor(a), v = k => P[k] + (Q[k] - P[k]) * w, h = this.h, u2 = u * u, u3 = u2 * u;
    const A = v(i + 2), B = v(i + 5), x0 = v(i), x1 = v(i + 3), z0 = v(i + 1), z1 = v(i + 4), b0 = 2 * u3 - 3 * u2 + 1, b1 = 3 * u2 - 2 * u3, m0 = (u3 - 2 * u2 + u) * h, m1 = (u3 - u2) * h, e = A + (B - A) * u;
    out[0] = b0 * x0 + b1 * x1 + m0 * Math.cos(A) + m1 * Math.cos(B); out[1] = s; out[2] = b0 * z0 + b1 * z1 + m0 * Math.sin(A) + m1 * Math.sin(B);
    out[3] = -Math.sin(e); out[4] = 0; out[5] = Math.cos(e);
  }
}
