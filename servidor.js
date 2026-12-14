/* Servidor estático mínimo para ver DIEZ en local. Sin dependencias.
   Uso: node servidor.js  (o doble clic en servir.bat) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const RAIZ = __dirname;
const PUERTO = Number(process.env.PORT) || 8080;

const MIMES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2'
};

function seguro(ruta) {
  const limpia = path.normalize(decodeURIComponent(ruta.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  return path.join(RAIZ, limpia);
}

const servidor = http.createServer((req, res) => {
  let archivo;
  try {
    let ruta = req.url === '/' ? '/index.html' : req.url;
    archivo = seguro(ruta);
  } catch {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Petición inválida');
    return;
  }
  if (archivo !== RAIZ && !archivo.startsWith(RAIZ + path.sep)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Prohibido');
    return;
  }
  fs.stat(archivo, (err, stat) => {
    if (!err && stat.isDirectory()) archivo = path.join(archivo, 'index.html');
    fs.readFile(archivo, (error, contenido) => {
      if (error) {
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<h1>404</h1><p>No existe esta página. <a href="/">Volver a DIEZ</a></p>');
        return;
      }
      const ext = path.extname(archivo).toLowerCase();
      res.writeHead(200, {
        'content-type': MIMES[ext] || 'application/octet-stream',
        'cache-control': ext === '.json' ? 'no-store' : 'public, max-age=300'
      });
      res.end(contenido);
    });
  });
});

servidor.listen(PUERTO, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PUERTO}/`;
  console.log(`\n  DIEZ · ${url}\n`);
  console.log('  Ctrl+C para parar.\n');
  if (process.env.ABRIR === '1') {
    const cmd = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    const hijo = spawn(cmd, args, { windowsHide: true, detached: true, stdio: 'ignore' });
    hijo.unref();
  }
});
