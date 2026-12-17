import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb } from '../server/db/sqlite.js';
import { createApp } from '../server/app.js';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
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

  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  // Allow health & integration status checks even before DB is configured
  if (pathname !== '/api/health' && pathname !== '/api/auth/integrations') {
    try {
      await getDb();
    } catch (err: any) {
      const status = err?.status || (err?.code === 'DATABASE_NOT_CONFIGURED' ? 503 : 500);
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          code: err?.code || 'DATABASE_ERROR',
          error: err?.message || 'Database connection failed.',
        })
      );
      return;
    }
  }

  return app(req as any, res as any);
}
