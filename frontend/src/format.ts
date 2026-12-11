export const number = (value: number) => new Intl.NumberFormat('en-US').format(value);
export const compact = (value: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
export function bytes(value: number) {
  if (Math.abs(value) < 1024) return `${number(value)} B`;
  const units = ['KB', 'MB', 'GB', 'TB', 'PB'];
  const unit = Math.min(units.length - 1, Math.floor(Math.log(Math.abs(value)) / Math.log(1024)) - 1);
  return `${(value / 1024 ** (unit + 1)).toFixed(unit === 0 ? 1 : 2)} ${units[unit]}`;
}
export function duration(ms: number) {
  const seconds = Math.floor(Math.abs(ms) / 1000);
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m`;
  if (seconds >= 60) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  if (seconds >= 1) return `${seconds}s`;
  return `${Math.round(Math.abs(ms))} ms`;
}
const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const shortTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
export const clockTime = (value: number | null, short = false) => value === null ? '—' : (short ? shortTime : time).format(value);
export const dayTime = (value: number | null) => value === null ? '—' : `${day.format(value)} · ${clockTime(value)} UTC`;
export const shortDate = (value: number | null) => value === null ? '—' : day.format(value);
export const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
export const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
export const protocolColors: Record<string, string> = { TCP: '#34bdf3', UDP: '#547bfa', DNS: '#34dfbe', ICMP: '#a590fa', ARP: '#e5ab68', Other: '#7185a3' };
export const flagLabel = (value?: number) => value === undefined ? '—' : [[2, 'SYN'], [16, 'ACK'], [8, 'PSH'], [1, 'FIN'], [4, 'RST'], [32, 'URG'], [64, 'ECE'], [128, 'CWR']].filter(([n]) => value & Number(n)).map(([, label]) => label).join(' · ') || '—';
