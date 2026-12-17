import type { Request, Response, NextFunction } from 'express';
import { verifyJwt } from '../utils/crypto.js';
import { getDb } from '../db/client.js';
import { env, isServerless } from '../config/env.js';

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

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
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

    const db = await getDb();
    const shop = await db.get<{ id: string; name: string; email: string; full_name: string }>(
      `SELECT s.id, s.name, u.email, u.full_name
       FROM shops s
       JOIN users u ON u.id = s.owner_id
       WHERE s.id = ? AND s.owner_id = ?`,
      [payload.shopId, payload.sub]
    );

    if (!shop) {
      const ephemeralHint =
        isServerless && !env.DATABASE_URL
          ? 'Shop account not found on this serverless instance (ephemeral /tmp storage reset). Please sign in or register again, or configure DATABASE_URL / POSTGRES_URL for persistent cloud database storage.'
          : 'Shop account not found or unauthorized. Please sign in again.';
      res.status(401).json({
        code: 'SHOP_NOT_FOUND_OR_SESSION_STALE',
        error: ephemeralHint,
      });
      return;
    }

    req.auth = {
      userId: payload.sub,
      shopId: shop.id,
      email: shop.email,
      fullName: shop.full_name,
      shopName: shop.name,
    };

    next();
  } catch (err) {
    next(err);
  }
}
