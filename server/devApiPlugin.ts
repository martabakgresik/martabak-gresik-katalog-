/**
 * Plugin Vite: menjalankan folder `functions/api` (Cloudflare Pages Functions)
 * dan API voucher di dalam dev server memakai SQLite lokal, sehingga preview
 * bisa login admin, menyimpan konfigurasi, dan memproses voucher tanpa wrangler.
 * Tidak aktif saat build produksi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createDevD1 } from './devD1';

const METHOD_EXPORT: Record<string, string> = {
  GET: 'onRequestGet',
  POST: 'onRequestPost',
  PUT: 'onRequestPut',
  DELETE: 'onRequestDelete',
  PATCH: 'onRequestPatch',
  HEAD: 'onRequestHead',
  OPTIONS: 'onRequestOptions',
};

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function toWebRequest(req: IncomingMessage, body: Buffer): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
    else headers.set(key, value);
  }
  const host = req.headers.host || 'localhost';
  const method = (req.method || 'GET').toUpperCase();
  const url = `http://${host}${req.url || '/'}`;
  return new Request(url, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' || body.length === 0 ? undefined : new Uint8Array(body),
  });
}

async function sendWebResponse(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'content-encoding') return;
    res.setHeader(key, value);
  });
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function devApiPlugin(fileEnv: Record<string, string>): Plugin {
  return {
    name: 'martabak-dev-api',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const { d1, db } = createDevD1(root);
      const env: Record<string, unknown> = { ...process.env, ...fileEnv, MARTABAK_D1: d1 };
      const functionsRoot = path.join(root, 'functions', 'api');
      server.httpServer?.once('close', () => {
        try {
          db.close();
        } catch {
          // database sudah tertutup
        }
      });

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        let pathname: string;
        try {
          pathname = decodeURIComponent(new URL(rawUrl, 'http://localhost').pathname);
        } catch {
          return next();
        }
        if (pathname !== '/api' && !pathname.startsWith('/api/')) return next();

        try {
          const body = await readBody(req);
          const request = toWebRequest(req, body);
          const method = request.method.toUpperCase();

          if (pathname === '/api/vouchers' || pathname.startsWith('/api/vouchers/')) {
            const segments = pathname.slice('/api/vouchers'.length).split('/').filter(Boolean);
            const mod: any = await server.ssrLoadModule('/server/vouchers.ts');
            const response: Response = await mod.handleVoucherApi(request, env, segments);
            return await sendWebResponse(res, response);
          }

          const rel = pathname.slice('/api/'.length).replace(/\/+$/, '');
          if (!rel || !/^[a-zA-Z0-9_\-/]+$/.test(rel)) {
            return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
          }
          const filePath = path.join(functionsRoot, ...rel.split('/')) + '.ts';
          if (!filePath.startsWith(functionsRoot) || !fs.existsSync(filePath)) {
            return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
          }
          const mod: any = await server.ssrLoadModule(`/${path.relative(root, filePath).split(path.sep).join('/')}`);
          const handler = mod.onRequest || mod[METHOD_EXPORT[method]];
          if (typeof handler !== 'function') {
            return sendJson(res, 405, { error: 'Metode tidak didukung.' });
          }
          const context = {
            request,
            env,
            params: {},
            data: {},
            functionPath: pathname,
            waitUntil() {},
            next: async () => new Response(null, { status: 404 }),
          };
          const response: Response = await handler(context);
          return await sendWebResponse(res, response);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error(`[dev-api] ${pathname} gagal:`, error);
          if (!res.headersSent) sendJson(res, 500, { error: message });
          else res.end();
        }
      });
    },
  };
}
