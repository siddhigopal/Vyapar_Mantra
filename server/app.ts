import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { env, getIntegrationStatus } from './config/env.js';
import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import inventoryRoutes from './routes/inventory.js';
import salesRoutes from './routes/sales.js';
import expensesRoutes from './routes/expenses.js';
import customersRoutes from './routes/customers.js';
import invoicesRoutes from './routes/invoices.js';
import analyticsRoutes from './routes/analytics.js';
import operationsRoutes from './routes/operations.js';
import aiRoutes from './routes/ai.js';
import invoicePilotRoutes from './routes/invoicePilot.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'VyaparMantra API', integrations: getIntegrationStatus() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/sales', salesRoutes);
  app.use('/api/expenses', expensesRoutes);
  app.use('/api/customers', customersRoutes);
  app.use('/api/invoices', invoicesRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/operations', operationsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/invoice-pilot', invoicePilotRoutes);

  // Clean JSON 404 for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built frontend when running standalone Node server (Vercel CDN serves dist/ separately)
  if (!process.env.VERCEL) {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/api).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Global error handler
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Server error:', err);
    const status = err?.status || (err?.code === 'DATABASE_NOT_CONFIGURED' ? 503 : 500);
    res.status(status).json({
      code: err?.code,
      error: err?.message || 'Internal server error',
    });
  });

  return app;
}
