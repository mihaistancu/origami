// Two other ways to look at the same paper, out of curiosity: without light, shadow or texture.
//
// Net shows the triangles that the drawing is made of. Points shows the sheet as the paper engine moves it: evenly spread points, each
// linked to its neighbours. A link keeps its length to within a tenth, because paper hardly stretches; where the sheet is
// bent, points and links turn from blue to orange.
import * as THREE from 'three';

const WIDE = 512, ROWS = 48;                              // points in one row of the texture; squares along one side of the net of points
const pass = map => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { map: { value: map } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp float; uniform sampler2D map; out vec4 color; void main() { color = vec4(texelFetch(map, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }' })); m.frustumCulled = false; return m; };

class Net {
  constructor() {
    this.map = null; this.of = null;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uAt: { value: null }, uFront: { value: new THREE.Color() }, uRear: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uFlip: { value: 0 } },
      vertexShader: `in uint spot; uniform highp sampler2D uAt; out vec3 vB;
void main() { int k = int(spot); vec3 p = texelFetch(uAt, ivec2(k % ${WIDE}, k / ${WIDE}), 0).xyz; int c = gl_VertexID % 3; vB = vec3(c == 0, c == 1, c == 2); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      // a line along each side of a triangle; triangles smaller than a few pixels blend into one tone
      fragmentShader: `precision highp float; in vec3 vB; uniform vec3 uFront, uRear, uLine; uniform float uFlip; out vec4 color;
void main() { vec3 w = fwidth(vB), d = vB / max(w, 1e-6); float line = 1.0 - smoothstep(.45, 1.25, min(d.x, min(d.y, d.z))), small = smoothstep(.12, .5, max(w.x, max(w.y, w.z))); color = vec4(mix(gl_FrontFacing == uFlip > .5 ? uFront : uRear, uLine, mix(line * .85, .42, small)), 1.0); }` })); this.mesh.frustumCulled = false;
  }
  show(body, uni) {
    const n = body.P.length / 3, rows = Math.ceil(n / WIDE), u = this.mesh.material.uniforms;
    if (!this.map || this.map.image.height < rows) { if (this.map) this.map.dispose(); this.map = new THREE.DataTexture(new Float32Array(WIDE * rows * 4), WIDE, rows, THREE.RGBAFormat, THREE.FloatType); u.uAt.value = this.map; }
    const D = this.map.image.data, P = body.P; for (let k = 0, i = 0, o = 0; k < n; k++, i += 3, o += 4) { D[o] = P[i]; D[o + 1] = P[i + 1]; D[o + 2] = P[i + 2]; } this.map.needsUpdate = true;
    if (this.of !== body) { this.of = body; const g = this.mesh.geometry; g.dispose(); const N = this.mesh.geometry = new THREE.BufferGeometry(); N.setAttribute('spot', new THREE.BufferAttribute(Uint32Array.from(body.net), 1)); N.setDrawRange(0, body.net.length); }
    const c = uni.uColor.value; u.uFlip.value = uni.uFlip.value; u.uFront.value.copy(c).convertLinearToSRGB().lerp(new THREE.Color(1, 1, 1), .45); u.uRear.value.setRGB(.955, .945, .925); u.uLine.value.copy(c).convertLinearToSRGB().multiplyScalar(.38);
    return `The net the drawing is made of: ${(body.net.length / 3).toLocaleString('en')} triangles between ${n.toLocaleString('en')} points.`;
  }
}

class Points {
  constructor() {
    const mat = (vertex, fragment) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, uniforms: { uSize: { value: 4 } }, vertexShader: `in float bend; out float vBend; uniform float uSize; void main() { vBend = bend; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${vertex} }`, fragmentShader: `precision highp float; in float vBend; out vec4 color; const vec3 FLAT = vec3(.22, .42, .70), BENT = vec3(.95, .42, .05); void main() { float b = smoothstep(0.0, 1.0, vBend); vec3 c = mix(FLAT, BENT, b); ${fragment} }` });
    this.dots = new THREE.Points(new THREE.BufferGeometry(), mat('gl_PointSize = uSize * (1.0 + .5 * bend);', 'float r = length(gl_PointCoord - .5) * 2.0, w = fwidth(r); color = vec4(c, (1.0 - smoothstep(1.0 - w, 1.0, r)) * .9);'));
    this.links = new THREE.LineSegments(new THREE.BufferGeometry(), mat('', 'color = vec4(c, mix(.30, .75, b));')); this.links.renderOrder = -1; this.dots.frustumCulled = this.links.frustumCulled = false; this.mesh = new THREE.Group(); this.mesh.add(this.links, this.dots); this.of = null;
  }
  // points spread evenly over the sheet, each on the panel it belongs to
  _spread(M) {
    const V = M.V, lo = [0, 1].map(d => Math.min(...V.map(v => v[d]))), hi = [0, 1].map(d => Math.max(...V.map(v => v[d]))), step = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / ROWS, at = new Map(), f = [], x = [], y = [];
    const F = M.faces.map(f => { const P = f.poly, s = Math.sign(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)); return P.map((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) * s || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l, (-(q[1] - p[1]) * p[0] + (q[0] - p[0]) * p[1]) / l]; }); });
    // a sheet standing on its corner gets its points along its own sides
    const on = V.filter(v => Math.hypot(...v) > Math.max(...V.map(w => Math.hypot(...w))) - 1e-6), tilted = on.some(v => Math.abs(v[0]) < 1e-6), n = ROWS, spots = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.hypot(...on[0]); spots.push(tilted ? [(u - v) / 2 * r, (u + v) / 2 * r] : [lo[0] + (u + 1) / 2 * (hi[0] - lo[0]), lo[1] + (v + 1) / 2 * (hi[1] - lo[1])]); }
    spots.forEach(([p, q], k) => { let best = -1, room = -1e-5; F.forEach((E, i) => { const m = Math.min(...E.map(e => e[0] * p + e[1] * q - e[2])); if (m > room) { room = m; best = i; } }); if (best < 0) return; at.set(k, f.length); f.push(best); x.push(p); y.push(q); });
    const net = [], links = [], id = (i, j) => at.get(i * (n + 1) + j); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = id(i, j), b = i < n ? id(i + 1, j) : undefined, c = j < n ? id(i, j + 1) : undefined, d = i < n && j < n ? id(i + 1, j + 1) : undefined; if (a === undefined) continue; if (b !== undefined) links.push(a, b); if (c !== undefined) links.push(a, c); if (b !== undefined && d !== undefined) net.push(a, b, d); if (c !== undefined && d !== undefined) net.push(a, d, c); }
    const N = f.length; return { set: { n: N, f: Int32Array.from(f), x: Float64Array.from(x), y: Float64Array.from(y), raw: true }, P: new Float32Array(N * 3), off: new Float32Array(N * 3), net, links };
  }
  // a simulated sheet brings its own points; its links are the sides of its triangles
  _own(body) { const seen = new Set(), links = []; for (let i = 0; i < body.net.length; i += 3) for (let d = 0; d < 3; d++) { const a = body.net[i + d], b = body.net[i + (d + 1) % 3], k = Math.min(a, b) * 1e6 + Math.max(a, b); if (!seen.has(k)) { seen.add(k); links.push(a, b); } } return { P: body.P, net: body.net, links }; }
  show(paper, size) {
    const M = paper.model, own = paper.worn !== paper.now, key = own ? paper.worn : M;
    if (this.of !== key) { this.of = key; const S = this.S = own ? this._own(paper.worn) : this._spread(M), n = S.P.length / 3; S.bend = new Float32Array(n); S.N = new Float32Array(n * 3); S.A = new Float32Array(n);
      for (const [m, index] of [[this.dots, null], [this.links, S.links]]) { m.geometry.dispose(); const g = m.geometry = new THREE.BufferGeometry(); g.setAttribute('position', S.a ||= new THREE.BufferAttribute(S.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('bend', S.b ||= new THREE.BufferAttribute(S.bend, 1).setUsage(THREE.DynamicDrawUsage)); if (index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1)); } }
    const S = this.S, { P, N, A, bend, net } = S; if (!own) { const [i, t] = paper.time; M.drawn = true; M.eval(i, t, S.set, P, S.off); M.drawn = false; }
    // how far the triangles around a point turn away from each other: 0 flat, 1 folded
    N.fill(0); A.fill(0); for (let i = 0; i < net.length; i += 3) { const a = net[i] * 3, b = net[i + 1] * 3, c = net[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z); for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; A[k / 3] += l; } }
    for (let k = 0; k < A.length; k++) { const j = k * 3, l = Math.sqrt(N[j] * N[j] + N[j + 1] * N[j + 1] + N[j + 2] * N[j + 2]); bend[k] = A[k] > 1e-12 ? Math.min(1, (1 - l / A[k]) * 2.2) : 1; }
    S.a.needsUpdate = S.b.needsUpdate = true; this.dots.material.uniforms.uSize.value = size;
    return `${A.length.toLocaleString('en')} points of the sheet and the ${(S.links.length / 2).toLocaleString('en')} links between them. The links bend but hold their length to within a tenth, even in the middle of a fold. Blue lies flat, orange is bent.`;
  }
}

export class Looks {
  constructor(renderer) { this.r = renderer; this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.end = new THREE.Scene(); this.kinds = {}; }
  setSize(w, h) { this.w = w; this.h = h; if (this.target) this.target.setSize(w, h); }
  // kind: 'net' or 'points'; returns a line that says what can be seen
  render(kind, camera, paper, dpr) {
    if (!this.target) { this.target = new THREE.WebGLRenderTarget(this.w, this.h, { samples: 4, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); this.end.add(pass(this.target.texture)); }
    const v = this.kinds[kind] ||= kind === 'net' ? new Net() : new Points(), text = kind === 'net' ? v.show(paper.worn, paper.uni) : v.show(paper, 2.6 * dpr), r = this.r;
    this.scene.children.length = 0; this.scene.add(v.mesh); paper.mesh.updateWorldMatrix(true, false); v.mesh.matrixAutoUpdate = false; v.mesh.matrix.copy(paper.mesh.matrixWorld);
    r.setRenderTarget(this.target); r.setClearColor('#fff', 1); r.clear(); r.render(this.scene, camera); r.setRenderTarget(null); r.render(this.end, this.cam); r.setClearColor('#000', 0); return text;
  }
}
