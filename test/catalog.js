// Is the video catalog in order: every video once, with everything the list needs, and do its links to figures of the app lead somewhere?
import { readFileSync } from 'fs';
import { MODELS } from '../js/models/index.js';
import { LEVELS, KINDS } from '../js/catalog.js';
const { videos, models } = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8')), bad = [], ids = new Set(), subjects = new Map();
for (const v of videos) {
  if (!/^[\w-]{11}$/.test(v.id)) bad.push(`${v.id}: not a video id`); if (ids.has(v.id)) bad.push(`${v.id}: listed twice`); ids.add(v.id);
  for (const k of ['title', 'by', 'subject', 'group']) if (!v[k] || typeof v[k] !== 'string') bad.push(`${v.id}: no ${k}`);
  if (!LEVELS.includes(v.level)) bad.push(`${v.id}: level ${v.level}`); if (v.kind && !KINDS[v.kind]) bad.push(`${v.id}: kind ${v.kind}`);
  if (subjects.has(v.subject) && subjects.get(v.subject) !== v.group) bad.push(`${v.subject}: in two groups`); subjects.set(v.subject, v.group);
}
for (const [s, L] of Object.entries(models)) { if (!subjects.has(s)) bad.push(`no videos of ${s}`); for (const id of L) if (!MODELS.some(m => m.id === id)) bad.push(`${s}: no figure ${id}`); }
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`Video catalog: ${videos.length} videos of ${subjects.size} subjects, ${LEVELS.map(l => `${videos.filter(v => v.level === l).length} ${l.toLowerCase()}`).join(', ')}; ${Object.keys(models).length} subjects lead to figures of the app.`);
