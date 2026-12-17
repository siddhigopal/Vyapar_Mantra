import type { Request, Response, NextFunction } from 'express';
import { verifyJwt } from '../utils/crypto.js';
import { getDb } from '../db/sqlite.js';

export interface AuthContext {
  userId: string;
  shopId: string;
  email: string;
  fullName: string;
  shopName: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const payload = verifyJwt(rawToken);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
    return;
  }

  const db = getDb();
  const shop = db
    .prepare('SELECT id, name FROM shops WHERE id = ? AND owner_id = ?')
    .get(payload.shopId, payload.sub) as { id: string; name: string } | undefined;

  if (!shop) {
    res.status(401).json({ error: 'Shop account not found or unauthorized.' });
    return;
  }

  req.auth = {
    userId: payload.sub,
    shopId: shop.id,
    email: payload.email,
    fullName: payload.fullName,
    shopName: shop.name,
  };

  next();
}
