import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb } from '../server/db/sqlite.js';
import { createApp } from '../server/app.js';

let cachedApp: ReturnType<typeof createApp> | null = null;

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (!cachedApp) {
    getDb();
    cachedApp = createApp();
  }

  const parsed = new URL(req.url || '/', 'http://localhost');
  const vpath = parsed.searchParams.get('__vpath');

  if (vpath !== null) {
    parsed.searchParams.delete('__vpath');
    const cleanPath = vpath.replace(/^\/+/, '');
    const remainingQs = parsed.searchParams.toString();
    req.url = `/api/${cleanPath}${remainingQs ? `?${remainingQs}` : ''}`;
  } else if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }

  return cachedApp(req as any, res as any);
}
