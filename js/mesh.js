import * as THREE from 'three';

// Each facet is a fan around its centre, so a shader can draw the edge lines from
// the distance to the rim. Thin quads join facets across creases, closing the paper.
export class PaperMesh {
  constructor(model, color) {
    this.model = model;
    const C = model.corners.length, F = model.faces.length;
    this.pos = new Float32Array((C * 3 + model.edges.length * 6) * 3);
    const n = this.pos.length / 3;
    this.rim = new Float32Array(n); this.kind = new Float32Array(n);
    this.tris = [];                                   // [c0, c1, facet]
    const edgeOf = new Map();
    for (const e of model.edges) { edgeOf.set(e.a.c0, e); if (e.b) edgeOf.set(e.b.c0, e); }
    model.faces.forEach((f, i) => {
      const pts = f.v.map(v => model.V[v]), c = [0, 0]; pts.forEach(p => { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; });
      pts.forEach((p, j) => {
        const q = pts[(j + 1) % pts.length], k = this.tris.length * 3;
        this.rim[k + 2] = Math.abs((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1]);
        this.tris.push([f.start + j, f.start + (j + 1) % pts.length, i, edgeOf.get(f.start + j)]);
      });
    });
    this.bridge = model.edges.filter(e => e.b);
    this.kind.fill(-1, this.tris.length * 3);
    this.cen = new Float32Array(F * 3);
    this.out = new Float32Array(C * 3);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rim', new THREE.BufferAttribute(this.rim, 1));
    g.setAttribute('kind', new THREE.BufferAttribute(this.kind, 1));
    this.uni = { uColor: { value: new THREE.Color(color) }, uBack: { value: new THREE.Color('#f7f5ef') }, uFlip: { value: model.def.up === 'color' ? 1 : 0 }, uActive: { value: 0 }, uPx: { value: 1 } };
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, flatShading: true, fog: false, roughness: 0.85, metalness: 0 });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.uni);
      s.vertexShader = 'attribute float rim; attribute float kind; varying float vRim; varying float vKind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim; vKind = kind;');
      s.fragmentShader = 'uniform vec3 uColor; uniform vec3 uBack; uniform float uFlip; uniform float uActive; varying float vRim; varying float vKind;\n' + s.fragmentShader.replace('#include <color_fragment>', `
        bool front = gl_FrontFacing; if (uFlip > 0.5) front = !front;
        vec3 paper = (vKind < -0.5) ? uColor : (front ? uBack : uColor);
        float w = fwidth(vRim);
        float line = 1.0 - smoothstep(w * 0.6, w * 1.6, vRim);
        float wide = 1.0 - smoothstep(w * 1.5, w * 2.6, vRim);
        if (vKind > 2.5) { paper = mix(paper, vec3(1.0, 0.62, 0.0), wide * uActive); paper = mix(paper, paper * 0.62, line * (1.0 - uActive)); }
        else if (vKind > 1.5) paper = mix(paper, paper * 0.42, line * 0.8);
        else if (vKind > 0.5) paper = mix(paper, paper * 0.7, line * 0.75);
        diffuseColor.rgb = paper;`);
    };
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.marks = model.marks.map(m => {
      const d = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: m.color, fog: false, side: THREE.DoubleSide }));
      d.matrixAutoUpdate = false; this.mesh.add(d); return d;
    });
    this.step = -1;
  }
  set color(c) { this.uni.uColor.value.set(c); }
  // pos runs 0..steps; whole numbers are the resting states between steps
  update(pos, guide = true) {
    const M = this.model, i = Math.min(M.n - 1, Math.floor(pos)), t = pos - i, e = t * t * (3 - 2 * t);
    const P = M.sample(i, e, this.out);
    if (this.step !== i) {
      this.step = i;
      this.tris.forEach(([, , , ed], k) => { this.kind.fill(!ed.b ? 2 : ed.active[i] ? (ed.birth < i ? 4 : 3) : ed.birth < i ? 1 : 0, k * 3, k * 3 + 3); });
      this.geo.attributes.kind.needsUpdate = true;
    }
    this.uni.uActive.value = guide ? Math.min(1, Math.min(t, 1 - t) * 8) : 0;
    if (t === 0) this.tris.forEach(([, , , ed], k) => { if (ed.b && ed.birth === i) this.kind.fill(0, k * 3, k * 3 + 3); }), this.step = -1, this.geo.attributes.kind.needsUpdate = true;
    const X = this.pos, cen = this.cen; let o = 0;
    M.faces.forEach((f, j) => { let x = 0, y = 0, z = 0; const n = f.v.length; for (let c = f.start; c < f.start + n; c++) { x += P[c * 3]; y += P[c * 3 + 1]; z += P[c * 3 + 2]; } cen[j * 3] = x / n; cen[j * 3 + 1] = y / n; cen[j * 3 + 2] = z / n; });
    const put = (A, k) => { X[o++] = A[k * 3]; X[o++] = A[k * 3 + 1]; X[o++] = A[k * 3 + 2]; };
    for (const [a, b, f] of this.tris) { put(P, a); put(P, b); put(cen, f); }
    for (const { a, b } of this.bridge) { put(P, a.c0); put(P, b.c1); put(P, a.c1); put(P, a.c1); put(P, b.c1); put(P, b.c0); }
    this.geo.attributes.position.needsUpdate = true;
    let low = 1e9; for (let k = 2; k < P.length; k += 3) if (P[k] < low) low = P[k];
    this.low = low;
    M.marks.forEach((m, k) => this._mark(m, this.marks[k], P, i, e));
  }
  _mark(m, d, P, i, t) {
    const s = i > m.step ? 1 : i === m.step ? t : 0; d.visible = s > 0.01; if (!d.visible) return;
    const f = this.model.faces[m.face], V = this.model.V, c = f.start, p = k => new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
    const a = V[f.v[0]]; let j = 1, best = 0;
    const u = V[f.v[1]]; for (let q = 2; q < f.v.length; q++) { const w = V[f.v[q]], cr = Math.abs((u[0] - a[0]) * (w[1] - a[1]) - (u[1] - a[1]) * (w[0] - a[0])); if (cr > best) { best = cr; j = q; } }
    const w = V[f.v[j]], D = (u[0] - a[0]) * (w[1] - a[1]) - (u[1] - a[1]) * (w[0] - a[0]);
    const A = p(c), U = p(c + 1).sub(A), W = p(c + j).sub(A);
    const map = (x, y) => { const s1 = (x * (w[1] - a[1]) - y * (w[0] - a[0])) / D, s2 = (y * (u[0] - a[0]) - x * (u[1] - a[1])) / D; return U.clone().multiplyScalar(s1).addScaledVector(W, s2); };
    const ux = map(m.ux[0], m.ux[1]), uy = map(m.uy[0], m.uy[1]), N = map(1, 0).cross(map(0, 1)).normalize().multiplyScalar(m.side);
    const o = A.add(map(m.p[0] - a[0], m.p[1] - a[1])).addScaledVector(N, 0.003 + 0.0015 * this.marks.indexOf(d));
    d.matrix.makeBasis(ux.multiplyScalar(m.rx * s), uy.multiplyScalar(m.ry * s), N).setPosition(o);
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.marks.forEach(d => { d.geometry.dispose(); d.material.dispose(); }); }
}

export function lights(scene, shadow) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#a9c4bc', 1.9));
  const s = new THREE.DirectionalLight('#fff6e6', 2.1); s.position.set(-2.4, 5, 2.2); scene.add(s);
  if (shadow) {
    s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 6; s.shadow.bias = -0.0005;
    Object.assign(s.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 });
  }
  return s;
}
// paper lies on the table: its x stays x, its y points away from the viewer, its z points up
export const toTable = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
