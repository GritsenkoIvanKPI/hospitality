// Local static server for the prototype: node serve.mjs → http://localhost:3000
// Mirrors the .htaccess rewrites (pretty apartment/complex URLs). PHP is not executed
// here: /api/*.php answers 501 and the front end falls back to /data/*.json.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };

// Home-only mode (mirrors the .htaccess "HOME-ONLY MODE" block): every page except the
// homepage redirects to "/". Assets, data, partials and the API stay reachable.
// Run with HOME_ONLY=0 to browse the whole site locally.
const HOME_ONLY = process.env.HOME_ONLY !== '0';
const HOME_ONLY_ALLOW = /^\/(?:index\.html)?$|^\/(?:assets|data|api|partials)\/|^\/(?:robots\.txt|sitemap\.xml|favicon\.ico)$/;

const REWRITES = [
  [/^\/apartments\/(?!index\.html)[^/]+\/?$/, '/apartment.html'],
  [/^\/complexes\/(?!index\.html)[^/]+\/?$/, '/complex.html'],
];

async function resolve(pathname) {
  for (const [re, target] of REWRITES) if (re.test(pathname) && !(await isFile(join(ROOT, pathname, 'index.html')))) return target;
  return pathname;
}
async function isFile(p) { try { return (await stat(p)).isFile(); } catch { return false; } }

http.createServer(async (req, res) => {
  try {
    let { pathname } = new URL(req.url, 'http://x');
    pathname = decodeURIComponent(pathname);
    if (HOME_ONLY && !HOME_ONLY_ALLOW.test(pathname)) { res.writeHead(302, { Location: '/' }); return res.end(); }
    if (pathname.endsWith('.php')) { res.writeHead(501, { 'Content-Type': 'text/plain' }); return res.end('PHP is not executed by the local prototype server'); }
    pathname = await resolve(pathname);
    let file = normalize(join(ROOT, pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (!(await isFile(file))) file = join(file, 'index.html');
    if (!(await isFile(file))) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); return res.end(await readFile(join(ROOT, '404.html')).catch(() => 'Not found')); }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
}).listen(PORT, () => console.log(`Gudapart prototype: http://localhost:${PORT}`));
