// Takes the small picture of a finished figure for the library. The app itself needs it only if a ready-made picture is missing.
import * as THREE from 'three';
import { PaperMesh, toTable } from './mesh.js';
import { Studio } from './studio.js';
import { View } from './view.js';

const SIZE = 300, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
let own = null, shot = null;
// story: the figure; studio: one to share the light with, if there is one; rounds: how many slightly different pictures are averaged
export function photograph(renderer, story, studio, rounds = 16) {
  if (!own) { own = new Studio(renderer, studio); own.setSize(SIZE, SIZE); shot = new THREE.WebGLRenderTarget(SIZE, SIZE, { generateMipmaps: false }); }
  const M = story.figure, p = new PaperMesh(M, M.def.color), b = M.box[M.n], v = new View(story).end.side; p.update(M.n, false);
  const posed = v[1] < 50, a = v[0] * Math.PI / 180, e = (posed ? v[1] : 78) * Math.PI / 180, d = b.r * 5.05;
  p.mesh.quaternion.copy(toTable); scene.add(p.mesh);
  const c = new THREE.Vector3(b.c[0], b.c[2], -b.c[1]);
  camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(c); camera.lookAt(c);
  for (let k = 0; k < rounds; k++) own.render(scene, camera, p, k > 0, true);
  own.develop(shot, true); scene.remove(p.mesh); p.dispose();
  const px = new Uint8Array(SIZE * SIZE * 4), small = document.createElement('canvas'); small.width = small.height = SIZE; const g = small.getContext('2d'), img = g.createImageData(SIZE, SIZE); renderer.readRenderTargetPixels(shot, 0, 0, SIZE, SIZE, px); renderer.setRenderTarget(null);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const i = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 4, t = px[i + 3]; for (let q = 0; q < 3; q++) img.data[o + q] = t ? Math.min(255, px[i + q] * 255 / t) : 0; img.data[o + 3] = t; }
  g.putImageData(img, 0, 0); return small;
}
