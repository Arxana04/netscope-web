import express from 'express';
import type { ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from './env.js';
import { HttpError, send } from './http.js';
import { authRouter, ownerFor } from './modules/auth/routes.js';
import { captureRouter } from './modules/captures/routes.js';
import { hostRouter } from './modules/hosts/routes.js';
import { flowRouter } from './modules/flows/routes.js';
import { findingRouter } from './modules/findings/routes.js';
import { timelineRouter } from './modules/timeline/routes.js';
import { searchRouter } from './modules/search/routes.js';
import { bookmarkRouter } from './modules/bookmarks/routes.js';
import { comparisonRouter } from './modules/comparison/routes.js';
import { reportRouter } from './modules/reports/routes.js';
import { createLiveRouter } from './modules/live/routes.js';
import type { createLiveService } from './modules/live/service.js';
import { hermesRouter } from './modules/hermes/routes.js';

const databaseUnavailable = 'Local MongoDB is unavailable. Start the MongoDB service, then retry.';

export function createApp(options?: { live?: ReturnType<typeof createLiveService> }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.use((req, res, next) => {
    const host = req.get('Host') ?? '';
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) throw new HttpError(403, 'INVALID_HOST', 'Use a loopback address.');
    const origin = req.get('Origin');
    if (origin && !env.ALLOWED_ORIGINS.includes(origin) && origin !== `http://${host}`) throw new HttpError(403, 'ORIGIN_BLOCKED', 'This origin is outside the local allowlist.');
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(helmet({ contentSecurityPolicy: { directives: {
    upgradeInsecureRequests: null, connectSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'],
  } }, strictTransportSecurity: false }));
  app.use(cors({ credentials: true, origin: (origin, callback) => callback(null, Boolean(origin && env.ALLOWED_ORIGINS.includes(origin))) }));
  app.use(express.json({ limit: '10kb' }));
  app.get(['/health', '/api/v1/health'], (_req, res) => send(res, { status: 'ok' }));
  app.get(['/ready', '/api/v1/ready'], (_req, res) => {
    if (mongoose.connection.readyState !== 1) throw new HttpError(503, 'NOT_READY', databaseUnavailable);
    send(res, { status: 'ready' });
  });
  app.get('/api/v1/settings', (_req, res) => send(res, { authMode: env.AUTH_MODE, maxUploadMb: env.MAX_UPLOAD_MB }));
  app.use('/api/v1', authRouter, (req, res, next) => { res.locals.user = ownerFor(req); next(); },
    captureRouter, hostRouter, flowRouter, findingRouter, timelineRouter, searchRouter, bookmarkRouter, comparisonRouter, reportRouter, hermesRouter, createLiveRouter(options?.live));
  app.use('/api', () => { throw new HttpError(404, 'NOT_FOUND', 'This API endpoint does not exist.'); });
  const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
  app.use(express.static(frontend));
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: frontend }));
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) { next(error); return; }
    const fail = (status: number, code: string, message: string, details?: unknown) =>
      res.status(status).json({ success: false, error: { code, message, details } });
    if (error instanceof ZodError) { fail(400, 'VALIDATION_ERROR', 'Check the request fields.', error.issues.map(issue => ({ path: issue.path, message: issue.message }))); return; }
    if (error instanceof HttpError) { fail(error.status, error.code, error.message); return; }
    if (error instanceof mongoose.mongo.MongoServerSelectionError || error instanceof mongoose.mongo.MongoNetworkError ||
        error instanceof mongoose.mongo.MongoNotConnectedError || error instanceof mongoose.mongo.MongoTopologyClosedError) {
      fail(503, 'DATABASE_UNAVAILABLE', databaseUnavailable);
      return;
    }
    if (error.status === 413) { fail(413, 'BODY_TOO_LARGE', 'JSON bodies are limited to 10 KB.'); return; }
    if (error.status === 400) { fail(400, 'BAD_REQUEST', 'The request could not be read.'); return; }
    if (error.status === 404) { fail(404, 'NOT_FOUND', 'The requested resource is unavailable.'); return; }
    console.error(error);
    fail(500, 'INTERNAL_ERROR', 'The local server could not complete this operation.');
  };
  app.use(errorHandler);
  return app;
}
