// Minimal gzip/brotli reverse proxy for local measurement only. `astro preview`
// (Node adapter) does not compress responses, but every production host does, so
// Lighthouse runs through this to measure realistic transfer sizes.
//   node scripts/gzip-proxy.mjs <listenPort> <targetPort>
import http from 'node:http';
import zlib from 'node:zlib';

const [listen = '4334', target = '4331'] = process.argv.slice(2);
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|xml)|image\/svg)/;

http
  .createServer((req, res) => {
    const upstream = http.request(
      {
        host: 'localhost',
        port: Number(target),
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: `localhost:${target}`, 'accept-encoding': 'identity' },
      },
      (up) => {
        const type = up.headers['content-type'] ?? '';
        const accepts = String(req.headers['accept-encoding'] ?? '');
        const headers = { ...up.headers };
        if (!COMPRESSIBLE.test(type) || up.headers['content-encoding']) {
          res.writeHead(up.statusCode ?? 502, headers);
          up.pipe(res);
          return;
        }
        delete headers['content-length'];
        const useBr = accepts.includes('br');
        headers['content-encoding'] = useBr ? 'br' : 'gzip';
        headers.vary = 'accept-encoding';
        res.writeHead(up.statusCode ?? 502, headers);
        up.pipe(useBr ? zlib.createBrotliCompress() : zlib.createGzip()).pipe(res);
      },
    );
    upstream.on('error', () => {
      res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  })
  .listen(Number(listen), '127.0.0.1');
console.log(`gzip proxy :${listen} → :${target}`);
