import { useSyncExternalStore } from 'react';
import type { PacketIndex, Protocol } from '@netscope/shared';

export type ReplayEvent = PacketIndex & { src?: string; dst?: string; protocol?: Protocol };
type State = { capture: string; first: number; last: number; time: number; playing: boolean; speed: 1 | 4 | 16 };
let state: State = { capture: '', first: 0, last: 0, time: 0, playing: false, speed: 1 };
let frame = 0;
let previous = 0;
let renderAt = 0;
const listeners = new Set<() => void>();
function publish(update: Partial<State>) {
  state = { ...state, ...update };
  listeners.forEach(listener => listener());
}
function schedule(now: number) {
  if (!state.playing) return;
  if (!previous) previous = now;
  if (now - renderAt >= 65) {
    const time = Math.min(state.last, state.time + (now - previous) * state.speed);
    previous = now;
    renderAt = now;
    publish({ time, playing: time < state.last });
  }
  if (state.playing) frame = requestAnimationFrame(schedule);
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };
export const snapshot = () => state;
export const useClock = () => useSyncExternalStore(subscribe, snapshot);
export function setCapture(capture: string, first: number, last: number, time = first) {
  if (state.capture === capture && state.first === first && state.last === last) return;
  cancelAnimationFrame(frame);
  publish({ capture, first, last, time: Math.min(last, Math.max(first, time)), playing: false });
}
export function seek(value: number) { publish({ time: Math.max(state.first, Math.min(state.last, value)) }); }
export function speed(value: State['speed']) { publish({ speed: value }); }
export function play() {
  if (state.playing) { pause(); return; }
  if (state.first === state.last) return;
  if (state.time >= state.last) seek(state.first);
  previous = 0;
  renderAt = 0;
  publish({ playing: true });
  frame = requestAnimationFrame(schedule);
}
export function pause() { cancelAnimationFrame(frame); if (state.playing) publish({ playing: false }); }
