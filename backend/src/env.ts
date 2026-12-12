import { resolve } from 'node:path';
import { z } from 'zod';
import { thresholdSchema } from './engine/detectors/context.js';

const integer = (min: number, max: number, fallback: number) => z.coerce.number().int().min(min).max(max).default(fallback);
export const env = z.object({
  PORT: integer(1024, 65535, 4310),
  MONGODB_URI: z.string().regex(/^mongodb:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?\/[\w-]+$/, 'Use a loopback MongoDB URI with a database name').default('mongodb://127.0.0.1:27017/netscope'),
  DATA_DIR: z.string().min(1).default('./data').transform(value => resolve(value)),
  MAC_VENDOR_FILE: z.string().min(1).transform(value => resolve(value)).optional(),
  FINGERBANK_LOCAL_FILE: z.string().min(1).transform(value => resolve(value)).optional(),
  NETSCOPE_SENSOR_BIN: z.string().min(1).transform(value => resolve(value)).optional(),
  AUTH_MODE: z.enum(['none', 'local']).default('none'),
  AUTH_SECRET: z.string().min(32).optional(),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173').transform(value => value.split(',').map(s => s.trim())).pipe(z.array(z.url())),
  MAX_UPLOAD_MB: integer(1, 2048, 128),
  MAX_CAPTURE_PACKETS: integer(100, 1500000, 500000),
  ANALYSIS_TIMEOUT_MS: integer(1000, 300000, 90000),
  DETECTION_OVERRIDES: z.string().default('{}').transform((value, context): unknown => {
    try { return JSON.parse(value); }
    catch { context.addIssue({ code: 'custom', message: 'Use a JSON object for detection thresholds' }); return z.NEVER; }
  }).pipe(thresholdSchema),
  ENABLE_LIVE_DISCOVERY: z.enum(['true', 'false']).default('true').transform(v => v === 'true'),
  LIVE_ALLOW_PACKET_CAPTURE: z.enum(['true', 'false']).default('true').transform(v => v === 'true'),
  LIVE_RETENTION_DAYS: integer(1, 90, 7),
}).refine(value => value.AUTH_MODE === 'none' || value.AUTH_SECRET, { path: ['AUTH_SECRET'], message: 'AUTH_MODE=local requires a secret of at least 32 characters' }).parse(process.env);
