import React from 'react';
import { X, BookOpen, ShieldCheck, Cpu, Terminal, FileCode } from 'lucide-react';

export default function DocModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-3xl max-h-[85vh] overflow-y-auto glass-panel-elevated rounded-2xl border border-[#A8FF00]/30 p-6 sm:p-8 space-y-6 text-[#D9DEE0]">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#A8FF00]/10 text-[#A8FF00]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-xl text-white">netScope Technical Documentation</h3>
              <p className="text-xs text-[#89938D]">Air-Gapped Packet Dissection & Mathematical Heuristics</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#89938D] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section 1: Architecture */}
        <div className="space-y-2">
          <h4 className="font-mono text-xs uppercase tracking-wider text-[#A8FF00] flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5" />
            <span>1. Architecture & Streaming Pipeline</span>
          </h4>
          <p className="text-xs leading-relaxed text-[#89938D]">
            netScope parses `.pcap` and `.pcapng` byte structures incrementally via Python's standard library <code className="text-[#A8FF00]">struct.unpack</code>.
            Packets stream directly through L2 (Ethernet, 802.1Q), L3 (IPv4, IPv6), L4 (TCP, UDP, ICMP), and L7 extractors (TLS SNI, HTTP Host, DNS queries) without retaining payloads in RAM.
          </p>
        </div>

        {/* Section 2: Mathematical Heuristics */}
        <div className="space-y-3">
          <h4 className="font-mono text-xs uppercase tracking-wider text-[#A8FF00] flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>2. Deterministic Heuristics Matrix</span>
          </h4>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#050807] border border-white/[0.06]">
              <div className="font-semibold text-white">Traffic Spikes (MAD)</div>
              <p className="text-[#89938D] text-[11px] mt-1">
                Computes Median Absolute Deviation over 1.0s buckets. Z-scores &gt; 3.0 flag sudden egress/ingress spikes without normal distribution assumptions.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#050807] border border-white/[0.06]">
              <div className="font-semibold text-white">Periodic Beaconing (CV)</div>
              <p className="text-[#89938D] text-[11px] mt-1">
                Evaluates inter-arrival time standard deviation / mean. A Coefficient of Variation (CV) &lt; 0.2 indicates automated programmatic C2 heartbeat intervals.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#050807] border border-white/[0.06]">
              <div className="font-semibold text-white">Port Reconnaissance</div>
              <p className="text-[#89938D] text-[11px] mt-1">
                Monitors SYN packets without corresponding SYN-ACK or RST responses across vertical port arrays (&gt;15 ports) or horizontal subnet sweeps (&gt;5 hosts).
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#050807] border border-white/[0.06]">
              <div className="font-semibold text-white">DNS Tunneling (Entropy)</div>
              <p className="text-[#89938D] text-[11px] mt-1">
                Calculates Shannon Entropy over query label strings: \(H(X) = -\sum p(x) \log_2 p(x)\). Entropy &gt; 4.2 indicates encrypted data exfiltration.
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Hermes Agent CLI */}
        <div className="space-y-2">
          <h4 className="font-mono text-xs uppercase tracking-wider text-[#A8FF00] flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5" />
            <span>3. Hermes Agent Integration</span>
          </h4>
          <div className="p-3 rounded-lg bg-[#050807] border border-white/[0.06] font-mono text-[11px] text-[#D9DEE0] space-y-1">
            <div className="text-[#89938D]"># Analyze capture file</div>
            <div className="text-[#A8FF00]">&gt; /netscope analyze path/to/capture.pcap</div>
            <div className="text-[#89938D] pt-2"># Query findings conversationally</div>
            <div className="text-white">&gt; &quot;Hermes, show me all port scans from internal hosts&quot;</div>
            <div className="text-[#89938D] pt-2"># Generate standalone HTML replay</div>
            <div className="text-[#A8FF00]">&gt; /netscope visualize --focus 192.168.1.55</div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-white/[0.08] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#A8FF00] text-[#050807] text-xs font-semibold uppercase tracking-wider hover:bg-[#b8ff26]"
          >
            Close Documentation
          </button>
        </div>

      </div>
    </div>
  );
}

