import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { compile } from './engine.js';
import { MODELS, CATEGORIES } from './models/index.js';
import { PaperMesh, lights, toTable } from './mesh.js';

const $ = s => document.querySelector(s);
const COLORS = [['Vermilion', '#e8503a'], ['Marigold', '#f2a81d'], ['Sky', '#3f8fd2'], ['Violet', '#7b5cc4'], ['Pink', '#e7709f'], ['Leaf', '#7fb53b'], ['Charcoal', '#3c4450']];
const cache = new Map();
const load = m => { if (!cache.has(m.id)) cache.set(m.id, compile(m)); return cache.get(m.id); };
const viewOf = (model, i) => i > 0 && model.steps.slice(0, i).some(s => s.kind === 'q' || (s.kind === 'fn')) ? (model.def.view || [28, 24]) : [0, 58];

/* ---------- scene ---------- */
const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#17564d'); scene.fog = new THREE.Fog('#17564d', 9, 20);
lights(scene, true);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
const orbit = new OrbitControls(camera, canvas); orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.enablePan = false; orbit.minDistance = 1.6; orbit.maxDistance = 22;
{ // cutting mat
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#17564d'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#24685e'; g.lineWidth = 1.5; for (let i = 1; i < 5; i++) { const x = i * 102.4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.moveTo(0, x); g.lineTo(512, x); g.stroke(); }
  g.strokeStyle = '#36796e'; g.lineWidth = 4; g.strokeRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(50, 50); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshBasicMaterial({ map: t })); m.rotation.x = -Math.PI / 2; m.position.y = -0.012; scene.add(m);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.ShadowMaterial({ opacity: 0.3 })); s.rotation.x = -Math.PI / 2; s.position.y = -0.008; s.receiveShadow = true; scene.add(s);
}
const holder = new THREE.Group(); scene.add(holder);

let cur = null, paper = null, pos = 0, goal = 0, playing = false, speed = 1, color = null, free = false, dirty = true, reach = 1.4;
const ang = { az: 0, el: 58, d: 6.4 };
const placeCamera = () => {
  const a = ang.az * Math.PI / 180, e = ang.el * Math.PI / 180;
  camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(ang.d).add(orbit.target); camera.lookAt(orbit.target);
};
orbit.addEventListener('start', () => { free = true; });
orbit.addEventListener('change', () => { dirty = true; });

function draw(dt) {
  const M = cur, i = Math.min(M.n - 1, Math.floor(pos)), t = pos - i, e = t * t * (3 - 2 * t), A = M.box[i], B = M.box[i + 1], mix = (a, b) => a + (b - a) * e;
  paper.update(pos);
  // rest on the mat, centred, and zoom so small finished models still fill the view
  const r = mix(A.r, B.r), z = Math.min(1.9, 1.42 / r), cx = mix(A.c[0], B.c[0]), cy = mix(A.c[1], B.c[1]);
  holder.scale.setScalar(z); holder.position.set(-cx * z, -paper.low * z, cy * z); holder.quaternion.copy(toTable);
  const h = mix(A.hi[2] - A.lo[2], B.hi[2] - B.lo[2]) * z, ty = h * 0.42;
  if (Math.abs(orbit.target.y - ty) > 1e-4) { camera.position.y += ty - orbit.target.y; orbit.target.y = ty; }
  if (!free) {
    const v0 = viewOf(M, i), v1 = viewOf(M, i + 1); ang.az = mix(v0[0], v1[0]); ang.el = mix(v0[1], v1[1]);
    ang.d = fit(); placeCamera();
  }
  const far = camera.position.distanceTo(orbit.target); scene.fog.near = far * 1.4; scene.fog.far = far * 3.2;
}
const fit = () => 5.5 * Math.max(1, 1.02 / Math.min(1.4, camera.aspect)) * 1.12;

/* ---------- player ---------- */
const ui = { b: $('#step b'), s: $('#step span'), scrub: $('#scrub'), ticks: $('#ticks'), play: $('#play') };
function labels() {
  const n = cur.n, i = pos === 0 && goal === 0 ? -1 : Math.min(n - 1, goal < pos ? Math.ceil(pos) - 1 : Math.max(0, Math.ceil(pos - 1e-6) - 1 + (goal > pos && Number.isInteger(pos) ? 1 : 0)));
  const b = i < 0 ? `${n} steps` : `${i + 1} of ${n}`, s = i < 0 ? (cur.def.start || 'Start with a flat sheet. Press play, or step through one fold at a time.') : cur.steps[i].text;
  if (ui.b.textContent !== b) ui.b.textContent = b; if (ui.s.textContent !== s) ui.s.textContent = s;
  ui.scrub.value = pos; ui.scrub.setAttribute('aria-valuetext', b); ui.ticks.style.setProperty('--p', pos / n * 100 + '%');
  $('#first').disabled = $('#prev').disabled = pos === 0; $('#last').disabled = $('#next').disabled = pos === n;
  ui.play.classList.toggle('on', playing); ui.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  const hash = '#' + cur.def.id + (Math.round(pos) ? '/' + Math.round(pos) : ''); if (pos === goal && location.hash !== hash) history.replaceState(null, '', hash);
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
function go(to) { playing = false; goal = Math.max(0, Math.min(cur.n, to)); if (still.matches) pos = goal; dirty = true; }
const next = () => go(goal > pos ? goal + 1 : Math.floor(pos + 1e-6) + 1);
const prev = () => go(goal < pos ? goal - 1 : Math.ceil(pos - 1e-6) - 1);
function toggle() { if (playing) { playing = false; goal = pos; } else { if (pos >= cur.n) pos = 0; playing = true; goal = cur.n; } dirty = true; }
$('#next').onclick = next; $('#prev').onclick = prev; ui.play.onclick = toggle;
const jump = p => { playing = false; pos = goal = p; dirty = true; };
$('#first').onclick = () => jump(0); $('#last').onclick = () => jump(cur.n);
ui.scrub.oninput = () => jump(+ui.scrub.value);
$('#speed select').onchange = e => { speed = +e.target.value; };
$('#reset').onclick = () => { free = false; dirty = true; };
$('#above').onclick = () => { free = true; ang.az = 0; ang.el = 89.9; ang.d = fit(); placeCamera(); dirty = true; };
addEventListener('keydown', e => {
  if (e.target.matches('#search,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  const f = { ArrowRight: next, ArrowLeft: prev, Home: () => jump(0), End: () => jump(cur.n), ' ': e.target.matches('button') ? null : toggle }[e.key];
  if (f) { e.preventDefault(); f(); }
});

let last = performance.now(), rest = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!cur) return;
  if (pos !== goal) {
    if (rest > 0) rest -= dt * speed;
    else {
      const far = Math.max(1, Math.abs(goal - pos) * (playing ? 0 : 1)), v = dt * speed / 1.35 * far, was = Math.floor(pos);
      const p = goal > pos ? Math.min(goal, pos + v) : Math.max(goal, pos - v);
      if (playing && Math.floor(p) > was && p < goal) { pos = was + 1; rest = 0.35; } else pos = p;
    }
    if (pos === goal) playing = false;
    dirty = true;
  }
  orbit.update();
  if (dirty) { dirty = false; draw(dt); labels(); renderer.render(scene, camera); }
}
function resize() { const b = canvas.parentElement.getBoundingClientRect(); renderer.setSize(b.width, b.height, false); camera.aspect = b.width / b.height; camera.setViewOffset(b.width, b.height, 0, b.height * 0.075, b.width, b.height); camera.updateProjectionMatrix(); dirty = true; }
new ResizeObserver(resize).observe(canvas.parentElement);

/* ---------- choosing a model ---------- */
function open(id, at = 0) {
  const m = MODELS.find(x => x.id === id) || MODELS[0], M = load(m);
  if (paper) { holder.remove(paper.mesh); paper.dispose(); }
  cur = M; paper = new PaperMesh(M, color || m.color); holder.add(paper.mesh);
  pos = goal = Math.min(M.n, at); playing = false; rest = 0; free = false; dirty = true;
  $('#title h2').textContent = m.name; $('#title p').textContent = `${m.cat}. ${m.level}, ${M.n} steps.`;
  document.title = `${m.name} – Origami in 3D`;
  ui.scrub.max = M.n; ui.ticks.replaceChildren(...Array.from({ length: M.n + 1 }, (_, k) => { const t = document.createElement('i'); t.style.left = k / M.n * 100 + '%'; return t; }));
  document.querySelectorAll('.card').forEach(c => c.setAttribute('aria-current', c.dataset.id === m.id));
  $('#library').classList.remove('open'); swatches();
}
function swatches() {
  const now = color || cur.def.color;
  $('#swatches').replaceChildren(...COLORS.map(([n, c]) => { const b = document.createElement('button'); b.style.setProperty('--c', c); b.title = b.ariaLabel = n; b.setAttribute('aria-pressed', c === now); b.onclick = () => { color = c; paper.color = c; dirty = true; swatches(); }; return b; }));
}
$('#menu').onclick = () => $('#library').classList.add('open'); $('#close').onclick = () => $('#library').classList.remove('open');
addEventListener('hashchange', () => { const [id, s] = location.hash.slice(1).split('/'); if (id) open(id, +s || 0); });

/* ---------- library ---------- */
const thumbs = new Map(), tcan = document.createElement('canvas'); let trend, tscene, tcam;
function thumb(m) {
  if (thumbs.has(m.id)) return thumbs.get(m.id);
  if (!trend) {
    trend = new THREE.WebGLRenderer({ canvas: tcan, antialias: true, alpha: true, preserveDrawingBuffer: true }); trend.setPixelRatio(1); trend.setSize(220, 220, false);
    tscene = new THREE.Scene(); lights(tscene); tcam = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  }
  const M = load(m), p = new PaperMesh(M, m.color), b = M.box[M.n], v = viewOf(M, M.n); p.update(M.n, false);
  const posed = v[1] < 50, a = v[0] * Math.PI / 180, e = (posed ? v[1] : 78) * Math.PI / 180, d = b.r * 5.05;
  p.mesh.quaternion.copy(toTable); tscene.add(p.mesh);
  const c = new THREE.Vector3(b.c[0], b.c[2], -b.c[1]);
  tcam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(c); tcam.lookAt(c);
  trend.render(tscene, tcam); tscene.remove(p.mesh); p.dispose();
  const url = tcan.toDataURL(); thumbs.set(m.id, url); return url;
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
{ const [id, s] = location.hash.slice(1).split('/'); open(id || 'crane', +s || 0); }
library(); requestAnimationFrame(frame);
