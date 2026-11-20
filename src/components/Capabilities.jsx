import React, { useState, useRef, useEffect } from 'react';
import {
  Activity,
  Layers,
  AlertTriangle,
  Search,
  Network,
  FileText,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Terminal,
  ArrowRight,
  TrendingUp,
  Cpu,
  Radio,
  Zap,
  BarChart3
} from 'lucide-react';

export default function Capabilities({ onExploreInApp }) {
  const [activeTab, setActiveTab] = useState(0);
  const [displayTab, setDisplayTab] = useState(0);
  const [transitionPhase, setTransitionPhase] = useState('active'); // 'active' | 'exit' | 'enter'
  const [hoveredNode, setHoveredNode] = useState(null);
  const timeoutRef = useRef(null);

  const capabilities = [
    {
      id: 'traffic-analysis',
      title: 'Network Traffic Analysis',
      tagline: 'Inspect packet captures and understand network behaviour.',
      status: 'operational',
      icon: Activity,
      description: 'Zero-copy streaming reader parses microsecond & nanosecond timestamps across classic .pcap and modern .pcapng files. Reconstructs bidirectional flows and conversations without payload retention.',
      metrics: [
        { label: 'Throughput', value: '450k pkts/sec' },
        { label: 'Memory Footprint', value: '< 64MB bounded' },
        { label: 'Dissection', value: 'L2 through L7' },
      ],
      previewType: 'traffic',
    },
    {
      id: 'protocol-intelligence',
      title: 'Protocol Intelligence',
      tagline: 'Examine protocol distributions, communication patterns and packet metadata.',
      status: 'operational',
      icon: Layers,
      description: 'Deterministic dissection across Ethernet II, 802.1Q VLAN, IPv4/IPv6, TCP, UDP, ICMP, ARP, DNS queries, HTTP headers, and TLS Server Name Indication (SNI) handshakes.',
      metrics: [
        { label: 'Encrypted SNI', value: 'Extracted' },
        { label: 'Cleartext Flag', value: 'Automated' },
        { label: 'L7 Dissectors', value: 'DNS, TLS, HTTP' },
      ],
      previewType: 'protocols',
    },
    {
      id: 'anomaly-detection',
      title: 'Anomaly Detection',
      tagline: 'Identify unusual traffic patterns and suspicious network behaviour.',
      status: 'operational',
      icon: AlertTriangle,
      description: 'Audit-grade mathematical heuristics: Median Absolute Deviation (MAD) for traffic bursts, Coefficient of Variation (CV) for periodic beaconing, and Shannon Entropy for DNS exfiltration.',
      metrics: [
        { label: 'Heuristics Math', value: 'MAD, CV, Entropy' },
        { label: 'Blackbox ML', value: '0% (Explainable)' },
        { label: 'False Positive Target', value: '< 0.05' },
      ],
      previewType: 'anomalies',
    },
    {
      id: 'ip-investigation',
      title: 'IP Investigation',
      tagline: 'Investigate source and destination addresses and their associated activity.',
      status: 'operational',
      icon: Search,
      description: 'Inspect individual hosts, identify internal vs external endpoints, evaluate port sweep patterns, monitor bytes in/out, and associate DNS hostname lookups with raw IP flows.',
      metrics: [
        { label: 'Top Talkers', value: 'Ranked by vol' },
        { label: 'Port Mapping', value: 'SYN-ACK delta' },
        { label: 'Subnet Grouping', value: 'CIDR tagged' },
      ],
      previewType: 'ip',
    },
    {
      id: 'network-visualisation',
      title: 'Network Visualisation',
      tagline: 'Explore connections, devices and traffic relationships through interactive network maps.',
      status: 'operational',
      icon: Network,
      description: 'Force-directed topology graphs that reveal conversational clusters, gateway bottlenecks, lateral movement corridors, and isolated anomalous endpoints with interactive zoom & pan.',
      metrics: [
        { label: 'Graph Model', value: 'Force-Directed' },
        { label: 'Topology', value: 'Host-to-Host' },
        { label: 'GPU Acceleration', value: 'WebGL/Canvas' },
      ],
      previewType: 'visual',
    },
    {
      id: 'investigation-reports',
      title: 'Investigation Reports',
      tagline: 'Turn technical findings into understandable investigation reports.',
      status: 'operational',
      icon: FileText,
      description: 'Synthesize audit-ready reports combining executive summaries, IOC tables, mathematical proof citations, and clear remediation steps. Exportable as self-contained HTML, Markdown, or JSON.',
      metrics: [
        { label: 'CSP Strictness', value: "default-src 'none'" },
        { label: 'Export Formats', value: 'HTML / MD / JSON' },
        { label: 'Air-Gapped Delivery', value: 'Zero CDN calls' },
      ],
      previewType: 'reports',
    },
  ];

  const handleSelectTab = (index) => {
    if (index === activeTab) return;

    // Tab selector immediately highlights for responsive tactile feel
    setActiveTab(index);

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Phase 1: Smoothly blur and fade out the graph workspace
    setTransitionPhase('exit');

    // Phase 2: After exit transition, update content and transition in
    timeoutRef.current = setTimeout(() => {
      setDisplayTab(index);
      setTransitionPhase('enter');

      // Trigger active transition in next animation tick
      timeoutRef.current = setTimeout(() => {
        setTransitionPhase('active');
      }, 25);
    }, 160);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const current = capabilities[displayTab];

  return (
    <section id="capabilities" className="py-24 relative overflow-hidden bg-[#0A100D]/40 border-y border-[#A8FF00]/10">
      {/* Background accents */}
      <div className="absolute top-1/2 left-0 w-96 h-96 bg-[#A8FF00]/[0.02] rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-80 h-80 bg-[#70D900]/[0.02] rounded-full blur-[100px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#050807] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-4">
            <Cpu className="w-3 h-3" />
            <span>Forensic Capabilities</span>
          </div>
          <h2 className="font-heading font-extrabold text-3xl sm:text-5xl text-white tracking-tight">
            Engineered for forensic precision.
          </h2>
          <p className="mt-4 text-base text-[#89938D]">
            Inspect wire traffic at wire speed. netScope combines standard-library dissection with deterministic mathematics to isolate threats without hallucination.
          </p>
        </div>

        {/* Interactive Capability Grid / Tab System */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* Capabilities Selector (Left) */}
          <div className="lg:col-span-5 space-y-3">
            {capabilities.map((cap, index) => {
              const Icon = cap.icon;
              const isSelected = activeTab === index;
              return (
                <button
                  key={cap.id}
                  onClick={() => handleSelectTab(index)}
                  className={`w-full text-left p-4 rounded-xl transition-all duration-200 border flex items-start gap-4 ${isSelected
                      ? 'bg-[#0A100D] border-[#A8FF00]/50 shadow-[0_0_20px_rgba(168,255,0,0.12)] scale-[1.01]'
                      : 'bg-[#050807]/60 border-white/[0.04] hover:border-white/10 hover:bg-[#0A100D]/40'
                    }`}
                >
                  <div className={`p-2.5 rounded-lg shrink-0 mt-0.5 transition-colors duration-200 ${isSelected ? 'bg-[#A8FF00]/15 text-[#A8FF00]' : 'bg-white/[0.03] text-[#89938D]'
                    }`}>
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-semibold tracking-tight transition-colors duration-200 ${isSelected ? 'text-white' : 'text-[#D9DEE0]'}`}>
                        {cap.title}
                      </span>
                      {cap.status === 'operational' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-medium tracking-wide uppercase bg-[#A8FF00]/10 text-[#A8FF00] border border-[#A8FF00]/25">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>Operational</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-medium tracking-wide uppercase bg-amber-500/10 text-amber-400 border border-amber-500/25">
                          <Clock className="w-2.5 h-2.5" />
                          <span>Roadmap</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#89938D] mt-1 line-clamp-1">
                      {cap.tagline}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Inspection Workspace (Right) */}
          <div className="lg:col-span-7">
            <div className="glass-panel-elevated rounded-2xl p-6 sm:p-8 relative overflow-hidden border-[#A8FF00]/25 shadow-2xl">

              {/* Dynamic Workspace Container with Smooth Blur & Fade Transition */}
              <div
                className={`blur-fade-container ${transitionPhase === 'exit'
                    ? 'blur-fade-exit'
                    : transitionPhase === 'enter'
                      ? 'blur-fade-enter'
                      : 'blur-fade-active'
                  }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-6 border-b border-white/[0.06]">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#A8FF00]">
                      CAPABILITY 0{displayTab + 1} // INSPECTION CONSOLE
                    </div>
                    <h3 className="text-2xl font-bold font-heading text-white mt-1">
                      {current.title}
                    </h3>
                  </div>

                  <button
                    onClick={onExploreInApp}
                    className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#A8FF00]/10 hover:bg-[#A8FF00]/20 text-[#A8FF00] border border-[#A8FF00]/30 text-xs font-mono uppercase transition-colors"
                  >
                    <span>Launch in App</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Description */}
                <p className="mt-4 text-sm text-[#D9DEE0] leading-relaxed">
                  {current.description}
                </p>

                {/* Interactive Telemetry / Preview Canvas with Stable Height */}
                <div className="mt-6 rounded-xl bg-[#050807] border border-[#A8FF00]/20 p-5 font-mono text-xs min-h-[285px] flex flex-col justify-between relative overflow-hidden">

                  {/* Subtle Scanline Overlay */}
                  <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#A8FF00]/25 to-transparent pointer-events-none animate-cyber-scan" />

                  {/* TAB 0: Network Traffic Analysis (Streaming Throughput & Live Stream) */}
                  {displayTab === 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
                        <div className="flex items-center gap-2">
                          <Activity className="w-3.5 h-3.5 text-[#A8FF00]" />
                          <span>STREAMING DECODER (pcap_reader.py)</span>
                        </div>
                        <span className="text-[#A8FF00] flex items-center gap-1.5 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#A8FF00] animate-ping" />
                          450k pkts/sec
                        </span>
                      </div>

                      {/* Real-time Throughput Waveform Graph */}
                      <div className="relative h-14 bg-[#0A100D]/80 rounded-lg p-2 border border-white/[0.04] overflow-hidden flex flex-col justify-between">
                        <div className="flex justify-between text-[10px] text-[#89938D]">
                          <span>PACKET THROUGHPUT WAVEFORM</span>
                          <span className="text-white font-mono">64MB BOUNDED STREAM</span>
                        </div>
                        <svg className="w-full h-8 overflow-visible" viewBox="0 0 400 32" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="waveGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#A8FF00" stopOpacity="0.35" />
                              <stop offset="100%" stopColor="#A8FF00" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M 0,22 Q 25,18 50,20 T 100,12 T 150,18 T 200,8 T 250,15 T 300,5 T 350,14 L 400,10 L 400,32 L 0,32 Z"
                            fill="url(#waveGradient)"
                          />
                          <path
                            d="M 0,22 Q 25,18 50,20 T 100,12 T 150,18 T 200,8 T 250,15 T 300,5 T 350,14 L 400,10"
                            fill="none"
                            stroke="#A8FF00"
                            strokeWidth="1.5"
                          />
                          <circle cx="300" cy="5" r="2.5" fill="#A8FF00" className="animate-ping" />
                          <circle cx="300" cy="5" r="2" fill="#FFFFFF" />
                        </svg>
                      </div>

                      {/* Packet Log Feed */}
                      <div className="space-y-1.5 text-[11px] text-[#89938D]">
                        <div className="text-[#D9DEE0] flex justify-between">
                          <span className="text-[#A8FF00]">[0001]</span>
                          <span>00:00:06.322</span>
                          <span className="text-white">192.168.1.10:44321 → 198.51.100.20:443</span>
                          <span className="text-[#70D900]">[TLS Client Hello (SNI: api.internal)]</span>
                        </div>
                        <div className="text-[#D9DEE0] flex justify-between">
                          <span className="text-[#A8FF00]">[0002]</span>
                          <span>00:00:06.345</span>
                          <span className="text-white">198.51.100.20:443 → 192.168.1.10:44321</span>
                          <span className="text-[#70D900]">[TLS Server Hello, Certificate]</span>
                        </div>
                        <div className="text-[#D9DEE0] flex justify-between text-amber-400">
                          <span className="text-[#FF3366]">[0042]</span>
                          <span>00:00:40.100</span>
                          <span>192.168.1.55:51234 → 192.168.1.10:22</span>
                          <span className="text-amber-400">[TCP SYN, Seq=128471, Win=1024, No ACK]</span>
                        </div>
                        <div className="text-[#D9DEE0] flex justify-between text-amber-400">
                          <span className="text-[#FF3366]">[0043]</span>
                          <span>00:00:40.850</span>
                          <span>192.168.1.55:51235 → 192.168.1.10:23</span>
                          <span className="text-amber-400">[TCP SYN, Seq=128472, Win=1024, No ACK]</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 1: Protocol Intelligence (Protocol Spectrum Graph) */}
                  {displayTab === 1 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
                        <div className="flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 text-[#A8FF00]" />
                          <span>PROTOCOL SPECTRUM (L2-L7)</span>
                        </div>
                        <span className="text-[#A8FF00]">1,480 PACKETS AUDITED</span>
                      </div>

                      {/* Multi-segment Spectrum Bar */}
                      <div className="space-y-1.5">
                        <div className="w-full h-3 rounded-full bg-white/10 overflow-hidden flex">
                          <div className="h-full bg-[#A8FF00] transition-all duration-500" style={{ width: '64.1%' }} title="TLS 64.1%" />
                          <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: '9.7%' }} title="HTTP 9.7%" />
                          <div className="h-full bg-[#70D900] transition-all duration-500" style={{ width: '8.2%' }} title="DNS 8.2%" />
                          <div className="h-full bg-cyan-400 transition-all duration-500" style={{ width: '11.4%' }} title="TCP 11.4%" />
                          <div className="h-full bg-purple-400 transition-all duration-500" style={{ width: '6.6%' }} title="Other 6.6%" />
                        </div>
                        <div className="flex justify-between text-[10px] font-mono text-[#89938D]">
                          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#A8FF00]" />TLS (64%)</span>
                          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" />HTTP (10%)</span>
                          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#70D900]" />DNS (8%)</span>
                          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />TCP/ARP (18%)</span>
                        </div>
                      </div>

                      {/* Detailed Breakdown Bars */}
                      <div className="space-y-2 pt-1">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-white">TLS / HTTPS (Encrypted Wire)</span>
                            <span className="text-[#A8FF00]">64.1% (948 pkts • 483 KB)</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-[#A8FF00]" style={{ width: '64.1%' }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-white">HTTP (Cleartext Flow)</span>
                            <span className="text-amber-400">9.7% (144 pkts • 28 KB)</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-amber-400" style={{ width: '9.7%' }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-white">DNS (Unencrypted Port 53)</span>
                            <span className="text-[#70D900]">8.2% (122 pkts • 12 KB)</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-[#70D900]" style={{ width: '8.2%' }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: Anomaly Detection (MAD Heuristics & Anomaly Spike Graph) */}
                  {displayTab === 2 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#FF3366]" />
                          <span>DETERMINISTIC HEURISTIC PROOF</span>
                        </div>
                        <span className="text-[#FF3366] font-bold">SEVERITY: HIGH</span>
                      </div>

                      {/* Mathematical Spike SVG Graph */}
                      <div className="relative h-20 bg-[#0A100D] rounded-lg p-2.5 border border-[#FF3366]/20 overflow-hidden">
                        <div className="flex justify-between text-[10px] text-[#89938D] mb-1">
                          <span>MEDIAN ABSOLUTE DEVIATION (MAD)</span>
                          <span className="text-[#FF3366] font-mono font-bold">ROBUST Z-SCORE: 1307.6</span>
                        </div>
                        <svg className="w-full h-10 overflow-visible" viewBox="0 0 400 40" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="spikeGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#FF3366" stopOpacity="0.4" />
                              <stop offset="100%" stopColor="#FF3366" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>
                          <line x1="0" y1="26" x2="400" y2="26" stroke="#F59E0B" strokeDasharray="3 3" strokeWidth="1" opacity="0.6" />
                          <text x="290" y="22" fill="#F59E0B" fontSize="8" fontFamily="monospace">MAD 3.0σ Threshold</text>
                          <path
                            d="M 0,34 L 80,33 L 140,34 L 180,32 L 210,33 L 230,34 L 250,4 L 270,33 L 320,34 L 400,34 L 400,40 L 0,40 Z"
                            fill="url(#spikeGrad)"
                          />
                          <path
                            d="M 0,34 L 80,33 L 140,34 L 180,32 L 210,33 L 230,34 L 250,4 L 270,33 L 320,34 L 400,34"
                            fill="none"
                            stroke="#FF3366"
                            strokeWidth="2"
                          />
                          <circle cx="250" cy="4" r="3" fill="#FF3366" className="animate-ping" />
                          <circle cx="250" cy="4" r="2.5" fill="#FFFFFF" />
                        </svg>
                      </div>

                      {/* Mathematical heuristic findings */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded bg-[#FF3366]/10 border border-[#FF3366]/30 text-white">
                          <div className="font-bold text-[#FF3366] flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="truncate">MAD TRAFFIC BURST</span>
                          </div>
                          <p className="text-[10px] text-[#D9DEE0] mt-0.5">
                            290.8 KB in 1.0s window. Baseline: 1.8 KB.
                          </p>
                        </div>
                        <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-white">
                          <div className="font-bold text-amber-400 flex items-center gap-1">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span className="truncate">CV BEACONING REGULARITY</span>
                          </div>
                          <p className="text-[10px] text-[#D9DEE0] mt-0.5">
                            30.0s interval heartbeat (CV: 0.011 &lt; 0.2).
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: IP Investigation (Host Dossier & DNS Entropy Graph) */}
                  {displayTab === 3 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
                        <div className="flex items-center gap-2">
                          <Search className="w-3.5 h-3.5 text-[#A8FF00]" />
                          <span>HOST DOSSIER: 192.168.1.99</span>
                        </div>
                        <span className="text-amber-400 font-semibold">DNS TUNNEL SUSPECT</span>
                      </div>

                      {/* Shannon Entropy Spectrum Visual Bar */}
                      <div className="p-2.5 rounded-lg bg-[#0A100D] border border-amber-500/25 space-y-1.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#89938D]">SHANNON ENTROPY DISTRIBUTION</span>
                          <span className="text-amber-400 font-mono font-bold">4.82 bits/char (High Risk)</span>
                        </div>
                        <div className="relative w-full h-3 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-[#A8FF00] via-amber-400 to-[#FF3366]" style={{ width: '80%' }} />
                          <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-white shadow" title="Normal Threshold: 3.0 bits" />
                        </div>
                        <div className="flex justify-between text-[9px] font-mono text-[#89938D]">
                          <span>0.0 (Uniform)</span>
                          <span className="text-white">Normal Baseline &lt; 3.0</span>
                          <span className="text-[#FF3366]">6.0 (Random/DGA)</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs text-[#89938D]">
                        <div className="flex justify-between text-[11px]">
                          <span>Role: Internal Finance Workstation</span>
                          <span className="text-white font-mono">31 Active Flows</span>
                        </div>
                        <div className="p-2 rounded bg-white/[0.03] text-[10px] text-[#A8FF00] break-all border border-white/[0.04]">
                          <span className="text-[#89938D]">Exfiltration query: </span>
                          pine9nnovjarji8qlhbiawpublqdi07he42x6g26oc7t3bd4.example.com
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: Network Visualisation (Interactive Animated Force-Directed Topology Graph) */}
                  {displayTab === 4 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
                        <div className="flex items-center gap-2">
                          <Network className="w-3.5 h-3.5 text-[#A8FF00]" />
                          <span>TOPOLOGY GRAPH (FORCE-DIRECTED)</span>
                        </div>
                        <span className="text-[#A8FF00]">8 NODES • 12 CONVERSATIONS</span>
                      </div>

                      {/* Interactive SVG Topology Graph */}
                      <div className="relative h-36 bg-[#050807] rounded-lg border border-[#A8FF00]/20 overflow-hidden flex items-center justify-center">
                        <svg className="w-full h-full" viewBox="0 0 440 140">
                          <defs>
                            <radialGradient id="gatewayGlow" cx="50%" cy="50%" r="50%">
                              <stop offset="0%" stopColor="#A8FF00" stopOpacity="0.8" />
                              <stop offset="100%" stopColor="#A8FF00" stopOpacity="0.1" />
                            </radialGradient>
                            <radialGradient id="threatGlow" cx="50%" cy="50%" r="50%">
                              <stop offset="0%" stopColor="#FF3366" stopOpacity="0.9" />
                              <stop offset="100%" stopColor="#FF3366" stopOpacity="0.15" />
                            </radialGradient>
                          </defs>

                          {/* Normal Connection Lines */}
                          <line x1="220" y1="70" x2="110" y2="40" stroke="#70D900" strokeWidth="1.2" strokeOpacity="0.3" />
                          <line x1="220" y1="70" x2="130" y2="105" stroke="#70D900" strokeWidth="1.2" strokeOpacity="0.3" />
                          <line x1="220" y1="70" x2="310" y2="40" stroke="#70D900" strokeWidth="1.2" strokeOpacity="0.3" />
                          <line x1="220" y1="70" x2="280" y2="105" stroke="#70D900" strokeWidth="1.2" strokeOpacity="0.3" />
                          <line x1="110" y1="40" x2="45" y2="65" stroke="#70D900" strokeWidth="1" strokeOpacity="0.2" />

                          {/* Threat Pathway (Crimson animated dashed corridor) */}
                          <line
                            x1="280" y1="105"
                            x2="390" y2="105"
                            stroke="#FF3366"
                            strokeWidth="2"
                            strokeOpacity="0.85"
                            className="animate-dash-flow"
                          />

                          {/* Animated traveling data signal packets */}
                          <circle cx="165" cy="55" r="2" fill="#A8FF00" opacity="0.8">
                            <animate attributeName="cx" values="220;110;220" dur="2.4s" repeatCount="indefinite" />
                            <animate attributeName="cy" values="70;40;70" dur="2.4s" repeatCount="indefinite" />
                          </circle>
                          <circle cx="335" cy="105" r="2.5" fill="#FF3366">
                            <animate attributeName="cx" values="280;390;280" dur="1.2s" repeatCount="indefinite" />
                          </circle>

                          {/* Nodes */}
                          {/* Gateway */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('192.168.1.1 (Gateway)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="220" cy="70" r="16" fill="url(#gatewayGlow)" />
                            <circle cx="220" cy="70" r="7" fill="#A8FF00" />
                            <text x="220" y="94" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontFamily="monospace">192.168.1.1</text>
                          </g>

                          {/* DB Node */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('192.168.1.10 (DB)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="110" cy="40" r="5" fill="#70D900" />
                            <text x="110" y="28" textAnchor="middle" fill="#89938D" fontSize="8" fontFamily="monospace">.1.10 (DB)</text>
                          </g>

                          {/* Dev Station */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('192.168.1.55 (Dev)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="130" cy="105" r="5" fill="#F59E0B" />
                            <text x="130" y="122" textAnchor="middle" fill="#89938D" fontSize="8" fontFamily="monospace">.1.55</text>
                          </g>

                          {/* Partner Ext */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('198.51.100.20 (Partner)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="45" cy="65" r="4.5" fill="#38BDF8" />
                            <text x="45" y="82" textAnchor="middle" fill="#89938D" fontSize="8" fontFamily="monospace">api.ext</text>
                          </g>

                          {/* Finance */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('192.168.1.99 (Finance)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="310" cy="40" r="5" fill="#70D900" />
                            <text x="310" y="28" textAnchor="middle" fill="#89938D" fontSize="8" fontFamily="monospace">.1.99</text>
                          </g>

                          {/* Infected IoT Controller */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('192.168.1.88 (Beacon Client)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="280" cy="105" r="12" fill="url(#threatGlow)" />
                            <circle cx="280" cy="105" r="5.5" fill="#FF3366" />
                            <text x="280" y="125" textAnchor="middle" fill="#FF3366" fontSize="8" fontFamily="monospace" fontWeight="bold">.1.88 [C2]</text>
                          </g>

                          {/* Rogue External C2 Server */}
                          <g className="cursor-pointer" onMouseEnter={() => setHoveredNode('203.0.113.44 (C2 Server)')} onMouseLeave={() => setHoveredNode(null)}>
                            <circle cx="390" cy="105" r="14" fill="url(#threatGlow)" />
                            <circle cx="390" cy="105" r="6" fill="#FF3366" />
                            <text x="390" y="125" textAnchor="middle" fill="#FF3366" fontSize="8" fontFamily="monospace" fontWeight="bold">203.0.113.44</text>
                          </g>
                        </svg>

                        {/* Interactive Node Tooltip */}
                        <div className="absolute bottom-1 left-2 text-[9px] font-mono text-[#A8FF00] bg-[#0A100D]/90 px-2 py-0.5 rounded border border-[#A8FF00]/20">
                          {hoveredNode || 'HOVER NODE TO INSPECT FLOW'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: Investigation Reports (Report Severity Breakdown & Export) */}
                  {displayTab === 5 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[#89938D] pb-2 border-b border-white/[0.06]">
                        <div className="flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-[#A8FF00]" />
                          <span>REPORT GENERATION (report.py)</span>
                        </div>
                        <span className="text-[#A8FF00]">AIR-GAPPED COMPLIANT</span>
                      </div>

                      {/* Findings Severity Stacked Bar Chart */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-[#89938D]">
                          <span>SOC FINDINGS MATRIX</span>
                          <span className="text-[#FF3366] font-mono font-bold">3 INCIDENTS ISOLATED</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden flex">
                          <div className="h-full bg-[#FF3366]" style={{ width: '35%' }} title="High Severity: MAD Spike" />
                          <div className="h-full bg-amber-400" style={{ width: '30%' }} title="Medium Severity: C2 Beaconing" />
                          <div className="h-full bg-amber-500" style={{ width: '25%' }} title="Medium Severity: Port Sweep" />
                          <div className="h-full bg-[#A8FF00]" style={{ width: '10%' }} title="Baseline Hosts Clean" />
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-[#89938D]">
                        <div className="text-white font-semibold">Executive Threat Summary</div>
                        <p className="text-[11px] text-[#89938D]">
                          Deterministic proof citations compiled in 0.002s. Strict CSP <code className="text-[#A8FF00]">default-src 'none'</code> compliance with zero remote assets.
                        </p>
                        <div className="pt-1.5 flex gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#A8FF00]/10 text-[#A8FF00] border border-[#A8FF00]/20 text-[10px]">HTML Audit</span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-white text-[10px]">Markdown Dossier</span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-white text-[10px]">JSON Telemetry</span>
                        </div>
                      </div>
                    </div>
                  )}

                </div>

                {/* Metrics Footer */}
                <div className="mt-6 grid grid-cols-3 gap-4 pt-4 border-t border-white/[0.06]">
                  {current.metrics.map((m, idx) => (
                    <div key={idx}>
                      <div className="text-[10px] font-mono uppercase text-[#89938D]">{m.label}</div>
                      <div className="text-sm font-semibold text-white mt-0.5">{m.value}</div>
                    </div>
                  ))}
                </div>

              </div>

            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
