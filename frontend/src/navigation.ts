import { useSyncExternalStore } from 'react';

export const views = ['overview', 'explorer', 'traffic', 'threats', 'replay', 'comparison', 'reports', 'live'] as const;
export type View = typeof views[number];
export type Location = { view: View; capture?: string; host?: string; flow?: string; finding?: string; time?: number; tab?: string; query?: string; comparison?: string; liveSession?: string };
const keys = ['capture', 'host', 'flow', 'finding', 'time', 'tab', 'query', 'comparison', 'liveSession'] as const;
function parse(search: string): Location {
  const params = new URLSearchParams(search);
  const view = views.find(v => v === params.get('view')) ?? 'overview';
  const time = params.get('time');
  return { view, capture: params.get('capture') ?? undefined, host: params.get('host') ?? undefined, flow: params.get('flow') ?? undefined,
    finding: params.get('finding') ?? undefined, time: time && Number.isFinite(Number(time)) ? Number(time) : undefined, tab: params.get('tab') ?? undefined,
    query: params.get('query') ?? undefined, comparison: params.get('comparison') ?? undefined };
}
function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}
export function useLocation() {
  return parse(useSyncExternalStore(subscribe, () => window.location.search));
}
export function href(update: Partial<Location>, reset = false) {
  const current = parse(window.location.search);
  const next = { ...(reset ? { view: current.view, capture: current.capture } : current), ...update };
  const params = new URLSearchParams();
  if (next.view !== 'overview') params.set('view', next.view);
  for (const key of keys) if (next[key] !== undefined && next[key] !== '') params.set(key, String(next[key]));
  const query = params.toString();
  return `${window.location.pathname}${query ? '?' + query : ''}`;
}
export function go(update: Partial<Location>, reset = false, replace = false) {
  const url = href(update, reset);
  if (url === window.location.pathname + window.location.search) return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (reset) window.scrollTo({ top: 0, behavior: 'instant' });
}
