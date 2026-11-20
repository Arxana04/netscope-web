import React, { useState } from 'react';
import { Terminal, Bot, Sparkles, CornerDownLeft, Shield, Check, Copy } from 'lucide-react';

export default function HermesIntegration() {
  const [copied, setCopied] = useState(false);
  const [selectedPrompt, setSelectedPrompt] = useState(0);

  const promptExamples = [
    {
      query: "Hermes, inspect sample.pcap for beaconing behavior and suspicious C2 channels.",
      output: `[netscope_analyze("sample.pcap")]
Analyzing 1,480 packets (526.6 KB, 278.9s window)...

[netscope_query(aid="ns_553b13e0", query="findings")]
CRITICAL FORENSIC INSIGHT:
1. Beaconing Detected:
   • Source: 192.168.1.88 -> Destination: 203.0.113.44:8443
   • 10 consecutive connection bursts observed
   • Mean interval: 30.00s | Coefficient of Variation (CV): 0.011
   • Evaluation: Automated periodic heartbeat strongly indicates Command & Control (C2) beaconing.`,
    },
    {
      query: "Hermes, query the top talkers by byte volume and flag any cleartext communication.",
      output: `[netscope_query(aid="ns_553b13e0", query="top_talkers", by="bytes")]
Ranked Talkers:
1. 192.168.1.10   — 438,875 B (83.3%) | Primary protocols: TLS (323 pkts), HTTP (15 pkts)
2. 198.51.100.20  — 438,875 B (83.3%) | Remote endpoint: api.internal
3. 192.168.1.99   — 45,210 B  (8.5%)  | High-entropy DNS exfiltration suspect

[netscope_query(aid="ns_553b13e0", query="findings", kind="cleartext")]
WARNING: 144 unencrypted HTTP packets + 2 legacy Telnet packets observed traversing boundary.`,
    },
    {
      query: "Hermes, check 192.168.1.55 for reconnaissance sweeps.",
      output: `[netscope_query(aid="ns_553b13e0", query="host_detail", ip="192.168.1.55")]
PORT SCAN RECONNAISSANCE IDENTIFIED:
• Host initiated connections to 20 distinct (host, port) pairs within 15.2 seconds
• Target: 192.168.1.10 (ports: 21, 22, 23, 25, 80, 443, 8080, 3389...)
• 20/20 SYN attempts received 0 SYN-ACK responses (100% drop/filtered)
• Deterministic Classification: Vertical Port Sweep (High Confidence)`,
    },
  ];

  const handleCopy = () => {
    navigator.clipboard.writeText("hermes plugin install netscope");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section id="hermes" className="py-24 relative overflow-hidden bg-[#0A100D]/60 border-t border-[#A8FF00]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/25 bg-[#050807] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-4">
            <Bot className="w-3.5 h-3.5" />
            <span>AI Agent Integration</span>
          </div>
          <h2 className="font-heading font-extrabold text-3xl sm:text-5xl text-white tracking-tight">
            Your network intelligence.<br />
            <span className="text-[#A8FF00] text-glow-neon">Now accessible through AI.</span>
          </h2>
          <p className="mt-4 text-base text-[#89938D]">
            Equip your Hermes AI Agent with netScope analysis tools. Conversational prompts trigger deterministic packet parsing, flow reconstruction, and mathematical threat auditing.
          </p>
        </div>

        {/* Interactive Hermes Terminal */}
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl glass-panel-elevated overflow-hidden border border-[#A8FF00]/30 shadow-2xl">
            
            {/* Terminal Topbar */}
            <div className="bg-[#050807] px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#FF3366]/80" />
                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                <div className="w-3 h-3 rounded-full bg-[#A8FF00]/80" />
                <span className="ml-3 text-xs font-mono text-[#89938D]">hermes-agent // plugin:netscope</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-[#A8FF00] bg-[#A8FF00]/10 px-2 py-0.5 rounded border border-[#A8FF00]/20">
                  AIR-GAPPED RPC
                </span>
              </div>
            </div>

            {/* Quick Prompts Bar */}
            <div className="bg-[#0A100D]/90 px-4 py-2.5 border-b border-white/[0.04] flex items-center gap-2 overflow-x-auto text-xs">
              <span className="text-[#89938D] font-mono shrink-0 text-[11px]">Test Prompts:</span>
              {promptExamples.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedPrompt(idx)}
                  className={`px-3 py-1 rounded-md text-[11px] font-mono transition-all whitespace-nowrap ${
                    selectedPrompt === idx
                      ? 'bg-[#A8FF00] text-[#050807] font-semibold'
                      : 'bg-white/[0.04] text-[#89938D] hover:text-white'
                  }`}
                >
                  Prompt {idx + 1}
                </button>
              ))}
            </div>

            {/* Terminal Body */}
            <div className="p-6 font-mono text-xs sm:text-sm space-y-4 bg-[#050807]/90 min-h-[320px]">
              
              {/* User Prompt */}
              <div className="flex items-start gap-3">
                <span className="text-[#A8FF00] shrink-0 font-bold">analyst@soc:~$</span>
                <span className="text-white font-medium">{promptExamples[selectedPrompt].query}</span>
              </div>

              {/* Agent Output */}
              <div className="pt-2 pl-4 border-l-2 border-[#A8FF00]/30 space-y-2">
                <div className="flex items-center gap-2 text-[#89938D] text-xs">
                  <Bot className="w-4 h-4 text-[#A8FF00]" />
                  <span>Hermes Agent executing netscope plugin tool...</span>
                </div>
                <pre className="text-xs text-[#D9DEE0] whitespace-pre-wrap leading-relaxed font-mono">
                  {promptExamples[selectedPrompt].output}
                </pre>
              </div>

            </div>

            {/* Quick Install Bar */}
            <div className="bg-[#0A100D] px-6 py-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-[#89938D]">
                Install plugin in Hermes Agent CLI:
              </div>
              <div className="flex items-center gap-2 bg-[#050807] px-3 py-1.5 rounded-lg border border-white/10 font-mono text-xs text-[#A8FF00]">
                <span>hermes plugin install netscope</span>
                <button
                  onClick={handleCopy}
                  className="p-1 text-[#89938D] hover:text-white transition-colors"
                  title="Copy command"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#A8FF00]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}

