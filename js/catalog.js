// The video catalog: origami videos on YouTube, found by searching for subject after subject, each checked to be online (catalog.json).
// The list is shown in the library beside the models. The videos themselves stay on YouTube; nothing is loaded from there before the
// list is opened.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const LEVELS = ['Easy', 'Intermediate', 'Advanced'], KINDS = { technique: 'Technique', demo: 'No instructions', modules: 'Several sheets' };
export class Catalog {
  // models: the figures of the app; pick(id) opens one of them
  constructor(models, pick) { this.models = new Map(models.map(m => [m.id, m])); this.pick = pick; this.data = null; }
  async load() { if (!this.data) { const r = await fetch('catalog.json'); if (!r.ok) throw Error(`catalog: ${r.status}`); const d = await r.json(); for (const v of d.videos) v.find = plain([v.title, v.by, v.designer, v.subject, v.group].join(' ')); this.data = d; } return this.data; }
  get groups() { const n = new Map(); for (const v of this.data.videos) n.set(v.group, (n.get(v.group) || 0) + 1); return [...n].sort((a, b) => a[0].localeCompare(b[0])); }
  list({ text = '', group = '', level = '' } = {}) { const words = plain(text).split(/\s+/).filter(Boolean); return this.data.videos.filter(v => (!group || v.group === group) && (!level || v.level === level) && words.every(w => v.find.includes(w))); }
  // the list grows as it is scrolled
  show(box, filter) {
    const all = this.list(filter), own = new Set(), out = el('div', 'videos'); this.seen?.disconnect(); let at = 0, last = '';
    const more = () => { for (const end = at + 40; at < Math.min(end, all.length); at++) { const v = all[at]; if (v.subject !== last) { last = v.subject; out.append(this._head(v.subject)); } out.append(this._row(v)); } end.hidden = at >= all.length; };
    const end = el('div', 'more'), note = el('p', 'note', all.length ? `${all.length} ${all.length === 1 ? 'video' : 'videos'}. A level marked “about” is an estimate; the others come from the video.` : 'No videos match. Try a shorter word, another subject or another level.');
    box.replaceChildren(note, out, end); box.scrollTop = 0; more(); this.seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && at < all.length) { more(); this.seen.unobserve(end); this.seen.observe(end); } }, { root: box, rootMargin: '600px' }); this.seen.observe(end);
  }
  _head(subject) {
    const h = el('h3', '', subject), ids = (this.data.models[subject] || []).filter(id => this.models.has(id)); if (!ids.length) return h;
    const p = el('p', 'here', 'Fold in 3D: '); ids.forEach((id, k) => { const b = el('button', '', this.models.get(id).name); b.onclick = () => this.pick(id); if (k) p.append(', '); p.append(b); }); const f = document.createDocumentFragment(); f.append(h, p); return f;
  }
  _row(v) {
    const a = el('a', 'video'), img = new Image(), text = el('span'); a.href = `https://www.youtube.com/watch?v=${v.id}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
    img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.alt = ''; img.width = 112; img.height = 63; img.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`; img.onerror = () => { img.style.visibility = 'hidden'; };
    const by = v.by + (v.designer && !v.by.includes(v.designer) ? `, design by ${v.designer}` : ''), level = (v.stated ? v.level : `About ${v.level.toLowerCase()}`) + (v.kind ? `, ${KINDS[v.kind].toLowerCase()}` : '');
    text.append(el('b', '', v.title), el('small', '', by), el('small', 'level ' + v.level.toLowerCase(), level)); a.append(img, text); return a;
  }
}
