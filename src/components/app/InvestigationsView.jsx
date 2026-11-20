import React, { useState } from 'react';
import { 
  AlertTriangle, 
  Search, 
  Filter, 
  ShieldAlert, 
  ArrowRight, 
  Clock, 
  Cpu, 
  Radio, 
  CheckCircle2, 
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileText
} from 'lucide-react';

export default function InvestigationsView({ captureData, selectedFinding, onGenerateReport }) {
  const data = captureData;
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFinding, setExpandedFinding] = useState(selectedFinding?.id || 'f-01');
  const [activeSubTab, setActiveSubTab] = useState('findings'); // 'findings' | 'conversations' | 'talkers' | 'protocols'

  const filteredFindings = data.findings.filter(f => {
    const matchesSev = filterSeverity === 'all' || f.severity === filterSeverity;
    const matchesSearch = f.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          f.why.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          f.hosts.some(h => h.includes(searchQuery));
    return matchesSev && matchesSearch;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#0A100D] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-2">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Forensic Evidence Dossier</span>
          </div>
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
            Forensic Findings & Anomaly Investigation
          </h2>
          <p className="text-xs sm:text-sm text-[#89938D]">
            Explainable mathematical proofs for capture <span className="text-white font-mono">{data.filename}</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onGenerateReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#A8FF00] text-[#050807] font-semibold text-xs font-mono uppercase tracking-wider glow-neon-sm hover:bg-[#b8ff26] transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export Findings Dossier</span>
          </button>
        </div>
      </div>

      {/* Packet Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
        <div className="p-3.5 rounded-xl bg-[#0A100D] border border-white/[0.06]">
          <div className="text-[10px] text-[#89938D]">TOTAL PACKETS</div>
          <div className="text-base font-bold text-white mt-1">{data.total_packets.toLocaleString()}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0A100D] border border-white/[0.06]">
          <div className="text-[10px] text-[#89938D]">TOTAL BYTES</div>
          <div className="text-base font-bold text-white mt-1">{(data.total_bytes / 1024).toFixed(1)} KB</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0A100D] border border-white/[0.06]">
          <div className="text-[10px] text-[#89938D]">CAPTURE DURATION</div>
          <div className="text-base font-bold text-white mt-1">{data.capture_duration_sec}s</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0A100D] border border-white/[0.06]">
          <div className="text-[10px] text-[#89938D]">UNIQUE HOSTS</div>
          <div className="text-base font-bold text-white mt-1">{data.host_count}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0A100D] border border-white/[0.06]">
          <div className="text-[10px] text-[#89938D]">CONVERSATIONS</div>
          <div className="text-base font-bold text-[#A8FF00] mt-1">{data.conversation_count}</div>
        </div>
      </div>

      {/* Sub Tabs: Findings vs Conversations vs Top Talkers vs Protocols */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-1 overflow-x-auto text-xs font-mono">
        <button
          onClick={() => setActiveSubTab('findings')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeSubTab === 'findings'
              ? 'bg-[#A8FF00]/15 text-[#A8FF00] font-semibold border border-[#A8FF00]/30'
              : 'text-[#89938D] hover:text-white'
          }`}
        >
          Anomaly Findings ({data.findings.length})
        </button>

        <button
          onClick={() => setActiveSubTab('conversations')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeSubTab === 'conversations'
              ? 'bg-[#A8FF00]/15 text-[#A8FF00] font-semibold border border-[#A8FF00]/30'
              : 'text-[#89938D] hover:text-white'
          }`}
        >
          Connection Flows ({data.conversations.length})
        </button>

        <button
          onClick={() => setActiveSubTab('talkers')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeSubTab === 'talkers'
              ? 'bg-[#A8FF00]/15 text-[#A8FF00] font-semibold border border-[#A8FF00]/30'
              : 'text-[#89938D] hover:text-white'
          }`}
        >
          Host Dossiers & Talkers ({data.top_talkers.length})
        </button>

        <button
          onClick={() => setActiveSubTab('protocols')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeSubTab === 'protocols'
              ? 'bg-[#A8FF00]/15 text-[#A8FF00] font-semibold border border-[#A8FF00]/30'
              : 'text-[#89938D] hover:text-white'
          }`}
        >
          Protocol Distribution
        </button>
      </div>

      {/* SubTab 1: Anomaly Findings */}
      {activeSubTab === 'findings' && (
        <div className="space-y-6">
          
          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-3 text-[#89938D]" />
              <input
                type="text"
                placeholder="Search IPs, ports, evidence..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#0A100D] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-[#A8FF00]"
              />
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto text-xs font-mono">
              <span className="text-[#89938D] text-[11px]">Severity:</span>
              {['all', 'high', 'medium', 'info'].map((sev) => (
                <button
                  key={sev}
                  onClick={() => setFilterSeverity(sev)}
                  className={`px-3 py-1 rounded-md uppercase text-[10px] transition-all ${
                    filterSeverity === sev
                      ? 'bg-[#A8FF00] text-[#050807] font-bold'
                      : 'bg-white/[0.04] text-[#89938D] hover:text-white'
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          {/* Findings Cards List */}
          <div className="space-y-4">
            {filteredFindings.map((finding) => {
              const isExpanded = expandedFinding === finding.id;
              return (
                <div
                  key={finding.id}
                  className={`p-6 rounded-2xl transition-all border ${
                    finding.severity === 'high'
                      ? 'bg-[#0A100D] border-[#FF3366]/40 shadow-[0_0_20px_rgba(255,51,102,0.08)]'
                      : 'bg-[#0A100D] border-white/[0.08] hover:border-[#A8FF00]/30'
                  }`}
                >
                  {/* Card Header */}
                  <div 
                    onClick={() => setExpandedFinding(isExpanded ? null : finding.id)}
                    className="flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className={`px-2.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold tracking-wider ${
                          finding.severity === 'high'
                            ? 'bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/30'
                            : finding.severity === 'medium'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : 'bg-[#A8FF00]/15 text-[#A8FF00] border border-[#A8FF00]/30'
                        }`}>
                          {finding.severity}
                        </span>

                        <span className="text-base font-bold font-heading text-white">
                          {finding.title}
                        </span>
                      </div>

                      <div className="text-xs text-[#89938D] font-mono flex items-center gap-3 pt-1">
                        <span>Hosts: {finding.hosts.join(', ') || 'Global Capture'}</span>
                        <span>•</span>
                        <span className="text-[#70D900]">Confidence: {finding.confidence}</span>
                      </div>
                    </div>

                    <div className="p-1 rounded text-[#89938D]">
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </div>
                  </div>

                  {/* Summary Snippet */}
                  <p className="text-xs text-[#D9DEE0] mt-3 leading-relaxed">
                    {finding.why}
                  </p>

                  {/* Expanded Forensic Evidence & Proof */}
                  {isExpanded && (
                    <div className="mt-5 pt-5 border-t border-white/[0.06] space-y-4 font-mono text-xs animate-in fade-in">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-xl bg-[#050807] border border-white/[0.06] space-y-1">
                          <div className="text-[10px] text-[#A8FF00] font-bold">INDICATOR OF COMPROMISE (IOC)</div>
                          <div className="text-white text-xs">{finding.ioc}</div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#050807] border border-white/[0.06] space-y-1">
                          <div className="text-[10px] text-amber-400 font-bold">SECURITY RISK</div>
                          <div className="text-white text-xs">{finding.risk}</div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#050807] border border-[#A8FF00]/20 space-y-1">
                        <div className="text-[10px] text-[#A8FF00] font-bold">RECOMMENDED REMEDIATION</div>
                        <div className="text-[#D9DEE0] text-xs leading-relaxed">{finding.mitigation}</div>
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* SubTab 2: Connection Details & Conversations */}
      {activeSubTab === 'conversations' && (
        <div className="rounded-2xl bg-[#0A100D] border border-white/[0.08] overflow-hidden">
          <div className="p-4 border-b border-white/[0.06] flex items-center justify-between">
            <div>
              <h3 className="font-heading font-bold text-white text-base">Reconstructed Communication Conversations</h3>
              <p className="text-xs text-[#89938D]">Bidirectional flow conversations isolated from wire packets</p>
            </div>
            <span className="text-xs font-mono text-[#A8FF00]">{data.conversations.length} Active Pairs</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#050807] text-[#89938D] border-b border-white/[0.06]">
                <tr>
                  <th className="p-3.5">ENDPOINT A</th>
                  <th className="p-3.5">ENDPOINT B</th>
                  <th className="p-3.5">PACKETS</th>
                  <th className="p-3.5">BYTE VOLUME</th>
                  <th className="p-3.5">PROTOCOLS</th>
                  <th className="p-3.5">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {data.conversations.map((c, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="p-3.5 text-white">{c.ip_a}</td>
                    <td className="p-3.5 text-white">{c.ip_b}</td>
                    <td className="p-3.5 text-[#D9DEE0]">{c.packets} pkts</td>
                    <td className="p-3.5 text-[#D9DEE0]">{(c.bytes / 1024).toFixed(1)} KB</td>
                    <td className="p-3.5 text-[#70D900]">{c.protocols}</td>
                    <td className="p-3.5">
                      {c.suspicious ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/30">
                          {c.note}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-white/[0.04] text-[#89938D]">
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SubTab 3: Top Talkers & Host Dossiers */}
      {activeSubTab === 'talkers' && (
        <div className="rounded-2xl bg-[#0A100D] border border-white/[0.08] overflow-hidden">
          <div className="p-4 border-b border-white/[0.06]">
            <h3 className="font-heading font-bold text-white text-base">Ranked Network Talkers</h3>
            <p className="text-xs text-[#89938D]">Hosts aggregated by byte volume, DNS associations, and risk flags</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#050807] text-[#89938D] border-b border-white/[0.06]">
                <tr>
                  <th className="p-3.5">HOST IP ADDRESS</th>
                  <th className="p-3.5">RESOLVED HOSTNAME</th>
                  <th className="p-3.5">ROLE / CLASSIFICATION</th>
                  <th className="p-3.5">PACKETS</th>
                  <th className="p-3.5">BYTES TRANSFERRED</th>
                  <th className="p-3.5">THREAT STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {data.top_talkers.map((t, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="p-3.5 text-white font-bold">{t.ip}</td>
                    <td className="p-3.5 text-[#A8FF00]">{t.dns}</td>
                    <td className="p-3.5 text-[#89938D]">{t.role}</td>
                    <td className="p-3.5 text-[#D9DEE0]">{t.packets}</td>
                    <td className="p-3.5 text-white">{(t.bytes / 1024).toFixed(1)} KB</td>
                    <td className="p-3.5">
                      {t.anomalous ? (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/30">
                          Anomalous
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-[#70D900]/10 text-[#70D900] border border-[#70D900]/20">
                          Benign
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SubTab 4: Protocol Breakdown */}
      {activeSubTab === 'protocols' && (
        <div className="p-6 rounded-2xl bg-[#0A100D] border border-white/[0.08] space-y-6">
          <div className="border-b border-white/[0.06] pb-4">
            <h3 className="font-heading font-bold text-white text-base">Wire Protocol Dissection Breakdown</h3>
            <p className="text-xs text-[#89938D]">Packets dissected across transport and application layers</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.protocols.map((p) => (
              <div key={p.name} className="p-4 rounded-xl bg-[#050807] border border-white/[0.06] space-y-2">
                <div className="flex justify-between items-center text-xs font-mono">
                  <span className="text-white font-bold text-sm">{p.name}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] uppercase ${
                    p.category === 'cleartext' ? 'bg-amber-500/20 text-amber-400' : 'bg-[#A8FF00]/15 text-[#A8FF00]'
                  }`}>
                    {p.category}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <div 
                    className={`h-full rounded-full ${p.category === 'cleartext' ? 'bg-amber-400' : 'bg-[#A8FF00]'}`}
                    style={{ width: `${p.percentage}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-mono text-[#89938D]">
                  <span>{p.packets} packets</span>
                  <span>{(p.bytes / 1024).toFixed(1)} KB ({p.percentage}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}

