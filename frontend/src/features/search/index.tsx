import { ArrowUpRight, Globe, Network, Search, ShieldAlert, Workflow } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Page, SearchHit } from '@netscope/shared';
import { capPath, segment, useData } from '../../api';
import { Dialog, Failure, Loading } from '../../components/ui';
import { go } from '../../navigation';

const icons = { host: Network, flow: Workflow, domain: Globe, finding: ShieldAlert, protocol: Workflow };
export function SearchDialog({ captureId, close }: { captureId?: string; close: () => void }) {
  const [value, setValue] = useState('');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  useEffect(() => { const id = setTimeout(() => { setQuery(value.trim()); setActive(0); }, 160); return () => clearTimeout(id); }, [value]);
  const result = useData<Page<SearchHit>>(captureId && query ? capPath(captureId, `search?q=${segment(query)}&limit=25`) : undefined);
  const rows = result.data?.items ?? [];
  const open = (hit: SearchHit) => {
    close();
    if (hit.kind === 'host') go({ view: 'explorer', host: hit.id }, true);
    else if (hit.kind === 'finding') go({ view: 'threats', finding: hit.id }, true);
    else if (hit.kind === 'flow') go({ view: 'traffic', flow: hit.id, tab: 'conversations' }, true);
    else go({ view: 'traffic', tab: hit.kind === 'protocol' ? 'protocols' : hit.detail === 'DNS domain' ? 'dns' : hit.detail === 'HTTP hostname' ? 'http' : 'tls', query: hit.id }, true);
  };
  return <Dialog close={close} title="Search capture" className="search-dialog">
    <label className="search-field"><Search size={19}/><input autoFocus value={value} onChange={e => setValue(e.target.value)}
      aria-label="Search IPs, domains, ports and findings" placeholder="Search IPs, domains, ports, findings…"
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setActive(prev => Math.max(0, Math.min(rows.length - 1, prev + (event.key === 'ArrowDown' ? 1 : -1))));
        }
        if (event.key === 'Enter' && rows[active]) open(rows[active]!);
      }}/><kbd>Esc</kbd></label>
    {!captureId && <p className="dialog-note">Select an analyzed capture to search.</p>}
    {query && captureId && (result.isPending ? <Loading/> : result.error ? <Failure error={result.error}/> :
      <div className="search-results">{rows.length === 0 && <p className="dialog-note">No matches for “{query}”.</p>}
        {rows.map((row, i) => {
          const Icon = icons[row.kind];
          return <button className={i === active ? 'active' : ''} key={`${row.kind}/${row.id}`} onMouseEnter={() => setActive(i)} onClick={() => open(row)}>
            <Icon size={17}/><span><b>{row.label}</b><small>{row.detail}</small></span><ArrowUpRight size={14}/></button>;
        })}</div>)}
  </Dialog>;
}
