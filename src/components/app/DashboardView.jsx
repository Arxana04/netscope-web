import React from 'react';
import { 
  Activity, 
  AlertTriangle, 
  ShieldAlert, 
  Radio, 
  ArrowUpRight, 
  Layers, 
  TrendingUp, 
  Network,
  Clock,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

export default function DashboardView({ captureData, onNavigateTab, onSelectFinding }) {
  const data = captureData;

  const stats = [
    { label: 'Total Analyses', value: '14', change: '+3 today', changeType: 'neutral' },
    { label: 'Captures Processed', value: '1,480 pkts', sub: `${(data.total_bytes / 1024).toFixed(1)} KB analyzed`, changeType: 'positive' },
    { label: 'Suspicious Connections', value: '4 flagged', sub: 'C2 beaconing & sweeps', changeType: 'alert' },
    { label: 'Anomalies Identified', value: data.findings.length.toString(), sub: '3 High/Medium severity', changeType: 'alert' },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* Top Banner: Capture Overview Status */}
      <div className="glass-panel-elevated p-6 rounded-2xl border-[#A8FF00]/25 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-xl">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#A8FF00] animate-signal" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#A8FF00] font-semibold">
              ACTIVE FORENSIC PROFILE // AUDIT-GRADE HEURISTICS
            </span>
          </div>
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
            Network Intelligence Overview
          </h2>
          <p className="text-xs sm:text-sm text-[#89938D]">
            Inspecting capture <span className="text-white font-mono">{data.filename}</span> ({data.capture_duration_sec}s window, {data.host_count} hosts, {data.conversation_count} conversations).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigateTab('upload')}
            className="px-4 py-2.5 rounded-xl bg-[#050807] border border-white/10 hover:border-[#A8FF00]/30 text-xs font-mono uppercase text-[#D9DEE0] transition-colors"
          >
            Upload New Capture
          </button>
          <button
            onClick={() => onNavigateTab('reports')}
            className="px-4 py-2.5 rounded-xl bg-[#A8FF00] text-[#050807] hover:bg-[#b8ff26] text-xs font-semibold uppercase tracking-wider transition-colors glow-neon-sm"
          >
            Generate Report
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, idx) => (
          <div 
            key={idx}
            className="p-5 rounded-xl bg-[#0A100D] border border-white/[0.06] hover:border-[#A8FF00]/25 transition-colors relative overflow-hidden"
          >
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#89938D]">
              {s.label}
            </div>
            <div className="text-2xl font-bold font-heading text-white mt-2">
              {s.value}
            </div>
            <div className="text-xs text-[#89938D] mt-1 flex items-center justify-between">
              <span>{s.sub || s.change}</span>
              {s.changeType === 'alert' && (
                <span className="w-2 h-2 rounded-full bg-[#FF3366] animate-pulse" />
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Network Activity Visualisation (Temporal Timeline Chart) */}
      <div className="p-6 rounded-2xl glass-panel border-[#A8FF00]/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
          <div>
            <h3 className="font-heading font-bold text-lg text-white">Temporal Traffic Activity</h3>
            <p className="text-xs text-[#89938D]">Egress & Ingress Packet Rates over Capture Duration</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="flex items-center gap-1.5 text-[#89938D]">
              <span className="w-2 h-2 rounded-full bg-[#A8FF00]" />
              Baseline Volume
            </span>
            <span className="flex items-center gap-1.5 text-[#FF3366]">
              <span className="w-2 h-2 rounded-full bg-[#FF3366]" />
              MAD Spike (Robust Z &gt; 380)
            </span>
          </div>
        </div>

        {/* Timeline Bars */}
        <div className="pt-4 space-y-2">
          <div className="h-40 flex items-end gap-2 sm:gap-3 px-2 pt-6 pb-2 bg-[#050807]/70 rounded-xl border border-white/[0.04]">
            {data.timeline.map((point, pIdx) => {
              const maxBytes = 300000;
              const heightPercent = Math.max(12, Math.min(100, (point.bytes / maxBytes) * 100));
              return (
                <div key={pIdx} className="flex-1 flex flex-col items-center gap-2 group relative h-full justify-end">
                  {/* Tooltip */}
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-12 z-20 bg-[#0A100D] border border-[#A8FF00]/40 px-2.5 py-1 rounded text-[10px] font-mono whitespace-nowrap pointer-events-none shadow-lg">
                    <div className="text-white font-bold">{point.time}</div>
                    <div className="text-[#A8FF00]">{point.packets} pkts • {(point.bytes / 1024).toFixed(1)} KB</div>
                    {point.note && <div className="text-[#FF3366]">{point.note}</div>}
                  </div>

                  {/* Bar */}
                  <div 
                    style={{ height: `${heightPercent}%` }}
                    className={`w-full rounded-t transition-all ${
                      point.spike 
                        ? 'bg-[#FF3366] shadow-[0_0_15px_rgba(255,51,102,0.6)]' 
                        : 'bg-[#A8FF00]/40 hover:bg-[#A8FF00] group-hover:glow-neon-sm'
                    }`}
                  />

                  {/* X Axis Time */}
                  <span className="text-[9px] font-mono text-[#89938D] truncate">
                    {point.time.split(':').slice(1).join(':')}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] font-mono text-[#89938D] px-2">
            <span>Start: 00:00:06</span>
            <span>Duration: 278.9s (Air-Gapped Capture)</span>
            <span>End: 00:04:45</span>
          </div>
        </div>
      </div>

      {/* Two Column Grid: Recent Heuristic Investigations & Protocol Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Recent Investigations (Left 7 cols) */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-[#0A100D] border border-white/[0.06] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div>
              <h3 className="font-heading font-bold text-base text-white">Recent Investigations</h3>
              <p className="text-xs text-[#89938D]">Isolated anomalies ranked by heuristic severity</p>
            </div>
            <button
              onClick={() => onNavigateTab('investigations')}
              className="text-xs font-mono text-[#A8FF00] hover:underline flex items-center gap-1"
            >
              <span>View All ({data.findings.length})</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {data.findings.slice(0, 4).map((f) => (
              <div
                key={f.id}
                onClick={() => {
                  onSelectFinding(f);
                  onNavigateTab('investigations');
                }}
                className="p-3.5 rounded-xl bg-[#050807] border border-white/[0.04] hover:border-[#A8FF00]/40 transition-colors cursor-pointer group flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase font-bold tracking-wider ${
                      f.severity === 'high'
                        ? 'bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/30'
                        : f.severity === 'medium'
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        : 'bg-[#A8FF00]/15 text-[#A8FF00] border border-[#A8FF00]/30'
                    }`}>
                      {f.severity}
                    </span>
                    <span className="text-xs font-semibold text-white group-hover:text-[#A8FF00] transition-colors">
                      {f.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#89938D] line-clamp-2">
                    {f.why}
                  </p>
                </div>

                <div className="shrink-0 text-right font-mono text-[11px] text-[#89938D]">
                  <div className="text-white">{f.hosts[0]}</div>
                  <div className="text-[10px] text-[#70D900]">Confidence: {f.confidence}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Protocol Spectrum & Recent Activity (Right 5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Protocol Distribution */}
          <div className="p-6 rounded-2xl bg-[#0A100D] border border-white/[0.06] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <div>
                <h3 className="font-heading font-bold text-base text-white">Protocol Spectrum</h3>
                <p className="text-xs text-[#89938D]">L2 through L7 distribution</p>
              </div>
              <span className="text-xs font-mono text-[#A8FF00]">6 Protocols</span>
            </div>

            <div className="space-y-3">
              {data.protocols.map((proto) => (
                <div key={proto.name} className="space-y-1">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-[#D9DEE0]">{proto.name}</span>
                    <span className="text-[#89938D]">{proto.percentage}% ({proto.packets} pkts)</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div 
                      className={`h-full rounded-full ${
                        proto.category === 'cleartext' ? 'bg-amber-400' : 'bg-[#A8FF00]'
                      }`}
                      style={{ width: `${proto.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Engine Telemetry */}
          <div className="p-5 rounded-2xl glass-panel border-[#A8FF00]/15 space-y-3 text-xs font-mono">
            <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
              <span>CORE PIPELINE</span>
              <span className="text-[#A8FF00]">OPERATIONAL</span>
            </div>
            <div className="flex justify-between text-[#89938D]">
              <span>Zero-Dependency Dissector:</span>
              <span className="text-white">Active</span>
            </div>
            <div className="flex justify-between text-[#89938D]">
              <span>Parse Duration:</span>
              <span className="text-[#A8FF00]">0.002s (1,480 pkts)</span>
            </div>
            <div className="flex justify-between text-[#89938D]">
              <span>Content Security Policy:</span>
              <span className="text-white">default-src 'none'</span>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}

