import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { loadEnv } from './config/env';
import { healthRouter } from './routes/health.routes';
import { lotsRouter } from './routes/lots.route';
import { financeRouter } from './routes/finance.route';
import { imagineRouter } from './routes/imagine.route';
import { errorHandler } from './middleware/error-handler';
import { authRouter } from './routes/auth.route';
import { financeSettingsRouter } from './routes/finance-settings.route';
import { adminRouter } from './routes/admin';
import { requireAuth, requireRole } from './middleware/auth';
import { contactSubmissionsRouter } from './routes/contact-submissions.route';

export const createApp = () => {
  const { CORS_ORIGIN } = loadEnv();
  const app = express();

  // C3 — Render y Vercel ponen un proxy delante. Sin esto req.ip devuelve la IP del proxy
  // y el rate limit trata a TODOS los visitantes como una sola persona: el límite deja de
  // ser por usuario y se convierte en un cupo global.
  app.set('trust proxy', 1);

  app.use(helmet());
  // Acepta varios orígenes separados por coma (dominio propio y el de Render).
  app.use(cors({ origin: CORS_ORIGIN.split(',').map((o) => o.trim()), credentials: true }));
  app.use(express.json());
  app.use(morgan('dev'));

  const imagineAssetsDir = path.join(process.cwd(), 'public', 'IA');
  app.use('/IA', express.static(imagineAssetsDir));

  app.use('/api/health', healthRouter);
  app.use('/api/healthz', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/lots', lotsRouter);
  app.use('/api/finance', financeRouter);
  app.use('/api/finance-settings', financeSettingsRouter);
  app.use('/api/contact-submissions', contactSubmissionsRouter);
  app.use('/api/admin', requireAuth, requireRole('admin'), adminRouter);
  app.use('/api', imagineRouter);

  // R4 — Sin esto una ruta desconocida cae en el default de Express y devuelve HTML a un
  // cliente que espera JSON.
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'NO_ENCONTRADO', message: 'Ruta no encontrada' });
  });

  app.use(errorHandler);

  return app;
};
