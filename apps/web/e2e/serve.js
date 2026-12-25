/* Serves the built site as any static host would, inside a folder to check that no address depends on the root. The
   build never holds aircraft: those of this copy, if any, come from `public/`. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = 'dist/web';
const FOLDER = '/wingpainter/';
const TYPES = { '.css': 'text/css', '.glb': 'model/gltf-binary', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2' };

createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  try {
    if (!path.startsWith(FOLDER)) throw new Error('Outside the folder.');
    const file = path === FOLDER ? 'index.html' : path.slice(FOLDER.length);
    let body = await readFile(join(file.startsWith('platforms/') ? 'public' : ROOT, file));
    /* The tests paint an invented aircraft that is served like those of this copy. The published page has no such mark. */
    if (file === 'index.html') body = body.toString().replace('<html ', '<html data-aircraft="platforms/" ');
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(process.argv[2]), () => console.log('Serving'));
