import { ArrowDownUp, GitCompareArrows } from 'lucide-react';
import { useState } from 'react';
import type { Capture, Comparison as ComparisonValue, Page } from '@netscope/shared';
import { post, useData } from '../../api';
import { Details, Empty, Failure, Loading, Pagination, Panel, ViewHeader } from '../../components/ui';
import { bytes, number } from '../../format';
import { go } from '../../navigation';
import type { Location } from '../../navigation';

type ComparisonPage = Omit<ComparisonValue, 'newHosts' | 'missingHosts'> & { newHosts: Page<string>; missingHosts: Page<string> };
const signed = (value: number, format: (n: number) => string = number) => (value > 0 ? '+' : '') + format(value);
export function Comparison({ captures, location, upload }: { captures: Capture[]; location: Location; upload: () => void }) {
  const ready = captures.filter(c => c.status === 'ready');
  const [left, setLeft] = useState(location.capture ?? ready[0]?.id ?? '');
  const [right, setRight] = useState(ready.find(c => c.id !== left)?.id ?? '');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const result = useData<ComparisonPage>(location.comparison ? `/comparisons/${location.comparison}?page=${page}&limit=30` : undefined);
  async function compare() {
    setBusy(true); setError(undefined);
    try { const value = await post<ComparisonValue>('/comparisons', { captureA: left, captureB: right }); setPage(1); go({ comparison: value.id }); }
    catch (error) { setError(error); }
    finally { setBusy(false); }
  }
  const data = result.data;
  return <>
    <ViewHeader title="Compare captures" detail="Measure how traffic, hosts, and findings changed between two captures."/>
    {ready.length < 2 && <Panel title="Choose two captures"><Empty title="Two analyzed captures are required" detail="Upload another PCAP or PCAPNG to compare it with the current capture." action={<button className="button primary" onClick={upload}>Upload capture</button>}/></Panel>}
    {ready.length >= 2 && <Panel title="Select captures"><div className="filters compare-form">
      <label>Capture A <select value={left} onChange={e => setLeft(e.target.value)}><option value="">Select capture</option>{ready.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <button className="icon-button" aria-label="Swap captures" onClick={() => { setLeft(right); setRight(left); }}><ArrowDownUp size={19}/></button>
      <label>Capture B <select value={right} onChange={e => setRight(e.target.value)}><option value="">Select capture</option>{ready.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <button className="button primary" disabled={!left || !right || left === right || busy} onClick={() => void compare()}><GitCompareArrows size={16}/> {busy ? 'Comparing…' : 'Compare captures'}</button>
    </div></Panel>}
    {Boolean(error) && <Failure error={error}/>}
    {location.comparison && result.isPending && <Loading/>}
    {result.error && <Failure error={result.error}/>}
    {data && <>
      <Panel title="Traffic differences" subtitle={`${data.captureA.name} → ${data.captureB.name}`}>
        <Details rows={[[ 'Packet change', signed(data.delta.packets) ], [ 'Data volume change', signed(data.delta.bytes, bytes) ], [ 'Host change', signed(data.delta.hosts) ], [ 'Conversation change', signed(data.delta.flows) ], [ 'Finding change', signed(data.delta.findings) ]]}/>
        <div className="table-scroll"><table><thead><tr><th>Protocol</th><th>Capture A</th><th>Capture B</th><th>Packet change</th></tr></thead><tbody>
          {data.protocolChanges.map(p => <tr key={p.name}><td>{p.name}</td><td>{number(p.before)}</td><td>{number(p.after)}</td><td>{signed(p.delta)}</td></tr>)}
        </tbody></table></div>
        {data.notable.length > 0 && <ul className="notable">{data.notable.map(row => <li key={row}>{row}</li>)}</ul>}
      </Panel>
      <div className="even-split"><Panel title={`New hosts (${data.newHosts.total})`}><ul className="host-diff">{data.newHosts.items.map(host => <li key={host}>{host}</li>)}</ul><Pagination data={data.newHosts} onPage={setPage}/></Panel>
        <Panel title={`Missing hosts (${data.missingHosts.total})`}><ul className="host-diff">{data.missingHosts.items.map(host => <li key={host}>{host}</li>)}</ul><Pagination data={data.missingHosts} onPage={setPage}/></Panel></div>
    </>}
  </>;
}
