import React from 'react';
import { ArrowRight, ShieldCheck, Terminal, Radio, Cpu, Layers } from 'lucide-react';
import NetworkSphere3D from './NetworkSphere3D';

export default function Hero({ onExplorePlatform, onDiscoverCapabilities, onOpenSample }) {
  return (
    <section className="relative min-h-screen pt-28 pb-16 overflow-hidden flex flex-col justify-center">
      {/* Background Lighting & Atmospheric Vignettes */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-[#A8FF00]/[0.045] rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-1/3 left-1/4 w-[400px] h-[400px] bg-[#70D900]/[0.03] rounded-full blur-[120px] pointer-events-none" />
      
      {/* Background Cyber Grid */}
      <div className="absolute inset-0 bg-cyber-grid opacity-60 pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          
          {/* Left Column: Headlines & Actions */}
          <div className="lg:col-span-6 space-y-8 text-center lg:text-left pt-6 lg:pt-0">
            
            {/* Tag / Category Badge */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-[#A8FF00]/25 bg-[#0A100D]/80 backdrop-blur-md shadow-[0_0_15px_rgba(168,255,0,0.1)]">
              <span className="w-2 h-2 rounded-full bg-[#A8FF00] animate-signal" />
              <span className="text-[11px] font-mono tracking-widest uppercase text-[#A8FF00] font-semibold">
                Autonomous Network Forensics
              </span>
            </div>

            {/* Main Headline */}
            <h1 className="font-heading font-extrabold text-4xl sm:text-6xl lg:text-7xl tracking-tight text-white leading-[1.08]">
              See beyond <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#D9DEE0] to-[#A8FF00] text-glow-neon">
                the packets.
              </span>
            </h1>

            {/* Supporting Text */}
            <p className="text-base sm:text-lg text-[#89938D] max-w-xl mx-auto lg:mx-0 font-normal leading-relaxed">
              Understand your network. Uncover suspicious behaviour. Investigate threats with intelligent network forensics.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                onClick={onExplorePlatform}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-xl bg-[#A8FF00] text-[#050807] font-semibold text-xs tracking-wider uppercase hover:bg-[#b8ff26] transition-all duration-300 glow-neon hover:scale-[1.02]"
              >
                <span>Explore the Platform</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={onDiscoverCapabilities}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl glass-panel text-xs tracking-wider uppercase font-semibold text-[#D9DEE0] hover:text-[#A8FF00] hover:border-[#A8FF00]/40 transition-all duration-200"
              >
                <span>Discover Capabilities</span>
              </button>
            </div>

            {/* Key Architectural Highlights / Badges */}
            <div className="pt-6 grid grid-cols-3 gap-3 border-t border-[#A8FF00]/10 max-w-lg mx-auto lg:mx-0">
              <div className="p-2.5 rounded-lg bg-[#0A100D]/50 border border-white/[0.04]">
                <div className="text-[10px] font-mono uppercase text-[#89938D]">Sandbox</div>
                <div className="text-xs font-semibold text-white mt-0.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#A8FF00]" />
                  <span>100% Offline</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#0A100D]/50 border border-white/[0.04]">
                <div className="text-[10px] font-mono uppercase text-[#89938D]">Engine</div>
                <div className="text-xs font-semibold text-white mt-0.5 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#A8FF00]" />
                  <span>Pure Stdlib</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#0A100D]/50 border border-white/[0.04]">
                <div className="text-[10px] font-mono uppercase text-[#89938D]">AI Plugin</div>
                <div className="text-xs font-semibold text-white mt-0.5 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[#A8FF00]" />
                  <span>Hermes Agent</span>
                </div>
              </div>
            </div>

          </div>

          {/* Right Column: 3D Living Network Sphere */}
          <div className="lg:col-span-6 relative flex items-center justify-center">
            <div className="w-full relative">
              <NetworkSphere3D />

              {/* Interactive Cue Badge */}
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-full bg-[#0A100D]/90 border border-[#A8FF00]/30 text-[10px] font-mono text-[#D9DEE0] shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A8FF00] animate-ping" />
                <span>INTERACTIVE 3D TOPOLOGY • DRAG OR HOVER</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}

