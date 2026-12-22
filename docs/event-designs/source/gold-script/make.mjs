// Remakes the solid pieces of the Gold script design:
//   node docs/event-designs/source/gold-script/make.mjs
// then open http://localhost:5198/page.html in Chrome and wait for the tab to read "done".
// Add ?only=letter-left to remake some of them, and ?part=0/3 to share the work between tabs.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PIECES = join(HERE, '../../../../src/features/stage/script/pieces');
const FACTS = join(PIECES, 'facts.json');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain' };
mkdirSync(PIECES, { recursive: true });

function save(name, facts, file) {
  writeFileSync(join(PIECES, `${name}.webp`), file);
  const known = existsSync(FACTS) ? JSON.parse(readFileSync(FACTS, 'utf8')) : {};
  known[name] = facts;
  const lines = Object.keys(known)
    .sort()
    .map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(known[key])}`);
  writeFileSync(FACTS, `{\n${lines.join(',\n')}\n}\n`);
}

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const name = /^\/save\/([a-z0-9-]+)$/.exec(pathname)?.[1];
  if (request.method === 'POST' && name) {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      save(name, JSON.parse(request.headers.facts), Buffer.concat(chunks));
      response.end();
    });
    return;
  }
  const file = join(HERE, /^\/[\w.]+$/.test(pathname) ? pathname : 'page.html');
  if (!existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
  response.end(readFileSync(file));
}).listen(5198, '127.0.0.1', () => console.log('Open http://localhost:5198/page.html'));
