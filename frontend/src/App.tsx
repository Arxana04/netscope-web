import { Activity, ChevronDown, ChevronRight, CircleCheck, Database, FileSearch, FileText, GitCompareArrows, LayoutGrid, LogOut, Menu, Network, PlayCircle, Plus, Radio, Search, ShieldAlert, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Capture, Overview as OverviewData, Page } from '@netscope/shared';
import { api, capPath, post, refreshSession, setToken, useData } from './api';
import { Dialog, Empty, Failure, Link, Loading, ViewHeader } from './components/ui';
import { MetadataDialog, Progress, UploadDialog } from './features/capture-upload';
import { Comparison } from './features/comparison';
import { Explorer } from './features/explorer';
import { Live } from './features/live';
import { Overview } from './features/overview';
import { Replay } from './features/replay';
import { pause, seek, setCapture } from './features/replay/clock';
import { Reports } from './features/reports';
import { SearchDialog } from './features/search';
import { Threats } from './features/threats';
import { Traffic } from './features/traffic';
import { go, useLocation } from './navigation';
import type { View } from './navigation';

const navigation = [
  { heading: 'MONITOR', entries: [{ name: 'Live Monitoring', icon: Radio, view: 'live' }] },
  { heading: 'ANALYZE', entries: [
    { name: 'Overview', icon: LayoutGrid, view: 'overview' },
    { name: 'Network Explorer', icon: Network, view: 'explorer' },
    { name: 'Traffic Analysis', icon: Activity, view: 'traffic' },
    { name: 'Threat Intelligence', icon: ShieldAlert, view: 'threats' },
  ] },
  { heading: 'INVESTIGATE', entries: [
    { name: 'Packet Replay', icon: PlayCircle, view: 'replay' },
    { name: 'Compare Captures', icon: GitCompareArrows, view: 'comparison' },
    { name: 'Reports', icon: FileText, view: 'reports' },
  ] },
] as const;
type Settings = { authMode: 'none' | 'local'; maxUploadMb: number };
const listPath = '/captures?limit=100';
const viewName = (view: View) => navigation.flatMap(group => [...group.entries]).find(item => item.view === view)?.name;

function Brand() {
  return <span className="brand"><img src="/netscope-logo.png" alt="NetScope" width="2172" height="724"/></span>;
}

export default function App() {
  const settings = useData<Settings>('/settings');
  const [user, setUser] = useState<boolean>();
  const client = useQueryClient();
  useEffect(() => {
    if (settings.data?.authMode !== 'local') return;
    let active = true;
    void refreshSession().then(valid => { if (active) setUser(valid); });
    const expire = () => { setUser(false); client.removeQueries({ predicate: q => q.queryKey[1] !== '/settings' }); };
    window.addEventListener('netscope-session-expired', expire);
    return () => { active = false; window.removeEventListener('netscope-session-expired', expire); };
  }, [settings.data?.authMode, client]);
  if (settings.error) return <div className="boot"><Brand/><Failure error={settings.error}/><button className="button primary" onClick={() => void settings.refetch()}>Retry connection</button></div>;
  if (!settings.data || (settings.data.authMode === 'local' && user === undefined)) return <div className="boot"><Brand/><Loading label="Connecting to local workspace…"/></div>;
  if (settings.data.authMode === 'local' && user === false) return <SignIn accepted={() => setUser(true)}/>;
  return <Workspace maxMb={settings.data.maxUploadMb} signOut={settings.data.authMode === 'local' ? async () => {
    await api('/auth/logout', { method: 'POST' });
    setToken();
    client.removeQueries({ predicate: q => q.queryKey[1] !== '/settings' });
    setUser(false);
  } : undefined}/>;
}
function SignIn({ accepted }: { accepted: () => void }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true); setError(undefined);
    try {
      const data = await post<{ accessToken: string }>(`/auth/${register ? 'register' : 'login'}`, { email, password });
      setToken(data.accessToken);
      accepted();
    } catch (error) { setError(error); }
    finally { setBusy(false); }
  }
  return <div className="boot"><Brand/><form className="panel sign-in" onSubmit={e => { e.preventDefault(); void submit(); }}>
    <h1>{register ? 'Create a local account' : 'Sign in to NetScope'}</h1>
    <label>Email<input type="email" value={email} autoComplete="email" onChange={e => setEmail(e.target.value)} required/></label>
    <label>Password<input type="password" value={password} autoComplete={register ? 'new-password' : 'current-password'} minLength={10} maxLength={128} onChange={e => setPassword(e.target.value)} required/></label>
    {Boolean(error) && <Failure error={error}/>}
    <button className="button primary" disabled={busy} type="submit">{register ? 'Create account' : 'Sign in'}</button>
    <button className="text-button" type="button" onClick={() => { setRegister(value => !value); setError(undefined); }}>{register ? 'Use an existing account' : 'Create a local account'}</button>
  </form></div>;
}
function Workspace({ maxMb, signOut }: { maxMb: number; signOut?: () => Promise<void> }) {
  const client = useQueryClient();
  const location = useLocation();
  const captures = useData<Page<Capture>>(listPath);
  const rows = captures.data?.items ?? [];
  const preferred = location.capture ?? rows.find(row => row.demo)?.id ?? rows[0]?.id;
  const direct = useData<Capture>(preferred ? capPath(preferred) : undefined);
  const baseline = direct.data ?? rows.find(row => row.id === preferred);
  const waiting = baseline?.status === 'uploaded' || baseline?.status === 'processing';
  const status = useData<Capture>(preferred && waiting ? capPath(preferred, 'status') : undefined, { interval: 550 });
  const capture = status.data ?? baseline;
  const overview = useData<OverviewData>(capture?.status === 'ready' ? capPath(capture.id, 'overview') : undefined);
  const [modal, setModal] = useState<'upload' | 'search' | 'metadata' | 'delete'>();
  const [switcher, setSwitcher] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [error, setError] = useState<unknown>();
  const [deleting, setDeleting] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const captureId = capture?.id;
  const stats = overview.data?.stats;
  useEffect(() => {
    if (!location.capture && preferred) go({ capture: preferred }, false, true);
  }, [preferred, location.capture]);
  useEffect(() => {
    if (status.data && ['ready', 'failed'].includes(status.data.status)) {
      client.setQueryData(['api', capPath(status.data.id)], status.data);
      void client.invalidateQueries({ queryKey: ['api', listPath] });
    }
  }, [status.data, client]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setModal(value => value === 'search' ? undefined : value ?? 'search');
      }
      if (event.key === 'Escape') setSwitcher(false);
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (captureId && stats) setCapture(captureId, stats.first ?? 0, stats.last ?? 0, location.time);
    else pause();
  }, [captureId, stats, location.time]);
  useEffect(() => {
    if (location.time !== undefined) seek(location.time);
  }, [captureId, location.time]);
  useEffect(() => () => pause(), []);
  useEffect(() => {
    if (!(location.view === 'replay' || location.view === 'explorer')) pause();
  }, [location.view]);

  function selected(value: Capture) {
    client.setQueryData(['api', capPath(value.id)], value);
    void client.invalidateQueries({ queryKey: ['api', listPath] });
    setModal(undefined);
    setSwitcher(false);
    go({ view: 'overview', capture: value.id }, true);
  }
  async function sample() {
    setLoadingSample(true); setError(undefined);
    try { selected(await api<Capture>('/captures/sample', { method: 'POST' })); }
    catch (error) { setError(error); }
    finally { setLoadingSample(false); }
  }
  async function remove() {
    if (!capture) return;
    setDeleting(true); setError(undefined);
    try {
      await api(capPath(capture.id), { method: 'DELETE' });
      client.setQueryData<Page<Capture>>(['api', listPath], current => current ? { ...current, total: Math.max(0, current.total - 1), items: current.items.filter(row => row.id !== capture.id) } : current);
      client.removeQueries({ predicate: q => typeof q.queryKey[1] === 'string' && q.queryKey[1].startsWith(capPath(capture.id)) });
      void client.invalidateQueries({ queryKey: ['api', listPath] });
      go({ view: 'overview', capture: rows.find(row => row.id !== capture.id)?.id }, true);
      setModal(undefined);
    } catch (error) { setError(error); }
    finally { setDeleting(false); }
  }

  let content;
  if (location.view === 'live') content = <Live location={location}/>;
  else if (location.view === 'comparison') content = <Comparison captures={rows} location={location} upload={() => setModal('upload')}/>;
  else if (captures.error || direct.error || overview.error || status.error) content = <Failure error={captures.error ?? direct.error ?? overview.error ?? status.error}/>;
  else if (captures.isPending || (preferred && !capture)) content = <Loading/>;
  else if (!capture) content = <><ViewHeader title={viewName(location.view) ?? 'Capture overview'} detail="Upload a capture to start exploring network activity."/>
    <section className="panel"><Empty title="No captures yet" detail="Open a PCAP or PCAPNG file to see its hosts, conversations, and findings." action={<div className="overview-actions">
      <button className="button primary" onClick={() => setModal('upload')}><Upload size={16}/> Upload capture</button><button className="button neutral" disabled={loadingSample} onClick={() => void sample()}>Load sample capture</button></div>}/></section></>;
  else if (capture.status !== 'ready') content = <><ViewHeader title={capture.name} detail="Local capture processing"/><Progress capture={capture}/></>;
  else if (!overview.data) content = <Loading/>;
  else {
    const data = overview.data;
    const key = data.capture.id;
    switch (location.view) {
      case 'overview': content = <Overview data={data} metadata={() => setModal('metadata')} key={key}/>; break;
      case 'explorer': content = <Explorer data={data} location={location} key={key}/>; break;
      case 'traffic': content = <Traffic data={data} location={location} key={key}/>; break;
      case 'threats': content = <Threats data={data} location={location} key={key}/>; break;
      case 'replay': content = <Replay data={data} location={location} key={key}/>; break;
      case 'reports': content = <Reports data={data} key={key}/>; break;
    }
  }

  return <div className="shell">
    {mobile && <button className="mobile-shade" aria-label="Close navigation" onClick={() => setMobile(false)}/>}
    <aside className={`sidebar ${mobile ? 'mobile-open' : ''}`}>
      <Link className="brand-link" to={{ view: 'overview' }} clear><Brand/></Link>
      <button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobile(false)}><X size={18}/></button>
      <div className="workspace-label"><span><Database size={15}/></span><div><b>Local workspace</b><small>{rows.length === 1 ? '1 capture' : `${captures.data?.total ?? 0} captures`}</small></div></div>
      <nav aria-label="Workspace navigation">
        {navigation.map(group => <div className="nav-group" key={group.heading}><span className="nav-heading">{group.heading}</span>
          {group.entries.map(({ name, icon: Icon, view }) => <a href={`?view=${view}${preferred ? `&capture=${encodeURIComponent(preferred)}` : ''}`} className={`nav-link ${location.view === view ? 'current' : ''}`}
            aria-current={location.view === view ? 'page' : undefined} key={view} onClick={e => {
              if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
              e.preventDefault(); setMobile(false); go({ view, capture: preferred }, true);
            }}><Icon size={17}/><span>{name}</span>{location.view === view && <ChevronRight className="nav-arrow" size={14}/>}</a>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <button className="sidebar-tool" disabled={!capture} onClick={() => { setMobile(false); setModal('metadata'); }}><FileSearch size={16}/> Capture metadata</button>
        {signOut && <button className="sidebar-tool" onClick={() => { void signOut().catch(setError); }}><LogOut size={16}/> Sign out</button>}
        <div className="local-state"><span className="local-icon"><ShieldCheck size={16}/></span><div><b>Offline mode</b><small>Local analysis only</small></div><span className="dot"/></div>
      </div>
    </aside>
    <div className="shell-body">
      <header className="topbar">
        <div className="workspace-breadcrumb"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu size={20}/></button>
          <span>Workspace</span><ChevronRight size={13}/><b>{viewName(location.view)}</b></div>
        <div className="header-actions">
          <button className="header-search" aria-label="Search capture" onClick={() => { setSwitcher(false); setModal('search'); }}><Search size={16}/><span>Search capture…</span><kbd>⌘ K</kbd></button>
          <div className="capture-switch">
            <button className="button neutral capture-switch-button" onClick={() => setSwitcher(value => !value)} aria-expanded={switcher} aria-label={capture ? `Switch capture · ${capture.name}` : 'Select capture'}>
              <FileText size={16}/><span title={capture?.name}>{capture?.name ?? 'Select capture'}</span><ChevronDown size={14}/></button>
            {switcher && <><button className="popover-shade" aria-label="Close capture selector" onClick={() => setSwitcher(false)}/>
              <div className="capture-menu"><h3>Captures</h3>{rows.length === 0 && <p>There are no captures yet.</p>}
                {rows.map(row => <button key={row.id} onClick={() => selected(row)}><FileText size={15}/><span><b>{row.name}</b><small>{row.demo ? 'Sample · ' : ''}{row.status}</small></span>{row.id === preferred && <CircleCheck size={16}/>}</button>)}
                <button onClick={() => { setSwitcher(false); void sample(); }} disabled={loadingSample}><Plus size={15}/><span>Load sample capture</span></button>
                {capture && <button className="danger" disabled={Boolean(waiting)} onClick={() => { setError(undefined); setSwitcher(false); setModal('delete'); }}><Trash2 size={15}/><span>Delete active capture</span></button>}
              </div></>}
          </div>
          <button className="button primary top-upload" aria-label="Upload capture" onClick={() => { setSwitcher(false); setModal('upload'); }}><Upload size={16}/> <span>Upload capture</span></button>
        </div>
      </header>
      <main className="workspace" id="main">
        {Boolean(error) && modal !== 'delete' && <Failure error={error}/>}
        {content}
      </main>
    </div>
    {modal === 'upload' && <UploadDialog close={() => setModal(undefined)} accept={selected} maxMb={maxMb}/>}
    {modal === 'search' && <SearchDialog close={() => setModal(undefined)} captureId={capture?.status === 'ready' ? capture.id : undefined}/>}
    {modal === 'metadata' && capture && <MetadataDialog close={() => setModal(undefined)} capture={capture}/>}
    {modal === 'delete' && capture && <Dialog title="Delete capture" close={() => { if (!deleting) setModal(undefined); }}>
      <p className="dialog-note">Delete {capture.name}, its original file, and all analysis, reports, and bookmarks for this capture?</p>
      {Boolean(error) && <Failure error={error}/>}<div className="dialog-actions"><button className="button neutral" disabled={deleting} onClick={() => setModal(undefined)}>Cancel</button>
        <button className="button destructive" disabled={deleting} onClick={() => void remove()}><Trash2 size={15}/> {deleting ? 'Deleting…' : 'Delete capture'}</button></div>
    </Dialog>}
  </div>;
}
