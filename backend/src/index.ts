import mongoose from 'mongoose';
import { createApp } from './app.js';
import { env } from './env.js';
import { connect } from './storage.js';
import { initializeAuth } from './modules/auth/routes.js';
import { liveService } from './modules/live/service.js';
import { interruptStaleSessions, prepareLiveStorage } from './modules/live/storage.js';
import { recover, sampleCapture } from './modules/captures/service.js';

try {
  await connect();
  if (env.AUTH_MODE === 'local') await initializeAuth();
  await recover();
  await prepareLiveStorage();
  await interruptStaleSessions();
  if (env.AUTH_MODE === 'none' && await mongoose.connection.collection('captures').countDocuments() === 0) await sampleCapture('local');
  const server = createApp().listen(env.PORT, '127.0.0.1', () => console.log(`NetScope API listening at http://127.0.0.1:${env.PORT}`));
  server.on('error', error => { console.error(error.message); process.exit(1); });
  const shutdown = () => {
    const closed = new Promise<void>(resolve => server.close(() => resolve()));
    void Promise.allSettled([closed, liveService.shutdown()]).then(() => mongoose.disconnect()).finally(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
} catch (error) {
  console.error('Unable to start NetScope. Check that local MongoDB is available.', error);
  process.exit(1);
}
