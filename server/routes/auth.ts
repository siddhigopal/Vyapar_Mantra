import { Router } from 'express';
import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { getDb, seedSampleShopData, clearSampleShopData } from '../db/sqlite.js';
import { hashPassword, verifyPassword, signJwt, sha256 } from '../utils/crypto.js';
import { requireAuth } from '../middleware/auth.js';
import { getIntegrationStatus } from '../config/env.js';

const router = Router();

router.get('/integrations', (_req, res) => {
  res.json(getIntegrationStatus());
});

router.post('/signup', (req, res) => {
  const {
    fullName,
    shopName,
    email,
    phone,
    password,
    confirmPassword,
    shopCategory,
    includeSampleData,
  } = req.body || {};

  if (!fullName || !shopName || !email || !password) {
    res.status(400).json({ error: 'Full name, shop name, email, and password are required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = uuidv4();
  const shopId = uuidv4();
  const passwordHash = hashPassword(password);

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT INTO users (id, full_name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, String(fullName).trim(), normalizedEmail, phone ? String(phone).trim() : null, passwordHash);

    db.prepare(
      'INSERT INTO shops (id, owner_id, name, category, phone) VALUES (?, ?, ?, ?, ?)'
    ).run(
      shopId,
      userId,
      String(shopName).trim(),
      shopCategory ? String(shopCategory).trim() : 'Kirana / General Store',
      phone ? String(phone).trim() : null
    );
    db.exec('COMMIT');
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to create account.' });
    return;
  }

  if (includeSampleData) {
    seedSampleShopData(db, shopId);
  }

  const token = signJwt({
    sub: userId,
    shopId,
    email: normalizedEmail,
    fullName: String(fullName).trim(),
    shopName: String(shopName).trim(),
  });

  res.status(201).json({
    token,
    user: {
      id: userId,
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      phone: phone || null,
    },
    shop: {
      id: shopId,
      name: String(shopName).trim(),
      category: shopCategory || 'Kirana / General Store',
    },
  });
});

router.post('/login', (req, res) => {
  const { email, password, rememberMe } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const db = getDb();
  const user = db
    .prepare('SELECT id, full_name, email, phone, password_hash FROM users WHERE email = ?')
    .get(normalizedEmail) as
    | { id: string; full_name: string; email: string; phone: string | null; password_hash: string }
    | undefined;

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const shop = db
    .prepare('SELECT id, name, category, phone, address, gstin FROM shops WHERE owner_id = ? LIMIT 1')
    .get(user.id) as Record<string, any> | undefined;

  if (!shop) {
    res.status(404).json({ error: 'No shop associated with this account.' });
    return;
  }

  const expiresInSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24 * 2;
  const token = signJwt(
    {
      sub: user.id,
      shopId: shop.id,
      email: user.email,
      fullName: user.full_name,
      shopName: shop.name,
    },
    expiresInSeconds
  );

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
    },
    shop,
  });
});

router.post('/logout', (_req, res) => {
  res.json({ success: true });
});

router.post('/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, email FROM users WHERE email = ?')
    .get(String(email).trim().toLowerCase()) as { id: string; email: string } | undefined;

  if (!user) {
    // Do not leak user existence in production style, but allow clear UX message
    res.json({
      success: true,
      message: 'If an account exists with that email, a password reset code has been generated.',
    });
    return;
  }

  const resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const tokenHash = sha256(resetCode);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare(
    'INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)'
  ).run(uuidv4(), user.id, tokenHash, expiresAt);

  res.json({
    success: true,
    message:
      'Password reset code generated (valid for 15 minutes). Since local SMTP is not configured, use this code directly to reset your password.',
    devResetCode: resetCode,
  });
});

router.post('/reset-password', (req, res) => {
  const { email, resetCode, newPassword } = req.body || {};
  if (!email || !resetCode || !newPassword) {
    res.status(400).json({ error: 'Email, reset code, and new password are required.' });
    return;
  }
  if (String(newPassword).length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(String(email).trim().toLowerCase()) as { id: string } | undefined;
  if (!user) {
    res.status(400).json({ error: 'Invalid email or reset code.' });
    return;
  }

  const tokenHash = sha256(String(resetCode).trim().toUpperCase());
  const record = db
    .prepare(
      'SELECT id, expires_at FROM password_resets WHERE user_id = ? AND token_hash = ? AND used = 0 ORDER BY created_at DESC LIMIT 1'
    )
    .get(user.id, tokenHash) as { id: string; expires_at: string } | undefined;

  if (!record || new Date(record.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset code is invalid or expired.' });
    return;
  }

  const newHash = hashPassword(String(newPassword));
  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(newHash, user.id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(record.id);
    db.exec('COMMIT');
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
    return;
  }

  res.json({ success: true, message: 'Password updated successfully. You may now sign in.' });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, full_name, email, phone, created_at FROM users WHERE id = ?')
    .get(req.auth!.userId) as Record<string, any>;
  const shop = db
    .prepare('SELECT id, name, category, phone, address, gstin, currency FROM shops WHERE id = ?')
    .get(req.auth!.shopId) as Record<string, any>;

  res.json({
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
    },
    shop,
    integrations: getIntegrationStatus(),
  });
});

router.put('/shop', requireAuth, (req, res) => {
  const { name, category, phone, address, gstin, fullName } = req.body || {};
  const db = getDb();

  if (fullName) {
    db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
      String(fullName).trim(),
      req.auth!.userId
    );
  }
  db.prepare(
    `UPDATE shops SET name = COALESCE(?, name), category = COALESCE(?, category),
     phone = COALESCE(?, phone), address = COALESCE(?, address), gstin = COALESCE(?, gstin),
     updated_at = datetime('now') WHERE id = ?`
  ).run(
    name ? String(name).trim() : null,
    category ? String(category).trim() : null,
    phone !== undefined ? String(phone).trim() : null,
    address !== undefined ? String(address).trim() : null,
    gstin !== undefined ? String(gstin).trim().toUpperCase() : null,
    req.auth!.shopId
  );

  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(req.auth!.shopId);
  res.json({ shop });
});

router.post('/seed-sample', requireAuth, (req, res) => {
  const db = getDb();
  const result = seedSampleShopData(db, req.auth!.shopId);
  res.json(result);
});

router.delete('/clear-sample', requireAuth, (req, res) => {
  const db = getDb();
  const result = clearSampleShopData(db, req.auth!.shopId);
  res.json(result);
});

export default router;
