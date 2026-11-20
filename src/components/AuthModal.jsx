import React, { useState } from 'react';
import { X, Lock, ShieldCheck, Key, ArrowRight } from 'lucide-react';

export default function AuthModal({ isOpen, onClose, onAuthenticated }) {
  const [analystKey, setAnalystKey] = useState('ANALYST-DEV-AIRGAP-KEY');
  const [role, setRole] = useState('Senior Forensics Lead');

  if (!isOpen) return null;

  const handleSignIn = (e) => {
    e.preventDefault();
    onAuthenticated({
      authenticated: true,
      analyst: 'mahipatni',
      role: role,
      token: 'netscope-session-' + Math.random().toString(36).substring(2, 9),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-md glass-panel-elevated rounded-2xl border border-[#A8FF00]/30 p-6 sm:p-8 space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#A8FF00]/10 text-[#A8FF00]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-lg text-white">Analyst Authentication</h3>
              <p className="text-xs text-[#89938D]">Air-Gapped Workspace Access</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#89938D] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSignIn} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-[#89938D]">
              Analyst Identifier
            </label>
            <input
              type="text"
              defaultValue="sec-analyst@netscope.internal"
              required
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-[#A8FF00]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-[#89938D]">
              Clearance Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-[#A8FF00]"
            >
              <option value="Senior Forensics Lead">Senior Forensics Lead (Full Access)</option>
              <option value="Incident Responder">Incident Responder (Read & Export)</option>
              <option value="SOC Tier 2 Auditor">SOC Tier 2 Auditor (Read Only)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#89938D]">
                Air-Gap Clearance Key
              </label>
              <span className="text-[10px] font-mono text-[#A8FF00]">DEV PASS ACTIVE</span>
            </div>
            <div className="relative">
              <input
                type="password"
                value={analystKey}
                onChange={(e) => setAnalystKey(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050807] border border-white/10 text-[#A8FF00] font-mono text-xs focus:outline-none focus:border-[#A8FF00]"
              />
              <Key className="w-4 h-4 absolute right-3 top-3 text-[#89938D]" />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#050807]/60 border border-[#A8FF00]/15 text-[11px] text-[#89938D] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#A8FF00] shrink-0" />
            <span>Air-gapped local authentication. Credentials never leave your device.</span>
          </div>

          <button
            type="submit"
            className="w-full mt-2 py-3 rounded-xl bg-[#A8FF00] text-[#050807] font-semibold text-xs tracking-wider uppercase flex items-center justify-center gap-2 glow-neon hover:bg-[#b8ff26] transition-colors"
          >
            <span>Authenticate & Access Platform</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

      </div>
    </div>
  );
}

