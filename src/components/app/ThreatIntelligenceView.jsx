import React, { useState } from 'react';
import { ShieldAlert, Cpu, Terminal, CheckCircle2, Zap, ArrowRight, HelpCircle } from 'lucide-react';

export default function ThreatIntelligenceView() {
  const [activeHeuristic, setActiveHeuristic] = useState('mad');

  const heuristics = [
    {
      id: 'mad',
      name: 'Median Absolute Deviation (MAD)',
      target: 'Burst Traffic & Volumetric Exfiltration',
      formula: 'MAD = median(|X_i - median(X)|) • 1.4826',
      why: 'Traditional mean/standard deviation are distorted by the very anomalies they try to detect. MAD is a robust statistical baseline that resists extreme outliers and accurately flags genuine burst activity without distributional assumptions.',
      threshold: 'Robust Z-Score > 3.0 (Sample pcap triggered at 1307.6)',
      status: 'OPERATIONAL',
    },
    {
      id: 'beaconing',
      name: 'Coefficient of Variation (CV)',
      target: 'Automated Command & Control (C2) Heartbeats',
      formula: 'CV = \\sigma / \\mu (Standard Deviation / Mean Inter-Arrival Time)',
      why: 'Human network interactions are chaotic and Poisson-distributed. Automated malware beaconing routines fire on periodic timers. A CV < 0.2 indicates extreme mathematical regularity characteristic of synthetic beaconing.',
      threshold: 'CV < 0.2 across >= 5 connections (Sample triggered at CV=0.011, 30.0s)',
      status: 'OPERATIONAL',
    },
    {
      id: 'entropy',
      name: 'Shannon Information Entropy',
      target: 'DNS Tunneling & Base64/Hex Exfiltration',
      formula: 'H(X) = - \\sum P(x) \\log_2 P(x)',
      why: 'Normal domain names are English words or short abbreviations with low entropy (< 3.5 bits/char). Data exfiltration encodings (Base32, Base64, raw ciphertext) exhibit high entropy (> 4.2 bits/char) with elevated label lengths.',
      threshold: 'Entropy > 4.2 bits/char, Label Length > 40 chars',
      status: 'OPERATIONAL',
    },
    {
      id: 'portscan',
      name: 'Reconnaissance State Tracking',
      target: 'Horizontal Subnet Sweeps & Vertical Port Scans',
      formula: 'SYN_Sent > 15 AND SYN_ACK_Recv == 0',
      why: 'Tracks TCP state transitions without storing full streams. Identifies systematic probes where SYN packets are sent to sequential or randomized ports without legitimate application handshakes completing.',
      threshold: '>= 15 distinct ports or >= 5 target IPs within 60s with zero ACK',
      status: 'OPERATIONAL',
    },
  ];

  const current = heuristics.find(h => h.id === activeHeuristic) || heuristics[0];

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-300">
      
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#0A100D] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-2">
          <Cpu className="w-3.5 h-3.5" />
          <span>Deterministic Mathematics Engine</span>
        </div>
        <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
          Deterministic Threat Intelligence
        </h2>
        <p className="text-xs sm:text-sm text-[#89938D]">
          Why netScope rejects opaque black-box ML: explainable mathematical algorithms deliver zero hallucination, audit-admissibility, and instant execution.
        </p>
      </div>

      {/* Heuristic Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {heuristics.map((h) => (
          <button
            key={h.id}
            onClick={() => setActiveHeuristic(h.id)}
            className={`p-4 rounded-xl text-left border transition-all ${
              activeHeuristic === h.id
                ? 'bg-[#0A100D] border-[#A8FF00]/60 glow-neon-sm'
                : 'bg-[#0A100D]/40 border-white/[0.06] hover:border-white/10'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#A8FF00]">
              <span>{h.status}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#A8FF00]" />
            </div>
            <div className="text-sm font-bold font-heading text-white mt-1">
              {h.name.split(' (')[0]}
            </div>
            <div className="text-[11px] text-[#89938D] mt-0.5 truncate">
              {h.target}
            </div>
          </button>
        ))}
      </div>

      {/* Detailed Mathematical Proof Console */}
      <div className="p-8 rounded-2xl glass-panel-elevated border-[#A8FF00]/30 space-y-6">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <div className="text-xs font-mono uppercase text-[#A8FF00]">MATHEMATICAL FOUNDATION</div>
            <h3 className="font-heading font-extrabold text-2xl text-white mt-1">{current.name}</h3>
            <p className="text-xs text-[#89938D] mt-0.5">Target: {current.target}</p>
          </div>

          <div className="px-3.5 py-1.5 rounded-xl bg-[#050807] border border-[#A8FF00]/30 text-xs font-mono text-[#A8FF00]">
            Audit-Grade Formula
          </div>
        </div>

        {/* Formula Box */}
        <div className="p-5 rounded-xl bg-[#050807] border border-white/[0.08] font-mono text-sm text-center text-[#A8FF00] shadow-inner">
          <code>{current.formula}</code>
        </div>

        {/* Explanation */}
        <div className="space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-white">Why This Outperforms Neural Heuristics:</div>
          <p className="text-xs sm:text-sm text-[#D9DEE0] leading-relaxed">
            {current.why}
          </p>
        </div>

        {/* Detection Threshold */}
        <div className="p-4 rounded-xl bg-[#0A100D] border border-white/[0.06] flex items-center justify-between text-xs font-mono">
          <span className="text-[#89938D]">DECISION BOUNDARY / THRESHOLD:</span>
          <span className="text-white font-bold">{current.threshold}</span>
        </div>

        {/* Comparison Table */}
        <div className="pt-4 border-t border-white/[0.08]">
          <div className="text-xs font-mono uppercase text-[#89938D] mb-3">Model Architectural Comparison</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#050807] border border-[#A8FF00]/20 space-y-1.5">
              <div className="text-[#A8FF00] font-bold font-mono">netScope Deterministic Heuristics</div>
              <ul className="space-y-1 text-[#89938D] text-[11px]">
                <li>✓ 100% Explainable mathematical proofs</li>
                <li>✓ Zero cloud egress / pure local CPU execution</li>
                <li>✓ Microsecond execution time (&lt; 0.005s)</li>
                <li>✓ Court and SOC audit compliant</li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-[#050807] border border-white/[0.06] space-y-1.5">
              <div className="text-[#89938D] font-bold font-mono">Generic Black-Box Neural Models</div>
              <ul className="space-y-1 text-[#89938D] text-[11px]">
                <li>✗ Opaque weights with unexplainable false positives</li>
                <li>✗ Often uploads packet headers to cloud APIs</li>
                <li>✗ Heavy GPU/CUDA runtime dependencies</li>
                <li>✗ Prone to adversarial evasion and drift</li>
              </ul>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}

