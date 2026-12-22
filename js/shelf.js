// The library as HTML: groups of cards with a name and a picture. The same markup is stored in index.html, so that the browser shows
// the library at once, before any script has loaded; the pictures are ready-made too (thumbs/, see tools/thumbs.mjs).
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), flat = s => s.trim().toLowerCase();
export const picture = id => `thumbs/${id}.webp`;
const card = m => `<a class="card" href="#${m.id}" data-id="${m.id}"><img src="${picture(m.id)}" alt="" width="300" height="300" decoding="sync">${esc(m.name)}</a>`;
export function shelf(models, groups, { text = '', group = '' } = {}) {
  const q = flat(text), out = groups.filter(k => !group || k.name === group).map(k => [k, models.filter(m => m.cat === k.name && (!q || flat(`${m.name} ${m.cat}`).includes(q)))]).filter(([, L]) => L.length);
  return out.map(([k, L]) => `<h3>${esc(k.name)}</h3><p>${esc(k.note)}</p><div class="cards">${L.map(card).join('')}</div>`).join('') || '<p class="none">No models match. Try a shorter word or another category.</p>';
}
// what the picture of a figure depends on: its finished shape, its colours, its marks and the side it is seen from, as one short number
export function fingerprint(M) {
  const o = [0, 0, 0, 0, 0, 0, 0], act = M.acts(M.n - 1).at(-1), { color, back, tint, up, view } = M.def; let h = 2166136261; const add = q => { for (const c of String(q)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; };
  act.begin(1); M.faces.forEach((f, i) => f.poly.forEach(p => { act.point(i, f, p[0], p[1], o); for (let k = 0; k < 3; k++) add(Math.round(o[k] * 500) + ','); }));
  add(JSON.stringify([color, back, tint, up, view, M.marks.map(m => [m.p.map(q => q.toFixed(3)), m.rx, m.ry, m.color])])); return h.toString(36);
}
