import { AlertCircle, AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, CircleAlert, Database, Info, LoaderCircle, ShieldAlert, X } from 'lucide-react';
import { Component, useEffect, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import type { Page, Severity } from '@netscope/shared';
import { message } from '../api';
import { number, titleCase } from '../format';
import { go, href } from '../navigation';
import type { Location } from '../navigation';

export function Link({ to, clear, children, className, title }: { to: Partial<Location>; clear?: boolean; children: ReactNode; className?: string; title?: string }) {
  const click = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    go(to, clear);
  };
  return <a className={className} title={title} href={href(to, clear)} onClick={click}>{children}</a>;
}
export function Panel({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>
    <div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
    {children}
  </section>;
}
export function ViewHeader({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return <header className="view-heading"><div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>{action}</header>;
}
export function Loading({ label = 'Loading capture data…' }: { label?: string }) {
  return <div className="inline-state" role="status"><LoaderCircle className="spin" size={19}/>{label}</div>;
}
export function Failure({ error }: { error: unknown }) {
  return <div className="inline-state error" role="alert"><AlertCircle size={19}/>{message(error)}</div>;
}
export function Empty({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Database size={23}/></span><h3>{title}</h3>{detail && <p>{detail}</p>}{action}</div>;
}
const severityIcons = { informational: Info, low: CircleAlert, medium: AlertTriangle, high: ShieldAlert, critical: AlertCircle };
export function SeverityPill({ value }: { value: Severity }) {
  const Icon = severityIcons[value];
  return <span className={`pill severity-${value}`}><Icon size={12}/>{titleCase(value)}</span>;
}
export function SeverityIcon({ value }: { value: Severity }) {
  const Icon = severityIcons[value];
  return <span className={`finding-icon severity-${value}`}><Icon size={17}/></span>;
}
export function More({ to, children }: { to: Partial<Location>; children: ReactNode }) {
  return <Link className="text-button" to={to} clear>{children}<ArrowRight size={14}/></Link>;
}
export function Pagination<T>({ data, onPage }: { data?: Page<T>; onPage: (page: number) => void }) {
  if (!data || data.total <= data.limit) return null;
  const start = (data.page - 1) * data.limit + 1;
  return <div className="pagination"><span>{number(start)}–{number(Math.min(data.total, start + data.limit - 1))} of {number(data.total)}</span>
    <button className="icon-button" aria-label="Previous page" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}><ChevronLeft size={17}/></button>
    <button className="icon-button" aria-label="Next page" disabled={start + data.limit > data.total} onClick={() => onPage(data.page + 1)}><ChevronRight size={17}/></button>
  </div>;
}
export function Dialog({ title, children, close, className = '' }: { title: string; children: ReactNode; close: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = ref.current; node?.showModal(); return () => node?.close(); }, []);
  return <dialog ref={ref} className={`dialog ${className}`} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="dialog-inner"><header><h2>{title}</h2><button className="icon-button" aria-label="Close" onClick={close}><X size={19}/></button></header>{children}</div>
  </dialog>;
}
export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="details">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>;
}
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) return <div className="fatal"><Failure error={this.state.error}/><button className="button neutral" onClick={() => window.location.reload()}>Reload NetScope</button></div>;
    return this.props.children;
  }
}
