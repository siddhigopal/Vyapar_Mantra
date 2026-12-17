import { Router } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getDb } from '../db/sqlite.js';
import { getIntegrationStatus } from '../config/env.js';
import { AiConfigError, AiInvalidKeyError, runAssistantChat } from '../services/geminiService.js';

const router = Router();
router.use(requireAuth);

const aiChatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.auth?.shopId || ipKeyGenerator(req.ip || '127.0.0.1'),
  message: {
    code: 'RATE_LIMIT_EXCEEDED',
    error: 'Too many AI requests. Please wait a minute before sending another message.',
  },
});

router.get('/status', (_req, res) => {
  res.json(getIntegrationStatus());
});

router.get('/history', async (req, res, next) => {
  try {
    const db = await getDb();
    const messages = await db.all<Record<string, any>>(
      'SELECT id, role, content, tool_calls, created_at FROM chat_messages WHERE shop_id = ? ORDER BY created_at ASC',
      [req.auth!.shopId]
    );

    res.json({
      messages: messages.map((m) => ({
        ...m,
        toolCalls: m.tool_calls ? JSON.parse(m.tool_calls) : [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/history', async (req, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM chat_messages WHERE shop_id = ?', [req.auth!.shopId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/chat', aiChatLimiter, async (req, res) => {
  const { message } = req.body || {};
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Message must be a non-empty text string.' });
    return;
  }
  const userMessage = message.trim();
  if (userMessage.length > 2000) {
    res.status(400).json({ error: 'Message is too long. Please keep questions under 2000 characters.' });
    return;
  }

  const wantsStream = req.query.stream === 'true' || req.headers.accept?.includes('text/event-stream');
  const db = await getDb();
  const shopId = req.auth!.shopId;

  const status = getIntegrationStatus();
  if (!status.geminiConfigured) {
    res.status(503).json({
      code: 'GEMINI_API_KEY_MISSING',
      requiredEnv: ['GEMINI_API_KEY'],
      error:
        'GEMINI_API_KEY is not configured. Please add GEMINI_API_KEY in your server environment variables to activate the AI Business Assistant.',
    });
    return;
  }

  const previousMessages = await db.all<{ role: 'user' | 'assistant'; content: string }>(
    'SELECT role, content FROM chat_messages WHERE shop_id = ? ORDER BY created_at ASC LIMIT 20',
    [shopId]
  );

  const userMsgId = uuidv4();
  await db.run('INSERT INTO chat_messages (id, shop_id, role, content) VALUES (?, ?, ?, ?)', [
    userMsgId,
    shopId,
    'user',
    userMessage,
  ]);

  if (wantsStream) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
  }

  const emit = (event: { type: string; data: any }) => {
    if (wantsStream) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  };

  try {
    const result = await runAssistantChat({
      db,
      shopId,
      shopName: req.auth!.shopName,
      ownerName: req.auth!.fullName,
      history: previousMessages,
      message: userMessage,
      onEvent: emit,
    });

    const assistantMsgId = uuidv4();
    await db.run(
      'INSERT INTO chat_messages (id, shop_id, role, content, tool_calls) VALUES (?, ?, ?, ?, ?)',
      [assistantMsgId, shopId, 'assistant', result.reply, JSON.stringify(result.toolsUsed)]
    );

    if (wantsStream) {
      emit({
        type: 'done',
        data: { id: assistantMsgId, toolsUsed: result.toolsUsed, content: result.reply },
      });
      res.end();
    } else {
      res.json({
        id: assistantMsgId,
        role: 'assistant',
        content: result.reply,
        toolsUsed: result.toolsUsed,
      });
    }
  } catch (err: any) {
    const isMissingKey = err instanceof AiConfigError || err?.code === 'GEMINI_API_KEY_MISSING';
    const isInvalidKey = err instanceof AiInvalidKeyError || err?.code === 'GEMINI_API_KEY_INVALID';
    const code = isMissingKey
      ? 'GEMINI_API_KEY_MISSING'
      : isInvalidKey
        ? 'GEMINI_API_KEY_INVALID'
        : 'AI_ERROR';
    const statusCode = isMissingKey ? 503 : isInvalidKey ? 401 : 500;
    const payload = {
      code,
      error: err?.message || 'Failed to generate AI response.',
    };
    if (wantsStream) {
      emit({ type: 'error', data: payload });
      res.end();
    } else {
      res.status(statusCode).json(payload);
    }
  }
});

export default router;
