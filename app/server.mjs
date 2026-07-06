import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize } from 'node:path';

/**
 * Static server for the app under test — the "site being deployed".
 *
 * It serves one build, but a request with ?variant=v2 gets the regression
 * stylesheet injected, simulating a *new deployment* that introduced unintended
 * visual changes. The visual tests screenshot v1 (baseline) and, in the
 * regression demo, v2 — so the exact same tests catch the drift across deploys.
 */
const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const REGRESSION_LINK = '<link rel="stylesheet" href="/regressions.css" />';

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;

    // Contain the path to the app directory (no traversal).
    const filePath = normalize(join(here, pathname));
    if (!filePath.startsWith(here)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    let body = await readFile(filePath);

    if (pathname === '/index.html') {
      let html = body.toString('utf8');
      if (url.searchParams.get('variant') === 'v2') {
        html = html.replace('<!-- INJECT_REGRESSIONS -->', REGRESSION_LINK);
      }
      body = Buffer.from(html, 'utf8');
    }

    const ext = pathname.slice(pathname.lastIndexOf('.'));
    res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(
    `app under test on http://localhost:${PORT} (add ?variant=v2 for the regressed build)`,
  );
});
