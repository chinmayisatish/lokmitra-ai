import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { initDatabase } from './db.js';
import { apiRouter } from './routes/api.js';
import { exploreRouter } from './routes/explore.js';
import { mandiRouter } from './routes/mandi.js';

let dbReady = false;

function ensureDatabaseReady(_req: Request, _res: Response, next: NextFunction) {
  if (!dbReady) {
    initDatabase();
    dbReady = true;
  }
  next();
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', ensureDatabaseReady);
  app.use('/api', apiRouter);
  app.use('/api/mandi', mandiRouter);
  app.use('/api/explore', exploreRouter);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  });

  return app;
}
