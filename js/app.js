import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { Story } from './engine.js';
import { MODELS, CATEGORIES } from './models/index.js';
import { PaperMesh, Pages, toTable } from './mesh.js';
import { Studio, backdrop } from './studio.js';
import { Looks } from './looks.js';
import { simulated, loadSheet, SimSheet } from './simsheet.js';

const $ = s => document.querySelector(s);
const COLORS = [['Vermilion', '#e8503a'], ['Marigold', '#f2a81d'], ['Sky', '#3f8fd2'], ['Violet', '#7b5cc4'], ['Pink', '#e7709f'], ['Leaf', '#7fb53b'], ['Charcoal', '#3c4450']];
const cache = new Map();
const load = m => { if (!cache.has(m.id)) cache.set(m.id, new Story(m)); return cache.get(m.id); };
const viewOf = (model, i) => i > 0 && model.steps.slice(0, i).some(s => s.kind === 'q') ? (model.def.view || [28, 24]) : [0, 58];

/* ---------- scene ---------- */
const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), studio = new Studio(renderer), looks = new Looks(renderer);
const scene = new THREE.Scene(), white = backdrop(); scene.add(white);
const camera = new THREE.PerspectiveCamera(32, 1, 0.03, 90);
const orbit = new OrbitControls(camera, canvas); orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.enablePan = false; orbit.minDistance = 0.7; orbit.maxDistance = 22;
const holder = new THREE.Group(); scene.add(holder);

let cur = null, paper = null, pos = 0, goal = 0, playing = false, speed = 1, color = null, free = false, dirty = true, anew = true, shown = -1;
const ang = { az: 0, el: 58, d: 6.4 };
const placeCamera = () => {
  const a = ang.az * Math.PI / 180, e = ang.el * Math.PI / 180;
  camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(ang.d).add(orbit.target); camera.lookAt(orbit.target);
};
orbit.addEventListener('start', () => { free = true; });
orbit.addEventListener('change', () => { dirty = true; });

function draw(dt) {
  const M = cur, i = Math.min(M.n - 1, Math.floor(pos)), t = pos - i, e = t * t * (3 - 2 * t), A = M.box[i], B = M.box[i + 1], mix = (a, b) => a + (b - a) * e;
  if (pos !== shown) { paper.update(pos); if (sim.on && sim.sheet) sim.sheet.show(pos, paper.now); } shown = pos;
  // centred, and zoom so small finished models still fill the view
  const r = mix(A.r, B.r), z = Math.min(1.9, 1.42 / r), cx = mix(A.c[0], B.c[0]), cy = mix(A.c[1], B.c[1]);
  holder.scale.setScalar(z); holder.position.set(-cx * z, paper.rise * z, cy * z); holder.quaternion.copy(toTable);
  // follow the paper when the hands lift it, unless the viewer has taken over the camera
  const h = free ? mix(A.hi[2] - A.lo[2], B.hi[2] - B.lo[2]) * z : paper.top * z, ty = h * 0.42;
  if (Math.abs(orbit.target.y - ty) > 1e-4) { camera.position.y += ty - orbit.target.y; orbit.target.y = ty; }
  if (!free) {
    const v0 = viewOf(M, i), v1 = viewOf(M, i + 1); ang.az = mix(v0[0], v1[0]); ang.el = mix(v0[1], v1[1]);
    ang.d = fit() * (1 + 0.2 * Math.max(0, h - 0.5)); placeCamera();
  }
  { const far = camera.position.distanceTo(orbit.target), near = Math.max(.02, (far - 2) * .5); white.material.uniforms.uFar.value = far; if (Math.abs(near - camera.near) > camera.near * .1) { camera.near = near; camera.updateProjectionMatrix(); } }   // a tight range tells thin layers apart
}
const fit = () => 5.5 * Math.max(1, 1.02 / Math.min(1.4, camera.aspect)) * 1.12;

/* ---------- simulated sheet (prototype) ---------- */
// For some figures the sheet has also been worked out as a simulated piece of paper (js/cloth.js): the same folds, with paper that
// cannot stretch or pass through itself. The button switches between that and the drawing of today, at the same moment of the folding.
const sim = { ids: new Set(), on: false, sheet: null, id: null, busy: false }, simButton = $('#sim');
simulated().then(s => { sim.ids = s; showSim(); });
function showSim() { simButton.hidden = !cur || !sim.ids.has(cur.def.id); simButton.setAttribute('aria-pressed', sim.on); simButton.textContent = sim.busy ? 'Loading…' : 'Simulated sheet'; }
async function toggleSim() {
  if (sim.busy || !cur || !sim.ids.has(cur.def.id)) return;
  if (!sim.on && sim.id !== cur.def.id) { sim.busy = true; showSim(); try { const d = await loadSheet(cur.def.id); if (sim.sheet) sim.sheet.dispose(); sim.sheet = new SimSheet(d); sim.id = cur.def.id; } catch (e) { console.error(e); sim.busy = false; showSim(); return; } sim.busy = false; }
  sim.on = !sim.on; if (!sim.on && sim.sheet) sim.sheet.hide(paper.now); shown = -1; dirty = anew = true; showSim();
}
function dropSim() { if (sim.sheet) sim.sheet.dispose(); sim.sheet = null; sim.id = null; sim.on = false; showSim(); }
simButton.onclick = toggleSim;

/* ---------- other ways to look at the paper ---------- */
let look = 'paper'; const LOOKS = ['paper', 'net', 'points'], legend = $('#legend');
function setLook(l) { if (l === look) return; look = l; dirty = anew = true; legend.hidden = l === 'paper'; document.querySelectorAll('#look button').forEach(b => b.setAttribute('aria-pressed', b.value === l)); }
document.querySelectorAll('#look button').forEach(b => { b.onclick = () => setLook(b.value); });

/* ---------- player ---------- */
const ui = { b: $('#step b'), s: $('#step span'), scrub: $('#scrub'), ticks: $('#ticks'), play: $('#play') };
function labels() {
  const n = cur.n, i = pos === 0 && goal === 0 ? -1 : Math.min(n - 1, goal < pos ? Math.ceil(pos) - 1 : Math.max(0, Math.ceil(pos - 1e-6) - 1 + (goal > pos && Number.isInteger(pos) ? 1 : 0)));
  const b = i < 0 ? `${n} steps` : `${i + 1} of ${n}`, s = i < 0 ? 'Start with a square sheet. Press play, or step through one fold at a time.' : cur.steps[i].text;
  if (ui.b.textContent !== b) ui.b.textContent = b; if (ui.s.textContent !== s) ui.s.textContent = s;
  ui.scrub.value = pos; ui.scrub.setAttribute('aria-valuetext', b); ui.ticks.style.setProperty('--p', pos / n * 100 + '%');
  $('#first').disabled = $('#prev').disabled = pos === 0; $('#last').disabled = $('#next').disabled = pos === n;
  ui.play.classList.toggle('on', playing); ui.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  const hash = '#' + cur.def.id + (Math.round(pos) ? '/' + Math.round(pos) : ''); if (pos === goal && location.hash !== hash) history.replaceState(null, '', hash);
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
function go(to) { playing = false; goal = Math.max(0, Math.min(cur.n, to)); if (still.matches) { pos = goal; anew = true; } dirty = true; }
const next = () => go(goal > pos ? goal + 1 : Math.floor(pos + 1e-6) + 1);
const prev = () => go(goal < pos ? goal - 1 : Math.ceil(pos - 1e-6) - 1);
function toggle() { if (playing) { playing = false; goal = pos; } else { if (pos >= cur.n) pos = 0; playing = true; goal = cur.n; } dirty = true; }
$('#next').onclick = next; $('#prev').onclick = prev; ui.play.onclick = toggle;
const jump = p => { playing = false; if (Math.abs(p - pos) > .1) anew = true; pos = goal = p; dirty = true; };
$('#first').onclick = () => jump(0); $('#last').onclick = () => jump(cur.n);
ui.scrub.oninput = () => jump(+ui.scrub.value);
$('#speed select').onchange = e => { speed = +e.target.value; };
$('#reset').onclick = () => { free = false; dirty = true; };
$('#above').onclick = () => { free = true; ang.az = 0; ang.el = 89.9; ang.d = fit(); placeCamera(); dirty = true; };
addEventListener('keydown', e => {
  if (e.target.matches('#search,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  const f = { ArrowRight: next, ArrowLeft: prev, Home: () => jump(0), End: () => jump(cur.n), ' ': e.target.matches('button') ? null : toggle, s: toggleSim, v: () => setLook(LOOKS[(LOOKS.indexOf(look) + 1) % 3]) }[e.key];
  if (f) { e.preventDefault(); f(); }
});

let last = performance.now(), rest = 0;
const busyStep = () => Math.max(0, Math.min(cur.n - 1, goal >= pos ? Math.floor(pos + 1e-9) : Math.ceil(pos - 1e-9) - 1));
// the paper physics of the neighbouring steps is worked out ahead, a few milliseconds per frame, and more while nothing moves
function ahead(ms) { const i = busyStep(); for (const k of [i, i + 1, i - 1]) if (k >= 0 && k < cur.n && !(cur.prepare(k, ms) && paper.prepare(k, ms))) return; }
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!cur) return;
  if (pos !== goal) {
    if (rest > 0) rest -= dt * speed;
    else if (cur.prepare(busyStep())) {
      // steps run in real seconds; several queued steps play a little faster, never as a jump
      const hurry = playing ? 1 : Math.min(2.5, Math.max(1, Math.abs(goal - pos))), v = dt * speed * hurry / cur.seconds(busyStep()), was = Math.floor(pos);
      const p = goal > pos ? Math.min(goal, pos + v) : Math.max(goal, pos - v);
      if (playing && Math.floor(p) > was && p < goal) { pos = was + 1; rest = 0.5; } else pos = p;
    }
    if (pos === goal) playing = false;
    dirty = true;
  }
  orbit.update(); ahead(dirty ? 3 : 9);
  // While something moves, the light and shadow already seen move along with it; after a jump, or in a new colour, the picture starts
  // anew. Once everything rests the picture is refined, then the graphics card may rest too.
  if (look !== 'paper') { if (dirty) { dirty = false; draw(dt); labels(); const text = looks.render(look, camera, paper.now, ratio); if (legend.textContent !== text) legend.textContent = text; } return; }
  if (dirty) { dirty = false; draw(dt); labels(); studio.render(scene, camera, paper.now, anew ? false : 'move'); anew = false; studio.develop(); pace(now); } else if (studio.n < STILL) { studio.render(scene, camera, paper.now, true); studio.develop(); }
}
// Sharp on fast graphics cards; on slow ones pictures in motion get fewer pixels, so that they stay smooth. If fewer pixels do
// not help, the screen itself is slow (a browser may hold it at 30 pictures a second) and the sharp picture comes back for good.
const STILL = 96, FULL = Math.min(2, devicePixelRatio); let ratio = FULL, before = 0, sum = 0, count = 0, tried = null, settled = false;
function pace(now) {
  const d = now - before; before = now; if (settled || d > 100 || !(sum += d, ++count >= 30)) return; const avg = sum / count; sum = count = 0;
  if (tried && avg > tried.avg * .85) { ratio = tried.ratio; settled = true; resize(); } else if (avg > 24 && ratio > .8) { tried = { ratio, avg }; ratio = Math.max(.8, ratio * .75); resize(); } else tried = null;
}
function resize() { const b = canvas.parentElement.getBoundingClientRect(); renderer.setPixelRatio(ratio); renderer.setSize(b.width, b.height, false); studio.setSize(canvas.width, canvas.height); looks.setSize(canvas.width, canvas.height); camera.aspect = b.width / b.height; camera.setViewOffset(b.width, b.height, 0, b.height * 0.075, b.width, b.height); camera.updateProjectionMatrix(); dirty = true; }
new ResizeObserver(resize).observe(canvas.parentElement);

/* ---------- choosing a model ---------- */
const clock = M => { let t = 0; for (let i = 0; i < M.n; i++) t += M.seconds(i) + 0.5; return t < 75 ? `${Math.round(t / 5) * 5} seconds` : `${Math.round(t / 30) / 2} minutes`; };
function open(id, at = 0) {
  const m = MODELS.find(x => x.id === id) || MODELS[0], M = load(m);
  if (paper) { holder.remove(paper.mesh); paper.dispose(); } dropSim();
  cur = M; paper = new Pages(M, color || m.color); holder.add(paper.mesh); shown = -1;
  pos = goal = Math.min(M.n, at); playing = false; rest = 0; free = false; dirty = anew = true;
  $('#title h2').textContent = m.name; $('#title p').textContent = `${M.folds} folds${M.cuts ? ` and ${['', 'one cut', 'two cuts'][M.cuts]}` : ''} in ${M.n} steps, ${clock(M)}.`;
  document.title = `${m.name} – Origami in 3D`;
  ui.scrub.max = M.n; ui.ticks.replaceChildren(...Array.from({ length: M.n + 1 }, (_, k) => { const t = document.createElement('i'); t.style.left = k / M.n * 100 + '%'; return t; }));
  document.querySelectorAll('.card').forEach(c => c.setAttribute('aria-current', c.dataset.id === m.id));
  $('#library').classList.remove('open'); swatches();
}
function swatches() {
  const now = color || cur.def.color;
  $('#swatches').replaceChildren(...COLORS.map(([n, c]) => { const b = document.createElement('button'); b.style.setProperty('--c', c); b.title = b.ariaLabel = n; b.setAttribute('aria-pressed', c === now); b.onclick = () => { color = c; paper.color = c; dirty = anew = true; swatches(); }; return b; }));
}
$('#menu').onclick = () => $('#library').classList.add('open'); $('#close').onclick = () => $('#library').classList.remove('open');
// a frame drawn before this event arrives may already have put the old address back, so the new one is taken from the event
addEventListener('hashchange', e => { const [id, s] = new URL(e.newURL).hash.slice(1).split('/'); if (id) open(id, +s || 0); });

/* ---------- library ---------- */
const thumbs = new Map(), small = document.createElement('canvas'), SIZE = 240, tscene = new THREE.Scene(), tcam = new THREE.PerspectiveCamera(24, 1, 0.1, 50), shot = new THREE.WebGLRenderTarget(SIZE, SIZE, { generateMipmaps: false }); small.width = small.height = SIZE;
let photo = null;
function thumb(m) {
  if (thumbs.has(m.id)) return thumbs.get(m.id);
  if (!photo) { photo = new Studio(renderer, studio); photo.setSize(SIZE, SIZE); }
  const M = load(m).figure, p = new PaperMesh(M, m.color), b = M.box[M.n], v = viewOf(M, M.n); p.update(M.n, false);
  const posed = v[1] < 50, a = v[0] * Math.PI / 180, e = (posed ? v[1] : 78) * Math.PI / 180, d = b.r * 5.05;
  p.mesh.quaternion.copy(toTable); tscene.add(p.mesh);
  const c = new THREE.Vector3(b.c[0], b.c[2], -b.c[1]);
  tcam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(c); tcam.lookAt(c);
  for (let k = 0; k < 16; k++) photo.render(tscene, tcam, p, k > 0, true);
  photo.develop(shot, true); tscene.remove(p.mesh); p.dispose(); studio.n = 0; dirty = true;
  const px = new Uint8Array(SIZE * SIZE * 4), g = small.getContext('2d'), img = g.createImageData(SIZE, SIZE); renderer.readRenderTargetPixels(shot, 0, 0, SIZE, SIZE, px); renderer.setRenderTarget(null);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const i = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 4, t = px[i + 3]; for (let q = 0; q < 3; q++) img.data[o + q] = t ? Math.min(255, px[i + q] * 255 / t) : 0; img.data[o + 3] = t; }
  g.putImageData(img, 0, 0); const url = small.toDataURL(); thumbs.set(m.id, url); return url;
}
const queue = []; let busy = false;
function pump() { const i = queue.shift(); if (!i) { busy = false; return; } if (i.isConnected) { const img = new Image(); img.alt = ''; img.src = thumb(MODELS.find(m => m.id === i.parentElement.dataset.id)); i.replaceWith(img); } setTimeout(pump, 0); }
const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); queue.push(e.target); } if (!busy && queue.length) { busy = true; pump(); } }, { root: $('#grid'), rootMargin: '300px' });
function library() {
  const q = $('#search').value.trim().toLowerCase(), c = $('#cat').value, out = [];
  for (const k of CATEGORIES) {
    const list = MODELS.filter(m => m.cat === k.name && (!c || c === k.name) && (!q || (m.name + ' ' + m.cat).toLowerCase().includes(q)));
    if (!list.length) continue;
    const h = document.createElement('h3'); h.textContent = k.name; const note = document.createElement('p'); note.textContent = k.note;
    const d = document.createElement('div'); d.className = 'cards';
    for (const m of list) { const b = document.createElement('button'); b.className = 'card'; b.dataset.id = m.id; const i = document.createElement('i'); b.append(i, m.name); b.setAttribute('aria-current', cur && cur.def.id === m.id); b.onclick = () => { open(m.id); labels(); }; d.append(b); seen.observe(i); }
    out.push(h, note, d);
  }
  if (!out.length) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'No models match. Try a shorter word or another category.'; out.push(p); }
  $('#grid').replaceChildren(...out); $('#grid').scrollTop = 0;
}
$('#cat').append(new Option(`All ${MODELS.length} models`, ''), ...CATEGORIES.map(k => new Option(`${k.name} (${MODELS.filter(m => m.cat === k.name).length})`, k.name)));
$('#search').oninput = library; $('#cat').onchange = library;

resize();
{ const [id, s] = location.hash.slice(1).split('/'); open(id || 'phoenix', +s || 0); }
library(); requestAnimationFrame(frame);
