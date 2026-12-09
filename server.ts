import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isBlockedHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.options('/api/hls', (_req, res) => {
    res
      .status(204)
      .set({
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, OPTIONS',
        'access-control-allow-headers': '*',
      })
      .end();
  });

  app.get('/api/hls', async (req, res) => {
    const raw = typeof req.query.u === 'string' ? req.query.u : '';
    if (!raw) {
      res.status(400).send('URL wajib diisi');
      return;
    }

    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      res.status(400).send('URL tidak valid');
      return;
    }

    if (!['http:', 'https:'].includes(url.protocol)) {
      res.status(400).send('Protokol tidak didukung');
      return;
    }

    if (isBlockedHost(url.hostname)) {
      res.status(403).send('Alamat jaringan privat tidak diizinkan');
      return;
    }

    try {
      const upstream = await fetch(url.toString(), {
        headers: {
          'user-agent': 'Mozilla/5.0 DVISION-AI/1.1',
          accept: '*/*',
          referer: `${url.protocol}//${url.host}/`,
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('Stream tidak tersedia');
        return;
      }

      const type =
        upstream.headers.get('content-type') ??
        'application/vnd.apple.mpegurl';

      if (type.includes('mpegurl') || url.pathname.endsWith('.m3u8')) {
        let body = await upstream.text();
        const finalUrl = new URL(upstream.url || url.toString());
        body = body
          .split('\n')
          .map((line) => {
            const value = line.trim();
            if (!value) return line;
            if (value.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
                const absolute = new URL(uri, finalUrl).toString();
                return `URI="/api/hls?u=${encodeURIComponent(absolute)}"`;
              });
            }
            const absolute = new URL(value, finalUrl).toString();
            return `/api/hls?u=${encodeURIComponent(absolute)}`;
          })
          .join('\n');

        res
          .status(200)
          .set({
            'content-type': type,
            'cache-control': 'no-store',
            'access-control-allow-origin': '*',
          })
          .send(body);
        return;
      }

      res.status(200).set({
        'content-type': type,
        'cache-control': 'public, max-age=5',
        'access-control-allow-origin': '*',
      });

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(
          upstream.body as Parameters<typeof Readable.fromWeb>[0],
        );
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).end();
          } else {
            res.end();
          }
        });
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Gagal mengambil stream');
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`D'Vision server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
