import cors from 'cors';
import express from 'express';
import { apiRouter } from './routes/api.js';

export function createApp() {
  const app = express();
  app.use(cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const configuredOrigin = process.env.CORS_ORIGIN;
      const localOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      const codespaceOrigin = process.env.CODESPACE_NAME
        ? origin === `https://${process.env.CODESPACE_NAME}-5173.app.github.dev`
        : false;
      callback(null, Boolean(configuredOrigin ? origin === configuredOrigin : localOrigin || codespaceOrigin));
    },
  }));
  app.use(express.json());
  app.get('/health', (_request, response) => response.json({ ok: true }));
  app.use('/api', apiRouter);
  app.use((error: Error & { status?: number }, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    response.status(status).json({ error: status >= 500 ? 'Internal server error' : error.message });
  });
  return app;
}
