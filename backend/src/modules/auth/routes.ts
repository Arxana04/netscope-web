import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';
import { env } from '../../env.js';
import { HttpError, limiter, send } from '../../http.js';

const hash = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key));
});
const passwordSchema = z.object({ email: z.email().trim().toLowerCase().max(254), password: z.string().min(10).max(128) }).strict();
const accounts = mongoose.model('User', new Schema<{ id: string; email: string; salt: string; password: string }>({
  id: { type: String, unique: true }, email: { type: String, unique: true }, salt: String, password: String,
}));
const sessions = mongoose.model('RefreshSession', new Schema<{ owner: string; digest: string; expires: Date }>({
  owner: String, digest: { type: String, unique: true }, expires: { type: Date, index: { expires: 0 } },
}));
export const initializeAuth = () => Promise.all([accounts.init(), sessions.init()]);
const accessTtl = 900;
const refreshTtl = 7 * 86400;
const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const claim = z.object({ sub: z.uuid(), exp: z.number().int(), kind: z.enum(['access', 'refresh']), jti: z.uuid() });
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const signed = (data: string) => createHmac('sha256', env.AUTH_SECRET!).update(data).digest();
const unauthorized = () => new HttpError(401, 'UNAUTHORIZED', 'Sign in to access this workspace.');
const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, path: '/api/v1/auth' };

function jwt(owner: string, kind: 'access' | 'refresh', ttl: number) {
  const payload = Buffer.from(JSON.stringify({ sub: owner, exp: Math.floor(Date.now() / 1000) + ttl, kind, jti: randomUUID() })).toString('base64url');
  const data = `${header}.${payload}`;
  return `${data}.${signed(data).toString('base64url')}`;
}
function verify(token: string, kind: 'access' | 'refresh') {
  if (token.length > 1024 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw unauthorized();
  const [head, body, sig] = token.split('.') as [string, string, string];
  const signature = Buffer.from(sig, 'base64url');
  const expected = signed(`${head}.${body}`);
  if (head !== header || signature.length !== expected.length || !timingSafeEqual(signature, expected)) throw unauthorized();
  try {
    const payload = claim.parse(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')));
    if (payload.kind === kind && payload.exp > Math.floor(Date.now() / 1000)) return payload.sub;
  } catch { /* malformed token */ }
  throw unauthorized();
}
export function ownerFor(req: Request) {
  if (env.AUTH_MODE === 'none') return 'local';
  const authorization = req.get('authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) throw unauthorized();
  return verify(authorization.slice(7), 'access');
}
function refreshCookie(req: Request) {
  return /(?:^|;\s*)ns_refresh=([\w.-]+)(?:;|$)/.exec(req.get('Cookie') ?? '')?.[1];
}
async function issue(res: Response, owner: string) {
  const refresh = jwt(owner, 'refresh', refreshTtl);
  await sessions.create({ owner, digest: digest(refresh), expires: new Date(Date.now() + refreshTtl * 1000) });
  res.cookie('ns_refresh', refresh, { ...cookieOptions, maxAge: refreshTtl * 1000 });
  send(res, { accessToken: jwt(owner, 'access', accessTtl), expiresIn: accessTtl });
}
export const authRouter = Router();
const attempts = limiter(12, 60000);
authRouter.use('/auth', (req, _res, next) => {
  if (env.AUTH_MODE === 'none') throw new HttpError(404, 'AUTH_DISABLED', 'Local authentication is disabled.');
  attempts(req);
  next();
});
authRouter.post('/auth/register', async (req, res) => {
  const { email, password } = passwordSchema.parse(req.body);
  const salt = randomBytes(16).toString('hex');
  const id = randomUUID();
  try { await accounts.create({ id, email, salt, password: (await hash(password, salt)).toString('hex') }); }
  catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, 'ACCOUNT_EXISTS', 'An account already uses that email.');
    throw error;
  }
  await issue(res, id);
});
authRouter.post('/auth/login', async (req, res) => {
  const { email, password } = passwordSchema.parse(req.body);
  const account = await accounts.findOne({ email }).lean();
  const candidate = await hash(password, account?.salt ?? '00000000000000000000000000000000');
  if (!account || !timingSafeEqual(candidate, Buffer.from(account.password, 'hex'))) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  await issue(res, account.id);
});
authRouter.post('/auth/refresh', async (req, res) => {
  const token = refreshCookie(req);
  if (!token) throw unauthorized();
  const owner = verify(token, 'refresh');
  const found = await sessions.findOneAndDelete({ owner, digest: digest(token) }).lean();
  if (!found || found.expires.getTime() <= Date.now()) throw unauthorized();
  await issue(res, owner);
});
authRouter.post('/auth/logout', async (req, res) => {
  const token = refreshCookie(req);
  if (token) await sessions.deleteOne({ digest: digest(token) });
  res.clearCookie('ns_refresh', cookieOptions).sendStatus(204);
});
