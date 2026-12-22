// Makes the pictures and the ready-made library of index.html. Run it after adding, changing or removing a figure:
//   npm run thumbs      then open the address it prints in Chrome or Edge, and wait until the page says "Done"
// A browser is needed because the pictures are drawn by the app itself.
import { createServer } from 'http'; import { readFile, writeFile, mkdir, readdir, rm } from 'fs/promises'; import { extname, join, normalize, sep } from 'path'; import { fileURLToPath } from 'url';
import { compile } from '../js/engine.js'; import { MODELS, CATEGORIES } from '../js/models/index.js'; import { shelf, fingerprint } from '../js/shelf.js';
const root = fileURLToPath(new URL('..', import.meta.url)), port = process.env.PORT || 4174, ids = MODELS.map(m => m.id), dir = join(root, 'thumbs');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };
const body = async q => { const L = []; let n = 0; for await (const c of q) { n += c.length; if (n > 1e6) throw Error('too large'); L.push(c); } return Buffer.concat(L); };
// index.html gets the list of cards, thumbs/list.json what each picture shows (test/shelf.js compares it with the figures)
export async function finish() {
  const page = join(root, 'index.html'), html = await readFile(page, 'utf8'); await writeFile(page, html.replace(/<!-- library -->[^]*?<!-- \/library -->/, () => `<!-- library -->${shelf(MODELS, CATEGORIES)}<!-- /library -->`));
  await writeFile(join(dir, 'list.json'), JSON.stringify(Object.fromEntries(MODELS.map(m => [m.id, fingerprint(compile(m))])), null, 1) + '\n');
  const old = (await readdir(dir)).filter(f => f.endsWith('.webp') && !ids.includes(f.slice(0, -5))); for (const f of old) await rm(join(dir, f)); return `The library in index.html lists ${ids.length} figures.` + (old.length ? ` Removed: ${old.join(', ')}.` : '');
}
await mkdir(dir, { recursive: true });
createServer(async (q, r) => {
  try {
    const u = new URL(q.url, 'http://x'), id = u.searchParams.get('id');
    if (q.method === 'POST') {
      if (q.headers.origin !== `http://localhost:${port}`) return r.writeHead(403).end('not from this page');
      if (u.pathname === '/finish') { const said = await finish(); console.log(said); return r.writeHead(200).end(said); }
      const b = await body(q); if (u.pathname !== '/save' || !ids.includes(id) || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return r.writeHead(400).end('not a WebP picture of a figure; use Chrome or Edge');
      await writeFile(join(dir, id + '.webp'), b); console.log(`${id}.webp, ${(b.length / 1024).toFixed(1)} KB`); return r.writeHead(200).end('ok');
    }
    const file = join(root, normalize(decodeURIComponent(u.pathname))); if (!file.startsWith(root) || file.endsWith(sep)) throw 0;
    const data = await readFile(file); r.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
  } catch { r.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}/tools/thumbs.html`));
