import { z } from 'zod';
import type { Request, Response } from 'express';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const missing = (name: string) => new HttpError(404, 'NOT_FOUND', `${name} was not found.`);
export const pending = () => new HttpError(409, 'NOT_READY', 'Capture analysis is not ready.');
export const id = z.uuid();
export const slug = z.string().min(1).max(128);
export const captureParams = z.object({ id });
export const pagination = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(50),
};
export const listQuery = z.object(pagination);
export const textQuery = z.string().trim().min(1).max(160);
export const timeQuery = z.coerce.number().finite().min(-8.64e15).max(8.64e15);
export const windowQuery = z.object({ ...pagination, from: timeQuery.optional(), to: timeQuery.optional() })
  .refine(value => value.from === undefined || value.to === undefined || value.from <= value.to, 'Window start must precede its end');
export const inWindow = (ts: number | null, from = -Infinity, to = Infinity) => ts !== null && ts >= from && ts <= to;
export function page<T>(rows: T[], query: { page: number; limit: number }) {
  const offset = (query.page - 1) * query.limit;
  return { ...query, total: rows.length, items: rows.slice(offset, offset + query.limit) };
}
export const send = <T>(res: Response, data: T, status = 200) => res.status(status).json({ success: true, data });
export const user = (res: Response): string => String(res.locals.user);
export function limiter(max: number, periodMs: number) {
  const entries = new Map<string, { count: number; until: number }>();
  let nextSweep = 0;
  return (req: Request) => {
    const now = Date.now();
    if (now > nextSweep) {
      for (const [key, value] of entries) if (value.until < now) entries.delete(key);
      nextSweep = now + periodMs;
    }
    const ip = req.ip ?? 'local';
    let entry = entries.get(ip);
    if (!entry || entry.until <= now) { entry = { count: 0, until: now + periodMs }; entries.set(ip, entry); }
    if (++entry.count > max) throw new HttpError(429, 'RATE_LIMITED', 'Please wait before retrying this action.');
  };
}
