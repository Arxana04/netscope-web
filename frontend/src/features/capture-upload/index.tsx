import { FileUp, FlaskConical, LoaderCircle, UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Capture, Metadata } from '@netscope/shared';
import { api, capPath, useData } from '../../api';
import { Details, Dialog, Empty, Failure, Loading } from '../../components/ui';
import { bytes, dayTime } from '../../format';

export function UploadDialog({ close, accept, maxMb }: { close: () => void; accept: (capture: Capture) => void; maxMb: number }) {
  const [file, setFile] = useState<File>();
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const input = useRef<HTMLInputElement>(null);
  const choose = (value?: File) => {
    if (busy || !value) return;
    if (value.size > maxMb * 1024 ** 2) { setError(new Error(`Maximum file size is ${maxMb} MB.`)); return; }
    setFile(value);
    setError(undefined);
  };
  async function upload(sample = false) {
    if (!sample && !file) return;
    setBusy(true);
    setError(undefined);
    try {
      const body = new FormData();
      if (file) body.append('file', file);
      accept(await api<Capture>(sample ? '/captures/sample' : '/captures', { method: 'POST', body: sample ? undefined : body }));
    } catch (error) { setError(error); }
    finally { setBusy(false); }
  }
  return <Dialog title="Upload capture" close={() => { if (!busy) close(); }}>
    <p className="dialog-note">Analyze a PCAP or PCAPNG file on this machine.</p>
    <div className={`dropzone ${drag ? 'dragging' : ''}`} onDragOver={event => { event.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)} onDrop={event => { event.preventDefault(); setDrag(false); choose(event.dataTransfer.files[0]); }}>
      <UploadCloud size={30}/><b>{file?.name ?? 'Drop your capture file here'}</b>
      <span>{file ? bytes(file.size) : `PCAP or PCAPNG · Up to ${maxMb} MB`}</span>
      <input ref={input} type="file" hidden onChange={event => choose(event.target.files?.[0])}/>
      <button className="button neutral small" disabled={busy} onClick={() => input.current?.click()}>{file ? 'Change file' : 'Browse files'}</button>
    </div>
    {Boolean(error) && <Failure error={error}/>}
    <footer className="dialog-actions"><button className="button neutral" disabled={busy} onClick={() => void upload(true)}><FlaskConical size={16}/> Load sample</button>
      <button className="button primary" disabled={!file || busy} onClick={() => void upload()}>{busy ? <LoaderCircle size={16} className="spin"/> : <FileUp size={16}/>} Analyze capture</button></footer>
  </Dialog>;
}
type TimedMetadata = Metadata & { first: number | null; last: number | null };
export function MetadataDialog({ close, capture }: { close: () => void; capture: Capture }) {
  const query = useData<TimedMetadata>(capPath(capture.id, 'metadata'), { enabled: capture.status === 'ready' });
  const data = query.data;
  return <Dialog title="Capture metadata" close={close}>
    <Details rows={[[ 'File', capture.name ], [ 'Format', capture.format.toUpperCase() ], [ 'File size', bytes(capture.size) ], [ 'Status', capture.status ]]}/>
    {query.error && <Failure error={query.error}/>}
    {capture.status === 'ready' && query.isPending && <Loading/>}
    {data && <>
      <Details rows={[[ 'Byte order', data.endian.join(', ') ], [ 'Version', data.version.join(', ') ], [ 'First packet', dayTime(data.first) ],
        [ 'Last packet', dayTime(data.last) ], [ 'Captured bytes', bytes(data.capturedBytes) ], [ 'Untimestamped packets', data.packetsWithoutTimestamp ],
        [ 'Undecoded packets', data.unsupportedPackets ], [ 'Unknown options', data.unknownOptions ]]}/>
      <h3>Interfaces</h3>{data.interfaces.map(i => <div className="meta-interface" key={`${i.section}/${i.id}`}><b>{i.name ?? `Interface ${i.id}`}</b>
        <Details rows={[[ 'Section', i.section ], [ 'Link type', i.linkType === 1 ? 'Ethernet (1)' : i.linkType ], [ 'Snapshot length', i.snaplen || 'Unlimited' ],
          [ 'Timestamp resolution', `${i.resolution} s` ], [ 'Timestamp offset', `${i.timestampOffset} s` ], [ 'Description', i.description ], [ 'Comments', i.comments.join(' · ') || '—' ]]}/></div>)}
      {data.comments.length > 0 && <><h3>Capture comments</h3>{data.comments.map((comment, i) => <p key={i} className="break">{comment}</p>)}</>}
    </>}
  </Dialog>;
}
export function Progress({ capture }: { capture: Capture }) {
  if (capture.status === 'failed') return <Empty title="Capture could not be analyzed" detail={capture.error ?? 'The local analysis worker stopped.'}/>;
  return <section className="panel progress-panel"><Loading label={capture.stage}/><progress max="100" value={capture.progress}/><span>{capture.progress}%</span></section>;
}
