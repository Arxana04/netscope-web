import { ArrowDownToLine, Braces, FileCode2, FileText, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { Overview } from '@netscope/shared';
import { capPath, download, post } from '../../api';
import { Details, Failure, Panel, ViewHeader } from '../../components/ui';
import { bytes, dayTime, number } from '../../format';

export function Reports({ data }: { data: Overview }) {
  const [busy, setBusy] = useState<'html' | 'json'>();
  const [done, setDone] = useState('');
  const [error, setError] = useState<unknown>();
  async function exportReport(type: 'html' | 'json') {
    setBusy(type); setError(undefined); setDone('');
    try {
      if (type === 'html') {
        const report = await post<{ id: string }>(capPath(data.capture.id, 'reports'), {});
        await download(`/reports/${report.id}/download`, 'netscope-report.html');
      } else await download(capPath(data.capture.id, 'export.json'), 'netscope-analysis.json');
      setDone(type === 'html' ? 'HTML report downloaded.' : 'JSON analysis downloaded.');
    } catch (e) { setError(e); }
    finally { setBusy(undefined); }
  }
  return <>
    <ViewHeader title="Reports" detail="Export the current capture’s measured activity and supporting evidence."/>
    {Boolean(error) && <Failure error={error}/>}
    {done && <div className="inline-state report-done" role="status"><ShieldCheck size={18}/>{done}</div>}
    <div className="even-split report-cards">
      <Panel title="Interactive HTML report" action={<span className="metric-icon cyan"><FileCode2 size={19}/></span>}>
        <p className="panel-copy">Open the capture summary, traffic timeline, host rankings, and filterable findings in any browser. The report works offline.</p>
        <button className="button primary report-button" disabled={Boolean(busy)} onClick={() => void exportReport('html')}><ArrowDownToLine size={16}/>{busy === 'html' ? 'Generating…' : 'Download HTML'}</button>
      </Panel>
      <Panel title="Structured JSON export" action={<span className="metric-icon violet"><Braces size={19}/></span>}>
        <p className="panel-copy">Download analysis metadata, hosts, conversations, protocol records, timeline buckets, and findings as structured data.</p>
        <button className="button neutral report-button" disabled={Boolean(busy)} onClick={() => void exportReport('json')}><ArrowDownToLine size={16}/>{busy === 'json' ? 'Preparing…' : 'Download JSON'}</button>
      </Panel>
    </div>
    <Panel title="Capture included" action={<FileText size={19}/>}>
      <Details rows={[[ 'Capture', data.capture.name ], [ 'Capture size', bytes(data.capture.size) ], [ 'First packet', dayTime(data.stats.first) ],
        [ 'Packets', number(data.stats.packets) ], [ 'Hosts', number(data.stats.hosts) ], [ 'Findings', number(data.stats.findings) ]]}/>
    </Panel>
    <p className="section-note"><ShieldCheck size={16}/> Exports contain metadata and evidence references. Original packet payloads stay in the local capture file.</p>
  </>;
}
