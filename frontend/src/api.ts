import { useQuery } from '@tanstack/react-query';

let accessToken: string | undefined;
let refresh: Promise<boolean> | undefined;
export const setToken = (token?: string) => { accessToken = token; };
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function refreshSession() {
  refresh ??= fetch('/api/v1/auth/refresh', { method: 'POST' }).then(async res => {
    if (!res.ok) return false;
    setToken((await res.json()).data.accessToken as string);
    return true;
  }).catch(() => false).finally(() => { refresh = undefined; });
  return refresh;
}
async function request(path: string, init?: RequestInit, retry = true): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(`/api/v1${path}`, { ...init, headers });
  if (res.status === 401 && retry && accessToken && !path.startsWith('/auth')) {
    if (await refreshSession()) return request(path, init, false);
    setToken();
    window.dispatchEvent(new Event('netscope-session-expired'));
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.error?.message ?? 'The local server did not respond.');
  }
  return res;
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await request(path, init);
  return res.status === 204 ? undefined as T : (await res.json()).data as T;
}
export const post = <T>(path: string, body: unknown) => api<T>(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
export const segment = encodeURIComponent;
export const capPath = (id: string, rest = '') => `/captures/${segment(id)}${rest ? `/${rest}` : ''}`;
export function useData<T>(path: string | undefined, { interval, enabled = true }: { interval?: number; enabled?: boolean } = {}) {
  return useQuery({ queryKey: ['api', path], queryFn: () => api<T>(path!), enabled: Boolean(path) && enabled, refetchInterval: interval });
}
export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';
export const downloadBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
export async function download(path: string, filename: string) {
  const res = await request(path);
  downloadBlob(await res.blob(), filename);
}

export async function observe<T>(path: string, signal: AbortSignal, onEvent: (value: T) => void) {
  const res = await request(path, { signal, headers: { Accept: 'text/event-stream' } });
  if (!res.body) throw new ApiError(res.status, 'The monitoring stream is unavailable.');
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    let buffer = '';
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let next = buffer.indexOf('\n\n');
      while (next !== -1) {
        const event = buffer.slice(0, next);
        buffer = buffer.slice(next + 2);
        if (event.startsWith('data: ')) onEvent(JSON.parse(event.slice(6)) as T);
        next = buffer.indexOf('\n\n');
      }
      if (buffer.length > 128000) throw new Error('Live update exceeded the stream limit.');
    }
  } finally { reader.releaseLock(); }
}
