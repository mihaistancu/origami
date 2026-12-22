// The light the paper is photographed in: plain white all around, no table, no shadow on any ground.
//
// The light stands still and the piece turns in it: a large soft window up to the left of the viewer, and an even white dome behind the
// viewer. So every side that one turns towards oneself is lit, and the window gives each fold its own shade. The two are split into many
// small lights, each with a shadow of its own, so that folds grow a little darker inside, as they do in a photo. All shadows are drawn in
// one go into one large picture. The lights are shifted by tiny amounts from frame to frame and the frames are averaged, until the
// picture is as smooth as a photo. While the piece turns or the paper moves, every spot takes the average of its own last pictures along.
import * as THREE from 'three';
import { MARKS } from './engine.js';

export const LIGHTS = 36; const KEY = 16, SKY = LIGHTS - KEY, TILES = 6;
const fract = x => x - Math.floor(x), norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// as the viewer sees it: x to the right, y up, z towards the viewer
const WINDOW = norm([-0.56, 0.62, 0.70]), WX = norm(cross([0, 1, 0], WINDOW)), WY = cross(WINDOW, WX), WIDE = .84, HIGH = .72;
const WHITE = 1.2;                                        // this bright and brighter is plain white in the picture
const DEF = { WHITE, LIGHTS, KEY, SKY, TILES, WINDOW: `vec3(${WINDOW.map(x => x.toFixed(5)).join()})` };

// Set number k of small lights. Every set alone is a fair picture of the light; together they fill it evenly.
function lightSet(k, dir, turn) {
  const a = fract(k * 0.7548777), b = fract(k * 0.5698403), put = (i, d) => { dir[i].set(...d, 0).applyMatrix4(turn); };
  for (let i = 0; i < KEY; i++) { const u = fract((i + .5) / KEY + a) - .5, v = fract(i * 0.6180340 + .5 + b) - .5; put(i, norm(WINDOW.map((w, d) => w + WX[d] * u * WIDE + WY[d] * v * HIGH))); }
  for (let i = 0; i < SKY; i++) { const z = fract((i + .5) / SKY + a), f = 6.2831853 * fract(i * 0.6180340 + b), r = Math.sqrt(1 - z * z); put(KEY + i, [r * Math.cos(f), r * Math.sin(f), z]); }
}

// One small piece of paper surface, tiling: fibres and pulp. Red and green are the slope, blue is the tone, alpha the height.
function fibres(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size); g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * size, y = rnd() * size, a = rnd() * 6.283, l = 14 + rnd() * 60, b = (rnd() - .5) * 1.6, w = .7 + rnd() * 1.9, up = rnd() < .56; g.strokeStyle = up ? `rgba(255,255,255,${.05 + rnd() * .13})` : `rgba(0,0,0,${.05 + rnd() * .11})`; g.lineWidth = w;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { const X = x + ox, Y = y + oy; if (X < -80 || Y < -80 || X > size + 80 || Y > size + 80) continue; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * .5, Y + Math.sin(a) * l * .5, X + Math.cos(a + b) * l, Y + Math.sin(a + b) * l); g.stroke(); }
  }
  const px = g.getImageData(0, 0, size, size).data, n = size * size, H = new Float32Array(n), M = size - 1; for (let i = 0; i < n; i++) H[i] = px[i * 4] / 255 - .5;
  const blur = (A, r) => { const t = new Float32Array(n), o = new Float32Array(n), w = 1 / (2 * r + 1); for (let y = 0; y < size; y++) { let q = 0; for (let k = -r; k <= r; k++) q += A[y * size + (k & M)]; for (let x = 0; x < size; x++) { t[y * size + x] = q * w; q += A[y * size + ((x + r + 1) & M)] - A[y * size + ((x - r) & M)]; } } for (let x = 0; x < size; x++) { let q = 0; for (let k = -r; k <= r; k++) q += t[(k & M) * size + x]; for (let y = 0; y < size; y++) { o[y * size + x] = q * w; q += t[((y + r + 1) & M) * size + x] - t[((y - r) & M) * size + x]; } } return o; };
  const noise = Float32Array.from({ length: n }, () => rnd() - .5), fine = blur(noise, 1), pulp = blur(blur(noise, 9), 9), cloud = blur(blur(noise, 40), 40), out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) H[i] = H[i] * 1.0 + fine[i] * .5 + pulp[i] * 7 + cloud[i] * 22;
  const K = blur(H, 1); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, dx = K[y * size + ((x + 1) & M)] - K[y * size + ((x - 1) & M)], dy = K[((y + 1) & M) * size + x] - K[((y - 1) & M) * size + x], q = v => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5))); out[i * 4] = q(dx * 2); out[i * 4 + 1] = q(dy * 2); out[i * 4 + 2] = q(K[i] * 1.6); out[i * 4 + 3] = q(cloud[i] * 40); }
  const t = new THREE.DataTexture(out, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const shared = {
  uDir: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uLook: { value: new THREE.Matrix3() }, uWasLook: { value: new THREE.Matrix3() },   // from the room to the viewer, now and in the last picture
  uRt: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uUp: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },
  uShade: { value: null }, uBall: { value: .004 }, uPaper: { value: new THREE.Color() }, uFibre: { value: null }, uSpan: { value: 1 },
  uNow: { value: new THREE.Matrix4() }, uWas: { value: new THREE.Matrix4() },   // what the camera sees now and what it saw in the last picture
  uWasEye: { value: new THREE.Vector3() }, uTurn: { value: 0 },                    // where the camera was then, and whether it or the paper has moved
};
// uBall is the radius of a ball around the paper: the shadow pictures are as wide as it.
// How much of each small light arrives at P, which faces N. Where paper is in the way, the light that paper passes on is seen instead.
const LIGHT = /* glsl */`
uniform vec4 uDir[LIGHTS]; uniform vec4 uRt[LIGHTS]; uniform vec4 uUp[LIGHTS];
uniform highp sampler2DShadow uShade; uniform float uBall; uniform vec3 uPaper;
float seen(int i, vec3 P) {
  vec2 q = vec2(dot(P, uRt[i].xyz) + uRt[i].w, dot(P, uUp[i].xyz) + uUp[i].w);
  if (max(abs(q.x), abs(q.y)) > .985) return 1.0;
  vec2 tile = vec2(float(i % TILES), float(i / TILES));
  return texture(uShade, vec3((tile + .5 + .5 * q) / float(TILES), min(1.0, .5 - .5 * (dot(P, uDir[i].xyz) / uBall + uDir[i].w))));
}
// the light of the whole window and of the whole dome on a surface that faces n (as the viewer sees it), with nothing in the way
const vec3 WARM = vec3(1.03, .99, .93) * .54, COOL = vec3(.965, .985, 1.02) * .51;
vec2 open(vec3 n) { float x = dot(n, WINDOW), w = .4; return vec2(x > w ? x : x < -w ? 0.0 : (x + w) * (x + w) / (4.0 * w), .5 + .5 * n.z); }`;

// where a spot was in the last picture: how far it has moved on the screen, which piece it belongs to (0 is the white behind it), and its distance
// from the camera. The light stays with the viewer, so a spot that turns changes its shade: the alpha of the picture tells by how much
// since the last one.
const TRACE = /* glsl */`
in vec4 vNow; in vec4 vWas; layout(location = 0) out vec4 color; layout(location = 1) out vec4 trace;
uniform vec3 uWasEye; uniform mat3 uLook, uWasLook; uniform float uTurn;
vec4 traced(float piece) { return vec4(vNow.xy / vNow.w - vWas.xy / vWas.w, piece, vNow.w); }
float grey(vec3 c) { return dot(c, vec3(.3, .6, .1)); }`;

export function paperMaterial() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, defines: { ...DEF }, side: THREE.FrontSide,
    uniforms: { ...shared, uColor: { value: new THREE.Color() }, uBack: { value: new THREE.Color('#f3efe6') }, uFlip: { value: 0 }, uActive: { value: 0 }, uAbove: { value: 1 }, uEnd: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uThick: { value: 0 }, uFace: { value: 1 }, uTip: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uFade: { value: 0 }, uCut: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) }, uMoved: { value: 0 }, uWasBody: { value: new THREE.Matrix4() }, uTable: { value: null }, uMost: { value: 1 }, uClip: { value: new THREE.Matrix4() },
      uInk: { value: [] }, uInkAxis: { value: [] }, uInkColor: { value: Array.from({ length: MARKS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uInkCount: { value: 0 } },
    vertexShader: /* glsl */`
in vec4 apex; in vec3 was; in vec2 sheet; in vec3 tag; in float side;
uniform float uThick, uMoved, uFace; uniform vec2 uView; uniform mat4 uNow, uWas, uWasBody;
out vec4 vNow; out vec4 vWas; out vec3 vP; out vec3 vN; out vec3 vO; out vec2 vSheet; out float vHem; out float vSeam; flat out vec3 vTag; flat out float vSide;
void main() {
  float face = side * uFace; vec3 p = position + normal * face * uThick * .5; vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; vO = p; vN = mat3(modelMatrix) * normal * face;
  vNow = uNow * w; vWas = uWas * uWasBody * vec4(mix(position, was, uMoved) + normal * face * uThick * .5, 1.0);
  gl_Position = projectionMatrix * viewMatrix * w; vSheet = sheet; vTag = tag; vSeam = apex.w; vSide = face;
  vec4 m = projectionMatrix * viewMatrix * modelMatrix * vec4(p + apex.xyz, 1.0); vHem = length((m.xy / m.w - gl_Position.xy / gl_Position.w) * uView) * .5;
}`,
    fragmentShader: /* glsl */`
precision highp float;
${LIGHT}
uniform vec3 uColor, uBack, uTip[4]; uniform float uFlip, uActive, uAbove, uEnd, uSpan; uniform sampler2D uFibre;
uniform vec4 uInk[${MARKS}]; uniform vec4 uInkAxis[${MARKS}]; uniform vec4 uInkColor[${MARKS}]; uniform int uInkCount;
uniform float uFade; uniform vec3 uCut[4];              // paper beyond a cut fades away while it is taken off
uniform sampler2D uTable; uniform int uMost; uniform mat4 uClip; uniform vec2 uView;
in vec3 vP; in vec3 vN; in vec3 vO; in vec2 vSheet; in float vHem; in float vSeam; flat in vec3 vTag; flat in float vSide;
${TRACE}
// how strongly the guide line of a crease shows, r pixels from the middle of its fold; only on the side that can be seen
float lit1(float code, float r) { float bits = floor(code / 10.0 + .001), pick = uAbove > .5 ? 1.0 : 2.0; return (1.0 - smoothstep(1.0, 2.1, r)) * mix(mod(floor(bits / pick), 2.0), mod(floor(bits / (pick * 4.0)), 2.0), uEnd); }
void main() {
  float type = vTag.z; int face = int(vTag.x + .5);
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN), dx = dFdx(vP), dy = dFdy(vP); bool cut = type > 1.5 && type < 2.5;
  if (cut) N = normalize(cross(dx, dy));
  bool dyed = vSide > 0.0 == uFlip > .5; vec3 paper = dyed && !cut ? uColor : uBack;
  // white paper hidden under other layers takes their colour where creases meet (see PaperMesh._hide)
  if (!cut && !dyed) { float h = 0.0; for (int k = 0; k < uMost; k++) { vec4 c = texelFetch(uTable, ivec2(k * 3 + 1, face), 0); if (c.z < .5) break; if (c.w > 0.0) h = max(h, 1.0 - smoothstep(c.w * .8, c.w, distance(vSheet, texelFetch(uTable, ivec2(k * 3, face), 0).xy)));
      vec4 e = texelFetch(uTable, ivec2(k * 3, face), 0); float w = texelFetch(uTable, ivec2(k * 3 + 2, face), 0).w; if (w > 0.0) { float a = abs(dot(vSheet - e.xy, vec2(-e.w, e.z))) * 256.0, to = floor((w - 1.0) / 1024.0); if (a >= w - 1.0 - to * 1024.0 - .5 && a <= to + .5) h = max(h, type > .5 && type < 1.5 ? (int(vTag.y + .5) == k ? 1.0 : 0.0) : 1.0 - smoothstep(.0048, .008, dot(vSheet - e.xy, e.zw))); } } paper = mix(paper, uColor, h); }
  // the corners of the sheet end in sharp tips, which close over the white core of the paper
  if (cut) for (int k = 0; k < 4; k++) paper = mix(paper, uColor, uTip[k].z * (1.0 - smoothstep(.006, .012, distance(vSheet, uTip[k].xy))));
  // the surface: fibres, pulp, and the slope a crease leaves on both sides of it
  float tone = 0.0, wear = 0.0, line = 0.0, fold = 0.0;   // fold: an old crease is a fine line, darker in a valley and lighter on a ridge, also on a sheet seen from afar
  if (type < .5) {
    vec4 a = texture(uFibre, vSheet * 1.9), b = texture(uFibre, vSheet.yx * .37 + .31); vec2 slope = ((a.rg - .5) * .85 + (b.rg - .5) * .22) * vSide; tone = (a.b - .5) * .10 + (b.a - .5) * .07;
    float px = max(length(fwidth(vSheet)) * .7071, 1e-7); vec2 deep = vec2(0.0), wide = vec2(0.0), calm = vec2(1.0);
    for (int k = 0; k < uMost; k++) {
      vec4 e = texelFetch(uTable, ivec2(k * 3, face), 0), c = texelFetch(uTable, ivec2(k * 3 + 1, face), 0); if (c.z < .5) break;
      float kind = mod(c.x, 10.0), d = max(dot(vSheet - e.xy, e.zw), 0.0); if (kind < .5) { calm *= 1.0 - exp(-d / vec2(.008, .04)); continue; } float made = kind < 2.5 || kind > 3.5 ? 1.0 : vSeam;
      vec2 s = e.zw * c.y * made; deep += s * exp(-d / .011); wide += s * exp(-d / .06); wear = max(wear, made * exp(-d / .0022) * (.55 + a.b)); { float r = d / max(px * 1.1, .0016); fold += made * c.y * exp(-r * r); }
      if (kind > 2.5) { vec3 m = texelFetch(uTable, ivec2(k * 3 + 2, face), 0).xyz; vec4 q = uClip * vec4(vO + m, 1.0), o = uClip * vec4(vO, 1.0); line = max(line, lit1(c.x, d / px + length((q.xy / q.w - o.xy / o.w) * uView) * .5)); }
    }
    // across a border that is no crease the paper is one piece: the slopes of both sides fade out before it, so that they meet evenly
    slope -= .15 * deep * calm.x + .035 * wide * calm.y;
    vec2 sx = dFdx(vSheet), sy = dFdy(vSheet); float det = sx.x * sy.y - sx.y * sy.x;
    if (abs(det) > 1e-14) { vec3 T = (dx * sy.y - dy * sx.y) / det, B = (dy * sx.x - dx * sy.x) / det; T = normalize(T - N * dot(N, T)); B = normalize(B - N * dot(N, B)); N = normalize(N - (T * slope.x + B * slope.y) * vSide); }
  } else if (type < 1.5) { float c = texelFetch(uTable, ivec2(int(vTag.y + .5) * 3 + 1, face), 0).x, kind = mod(c, 10.0); wear = kind < .5 ? 0.0 : kind > 2.5 && kind < 3.5 ? .5 * vSeam : .5; if (kind > 2.5) line = lit1(c, vHem); }
  else if (type > 2.5) line = (1.0 - smoothstep(1.0, 2.1, vHem)) * step(.001, vSeam);
  paper *= (1.0 + tone * (dyed ? 1.3 : .6)) * (1.0 + .17 * clamp(fold * vSide, -1.0, .8)); if (dyed && !cut) paper = mix(paper, uBack * .8 + paper * .2, clamp(wear, 0.0, 1.0) * .16);
  for (int k = 0; k < uInkCount; k++) if (uInkColor[k].w > 0.01 && uInk[k].w * vSide > 0.0 && type < .5) { vec2 e = vSheet - uInk[k].xy, q = vec2(dot(e, uInkAxis[k].xy), dot(e, uInkAxis[k].zw)) / (vec2(uInk[k].z, abs(uInk[k].w)) * uInkColor[k].w); float l = uInk[k].z < 0.0 ? max(abs(q.x), abs(q.y)) : length(q); paper = mix(paper, uInkColor[k].rgb, 1.0 - smoothstep(1.0 - fwidth(l), 1.0 + fwidth(l) * .2, l)); }
  if (dot(N, V) < .02) N = normalize(N + V * (.02 - dot(N, V)));
  vec3 G = cut ? N : normalize(vN), shine = vec3(0.0), before = normalize(uWasEye - vP); float nv = max(dot(N, V), .02), sheen = 0.0, through = 0.0; mat3 back = transpose(uWasLook) * uLook;
  vec2 all = vec2(.02), got = vec2(.02);                  // how much of the window and of the dome can be seen from here
  for (int i = 0; i < LIGHTS; i++) {
    vec3 L = uDir[i].xyz; float nl = dot(N, L), gl = dot(G, L), s = gl > 0.0 ? 1.0 : -1.0; int k = i < KEY ? 0 : 1; vec3 e = k < 1 ? WARM / float(KEY) : COOL * 2.0 / float(SKY);
    float v = seen(i, vP + G * s * uSpan * (.0035 + .006 * (1.0 - abs(gl))) + L * uSpan * .0025);
    if (gl > 0.0) { nl = max(nl, 0.0); all[k] += nl; got[k] += nl * v; vec3 H = normalize(L + V); shine += e * v * nl * (.04 + .96 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * pow(max(dot(N, H), 0.0), 14.0) * 2.0;
      if (uTurn > .5) { L = back * L; H = normalize(L + before); sheen += grey(e) * v * max(dot(N, L), 0.0) * (.04 + .96 * pow(1.0 - max(dot(before, H), 0.0), 5.0)) * pow(max(dot(N, H), 0.0), 14.0) * 2.0; } }
    else through += grey(e) * v * -gl;
  }
  // where paper is in the way, the light that it passes on is seen instead
  vec2 o = open(uLook * N), f = got / all; vec3 dim = uPaper * .40 + .24, lit = WARM * o.x * mix(dim, vec3(1.0), f.x) + COOL * o.y * mix(dim, vec3(1.0), f.y);
  vec3 c = paper * lit + shine * .55 + paper * paper * through * .22; float turned = 1.0;
  if (uTurn > .5) { vec2 p = open(uWasLook * N); turned = clamp((grey(paper * (WARM * o.x + COOL * o.y)) + grey(shine) * .55) / (grey(paper * (WARM * p.x + COOL * p.y)) + sheen * .55), .6, 1.6); }
  // the crease being made: one line along the middle of the fold, on the side that can be seen
  c = mix(c, vec3(1.0, .56, .02) * (.35 + .75 * dot(lit, vec3(.333))), line * uActive * vSeam);
  if (uFade > 0.0) for (int k = 0; k < 4; k++) if (dot(uCut[k], vec3(vSheet, 1.0)) < 0.0) { c = mix(c, vec3(WHITE), uFade); break; }
  color = vec4(c, turned); trace = traced(type > 1.5 ? 1500.0 + type : 1.0 + float(face) * 2.0 + (vSide > 0.0 ? 1.0 : 0.0) + (type > .5 ? 600.0 : 0.0));
}`,
  });
}

const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const pass = (frag, uniforms, o = {}) => new THREE.Mesh(quad(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, vertexShader: 'out vec2 uv0; void main() { uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp float; in vec2 uv0; layout(location = 0) out vec4 color;\n' + frag, ...o }));

// Plain white behind the piece. It counts as being as far away as the piece, uFar.
export function backdrop() {
  const m = new THREE.Mesh(quad(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uFar: { value: 5 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; uniform float uFar; layout(location = 0) out vec4 color; layout(location = 1) out vec4 trace; void main() { color = vec4(vec3(${WHITE}), 1.0); trace = vec4(0.0, 0.0, 0.0, uFar); }` })); m.frustumCulled = false; m.renderOrder = -1; return m;
}

export class Studio {
  constructor(renderer, size = 4096) {                    // size of the shadow picture, or another studio to share it with
    this.r = renderer; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false;
    shared.uFibre.value ||= fibres();
    if (size.shade) this.shade = size.shade; else {
    size = Math.min(size, renderer.capabilities.maxTextureSize); const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.shade = new THREE.WebGLRenderTarget(size, size, { depthTexture: d, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); shared.uShade.value = d; }
    this.cam = new THREE.Camera(); this.none = new THREE.Scene(); this.none.matrixWorldAutoUpdate = false;
    // every light draws the paper once, each into its own square
    this.blocker = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: { ...DEF }, side: THREE.DoubleSide, uniforms: { uDir: shared.uDir, uRt: shared.uRt, uUp: shared.uUp, uBall: shared.uBall, uBody: { value: new THREE.Matrix4() } },
      vertexShader: `uniform vec4 uDir[LIGHTS]; uniform vec4 uRt[LIGHTS]; uniform vec4 uUp[LIGHTS]; uniform float uBall; uniform mat4 uBody;
void main() { int i = gl_InstanceID; vec3 P = (uBody * vec4(position, 1.0)).xyz; vec2 q = vec2(dot(P, uRt[i].xyz) + uRt[i].w, dot(P, uUp[i].xyz) + uUp[i].w), tile = vec2(float(i % TILES), float(i / TILES)); gl_Position = vec4((tile + .5 + .5 * q) / float(TILES) * 2.0 - 1.0, -(dot(P, uDir[i].xyz) / uBall + uDir[i].w), 1.0); }`, fragmentShader: 'precision lowp float; out vec4 color; void main() { color = vec4(1.0); }', colorWrite: false })); this.blocker.frustumCulled = false; this.none.add(this.blocker);
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false };
    this.beauty = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: 4, count: 2 });
    this.sum = [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(4, 4, { ...opt, count: 2, type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType }); t.textures[1].type = THREE.HalfFloatType; return t; });
    // Adds a new picture (b, with its trace t) to the average so far (a; s says what each pixel shows and how many pictures it holds).
    // how: 0 start anew, 1 nothing has moved, 2 look up where each spot was. No pixel counts for more than `most` pictures.
    this.mix = pass(`layout(location = 1) out vec4 note; uniform sampler2D a, s, b, t; uniform int how; uniform float most, slack; uniform vec4 past; uniform vec2 lens;
vec4 curve(float x) { float y = x * x, z = y * x; return .5 * vec4(2.0 * y - x - z, 2.0 - 5.0 * y + 3.0 * z, x + 4.0 * y - 3.0 * z, z - y); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(b, 0) - 1; vec4 now = texelFetch(b, p, 0), tr = texelFetch(t, p, 0); float n = 0.0, turned = how == 2 ? now.a : 1.0; if (how == 2) now.a = 1.0; vec4 old = now;
  if (how == 1) { old = texelFetch(a, p, 0); n = min(texelFetch(s, p, 0).y, most); }
  else if (how == 2 && tr.z == 0.0) n = most - 1.0;       // the plain white behind
  else if (how == 2) {
    vec2 x = gl_FragCoord.xy - tr.xy * .5 * vec2(top + 1) - .5, f = fract(x); ivec2 i = ivec2(floor(x));
    if (all(greaterThanEqual(i, ivec2(0))) && all(lessThan(i, top))) {
      // the same spot only if it is the same piece at the same distance, give or take the slope of the surface
      float piece[9], lo = 1e6, hi = 0.0, room = 1e6, far = tr.w; bool rim = false; vec2 D = vec2(1e6);
      for (int k = 0; k < 9; k++) { ivec2 o = ivec2(k % 3, k / 3) - 1, q = clamp(p + o, ivec2(0), top); vec4 u = texelFetch(t, q, 0); piece[k] = u.z; if (u.z != tr.z) rim = true; if (k == 3 || k == 5) D.x = min(D.x, abs(u.w - far)); if (k == 1 || k == 7) D.y = min(D.y, abs(u.w - far)); vec3 c = texelFetch(b, q, 0).rgb; float g = dot(c, vec3(.3, .6, .1)); lo = min(lo, g); hi = max(hi, g); }
      room = min((D.x + D.y) * 2.0, far * .05) + far * .004 + (tr.z > .5 ? slack : 0.0);
      vec2 ndc = gl_FragCoord.xy / vec2(top + 1) * 2.0 - 1.0; float then = dot(past, vec4(ndc * far, lens.x * far + lens.y, far));
      vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y), c[4]; float sum = 0.0, count = 1e6; bool all4 = true;
      for (int k = 0; k < 4; k++) {
        ivec2 q = i + ivec2(k & 1, k >> 1); vec3 m = texelFetch(s, q, 0).xyz; c[k] = texelFetch(a, q, 0); bool same = m.z == tr.z;
        if (!same && rim) { same = fract(m.z) > 0.0; for (int j = 0; j < 9; j++) if (piece[j] == m.z) same = true; }   // along an edge a pixel shows a little of both sides
        if (!same || abs(m.x - then) > room) { w[k] = 0.0; all4 = false; } else if (w[k] > .02) count = min(count, m.y); sum += w[k];
      }
      if (sum > .1) {
        n = min(count, most - 1.0);
        if (all4) { // a sharp look-up, so that fine lines do not blur while one turns the model
          vec4 u = curve(f.x), v = curve(f.y); old = vec4(0.0); for (int k = 0; k < 16; k++) old += texelFetch(a, clamp(i + ivec2(k & 3, k >> 2) - 1, ivec2(0), top), 0) * u[k & 3] * v[k >> 2];
          old = clamp(old, min(min(c[0], c[1]), min(c[2], c[3])), max(max(c[0], c[1]), max(c[2], c[3])));
        } else old = (c[0] * w.x + c[1] * w.y + c[2] * w.z + c[3] * w.w) / sum;
        // in the shade it has from here; and nothing much lighter or darker than what is there now
        old.rgb *= turned; float g = dot(old.rgb, vec3(.3, .6, .1)); old.rgb *= clamp(g, lo * .75, hi * 1.3) / max(g, 1e-4); old.a = 1.0;
      }
    }
  }
  color = mix(old, now, 1.0 / (n + 1.0)); note = vec4(tr.w, n + 1.0, tr.z, 1.0);
}`, { a: { value: null }, s: { value: null }, b: { value: null }, t: { value: null }, how: { value: 0 }, most: { value: 1 }, slack: { value: 0 }, past: { value: new THREE.Vector4() }, lens: { value: new THREE.Vector2() } });
    // develop the picture: gentle shoulder for the highlights, true hues, a breath of grain against banding. The white behind the piece stays plain white
    this.out = pass(`uniform sampler2D a; uniform float uAlpha; uniform float uExpose;
vec3 tone(vec3 c) { float p = max(c.r, max(c.g, c.b)), s = .74; if (p < s) return c; float d = 1.0 - s, w = ${WHITE.toFixed(2)} - s, n = 1.0 - d * pow(max(1.0 - (p - s) / w, 0.0), w / d); c *= n / p; return mix(c, vec3(n), smoothstep(${WHITE.toFixed(2)}, 2.4, p)); }
void main() { vec4 t = texelFetch(a, ivec2(gl_FragCoord.xy), 0); float k = max(t.a, 1e-4); vec3 c = tone(t.rgb / k * uExpose); c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - .055, step(.0031308, c)); float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; c += g * (1.0 / 255.0) * step(c, vec3(.998)); color = uAlpha > .5 ? vec4(c * t.a, t.a) : vec4(c, 1.0); }`, { a: { value: null }, uAlpha: { value: 0 }, uExpose: { value: 1 } });
    this.one = new THREE.Scene(); this.n = this.k = 0; this.was = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.wasEye = new THREE.Vector3(); this.turn = new THREE.Matrix4(); this.look = new THREE.Matrix3(); this.wasBody = new THREE.Matrix4(); this.last = null;
    this.keep = [5, 14];                                  // how many pictures count while the paper moves, and while only the camera does
  }
  setSize(w, h) { this.w = w; this.h = h; this.beauty.setSize(w, h); this.sum.forEach(t => t.setSize(w, h)); this.n = 0; this.last = null; }
  _pass(m, target) { this.one.children.length = 0; this.one.children.push(m); this.r.setRenderTarget(target); this.r.render(this.one, this.cam); }
  // light set k falls on the paper
  light(paper, k, camera) {
    const D = shared.uDir.value, body = paper.mesh.matrixWorld, lo = paper.lo, hi = paper.hi, c = this.c ||= new THREE.Vector3(); c.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2).applyMatrix4(body);
    const s = body.getMaxScaleOnAxis(), R = (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + .03) * s; lightSet(k, D, this.turn.extractRotation(camera.matrixWorld)); shared.uBall.value = R; shared.uSpan.value = R; shared.uPaper.value.copy(paper.uni.uColor.value).lerp(paper.uni.uBack.value, .35);
    for (let i = 0; i < LIGHTS; i++) { const d = D[i], a = Math.abs(d.y) > .9 ? [1, 0, 0] : [0, 1, 0], x = norm(cross(a, [d.x, d.y, d.z])), y = cross([d.x, d.y, d.z], x); d.w = -(d.x * c.x + d.y * c.y + d.z * c.z) / R; shared.uRt.value[i].set(x[0] / R, x[1] / R, x[2] / R, -(x[0] * c.x + x[1] * c.y + x[2] * c.z) / R); shared.uUp.value[i].set(y[0] / R, y[1] / R, y[2] / R, -(y[0] * c.x + y[1] * c.y + y[2] * c.z) / R); }
    this.blocker.geometry = paper.caster; paper.caster.instanceCount = LIGHTS; this.blocker.material.uniforms.uBody.value.copy(body); this.r.setRenderTarget(this.shade); this.r.clear(false, true, false); this.r.render(this.none, this.cam);
  }
  // One picture. `still`: true if nothing has changed since the last one, 'move' if the camera or the paper has moved a little, false for
  // something new. Returns how many pictures have been averaged since the last movement.
  render(scene, camera, paper, still = false, alpha = false) {
    const r = this.r, how = !still || this.last !== paper ? 0 : still === 'move' ? 2 : 1, first = how === 1 && this.n === 1 && this.k > 1; if (how !== 1) this.n = 0; if (!how) this.k = 0; this.n++; const k = this.k++; scene.updateMatrixWorld(); camera.updateMatrixWorld();
    this.light(paper, k, camera); const P = camera.projectionMatrix.elements, p8 = P[8], p9 = P[9]; if (k && how === 1) { P[8] += (fract(k * 0.7548777 + .5) - .5) * 2 / this.w; P[9] += (fract(k * 0.5698403 + .5) - .5) * 2 / this.h; }
    const eye = this.eye ||= new THREE.Vector3(), up = this.up ||= new THREE.Vector3(); up.set(...paper.up).transformDirection(paper.mesh.matrixWorld); eye.setFromMatrixPosition(camera.matrixWorld).sub(this.c); paper.uni.uAbove.value = eye.dot(up) > 0 ? 1 : 0; paper.uni.uView.value.set(this.w, this.h);
    paper.uni.uClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(paper.mesh.matrixWorld);
    const S = shared, body = paper.mesh.matrixWorld, q = paper.uni, moved = q.uMoved.value > 0 || !body.equals(this.wasBody); S.uNow.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (k) { const E = S.uNow.value.elements, W = camera.matrixWorldInverse.elements, jx = P[8] - p8, jy = P[9] - p9; for (let c = 0; c < 4; c++) { E[c * 4] -= jx * W[c * 4 + 2]; E[c * 4 + 1] -= jy * W[c * 4 + 2]; } }
    S.uWas.value.copy(how === 2 ? this.was : S.uNow.value); S.uTurn.value = how === 2 ? 1 : 0; { const L = S.uLook.value, W = S.uWasLook.value; if (how === 2) W.copy(this.look); L.setFromMatrix4(this.turn).transpose(); if (how !== 2) W.copy(L); this.look.copy(L); } S.uWasEye.value.copy(how === 2 ? this.wasEye : camera.getWorldPosition(this.wasEye));
    if (how === 2) { const u = this.mix.material.uniforms, E = this.T.copy(S.uNow.value).invert().premultiply(this.was).elements; u.past.value.set(E[3], E[7], E[11], E[15]); u.lens.value.set(-P[10], P[14]); u.slack.value = moved ? .05 : 0; }
    q.uWasBody.value.copy(how === 2 ? this.wasBody : body); if (how !== 2) q.uMoved.value = 0;
    r.setRenderTarget(this.beauty); r.setClearColor('#000', 0); r.clear(); r.render(scene, camera); P[8] = p8; P[9] = p9;
    this.was.copy(S.uNow.value); this.wasEye.setFromMatrixPosition(camera.matrixWorld); this.wasBody.copy(body); this.last = paper; q.uMoved.value = 0;
    // a paper in motion changes its light, so its past fades quickly; what was seen while turning gives way to the sharp picture at rest
    const u = this.mix.material.uniforms; [u.a.value, u.s.value] = this.sum[0].textures; [u.b.value, u.t.value] = this.beauty.textures; u.how.value = how; u.most.value = how === 2 ? (moved ? this.keep[0] : this.keep[1]) : first ? 8 : 1e6; this._pass(this.mix, this.sum[1]); this.sum.reverse();
    return this.n;
  }
  develop(target = null, alpha = false) { const u = this.out.material.uniforms; u.a.value = this.sum[0].texture; u.uAlpha.value = alpha ? 1 : 0; this._pass(this.out, target); }
}
