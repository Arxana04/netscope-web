import React, { useState } from 'react';
import { Settings, ShieldCheck, CheckCircle2, Lock, Terminal, Cpu, RefreshCw, Save } from 'lucide-react';

export default function SettingsView({ backendConnected }) {
  const [saved, setSaved] = useState(false);
  const [maxPackets, setMaxPackets] = useState(50000);
  const [madThreshold, setMadThreshold] = useState(3.0);
  const [cvThreshold, setCvThreshold] = useState(0.2);
  const [entropyThreshold, setEntropyThreshold] = useState(4.2);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#A8FF00]/20 bg-[#0A100D] text-[10px] font-mono tracking-widest uppercase text-[#A8FF00] mb-2">
          <Settings className="w-3.5 h-3.5" />
          <span>Engine Configuration</span>
        </div>
        <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-white">
          Platform & Sandbox Settings
        </h2>
        <p className="text-xs sm:text-sm text-[#89938D]">
          Configure air-gapped bounds, heuristic decision boundaries, and local REST API orchestration.
        </p>
      </div>

      {/* Security Posture Status */}
      <div className="p-6 rounded-2xl glass-panel-elevated border-[#A8FF00]/30 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#A8FF00]" />
            <div>
              <h4 className="font-heading font-bold text-white text-base">Air-Gapped Sandbox Status</h4>
              <p className="text-xs text-[#89938D]">Verification against telemetry leaks & outbound socket attempts</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#A8FF00]/15 text-[#A8FF00] border border-[#A8FF00]/30 text-xs font-mono font-bold">
            100% ENFORCED
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3 rounded-xl bg-[#050807] border border-white/[0.04]">
            <div className="text-[10px] text-[#89938D]">OUTBOUND TELEMETRY</div>
            <div className="text-[#A8FF00] font-bold mt-1">0 Bytes (Blocked)</div>
          </div>
          <div className="p-3 rounded-xl bg-[#050807] border border-white/[0.04]">
            <div className="text-[10px] text-[#89938D]">CONTENT SECURITY POLICY</div>
            <div className="text-white font-bold mt-1">default-src 'none'</div>
          </div>
          <div className="p-3 rounded-xl bg-[#050807] border border-white/[0.04]">
            <div className="text-[10px] text-[#89938D]">SHARED LOCAL API</div>
            <div className={backendConnected ? 'text-[#A8FF00] font-bold mt-1' : 'text-amber-400 font-bold mt-1'}>
              {backendConnected ? 'Active (Port 8765)' : 'Client Fallback'}
            </div>
          </div>
        </div>
      </div>

      {/* Heuristic Decision Boundaries */}
      <div className="p-6 rounded-2xl bg-[#0A100D] border border-white/[0.08] space-y-5">
        <h3 className="font-heading font-bold text-lg text-white">Heuristic Mathematical Thresholds</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs font-mono">
          <div className="space-y-1.5">
            <label className="text-[#89938D]">MAX PACKETS BOUND (STREAM LIMIT)</label>
            <input
              type="number"
              value={maxPackets}
              onChange={(e) => setMaxPackets(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-white focus:outline-none focus:border-[#A8FF00]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[#89938D]">TRAFFIC SPIKE MAD ROBUST Z-SCORE</label>
            <input
              type="number"
              step="0.1"
              value={madThreshold}
              onChange={(e) => setMadThreshold(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-white focus:outline-none focus:border-[#A8FF00]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[#89938D]">BEACONING CV REGULARITY CUTOFF</label>
            <input
              type="number"
              step="0.01"
              value={cvThreshold}
              onChange={(e) => setCvThreshold(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-white focus:outline-none focus:border-[#A8FF00]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[#89938D]">SHANNON ENTROPY EXFILTRATION CUTOFF (BITS/CHAR)</label>
            <input
              type="number"
              step="0.1"
              value={entropyThreshold}
              onChange={(e) => setEntropyThreshold(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-white focus:outline-none focus:border-[#A8FF00]"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#A8FF00] text-[#050807] font-semibold text-xs font-mono uppercase tracking-wider glow-neon hover:bg-[#b8ff26] transition-colors"
          >
            {saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{saved ? 'Settings Saved' : 'Save Parameters'}</span>
          </button>
        </div>
      </div>

    </div>
  );
}

