// Is the ready-made library up to date: does index.html list every figure in its group, and does every figure have a picture of the way it looks now?
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { compile } from '../js/engine.js';
import { MODELS, CATEGORIES } from '../js/models/index.js';
import { shelf, picture, fingerprint } from '../js/shelf.js';
const at = f => new URL('../' + f, import.meta.url), bad = [], html = readFileSync(at('index.html'), 'utf8'), list = existsSync(at('thumbs/list.json')) ? JSON.parse(readFileSync(at('thumbs/list.json'), 'utf8')) : {};
if ((html.match(/<!-- library -->([^]*?)<!-- \/library -->/) || [])[1] !== shelf(MODELS, CATEGORIES)) bad.push('index.html does not list the figures as they are now');
for (const m of MODELS) if (!existsSync(at(picture(m.id)))) bad.push(`${m.name}: no picture`); else if (list[m.id] !== fingerprint(compile(m))) bad.push(`${m.name}: the picture shows an older version`);
const files = readdirSync(at('thumbs')).filter(f => f.endsWith('.webp')); for (const f of files) if (!MODELS.some(m => picture(m.id) === 'thumbs/' + f)) bad.push(`thumbs/${f}: no such figure`);
if (bad.length) { console.error(bad.join('\n') + '\nRun "npm run thumbs" to bring the library up to date.'); process.exit(1); }
console.log(`Library: ${files.length} pictures, ${Math.round(files.reduce((s, f) => s + statSync(at('thumbs/' + f)).size, 0) / 1024)} KB together, all of them up to date.`);
