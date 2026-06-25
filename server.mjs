import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(DIR, 'public');
const WLLAMA_ESM = path.join(DIR, 'node_modules', '@agorapete', 'wllama', 'esm');
const PORT = process.env.PORT || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.onnx': 'application/octet-stream',
  '.gguf': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

const COOP_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

function send(res, status, data, ext) {
  const ct = MIME[ext] || 'application/octet-stream';
  res.writeHead(status, {
    'Content-Type': ct,
    'Content-Length': Buffer.byteLength(data),
    ...COOP_HEADERS,
  });
  res.end(data);
}

http.createServer((req, res) => {
  let p = new URL(req.url, `http://localhost:${PORT}`).pathname;
  if (p === '/') p = '/index.html';

  let file;
  if (p.startsWith('/esm/')) {
    file = path.join(WLLAMA_ESM, p.slice(5));
  } else if (p.startsWith('/node_modules/')) {
    file = path.join(DIR, p);
  } else {
    file = path.join(PUBLIC, p);
  }

  file = path.normalize(file);

  const allowed = [PUBLIC, WLLAMA_ESM, path.join(DIR, 'node_modules')];
  if (!allowed.some(a => file.startsWith(a))) {
    send(res, 403, 'Forbidden', '.html');
    return;
  }

  try {
    if (!fs.statSync(file).isFile()) throw null;
    const ext = path.extname(file);
    const data = fs.readFileSync(file);
    send(res, 200, data, ext);
  } catch {
    send(res, 404, 'Not found', '.html');
  }
}).listen(PORT, () => {
  console.log(`\n  🚀 RAG Demo Server running at:
  http://localhost:${PORT}/
  Models: Qwen1.5-0.5B | Bonsai 1-bit (GGUF/ONNX) | Bonsai Ternary (GGUF/ONNX)
  `);
});
