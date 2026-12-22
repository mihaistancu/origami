// npm test: folds every model (check.js, which uses several processor cores by itself), then looks at the paper that is drawn: are the layers
// in order (order.js), is the paper closed (closed.js), does the piece keep still in the middle of the picture (still.js), and is every fold made on the side one sees (seen.js)? The video catalog and the ready-made library are looked at as well (catalog.js, shelf.js). These four run model by model, several at a time. Names of models can be given.
import { spawn } from 'child_process';
import { availableParallelism } from 'os';
import { fileURLToPath } from 'url';
import { MODELS } from '../js/models/index.js';
const only = process.argv.slice(2), unknown = only.filter(id => !MODELS.some(m => m.id === id)); if (unknown.length) { console.error('unknown model: ' + unknown.join(', ')); process.exit(1); }
const run = (name, ids, quiet) => new Promise(done => { let said = ''; const p = spawn(process.execPath, [fileURLToPath(new URL(name, import.meta.url)), ...ids], { stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  if (quiet) for (const s of [p.stdout, p.stderr]) s.on('data', d => { said += d; }); p.on('close', code => done({ ok: code === 0, said })).on('error', e => done({ ok: false, said: String(e) })); });
const ids = MODELS.map(m => m.id).filter(id => !only.length || only.includes(id)); let failed = !(await run('check.js', ids)).ok; if (!only.length) for (const f of ['catalog.js', 'shelf.js']) if (!(await run(f, [])).ok) failed = true;
const jobs = ['order.js', 'closed.js', 'still.js', 'seen.js'].flatMap(name => ids.map(id => [name, id])), fine = { 'order.js': 0, 'closed.js': 0, 'still.js': 0, 'seen.js': 0 };
await Promise.all(Array.from({ length: Math.min(8, Math.max(1, availableParallelism() - 2)) }, async () => { for (let job; job = jobs.shift();) { const r = await run(job[0], [job[1]], true); if (r.ok) fine[job[0]]++; else { failed = true; console.error(`\n${job[1]}, ${job[0]}\n${r.said.trim()}`); } } }));
console.log(`Drawn paper: layers in order in ${fine['order.js']} of ${ids.length} models, closed on all sides in ${fine['closed.js']} of ${ids.length}. The piece keeps still in the middle of the picture in ${fine['still.js']} of ${ids.length}, and every fold is made on the side one sees in ${fine['seen.js']} of ${ids.length}.`); process.exit(failed ? 1 : 0);
