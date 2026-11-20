import React, { useState } from 'react';
import { UploadCloud, Cpu, Compass, ArrowRight, Check, ShieldCheck, Zap } from 'lucide-react';

export default function HowItWorks({ onLaunchCapture }) {
  const [activeStage, setActiveStage] = useState(0);

  const stages = [
    {
      step: '01',
      title: 'Capture',
      subtitle: 'Upload PCAP / PCAPNG',
      description: 'Feed any wire capture from tcpdump, Wireshark, Zeek, or edge firewalls. netScope parses both classic microsecond PCAP and modern PCAPNG multi-interface blocks with zero native dependencies.',
      icon: UploadCloud,
      features: ['Air-gapped local ingestion', 'Streaming memory-bounded reader', 'Zero cloud egress / zero telemetry'],
      pill: 'Format: .pcap & .pcapng',
    },
    {
      step: '02',
      title: 'Analyse',
      subtitle: 'Deterministic Forensics Engine',
      description: 'Streamed through the L2–L7 dissector and tested against our heuristic mathematical models. Spikes, horizontal/vertical port sweeps, beaconing heartbeats, and DNS exfiltration are isolated in milliseconds.',
      icon: Cpu,
      features: ['Median Absolute Deviation (MAD)', 'Beaconing regularity (CV < 0.2)', 'Shannon entropy label scoring'],
      pill: 'Execution: ~0.002s / 1,500 pkts',
    },
    {
      step: '03',
      title: 'Investigate',
      subtitle: 'Interactive Topology & Reports',
      description: 'Query anomalies conversationally via Hermes Agent or navigate the cybernetic analyst dashboard. Reconstruct communication flows, inspect host dossiers, and export tamper-evident forensic audits.',
      icon: Compass,
      features: ['Force-directed network topology', 'Audit-ready SOC report synthesis', 'Conversational AI reasoning'],
      pill: 'Output: Interactive HTML & JSON',
    },
  ];

  return (
    <section id="how-it-works" className="py-24 relative overflow-hidden bg-[#050807]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#0A100D] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-4">
            <Zap className="w-3 h-3" />
            <span>Forensic Pipeline</span>
          </div>
          <h2 className="font-heading font-extrabold text-3xl sm:text-5xl text-white tracking-tight">
            How netScope works.
          </h2>
          <p className="mt-4 text-base text-[#89938D]">
            From raw network wire bytes to actionable cyber intelligence in three deterministic stages.
          </p>
        </div>

        {/* Horizontal Visual Flow with Animated Connection Lines */}
        <div className="relative">
          
          {/* Animated Connecting Line (Desktop) */}
          <div className="hidden lg:block absolute top-1/2 left-[15%] right-[15%] h-[2px] -translate-y-12 bg-gradient-to-r from-[#A8FF00]/10 via-[#A8FF00]/40 to-[#A8FF00]/10 pointer-events-none">
            <div className="absolute top-0 bottom-0 w-24 bg-[#A8FF00] rounded-full blur-[2px] animate-pulse" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {stages.map((stage, idx) => {
              const Icon = stage.icon;
              const isActive = activeStage === idx;
              return (
                <div
                  key={stage.step}
                  onMouseEnter={() => setActiveStage(idx)}
                  className={`group relative p-8 rounded-2xl transition-all duration-300 border flex flex-col justify-between ${
                    isActive
                      ? 'bg-[#0A100D] border-[#A8FF00]/50 shadow-[0_0_30px_rgba(168,255,0,0.14)] -translate-y-1.5'
                      : 'bg-[#0A100D]/40 border-white/[0.06] hover:border-[#A8FF00]/25'
                  }`}
                >
                  {/* Step Number & Icon */}
                  <div>
                    <div className="flex items-center justify-between mb-6">
                      <div className="font-heading font-extrabold text-4xl text-[#A8FF00]/30 group-hover:text-[#A8FF00] transition-colors">
                        {stage.step}
                      </div>

                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-all duration-300 ${
                        isActive
                          ? 'bg-[#A8FF00] text-[#050807] border-[#A8FF00] shadow-[0_0_15px_rgba(168,255,0,0.4)]'
                          : 'bg-[#050807] text-[#89938D] border-white/10 group-hover:text-[#A8FF00] group-hover:border-[#A8FF00]/30'
                      }`}>
                        <Icon className="w-6 h-6" />
                      </div>
                    </div>

                    {/* Step Title & Subtitle */}
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#A8FF00] mb-1">
                      {stage.subtitle}
                    </div>
                    <h3 className="text-2xl font-bold font-heading text-white tracking-tight">
                      {stage.title}
                    </h3>

                    {/* Description */}
                    <p className="mt-4 text-xs sm:text-sm text-[#89938D] leading-relaxed">
                      {stage.description}
                    </p>
                  </div>

                  {/* Bullet points & Pill */}
                  <div className="mt-8 pt-6 border-t border-white/[0.06] space-y-4">
                    <div className="space-y-2">
                      {stage.features.map((feat, fIdx) => (
                        <div key={fIdx} className="flex items-center gap-2 text-xs text-[#D9DEE0]">
                          <Check className="w-3.5 h-3.5 text-[#A8FF00] shrink-0" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded bg-white/[0.04] text-[10px] font-mono text-[#89938D]">
                        {stage.pill}
                      </span>
                      {idx === 0 && (
                        <button
                          onClick={onLaunchCapture}
                          className="inline-flex items-center gap-1.5 text-xs text-[#A8FF00] font-mono hover:underline"
                        >
                          <span>Try Upload</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>

        </div>

      </div>
    </section>
  );
}

