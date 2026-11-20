import React from 'react';
import { ArrowUpRight, Shield, Terminal, Heart } from 'lucide-react';
import Logo from './Logo';

export default function Footer({ onLaunchPlatform, onOpenDocs }) {
  return (
    <footer className="relative bg-[#050807] border-t border-[#A8FF00]/10 overflow-hidden">
      
      {/* Final CTA Banner */}
      <div className="relative py-20 px-4 sm:px-6 lg:px-8 border-b border-white/[0.06]">
        <div className="absolute inset-0 bg-radial-vignette opacity-70 pointer-events-none" />
        <div className="max-w-4xl mx-auto text-center relative z-10 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#0A100D] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00]">
            <span>Deterministic Network Forensics</span>
          </div>
          
          <h2 className="font-heading font-extrabold text-3xl sm:text-5xl text-white tracking-tight">
            "Your network has a story.<br />
            <span className="text-[#A8FF00] text-glow-neon">Start uncovering it."</span>
          </h2>

          <p className="text-[#89938D] text-sm sm:text-base max-w-lg mx-auto">
            Zero telemetry. Zero native binary dependencies. 100% offline packet dissection with explainable mathematical proofs.
          </p>

          <div className="pt-2">
            <button
              onClick={onLaunchPlatform}
              className="inline-flex items-center gap-3 px-8 py-4 rounded-xl bg-[#A8FF00] text-[#050807] font-semibold text-xs tracking-wider uppercase hover:bg-[#b8ff26] transition-all duration-300 glow-neon hover:scale-[1.02]"
            >
              <span>Launch netScope</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Footer Links & Copyright */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          
          {/* Brand Info */}
          <div className="space-y-4 md:col-span-1">
            <Logo size="md" showBadge={false} />
            <p className="text-xs text-[#89938D] leading-relaxed">
              Air-gapped network capture forensics and threat analysis platform. Dissect wire traffic without cloud egress.
            </p>
          </div>

          {/* Core Modules */}
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-white mb-3">Platform</div>
            <ul className="space-y-2 text-xs text-[#89938D]">
              <li><button onClick={onLaunchPlatform} className="hover:text-[#A8FF00] transition-colors">Capture Dissector</button></li>
              <li><button onClick={onLaunchPlatform} className="hover:text-[#A8FF00] transition-colors">Network Explorer</button></li>
              <li><button onClick={onLaunchPlatform} className="hover:text-[#A8FF00] transition-colors">Heuristic Engine</button></li>
              <li><button onClick={onLaunchPlatform} className="hover:text-[#A8FF00] transition-colors">Forensic Reports</button></li>
            </ul>
          </div>

          {/* Architecture */}
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-white mb-3">Architecture</div>
            <ul className="space-y-2 text-xs text-[#89938D]">
              <li><span className="text-[#D9DEE0]">Standard Library</span> (Pure Python)</li>
              <li><span className="text-[#D9DEE0]">Zero Cloud Egress</span> (Air-Gapped)</li>
              <li><span className="text-[#D9DEE0]">Deterministic Math</span> (MAD / CV / Entropy)</li>
              <li><span className="text-[#D9DEE0]">Hermes Agent</span> Plugin</li>
            </ul>
          </div>

          {/* Documentation & Security */}
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-white mb-3">Security & Docs</div>
            <ul className="space-y-2 text-xs text-[#89938D]">
              <li><button onClick={onOpenDocs} className="hover:text-[#A8FF00] transition-colors">Forensics Manual</button></li>
              <li><button onClick={onOpenDocs} className="hover:text-[#A8FF00] transition-colors">Strict CSP Standards</button></li>
              <li><button onClick={onOpenDocs} className="hover:text-[#A8FF00] transition-colors">Heuristics Specification</button></li>
              <li><span className="text-[#70D900] text-[11px] font-mono">MIT Licensed</span></li>
            </ul>
          </div>

        </div>

        {/* Bottom bar */}
        <div className="pt-8 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between text-xs text-[#89938D] gap-4">
          <div>
            &copy; {new Date().getFullYear()} netScope Network Forensics. Designed for modern security analysts.
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <span className="flex items-center gap-1.5 text-[#A8FF00]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#A8FF00] animate-pulse" />
              ENGINE ONLINE: 100% AIR-GAPPED
            </span>
          </div>
        </div>

      </div>
    </footer>
  );
}

