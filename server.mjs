import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadDotEnvIfPresent(envFilePath = path.join(__dirname, '.env')) {
  if (!fs.existsSync(envFilePath)) return;
  const raw = fs.readFileSync(envFilePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnvIfPresent();

const DEFAULT_PORT = Number(process.env.FRONTEND_PORT || 5500);

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
});

export function createStaticServer({ apiBaseUrl = process.env.IRIS_API_BASE_URL || '' } = {}) {
  return http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0].split('#')[0];
    let decodedPath = '/';
    try {
      decodedPath = decodeURIComponent(rawUrl);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Ruta inválida.');
      return;
    }

    const relativeTarget = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const resolvedPath = path.resolve(__dirname, relativeTarget);

    // Bloquear directory traversal fuera de la raíz del frontend
    if (!resolvedPath.startsWith(__dirname)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Acceso denegado.');
      return;
    }

    let fileToServe = resolvedPath;
    const requestedExt = path.extname(resolvedPath).toLowerCase();

    if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
      // Si solicita un activo estático inexistente (.js, .css, .svg...), devolver 404 real
      if (requestedExt && requestedExt !== '.html') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Recurso estático no encontrado.');
        return;
      }
      fileToServe = path.join(__dirname, 'index.html');
    }

    const ext = path.extname(fileToServe).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(fileToServe, (err, buffer) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Error interno al leer el archivo estático.');
        return;
      }

      if (ext === '.html' && apiBaseUrl) {
        const safeApiJson = JSON.stringify(String(apiBaseUrl).trim());
        const injected = buffer
          .toString('utf8')
          .replace(
            '</head>',
            `  <script>window.__IRIS_API_URL__ = ${safeApiJson};</script>\n</head>`,
          );
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(injected, 'utf8');
        return;
      }

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buffer);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const server = createStaticServer();
  server.listen(DEFAULT_PORT, () => {
    console.log(`[IRIS Frontend] Interfaz futurista activa en http://localhost:${DEFAULT_PORT}`);
  });
}
