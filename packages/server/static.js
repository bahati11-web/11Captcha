import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

export const serveDashboard = async (res, pathname, dist) => {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }
  let file = path.join(dist, rel);
  if (file !== dist && !file.startsWith(dist + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  let info = await stat(file).catch(() => null);
  if (!info || info.isDirectory()) {
    if (path.extname(rel)) {
      res.writeHead(404);
      return res.end();
    }
    file = path.join(dist, 'index.html');
    info = await stat(file).catch(() => null);
  }
  if (!info) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Dashboard not built. Run: 11captcha build');
  }
  const ext = path.extname(file);
  res.writeHead(200, {
    'content-type': mime[ext] || 'application/octet-stream',
    'cache-control': rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
  });
  res.end(await readFile(file));
};
